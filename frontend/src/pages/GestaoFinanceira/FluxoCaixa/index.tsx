import axios from "axios";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  FiArrowDownLeft,
  FiArrowUpRight,
  FiRefreshCw,
  FiTrendingDown,
  FiTrendingUp,
} from "react-icons/fi";

import {
  obterFluxoCaixa,
} from "../../../services/gestao-financeira";

import type {
  FluxoCaixa as DadosFluxoCaixa,
} from "../../../types/gestao-financeira";

import "./fluxo-caixa.css";

const nomesFormaPagamento: Record<
  string,
  string
> = {
  DINHEIRO: "Dinheiro",
  PIX: "PIX",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Misto",
  OUTRO: "Outro",
};

function obterPrimeiroDiaMesAtual() {
  const agora =
    new Date();

  const ano =
    agora.getFullYear();

  const mes =
    String(
      agora.getMonth() + 1,
    ).padStart(
      2,
      "0",
    );

  return `${ano}-${mes}-01`;
}

function obterDataAtual() {
  const agora =
    new Date();

  const ano =
    agora.getFullYear();

  const mes =
    String(
      agora.getMonth() + 1,
    ).padStart(
      2,
      "0",
    );

  const dia =
    String(
      agora.getDate(),
    ).padStart(
      2,
      "0",
    );

  return `${ano}-${mes}-${dia}`;
}

function formatarMoeda(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(
    Number(valor || 0),
  );
}

function formatarMes(
  mes: string,
) {
  const data =
    new Date(
      `${mes}-01T00:00:00.000Z`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return mes;
  }

  const texto =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      },
    ).format(data);

  return (
    texto.charAt(0).toUpperCase() +
    texto.slice(1)
  );
}

function obterMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    return (
      error.response?.data
        ?.erro ||
      "Não foi possível carregar o fluxo de caixa."
    );
  }

  return "Não foi possível carregar o fluxo de caixa.";
}

