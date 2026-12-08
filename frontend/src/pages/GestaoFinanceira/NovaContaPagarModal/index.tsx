import {
  useEffect,
  useState,
} from "react";

import type {
  FormEvent,
  MouseEvent,
} from "react";

import {
  FiCalendar,
  FiCreditCard,
  FiFileText,
  FiLoader,
  FiRepeat,
  FiSave,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  criarContaPagar,
} from "../../../services/gestao-financeira";

import type {
  CategoriaFinanceira,
  DadosCriacaoContaPagar,
  FornecedorFinanceiro,
  PeriodicidadeFinanceira,
} from "../../../types/gestao-financeira";

import "./nova-conta-pagar-modal.css";

interface NovaContaPagarModalProps {
  aberto: boolean;
  categorias: CategoriaFinanceira[];
  fornecedores: FornecedorFinanceiro[];
  aoFechar: () => void;
  aoCriada: () => void | Promise<void>;
}

interface FormularioNovaConta {
  descricao: string;
  categoriaId: string;
  fornecedorId: string;
  valorTotal: string;
  dataCompetencia: string;
  dataEmissao: string;
  primeiroVencimento: string;
  numeroParcelas: string;
  periodicidade: PeriodicidadeFinanceira;
  quantidadeRecorrencias: string;
  numeroDocumento: string;
  observacoes: string;
}

const nomesPeriodicidade: Record<
  PeriodicidadeFinanceira,
  string
> = {
  NAO_RECORRENTE:
    "Não recorrente",

  SEMANAL:
    "Semanal",

  QUINZENAL:
    "Quinzenal",

  MENSAL:
    "Mensal",

  BIMESTRAL:
    "Bimestral",

  TRIMESTRAL:
    "Trimestral",

  SEMESTRAL:
    "Semestral",

  ANUAL:
    "Anual",
};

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

function criarFormularioInicial(): FormularioNovaConta {
  const dataAtual =
    obterDataAtual();

  return {
    descricao:
      "",

    categoriaId:
      "",

    fornecedorId:
      "",

    valorTotal:
      "",

    dataCompetencia:
      dataAtual,

    dataEmissao:
      "",

    primeiroVencimento:
      dataAtual,

    numeroParcelas:
      "1",

    periodicidade:
      "NAO_RECORRENTE",

    quantidadeRecorrencias:
      "12",

    numeroDocumento:
      "",

    observacoes:
      "",
  };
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
    "Não foi possível cadastrar a conta."
  );
}

