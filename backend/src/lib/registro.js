// Acesso ao banco REGISTRO (central, só metadados).
//
// O REGISTRO só existe quando REGISTRO_DATABASE_URL está configurada.
// Sem ela, o framework opera em modo single-tenant (legado): o middleware
// de tenant não resolve nada e o singleton de lib/prisma.js continua sendo
// o banco único — é assim que os testes atuais e o deploy de uma clínica só
// continuam funcionando sem nenhuma mudança.
//
// O client do REGISTRO é gerado por:
//   npx prisma generate --schema prisma-registro/schema.prisma
// (saída em src/generated/registro-client, ignorada pelo git).

import {
  TODOS_MODULOS,
} from "./catalogo-modulos.js";

// Resolve a lista de módulos habilitados de um tenant a partir das linhas
// do REGISTRO (TenantModulo).
//
// Regra de compatibilidade com módulos novos do catálogo:
// - linha com habilitado=true  -> módulo habilitado;
// - linha com habilitado=false -> módulo desligado (decisão explícita do
//   painel do dono, nunca ressuscitada por aqui);
// - módulo do catálogo SEM linha -> habilitado por padrão. É o caso de
//   clínicas provisionadas antes de o módulo existir no catálogo
//   (ex.: "whatsapp"): elas ganham o módulo sem precisar de backfill, e o
//   painel do dono pode desligá-lo — quando isso acontece, o PUT de módulos
//   grava a linha com habilitado=false, então o desligamento persiste.
//
// Função pura (sem acesso ao banco) para ser testável sem REGISTRO.
export function resolverModulosTenant(linhasModulos) {
  const linhas = Array.isArray(linhasModulos) ? linhasModulos : [];

  const comLinha = new Set(
    linhas.map((linha) => String(linha.modulo)),
  );

  const habilitados = linhas
    .filter((linha) => linha.habilitado)
    .map((linha) => String(linha.modulo));

  const habilitadosSet = new Set(habilitados);

  // Módulos do catálogo sem nenhuma linha: entram habilitados por padrão.
  for (const modulo of TODOS_MODULOS) {
    if (!comLinha.has(modulo)) {
      habilitadosSet.add(modulo);
    }
  }

  // Devolve na ordem do catálogo (estável para o frontend e o painel).
  return TODOS_MODULOS.filter((modulo) => habilitadosSet.has(modulo));
}

// ---------------------------------------------------------------------------
// Normalização canônica de host (domínio).
//
// Um só lugar, usado na escrita (criação da clínica, adicionar domínio) e
// na leitura (resolver tenant por Host, cache, Caddy): o endereço digitado
// pode vir com esquema, porta, barra/path, maiúsculas e espaços —
// `marcella.localhost:8080`, `http://marcella.localhost:8080/`,
// `HTTPS://Marcella.Localhost:8080/login` — e tudo isso é o MESMO host
// `marcella.localhost`.
//
// Bug que motivou: o painel guardava `marcella.localhost:8080` exatamente
// como digitado (só trim + minúsculas), mas a resolução por Host procurava
// só `marcella.localhost` — o login respondia "Clínica não encontrada".
// A forma canônica guardada e comparada é sempre só o hostname minúsculo,
// sem esquema, sem porta, sem path/barra e sem ponto final.
//
// Devolve "" quando não dá para extrair um hostname (ex.: `http://`,
// `:8080`, texto com espaço no meio).
// ---------------------------------------------------------------------------
export function normalizarHost(valor) {
  const texto = String(valor ?? "").trim();

  if (!texto) return "";

  let candidato = texto;

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidato)) {
    candidato = `http://${candidato}`;
  }

  let hostname = "";

  try {
    hostname = new URL(candidato).hostname;
  } catch {
    return "";
  }

  // URL.hostname já vem minúsculo; o replace tira o ponto final de FQDN
  // (`clinica.exemplo.com.br.` -> `clinica.exemplo.com.br`).
  return hostname.toLowerCase().replace(/\.$/, "");
}

// Host válido depois de normalizado: cada rótulo com letras, números e
// hífen (sem começar/terminar com hífen), até 253 caracteres no total.
// Aceita host de um só rótulo (`localhost`, usado no desenvolvimento
// local) e literal IPv6 (`[::1]`). Rejeita o que a normalização esvaziou
// ou o que tem rótulo inválido (`foo..bar`, `-foo.com`, `foo_bar.com`).
export function validarHost(valor) {
  const host = normalizarHost(valor);

  if (!host || host.length > 253) return false;

  if (host.startsWith("[") && host.endsWith("]")) return true;

  return host
    .split(".")
    .every((rotulo) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(rotulo));
}

