// Restauração do último backup de uma clínica (painel do dono).
//
// O backup diário (script backup-framework-v2.sh, rodando na VPS) grava
// no Google Drive, via rclone:
//   backups-framework/<Nome da clínica>/<AAAA-MM-DD_HHMM>/
//     clinica_<slug>.sql.gz   (dump do banco da clínica)
//     arquivos.tar.gz         (backend/storage/<slug>/ da clínica)
//
// Este serviço lê essa mesma pasta de dentro do backend, usando o rclone
// instalado na imagem e a config montada por volume somente leitura
// (ver docker-compose.yml / docs/deploy-vps.md). Nenhuma credencial é
// logada ou devolvida: a config do rclone nunca é lida por este código,
// só passada ao binário pelo ambiente.
//
// Proteções:
// - confirmação digitando o nome exato da clínica;
// - backup de segurança automático do estado atual (banco + arquivos)
//   antes de tocar em qualquer coisa, guardado localmente;
// - clínica suspensa durante a restauração e devolvida ao status
//   anterior ao final, mesmo em caso de erro;
// - se a restauração falhar depois de o banco ser derrubado, o estado
//   anterior é restaurado a partir do backup de segurança;
// - só o banco clinica_<slug> e storage/<slug>/ daquela clínica são
//   tocados; slug validado e entradas do tar conferidas contra
//   path traversal;
// - tudo registrado em ProvisionamentoLog (quem, quando, qual backup).

import { execFile, spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import zlib from "node:zlib";

import { PrismaClient } from "@prisma/client";

import { obterClienteRegistro } from "../lib/registro.js";
import { desconectarClientePrisma } from "../lib/prisma-tenant.js";
import { invalidarCacheTenant } from "../middlewares/resolver-tenant.middleware.js";
import {
  PASTA_BACKEND,
  pastaClinica,
  raizStorage,
  validarSlugArquivo,
} from "../lib/arquivos-clinica.js";
import {
  executarMigrationsBanco,
  nomeBancoClinica,
} from "./provisionamento.service.js";

const executarArquivo = promisify(execFile);

const PADRAO_PASTA_BACKUP = /^\d{4}-\d{2}-\d{2}_\d{4}$/;

// Restaurações em andamento (uma por clínica; o painel é de um dono só,
// mas clique duplo não pode derrubar o banco duas vezes).
const restauracoesEmAndamento = new Set();

function erroRestauracao(mensagem, statusCode = 400, codigo = "RESTAURACAO") {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  erro.codigo = codigo;
  return erro;
}

function configBackup() {
  return {
    binarioRclone: String(process.env.BACKUP_RCLONE_BIN || "rclone").trim(),
    remote: String(process.env.BACKUP_RCLONE_REMOTE || "gdrive").trim(),
    pastaDrive: String(
      process.env.BACKUP_DRIVE_PASTA || "backups-framework",
    ).trim(),
    pastaSeguranca: process.env.BACKUP_SEGURANCA_DIR
      ? path.resolve(process.env.BACKUP_SEGURANCA_DIR)
      : path.join(PASTA_BACKEND, "backups-seguranca"),
  };
}

// Mesma regra do script de backup: nome da clínica com "/" trocado por "-".
export function nomePastaClinicaDrive(nome) {
  return String(nome || "").replaceAll("/", "-").trim();
}

// Escolhe a pasta de backup mais recente (AAAA-MM-DD_HHMM ordena como
// texto). Ignora qualquer outra coisa que esteja na pasta da clínica.
export function escolherUltimoBackup(nomesPastas) {
  const validas = (nomesPastas || [])
    .map((nome) => String(nome).replace(/\/$/, ""))
    .filter((nome) => PADRAO_PASTA_BACKUP.test(nome))
    .sort();
  return validas.length ? validas[validas.length - 1] : null;
}

// O nome da pasta de backup é gravado pelo script no relógio da VPS
// (UTC): o backup das 03:00 de Brasília nasce "AAAA-MM-DD_0600". Os
// nomes continuam em UTC de propósito — ordenam como texto, a escolha
// do último backup e a restauração não mudam, e backups antigos e
// novos seguem a mesma regra, sem ambiguidade de transição. Só a
// EXIBIÇÃO converte para America/Sao_Paulo, aqui no backend, para o
// painel mostrar o horário que Diego reconhece.
export function dataHoraBrasiliaDoBackup(nomePasta) {
  const casamento = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})$/.exec(
    String(nomePasta || ""),
  );
  if (!casamento) return null;
  const [, ano, mes, dia, hora, minuto] = casamento;
  const instante = new Date(
    Date.UTC(Number(ano), Number(mes) - 1, Number(dia), Number(hora), Number(minuto)),
  );
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  const valor = (tipo) => partes.find((p) => p.type === tipo)?.value || "";
  return `${valor("year")}-${valor("month")}-${valor("day")} ${valor("hour")}:${valor("minute")}`;
}

