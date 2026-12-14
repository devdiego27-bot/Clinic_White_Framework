import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
  MouseEvent,
} from "react";

import {
  FiCheckCircle,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiLink,
  FiLoader,
  FiSave,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  registrarPagamentoParcela,
} from "../../../services/gestao-financeira";

import {
  listarFormasPagamento,
} from "../../../services/formas-pagamento";

import {
  montarOpcoesFormaPagamento,
  obterFormaPagamentoPadrao,
} from "../../../utils/formas-pagamento-opcoes";

import type {
  OpcaoFormaPagamento,
} from "../../../utils/formas-pagamento-opcoes";

import type {
  ContaPagar,
  FormaPagamentoFinanceiro,
  ParcelaPagar,
} from "../../../types/gestao-financeira";

import "./registrar-pagamento-modal.css";

interface RegistrarPagamentoModalProps {
  aberto: boolean;
  conta: ContaPagar | null;
  parcela: ParcelaPagar | null;
  aoFechar: () => void;

  aoRegistrado: (
    contaAtualizada: ContaPagar,
  ) => void | Promise<void>;
}

interface FormularioPagamento {
  valor: string;
  formaPagamento: FormaPagamentoFinanceiro | "";
  dataPagamento: string;
  numeroDocumento: string;
  comprovanteUrl: string;
  observacoes: string;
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
      style:
        "currency",

      currency:
        "BRL",
    },
  ).format(
    valor,
  );
}

