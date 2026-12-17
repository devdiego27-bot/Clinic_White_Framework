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
  FiCalendar,
  FiCreditCard,
  FiEdit2,
  FiFileText,
  FiLoader,
  FiLock,
  FiRepeat,
  FiSave,
  FiX,
  FiXCircle,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  atualizarContaPagar,
  cancelarContaPagar,
} from "../../../services/gestao-financeira";

import type {
  DadosAtualizacaoContaPagar,
} from "../../../services/gestao-financeira";

import type {
  CategoriaFinanceira,
  ContaPagar,
  FornecedorFinanceiro,
} from "../../../types/gestao-financeira";

import { rotuloOpcaoArea } from "../../../utils/area-sistema";
import {
  normalizarTextoCampoMoeda,
  numeroCampoMoeda,
} from "../../../utils/moeda-centavos";
import {
  desfazerFechamentoRepasse,
  listarHistoricoFechamentosRepasse,
} from "../../../services/fechamento-repasse-profissional";
import { pedirMotivoInterno } from "../../../utils/dialogo-interno";
import { notificarAtualizacaoFinanceira } from "../../../utils/atualizacao-financeira";
import "./editar-conta-pagar-modal.css";

interface EditarContaPagarModalProps {
  aberto: boolean;
  conta: ContaPagar | null;
  categorias: CategoriaFinanceira[];
  fornecedores: FornecedorFinanceiro[];
  aoFechar: () => void;

  aoAtualizada: (
    conta: ContaPagar,
  ) => void | Promise<void>;
}

interface FormularioEdicao {
  descricao: string;
  categoriaId: string;
  fornecedorId: string;
  valorTotal: string;
  dataCompetencia: string;
  dataEmissao: string;
  primeiroVencimento: string;
  numeroParcelas: string;
  numeroDocumento: string;
  observacoes: string;
}

const formularioVazio: FormularioEdicao = {
  descricao: "",
  categoriaId: "",
  fornecedorId: "",
  valorTotal: "",
  dataCompetencia: "",
  dataEmissao: "",
  primeiroVencimento: "",
  numeroParcelas: "1",
  numeroDocumento: "",
  observacoes: "",
};

const nomesPeriodicidade: Record<
  ContaPagar["periodicidade"],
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

function normalizarDataCampo(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "";
  }

  return valor.slice(
    0,
    10,
  );
}

function formatarValorCampo(
  valor:
    | number
    | string,
) {
  const numero =
    Number(
      valor || 0,
    );

  return numero
    .toFixed(
      2,
    )
    .replace(
      ".",
      ",",
    );
}

function formatarMoeda(
  valor:
    | number
    | string,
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
    Number(
      valor || 0,
    ),
  );
}

// Parse em centavos inteiros (varredura 19): "450" envia 450,00
// exatos, sem float do Number(texto) ad-hoc.
function converterValor(
  valor: string,
) {
  return numeroCampoMoeda(valor) ?? Number.NaN;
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
    "Não foi possível concluir a operação."
  );
}

function criarFormulario(
  conta: ContaPagar,
): FormularioEdicao {
  const primeiraParcela =
    [...conta.parcelas]
      .sort(
        (
          parcelaA,
          parcelaB,
        ) =>
          parcelaA.numero -
          parcelaB.numero,
      )[0];

  return {
    descricao:
      conta.descricao,

    categoriaId:
      conta.categoriaId ||
      "",

    fornecedorId:
      conta.fornecedorId ||
      "",

    valorTotal:
      formatarValorCampo(
        conta.valorTotal,
      ),

    dataCompetencia:
      normalizarDataCampo(
        conta.dataCompetencia,
      ),

    dataEmissao:
      normalizarDataCampo(
        conta.dataEmissao,
      ),

    primeiroVencimento:
      normalizarDataCampo(
        primeiraParcela
          ?.vencimento,
      ),

    numeroParcelas:
      String(
        conta.numeroParcelas,
      ),

    numeroDocumento:
      conta.numeroDocumento ||
      "",

    observacoes:
      conta.observacoes ||
      "",
  };
}