// O pacote de arquivos precisa conter só a pasta da própria clínica:
// qualquer entrada absoluta, com ".." ou de outra clínica recusa o backup.
export function validarEntradasTar(entradas, slug) {
  for (const entradaBruta of entradas || []) {
    const entrada = String(entradaBruta).trim();
    if (!entrada) continue;
    if (
      path.isAbsolute(entrada) ||
      entrada.split("/").includes("..") ||
      (entrada !== slug && !entrada.startsWith(`${slug}/`))
    ) {
      return false;
    }
  }
  return true;
}

async function executarRclone(argumentos, { timeout = 120_000 } = {}) {
  const { binarioRclone } = configBackup();
  try {
    const { stdout } = await executarArquivo(binarioRclone, argumentos, {
      timeout,
      maxBuffer: 32 * 1024 * 1024,
      env: process.env,
    });
    return stdout;
  } catch (error) {
    if (error.code === "ENOENT") {
      throw erroRestauracao(
        "Acesso ao Google Drive não configurado no servidor (rclone não encontrado).",
        503,
        "DRIVE_NAO_CONFIGURADO",
      );
    }
    const stderr = String(error.stderr || "");
    if (/directory not found|not found/i.test(stderr)) {
      throw erroRestauracao(
        "Nenhum backup encontrado para esta clínica no Drive.",
        404,
        "BACKUP_NAO_ENCONTRADO",
      );
    }
    // Nunca devolver stderr cru: pode conter caminho de config.
    console.error("Falha no rclone (restauração de backup):", stderr.slice(0, 500));
    throw erroRestauracao(
      "Não foi possível acessar os backups no Google Drive. Confira a configuração do servidor.",
      502,
      "DRIVE_INACESSIVEL",
    );
  }
}

function caminhoDriveClinica(tenant) {
  const { remote, pastaDrive } = configBackup();
  return `${remote}:${pastaDrive}/${nomePastaClinicaDrive(tenant.nome)}`;
}