function formatarData(
  valor: string,
) {
  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "—";
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function converterValor(
  valor: string,
) {
  let texto =
    valor
      .trim()
      .replace(
        /R\$/gi,
        "",
      )
      .replace(
        /\s/g,
        "",
      );

  if (
    texto.includes(",")
  ) {
    texto =
      texto
        .replace(
          /\./g,
          "",
        )
        .replace(
          ",",
          ".",
        );
  }

  return Number(
    texto,
  );
}

function formatarValorCampo(
  valor: number,
) {
  return valor
    .toFixed(
      2,
    )
    .replace(
      ".",
      ",",
    );
}

function obterMensagemErro(
  error: unknown,
) {
  const erroApi =
    error as {
      response?: {
        data?: {
          erro?: string;
        };
      };

      message?: string;
    };

  return (
    erroApi.response?.data
      ?.erro ||
    erroApi.message ||
    "Não foi possível registrar o pagamento."
  );
}

function RegistrarPagamentoModal({
  aberto,
  conta,
  parcela,
  aoFechar,
  aoRegistrado,
}: RegistrarPagamentoModalProps) {
  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioPagamento>({
      valor:
        "",

      formaPagamento: "",

      dataPagamento:
        obterDataAtual(),

      numeroDocumento:
        "",

      comprovanteUrl:
        "",

      observacoes:
        "",
    });

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    opcoesFormaPagamento,
    setOpcoesFormaPagamento,
  ] =
    useState<
      OpcaoFormaPagamento[]
    >(
      [],
    );

  const saldoParcela =
    useMemo(
      () => {
        if (!parcela) {
          return 0;
        }

        return Math.max(
          Number(
            parcela.valor,
          ) -
            Number(
              parcela.valorPago,
            ),

          0,
        );
      },
      [
        parcela,
      ],
    );

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      let cancelado = false;

      async function carregarFormasPagamento() {
        try {
          const resposta =
            await listarFormasPagamento({
              ativo: true,
              limite: 100,
            });

          if (!cancelado) {
            const opcoes = montarOpcoesFormaPagamento(resposta.itens);
            setOpcoesFormaPagamento(opcoes);
            setFormulario((atual) =>
              atual.formaPagamento
                ? atual
                : { ...atual, formaPagamento: obterFormaPagamentoPadrao(opcoes, conta?.pagamentos?.filter((pg) => !pg.estornado).at(-1)?.formaPagamento) },
            );
          }
        } catch (error) {
          // Sem o cadastro, o formulário continua com a lista
          // padrão do enum para não travar o registro.
          console.error(
            "Não foi possível carregar as formas de pagamento cadastradas.",
            error,
          );
        }
      }

      void carregarFormasPagamento();

      return () => {
        cancelado = true;
      };
    },
    [
      aberto,
    ],
  );

  useEffect(
    () => {
      if (
        !aberto ||
        !parcela
      ) {
        return;
      }

      const saldoAtual =
        Math.max(
          Number(
            parcela.valor,
          ) -
            Number(
              parcela.valorPago,
            ),

          0,
        );

      setFormulario({
        valor:
          formatarValorCampo(
            saldoAtual,
          ),

        formaPagamento: "",

        dataPagamento:
          obterDataAtual(),

        numeroDocumento:
          "",

        comprovanteUrl:
          "",

        observacoes:
          "",
      });

      setSalvando(
        false,
      );
    },
    [
      aberto,
      parcela,
    ],
  );

  useEffect(
    () => {
      if (
        !opcoesFormaPagamento.some(
          (
            opcao,
          ) =>
            opcao.valor ===
            formulario.formaPagamento,
        )
      ) {
        const primeiraOpcao =
          opcoesFormaPagamento[0];

        if (primeiraOpcao) {
          setFormulario(
            (
              estadoAtual,
            ) => ({
              ...estadoAtual,

              formaPagamento:
                primeiraOpcao.valor,
            }),
          );
        }
      }
    },
    [
      opcoesFormaPagamento,
      formulario.formaPagamento,
    ],
  );

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      function fecharComEscape(
        event: KeyboardEvent,
      ) {
        if (
          event.key ===
            "Escape" &&
          !salvando
        ) {
          aoFechar();
        }
      }

      window.addEventListener(
        "keydown",
        fecharComEscape,
      );

      return () => {
        window.removeEventListener(
          "keydown",
          fecharComEscape,
        );
      };
    },
    [
      aberto,
      salvando,
      aoFechar,
    ],
  );

  if (
    !aberto ||
    !conta ||
    !parcela
  ) {
    return null;
  }

  /*
   * Estas constantes preservam a validação
   * de que conta e parcela não são nulas
   * dentro das funções assíncronas.
   */
  const contaSelecionada =
    conta;

  const parcelaSelecionada =
    parcela;

  function alterarCampo(
    campo:
      keyof FormularioPagamento,
    valor:
      string,
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function preencherSaldoTotal() {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        valor:
          formatarValorCampo(
            saldoParcela,
          ),
      }),
    );
  }

  function fecharPeloFundo(
    event:
      MouseEvent<HTMLDivElement>,
  ) {
    if (
      event.target ===
        event.currentTarget &&
      !salvando
    ) {
      aoFechar();
    }
  }

  async function salvarPagamento(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const valor =
      converterValor(
        formulario.valor,
      );

    if (
      !Number.isFinite(
        valor,
      ) ||
      valor <= 0
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Valor inválido",

        text:
          "Informe um valor de pagamento maior que zero.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      valor >
      saldoParcela
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Valor acima do saldo",

        text:
          `O saldo atual da parcela é ${formatarMoeda(
            saldoParcela,
          )}.`,

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (!formulario.formaPagamento) {
      await Swal.fire({ icon: "warning", title: "Selecione a forma de pagamento", text: opcoesFormaPagamento.length ? "Escolha uma forma cadastrada para registrar o pagamento." : "Nenhuma forma de pagamento ativa cadastrada. Cadastre em Formas de Pagamento antes de registrar.", confirmButtonColor: "#946d32" });
      return;
    }
    if (
      !formulario
        .dataPagamento
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Informe a data do pagamento",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    try {
      setSalvando(
        true,
      );

      const resposta =
        await registrarPagamentoParcela(
          parcelaSelecionada.id,
          {
            valor,

            formaPagamento: formulario.formaPagamento as FormaPagamentoFinanceiro,

            dataPagamento:
              formulario
                .dataPagamento,

            numeroDocumento:
              formulario
                .numeroDocumento
                .trim() ||
              undefined,

            comprovanteUrl:
              formulario
                .comprovanteUrl
                .trim() ||
              undefined,

            observacoes:
              formulario
                .observacoes
                .trim() ||
              undefined,
          },
        );

      await aoRegistrado(
        resposta.conta,
      );

      aoFechar();

      await Swal.fire({
        icon:
          "success",

        title:
          "Pagamento registrado",

        text:
          resposta.mensagem,

        confirmButtonColor:
          "#946d32",
      });
    } catch (error) {
      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível registrar",

        text:
          obterMensagemErro(
            error,
          ),

        confirmButtonColor:
          "#946d32",
      });
    } finally {
      setSalvando(
        false,
      );
    }
  }

  return (
    <div
      className="payment-modal-backdrop"
      onMouseDown={
        fecharPeloFundo
      }
    >
      <section
        className="payment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-modal-title"
      >
        <header className="payment-modal-header">
          <div className="payment-modal-header-icon">
            <FiDollarSign />
          </div>

          <div>
            <span>
              Contas a pagar
            </span>

            <h2 id="payment-modal-title">
              Registrar pagamento
            </h2>

            <p>
              Registre um pagamento parcial ou
              quite o saldo total da parcela.
            </p>
          </div>

          <button
            type="button"
            className="payment-modal-close"
            onClick={
              aoFechar
            }
            disabled={
              salvando
            }
            aria-label="Fechar pagamento"
          >
            <FiX />
          </button>
        </header>

        <div className="payment-modal-account-summary">
          <div>
            <FiCreditCard />

            <div>
              <span>
                Conta
              </span>

              <strong>
                {
                  contaSelecionada
                    .descricao
                }
              </strong>

              <small>
                {contaSelecionada
                  .categoria
                  ?.nome ||
                  "Sem categoria"}
              </small>
            </div>
          </div>

          <div className="payment-modal-installment-summary">
            <div>
              <span>
                Parcela
              </span>

              <strong>
                {
                  parcelaSelecionada
                    .numero
                }
                /
                {
                  contaSelecionada
                    .numeroParcelas
                }
              </strong>
            </div>

            <div>
              <span>
                Vencimento
              </span>

              <strong>
                {formatarData(
                  parcelaSelecionada
                    .vencimento,
                )}
              </strong>
            </div>

            <div>
              <span>
                Valor
              </span>

              <strong>
                {formatarMoeda(
                  Number(
                    parcelaSelecionada
                      .valor,
                  ),
                )}
              </strong>
            </div>

            <div className="payment-modal-balance">
              <span>
                Saldo
              </span>

              <strong>
                {formatarMoeda(
                  saldoParcela,
                )}
              </strong>
            </div>
          </div>
        </div>

        <form
          onSubmit={
            salvarPagamento
          }
        >
          <div className="payment-modal-form">
            <label className="payment-modal-field">
              <span>
                Valor do pagamento *
              </span>

              <div className="payment-modal-money-field">
                <strong>
                  R$
                </strong>

                <input
                  type="text"
                  inputMode="decimal"
                  value={
                    formulario.valor
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "valor",
                      event.target
                        .value,
                    )
                  }
                  placeholder="0,00"
                  autoFocus
                />
              </div>

              <button
                type="button"
                className="payment-fill-balance"
                onClick={
                  preencherSaldoTotal
                }
              >
                <FiCheckCircle />

                Usar saldo total
              </button>
            </label>

            <label className="payment-modal-field">
              <span>
                Forma de pagamento *
              </span>

              <select
                value={
                  formulario
                    .formaPagamento
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "formaPagamento",
                    event.target
                      .value,
                  )
                }
                required
              >
                <option value="">Selecione a forma cadastrada</option>
                {opcoesFormaPagamento.map(
                  (
                    opcao,
                  ) => (
                    <option
                      key={
                        opcao.valor
                      }
                      value={
                        opcao.valor
                      }
                    >
                      {opcao.nome}
                    </option>
                  ),
                )}
              </select>
              {opcoesFormaPagamento.length === 0 && (
                <small>Nenhuma forma ativa cadastrada — cadastre em Formas de Pagamento.</small>
              )}
            </label>

            <label className="payment-modal-field">
              <span>
                Data do pagamento *
              </span>

              <input
                type="date"
                value={
                  formulario
                    .dataPagamento
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "dataPagamento",
                    event.target
                      .value,
                  )
                }
              />
            </label>

            <label className="payment-modal-field">
              <span>
                Documento
              </span>

              <input
                type="text"
                value={
                  formulario
                    .numeroDocumento
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "numeroDocumento",
                    event.target
                      .value,
                  )
                }
                placeholder="Comprovante, boleto ou referência"
              />
            </label>

            <label className="payment-modal-field span-2">
              <span>
                Link do comprovante
              </span>

              <div className="payment-modal-icon-field">
                <FiLink />

                <input
                  type="url"
                  value={
                    formulario
                      .comprovanteUrl
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "comprovanteUrl",
                      event.target
                        .value,
                    )
                  }
                  placeholder="https://..."
                />
              </div>
            </label>

            <label className="payment-modal-field span-2">
              <span>
                Observações
              </span>

              <div className="payment-modal-textarea-field">
                <FiFileText />

                <textarea
                  rows={
                    4
                  }
                  value={
                    formulario
                      .observacoes
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "observacoes",
                      event.target
                        .value,
                    )
                  }
                  placeholder="Informações adicionais sobre o pagamento..."
                />
              </div>
            </label>
          </div>

          <footer className="payment-modal-footer">
            <button
              type="button"
              className="payment-modal-cancel"
              onClick={
                aoFechar
              }
              disabled={
                salvando
              }
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="payment-modal-save"
              disabled={
                salvando
              }
            >
              {salvando ? (
                <FiLoader className="is-spinning" />
              ) : (
                <FiSave />
              )}

              {salvando
                ? "Registrando..."
                : "Registrar pagamento"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default RegistrarPagamentoModal;