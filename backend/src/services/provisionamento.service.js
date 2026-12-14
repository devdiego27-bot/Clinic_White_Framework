// Provisionamento de clínicas: criar banco, rodar migrations, criar admin.
//
// O provisionamento roda a partir do painel do Diego e usa o REGISTRO como
// fonte de verdade. Falha em qualquer passo -> rollback (apaga o banco
// criado e o registro do tenant) e erro visível no painel.
//
// Pré-requisitos de ambiente:
// - REGISTRO_DATABASE_URL: conexão do banco REGISTRO (o usuário precisa ter
//   permissão de CREATE DATABASE no servidor Postgres — é a mesma conexão
//   usada para criar o banco da clínica).
// - O `prisma migrate deploy` usa o schema da clínica
//   (backend/prisma/schema.prisma) contra o banco novo.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";

import { obterClienteRegistro } from "../lib/registro.js";
import {
  resolverHostDominio,
  validarHost,
} from "../lib/registro.js";
import { obterClientePrisma } from "../lib/prisma-tenant.js";
import { garantirPastaClinica } from "../lib/arquivos-clinica.js";
import { garantirEstruturasDocumentosClinica } from "./seed-documentos-prescritor.js";
import { garantirEstruturaRecibo } from "./seed-documentos-recibo.js";
import { criarHashSenha } from "../utils/senha.js";
import {
  MODULOS_BASE,
  MODULOS_OPCIONAIS,
  TODOS_MODULOS,
  validarConjuntoModulos,
} from "../lib/catalogo-modulos.js";

const executarArquivo = promisify(execFile);

const diretorioAtual = path.dirname(fileURLToPath(import.meta.url));
const caminhoSchemaClinica = path.resolve(
  diretorioAtual,
  "../../prisma/schema.prisma",
);

// CLI do Prisma empacotado com o backend. Em produção a imagem precisa
// manter o pacote `prisma` instalado (ver docker-compose.yml / Dockerfile:
// o `npm prune --omit=dev` do Dockerfile original removeria o CLI e o
// runner de migrations deixaria de funcionar).
const caminhoCliPrisma = path.resolve(
  diretorioAtual,
  "../../node_modules/prisma/build/index.js",
);

export function validarSlug(slug) {
  return /^[a-z0-9][a-z0-9-]{2,40}$/.test(String(slug || ""));
}

export function nomeBancoClinica(slug) {
  return `clinica_${slug.replaceAll("-", "_")}`;
}

function montarDatabaseUrl(baseUrl, database) {
  const url = new URL(baseUrl);
  url.pathname = `/${encodeURIComponent(database)}`;
  url.search = "";
  return url.toString();
}

function obterUrlAdministracao() {
  const registroUrl = String(process.env.REGISTRO_DATABASE_URL || "").trim();

  if (!registroUrl) {
    throw new Error("REGISTRO_DATABASE_URL não configurada.");
  }

  // Conexão ao banco de manutenção `postgres` do mesmo servidor.
  return montarDatabaseUrl(registroUrl, "postgres");
}

async function registrarLog(registro, tenantId, etapa, status, detalhe) {
  if (!registro) return;

  try {
    await registro.provisionamentoLog.create({
      data: { tenantId: tenantId || null, etapa, status, detalhe: detalhe || null },
    });
  } catch (error) {
    console.error("Não foi possível registrar o log de provisionamento:", error);
  }
}

async function criarBanco(nomeBanco) {
  const admin = new PrismaClient({
    datasourceUrl: obterUrlAdministracao(),
  });

  try {
    // nomeBanco vem de slug validado ([a-z0-9-]) — sem risco de injeção.
    const existentes = await admin.$queryRawUnsafe(
      `SELECT 1 FROM pg_database WHERE datname = '${nomeBanco}'`,
    );

    if (existentes.length > 0) {
      throw new Error(`O banco ${nomeBanco} já existe.`);
    }

    await admin.$executeRawUnsafe(`CREATE DATABASE "${nomeBanco}"`);
  } finally {
    await admin.$disconnect();
  }
}

async function apagarBanco(nomeBanco) {
  const admin = new PrismaClient({
    datasourceUrl: obterUrlAdministracao(),
  });

  try {
    await admin.$executeRawUnsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${nomeBanco}'`,
    );
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
  } catch (error) {
    console.error(`Não foi possível apagar o banco ${nomeBanco}:`, error);
  } finally {
    await admin.$disconnect();
  }
}

