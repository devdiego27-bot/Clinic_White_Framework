import axios from "axios";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  FiRefreshCw,
  FiTrendingDown,
  FiTrendingUp,
} from "react-icons/fi";

import {
  obterDre,
} from "../../../services/gestao-financeira";

import type {
  DreGerencial as DadosDreGerencial,
} from "../../../types/gestao-financeira";

import "./dre-gerencial.css";

const nomesNatureza: Record<
  string,
  string
> = {
  FIXA: "Fixa",
  VARIAVEL: "Variável",
  ESTOQUE: "Estoque",
  IMPOSTO: "Imposto",
  FOLHA: "Folha",
  INVESTIMENTO: "Investimento",
  OUTRA: "Outra",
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
      "Não foi possível carregar a DRE gerencial."
    );
  }

  return "Não foi possível carregar a DRE gerencial.";
}

function DreGerencial() {
  const [
    dados,
    setDados,
  ] = useState<DadosDreGerencial | null>(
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
            await obterDre(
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
    dados.receitas.total === 0 &&
    dados.despesas.total === 0 &&
    dados.previsto.receitas === 0 &&
    dados.previsto.despesas === 0;

  return (
    <section className="financial-content-card dre-gerencial-card">
      <header className="financial-content-header">
        <div>
          <span className="financial-eyebrow">
            Resultado operacional
          </span>

          <h2>
            DRE gerencial
          </h2>

          <p>
            Receitas e despesas do período
            em regime de caixa: receitas
            são os pagamentos recebidos e
            despesas são os pagamentos
            efetuados, agrupadas por
            categoria financeira. O
            resultado é receitas menos
            despesas.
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
        className="dre-periodo"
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
          className="dre-error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {carregando ? (
        <div className="dre-loading">
          Carregando DRE gerencial...
        </div>
      ) : !dados ? (
        <div className="dre-empty">
          Não foi possível carregar a
          DRE gerencial.
        </div>
      ) : (
        <>
          {semMovimento && (
            <div className="dre-empty-note">
              Não há receitas nem despesas
              registradas no período
              selecionado: nenhum pagamento
              recebido ou efetuado e nenhuma
              parcela em aberto com vencimento
              neste período.
            </div>
          )}

          <div className="dre-linhas">
            <div className="dre-linha receita">
              <span>
                (+) Receitas realizadas
              </span>

              <strong>
                {formatarMoeda(
                  dados.receitas.total,
                )}
              </strong>

              <small>
                Pagamentos recebidos no
                período
              </small>
            </div>

            <div className="dre-linha despesa">
              <span>
                (−) Despesas realizadas
              </span>

              <strong>
                {formatarMoeda(
                  dados.despesas.total,
                )}
              </strong>

              <small>
                Pagamentos efetuados no
                período
              </small>
            </div>

            <div
              className={`dre-linha resultado ${
                dados.resultado < 0
                  ? "negativo"
                  : ""
              }`}
            >
              <span>
                {dados.resultado < 0 ? (
                  <FiTrendingDown />
                ) : (
                  <FiTrendingUp />
                )}
                (=) Resultado do período
              </span>

              <strong>
                {formatarMoeda(
                  dados.resultado,
                )}
              </strong>

              <small>
                Receitas menos despesas
                realizadas
              </small>
            </div>
          </div>

          <h3>
            Despesas por categoria
          </h3>

          {dados.despesas.porCategoria
            .length === 0 ? (
            <p className="dre-sem-despesas">
              Nenhuma despesa realizada no
              período.
            </p>
          ) : (
            <div className="dre-tabela-wrapper">
              <table className="dre-tabela">
                <thead>
                  <tr>
                    <th>
                      Categoria
                    </th>

                    <th>
                      Natureza
                    </th>

                    <th>
                      Total
                    </th>

                    <th>
                      % das despesas
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {dados.despesas.porCategoria.map(
                    (
                      item,
                    ) => (
                      <tr
                        key={
                          item.categoriaId ||
                          "sem-categoria"
                        }
                      >
                        <td>
                          {item.categoria}
                        </td>

                        <td>
                          {item.natureza
                            ? nomesNatureza[
                                item.natureza
                              ] ||
                              item.natureza
                            : "—"}
                        </td>

                        <td className="dre-valor">
                          {formatarMoeda(
                            item.total,
                          )}
                        </td>

                        <td className="dre-valor">
                          {dados.despesas
                            .total > 0
                            ? `${(
                                (item.total /
                                  dados
                                    .despesas
                                    .total) *
                                100
                              ).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
                            : "—"}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          )}

          <h3>
            Previsto no período
          </h3>

          <div className="dre-previsto">
            <div>
              <span>
                Receitas previstas
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto.receitas,
                )}
              </strong>

              <small>
                Parcelas a receber com
                vencimento no período
              </small>
            </div>

            <div>
              <span>
                Despesas previstas
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto.despesas,
                )}
              </strong>

              <small>
                Parcelas a pagar com
                vencimento no período
              </small>
            </div>

            <div
              className={
                dados.previsto
                  .resultado < 0
                  ? "negativo"
                  : ""
              }
            >
              <span>
                Resultado previsto
              </span>

              <strong>
                {formatarMoeda(
                  dados.previsto
                    .resultado,
                )}
              </strong>

              <small>
                Receitas menos despesas
                previstas
              </small>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default DreGerencial;