function FluxoCaixa() {
  const [
    dados,
    setDados,
  ] = useState<DadosFluxoCaixa | null>(
    null,
  );

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    erro,
    setErro,
  ] = useState("");

  const [
    dataInicio,
    setDataInicio,
  ] = useState(
    obterPrimeiroDiaMesAtual(),
  );

  const [
    dataFim,
    setDataFim,
  ] = useState(
    obterDataAtual(),
  );

  const [
    periodoAplicado,
    setPeriodoAplicado,
  ] = useState({
    dataInicio:
      obterPrimeiroDiaMesAtual(),

    dataFim:
      obterDataAtual(),
  });

  const carregar =
    useCallback(
      async () => {
        try {
          setCarregando(true);
          setErro("");

          const resposta =
            await obterFluxoCaixa(
              periodoAplicado,
            );

          setDados(resposta);
        } catch (error) {
          setErro(
            obterMensagemErro(
              error,
            ),
          );
        } finally {
          setCarregando(
            false,
          );
        }
      },
      [
        periodoAplicado,
      ],
    );

  useEffect(
    () => {
      void carregar();
    },
    [
      carregar,
    ],
  );

  function aplicarPeriodo(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setPeriodoAplicado({
      dataInicio,
      dataFim,
    });
  }

  const semMovimento =
    dados !== null &&
    dados.realizado.entradas === 0 &&
    dados.realizado.saidas === 0 &&
    dados.previsto.entradas === 0 &&
    dados.previsto.saidas === 0;

  return (
    <section className="financial-content-card fluxo-caixa-card">
      <header className="financial-content-header">
        <div>
          <span className="financial-eyebrow">
            Contas a receber e a pagar
          </span>

          <h2>
            Fluxo de caixa
          </h2>

          <p>
            Entradas e saídas efetivamente
            realizadas no período, a partir
            dos pagamentos registrados, e
            valores previstos das parcelas
            em aberto com vencimento no
            período. Não há saldo inicial
            cadastrado: o saldo é o do
            período consultado.
          </p>
        </div>

        <button
          type="button"
          className="financial-primary-button"
          onClick={() =>
            void carregar()
          }
          disabled={carregando}
        >
          <FiRefreshCw />

          Atualizar
        </button>
      </header>

      <form
        className="fluxo-caixa-periodo"
        onSubmit={aplicarPeriodo}
      >
        <label>
          <span>
            De
          </span>

          <input
            type="date"
            value={dataInicio}
            onChange={(event) =>
              setDataInicio(
                event.target.value,
              )
            }
            required
          />
        </label>

        <label>
          <span>
            Até
          </span>

          <input
            type="date"
            value={dataFim}
            onChange={(event) =>
              setDataFim(
                event.target.value,
              )
            }
            required
          />
        </label>

        <button
          type="submit"
          disabled={carregando}
        >
          Aplicar período
        </button>
      </form>

      {erro && (
        <div
          className="fluxo-caixa-error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {carregando ? (
        <div className="fluxo-caixa-loading">
          Carregando fluxo de caixa...
        </div>
      ) : !dados ? (
        <div className="fluxo-caixa-empty">
          Não foi possível carregar o
          fluxo de caixa.
        </div>
      ) : (
        <>
          {semMovimento && (
            <div className="fluxo-caixa-empty-note">
              Não há movimentações financeiras
              no período selecionado: nenhum
              pagamento registrado e nenhuma
              parcela em aberto com vencimento
              neste período.
            </div>
          )}

          <div className="fluxo-caixa-resumo">
            <article className="fluxo-caixa-resumo-card entrada">
              <span>
                <FiArrowDownLeft />
                Entradas realizadas
              </span>

              <strong>
                {formatarMoeda(
                  dados.realizado.entradas,
                )}
              </strong>

              <small>
                Pagamentos recebidos no
                período
              </small>
            </article>

            <article className="fluxo-caixa-resumo-card saida">
              <span>
                <FiArrowUpRight />
                Saídas realizadas
              </span>

              <strong>
                {formatarMoeda(
                  dados.realizado.saidas,
                )}
              </strong>

              <small>
                Pagamentos efetuados no
                período
              </small>
            </article>

            <article
              className={`fluxo-caixa-resumo-card saldo ${
                dados.realizado.saldo < 0
                  ? "negativo"
                  : ""
              }`}
            >
              <span>
                {dados.realizado.saldo < 0 ? (
                  <FiTrendingDown />
                ) : (
                  <FiTrendingUp />
                )}
                Saldo realizado
              </span>

              <strong>
                {formatarMoeda(
                  dados.realizado.saldo,
                )}
              </strong>

              <small>
                Entradas menos saídas no
                período
              </small>
            </article>

            <article className="fluxo-caixa-resumo-card previsto">
              <span>
                Entradas previstas
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto.entradas,
                )}
              </strong>

              <small>
                Parcelas a receber com
                vencimento no período
              </small>
            </article>

            <article className="fluxo-caixa-resumo-card previsto">
              <span>
                Saídas previstas
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto.saidas,
                )}
              </strong>

              <small>
                Parcelas a pagar com
                vencimento no período
              </small>
            </article>

            <article
              className={`fluxo-caixa-resumo-card saldo-previsto ${
                dados.previsto.saldo < 0
                  ? "negativo"
                  : ""
              }`}
            >
              <span>
                Saldo previsto
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto.saldo,
                )}
              </strong>

              <small>
                Previsto de entradas menos
                saídas no período
              </small>
            </article>
          </div>

          <h3>
            Por mês
          </h3>

          <div className="fluxo-caixa-tabela-wrapper">
            <table className="fluxo-caixa-tabela">
              <thead>
                <tr>
                  <th>
                    Mês
                  </th>

                  <th>
                    Entradas
                  </th>

                  <th>
                    Saídas
                  </th>

                  <th>
                    Saldo
                  </th>
                </tr>
              </thead>

              <tbody>
                {dados.porMes.map(
                  (
                    linha,
                  ) => (
                    <tr
                      key={linha.mes}
                    >
                      <td>
                        {formatarMes(
                          linha.mes,
                        )}
                      </td>

                      <td className="valor-entrada">
                        {formatarMoeda(
                          linha.entradas,
                        )}
                      </td>

                      <td className="valor-saida">
                        {formatarMoeda(
                          linha.saidas,
                        )}
                      </td>

                      <td
                        className={
                          linha.saldo < 0
                            ? "valor-negativo"
                            : "valor-saldo"
                        }
                      >
                        {formatarMoeda(
                          linha.saldo,
                        )}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          <div className="fluxo-caixa-formas">
            <div>
              <h3>
                Entradas por forma de pagamento
              </h3>

              {dados
                .entradasPorFormaPagamento
                .length === 0 ? (
                <p>
                  Nenhuma entrada realizada
                  no período.
                </p>
              ) : (
                <ul>
                  {dados.entradasPorFormaPagamento.map(
                    (
                      item,
                    ) => (
                      <li
                        key={
                          item.formaPagamento
                        }
                      >
                        <span>
                          {nomesFormaPagamento[
                            item.formaPagamento
                          ] ||
                            item.formaPagamento}
                        </span>

                        <strong>
                          {formatarMoeda(
                            item.total,
                          )}
                        </strong>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </div>

            <div>
              <h3>
                Saídas por forma de pagamento
              </h3>

              {dados
                .saidasPorFormaPagamento
                .length === 0 ? (
                <p>
                  Nenhuma saída realizada
                  no período.
                </p>
              ) : (
                <ul>
                  {dados.saidasPorFormaPagamento.map(
                    (
                      item,
                    ) => (
                      <li
                        key={
                          item.formaPagamento
                        }
                      >
                        <span>
                          {nomesFormaPagamento[
                            item.formaPagamento
                          ] ||
                            item.formaPagamento}
                        </span>

                        <strong>
                          {formatarMoeda(
                            item.total,
                          )}
                        </strong>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default FluxoCaixa;