// Exportado para a restauração de backup (migrations por cima do dump).
export async function executarMigrationsBanco(databaseUrl) {
  const { stdout, stderr } = await executarArquivo(
    process.execPath,
    [
      caminhoCliPrisma,
      "migrate",
      "deploy",
      "--schema",
      caminhoSchemaClinica,
    ],
    {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      timeout: 5 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  return { stdout, stderr };
}

async function criarAdminClinica(clienteClinica, { nome, email, senhaTemporaria, nomeSistema, nomeClinica }) {
  const hash = await criarHashSenha(senhaTemporaria);

  await clienteClinica.$transaction(async (tx) => {
    await tx.configuracaoClinica.upsert({
      where: { id: "principal" },
      update: { nomeSistema, nomeClinica: nomeClinica || null },
      create: {
        id: "principal",
        nomeSistema,
        nomeClinica: nomeClinica || null,
        modoClinica: "AMBOS",
        areasHabilitadas: ["HARMONIZACAO", "ODONTOLOGIA"],
      },
    });

    await tx.usuario.create({
      data: {
        nome,
        email,
        senha: hash,
        perfil: "ADMIN",
        profissao: "OUTRO",
        areaInicial: "ODONTOLOGIA",
        areasPermitidas: ["HARMONIZACAO", "ODONTOLOGIA"],
        modulosPermitidos: [],
        ativo: true,
        exigirTrocaSenha: true,
      },
    });
  });
}

// Provisiona uma clínica nova (chamado pelo painel do Diego).
// Retorna o tenant criado. Lança erro com rollback já executado.
export async function provisionarClinica({
  slug,
  nome,
  nomeSistema,
  host,
  tipoDominio = "SUBDOMINIO",
  adminNome,
  adminEmail,
  senhaTemporaria,
  modulosOpcionais = MODULOS_OPCIONAIS,
}) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    throw new Error("REGISTRO não configurado (REGISTRO_DATABASE_URL).");
  }

  if (!validarSlug(slug)) {
    throw new Error(
      "Slug inválido: use apenas letras minúsculas, números e hífen (3 a 41 caracteres).",
    );
  }

  const modulosHabilitados = [...MODULOS_BASE, ...modulosOpcionais];
  const validacao = validarConjuntoModulos(modulosHabilitados);

  if (!validacao.valido) {
    throw new Error(validacao.erro);
  }

  // O domínio pode chegar com porta, esquema, barra ou maiúsculas
  // (`marcella.localhost:8080`, `http://marcella.localhost:8080/`): guarda
  // só o hostname canônico, senão a resolução por Host (que procura sem
  // porta) nunca encontra a clínica e o login responde "Clínica não
  // encontrada". Com tipo SUBDOMINIO e DOMINIO_BASE definido, só o
  // rótulo digitado (`marcellacaetano`) é completado com o domínio
  // base — sem isso o host gravado nunca casa com o endereço completo
  // que o navegador e o Caddy procuram.
  const hostNormalizado = resolverHostDominio(host, tipoDominio);

  if (!validarHost(hostNormalizado)) {
    throw new Error(
      "Domínio inválido: informe só o endereço (ex.: clinica.exemplo.com.br ou marcella.localhost).",
    );
  }

  const nomeBanco = nomeBancoClinica(slug);
  const databaseUrl = montarDatabaseUrl(
    process.env.REGISTRO_DATABASE_URL,
    nomeBanco,
  );

  let tenant = null;
  let bancoCriado = false;

  try {
    const [slugExistente, hostExistente] = await Promise.all([
      registro.tenant.findUnique({ where: { slug } }),
      registro.dominio.findUnique({
        where: { host: hostNormalizado },
      }),
    ]);

    if (slugExistente) throw new Error(`Já existe uma clínica com o slug "${slug}".`);
    if (hostExistente) throw new Error(`O domínio "${hostNormalizado}" já está em uso.`);

    tenant = await registro.tenant.create({
      data: {
        slug,
        nome,
        nomeSistema,
        status: "PROVISIONANDO",
        databaseUrl,
      },
    });

    await registrarLog(registro, tenant.id, "criar_banco", "ok", `Banco ${nomeBanco}`);
    await criarBanco(nomeBanco);
    bancoCriado = true;

    await registrarLog(registro, tenant.id, "migrate_deploy", "ok", "Rodando migrations da clínica");
    await executarMigrationsBanco(databaseUrl);

    const clienteClinica = obterClientePrisma({
      id: tenant.id,
      databaseUrl,
    });

    await registrarLog(registro, tenant.id, "criar_admin", "ok", `Admin ${adminEmail}`);
    await criarAdminClinica(clienteClinica, {
      nome: adminNome,
      email: adminEmail,
      senhaTemporaria,
      nomeSistema,
      nomeClinica: nome,
    });

    // Semeia tipos + modelos do prescritor (receita, fórmula,
    // exames/cirurgias, atestado odontológico) e do atestado da
    // Harmonização: sem eles, a emissão da clínica nova falha 422.
    await registrarLog(registro, tenant.id, "seed_documentos", "ok", "Tipos e modelos do prescritor e atestados");
    await garantirEstruturasDocumentosClinica(clienteClinica);

    // Idem para o Recibo de Pagamento (tipo + modelo padrão nas duas
    // áreas): sem ele, o PDF do recibo da clínica nova falha com 422.
    await garantirEstruturaRecibo(clienteClinica);

    await registro.$transaction([
      registro.dominio.create({
        data: {
          tenantId: tenant.id,
          host: hostNormalizado,
          tipo: tipoDominio,
          principal: true,
        },
      }),
      registro.tema.create({
        data: { tenantId: tenant.id },
      }),
      // Persiste uma linha para TODOS os módulos do catálogo — não só para
      // os habilitados. A resolução de módulos ("resolverModulosTenant")
      // trata módulo sem linha como habilitado por padrão (para clínicas
      // antigas ganharem módulos novos do catálogo sem backfill); se a
      // criação só gravasse os habilitados, um módulo deliberadamente
      // fora da lista (ex.: marketing) voltaria ligado.
      ...TODOS_MODULOS.map((modulo) =>
        registro.tenantModulo.create({
          data: {
            tenantId: tenant.id,
            modulo,
            habilitado: modulosHabilitados.includes(modulo),
          },
        }),
      ),
      registro.tenant.update({
        where: { id: tenant.id },
        data: { status: "ATIVO" },
      }),
    ]);

    // Pasta de arquivos da clínica (storage/<slug>/): nasce com a
    // clínica; uploads também criam subpastas sob demanda.
    await garantirPastaClinica(slug);

    await registrarLog(registro, tenant.id, "provisionamento", "ok", "Clínica provisionada");

    return await registro.tenant.findUnique({
      where: { id: tenant.id },
      include: { dominios: true, tema: true, modulos: true },
    });
  } catch (error) {
    await registrarLog(registro, tenant?.id, "provisionamento", "erro", error.message);

    if (tenant) {
      try {
        await registro.tenant.delete({ where: { id: tenant.id } });
      } catch (erroRollback) {
        console.error("Falha no rollback do tenant no REGISTRO:", erroRollback);
      }
    }

    if (bancoCriado) {
      await apagarBanco(nomeBanco);
    }

    throw error;
  }
}

