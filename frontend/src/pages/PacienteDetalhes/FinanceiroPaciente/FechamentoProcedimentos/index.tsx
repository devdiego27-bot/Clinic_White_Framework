import axios from "axios";
import { notificarAtualizacaoFinanceira } from "../../../../utils/atualizacao-financeira";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";


import type {
  ItemFechamentoFinanceiroProcedimento,
  ProfissionalAtivoFechamento,
  TipoCustoProfissional,
} from "../../../../types/fechamento-financeiro-procedimento";

import {
  fecharProcedimentoFinanceiramente,
  listarFechamentosProcedimentos,
} from "../../../../services/fechamento-financeiro-procedimento";

import { obterAreaAtivaArmazenada } from "../../../../services/auth-storage";
import { confirmarInterno } from "../../../../utils/dialogo-interno";
import { listarFormasPagamento } from "../../../../services/formas-pagamento";
import { obterFormaPagamentoPadrao } from "../../../../utils/formas-pagamento-opcoes";
import { montarOpcoesFormaPagamentoDaArea, rotuloFormaPagamento, type OpcaoFormaPagamentoArea } from "../../../../services/area-e-forma-pagamento";
import {
  centavosOuZero,
  centavosParaNumero,
  normalizarTextoCampoMoeda,
  previaParcelasCentavos,
  rotuloParcelamento,
  totalComDescontoCentavos,
  textoInputMoedaPtBr,
  totalItemCentavos,
} from "../../../../utils/moeda-centavos";
import "./fechamento-procedimentos.css";

interface Props {
  pacienteId: string;

  onFechado?:
    () =>
      void |
      Promise<void>;

  /*
   * FLUXO_CONCLUSAO_FINANCEIRO_PLANO
   *
   * Quando informado, o componente continua usando exatamente
   * o mesmo fechamento financeiro, mas limita o trabalho ao
   * plano escolhido e abre os procedimentos pendentes em
   * sequencia.
   */
  planoId?: string | null;

  modoFluxoConclusao?: boolean;

  onFluxoConcluido?:
    () =>
      void |
      Promise<void>;

  onCancelarFluxo?:
    () =>
      void;
}

interface CustoFormulario {
  idLocal: string;

  tipo:
    TipoCustoProfissional;

  descricao:
    string;

  fornecedorNome:
    string;

  valor:
    string;
}

type SituacaoPagamentoFechamento =
  | ""
  | "EM_ABERTO"
  | "RECEBIDO_AGORA";

/* SITUACAO_PAGAMENTO_FECHAMENTO */
interface FormularioFechamento {
  profissionalId:
    string;

  desconto:
    string;

  justificativaDesconto:
    string;

  acrescimo:
    string;

  justificativaAcrescimo:
    string;

  formaPagamento:
    string;

  situacaoPagamento:
    SituacaoPagamentoFechamento;

  numeroParcelas:
    string;

  primeiroVencimento:
    string;

  observacoes:
    string;
}


const nomesTiposCusto:
  Record<
    TipoCustoProfissional,
    string
  > = {
    PROTETICO:
      "Protético",

    LABORATORIO:
      "Laboratório",

    MATERIAL_ESPECIAL:
      "Material especial",

    EXAME_TERCEIRIZADO:
      "Exame terceirizado",

    OUTRO:
      "Outro custo",
  };

const tiposCusto =
  Object.keys(
    nomesTiposCusto,
  ) as TipoCustoProfissional[];

function hojeInput() {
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

  return (
    ano +
    "-" +
    mes +
    "-" +
    dia
  );
}

function criarIdLocal() {
  return (
    String(
      Date.now(),
    ) +
    "-" +
    String(
      Math.random(),
    ).slice(
      2,
    )
  );
}

function numero(
  valor:
    | number
    | string
    | null
    | undefined,
) {
  const convertido =
    Number(
      valor ?? 0,
    );

  return Number.isFinite(
    convertido,
  )
    ? convertido
    : 0;
}

function moeda(
  valor:
    | number
    | string
    | null
    | undefined,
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
    numero(
      valor,
    ),
  );
}

// Total REAL do item (varredura 16): cortesia exibe R$ 0 e parcial
// o valor com desconto herdado (450), nunca o valorTotal de tabela
// (500). Pendente: valorFinalHerdadoFechamento do backend.
// Fechado: conta gerada > produção cobrada > subtotal - desconto
// + acréscimo gravados, tudo em centavos.
function valorRealItemCentavos(
  item: ItemFechamentoFinanceiroProcedimento,
): number {
  if (item.contaReceber) {
    return centavosOuZero(item.contaReceber.valorTotal);
  }
  if (
    item.valorFinalHerdadoFechamento !== undefined &&
    item.valorFinalHerdadoFechamento !== null
  ) {
    return centavosOuZero(item.valorFinalHerdadoFechamento);
  }
  if (item.producao) {
    return centavosOuZero(item.producao.valorCobrado);
  }
  const subtotal = totalItemCentavos(item.quantidade, item.valorUnitario);
  const desconto = centavosOuZero(
    item.descontoHerdadoFechamento ?? item.desconto,
  );
  const acrescimo = centavosOuZero(
    item.acrescimoHerdadoFechamento ?? item.acrescimo,
  );
  return Math.max(0, subtotal - desconto + acrescimo);
}

function dataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  ).format(
    new Date(
      valor,
    ),
  );
}

function mensagemErro(
  error:
    unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    return (
      error.response?.data
        ?.erro ||
      "Não foi possível concluir o fechamento financeiro."
    );
  }

  return "Não foi possível concluir o fechamento financeiro.";
}

function criarFormulario(
  item:
    ItemFechamentoFinanceiroProcedimento,
): FormularioFechamento {
  return {
    profissionalId:
      item.profissionalEfetivoId ??
      item.profissionalResponsavelId ??
      item.plano.profissionalResponsavelId ??
      "",

    // Desconto/acréscimo geral do plano herdados (varredura 15):
    // pré-preenchidos, sem redigitar 50/500 no fechamento.
    desconto: textoInputMoedaPtBr(
      item.descontoHerdadoFechamento ?? item.desconto,
      { zero: true },
    ),

    justificativaDesconto:
      numero(item.fatiaDescontoGeralPlano) > 0
        ? "Desconto geral do plano herdado no fechamento."
        : "",

    acrescimo: textoInputMoedaPtBr(
      item.acrescimoHerdadoFechamento ?? item.acrescimo,
      { zero: true },
    ),

    justificativaAcrescimo:
      numero(item.fatiaAcrescimoGeralPlano) > 0
        ? "Acréscimo geral do plano herdado no fechamento."
        : "",

    formaPagamento: "",

    situacaoPagamento:
      "",

    numeroParcelas:
      "1",

    primeiroVencimento:
      hojeInput(),

    observacoes:
      "",
  };
}

function criarCusto():
  CustoFormulario {
  return {
    idLocal:
      criarIdLocal(),

    tipo:
      "PROTETICO",

    descricao:
      "",

    fornecedorNome:
      "",

    valor:
      "",
  };
}

function descricaoClinica(
  item:
    ItemFechamentoFinanceiroProcedimento,
) {
  const partes =
    [];

  if (
    item.denteNumero
  ) {
    partes.push(
      "Dente " +
        item.denteNumero,
    );
  }

  if (
    item.faceDentaria
  ) {
    partes.push(
      String(
        item.faceDentaria,
      ),
    );
  }

  return partes.length >
    0
    ? partes.join(
        " • ",
      )
    : "Procedimento geral";
}

