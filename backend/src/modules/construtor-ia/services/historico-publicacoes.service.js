import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const diretorioAtual =
  path.dirname(
    fileURLToPath(import.meta.url),
  );

const raizProjeto =
  path.resolve(
    diretorioAtual,
    "../../../../..",
  );

const pastaExecucoes =
  path.join(
    raizProjeto,
    ".ai-builder",
    "execucoes-publicacao",
  );

function ehObjeto(valor) {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

function texto(valor) {
  if (typeof valor !== "string") {
    return null;
  }

  const resultado = valor.trim();

  return resultado || null;
}

function obterModulo(execucao) {
  const publicacao =
    ehObjeto(execucao.publicacao)
      ? execucao.publicacao
      : {};

  const modulo =
    ehObjeto(publicacao.modulo)
      ? publicacao.modulo
      : {};

  const nome =
    texto(modulo.nome) ??
    texto(execucao.moduloNome) ??
    texto(execucao.modulo);

  const titulo =
    texto(modulo.titulo) ??
    texto(execucao.moduloTitulo) ??
    nome ??
    "Módulo não identificado";

  return {
    nome,
    titulo,
  };
}

function obterMigration(execucao) {
  const publicacao =
    ehObjeto(execucao.publicacao)
      ? execucao.publicacao
      : {};

  const migration =
    publicacao.migration ??
    execucao.migration;

  if (ehObjeto(migration)) {
    return (
      texto(migration.nome) ??
      texto(migration.id)
    );
  }

  return texto(migration);
}

function obterPublicacaoId(execucao) {
  const publicacao =
    ehObjeto(execucao.publicacao)
      ? execucao.publicacao
      : {};

  return (
    texto(publicacao.publicacaoId) ??
    texto(execucao.publicacaoId)
  );
}

function obterResponsavel(execucao) {
  if (typeof execucao.responsavel === "string") {
    return texto(execucao.responsavel) ?? "Sistema automático";
  }

  if (ehObjeto(execucao.responsavel)) {
    return (
      texto(execucao.responsavel.nome) ??
      texto(execucao.responsavel.email) ??
      "Sistema automático"
    );
  }

  if (ehObjeto(execucao.usuario)) {
    return (
      texto(execucao.usuario.nome) ??
      texto(execucao.usuario.email) ??
      "Sistema automático"
    );
  }

  return "Sistema automático";
}

function obterErro(execucao) {
  if (!ehObjeto(execucao.erro)) {
    return null;
  }

  return {
    codigo:
      texto(execucao.erro.codigo),

    mensagem:
      texto(execucao.erro.mensagem) ??
      texto(execucao.erro.message),
  };
}

function normalizarExecucao(execucao, nomeArquivo) {
  return {
    execucaoId:
      texto(execucao.execucaoId) ??
      path.basename(nomeArquivo, ".json"),

    preparacaoId:
      texto(execucao.preparacaoId),

    estado:
      texto(execucao.estado) ??
      "DESCONHECIDO",

    sucesso:
      typeof execucao.sucesso === "boolean"
        ? execucao.sucesso
        : null,

    modulo:
      obterModulo(execucao),

    publicacaoId:
      obterPublicacaoId(execucao),

    migration:
      obterMigration(execucao),

    responsavel:
      obterResponsavel(execucao),

    iniciadoEm:
      texto(execucao.iniciadoEm) ??
      texto(execucao.criadoEm),

    atualizadoEm:
      texto(execucao.atualizadoEm),

    finalizadoEm:
      texto(execucao.finalizadoEm) ??
      texto(execucao.concluidoEm),

    erro:
      obterErro(execucao),
  };
}

function timestampExecucao(execucao) {
  const data =
    execucao.finalizadoEm ??
    execucao.atualizadoEm ??
    execucao.iniciadoEm;

  if (!data) {
    return 0;
  }

  const resultado =
    Date.parse(data);

  return Number.isNaN(resultado)
    ? 0
    : resultado;
}

async function listarArquivos() {
  try {
    const entradas =
      await fs.readdir(
        pastaExecucoes,
        {
          withFileTypes: true,
        },
      );

    return entradas
      .filter(
        (entrada) =>
          entrada.isFile() &&
          entrada.name.endsWith(".json"),
      )
      .map(
        (entrada) =>
          entrada.name,
      );
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function lerExecucao(nomeArquivo) {
  const caminho =
    path.join(
      pastaExecucoes,
      nomeArquivo,
    );

  try {
    const conteudo =
      await fs.readFile(
        caminho,
        "utf8",
      );

    const execucao =
      JSON.parse(conteudo);

    if (!ehObjeto(execucao)) {
      return null;
    }

    return normalizarExecucao(
      execucao,
      nomeArquivo,
    );
  } catch (error) {
    console.warn(
      `Execução ignorada: ${nomeArquivo}. ${error.message}`,
    );

    return null;
  }
}

export async function listarHistoricoPublicacoes() {
  const arquivos =
    await listarArquivos();

  const resultados =
    await Promise.all(
      arquivos.map(lerExecucao),
    );

  const itens =
    resultados
      .filter(Boolean)
      .sort(
        (primeiro, segundo) =>
          timestampExecucao(segundo) -
          timestampExecucao(primeiro),
      );

  return {
    itens,
    total: itens.length,
    geradoEm: new Date().toISOString(),
  };
}
