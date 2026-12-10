// Middleware resolverTenant — primeiro middleware da API (antes das rotas).
//
// A cada requisição, descobre qual clínica está sendo acessada pelo Host e
// entrega o PrismaClient do banco daquela clínica — sem nunca misturar dados
// entre bancos.
//
// Regras:
// - Sem REGISTRO configurado: modo single-tenant, segue sem tenant
//   (compatibilidade com o deploy atual de uma clínica só e com os testes).
// - Host desconhecido: 404 { erro: "tenant_nao_encontrado" } — nunca cai
//   num banco padrão.
// - Tenant SUSPENSO/DESATIVADO: 403 { erro: "tenant_inativo" } e o cliente
//   Prisma em cache é desconectado.
// - Host conhecido e ATIVO (ou PROVISIONANDO, para a verificação de login
//   do provisionamento): req.tenant + req.prisma + contexto AsyncLocalStorage.

import { executarComContextoTenant } from "../lib/contexto-tenant.js";
import {
  estadoAcessoTenant,
} from "../lib/acesso-tenant.js";
import {
  buscarTenantPorHost,
  normalizarHost,
  registroConfigurado,
} from "../lib/registro.js";
import {
  desconectarClientePrisma,
  obterClientePrisma,
} from "../lib/prisma-tenant.js";

// Cache curto em memória: host -> { tenant, expiraEm }.
const cacheTenantPorHost = new Map();
const TTL_CACHE_MS = 60 * 1000;

export function invalidarCacheTenant(host) {
  if (host) {
    // A chave do cache é o host normalizado: invalidar com o valor
    // guardado (ou com porta/esquema) tem que atingir a mesma entrada que
    // a resolução criou.
    cacheTenantPorHost.delete(normalizarHost(host));
    return;
  }

  cacheTenantPorHost.clear();
}

async function resolverTenantComCache(host) {
  const hostNormalizado = normalizarHost(host);
  const agora = Date.now();
  const entrada = cacheTenantPorHost.get(hostNormalizado);

  if (entrada && entrada.expiraEm > agora) {
    return entrada.tenant;
  }

  const tenant = await buscarTenantPorHost(hostNormalizado);

  // Não cachear ausência: um host consultado antes da clínica existir
  // (ou antes do provisionamento terminar) ficaria "não encontrado" por
  // até 60s mesmo depois de criado — o login logo após criar a clínica
  // caía nesse buraco. Só resultados positivos entram no cache.
  if (tenant) {
    cacheTenantPorHost.set(hostNormalizado, {
      tenant,
      expiraEm: agora + TTL_CACHE_MS,
    });
  }

  return tenant;
}

export async function resolverTenant(request, response, next) {
  try {
    // Rotas do painel do Diego e de contexto público não passam por aqui
    // (são montadas antes deste middleware no app.js).
    if (!registroConfigurado()) {
      return next();
    }

    // Express já tira a porta em request.hostname; a normalização aqui
    // cobre o resto (maiúsculas, espaços, ponto final) e deixa a chave do
    // cache igual à usada na escrita.
    const host = normalizarHost(request.hostname || "");

    const tenant = await resolverTenantComCache(host);

    if (!tenant) {
      return response.status(404).json({
        erro: "tenant_nao_encontrado",
      });
    }

    // Regra única de acesso (lib/acesso-tenant.js): suspensão manual e
    // assinatura expirada/sem período válido bloqueiam aqui com 403 — a
    // suspensão manual com "tenant_inativo" e a assinatura com erro
    // distinto ("assinatura_expirada" / "assinatura_inativa") para a tela
    // de login mostrar o motivo.
    const acesso = estadoAcessoTenant(tenant);

    if (acesso.erro) {
      if (acesso.erro === "tenant_inativo") {
        await desconectarClientePrisma(tenant.id);
      }

      return response.status(403).json({
        erro: acesso.erro,
      });
    }

    const prisma = obterClientePrisma(tenant);

    request.tenant = {
      id: tenant.id,
      slug: tenant.slug,
      nome: tenant.nome,
      nomeSistema: tenant.nomeSistema,
      status: tenant.status,
      tema: tenant.tema,
      modulos: tenant.modulos,
    };

    request.prisma = prisma;

    return executarComContextoTenant(
      { tenant: request.tenant, prisma },
      next,
    );
  } catch (error) {
    console.error("Erro ao resolver o tenant:", error);

    return response.status(500).json({
      erro: "Não foi possível identificar a clínica.",
    });
  }
}
