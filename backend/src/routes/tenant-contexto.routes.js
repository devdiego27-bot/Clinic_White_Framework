// Contexto público do tenant, resolvido pelo Host.
// O frontend chama antes do login para aplicar tema (cor, logo, fontes,
// nome do sistema) e saber quais módulos a clínica tem — sem precisar de
// autenticação e sem tocar no banco da clínica.

import { Router } from "express";

import prisma from "../lib/prisma.js";
import { estadoAcessoTenant } from "../lib/acesso-tenant.js";
import { buscarTenantPorHost, normalizarHost, registroConfigurado } from "../lib/registro.js";
import {
  NOME_SISTEMA_GENERICO,
  nomeRealClinica,
  normalizarNomeSistemaExibicao,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";
import { obterClientePrisma } from "../lib/prisma-tenant.js";
import { COR_PRINCIPAL_PADRAO } from "./tema-padrao.js";

const router = Router();

// Decisão do endpoint do Caddy (on-demand TLS), separada da rota para
// ser testável sem banco: devolve o status HTTP a responder.
// Aprova só o próprio domínio base ou host cadastrado no REGISTRO
// (subdomínio da clínica criada no painel — que já grava o host em
// Dominio — ou domínio personalizado). Subdomínio do domínio base sem
// clínica cadastrada é recusado: aprovar qualquer *.DOMINIO_BASE
// permitiria a terceiros forçar emissão de certificados em massa e
// queimar o rate-limit da Let's Encrypt do domínio.
// O Precifica (outro sistema da Dm na mesma VPS) tem painel em
// precifica.DOMINIO_BASE e clientes em <slug>.precifica.DOMINIO_BASE.
// Quem autoriza certificado desses hosts é o registro do Precifica:
// aqui só delegamos a pergunta ao app dele (stack separada, ouvindo em
// 127.0.0.1:3200 no host). Sem resposta dele, recusa (404).
async function consultarRegistroPrecifica(host) {
  const urlBase =
    process.env.PRECIFICA_ASK_URL ||
    "http://host.docker.internal:3200/api/public/caddy-permitir-dominio";
  try {
    const resposta = await fetch(
      `${urlBase}?domain=${encodeURIComponent(host)}`,
      { signal: AbortSignal.timeout(3000) },
    );
    return resposta.status === 200;
  } catch {
    return false;
  }
}

export async function avaliarPermissaoCertificado({
  hostBruto,
  dominioBase,
  buscarTenant = buscarTenantPorHost,
  registroAtivo = registroConfigurado,
  consultarPrecifica = consultarRegistroPrecifica,
} = {}) {
  const host = normalizarHost(hostBruto || "");

  if (!host) return 400;

  const base = normalizarHost(dominioBase || "");

  if (base && host === base) return 200;

  // Hosts do Precifica: autorização é do registro dele, não do das clínicas.
  if (base && (host === `precifica.${base}` || host.endsWith(`.precifica.${base}`))) {
    return (await consultarPrecifica(host)) ? 200 : 404;
  }

  if (!registroAtivo()) return 404;

  const tenant = await buscarTenant(host);

  return tenant ? 200 : 404;
}

// Endpoint para o Caddy (on-demand TLS) na VPS: o Caddy pergunta aqui se
// pode emitir certificado para um domínio (`?domain=host`). Responde 200
// só para o domínio base e hosts cadastrados no REGISTRO; qualquer
// outro host recebe 404 e não ganha certificado.
router.get("/caddy-permitir-dominio", async (request, response) => {
  const status = await avaliarPermissaoCertificado({
    hostBruto: request.query.domain || "",
    dominioBase: process.env.DOMINIO_BASE || "",
  });

  if (status === 400) return response.status(400).send("domain ausente");
  if (status === 404) return response.status(404).send("desconhecido");

  return response.status(200).send("ok");
});

router.get("/contexto", async (request, response) => {
  if (!registroConfigurado()) {
    // Modo single-tenant: o nome exibido é o nome configurado da
    // clínica (ConfiguracaoClinica) ou o genérico neutro quando não
    // houver nome configurado — nunca a marca antiga do produto.
    let nomeSistema = NOME_SISTEMA_GENERICO;
    let identidade = resolverIdentidadeClinica({});

    try {
      const configuracao =
        await prisma.configuracaoClinica.findUnique({
          where: { id: "principal" },
        });

      identidade = resolverIdentidadeClinica({
        configuracaoClinica: configuracao,
      });
      nomeSistema = identidade.nome;
    } catch {
      // Banco indisponível: segue com o genérico neutro.
    }

    return response.json({
      modo: "single-tenant",
      nomeSistema,
      nomeClinica: nomeRealClinica(identidade.nome),
      identidade: {
        nome: identidade.nome,
        endereco: identidade.endereco,
        telefone: identidade.telefone,
        cidade: identidade.cidade,
        estado: identidade.estado,
      },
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

  const host = normalizarHost(request.hostname || "");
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

  // Identidade real (varredura 8): nome do tenant (painel do dono)
  // vence nomeSistema genérico; contato vem da ConfiguracaoClinica
  // do banco da clínica, quando cadastrado.
  let configuracaoClinica = null;
  try {
    configuracaoClinica = await obterClientePrisma(tenant)
      .configuracaoClinica.findUnique({ where: { id: "principal" } });
  } catch {
    configuracaoClinica = null;
  }
  const identidade = resolverIdentidadeClinica({
    tenant,
    configuracaoClinica,
  });

  return response.json({
    modo: "multi-tenant",
    slug: tenant.slug,
    nomeSistema: identidade.nome,
    nomeClinica: nomeRealClinica(identidade.nome),
    identidade: {
      nome: identidade.nome,
      endereco: identidade.endereco,
      telefone: identidade.telefone,
      cidade: identidade.cidade,
      estado: identidade.estado,
    },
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
