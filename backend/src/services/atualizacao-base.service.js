// Atualização da base de uma clínica pelo painel do dono.
//
// O código do sistema é um só para todas as clínicas; o que é por base
// é a estrutura do banco de cada uma. "Atualizar a base" aplica as
// migrations pendentes (backend/prisma/migrations) no banco
// clinica_<slug> da clínica selecionada — ou em todas, uma por vez.
//
// Proteções (mesmo padrão da restauração de backup):
// - só o banco clinica_<slug> daquela clínica é tocado: o nome do
//   banco na URL do tenant é conferido contra o slug antes de rodar
//   qualquer coisa (nunca o REGISTRO, nunca outra clínica);
// - backup de segurança automático do estado atual (banco + arquivos)
//   antes de aplicar, reaproveitando o mecanismo da restauração;
// - clínica suspensa durante a atualização e devolvida ao status
//   anterior ao final, mesmo em caso de erro;
// - migration falhada anteriormente (registro sem conclusão) bloqueia
//   a atualização com erro claro — resolver é manual, não automático;
// - trava contra atualização duplicada da mesma clínica;
// - auditoria em ProvisionamentoLog (etapa "atualizacao-base").

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";

import { obterClienteRegistro } from "../lib/registro.js";
import { desconectarClientePrisma } from "../lib/prisma-tenant.js";
import { invalidarCacheTenant } from "../middlewares/resolver-tenant.middleware.js";
import { validarSlugArquivo } from "../lib/arquivos-clinica.js";
import {
  executarMigrationsBanco,
  nomeBancoClinica,
} from "./provisionamento.service.js";
import { criarBackupSegurancaClinica } from "./restauracao-backup.service.js";

const diretorioAtual = path.dirname(fileURLToPath(import.meta.url));
const pastaMigrations = path.resolve(diretorioAtual, "../../prisma/migrations");

// Atualizações em andamento (uma por clínica; clique duplo não roda
// migrations duas vezes no mesmo banco).
const atualizacoesEmAndamento = new Set();

function erroAtualizacao(mensagem, statusCode = 400, codigo = "ATUALIZACAO_BASE") {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  erro.codigo = codigo;
  return erro;
}

// Migrations que o código atual conhece (pastas em prisma/migrations,
// em ordem — o nome começa com a data, então ordenar o texto basta).
export async function listarMigrationsDisponiveis() {
  const entradas = await fs.readdir(pastaMigrations, { withFileTypes: true });
  return entradas
    .filter((entrada) => entrada.isDirectory())
    .map((entrada) => entrada.name)
    .sort();
}

// Compara as migrations do código com os registros de _prisma_migrations
// do banco da clínica. Aplicada = concluída e não revertida; falhada =
// começou e não concluiu nem foi revertida (o Prisma recusa aplicar
// novas por cima até resolver); pendente = está no código e não foi
// aplicada. Registros de migrations que não existem mais no código são
// ignorados (não são pendência).
export function compararMigrations(disponiveis, registros) {
  const aplicadas = [];
  const falhadas = [];

  for (const registro of registros || []) {
    const nome = String(registro.migration_name || "");
    if (!nome) continue;
    if (registro.finished_at && !registro.rolled_back_at) {
      aplicadas.push({
        nome,
        aplicadaEm: new Date(registro.finished_at).toISOString(),
      });
    } else if (!registro.finished_at && !registro.rolled_back_at) {
      falhadas.push(nome);
    }
  }

  const nomesAplicadas = new Set(aplicadas.map((item) => item.nome));
  const pendentes = (disponiveis || []).filter(
    (nome) => !nomesAplicadas.has(nome),
  );

  return {
    aplicadas: aplicadas.sort((a, b) => a.nome.localeCompare(b.nome)),
    pendentes,
    falhadas,
  };
}

