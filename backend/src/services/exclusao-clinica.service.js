// Exclusão definitiva de uma clínica pelo painel do dono.
//
// Apaga a clínica inteira: banco clinica_<slug>, pasta de arquivos
// backend/storage/<slug>/ e o registro do tenant no REGISTRO (domínios,
// tema e módulos caem em cascade). Serve para descartar clínica de
// teste/demonstração e recriá-la zerada, ou encerrar um cliente.
//
// Proteções (mesmo padrão da restauração de backup e da atualização
// da base):
// - confirmação digitando o nome exato da clínica (servidor verifica);
// - backup de segurança automático do estado atual (dump do banco +
//   arquivos + info.json em backups-seguranca/<slug>/<data_hora>/)
//   ANTES de apagar qualquer coisa — se o backup falhar, nada é
//   apagado;
// - clínica suspensa durante a operação; se algo falhar antes de
//   qualquer remoção, ela volta ao status anterior; se falhar depois
//   de remover parte, ela fica suspensa (nunca reativada sem banco);
// - só o banco clinica_<slug> daquela clínica é derrubado: o nome do
//   banco na URL do tenant é conferido contra o slug antes de rodar
//   qualquer coisa (nunca o REGISTRO, nunca outra clínica);
// - auditoria em ProvisionamentoLog (etapa "exclusao-clinica"). O log
//   tem onDelete: SetNull, então a auditoria sobrevive à exclusão do
//   tenant — e o detalhe carrega nome/slug da clínica, quem excluiu e
//   onde ficou o backup de segurança;
// - falha no meio devolve relatório claro do que foi removido e do
//   que restou, em vez de estado inconsistente silencioso;
// - trava contra exclusão duplicada da mesma clínica.

import fs from "node:fs/promises";

import { PrismaClient } from "@prisma/client";

import { obterClienteRegistro } from "../lib/registro.js";
import { desconectarClientePrisma } from "../lib/prisma-tenant.js";
import { invalidarCacheTenant } from "../middlewares/resolver-tenant.middleware.js";
import { pastaClinica, validarSlugArquivo } from "../lib/arquivos-clinica.js";
import { nomeBancoClinica } from "./provisionamento.service.js";
import { criarBackupSegurancaClinica } from "./restauracao-backup.service.js";

// Exclusões em andamento (uma por clínica; clique duplo não roda duas
// vezes na mesma clínica).
const exclusoesEmAndamento = new Set();

function erroExclusao(mensagem, statusCode = 400, codigo = "EXCLUSAO_CLINICA") {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  erro.codigo = codigo;
  return erro;
}

// O banco que será apagado tem que ser exatamente clinica_<slug>.
// Se a URL do tenant apontar para outro banco (registro, outra
// clínica, banco base), recusa antes de tocar em qualquer coisa.
export function validarBancoExclusao(slug, databaseUrl) {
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
    throw erroExclusao(
      "O banco configurado para esta clínica não confere com o esperado. Exclusão recusada por segurança.",
      409,
      "BANCO_NAO_CONFERE",
    );
  }
  return esperado;
}

function urlAdministracao() {
  const registroUrl = String(process.env.REGISTRO_DATABASE_URL || "").trim();
  if (!registroUrl) {
    throw erroExclusao("REGISTRO não configurado.", 500, "REGISTRO");
  }
  const url = new URL(registroUrl);
  url.pathname = "/postgres";
  url.search = "";
  return url.toString();
}

async function bancoExiste(nomeBanco) {
  const admin = new PrismaClient({ datasourceUrl: urlAdministracao() });
  try {
    const linhas = await admin.$queryRawUnsafe(
      `SELECT 1 FROM pg_database WHERE datname = '${nomeBanco}'`,
    );
    return linhas.length > 0;
  } finally {
    await admin.$disconnect();
  }
}

// Derruba só o banco da clínica (nome vem do slug validado e conferido
// contra a URL do tenant). Encerra conexões abertas antes, para o
// DROP não ficar esperando sessão presa.
async function apagarBancoClinica(nomeBanco) {
  const admin = new PrismaClient({ datasourceUrl: urlAdministracao() });
  try {
    await admin.$executeRawUnsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${nomeBanco}' AND pid <> pg_backend_pid()`,
    );
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
  } finally {
    await admin.$disconnect();
  }
}