function NovaContaPagarModal({
  aberto,
  categorias,
  fornecedores,
  aoFechar,
  aoCriada,
}: NovaContaPagarModalProps) {
  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioNovaConta>(
      criarFormularioInicial,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const recorrente =
    formulario.periodicidade !==
    "NAO_RECORRENTE";

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      setFormulario(
        criarFormularioInicial(),
      );
    },
    [
      aberto,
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

  if (!aberto) {
    return null;
  }

  function alterarCampo(
    campo:
      keyof FormularioNovaConta,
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

  function alterarPeriodicidade(
    valor: string,
  ) {
    const periodicidade =
      valor as PeriodicidadeFinanceira;

    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        periodicidade,

        numeroParcelas:
          periodicidade ===
          "NAO_RECORRENTE"
            ? estadoAtual
                .numeroParcelas
            : "1",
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

  async function salvarConta(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const descricao =
      formulario.descricao
        .trim();

    const valorTotal =
      converterValor(
        formulario.valorTotal,
      );

    const numeroParcelas =
      Number.parseInt(
        formulario.numeroParcelas,
        10,
      );

    const quantidadeRecorrencias =
      recorrente
        ? Number.parseInt(
            formulario
              .quantidadeRecorrencias,
            10,
          )
        : 1;

    if (!descricao) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Informe a descrição",

        text:
          "Descreva qual despesa está sendo cadastrada.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !formulario.categoriaId
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Selecione uma categoria",

        text:
          "Toda conta precisa estar vinculada a uma categoria de despesa.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !Number.isFinite(
        valorTotal,
      ) ||
      valorTotal <= 0
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Valor inválido",

        text:
          "Informe um valor maior que zero.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !formulario
        .dataCompetencia
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Informe a competência",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !formulario
        .primeiroVencimento
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Informe o vencimento",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !Number.isInteger(
        numeroParcelas,
      ) ||
      numeroParcelas < 1 ||
      numeroParcelas > 120
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Quantidade de parcelas inválida",

        text:
          "Informe entre 1 e 120 parcelas.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      recorrente &&
      (
        !Number.isInteger(
          quantidadeRecorrencias,
        ) ||
        quantidadeRecorrencias <
          1 ||
        quantidadeRecorrencias >
          60
      )
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Quantidade de recorrências inválida",

        text:
          "Informe entre 1 e 60 recorrências.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    const dados:
      DadosCriacaoContaPagar =
      {
        descricao,

        categoriaId:
          formulario
            .categoriaId,

        fornecedorId:
          formulario
            .fornecedorId ||
          undefined,

        valorTotal,

        dataCompetencia:
          formulario
            .dataCompetencia,

        dataEmissao:
          formulario
            .dataEmissao ||
          undefined,

        primeiroVencimento:
          formulario
            .primeiroVencimento,

        numeroParcelas:
          recorrente
            ? 1
            : numeroParcelas,

        periodicidade:
          formulario
            .periodicidade,

        quantidadeRecorrencias,

        origem:
          recorrente
            ? "RECORRENTE"
            : "MANUAL",

        numeroDocumento:
          formulario
            .numeroDocumento
            .trim() ||
          undefined,

        observacoes:
          formulario
            .observacoes
            .trim() ||
          undefined,
      };

    try {
      setSalvando(
        true,
      );

      const resposta =
        await criarContaPagar(
          dados,
        );

      await aoCriada();

      aoFechar();

      await Swal.fire({
        icon:
          "success",

        title:
          recorrente
            ? "Contas recorrentes criadas"
            : "Conta cadastrada",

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
          "Não foi possível cadastrar",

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
      className="new-account-backdrop"
      onMouseDown={
        fecharPeloFundo
      }
    >
      <section
        className="new-account-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-account-title"
      >
        <header className="new-account-header">
          <div className="new-account-header-icon">
            <FiCreditCard />
          </div>

          <div>
            <span>
              Gestão financeira
            </span>

            <h2 id="new-account-title">
              Nova conta a pagar
            </h2>

            <p>
              Cadastre uma despesa única,
              parcelada ou recorrente.
            </p>
          </div>

          <button
            type="button"
            className="new-account-close"
            onClick={
              aoFechar
            }
            disabled={
              salvando
            }
            aria-label="Fechar formulário"
          >
            <FiX />
          </button>
        </header>

        <form
          onSubmit={
            salvarConta
          }
        >
          <div className="new-account-form">
            <label className="new-account-field span-2">
              <span>
                Descrição da despesa *
              </span>

              <input
                type="text"
                value={
                  formulario.descricao
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "descricao",
                    event.target
                      .value,
                  )
                }
                maxLength={
                  180
                }
                placeholder="Ex.: Energia elétrica da clínica"
                autoFocus
              />
            </label>

            <label className="new-account-field">
              <span>
                Categoria *
              </span>

              <select
                value={
                  formulario
                    .categoriaId
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "categoriaId",
                    event.target
                      .value,
                  )
                }
              >
                <option value="">
                  Selecione
                </option>

                {categorias.map(
                  (
                    categoria,
                  ) => (
                    <option
                      key={
                        categoria.id
                      }
                      value={
                        categoria.id
                      }
                    >
                      {
                        categoria.nome
                      }
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="new-account-field">
              <span>
                Fornecedor
              </span>

              <select
                value={
                  formulario
                    .fornecedorId
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "fornecedorId",
                    event.target
                      .value,
                  )
                }
              >
                <option value="">
                  Sem fornecedor
                </option>

                {fornecedores.map(
                  (
                    fornecedor,
                  ) => (
                    <option
                      key={
                        fornecedor.id
                      }
                      value={
                        fornecedor.id
                      }
                    >
                      {
                        fornecedor
                          .nomeFantasia
                      }
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="new-account-field">
              <span>
                Valor total *
              </span>

              <div className="new-account-money-field">
                <strong>
                  R$
                </strong>

                <input
                  type="text"
                  inputMode="decimal"
                  value={
                    formulario
                      .valorTotal
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "valorTotal",
                      event.target
                        .value,
                    )
                  }
                  placeholder="0,00"
                />
              </div>
            </label>

            <label className="new-account-field">
              <span>
                Número do documento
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
                placeholder="Nota fiscal, boleto..."
              />
            </label>

            <div className="new-account-section-title span-2">
              <FiCalendar />

              <div>
                <strong>
                  Datas e vencimento
                </strong>

                <span>
                  Informe quando a despesa pertence
                  e quando deverá ser paga.
                </span>
              </div>
            </div>

            <label className="new-account-field">
              <span>
                Competência *
              </span>

              <input
                type="date"
                value={
                  formulario
                    .dataCompetencia
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "dataCompetencia",
                    event.target
                      .value,
                  )
                }
              />
            </label>

            <label className="new-account-field">
              <span>
                Data de emissão
              </span>

              <input
                type="date"
                value={
                  formulario
                    .dataEmissao
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "dataEmissao",
                    event.target
                      .value,
                  )
                }
              />
            </label>

            <label className="new-account-field">
              <span>
                Primeiro vencimento *
              </span>

              <input
                type="date"
                value={
                  formulario
                    .primeiroVencimento
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "primeiroVencimento",
                    event.target
                      .value,
                  )
                }
              />
            </label>

            <label className="new-account-field">
              <span>
                Número de parcelas
              </span>

              <input
                type="number"
                min={
                  1
                }
                max={
                  120
                }
                value={
                  formulario
                    .numeroParcelas
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "numeroParcelas",
                    event.target
                      .value,
                  )
                }
                disabled={
                  recorrente
                }
              />
            </label>

            <div className="new-account-section-title span-2">
              <FiRepeat />

              <div>
                <strong>
                  Recorrência
                </strong>

                <span>
                  Para aluguel, energia, internet,
                  salários e outras despesas fixas.
                </span>
              </div>
            </div>

            <label className="new-account-field">
              <span>
                Periodicidade
              </span>

              <select
                value={
                  formulario
                    .periodicidade
                }
                onChange={(
                  event,
                ) =>
                  alterarPeriodicidade(
                    event.target
                      .value,
                  )
                }
              >
                {Object.entries(
                  nomesPeriodicidade,
                ).map(
                  ([
                    valor,
                    nome,
                  ]) => (
                    <option
                      key={
                        valor
                      }
                      value={
                        valor
                      }
                    >
                      {nome}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="new-account-field">
              <span>
                Quantidade de recorrências
              </span>

              <input
                type="number"
                min={
                  1
                }
                max={
                  60
                }
                value={
                  formulario
                    .quantidadeRecorrencias
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "quantidadeRecorrencias",
                    event.target
                      .value,
                  )
                }
                disabled={
                  !recorrente
                }
              />
            </label>

            {recorrente && (
              <div className="new-account-recurring-info span-2">
                <FiRepeat />

                <div>
                  <strong>
                    Conta recorrente
                  </strong>

                  <span>
                    Serão criadas{" "}
                    {
                      formulario
                        .quantidadeRecorrencias
                    }{" "}
                    contas de{" "}
                    {
                      nomesPeriodicidade[
                        formulario
                          .periodicidade
                      ]
                    }
                    , cada uma com uma parcela.
                  </span>
                </div>
              </div>
            )}

            <label className="new-account-field span-2">
              <span>
                Observações
              </span>

              <div className="new-account-textarea">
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
                  placeholder="Informações adicionais sobre a despesa..."
                />
              </div>
            </label>
          </div>

          <footer className="new-account-footer">
            <button
              type="button"
              className="new-account-cancel"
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
              className="new-account-save"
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
                ? "Salvando..."
                : recorrente
                  ? "Criar recorrências"
                  : "Cadastrar conta"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default NovaContaPagarModal;