// Consulta o último backup da clínica no Drive.
// Retorna { backup: "2026-12-12_1041", dataHora, tamanhoBytes,
//           arquivosIncluidos } ou lança erro com statusCode.
export async function obterUltimoBackup(tenant) {
  validarSlugArquivo(tenant.slug);
  const base = caminhoDriveClinica(tenant);

  // lsjson recursivo: lista os arquivos de todas as pastas de backup da
  // clínica. (lsf já voltou vazio no Drive com escopo drive.file;
  // a listagem recursiva é a que funciona em produção.)
  const saida = await executarRclone(["lsjson", "--recursive", base]);

  let itens;
  try {
    itens = JSON.parse(saida);
  } catch {
    throw erroRestauracao(
      "Não foi possível ler a lista de backups no Drive.",
      502,
      "DRIVE_INACESSIVEL",
    );
  }

  const porPasta = new Map();
  for (const item of itens) {
    if (item.IsDir) continue;
    const partes = String(item.Path || "").split("/");
    if (partes.length !== 2) continue;
    const [pasta, arquivo] = partes;
    if (!porPasta.has(pasta)) porPasta.set(pasta, []);
    porPasta.get(pasta).push({ arquivo, tamanho: Number(item.Size || 0) });
  }

  const nomeBanco = nomeBancoClinica(tenant.slug);
  const pastasComBanco = [...porPasta.entries()]
    .filter(([, arquivos]) =>
      arquivos.some((a) => a.arquivo === `${nomeBanco}.sql.gz`),
    )
    .map(([pasta]) => pasta);

  const ultima = escolherUltimoBackup(pastasComBanco);
  if (!ultima) {
    throw erroRestauracao(
      "Nenhum backup encontrado para esta clínica no Drive.",
      404,
      "BACKUP_NAO_ENCONTRADO",
    );
  }

  const arquivos = porPasta.get(ultima);
  return {
    backup: ultima,
    // Exibição em horário de Brasília (o nome da pasta segue em UTC).
    dataHora: dataHoraBrasiliaDoBackup(ultima),
    tamanhoBytes: arquivos.reduce((soma, a) => soma + a.tamanho, 0),
    arquivosIncluidos: arquivos.some((a) => a.arquivo === "arquivos.tar.gz"),
  };
}

// --- Banco de dados --------------------------------------------------------

function parametrosConexao(databaseUrl) {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname,
    porta: url.port || "5432",
    usuario: decodeURIComponent(url.username),
    senha: decodeURIComponent(url.password),
    banco: decodeURIComponent(url.pathname.replace(/^\//, "")),
  };
}

function ambientePg(senha) {
  return { ...process.env, PGPASSWORD: senha };
}

// pg_dump do banco atual, comprimido, para o arquivo de destino.
async function dumpBancoGzip(databaseUrl, destino) {
  const p = parametrosConexao(databaseUrl);
  const processo = spawn(
    "pg_dump",
    ["-h", p.host, "-p", p.porta, "-U", p.usuario, "-d", p.banco,
     "--no-owner", "--no-privileges"],
    { env: ambientePg(p.senha) },
  );
  let stderr = "";
  processo.stderr.on("data", (trecho) => { stderr += trecho; });
  const fim = new Promise((resolve, reject) => {
    processo.on("error", reject);
    processo.on("close", (codigo) =>
      codigo === 0
        ? resolve()
        : reject(new Error(`pg_dump falhou (código ${codigo}): ${stderr.slice(0, 300)}`)),
    );
  });
  await pipeline(processo.stdout, zlib.createGzip(), createWriteStream(destino));
  await fim;
}

// Restaura um dump .sql.gz num banco recém-criado (vazio).
async function restaurarDumpGzip(databaseUrl, arquivoGz, pastaTemp) {
  const p = parametrosConexao(databaseUrl);
  const arquivoSql = path.join(pastaTemp, "restauracao.sql");
  await pipeline(
    createReadStream(arquivoGz),
    zlib.createGunzip(),
    createWriteStream(arquivoSql),
  );
  await executarArquivo(
    "psql",
    ["-h", p.host, "-p", p.porta, "-U", p.usuario, "-d", p.banco,
     "-v", "ON_ERROR_STOP=1", "-q", "-f", arquivoSql],
    { env: ambientePg(p.senha), timeout: 10 * 60_000, maxBuffer: 32 * 1024 * 1024 },
  );
}

function urlAdministracao() {
  const registroUrl = String(process.env.REGISTRO_DATABASE_URL || "").trim();
  if (!registroUrl) {
    throw erroRestauracao("REGISTRO não configurado.", 500, "REGISTRO");
  }
  const url = new URL(registroUrl);
  url.pathname = "/postgres";
  url.search = "";
  return url.toString();
}

// Derruba e recria o banco da clínica (só ele; nome vem do slug validado).
async function recriarBancoClinica(nomeBanco) {
  const admin = new PrismaClient({ datasourceUrl: urlAdministracao() });
  try {
    await admin.$executeRawUnsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${nomeBanco}' AND pid <> pg_backend_pid()`,
    );
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${nomeBanco}"`);
  } finally {
    await admin.$disconnect();
  }
}

