const DEFINICOES = {
  CONSULTAR_MINHA_AGENDA: {
    nivel:
      "CONSULTA",

    modulo:
      "AGENDA",

    requerConfirmacao:
      false,
  },

  BUSCAR_PACIENTE: {
    nivel:
      "CONSULTA",

    modulo:
      "PACIENTES",

    requerConfirmacao:
      false,
  },

  CONSULTAR_ESTOQUE: {
    nivel:
      "CONSULTA",

    modulo:
      "PRODUTOS",

    requerConfirmacao:
      false,
  },

  CRIAR_AGENDAMENTO: {
    nivel:
      "CONFIRMACAO",

    modulo:
      "AGENDA",

    requerConfirmacao:
      true,
  },

  REMARCAR_AGENDAMENTO: {
    nivel:
      "CONFIRMACAO",

    modulo:
      "AGENDA",

    requerConfirmacao:
      true,
  },

  GERAR_EVOLUCAO_RASCUNHO: {
    nivel:
      "CLINICO",

    modulo:
      "PACIENTES",

    requerConfirmacao:
      true,
  },

  SALVAR_EVOLUCAO_APROVADA: {
    nivel:
      "CLINICO",

    modulo:
      "PACIENTES",

    requerConfirmacao:
      true,
  },

  EXECUTAR_SQL: {
    nivel:
      "PROIBIDO",

    modulo:
      null,

    requerConfirmacao:
      false,
  },

  EXECUTAR_SHELL: {
    nivel:
      "PROIBIDO",

    modulo:
      null,

    requerConfirmacao:
      false,
  },

  ALTERAR_PERMISSOES: {
    nivel:
      "PROIBIDO",

    modulo:
      null,

    requerConfirmacao:
      false,
  },

  EXCLUIR_PRONTUARIO: {
    nivel:
      "PROIBIDO",

    modulo:
      "PACIENTES",

    requerConfirmacao:
      false,
  },
};

export const ACOES_MA =
  Object.freeze(
    Object.fromEntries(
      Object.entries(
        DEFINICOES,
      ).map(
        ([id, valor]) => [
          id,
          Object.freeze({
            id,
            ...valor,
          }),
        ],
      ),
    ),
  );

export function obterAcaoMa(id) {
  return (
    ACOES_MA[
      String(id || "")
        .trim()
        .toUpperCase()
    ] ||
    null
  );
}

export function listarAcoesMa() {
  return Object.values(
    ACOES_MA,
  );
}