// Resolve o host que deve ser gravado no REGISTRO a partir do endereço
// digitado no painel e do tipo de domínio escolhido.
//
// Bug que motivou (VPS, 2026-12-11): ao criar a clínica com tipo
// SUBDOMINIO digitando só o rótulo (`marcellacaetano`), o host era
// gravado sem o domínio base. A resolução por Host e a autorização de
// certificado do Caddy procuram o endereço completo
// (`marcellacaetano.dmsolucoes.digital`), não encontram a clínica e o
// HTTPS do subdomínio falha.
//
// Regra:
// - SUBDOMINIO com DOMINIO_BASE definido: completa o endereço com o
//   domínio base (`marcellacaetano` -> `marcellacaetano.dmsolucoes.digital`);
//   se já vier completo (termina com `.DOMINIO_BASE`, ou é o próprio
//   domínio base), mantém como está — nunca duplica o sufixo.
// - PERSONALIZADO: nunca completa; guarda o endereço como digitado
//   (normalizado).
// - Sem DOMINIO_BASE (desenvolvimento local): mantém como digitado
//   (ex.: `marcella.localhost`).
//
// A entrada passa por normalizarHost antes (esquema/porta/path/caixa
// saem), e o DOMINIO_BASE também é normalizado. Quem chama continua
// validando o resultado com validarHost antes de gravar.
export function resolverHostDominio(
  host,
  tipoDominio,
  dominioBase = process.env.DOMINIO_BASE,
) {
  const hostNormalizado = normalizarHost(host);

  if (!hostNormalizado || tipoDominio !== "SUBDOMINIO") {
    return hostNormalizado;
  }

  // Literal IPv6 não é rótulo de subdomínio: mantém para a validação
  // de quem chama decidir.
  if (hostNormalizado.startsWith("[")) return hostNormalizado;

  const base = normalizarHost(dominioBase || "");

  if (!base || base.startsWith("[") || !validarHost(base)) {
    return hostNormalizado;
  }

  if (
    hostNormalizado === base ||
    hostNormalizado.endsWith(`.${base}`)
  ) {
    return hostNormalizado;
  }

  return `${hostNormalizado}.${base}`;
}

let clienteRegistro = null;
let avisoAusenciaEmitido = false;

export function registroConfigurado() {
  return Boolean(String(process.env.REGISTRO_DATABASE_URL || "").trim());
}

export async function obterClienteRegistro() {
  if (!registroConfigurado()) return null;

  if (!clienteRegistro) {
    const { PrismaClient } = await import(
      "../generated/registro-client/index.js"
    );

    clienteRegistro = new PrismaClient({
      datasourceUrl: process.env.REGISTRO_DATABASE_URL,
    });
  }

  return clienteRegistro;
}

export async function desconectarRegistro() {
  if (!clienteRegistro) return;

  const cliente = clienteRegistro;
  clienteRegistro = null;

  try {
    await cliente.$disconnect();
  } catch (error) {
    console.error("Não foi possível desconectar o REGISTRO:", error);
  }
}

// Resolve um tenant pelo host (normalizado: minúsculas, sem porta).
// Retorna null quando o REGISTRO não está configurado ou o host não existe.
// Nunca lança erro de "tenant não encontrado": quem decide a resposta
// (404 tenant_nao_encontrado) é o middleware.
export async function buscarTenantPorHost(host) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    if (!avisoAusenciaEmitido) {
      avisoAusenciaEmitido = true;
      console.warn(
        "REGISTRO_DATABASE_URL não configurada: operando em modo single-tenant (sem resolução por domínio).",
      );
    }

    return null;
  }

  return buscarTenantPorHostComRegistro(registro, host);
}

// Mesma resolução, com o cliente do REGISTRO injetado — é o que os testes
// usam (com um registro falso), sem precisar de banco real. O `host` aqui
// também aceita porta, esquema e maiúsculas: tudo passa por
// normalizarHost antes da consulta.
export async function buscarTenantPorHostComRegistro(registro, host) {
  if (!registro) return null;

  const hostNormalizado = normalizarHost(host);

  if (!hostNormalizado) return null;

  const dominio = await registro.dominio.findUnique({
    where: { host: hostNormalizado },
    include: {
      tenant: {
        include: {
          tema: true,
          modulos: true,
          dominios: true,
        },
      },
    },
  });

  if (!dominio?.tenant) return null;

  const tenant = dominio.tenant;

  return {
    id: tenant.id,
    slug: tenant.slug,
    nome: tenant.nome,
    nomeSistema: tenant.nomeSistema,
    status: tenant.status,
    // Acesso (assinatura / vitalício): a regra única de acesso
    // (lib/acesso-tenant.js) lê estes campos — sem eles, tudo pareceria
    // vitalício e a assinatura expirada nunca bloquearia.
    modeloAcesso: tenant.modeloAcesso,
    assinaturaInicio: tenant.assinaturaInicio,
    assinaturaFim: tenant.assinaturaFim,
    databaseUrl: tenant.databaseUrl,
    tema: tenant.tema
      ? {
          corPrimaria: tenant.tema.corPrimaria,
          corFundo: tenant.tema.corFundo,
          corTexto: tenant.tema.corTexto,
          fonteTitulo: tenant.tema.fonteTitulo,
          fonteTexto: tenant.tema.fonteTexto,
          logoUrl: tenant.tema.logoUrl,
          nomeExibicao: tenant.tema.nomeExibicao,
        }
      : null,
    modulos: resolverModulosTenant(tenant.modulos),
    dominios: tenant.dominios.map((item) => ({
      host: item.host,
      tipo: item.tipo,
      principal: item.principal,
    })),
  };
}

export async function listarTenantsAtivos() {
  const registro = await obterClienteRegistro();

  if (!registro) return [];

  const tenants = await registro.tenant.findMany({
    where: { status: "ATIVO" },
    select: { id: true, slug: true, nome: true, databaseUrl: true },
    orderBy: { slug: "asc" },
  });

  return tenants;
}