function FechamentoProcedimentosFinanceiro({
  pacienteId,
  onFechado,
  planoId = null,
  modoFluxoConclusao = false,
  onFluxoConcluido,
  onCancelarFluxo,
}: Props) {
  const [
    itens,
    setItens,
  ] =
    useState<
      ItemFechamentoFinanceiroProcedimento[]
    >([]);

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    itemSelecionado,
    setItemSelecionado,
  ] =
    useState<
      ItemFechamentoFinanceiroProcedimento |
      null
    >(
      null,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioFechamento | null>(
      null,
    );

  const [
    custos,
    setCustos,
  ] =
    useState<CustoFormulario[]>(
      [],
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [opcoesFormaPagamento, setOpcoesFormaPagamento] = useState<OpcaoFormaPagamentoArea[]>([]);
  useEffect(() => {
    let cancelado = false;
    listarFormasPagamento({ ativo: true, limite: 100 })
      .then((resposta) => { if (!cancelado) setOpcoesFormaPagamento(montarOpcoesFormaPagamentoDaArea(resposta.itens, obterAreaAtivaArmazenada())); })
      .catch(() => { if (!cancelado) setOpcoesFormaPagamento([]); });
    return () => { cancelado = true; };
  }, []);
  const [
    profissionaisAtivos,
    setProfissionaisAtivos,
  ] =
    useState<ProfissionalAtivoFechamento[]>([]);

  const [
    fluxoFinalizado,
    setFluxoFinalizado,
  ] =
    useState(
      false,
    );

  async function carregar() {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await listarFechamentosProcedimentos(
          pacienteId,
        );

      setItens(
        resposta.itens,
      );

      setProfissionaisAtivos(
        resposta.profissionaisAtivos ?? [],
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        mensagemErro(
          error,
        ),
      );
    }
    finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void carregar();
    },
    [
      pacienteId,
    ],
  );

  const itensEscopo =
    useMemo(
      () =>
        planoId
          ? itens.filter(
              (
                item,
              ) =>
                item.planoId ===
                planoId,
            )
          : itens,
      [
        itens,
        planoId,
      ],
    );

  const pendentes =
    useMemo(
      () =>
        itensEscopo.filter(
          (
            item,
          ) =>
            item
              .statusFechamentoFinanceiro ===
            "ABERTO",
        ),
      [
        itensEscopo,
      ],
    );

  const fechados =
    useMemo(
      () =>
        itensEscopo.filter(
          (
            item,
          ) =>
            item
              .statusFechamentoFinanceiro ===
            "FECHADO",
        ),
      [
        itensEscopo,
      ],
    );

  /*
   * FLUXO_CONCLUSAO_FINANCEIRO_PLANO
   *
   * No modo de conclusao do plano, o primeiro procedimento
   * financeiro ABERTO e aberto automaticamente.
   *
   * Apos cada fechamento, carregar() atualiza a lista e este
   * efeito abre o proximo. Quando nao existir mais nenhum,
   * onFluxoConcluido informa que a conclusao clinica pode
   * prosseguir.
   */
  useEffect(
    () => {
      if (
        !modoFluxoConclusao ||
        carregando ||
        itemSelecionado ||
        fluxoFinalizado
      ) {
        return;
      }

      const proximo =
        pendentes[0];

      if (proximo) {
        abrirFechamento(
          proximo,
        );

        return;
      }

      setFluxoFinalizado(
        true,
      );

      if (
        onFluxoConcluido
      ) {
        void Promise.resolve(
          onFluxoConcluido(),
        );
      }
    },
    [
      modoFluxoConclusao,
      carregando,
      itemSelecionado,
      fluxoFinalizado,
      pendentes,
      onFluxoConcluido,
    ],
  );

  // Centavos (varredura 11): prévia exata e desconto maior que o
  // total aparece como erro na prévia, sem clamp silencioso p/ 0.
  const subtotalCentavos = itemSelecionado
    ? totalItemCentavos(
        itemSelecionado.quantidade,
        itemSelecionado.valorUnitario,
      )
    : 0;
  const subtotal = centavosParaNumero(subtotalCentavos);
  const descontoCentavos = centavosOuZero(formulario?.desconto);
  const desconto = centavosParaNumero(descontoCentavos);
  const acrescimoCentavos = centavosOuZero(formulario?.acrescimo);
  const acrescimo = centavosParaNumero(acrescimoCentavos);
  const { totalCentavos: valorFinalCentavos, erroDesconto } =
    totalComDescontoCentavos(
      subtotalCentavos,
      descontoCentavos,
      acrescimoCentavos,
    );
  const valorFinal = centavosParaNumero(valorFinalCentavos);

  const totalCustos =
    custos.reduce(
      (
        total,
        custo,
      ) =>
        total +
        numero(
          custo.valor,
        ),
      0,
    );

  function abrirFechamento(
    item:
      ItemFechamentoFinanceiroProcedimento,
  ) {
    setErro(
      "",
    );

    setMensagem(
      "",
    );

    setItemSelecionado(
      item,
    );

    const formularioInicial =
      criarFormulario(item);

    // Responsavel inativo nao pode ser mantido silenciosamente:
    // limpa para o usuario escolher um profissional ativo.
    if (
      formularioInicial.profissionalId &&
      profissionaisAtivos.length > 0 &&
      !profissionaisAtivos.some(
        (profissional) =>
          profissional.id ===
          formularioInicial.profissionalId,
      )
    ) {
      formularioInicial.profissionalId = "";
    }

    if (!formularioInicial.formaPagamento) {
      formularioInicial.formaPagamento = obterFormaPagamentoPadrao(
        opcoesFormaPagamento,
        item.formaPagamentoFechamento,
      );
    }
    setFormulario(formularioInicial);

    setCustos(
      [],
    );
  }

  function fecharModal() {
    if (
      salvando
    ) {
      return;
    }

    setItemSelecionado(
      null,
    );

    setFormulario(
      null,
    );

    setCustos(
      [],
    );
  }

  function cancelarFechamento() {
    if (
      salvando
    ) {
      return;
    }

    fecharModal();

    if (
      modoFluxoConclusao
    ) {
      setFluxoFinalizado(
        true,
      );

      if (
        onCancelarFluxo
      ) {
        onCancelarFluxo();
      }
    }
  }

  function alterarCusto(
    idLocal:
      string,

    campo:
      keyof Omit<
        CustoFormulario,
        "idLocal"
      >,

    valor:
      string,
  ) {
    setCustos(
      (
        atuais,
      ) =>
        atuais.map(
          (
            custo,
          ) =>
            custo.idLocal ===
            idLocal
              ? {
                  ...custo,
                  [campo]:
                    valor,
                }
              : custo,
        ),
    );
  }

  function removerCusto(
    idLocal:
      string,
  ) {
    setCustos(
      (
        atuais,
      ) =>
        atuais.filter(
          (
            custo,
          ) =>
            custo.idLocal !==
            idLocal,
        ),
    );
  }

  async function confirmarFechamento(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    if (
      !itemSelecionado ||
      !formulario
    ) {
      return;
    }

    if (!formulario.profissionalId) {
      setErro(
        profissionaisAtivos.length === 0
          ? `Nenhum profissional ativo com acesso à ${obterAreaAtivaArmazenada() === "HARMONIZACAO" ? "Harmonização" : "Odontologia"}. Ative/cadastre um profissional em Usuários para fechar o procedimento.`
          : "Selecione o profissional ativo que realizou o procedimento e receberá o repasse.",
      );

      return;
    }

    if (
      valorFinal > 0 &&
      !formulario.situacaoPagamento
    ) {
      setErro(
        "Informe se o valor foi recebido agora ou ficará em aberto.",
      );

      return;
    }

    if (erroDesconto) {
      setErro(erroDesconto);
      return;
    }
    if (
      desconto >
        0 &&
      !formulario
        .justificativaDesconto
        .trim()
    ) {
      setErro(
        "Informe a justificativa do desconto.",
      );

      return;
    }

    if (
      acrescimo >
        0 &&
      !formulario
        .justificativaAcrescimo
        .trim()
    ) {
      setErro(
        "Informe a justificativa do acréscimo.",
      );

      return;
    }

    if (valorFinal > 0 && !formulario.formaPagamento) {
      setErro(opcoesFormaPagamento.length ? "Selecione a forma de pagamento cadastrada." : "Nenhuma forma de pagamento ativa cadastrada. Cadastre em Formas de Pagamento antes do fechamento.");
      return;
    }
    const numeroParcelas =
      Number(
        formulario
          .numeroParcelas,
      );

    if (
      !Number.isInteger(
        numeroParcelas,
      ) ||
      numeroParcelas <
        1
    ) {
      setErro(
        "Informe um número de parcelas válido.",
      );

      return;
    }

    const custosPreenchidos =
      custos.filter(
        (
          custo,
        ) =>
          custo.valor
            .trim() !==
          "",
      );

    if (
      custosPreenchidos.some(
        (
          custo,
        ) =>
          numero(
            custo.valor,
          ) <=
          0,
      )
    ) {
      setErro(
        "Todo custo informado deve possuir valor maior que zero.",
      );

      return;
    }

    try {
      setSalvando(
        true,
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      const payloadFechamento = {
          profissionalId:
            formulario.profissionalId,

          desconto,

          acrescimo,

          justificativaDesconto:
            formulario
              .justificativaDesconto
              .trim() ||
            null,

          justificativaAcrescimo:
            formulario
              .justificativaAcrescimo
              .trim() ||
            null,

          formaPagamento: valorFinal > 0 ? (formulario.formaPagamento) : null,

          recebidoAgora:
            valorFinal >
              0 &&
            formulario
              .situacaoPagamento ===
              "RECEBIDO_AGORA",

          numeroParcelas,

          primeiroVencimento:
            valorFinal >
              0 &&
            formulario
              .primeiroVencimento
              ? formulario
                  .primeiroVencimento +
                "T12:00:00"
              : null,

          observacoes:
            formulario
              .observacoes
              .trim() ||
            null,

          custosProfissionais:
            custosPreenchidos.map(
              (
                custo,
              ) => ({
                tipo:
                  custo.tipo,

                descricao:
                  custo
                    .descricao
                    .trim() ||
                  undefined,

                fornecedorNome:
                  custo
                    .fornecedorNome
                    .trim() ||
                  undefined,

                valor:
                  numero(
                    custo.valor,
                  ),
              }),
            ),
      };
      let resultadoFechamento;
      try {
        resultadoFechamento = await fecharProcedimentoFinanceiramente(
          pacienteId,
          itemSelecionado.id,
          payloadFechamento,
        );
      } catch (erroFechamento) {
        const dadosErro = axios.isAxiosError(erroFechamento)
          ? erroFechamento.response?.data
          : null;
        if (
          dadosErro?.codigo !== "COBRANCA_POSSIVEL_DUPLICADA" &&
          dadosErro?.codigo !== "CONTA_POSSIVEL_DUPLICADA"
        ) {
          throw erroFechamento;
        }
        const confirmouDistinta = await confirmarInterno({
          titulo: "Possível cobrança duplicada",
          texto:
            `${dadosErro.erro || "Já existe cobrança deste procedimento."} ` +
            "Só continue se tiver certeza de que é uma cobrança distinta.",
          confirmar: "Confirmo: é cobrança distinta",
          cancelar: "Não fechar",
          perigo: true,
        });
        if (!confirmouDistinta) throw erroFechamento;
        resultadoFechamento = await fecharProcedimentoFinanceiramente(
          pacienteId,
          itemSelecionado.id,
          { ...payloadFechamento, confirmarCobrancaDistinta: true },
        );
      }

      // Nao usar fecharModal() aqui: ele ignora o fechamento
      // enquanto salvando=true e o modal ficava aberto por cima
      // da mensagem de sucesso (botao parecia mudo).
      setItemSelecionado(null);
      setFormulario(null);
      setCustos([]);
      setItens((atuais) => atuais.map((item) => item.id === itemSelecionado.id ? { ...item, statusFechamentoFinanceiro: "FECHADO" as typeof item.statusFechamentoFinanceiro } : item));

      const profissionalEscolhido =
        profissionaisAtivos.find(
          (profissional) =>
            profissional.id === formulario.profissionalId,
        );

      setMensagem(
        "Procedimento fechado financeiramente com sucesso" +
          (profissionalEscolhido
            ? ` para ${profissionalEscolhido.nome}`
            : "") +
          (resultadoFechamento.avisoCobrancaUnica
            ? `. ${resultadoFechamento.avisoCobrancaUnica}`
            : resultadoFechamento.resumo.recebidoAgora
              ? `, com ${moeda(resultadoFechamento.resumo.valorRecebido)} recebido agora.`
              : ". A conta a receber foi gerada e o repasse libera após a quitação do paciente."),
      );

      await carregar();

      if (
        onFechado
      ) {
        await onFechado();
      }
      // A ficha do paciente (cabeçalho/contadores) atualiza sem
      // recarregar a página.
      notificarAtualizacaoFinanceira("fechamento-procedimento");
      window.dispatchEvent(
        new CustomEvent("dm-clinic:ficha-atualizar", {
          detail: { pacienteId },
        }),
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        mensagemErro(
          error,
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  if (
    carregando &&
    itens.length ===
      0
  ) {
    return (
      <section className="finance-close-panel" hidden={modoFluxoConclusao}>
        <div className="finance-close-loading">
          Carregando procedimentos para fechamento...
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="finance-close-panel" hidden={modoFluxoConclusao}>
        <div className="finance-close-header">
          <div>
            <span className="finance-close-eyebrow">
              {obterAreaAtivaArmazenada() === "HARMONIZACAO"
                ? "Harmonização"
                : "Odontologia"}
            </span>

            <h3>
              Procedimentos para fechamento
            </h3>

          </div>

          <div className="finance-close-counter">
            <strong>
              {pendentes.length}
            </strong>

            <span>{pendentes.length === 1 ? "fechamento pendente" : "fechamentos pendentes"}</span>
          </div>
        </div>

        {mensagem && (
          <div role="status" className="finance-close-message success">
            {mensagem}
          </div>
        )}

        {erro && (
          <div role="alert" className="finance-close-message error">
            {erro}
          </div>
        )}

        {pendentes.length ===
        0 ? (
          <div className="finance-close-empty">
            <div className="finance-close-empty-icon">
              ✓
            </div>

            <div>
              <strong>
                Nenhum procedimento aguardando fechamento.
              </strong>

              
            </div>
          </div>
        ) : (
          <div className="finance-close-list">
            {pendentes.map(
              (
                item,
              ) => (
                <article
                  key={
                    item.id
                  }
                  className="finance-close-item"
                >
                  <div className="finance-close-item-main">
                    <div className="finance-close-item-icon">
                      $
                    </div>

                    <div className="finance-close-item-content">
                      <div className="finance-close-item-title-row">
                        <strong>
                          {
                            item.procedimentoNome
                          }
                        </strong>

                        <span className="finance-close-status open">
                          Aguardando fechamento
                        </span>
                      </div>

                      <div className="finance-close-item-meta">
                        <span>
                          {
                            descricaoClinica(
                              item,
                            )
                          }
                        </span>

                        <span>
                          Plano:{" "}
                          {
                            item.plano
                              .titulo ||
                            "Plano odontológico"
                          }
                        </span>

                        <span>
                          Profissional:{" "}
                          {
                            item
                              .profissionalResponsavelNome ||
                            "Responsável definido no plano"
                          }
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="finance-close-item-value">
                    <span>
                      Valor atual
                    </span>

                    <strong>
                      {moeda(centavosParaNumero(valorRealItemCentavos(item)))}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="finance-close-button"
                    onClick={
                      () =>
                        abrirFechamento(
                          item,
                        )
                    }
                  >
                    Fechar procedimento
                  </button>
                </article>
              ),
            )}
          </div>
        )}

        {fechados.length >
          0 && (
          <details className="finance-close-history">
            <summary>
              Fechados recentemente
              <span>
                {
                  fechados.length
                }
              </span>
            </summary>

            <div className="finance-close-history-list">
              {fechados.map(
                (
                  item,
                ) => {
                  const custosAtivos =
                    item
                      .custosProfissionais
                      .filter(
                        (
                          custo,
                        ) =>
                          custo.status !==
                          "CANCELADO",
                      );

                  const total =
                    custosAtivos.reduce(
                      (
                        soma,
                        custo,
                      ) =>
                        soma +
                        numero(
                          custo.valor,
                        ),
                      0,
                    );

                  return (
                    <div
                      key={
                        item.id
                      }
                      className="finance-close-history-item"
                    >
                      <div>
                        <strong>
                          {
                            item.procedimentoNome
                          }
                        </strong>

                        <span>
                          Fechado em{" "}
                          {
                            dataHora(
                              item
                                .fechadoFinanceiroEm,
                            )
                          }
                        </span>
                      </div>

                      <div>
                        <strong>
                          {moeda(centavosParaNumero(valorRealItemCentavos(item)))}
                        </strong>

                        <span>
                          {
                            item.formaPagamentoFechamento
                              ? rotuloFormaPagamento({
                                  formaPagamento: item.formaPagamentoFechamento,
                                  formaPagamentoNome:
                                    (item as { formaPagamentoFechamentoNome?: string | null })
                                      .formaPagamentoFechamentoNome ??
                                    (item as { formaPagamentoNome?: string | null })
                                      .formaPagamentoNome,
                                })
                              : "Sem cobrança"
                          }
                        </span>
                      </div>

                      <div>
                        <strong>
                          {
                            moeda(
                              total,
                            )
                          }
                        </strong>

                        <span>
                          Custos profissionais
                        </span>
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </details>
        )}
      </section>

      {itemSelecionado &&
        formulario && (
        <div
          className="finance-close-overlay"
          role="presentation"
        >
          <form
            className="finance-close-modal"
            onSubmit={
              confirmarFechamento
            }
          >
            <header className="finance-close-modal-header">
              <div>
                <span>
                  Fechamento financeiro
                </span>

                <h3>
                  {
                    itemSelecionado
                      .procedimentoNome
                  }
                </h3>

                <p>
                  {
                    descricaoClinica(
                      itemSelecionado,
                    )
                  }
                </p>
              </div>

              <button
                type="button"
                className="finance-close-modal-x"
                onClick={cancelarFechamento}
                disabled={
                  salvando
                }
              >
                ×
              </button>
            </header>

            <div className="finance-close-modal-body">
              {erro && (
                <div role="alert" className="finance-close-message error">
                  {erro}
                </div>
              )}

              <section className="finance-close-form-section">
                <div className="finance-close-section-heading">
                  <div>
                    <strong>
                      Profissional do procedimento
                    </strong>

                  </div>
                </div>

                {erroDesconto && (
                  <div role="alert" style={{ margin: "10px 0", padding: "10px 12px", borderRadius: 10, background: "rgba(185,28,28,.10)", color: "#991b1b", fontWeight: 600 }}>
                    {erroDesconto}
                  </div>
                )}
                {!erroDesconto && valorFinalCentavos > 0 && (
                  <p role="status">
                    Prévia das parcelas:{" "}
                    <strong>
                      {rotuloParcelamento(
                        valorFinalCentavos,
                        Math.max(
                          1,
                          Math.trunc(Number(formulario.numeroParcelas) || 1),
                        ),
                      )}
                    </strong>{" "}
                    (
                    {previaParcelasCentavos(
                      valorFinalCentavos,
                      Math.max(
                        1,
                        Math.trunc(Number(formulario.numeroParcelas) || 1),
                      ),
                    )
                      .map((valor) => moeda(centavosParaNumero(valor)))
                      .join(" + ")}
                    )
                  </p>
                )}
                <div className="finance-close-form-grid">
                  <label className="wide">
                    <span>
                      Profissional ativo *
                    </span>

                    <select
                      value={formulario.profissionalId}
                      required
                      onChange={(event) =>
                        setFormulario({
                          ...formulario,
                          profissionalId: event.target.value,
                        })
                      }
                    >
                      <option value="">
                        Selecione o profissional
                      </option>

                      {profissionaisAtivos.map((profissional) => (
                        <option
                          key={profissional.id}
                          value={profissional.id}
                        >
                          {profissional.nome}
                        </option>
                      ))}
                    </select>

                    {profissionaisAtivos.length === 0 && (
                      <small>
                        Nenhum profissional ativo com acesso à
                        Odontologia. Ative/cadastre um profissional em
                        Usuários.
                      </small>
                    )}

                    {formulario.profissionalId &&
                      !profissionaisAtivos.some(
                        (profissional) =>
                          profissional.id ===
                          formulario.profissionalId,
                      ) && (
                        <small>
                          O responsável atual não está ativo. Selecione
                          um profissional ativo para fechar.
                        </small>
                      )}
                  </label>
                </div>
              </section>

              <section className="finance-close-form-section">
                <div className="finance-close-section-heading">
                  <div>
                    <strong>
                      Valores do procedimento
                    </strong>

                    <span>
                      
                    </span>
                  </div>
                </div>

                <div className="finance-close-values-preview">
                  <div>
                    <span>
                      Valor base
                    </span>

                    <strong>
                      {
                        moeda(
                          subtotal,
                        )
                      }
                    </strong>
                  </div>

                  <div>
                    <span>
                      Desconto
                    </span>

                    <strong>
                      -{" "}
                      {
                        moeda(
                          desconto,
                        )
                      }
                    </strong>
                  </div>

                  <div>
                    <span>
                      Acréscimo
                    </span>

                    <strong>
                      +{" "}
                      {
                        moeda(
                          acrescimo,
                        )
                      }
                    </strong>
                  </div>

                  <div className="total">
                    <span>
                      Valor final
                    </span>

                    <strong>
                      {
                        moeda(
                          valorFinal,
                        )
                      }
                    </strong>
                  </div>
                </div>

                <div className="finance-close-form-grid">
                  <label>
                    <span>
                      Desconto
                    </span>

                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={
                        formulario
                          .desconto
                      }
                      onChange={
                        (
                          event,
                        ) =>
                          setFormulario(
                            {
                              ...formulario,
                              desconto:
                                event
                                  .target
                                  .value,
                            },
                          )
                      }
                      onBlur={
                        (
                          event,
                        ) =>
                          setFormulario({
                            ...formulario,
                            desconto: normalizarTextoCampoMoeda(
                              event.target.value,
                            ),
                          })
                      }
                    />
                  </label>

                  <label>
                    <span>
                      Acréscimo
                    </span>

                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={
                        formulario
                          .acrescimo
                      }
                      onChange={
                        (
                          event,
                        ) =>
                          setFormulario(
                            {
                              ...formulario,
                              acrescimo:
                                event
                                  .target
                                  .value,
                            },
                          )
                      }
                      onBlur={
                        (
                          event,
                        ) =>
                          setFormulario({
                            ...formulario,
                            acrescimo: normalizarTextoCampoMoeda(
                              event.target.value,
                            ),
                          })
                      }
                    />
                  </label>

                  {desconto >
                    0 && (
                    <label className="wide">
                      <span>
                        Justificativa do desconto *
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .justificativaDesconto
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormulario(
                              {
                                ...formulario,
                                justificativaDesconto:
                                  event
                                    .target
                                    .value,
                              },
                            )
                        }
                        placeholder="Ex.: condição comercial autorizada"
                      />
                    </label>
                  )}

                  {acrescimo >
                    0 && (
                    <label className="wide">
                      <span>
                        Justificativa do acréscimo *
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .justificativaAcrescimo
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormulario(
                              {
                                ...formulario,
                                justificativaAcrescimo:
                                  event
                                    .target
                                    .value,
                              },
                            )
                        }
                        placeholder="Ex.: material especial"
                      />
                    </label>
                  )}
                </div>
              </section>

              {valorFinal >
                0 && (
                <section className="finance-close-form-section">
                  <div className="finance-close-section-heading">
                    <div>
                      <strong>
                        Cobrança do paciente
                      </strong>

                      <span>
                        
                      </span>
                    </div>
                  </div>

                  <div className="finance-close-payment-status">
                    <label
                      className={
                        formulario
                          .situacaoPagamento ===
                        "RECEBIDO_AGORA"
                          ? "is-selected"
                          : ""
                      }
                    >
                      <input
                        type="radio"
                        name="situacaoPagamento"
                        value="RECEBIDO_AGORA"
                        required
                        checked={
                          formulario
                            .situacaoPagamento ===
                          "RECEBIDO_AGORA"
                        }
                        onChange={() =>
                          setFormulario(
                            {
                              ...formulario,
                              situacaoPagamento:
                                "RECEBIDO_AGORA",
                            },
                          )
                        }
                      />

                      <span>
                        <strong>
                          Recebido agora
                        </strong>

                        <small>
                          Pago.
                        </small>
                      </span>
                    </label>

                    <label
                      className={
                        formulario
                          .situacaoPagamento ===
                        "EM_ABERTO"
                          ? "is-selected"
                          : ""
                      }
                    >
                      <input
                        type="radio"
                        name="situacaoPagamento"
                        value="EM_ABERTO"
                        checked={
                          formulario
                            .situacaoPagamento ===
                          "EM_ABERTO"
                        }
                        onChange={() =>
                          setFormulario(
                            {
                              ...formulario,
                              situacaoPagamento:
                                "EM_ABERTO",
                            },
                          )
                        }
                      />

                      <span>
                        <strong>
                          Deixar em aberto
                        </strong>

                        <small>
                          Receber depois.
                        </small>
                      </span>
                    </label>
                  </div>

                  {formulario
                    .situacaoPagamento ===
                    "RECEBIDO_AGORA" && (
                    <div className="finance-close-payment-info">
                      O valor será registrado como recebido agora.
                      Todas as parcelas deste fechamento ficarão quitadas.
                    </div>
                  )}

                  <div className="finance-close-form-grid payment">
                    <label>
                      <span>
                        Forma de pagamento
                      </span>

                      <select
                        value={
                          formulario
                            .formaPagamento
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormulario(
                              {
                                ...formulario,
                                formaPagamento:
                                  event
                                    .target
                                    .value,
                              },
                            )
                        }
                        required={valorFinal > 0}
                      >
                        <option value="">Selecione a forma cadastrada</option>
                        {opcoesFormaPagamento.map((forma) => (
                          <option key={forma.valor} value={forma.valor}>{forma.nome}</option>
                        ))}
                      </select>
                      {opcoesFormaPagamento.length === 0 && <small>Nenhuma forma ativa cadastrada — cadastre em Formas de Pagamento.</small>}
                    </label>

                    <label>
                      <span>
                        Parcelas
                      </span>

                      <input
                        type="number"
                        min="1"
                        max="60"
                        step="1"
                        value={
                          formulario
                            .numeroParcelas
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormulario(
                              {
                                ...formulario,
                                numeroParcelas:
                                  event
                                    .target
                                    .value,
                              },
                            )
                        }
                      />
                    </label>

                    <label>
                      <span>
                        Primeiro vencimento
                      </span>

                      <input
                        type="date"
                        value={
                          formulario
                            .primeiroVencimento
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormulario(
                              {
                                ...formulario,
                                primeiroVencimento:
                                  event
                                    .target
                                    .value,
                              },
                            )
                        }
                      />
                    </label>
                  </div>
                </section>
              )}

              <section className="finance-close-form-section professional-costs">
                <div className="finance-close-section-heading">
                  <div>
                    <strong>
                      Custos do profissional
                    </strong>

                  </div>

                  <button
                    type="button"
                    className="finance-close-add-cost"
                    onClick={
                      () =>
                        setCustos(
                          (
                            atuais,
                          ) => [
                            ...atuais,
                            criarCusto(),
                          ],
                        )
                    }
                  >
                    + Adicionar custo
                  </button>
                </div>

                {custos.length ===
                0 ? (
                  <div className="finance-close-no-costs">
                    Nenhum custo profissional informado.
                  </div>
                ) : (
                  <div className="finance-close-cost-list">
                    {custos.map(
                      (
                        custo,
                        indice,
                      ) => (
                        <div
                          key={
                            custo.idLocal
                          }
                          className="finance-close-cost-card"
                        >
                          <div className="finance-close-cost-card-header">
                            <strong>
                              Custo{" "}
                              {
                                indice +
                                1
                              }
                            </strong>

                            <button
                              type="button"
                              onClick={
                                () =>
                                  removerCusto(
                                    custo.idLocal,
                                  )
                              }
                            >
                              Remover
                            </button>
                          </div>

                          <div className="finance-close-form-grid cost">
                            <label>
                              <span>
                                Tipo
                              </span>

                              <select
                                value={
                                  custo.tipo
                                }
                                onChange={
                                  (
                                    event,
                                  ) =>
                                    alterarCusto(
                                      custo.idLocal,
                                      "tipo",
                                      event
                                        .target
                                        .value,
                                    )
                                }
                              >
                                {tiposCusto.map(
                                  (
                                    tipo,
                                  ) => (
                                    <option
                                      key={
                                        tipo
                                      }
                                      value={
                                        tipo
                                      }
                                    >
                                      {
                                        nomesTiposCusto[
                                          tipo
                                        ]
                                      }
                                    </option>
                                  ),
                                )}
                              </select>
                            </label>

                            <label>
                              <span>
                                Valor
                              </span>

                              <input
                                type="text"
                                inputMode="decimal"
                                value={
                                  custo.valor
                                }
                                onChange={
                                  (
                                    event,
                                  ) =>
                                    alterarCusto(
                                      custo.idLocal,
                                      "valor",
                                      event
                                        .target
                                        .value,
                                    )
                                }
                                onBlur={(event) =>
                                  alterarCusto(
                                    custo.idLocal,
                                    "valor",
                                    normalizarTextoCampoMoeda(
                                      event.target.value,
                                    ),
                                  )
                                }
                                placeholder="0,00"
                              />
                            </label>

                            <label>
                              <span>
                                Fornecedor / protético
                              </span>

                              <input
                                type="text"
                                value={
                                  custo
                                    .fornecedorNome
                                }
                                onChange={
                                  (
                                    event,
                                  ) =>
                                    alterarCusto(
                                      custo.idLocal,
                                      "fornecedorNome",
                                      event
                                        .target
                                        .value,
                                    )
                                }
                                placeholder="Nome do fornecedor"
                              />
                            </label>

                            <label className="wide">
                              <span>
                                Descrição
                              </span>

                              <input
                                type="text"
                                value={
                                  custo
                                    .descricao
                                }
                                onChange={
                                  (
                                    event,
                                  ) =>
                                    alterarCusto(
                                      custo.idLocal,
                                      "descricao",
                                      event
                                        .target
                                        .value,
                                    )
                                }
                                placeholder="Ex.: coroa em porcelana"
                              />
                            </label>
                          </div>
                        </div>
                      ),
                    )}

                    <div className="finance-close-cost-total">
                      <span>
                        Total de custos do profissional
                      </span>

                      <strong>
                        {
                          moeda(
                            totalCustos,
                          )
                        }
                      </strong>
                    </div>
                  </div>
                )}
              </section>

              <section className="finance-close-form-section">
                <label className="finance-close-observations">
                  <span>
                    Observações do fechamento
                  </span>

                  <textarea
                    rows={
                      3
                    }
                    value={
                      formulario
                        .observacoes
                    }
                    onChange={
                      (
                        event,
                      ) =>
                        setFormulario(
                          {
                            ...formulario,
                            observacoes:
                              event
                                .target
                                .value,
                          },
                        )
                    }
                    placeholder="Informações adicionais sobre este fechamento..."
                  />
                </label>
              </section>
            </div>

            <footer className="finance-close-modal-footer">
              <div className="finance-close-final-summary">
                <span>
                  Paciente será cobrado (se já houver conta deste
                  procedimento/orçamento, ela é reutilizada — cobrança
                  única, sem gerar outra)
                </span>

                <strong>
                  {
                    moeda(
                      valorFinal,
                    )
                  }
                </strong>
              </div>

              <div className="finance-close-modal-actions">
                <button
                  type="button"
                  className="finance-close-cancel"
                  onClick={cancelarFechamento}
                  disabled={
                    salvando
                  }
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="finance-close-confirm"
                  disabled={
                    salvando
                  }
                >
                  {
                    salvando
                      ? "Fechando..."
                      : "Confirmar fechamento"
                  }
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

export default FechamentoProcedimentosFinanceiro;