function EditarContaPagarModal({
  aberto,
  conta,
  categorias,
  fornecedores,
  aoFechar,
  aoAtualizada,
}: EditarContaPagarModalProps) {
  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioEdicao>(
      formularioVazio,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    cancelando,
    setCancelando,
  ] =
    useState(
      false,
    );

  const [desfazendoFechamento, setDesfazendoFechamento] = useState(false);
  const [feedbackDesfazer, setFeedbackDesfazer] = useState<{
    tipo: "sucesso" | "erro";
    texto: string;
  } | null>(null);

  const possuiHistoricoPagamentos =
    useMemo(
      () => {
        if (!conta) {
          return false;
        }

        return conta.pagamentos.length >
          0;
      },
      [
        conta,
      ],
    );

  const possuiPagamentosAtivos =
    useMemo(
      () => {
        if (!conta) {
          return false;
        }

        return conta.pagamentos.some(
          (
            pagamento,
          ) =>
            !pagamento.estornado,
        );
      },
      [
        conta,
      ],
    );

  /*
   * PROTECAO_VISUAL_CONTA_REPASSE_4K_B
   *
   * Contas originadas de fechamento de repasse pertencem
   * ao ciclo de vida do modulo Produção e Repasses.
   *
   * O backend permanece como fonte de verdade e bloqueia
   * alteracao e cancelamento manual.
   */
  const contaRepasseProfissional =
    conta?.origem ===
    "REPASSE_PROFISSIONAL";

  const ocupado =
    salvando ||
    cancelando ||
    desfazendoFechamento;

  useEffect(
    () => {
      if (
        !aberto ||
        !conta
      ) {
        return;
      }

      setFormulario(
        criarFormulario(
          conta,
        ),
      );

      setSalvando(
        false,
      );

      setCancelando(
        false,
      );

      setDesfazendoFechamento(false);
      setFeedbackDesfazer(null);
    },
    [
      aberto,
      conta,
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
          !ocupado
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
      ocupado,
      aoFechar,
    ],
  );

  if (
    !aberto ||
    !conta
  ) {
    return null;
  }

  const contaSelecionada =
    conta;

  function alterarCampo(
    campo:
      keyof FormularioEdicao,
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

  function fecharPeloFundo(
    event:
      MouseEvent<HTMLDivElement>,
  ) {
    if (
      event.target ===
        event.currentTarget &&
      !ocupado
    ) {
      aoFechar();
    }
  }


  async function desfazerFechamentoDaConta() {
    if (desfazendoFechamento) return;
    if (possuiPagamentosAtivos || contaSelecionada.status === "PAGA") {
      setFeedbackDesfazer({
        tipo: "erro",
        texto:
          "Fechamento pago: estorne o pagamento do repasse antes de desfazer.",
      });
      return;
    }
    const motivo = await pedirMotivoInterno({
      titulo: "Desfazer o fechamento de repasse?",
      detalhes: [
        `${contaSelecionada.descricao} · ${formatarMoeda(contaSelecionada.valorTotal)}.`,
        "Produções voltam ao estado anterior; esta conta a pagar é cancelada.",
      ],
      rotuloMotivo: "Motivo do desfazimento",
      confirmar: "Desfazer fechamento",
      motivoOpcional: true,
    });
    if (motivo === null) return;
    try {
      setDesfazendoFechamento(true);
      setFeedbackDesfazer(null);
      // A conta não carrega o id do fechamento: localiza no
      // histórico pelo contaPagarId (mesma área da sessão).
      let fechamentoId: string | null = null;
      for (let pagina = 1; pagina <= 20 && !fechamentoId; pagina += 1) {
        const historico = await listarHistoricoFechamentosRepasse({
          pagina,
          limite: 50,
        });
        fechamentoId =
          historico.fechamentos.find(
            (fechamento) =>
              fechamento.contaPagarId === contaSelecionada.id ||
              fechamento.contaPagar?.id === contaSelecionada.id,
          )?.id ?? null;
        if (pagina >= historico.paginacao.totalPaginas) break;
      }
      if (!fechamentoId) {
        setFeedbackDesfazer({
          tipo: "erro",
          texto:
            "Fechamento desta conta não localizado no histórico. Desfaça em Produção/repasse > Fechamentos.",
        });
        return;
      }
      const resultado = await desfazerFechamentoRepasse(fechamentoId, motivo || undefined);
      setFeedbackDesfazer({
        tipo: "sucesso",
        texto: resultado.mensagem || "Fechamento desfeito.",
      });
      await aoAtualizada({ ...contaSelecionada, status: "CANCELADA" });
      notificarAtualizacaoFinanceira("desfazer-fechamento");
    } catch (error) {
      setFeedbackDesfazer({
        tipo: "erro",
        texto: obterMensagemErro(error),
      });
    } finally {
      setDesfazendoFechamento(false);
    }
  }

  async function solicitarCancelamento() {
    if (
      contaRepasseProfissional
    ) {
      await Swal.fire({
        icon:
          "info",

        title:
          "Conta controlada pelo repasse",

        text:
          "Conta do fechamento de repasse: cancelamento manual bloqueado.",

        confirmButtonText:
          "Entendi",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      possuiPagamentosAtivos
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Existem pagamentos ativos",

        text:
          "Estorne todos os pagamentos ativos antes de cancelar esta conta.",

        confirmButtonText:
          "Entendi",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    const confirmacao =
      await Swal.fire({
        icon:
          "warning",

        title:
          "Cancelar esta conta?",

        html:
          `
            <div style="line-height:1.6">
              A conta
              <strong>${contaSelecionada.descricao}</strong>
              no valor de
              <strong>${formatarMoeda(
                contaSelecionada.valorTotal,
              )}</strong>
              será cancelada.
              <br><br>
              As parcelas também serão marcadas como canceladas.
            </div>
          `,

        showCancelButton:
          true,

        confirmButtonText:
          "Confirmar cancelamento",

        cancelButtonText:
          "Voltar",

        confirmButtonColor:
          "#a64040",

        cancelButtonColor:
          "#777067",

        reverseButtons:
          true,
      });

    if (
      !confirmacao.isConfirmed
    ) {
      return;
    }

    try {
      setCancelando(
        true,
      );

      const resposta =
        await cancelarContaPagar(
          contaSelecionada.id,
        );

      await aoAtualizada(
        resposta.conta,
      );

      aoFechar();

      await Swal.fire({
        icon:
          "success",

        title:
          "Conta cancelada",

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
          "Não foi possível cancelar",

        text:
          obterMensagemErro(
            error,
          ),

        confirmButtonColor:
          "#946d32",
      });
    } finally {
      setCancelando(
        false,
      );
    }
  }

  async function salvarAlteracoes(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      contaRepasseProfissional
    ) {
      await Swal.fire({
        icon:
          "info",

        title:
          "Conta controlada pelo repasse",

        text:
          "Somente leitura: conta do fechamento de repasse.",

        confirmButtonText:
          "Entendi",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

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

    if (!descricao) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Informe a descrição",

        text:
          "A conta precisa possuir uma descrição.",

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
          "A conta precisa estar vinculada a uma categoria financeira.",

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

        text:
          "Informe a data de competência da despesa.",

        confirmButtonColor:
          "#946d32",
      });

      return;
    }

    if (
      !possuiHistoricoPagamentos
    ) {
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
            "Parcelamento inválido",

          text:
            "Informe entre 1 e 120 parcelas.",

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

          text:
            "Informe a data do primeiro vencimento.",

          confirmButtonColor:
            "#946d32",
        });

        return;
      }
    }

    const dados:
      DadosAtualizacaoContaPagar =
      {
        descricao,

        categoriaId:
          formulario
            .categoriaId,

        fornecedorId:
          formulario
            .fornecedorId ||
          null,

        dataCompetencia:
          formulario
            .dataCompetencia,

        dataEmissao:
          formulario
            .dataEmissao ||
          null,

        numeroDocumento:
          formulario
            .numeroDocumento
            .trim() ||
          null,

        observacoes:
          formulario
            .observacoes
            .trim() ||
          null,
      };

    if (
      !possuiHistoricoPagamentos
    ) {
      dados.valorTotal =
        valorTotal;

      dados.numeroParcelas =
        numeroParcelas;

      dados.primeiroVencimento =
        formulario
          .primeiroVencimento;
    }

    try {
      setSalvando(
        true,
      );

      const resposta =
        await atualizarContaPagar(
          contaSelecionada.id,
          dados,
        );

      await aoAtualizada(
        resposta.conta,
      );

      aoFechar();

      await Swal.fire({
        icon:
          "success",

        title:
          "Conta atualizada",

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
          "Não foi possível atualizar",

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
      className="edit-account-backdrop"
      onMouseDown={
        fecharPeloFundo
      }
    >
      <section
        className="edit-account-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-account-title"
      >
        <header className="edit-account-header">
          <div className="edit-account-header-icon">
            <FiEdit2 />
          </div>

          <div>
            <span>
              Gestão financeira
            </span>

            <h2 id="edit-account-title">
              Editar conta a pagar
            </h2>

          </div>

          <button
            type="button"
            className="edit-account-close"
            onClick={
              aoFechar
            }
            disabled={
              ocupado
            }
            aria-label="Fechar edição"
          >
            <FiX />
          </button>
        </header>

        <div className="edit-account-summary">
          <FiCreditCard />

          <div>
            <span>
              Conta selecionada
            </span>

            <strong>
              {
                contaSelecionada
                  .descricao
              }
            </strong>

            <small>
              Status:{" "}
              {
                contaSelecionada
                  .status
              }
            </small>
          </div>
        </div>

        {contaRepasseProfissional && (
          <div role="alert" className="edit-account-repasse-alert">
            <FiLock />

            <div>
              <strong>
                Conta controlada pelo fechamento de repasse
              </strong>

              <span>Somente leitura. Pagamento e estorno pelo fluxo normal.</span>
              {contaSelecionada.status !== "CANCELADA" && (
                <button
                  type="button"
                  className="edit-account-desfazer-fechamento"
                  disabled={desfazendoFechamento}
                  onClick={() => void desfazerFechamentoDaConta()}
                >
                  {desfazendoFechamento
                    ? "Desfazendo..."
                    : "Desfazer fechamento"}
                </button>
              )}
              {feedbackDesfazer && (
                <span
                  role={feedbackDesfazer.tipo === "erro" ? "alert" : "status"}
                  className={`edit-account-feedback-desfazer ${feedbackDesfazer.tipo}`}
                >
                  {feedbackDesfazer.texto}
                </span>
              )}
            </div>
          </div>
        )}

        {possuiHistoricoPagamentos && (
          <div role="alert" className="edit-account-lock-alert">
            <FiLock />

            <div>
              <strong>
                Estrutura financeira bloqueada
              </strong>

              <span>
                Esta conta possui histórico de
                pagamentos. O valor, o número de
                parcelas e os vencimentos não
                podem mais ser alterados.
              </span>
            </div>
          </div>
        )}

        {possuiPagamentosAtivos && (
          <div role="alert" className="edit-account-active-payment-alert">
            <FiCreditCard />

            <div>
              <strong>
                Pagamentos ativos encontrados
              </strong>

              <span>
                Para cancelar esta conta, estorne
                primeiro todos os pagamentos
                confirmados.
              </span>
            </div>
          </div>
        )}

        {contaSelecionada.periodicidade !==
          "NAO_RECORRENTE" && (
          <div role="alert" className="edit-account-recurring-alert">
            <FiRepeat />

            <div>
              <strong>
                Conta recorrente
              </strong>

              <span>
                Esta alteração ou cancelamento
                será aplicado somente a esta
                ocorrência. Periodicidade:{" "}
                {
                  nomesPeriodicidade[
                    contaSelecionada
                      .periodicidade
                  ]
                }
                .
              </span>
            </div>
          </div>
        )}

        <form
          onSubmit={
            salvarAlteracoes
          }
        >
          <fieldset
            className="edit-account-repasse-fieldset"
            disabled={
              contaRepasseProfissional
            }
          >
            <div className="edit-account-form">
            <label className="edit-account-field span-2">
              <span>
                Descrição *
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
                autoFocus
              />
            </label>

            <label className="edit-account-field">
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
                      {rotuloOpcaoArea(categoria.nome, categoria.areaSistema)}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="edit-account-field">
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
                      {rotuloOpcaoArea(fornecedor.nomeFantasia, fornecedor.areaSistema)}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="edit-account-field">
              <span>
                Valor total *
              </span>

              <div className="edit-account-money">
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
                  onBlur={(event) =>
                    alterarCampo(
                      "valorTotal",
                      normalizarTextoCampoMoeda(event.target.value),
                    )
                  }
                  disabled={
                    possuiHistoricoPagamentos
                  }
                />
              </div>
            </label>

            <label className="edit-account-field">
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
                placeholder="Nota fiscal, boleto..."
              />
            </label>

            <div className="edit-account-section-title span-2">
              <FiCalendar />

              <div>
                <strong>
                  Datas e parcelamento
                </strong>

                <span>
                  Competência, emissão e
                  vencimentos.
                </span>
              </div>
            </div>

            <label className="edit-account-field">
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

            <label className="edit-account-field">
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

            <label className="edit-account-field">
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
                disabled={
                  possuiHistoricoPagamentos
                }
              />
            </label>

            <label className="edit-account-field">
              <span>
                Número de parcelas *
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
                  possuiHistoricoPagamentos
                }
              />
            </label>

            <label className="edit-account-field span-2">
              <span>
                Observações
              </span>

              <div className="edit-account-textarea">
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
                  placeholder="Informações adicionais..."
                />
              </div>
            </label>
            </div>
          </fieldset>

          <footer className="edit-account-footer">
            <div className="edit-account-footer-danger">
              <button
                type="button"
                className="edit-account-cancel-account"
                onClick={() =>
                  void solicitarCancelamento()
                }
                disabled={
                  ocupado ||
                  contaRepasseProfissional
                }
                title={
                  contaRepasseProfissional
                    ? "Contas de repasse profissional não podem ser canceladas manualmente."
                    : possuiPagamentosAtivos
                      ? "Estorne os pagamentos ativos antes de cancelar."
                      : "Cancelar esta conta a pagar."
                }
              >
                {cancelando ? (
                  <FiLoader className="is-spinning" />
                ) : (
                  <FiXCircle />
                )}

                {cancelando
                  ? "Cancelando..."
                  : "Cancelar conta"}
              </button>
            </div>

            <div className="edit-account-footer-actions">
              <button
                type="button"
                className="edit-account-cancel"
                onClick={
                  aoFechar
                }
                disabled={
                  ocupado
                }
              >
                Fechar
              </button>

              <button
                type="submit"
                className="edit-account-save"
                disabled={
                  ocupado ||
                  contaRepasseProfissional
                }
                title={
                  contaRepasseProfissional
                    ? "Conta de repasse profissional em modo somente leitura."
                    : "Salvar alterações"
                }
              >
                {salvando ? (
                  <FiLoader className="is-spinning" />
                ) : (
                  <FiSave />
                )}

                {contaRepasseProfissional
                  ? "Somente leitura"
                  : salvando
                    ? "Salvando..."
                    : "Salvar alterações"}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default EditarContaPagarModal;