// Retorna true se a auditoria foi gravada. Nunca lança: falha de
// auditoria não pode desfazer nem mascarar o resultado da operação,
// mas quem chama sabe (e avisa) se ela não foi registrada.
async function registrarAuditoria(registro, tenantId, status, detalhe) {
  try {
    await registro.provisionamentoLog.create({
      data: {
        tenantId: tenantId || null,
        etapa: "exclusao-clinica",
        status,
        detalhe: String(detalhe).slice(0, 1000),
      },
    });
    return true;
  } catch (error) {
    console.error("Não foi possível registrar auditoria da exclusão:", error);
    return false;
  }
}

function descreverProgresso(progresso) {
  const partes = [
    `banco de dados ${progresso.bancoRemovido ? "apagado" : "mantido"}`,
    `arquivos ${progresso.arquivosRemovidos ? "apagados" : "mantidos"}`,
    `registro da clínica ${progresso.registroRemovido ? "apagado" : "mantido"}`,
  ];
  return partes.join(", ");
}

// tenant: linha do REGISTRO (com dominios). confirmacaoNome: texto
// digitado no modal. usuarioEmail: dono autenticado (auditoria).
export async function excluirClinica(tenant, { confirmacaoNome, usuarioEmail }) {
  const slug = validarSlugArquivo(tenant.slug);
  const nomeBanco = validarBancoExclusao(slug, tenant.databaseUrl);
  const registro = await obterClienteRegistro();
  if (!registro) {
    throw erroExclusao("REGISTRO não configurado.", 500, "REGISTRO");
  }

  const identificacao = `Clínica "${tenant.nome}" (slug ${slug})`;

  if (String(confirmacaoNome || "") !== tenant.nome) {
    await registrarAuditoria(
      registro, tenant.id, "recusada",
      `Exclusão recusada: confirmação com nome divergente. ${identificacao}. ` +
      `Usuário: ${usuarioEmail || "desconhecido"}. Nada foi apagado.`,
    );
    throw erroExclusao(
      "Confirmação recusada: digite o nome exato da clínica para excluir.",
      400,
      "CONFIRMACAO_INVALIDA",
    );
  }

  // Clínica provisionando está no meio da criação (banco/migrations/
  // admin): excluir agora disputaria com o provisionamento. Ativa,
  // suspensa e desativada podem ser excluídas.
  if (tenant.status === "PROVISIONANDO") {
    throw erroExclusao(
      "Esta clínica ainda está sendo criada. Aguarde a criação terminar para excluí-la.",
      409,
      "ESTADO_INVALIDO",
    );
  }

  if (exclusoesEmAndamento.has(tenant.id)) {
    throw erroExclusao(
      "Já existe uma exclusão em andamento para esta clínica.",
      409,
      "EXCLUSAO_EM_ANDAMENTO",
    );
  }
  exclusoesEmAndamento.add(tenant.id);

  const statusAnterior = tenant.status;
  const progresso = {
    backupSeguranca: null,
    bancoRemovido: false,
    arquivosRemovidos: false,
    registroRemovido: false,
  };

  try {
    await registrarAuditoria(
      registro, tenant.id, "iniciada",
      `Exclusão iniciada por ${usuarioEmail || "desconhecido"}. ${identificacao}.`,
    );

    // 1. Backup de segurança do estado atual, antes de apagar
    //    qualquer coisa. Banco já inexistente (clínica quebrada) não
    //    trava a exclusão: o backup guarda arquivos + info.json e
    //    registra que o banco não existia.
    const bancoPresente = await bancoExiste(nomeBanco);
    progresso.backupSeguranca = await criarBackupSegurancaClinica(tenant, {
      motivo: "exclusao-clinica",
      usuarioEmail,
      bancoInexistente: !bancoPresente,
      detalhes: {
        dominios: (tenant.dominios || []).map((dominio) => dominio.host),
        statusAnterior,
        bancoExistia: bancoPresente,
      },
    });

    // 2. Suspende a clínica durante a exclusão e derruba conexões/
    //    caches dela (só dela).
    if (statusAnterior === "ATIVO") {
      await registro.tenant.update({
        where: { id: tenant.id },
        data: { status: "SUSPENSO" },
      });
    }
    await desconectarClientePrisma(tenant.id);
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);

    // 3. Banco da clínica.
    await apagarBancoClinica(nomeBanco);
    progresso.bancoRemovido = true;

    // 4. Arquivos da clínica (só storage/<slug>/).
    await fs.rm(pastaClinica(slug), { recursive: true, force: true });
    progresso.arquivosRemovidos = true;

    // 5. Registro do tenant (domínios, tema e módulos em cascade;
    //    logs de provisionamento/auditoria ficam, com tenantId nulo).
    await registro.tenant.delete({ where: { id: tenant.id } });
    progresso.registroRemovido = true;

    const auditoriaRegistrada = await registrarAuditoria(
      registro, null, "sucesso",
      `${identificacao} excluída por ${usuarioEmail || "desconhecido"}: ` +
      `${descreverProgresso(progresso)}. ` +
      `Backup de segurança do estado anterior em ${progresso.backupSeguranca}.`,
    );

    return {
      mensagem: `Clínica "${tenant.nome}" excluída.`,
      nome: tenant.nome,
      slug,
      backupSeguranca: progresso.backupSeguranca,
      removido: {
        banco: progresso.bancoRemovido,
        arquivos: progresso.arquivosRemovidos,
        registro: progresso.registroRemovido,
      },
      auditoriaRegistrada,
    };
  } catch (error) {
    const algoRemovido =
      progresso.bancoRemovido ||
      progresso.arquivosRemovidos ||
      progresso.registroRemovido;

    // Clínica que continua existindo: se nada foi removido, volta ao
    // status anterior; se parte já foi removida, fica suspensa para
    // ninguém entrar numa clínica sem banco/arquivos.
    if (!progresso.registroRemovido) {
      try {
        const atual = await registro.tenant.findUnique({
          where: { id: tenant.id },
        });
        if (atual) {
          const destino = algoRemovido ? "SUSPENSO" : statusAnterior;
          if (atual.status !== destino) {
            await registro.tenant.update({
              where: { id: tenant.id },
              data: { status: destino },
            });
          }
        }
      } catch (erroStatus) {
        console.error(
          "Não foi possível ajustar o status da clínica após falha na exclusão:",
          erroStatus,
        );
      }
    }

    await registrarAuditoria(
      registro,
      progresso.registroRemovido ? null : tenant.id,
      "erro",
      `Falha ao excluir ${identificacao} por ${usuarioEmail || "desconhecido"}: ` +
      `${error.message} Estado após a falha: ${descreverProgresso(progresso)}.` +
      (progresso.backupSeguranca
        ? ` Backup de segurança em ${progresso.backupSeguranca}.`
        : " Backup de segurança não foi concluído."),
    );

    if (error.statusCode) throw error;
    console.error("Falha na exclusão da clínica:", error);
    const erro = erroExclusao(
      `A exclusão falhou no meio. Estado atual: ${descreverProgresso(progresso)}.` +
        (progresso.backupSeguranca
          ? " O backup de segurança do estado anterior foi guardado no servidor."
          : " Nada foi apagado.") +
        (algoRemovido && !progresso.registroRemovido
          ? " A clínica ficou suspensa; tente excluir de novo para concluir."
          : ""),
      500,
      "EXCLUSAO_FALHOU",
    );
    erro.backupSeguranca = progresso.backupSeguranca;
    erro.removido = {
      banco: progresso.bancoRemovido,
      arquivos: progresso.arquivosRemovidos,
      registro: progresso.registroRemovido,
    };
    throw erro;
  } finally {
    await desconectarClientePrisma(tenant.id).catch(() => {});
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);
    exclusoesEmAndamento.delete(tenant.id);
  }
}