// --- Arquivos --------------------------------------------------------------

async function listarEntradasTar(arquivoTar) {
  const { stdout } = await executarArquivo("tar", ["-tzf", arquivoTar], {
    timeout: 120_000,
    maxBuffer: 32 * 1024 * 1024,
  }).catch(() => {
    throw erroRestauracao(
      "O pacote de arquivos do backup está corrompido.",
      422,
      "BACKUP_CORROMPIDO",
    );
  });
  return stdout.split("\n").map((linha) => linha.trim()).filter(Boolean);
}

async function empacotarArquivosClinica(slug, destino) {
  const pasta = pastaClinica(slug);
  const existe = await fs.stat(pasta).then(() => true).catch(() => false);
  if (existe) {
    await executarArquivo(
      "tar",
      ["-czf", destino, "-C", raizStorage(), slug],
      { timeout: 5 * 60_000 },
    );
  } else {
    await executarArquivo("tar", ["-czf", destino, "--files-from", "/dev/null"]);
  }
}

// Substitui storage/<slug>/ pelo conteúdo do pacote (já validado).
// O staging fica DENTRO do storage: em produção ele é um volume
// montado e mover pasta para /tmp falharia (EXDEV, sistemas de
// arquivos diferentes) — visto na validação local.
async function restaurarArquivosClinica(slug, arquivoTar) {
  const staging = path.join(
    raizStorage(),
    `.restauracao-${slug}-${Date.now()}`,
  );
  await fs.mkdir(staging, { recursive: true });
  try {
    await executarArquivo("tar", ["-xzf", arquivoTar, "-C", staging], {
      timeout: 5 * 60_000,
    });

    const destino = pastaClinica(slug);
    const anterior = path.join(staging, "arquivos-anteriores");
    const existeAtual = await fs.stat(destino).then(() => true).catch(() => false);
    if (existeAtual) await fs.rename(destino, anterior);
    const extraida = path.join(staging, slug);
    const existeExtraida = await fs.stat(extraida).then(() => true).catch(() => false);
    if (existeExtraida) {
      await fs.rename(extraida, destino);
    } else {
      // Pacote vazio (clínica ainda sem arquivos no backup): pasta vazia.
      await fs.mkdir(destino, { recursive: true });
    }
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

// --- Auditoria -------------------------------------------------------------

async function registrarAuditoria(registro, tenantId, status, detalhe) {
  try {
    await registro.provisionamentoLog.create({
      data: {
        tenantId,
        etapa: "restauracao-backup",
        status,
        detalhe: String(detalhe).slice(0, 1000),
      },
    });
  } catch (error) {
    console.error("Não foi possível registrar auditoria da restauração:", error);
  }
}

function carimboAgora() {
  const agora = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}_${p(agora.getHours())}${p(agora.getMinutes())}${p(agora.getSeconds())}`;
}

// Backup de segurança do estado atual da clínica (banco + arquivos +
// info.json) em backups-seguranca/<slug>/<data_hora>/. Reaproveitado
// pela restauração de backup e pela atualização da base (migrations):
// antes de qualquer operação que mexe no banco da clínica, o estado
// atual fica guardado localmente para poder voltar atrás.
export async function criarBackupSegurancaClinica(
  tenant,
  { motivo, usuarioEmail, detalhes = {}, bancoInexistente = false } = {},
) {
  const slug = validarSlugArquivo(tenant.slug);
  const nomeBanco = nomeBancoClinica(slug);
  const { pastaSeguranca: raizSeguranca } = configBackup();
  const pastaSeguranca = path.join(raizSeguranca, slug, carimboAgora());
  await fs.mkdir(pastaSeguranca, { recursive: true });
  // bancoInexistente: exclusão de clínica cujo banco já não existe —
  // guarda arquivos + info.json (registrando a ausência) em vez de
  // falhar no pg_dump e travar a operação.
  if (!bancoInexistente) {
    await dumpBancoGzip(
      tenant.databaseUrl,
      path.join(pastaSeguranca, `${nomeBanco}.sql.gz`),
    );
  }
  await empacotarArquivosClinica(
    slug,
    path.join(pastaSeguranca, "arquivos.tar.gz"),
  );
  await fs.writeFile(
    path.join(pastaSeguranca, "info.json"),
    JSON.stringify(
      {
        clinica: tenant.nome,
        slug,
        motivo: motivo || null,
        ...detalhes,
        usuario: usuarioEmail || null,
        criadoEm: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  return pastaSeguranca;
}

// --- Restauração completa --------------------------------------------------

// tenant: linha do REGISTRO (com dominios). confirmacaoNome: texto
// digitado no modal. usuarioEmail: dono autenticado (auditoria).
export async function restaurarUltimoBackup(tenant, { confirmacaoNome, usuarioEmail }) {
  const slug = validarSlugArquivo(tenant.slug);
  const nomeBanco = nomeBancoClinica(slug);
  const registro = await obterClienteRegistro();
  if (!registro) {
    throw erroRestauracao("REGISTRO não configurado.", 500, "REGISTRO");
  }

  if (String(confirmacaoNome || "") !== tenant.nome) {
    await registrarAuditoria(
      registro, tenant.id, "recusada",
      `Confirmação com nome divergente recusada. Usuário: ${usuarioEmail || "desconhecido"}.`,
    );
    throw erroRestauracao(
      "Confirmação recusada: digite o nome exato da clínica para restaurar.",
      400,
      "CONFIRMACAO_INVALIDA",
    );
  }

  if (tenant.status === "PROVISIONANDO" || tenant.status === "DESATIVADO") {
    throw erroRestauracao(
      "Esta clínica não pode ser restaurada no estado atual.",
      409,
      "ESTADO_INVALIDO",
    );
  }

  if (restauracoesEmAndamento.has(tenant.id)) {
    throw erroRestauracao(
      "Já existe uma restauração em andamento para esta clínica.",
      409,
      "RESTAURACAO_EM_ANDAMENTO",
    );
  }
  restauracoesEmAndamento.add(tenant.id);

  const statusAnterior = tenant.status;
  const pastaTemp = await fs.mkdtemp(path.join(os.tmpdir(), "restaurar-backup-"));
  let backup = null;
  let pastaSeguranca = null;
  let bancoDerrubado = false;

  try {
    // 1. Localiza e baixa o último backup (antes de tocar na clínica).
    backup = await obterUltimoBackup(tenant);
    const origem = `${caminhoDriveClinica(tenant)}/${backup.backup}`;
    await executarRclone(["copy", origem, pastaTemp], { timeout: 10 * 60_000 });

    const arquivoBanco = path.join(pastaTemp, `${nomeBanco}.sql.gz`);
    const arquivoArquivos = path.join(pastaTemp, "arquivos.tar.gz");
    const temArquivos = await fs.stat(arquivoArquivos).then(() => true).catch(() => false);

    // Valida o pacote antes de suspender a clínica.
    await pipeline(createReadStream(arquivoBanco), zlib.createGunzip(), async (fonte) => {
      for await (const _trecho of fonte) { /* só valida o gzip */ }
    }).catch(() => {
      throw erroRestauracao(
        "O arquivo do banco no backup está corrompido. Nada foi alterado.",
        422,
        "BACKUP_CORROMPIDO",
      );
    });
    if (temArquivos) {
      const entradas = await listarEntradasTar(arquivoArquivos);
      if (!validarEntradasTar(entradas, slug)) {
        throw erroRestauracao(
          "O pacote de arquivos do backup contém caminhos inválidos. Nada foi alterado.",
          422,
          "BACKUP_INVALIDO",
        );
      }
    }

    // 2. Backup de segurança do estado atual (banco + arquivos).
    pastaSeguranca = await criarBackupSegurancaClinica(tenant, {
      motivo: "restauracao-backup",
      usuarioEmail,
      detalhes: { backupRestaurado: backup.backup },
    });

    // 3. Suspende a clínica durante a restauração.
    if (statusAnterior === "ATIVO") {
      await registro.tenant.update({
        where: { id: tenant.id },
        data: { status: "SUSPENSO" },
      });
    }
    await desconectarClientePrisma(tenant.id);
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);

    // 4. Banco: recria vazio e restaura o dump; migrations por cima
    //    (backup antigo ganha as tabelas novas do sistema atual).
    bancoDerrubado = true;
    await recriarBancoClinica(nomeBanco);
    await restaurarDumpGzip(tenant.databaseUrl, arquivoBanco, pastaTemp);
    await executarMigrationsBanco(tenant.databaseUrl);

    // 5. Arquivos da clínica (se o backup tiver o pacote).
    if (temArquivos) {
      await restaurarArquivosClinica(slug, arquivoArquivos);
    }

    await registrarAuditoria(
      registro, tenant.id, "sucesso",
      `Backup ${backup.backup} restaurado por ${usuarioEmail || "desconhecido"}. ` +
      `Arquivos ${temArquivos ? "restaurados" : "não incluídos no backup (mantidos os atuais)"}. ` +
      `Backup de segurança do estado anterior em ${pastaSeguranca}.`,
    );

    return {
      mensagem: `Backup de ${backup.dataHora} restaurado com sucesso.`,
      backup: backup.backup,
      dataHora: backup.dataHora,
      arquivosRestaurados: temArquivos,
      backupSeguranca: pastaSeguranca,
    };
  } catch (error) {
    // Falhou depois de derrubar o banco: volta ao estado anterior a
    // partir do backup de segurança, para a clínica não ficar vazia.
    if (bancoDerrubado && pastaSeguranca) {
      try {
        await recriarBancoClinica(nomeBanco);
        await restaurarDumpGzip(
          tenant.databaseUrl,
          path.join(pastaSeguranca, `${nomeBanco}.sql.gz`),
          pastaTemp,
        );
        await executarMigrationsBanco(tenant.databaseUrl);
        const pacoteSeguranca = path.join(pastaSeguranca, "arquivos.tar.gz");
        const entradas = await listarEntradasTar(pacoteSeguranca);
        if (validarEntradasTar(entradas, slug)) {
          await restaurarArquivosClinica(slug, pacoteSeguranca);
        }
        console.error("Restauração falhou; estado anterior recuperado do backup de segurança.");
      } catch (erroRollback) {
        console.error("Falha também ao recuperar o estado anterior:", erroRollback);
      }
    }

    await registrarAuditoria(
      registro, tenant.id, "erro",
      `Falha ao restaurar ${backup ? `o backup ${backup.backup}` : "backup"} ` +
      `por ${usuarioEmail || "desconhecido"}: ${error.message}` +
      (pastaSeguranca ? ` Backup de segurança em ${pastaSeguranca}.` : ""),
    );

    if (error.statusCode) throw error;
    console.error("Falha na restauração de backup:", error);
    throw erroRestauracao(
      "A restauração falhou e a clínica foi mantida no estado anterior. Veja os logs do painel.",
      500,
      "RESTAURACAO_FALHOU",
    );
  } finally {
    // 6. Clínica de volta ao status anterior, sempre.
    try {
      const atual = await registro.tenant.findUnique({ where: { id: tenant.id } });
      if (atual && atual.status !== statusAnterior) {
        await registro.tenant.update({
          where: { id: tenant.id },
          data: { status: statusAnterior },
        });
      }
    } catch (error) {
      console.error("Não foi possível reativar a clínica após a restauração:", error);
    }
    await desconectarClientePrisma(tenant.id).catch(() => {});
    for (const dominio of tenant.dominios || []) invalidarCacheTenant(dominio.host);
    restauracoesEmAndamento.delete(tenant.id);
    await fs.rm(pastaTemp, { recursive: true, force: true }).catch(() => {});
  }
}
