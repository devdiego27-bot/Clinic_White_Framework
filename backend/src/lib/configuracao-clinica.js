// Regras da ConfiguracaoClinica (singleton id "principal" no banco da
// clínica) compartilhadas entre a rota da clínica (só leitura agora) e o
// painel do dono (único lugar que pode gravar o modelo).
//
// Modo -> áreas habilitadas (sempre consistentes: o modo DERIVA as áreas):
//   HARMONIZACAO -> [HARMONIZACAO]
//   ODONTOLOGIA  -> [ODONTOLOGIA]
//   AMBOS        -> [HARMONIZACAO, ODONTOLOGIA]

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
      nomeSistema: "Sistema da clínica",
      modoClinica: "AMBOS",
      areasHabilitadas: ["HARMONIZACAO", "ODONTOLOGIA"],
    },
  });
}

// Grava o modelo da clínica (modo + nome). As áreas são derivadas do modo.
export async function atualizarConfiguracaoClinica(clientePrisma, dados) {
  const modoClinica = normalizarModoClinica(dados?.modoClinica);

  if (!modoClinica) {
    throw new Error("MODO_CLINICA_INVALIDO");
  }

  const nomeSistema = normalizarNomeSistema(dados?.nomeSistema);

  const campos = {
    modoClinica,
    areasHabilitadas: AREAS_POR_MODO[modoClinica],
  };

  if (nomeSistema !== undefined) {
    campos.nomeSistema = nomeSistema;
  }

  return clientePrisma.configuracaoClinica.upsert({
    where: { id: CONFIGURACAO_ID },
    update: campos,
    create: {
      id: CONFIGURACAO_ID,
      nomeSistema: nomeSistema || "Sistema da clínica",
      ...campos,
    },
  });
}
