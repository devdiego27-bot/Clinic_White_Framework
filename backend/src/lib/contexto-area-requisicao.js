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
/*
 * Acesso explícito entre áreas (2026-12-12) — uso interno e pontual.
 *
 * A baixa automática pode precisar do saldo da outra área do MESMO
 * produto (transferência registrada entre áreas). O proxy multi-área
 * sobrescreve `areaSistema` para a área ativa, o que corromperia essa
 * operação. Dentro deste escopo o proxy não filtra nem sobrescreve:
 * cada consulta/gravação precisa informar a área explicitamente.
 * Não usar em rotas de leitura/escrita comuns do usuário.
 */
export function executarComAcessoEntreAreas(callback) {
  const atual = armazenamentoArea.getStore();
  return armazenamentoArea.run(
    Object.freeze({
      areaAtiva: atual?.areaAtiva || null,
      acessoEntreAreas: true,
    }),
    callback,
  );
}

export function acessoEntreAreasAtivo() {
  return armazenamentoArea.getStore()?.acessoEntreAreas === true;
}