// Runner de migrations em todos os bancos (deploy novo).
// Retorna o relatório por clínica: ok / falhou / pulou.
export async function executarMigrationsTodosTenants() {
  const registro = await obterClienteRegistro();

  if (!registro) {
    throw new Error("REGISTRO não configurado (REGISTRO_DATABASE_URL).");
  }

  const tenants = await registro.tenant.findMany({
    where: { status: "ATIVO" },
    select: { id: true, slug: true, databaseUrl: true },
    orderBy: { slug: "asc" },
  });

  const relatorio = [];

  for (const tenant of tenants) {
    try {
      const { stdout } = await executarMigrationsBanco(tenant.databaseUrl);
      const semNovas = /No migrations/i.test(stdout) || /already up to date/i.test(stdout);

      relatorio.push({
        tenantId: tenant.id,
        slug: tenant.slug,
        resultado: semNovas ? "pulou" : "ok",
        detalhe: semNovas ? "Banco já estava atualizado." : "Migrations aplicadas.",
      });

      await registrarLog(
        registro,
        tenant.id,
        "migrate_deploy",
        "ok",
        relatorio.at(-1).detalhe,
      );
    } catch (error) {
      relatorio.push({
        tenantId: tenant.id,
        slug: tenant.slug,
        resultado: "falhou",
        detalhe: error.message?.slice(0, 500) || "Erro desconhecido.",
      });

      await registrarLog(
        registro,
        tenant.id,
        "migrate_deploy",
        "erro",
        relatorio.at(-1).detalhe,
      );
    }
  }

  return relatorio;
}
