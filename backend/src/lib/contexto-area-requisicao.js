import {
  AsyncLocalStorage,
} from "node:async_hooks";

const armazenamentoArea =
  new AsyncLocalStorage();

const areasPermitidas =
  new Set([
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ]);

export function executarComContextoArea(
  areaAtiva,
  callback,
) {
  const areaNormalizada =
    String(
      areaAtiva ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    !areasPermitidas.has(
      areaNormalizada,
    )
  ) {
    const erro =
      new Error(
        "A area ativa informada para o contexto da requisicao e invalida.",
      );

    erro.statusCode =
      400;

    erro.codigo =
      "AREA_ATIVA_INVALIDA";

    throw erro;
  }

  return armazenamentoArea.run(
    Object.freeze({
      areaAtiva:
        areaNormalizada,
    }),
    callback,
  );
}

export function obterAreaAtivaContexto() {
  const contexto =
    armazenamentoArea
      .getStore();

  return contexto?.areaAtiva ||
    null;
}