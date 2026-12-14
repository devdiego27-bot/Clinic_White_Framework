// Regras da ConfiguracaoClinica (singleton id "principal" no banco da
// clínica) compartilhadas entre a rota da clínica (só leitura agora) e o
// painel do dono (único lugar que pode gravar o modelo).
//
// Modo -> áreas habilitadas (sempre consistentes: o modo DERIVA as áreas):
//   HARMONIZACAO -> [HARMONIZACAO]
//   ODONTOLOGIA  -> [ODONTOLOGIA]
//   AMBOS        -> [HARMONIZACAO, ODONTOLOGIA]

import { NOME_SISTEMA_GENERICO } from "../utils/nome-sistema.js";

export const CONFIGURACAO_ID = "principal";

export const MODOS_CLINICA = ["HARMONIZACAO", "ODONTOLOGIA", "AMBOS"];

const modosPermitidos = new Set(MODOS_CLINICA);

export const AREAS_POR_MODO = {
  HARMONIZACAO: ["HARMONIZACAO"],
  ODONTOLOGIA: ["ODONTOLOGIA"],
  AMBOS: ["HARMONIZACAO", "ODONTOLOGIA"],
};

export function normalizarModoClinica(valor) {
  const modo = String(valor || "").trim().toUpperCase();

  return modosPermitidos.has(modo) ? modo : null;
}

export function normalizarNomeSistema(valor) {
  if (valor === undefined || valor === null) {
    return undefined;
  }

  const nome = String(valor).trim();

  if (nome.length < 2) {
    throw new Error("NOME_SISTEMA_INVALIDO");
  }

  if (nome.length > 80) {
    throw new Error("NOME_SISTEMA_LONGO");
  }

  return nome;
}

export async function obterOuCriarConfiguracao(clientePrisma) {
  const existente = await clientePrisma.configuracaoClinica.findUnique({
    where: { id: CONFIGURACAO_ID },
  });

  if (existente) {
    return existente;
  }

  return clientePrisma.configuracaoClinica.create({
    data: {
      id: CONFIGURACAO_ID,
      nomeSistema: NOME_SISTEMA_GENERICO,
      modoClinica: "AMBOS",
      areasHabilitadas: ["HARMONIZACAO", "ODONTOLOGIA"],
    },
  });
}

// Campos de identidade da clínica (documentos): texto opcional,
// vazio limpa o campo (documento omite a linha em vez de presumir).
export const CAMPOS_IDENTIDADE_CLINICA = [
  "nomeClinica",
  "endereco",
  "telefone",
  "cnpj",
  "cidade",
  "estado",
];

export function normalizarIdentidadeClinica(dados) {
  const campos = {};
  for (const campo of CAMPOS_IDENTIDADE_CLINICA) {
    if (dados?.[campo] === undefined) continue;
    const valor = dados[campo] === null ? "" : String(dados[campo]).trim();
    if (valor.length > 200) {
      throw new Error("IDENTIDADE_CLINICA_LONGA");
    }
    campos[campo] = valor
      ? campo === "estado"
        ? valor.toUpperCase().slice(0, 2)
        : valor
      : null;
  }
  return campos;
}

// Grava o modelo da clínica (modo + nome + identidade). As áreas são
// derivadas do modo.
export async function atualizarConfiguracaoClinica(clientePrisma, dados) {
  const modoClinica = normalizarModoClinica(dados?.modoClinica);

  if (!modoClinica) {
    throw new Error("MODO_CLINICA_INVALIDO");
  }

  const nomeSistema = normalizarNomeSistema(dados?.nomeSistema);

  const campos = {
    modoClinica,
    areasHabilitadas: AREAS_POR_MODO[modoClinica],
    ...normalizarIdentidadeClinica(dados),
  };

  if (nomeSistema !== undefined) {
    campos.nomeSistema = nomeSistema;
  }

  return clientePrisma.configuracaoClinica.upsert({
    where: { id: CONFIGURACAO_ID },
    update: campos,
    create: {
      id: CONFIGURACAO_ID,
      nomeSistema: nomeSistema || NOME_SISTEMA_GENERICO,
      ...campos,
    },
  });
}
