// Contexto público do tenant, resolvido pelo Host.
// O frontend chama antes do login para aplicar tema (cor, logo, fontes,
// nome do sistema) e saber quais módulos a clínica tem — sem precisar de
// autenticação e sem tocar no banco da clínica.

import { Router } from "express";

import prisma from "../lib/prisma.js";
import { estadoAcessoTenant } from "../lib/acesso-tenant.js";
import { buscarTenantPorHost, registroConfigurado } from "../lib/registro.js";
import {
  NOME_SISTEMA_GENERICO,
  normalizarNomeSistemaExibicao,
} from "../utils/nome-sistema.js";
import { COR_PRINCIPAL_PADRAO } from "./tema-padrao.js";

const router = Router();

// Endpoint para o Caddy (on-demand TLS) na VPS: o Caddy pergunta aqui se
// pode emitir certificado para um domínio (`?domain=host`). Responde 200
// só para hosts cadastrados no REGISTRO (ou do domínio base); qualquer
// outro host recebe 404 e não ganha certificado.
router.get("/caddy-permitir-dominio", async (request, response) => {
  const dominioBase = String(process.env.DOMINIO_BASE || "")
    .trim()
    .toLowerCase();

  const host = String(request.query.domain || "")
    .trim()
    .toLowerCase()
    .split(":")[0];

  if (!host) return response.status(400).send("domain ausente");

  if (
    dominioBase &&
    (host === dominioBase || host.endsWith(`.${dominioBase}`))
  ) {
    return response.status(200).send("ok");
  }

  if (!registroConfigurado()) {
    return response.status(404).send("desconhecido");
  }

  const tenant = await buscarTenantPorHost(host);

  if (!tenant) return response.status(404).send("desconhecido");

  return response.status(200).send("ok");
});

router.get("/contexto", async (request, response) => {
  if (!registroConfigurado()) {
    // Modo single-tenant: o nome exibido é o nome configurado da
    // clínica (ConfiguracaoClinica) ou o genérico neutro quando não
    // houver nome configurado — nunca a marca antiga do produto.
    let nomeSistema = NOME_SISTEMA_GENERICO;

    try {
      const configuracao =
        await prisma.configuracaoClinica.findUnique({
          where: { id: "principal" },
          select: { nomeSistema: true },
        });

      nomeSistema = normalizarNomeSistemaExibicao(
        configuracao?.nomeSistema,
      );
    } catch {
      // Banco indisponível: segue com o genérico neutro.
    }

    return response.json({
      modo: "single-tenant",
      nomeSistema,
      tema: {
        corPrimaria: COR_PRINCIPAL_PADRAO,
        corFundo: "#0F0F0F",
        corTexto: "#F8F6F2",
        fonteTitulo: "Montserrat",
        fonteTexto: "Inter",
        logoUrl: null,
        nomeExibicao: null,
      },
      modulos: null,
    });
  }

  const host = String(request.hostname || "").trim().toLowerCase();
  const tenant = await buscarTenantPorHost(host);

  if (!tenant) {
    return response.status(404).json({ erro: "tenant_nao_encontrado" });
  }

  if (tenant.status === "SUSPENSO" || tenant.status === "DESATIVADO") {
    return response.status(403).json({ erro: "tenant_inativo" });
  }

  // Mesmo bloqueio da API (regra única em lib/acesso-tenant.js): a tela
  // de login consulta o contexto antes de entrar, então a assinatura
  // expirada aparece aqui com o motivo, antes mesmo da tentativa de login.
  const acesso = estadoAcessoTenant(tenant);

  if (acesso.erro) {
    return response.status(403).json({ erro: acesso.erro });
  }

  return response.json({
    modo: "multi-tenant",
    slug: tenant.slug,
    nomeSistema: normalizarNomeSistemaExibicao(tenant.nomeSistema),
    tema: tenant.tema
      ? {
          ...tenant.tema,
          nomeExibicao:
            tenant.tema.nomeExibicao &&
            String(tenant.tema.nomeExibicao).trim() &&
            !/^marcella[\s-]?erp$/i.test(
              String(tenant.tema.nomeExibicao).trim(),
            )
              ? tenant.tema.nomeExibicao
              : null,
        }
      : {
          corPrimaria: COR_PRINCIPAL_PADRAO,
          corFundo: "#0F0F0F",
          corTexto: "#F8F6F2",
          fonteTitulo: "Montserrat",
          fonteTexto: "Inter",
          logoUrl: null,
          nomeExibicao: null,
        },
    modulos: tenant.modulos,
  });
});

export default router;