// O banco que será atualizado tem que ser exatamente clinica_<slug>.
// Se a URL do tenant apontar para outro banco (registro, outra
// clínica, banco base), recusa antes de tocar em qualquer coisa.
export function validarBancoClinica(slug, databaseUrl) {
  const esperado = nomeBancoClinica(validarSlugArquivo(slug));
  let banco = "";
  try {
    banco = decodeURIComponent(
      new URL(databaseUrl).pathname.replace(/^\//, ""),
    );
  } catch {
    banco = "";
  }
  if (banco !== esperado) {
    throw erroAtualizacao(
      "O banco configurado para esta clínica não confere com o esperado. Atualização recusada por segurança.",
      409,
      "BANCO_NAO_CONFERE",
    );
  }
  return esperado;
}

async function lerRegistrosMigrations(databaseUrl) {
  const cliente = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    return await cliente.$queryRawUnsafe(
      `SELECT migration_name, finished_at, rolled_back_at
         FROM "_prisma_migrations"
        ORDER BY started_at ASC`,
    );
  } catch (error) {
    // Banco sem a tabela de migrations (nunca migrado): tudo pendente.
    if (/does not exist|42P01/i.test(String(error.message || ""))) {
      return null;
    }
    throw error;
  } finally {
    await cliente.$disconnect().catch(() => {});
  }
}

// Estado de atualização da base da clínica: o que já foi aplicado, o
// que está pendente e se está em dia. Só leitura — não suspende a
// clínica nem altera nada.
export async function estadoAtualizacaoBase(tenant) {
  validarBancoClinica(tenant.slug, tenant.databaseUrl);

  const [disponiveis, registros] = await Promise.all([
    listarMigrationsDisponiveis(),
    lerRegistrosMigrations(tenant.databaseUrl),
  ]);

  const { aplicadas, pendentes, falhadas } = compararMigrations(
    disponiveis,
    registros || [],
  );

  return {
    emDia: pendentes.length === 0 && falhadas.length === 0,
    totalDisponiveis: disponiveis.length,
    aplicadas,
    pendentes,
    falhadas,
  };
}

async function registrarAuditoria(registro, tenantId, status, detalhe) {
  try {
    await registro.provisionamentoLog.create({
      data: {
        tenantId,
        etapa: "atualizacao-base",
        status,
        detalhe: String(detalhe).slice(0, 1000),
      },
    });
  } catch (error) {
    console.error("Não foi possível registrar auditoria da atualização da base:", error);
  }
}

