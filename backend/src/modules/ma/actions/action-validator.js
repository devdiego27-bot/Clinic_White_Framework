import {
  obterAcaoMa,
} from "./action-registry.js";

import {
  moduloPermitidoMa,
} from "../core/ma-permissions.service.js";

import {
  validarAcaoMa,
} from "../schemas/action.schema.js";

export function prepararAcaoMa({
  body,
  contexto,
  actionsEnabled,
}) {
  const solicitacao =
    validarAcaoMa(body);

  const definicao =
    obterAcaoMa(
      solicitacao.acao,
    );

  if (!definicao) {
    const erro =
      new Error(
        "MA_ACAO_DESCONHECIDA",
      );

    erro.statusCode = 400;

    throw erro;
  }

  if (
    definicao.nivel ===
    "PROIBIDO"
  ) {
    const erro =
      new Error(
        "MA_ACAO_PROIBIDA",
      );

    erro.statusCode = 403;

    throw erro;
  }

  if (
    !moduloPermitidoMa(
      contexto,
      definicao.modulo,
    )
  ) {
    const erro =
      new Error(
        "MA_MODULO_NAO_PERMITIDO",
      );

    erro.statusCode = 403;

    throw erro;
  }

  return {
    id:
      definicao.id,

    nivel:
      definicao.nivel,

    modulo:
      definicao.modulo,

    requerConfirmacao:
      definicao
        .requerConfirmacao,

    confirmada:
      solicitacao.confirmacao,

    payload:
      solicitacao.payload,

    estado:
      definicao
        .requerConfirmacao &&
      !solicitacao.confirmacao
        ? "AGUARDANDO_CONFIRMACAO"
        : "VALIDADA",

    execucao: {
      habilitada:
        Boolean(
          actionsEnabled,
        ),

      realizada:
        false,
    },
  };
}