// Aplica as migrations pendentes na base da clínica.
// Retorna { resultado: "atualizado" | "ja-em-dia", aplicadasAgora,
//           estado, backupSeguranca, mensagem }.
export async function atualizarBaseClinica(tenant, { usuarioEmail } = {}) {
  validarBancoClinica(tenant.slug, tenant.databaseUrl);

  const registro = await obterClienteRegistro();
  if (!registro) {
    throw erroAtualizacao("REGISTRO não configurado.", 500, "REGISTRO");
  }

  if (tenant.status === "PROVISIONANDO" || tenant.status === "DESATIVADO") {
    throw erroAtualizacao(
      "Esta clínica não pode ter a base atualizada no estado atual.",
      409,
      "ESTADO_INVALIDO",
    );
  }

  if (atualizacoesEmAndamento.has(tenant.id)) {
    throw erroAtualizacao(
      "Já existe uma atualização de base em andamento para esta clínica.",
      409,
      "ATUALIZACAO_EM_ANDAMENTO",
    );
  }
  atualizacoesEmAndamento.add(tenant.id);

  const statusAnterior = tenant.status;
  let pastaSeguranca = null;

  try {
    const estadoAntes = await estadoAtualizacaoBase(tenant);

    if (estadoAntes.falhadas.length > 0) {
      await registrarAuditoria(
        registro, tenant.id, "recusada",
        `Atualização recusada por ${usuarioEmail || "desconhecido"}: ` +
        `migration(s) falhada(s) aguardando resolução manual: ${estadoAntes.falhadas.join(", ")}.`,
      );
      throw erroAtualizacao(
        `Existe uma atualização anterior que falhou no meio (${estadoAntes.falhadas.join(", ")}). ` +
        "Ela precisa ser resolvida manualmente antes de atualizar a base de novo. Nada foi alterado.",
        409,
        "MIGRATION_FALHADA",
      );
    }

    if (estadoAntes.pendentes.length === 0) {
      return {
        resultado: "ja-em-dia",
        aplicadasAgora: [],
        estado: estadoAntes,
        backupSeguranca: null,
        mensagem: "A base desta clínica já está em dia. Nada foi alterado.",
      };
    }

    // 1. Backup de segurança do estado atual, antes de tocar no banco.
    pastaSeguranca = await criarBackupSegurancaClinica(tenant, {
      motivo: "atualizacao-base",
      usuarioEmail,
      detalhes: { migrationsPendentes: estadoAntes.pendentes },
    });

    // 2. Suspende a clínica durante a atualização.
    if (statusAnterior === "ATIVO") {
      await registro.tenant.update({
        where: { id: tenant.id },
        data: { status: "SUSPENSO" },
      });
    }
    await desconectarClientePrisma(tenant.id);
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);

    // 3. Aplica as migrations pendentes só no banco desta clínica.
    await executarMigrationsBanco(tenant.databaseUrl);

    const estadoDepois = await estadoAtualizacaoBase(tenant);
    const aplicadasAgora = estadoAntes.pendentes.filter(
      (nome) => !estadoDepois.pendentes.includes(nome),
    );

    await registrarAuditoria(
      registro, tenant.id, "sucesso",
      `Base atualizada por ${usuarioEmail || "desconhecido"}: ` +
      `${aplicadasAgora.length} atualização(ões) aplicada(s) (${aplicadasAgora.join(", ") || "nenhuma"}). ` +
      `Backup de segurança do estado anterior em ${pastaSeguranca}.`,
    );

    return {
      resultado: "atualizado",
      aplicadasAgora,
      estado: estadoDepois,
      backupSeguranca: pastaSeguranca,
      mensagem:
        aplicadasAgora.length === 1
          ? "Base atualizada: 1 atualização aplicada."
          : `Base atualizada: ${aplicadasAgora.length} atualizações aplicadas.`,
    };
  } catch (error) {
    if (!error.codigo || error.codigo === "ATUALIZACAO_BASE") {
      await registrarAuditoria(
        registro, tenant.id, "erro",
        `Falha ao atualizar a base por ${usuarioEmail || "desconhecido"}: ${error.message}` +
        (pastaSeguranca ? ` Backup de segurança em ${pastaSeguranca}.` : ""),
      );
      console.error("Falha na atualização da base:", error);
      const erro = erroAtualizacao(
        "A atualização da base falhou. A clínica foi mantida como estava" +
          (pastaSeguranca
            ? " e o backup de segurança do estado anterior foi guardado no servidor."
            : "."),
        500,
        "ATUALIZACAO_FALHOU",
      );
      erro.backupSeguranca = pastaSeguranca;
      throw erro;
    }
    throw error;
  } finally {
    // Clínica de volta ao status anterior, sempre.
    try {
      const atual = await registro.tenant.findUnique({ where: { id: tenant.id } });
      if (atual && atual.status !== statusAnterior) {
        await registro.tenant.update({
          where: { id: tenant.id },
          data: { status: statusAnterior },
        });
      }
    } catch (error) {
      console.error("Não foi possível reativar a clínica após a atualização da base:", error);
    }
    await desconectarClientePrisma(tenant.id).catch(() => {});
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);
    atualizacoesEmAndamento.delete(tenant.id);
  }
}

// Atualiza a base de todas as clínicas (ativas e suspensas), uma por
// vez, em sequência: a falha de uma não trava as outras.
export async function atualizarTodasBases({ usuarioEmail } = {}) {
  const registro = await obterClienteRegistro();
  if (!registro) {
    throw erroAtualizacao("REGISTRO não configurado.", 500, "REGISTRO");
  }

  const tenants = await registro.tenant.findMany({
    where: { status: { in: ["ATIVO", "SUSPENSO"] } },
    include: { dominios: true },
    orderBy: { nome: "asc" },
  });

  const resultados = [];

  for (const tenant of tenants) {
    try {
      const resultado = await atualizarBaseClinica(tenant, { usuarioEmail });
      resultados.push({
        tenantId: tenant.id,
        nome: tenant.nome,
        slug: tenant.slug,
        resultado: resultado.resultado,
        aplicadasAgora: resultado.aplicadasAgora,
        pendentesRestantes: resultado.estado.pendentes.length,
        detalhe: resultado.mensagem,
        backupSeguranca: resultado.backupSeguranca,
      });
    } catch (error) {
      resultados.push({
        tenantId: tenant.id,
        nome: tenant.nome,
        slug: tenant.slug,
        resultado: "falhou",
        aplicadasAgora: [],
        pendentesRestantes: null,
        detalhe: error.message || "Erro desconhecido ao atualizar a base.",
        backupSeguranca: error.backupSeguranca || null,
      });
    }
  }

  return resultados;
}
