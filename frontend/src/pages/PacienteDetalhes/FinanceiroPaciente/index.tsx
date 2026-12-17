import { criarControladorAvisos } from "../../../utils/avisos";
import axios from "axios";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import { formatarDataPagamento } from "../../../utils/busca-e-datas";
import api from "../../../services/api";

import {
  criarReciboPorPagamento,
  emitirRecibo,
  listarRecibosPaciente,
} from "../../../services/recibos";

import {
  listarFormasPagamento,
} from "../../../services/formas-pagamento";

import { obterFormaPagamentoPadrao } from "../../../utils/formas-pagamento-opcoes";
import {
  deduplicarPorIdENumero,
  montarOpcoesFormaPagamentoDaArea,
  rotuloFormaPagamento,
  type OpcaoFormaPagamentoArea,
} from "../../../services/area-e-forma-pagamento";
import { limparCodigosInternos, tituloLegivel } from "../../../utils/texto-legivel";


import type {
  ContaReceber,
  OrcamentoFinanceiro,
  PagamentoReceber,
  ParcelaReceber,
  ResumoFinanceiroPaciente,
  StatusContaReceber,
  StatusParcelaReceber,
} from "../../../types/financeiro";

import type {
  ReciboPagamento,
} from "../../../types/recibos";

import FechamentoProcedimentosFinanceiro from "./FechamentoProcedimentos";

import ProximoPasso from "../../../components/FluxoModulos/ProximoPasso";
import { urlReceberGestao } from "../../../utils/contexto-fluxo";
import {
  confirmarInterno,
  pedirMotivoInterno,
} from "../../../utils/dialogo-interno";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  paraCentavos,
  previaParcelasCentavos,
  rotuloParcelamento,
  normalizarTextoCampoMoeda,
  numeroCampoMoeda,
  saldoParcelaCentavos,
  textoInputMoedaPtBr,
} from "../../../utils/moeda-centavos";
import BaixaParcelaReceberModal, {
  type DadosBaixaParcela,
} from "../../../components/FluxoModulos/BaixaParcelaReceberModal";
import ReciboDocumentoAcoes from "../RecibosPaciente/ReciboDocumentoAcoes";
import { escolherProfissionalPdfRecibo } from "../../../utils/recibo-pdf";
import MensagemAcao from "../../../components/MensagemAcao";
import { aoAtualizarFinanceiro, notificarAtualizacaoFinanceira, saldoExibidoContaCancelada } from "../../../utils/atualizacao-financeira";
import "./financeiro-paciente.css";

interface FinanceiroPacienteProps {
  pacienteId: string;
  // Atalho para a aba Recibos da ficha (varredura 12): o recibo
  // completo (emitir/cancelar/vincular) mora lá; aqui o modal
  // reusa as ações de PDF/assinatura e oferece o atalho.
  onAbrirRecibos?: () => void;
  // Área da ficha que está exibindo o financeiro. Sem ela, vale a área
  // ativa; com ela, o subtítulo nunca mostra a área errada (ex.: ficha
  // de Harmonização aberta com Odontologia ativa no topo).
  area?: "ODONTOLOGIA" | "HARMONIZACAO";
}

interface FormularioContaReceber {
  orcamentoId: string;
  descricao: string;
  dataCompetencia: string;
  valorTotal: string;
  numeroParcelas: string;
  primeiroVencimento: string;
  observacoes: string;
}

interface PagamentoSelecionado {
  contaId: string;
  descricaoConta: string;
  parcela: ParcelaReceber;
  formaInicial: string;
}

type FiltroStatusConta =
  | "TODAS"
  | StatusContaReceber;

const nomesStatus: Record<
  StatusContaReceber |
  StatusParcelaReceber,
  string
> = {
  PENDENTE: "Pendente",
  PARCIAL: "Parcial",
  PAGA: "Paga",
  ATRASADA: "Atrasada",
  CANCELADA: "Cancelada",
};



const filtrosStatus: Array<{
  valor: FiltroStatusConta;
  nome: string;
}> = [
  {
    valor: "TODAS",
    nome: "Todas",
  },
  {
    valor: "PENDENTE",
    nome: "Pendentes",
  },
  {
    valor: "PARCIAL",
    nome: "Parciais",
  },
  {
    valor: "ATRASADA",
    nome: "Atrasadas",
  },
  {
    valor: "PAGA",
    nome: "Pagas",
  },
  {
    valor: "CANCELADA",
    nome: "Canceladas",
  },
];

function obterDataLocalAtual() {
  const agora =
    new Date();

  const dataLocal =
    new Date(
      agora.getTime() -
        agora.getTimezoneOffset() *
          60 *
          1000,
    );

  return dataLocal
    .toISOString()
    .slice(0, 10);
}

function criarFormularioConta():
  FormularioContaReceber {
  const dataAtual =
    obterDataLocalAtual();

  return {
    orcamentoId: "",
    descricao: "",
    dataCompetencia:
      dataAtual,
    valorTotal: "",
    numeroParcelas: "1",
    primeiroVencimento:
      dataAtual,
    observacoes: "",
  };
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

function formatarData(
  data:
    | string
    | null
    | undefined,
) {
  if (!data) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(
    new Date(data),
  );
}

function formatarDataHora(
  valor: string | null | undefined,
) {
  // Pagamento é data pura: sem hora fictícia do marcador UTC;
  // instante real sai no fuso de Brasília. Pagamentos antigos
  // gravados à meia-noite (UTC ou Brasília) também são só data.
  if (valor) {
    const data = new Date(valor);
    if (
      !Number.isNaN(data.getTime()) &&
      data.getUTCMinutes() === 0 &&
      data.getUTCSeconds() === 0 &&
      [0, 3, 12, 15].includes(data.getUTCHours())
    ) {
      return formatarData(valor);
    }
  }
  return formatarDataPagamento(valor);
}

// Observações podem trazer código interno da origem
// (ODONTOLOGIA_EVOLUCAO:/HARMONIZACAO_EVOLUCAO:/RECIBO_PAGAMENTO):
// na tela vai só o texto legível.
function limparTextoInterno(valor: string | null | undefined) {
  return String(valor || "")
    .replace(/\b(ODONTOLOGIA|HARMONIZACAO)_EVOLUCAO\s*:\s*/gi, "")
    .replace(/\bRECIBO_PAGAMENTO\b/g, "recibo de pagamento")
    .replace(/\bdataValidade\b/g, "data de validade")
    .trim();
}

function extrairMensagemErro(
  error: unknown,
  mensagemPadrao: string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    return (
      error.response?.data
        ?.erro ||
      mensagemPadrao
    );
  }

  return mensagemPadrao;
}

function calcularPercentualPago(
  conta: ContaReceber,
) {
  if (
    conta.valorTotal <= 0
  ) {
    return 0;
  }

  return Math.min(
    100,
    Math.max(
      0,
      (
        conta.valorPago /
        conta.valorTotal
      ) * 100,
    ),
  );
}

function obterSaldoParcela(
  parcela: ParcelaReceber,
) {
  // Em centavos e de volta: saldo exibido/comparado é o exato,
  // sem drift de float antes/depois do recebimento.
  return centavosParaNumero(saldoParcelaCentavos(parcela));
}

function FinanceiroPaciente({
  pacienteId,
  area,
  onAbrirRecibos,
}: FinanceiroPacienteProps) {
  /* MODO_FINANCEIRO_PROFISSIONAL */
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  const rotuloAreaFinanceiro =
    (area ?? areaAtiva) === "ODONTOLOGIA"
      ? "Odontologia"
      : "Harmonização";

  const modoProfissional =
    usuario?.perfil ===
    "PROFISSIONAL";
  const [
    resumo,
    setResumo,
  ] =
    useState<
      ResumoFinanceiroPaciente | null
    >(null);

  const [
    contas,
    setContas,
  ] =
    useState<
      ContaReceber[]
    >([]);

  const [
    orcamentos,
    setOrcamentos,
  ] =
    useState<
      OrcamentoFinanceiro[]
    >([]);

  // Erro do recebimento DENTRO do modal (varredura 11): o aviso da
  // página ficava atrás do modal e parecia que nada aconteceu.
  const [erroPagamento, setErroPagamento] = useState("");
  const [
    formularioConta,
    setFormularioConta,
  ] =
    useState<FormularioContaReceber>(
      criarFormularioConta(),
    );

  const [
    pagamentoSelecionado,
    setPagamentoSelecionado,
  ] =
    useState<PagamentoSelecionado | null>(
      null,
    );


  const [
    opcoesFormaPagamento,
    setOpcoesFormaPagamento,
  ] =
    useState<
      OpcaoFormaPagamentoArea[]
    >(
      [],
    );

  const [
    contasExpandidas,
    setContasExpandidas,
  ] =
    useState<Set<string>>(
      new Set(),
    );

  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState<FiltroStatusConta>(
      "TODAS",
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    salvandoConta,
    setSalvandoConta,
  ] =
    useState(false);

  const [
    salvandoPagamento,
    setSalvandoPagamento,
  ] =
    useState(false);

  const [
    processandoAcao,
    setProcessandoAcao,
  ] =
    useState("");

  const [
    recibosPagamento,
    setRecibosPagamento,
  ] =
    useState<
      ReciboPagamento[]
    >([]);

  const [
    reciboVisualizado,
    setReciboVisualizado,
  ] =
    useState<
      ReciboPagamento | null
    >(null);
  const [reciboParaBaixarPdf, setReciboParaBaixarPdf] = useState("");
  const [profissionalPdf, setProfissionalPdf] = useState<{
    reciboId: string;
    profissionalId: string;
  } | null>(null);

  const [
    mensagem,
    setMensagem,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso: mostrarMensagem, mostrarErro } =
    criarControladorAvisos(setMensagem, setErro);

  const idsOrcamentosVinculados =
    useMemo(
      () =>
        new Set(
          contas
            .map(
              (conta) =>
                conta.orcamentoId,
            )
            .filter(
              (
                id,
              ): id is string =>
                Boolean(id),
            ),
        ),
      [contas],
    );

  const orcamentosDisponiveis =
    useMemo(
      () =>
        orcamentos.filter(
          (orcamento) =>
            !idsOrcamentosVinculados.has(
              orcamento.id,
            ) &&
            orcamento.status !==
              "RECUSADO" &&
            orcamento.status !==
              "CANCELADO",
        ),
      [
        orcamentos,
        idsOrcamentosVinculados,
      ],
    );

  const contasFiltradas =
    useMemo(
      () => {
        if (
          filtroStatus ===
          "TODAS"
        ) {
          return contas;
        }

        return contas.filter(
          (conta) =>
            conta.status ===
            filtroStatus,
        );
      },
      [
        contas,
        filtroStatus,
      ],
    );

  const reciboAtivoPorPagamento =
    useMemo(
      () => {
        const mapa =
          new Map<
            string,
            ReciboPagamento
          >();

        recibosPagamento
          .filter(
            (
              recibo,
            ) =>
              recibo.status !==
                "CANCELADO" &&
              Boolean(
                recibo
                  .pagamentoReceberId,
              ),
          )
          .forEach(
            (
              recibo,
            ) => {
              if (
                recibo
                  .pagamentoReceberId
              ) {
                mapa.set(
                  recibo
                    .pagamentoReceberId,
                  recibo,
                );
              }
            },
          );

        return mapa;
      },
      [
        recibosPagamento,
      ],
    );

  // Varredura 9: resposta antiga não sobrescreve a recarga pós-ação.
  const sequenciaCargaRef = useRef(0);

  async function carregarDados(
    mostrarCarregamento = true,
  ) {
    const sequencia = ++sequenciaCargaRef.current;
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregando(
          true,
        );
      }

      mostrarErro("");

      /* CARREGAMENTO_FINANCEIRO_POR_PERFIL */
      const [
        resumoResponse,
        contasResponse,
        recibosResponse,
      ] =
        await Promise.all([
          api.get<ResumoFinanceiroPaciente>(
            `/pacientes/${pacienteId}/financeiro/resumo`,
          ),

          api.get<ContaReceber[]>(
            `/pacientes/${pacienteId}/contas-receber`,
          ),

          listarRecibosPaciente(
            pacienteId,
          ),
        ]);

      if (sequencia !== sequenciaCargaRef.current) return;
      setResumo(
        resumoResponse.data,
      );

      setContas(
        [...new Map(contasResponse.data.map((c) => [c.id, c])).values()].sort(
          (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime(),
        ),
      );

      setRecibosPagamento(
        recibosResponse.recibos,
      );

      if (
        modoProfissional
      ) {
        setOrcamentos(
          [],
        );
      }
      else {
        const orcamentosResponse =
          await api.get<OrcamentoFinanceiro[]>(
            `/pacientes/${pacienteId}/orcamentos`,
          );

        setOrcamentos(
          orcamentosResponse.data,
        );
      }
      setContasExpandidas(
        (estadoAtual) => {
          if (
            estadoAtual.size >
            0
          ) {
            return estadoAtual;
          }

          const primeiraConta =
            contasResponse
              .data[0];

          return primeiraConta
            ? new Set([
                primeiraConta.id,
              ])
            : new Set();
        },
      );
    } catch (error) {
      if (sequencia !== sequenciaCargaRef.current) return;
      console.error(
        error,
      );

      mostrarErro(
        mostrarCarregamento
          ? extrairMensagemErro(
              error,
              "Não foi possível carregar o financeiro do paciente.",
            )
          : "A operação foi salva, mas os contadores não atualizaram automaticamente. Recarregue a aba para conferir os totais.",
      );
    } finally {
      if (
        mostrarCarregamento &&
        sequencia === sequenciaCargaRef.current
      ) {
        setCarregando(
          false,
        );
      }
    }
  }

  useEffect(() => {
    void carregarDados();
  }, [pacienteId]);

  // Varredura 17: ação de dinheiro em outra tela/aba atualiza os
  // cards aqui na hora, sem recarregar a página.
  useEffect(
    () => aoAtualizarFinanceiro(() => void carregarDados(false)),
    [pacienteId],
  );

  // Mensagem junto à ação (varredura 13): erro/sucesso mora no
  // bloco de contas/parcelas (MensagemAcao), não mais só no topo
  // com rolagem da aba inteira de volta ao cabeçalho.

  useEffect(
    () => {
      let cancelado = false;

      async function carregarFormasPagamento() {
        try {
          const resposta =
            await listarFormasPagamento({
              ativo: true,
              limite: 100,
            });

          if (!cancelado) {
            // Só área da ficha + Ambas (selo); outra área nunca vaza.
            setOpcoesFormaPagamento(
              montarOpcoesFormaPagamentoDaArea(
                resposta.itens,
                area ?? areaAtiva,
              ),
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
    [area, areaAtiva],
  );

  // Sem forçar primeira forma/Pix: padrão só combinada ou única cadastrada.

  function limparAvisos() {
    mostrarMensagem("");
    mostrarErro("");
  }

  function alterarCampoConta(
    campo:
      keyof FormularioContaReceber,
    valor: string,
  ) {
    setFormularioConta(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function selecionarOrcamento(
    orcamentoId: string,
  ) {
    const orcamento =
      orcamentosDisponiveis.find(
        (item) =>
          item.id ===
          orcamentoId,
      );

    if (!orcamento) {
      setFormularioConta(
        (
          estadoAtual,
        ) => ({
          ...estadoAtual,
          orcamentoId: "",
        }),
      );

      return;
    }

    setFormularioConta(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        orcamentoId:
          orcamento.id,

        descricao:
          orcamento.titulo ||
          "Tratamento odontológico ou estético",

        valorTotal: textoInputMoedaPtBr(orcamento.total),

        numeroParcelas:
          String(
            Math.max(
              1,
              orcamento.parcelas ||
                1,
            ),
          ),

        observacoes:
          orcamento.formaPagamento
            ? `Condição informada no orçamento: ${orcamento.formaPagamento}`
            : estadoAtual.observacoes,
      }),
    );
  }

  function limparFormularioConta() {
    setFormularioConta(
      criarFormularioConta(),
    );

    limparAvisos();
  }

  async function salvarConta(
    event: FormEvent,
  ) {
    event.preventDefault();

    try {
      setSalvandoConta(
        true,
      );

      limparAvisos();

      // Campo monetário de texto, parse em centavos (varredura
      // 19): "450" envia 450,00 exatos; type=number+Number()
      // aceitava o step da roda/setas (450 -> 449,96).
      const valorTotal =
        numeroCampoMoeda(
          formularioConta
            .valorTotal,
        ) ?? Number.NaN;

      const numeroParcelas =
        Number(
          formularioConta
            .numeroParcelas,
        );

      if (
        !formularioConta
          .descricao
          .trim()
      ) {
        mostrarErro(
          "Informe a descrição da conta.",
        );

        return;
      }

      if (
        !Number.isFinite(
          valorTotal,
        ) ||
        valorTotal <= 0
      ) {
        mostrarErro(
          "Informe um valor total maior que zero.",
        );

        return;
      }

      if (
        !Number.isInteger(
          numeroParcelas,
        ) ||
        numeroParcelas <= 0
      ) {
        mostrarErro(
          "Informe uma quantidade válida de parcelas.",
        );

        return;
      }

      const dadosConta = {
        orcamentoId: formularioConta.orcamentoId || null,
        descricao: formularioConta.descricao,
        dataCompetencia: formularioConta.dataCompetencia,
        valorTotal,
        numeroParcelas,
        primeiroVencimento: formularioConta.primeiroVencimento,
        observacoes: formularioConta.observacoes,
      };
      let respostaConta;
      try {
        respostaConta = await api.post(
          `/pacientes/${pacienteId}/contas-receber`,
          dadosConta,
        );
      } catch (erroConta) {
        const dadosErro = axios.isAxiosError(erroConta)
          ? erroConta.response?.data
          : null;
        if (dadosErro?.codigo !== "CONTA_POSSIVEL_DUPLICADA") throw erroConta;
        const existente = dadosErro.contaExistente;
        const confirmouDistinta = await confirmarInterno({
          titulo: "Possível cobrança duplicada",
          texto:
            `${dadosErro.erro || "Já existe conta semelhante para este paciente."}` +
            (existente
              ? ` Conta existente: ${existente.descricao} — ${formatarMoeda(Number(existente.valorTotal) || 0)}.`
              : "") +
            " Criar outra conta mesmo assim?",
          confirmar: "Confirmo: é cobrança distinta",
          cancelar: "Usar a conta existente",
          perigo: true,
        });
        if (!confirmouDistinta) {
          mostrarMensagem(
            "Nenhuma conta nova foi criada: use a conta existente para não duplicar a cobrança.",
          );
          await carregarDados(false);
          return;
        }
        respostaConta = await api.post(
          `/pacientes/${pacienteId}/contas-receber`,
          { ...dadosConta, confirmarCobrancaDistinta: true },
        );
      }

      notificarAtualizacaoFinanceira("criar-conta-receber");
      mostrarMensagem(
        respostaConta.data?.avisoCobrancaUnica ||
          "Conta a receber criada com sucesso.",
      );

      setFormularioConta(
        criarFormularioConta(),
      );

      await carregarDados(
        false,
      );
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível criar a conta a receber.",
        ),
      );
    } finally {
      setSalvandoConta(
        false,
      );
    }
  }

  function alternarConta(
    contaId: string,
  ) {
    setContasExpandidas(
      (
        estadoAtual,
      ) => {
        const novoEstado =
          new Set(
            estadoAtual,
          );

        if (
          novoEstado.has(
            contaId,
          )
        ) {
          novoEstado.delete(
            contaId,
          );
        } else {
          novoEstado.add(
            contaId,
          );
        }

        return novoEstado;
      },
    );
  }

  function abrirPagamento(
    conta: ContaReceber,
    parcela: ParcelaReceber,
  ) {
    setPagamentoSelecionado({
      contaId: conta.id,
      descricaoConta: conta.descricao,
      parcela,
      // Recebimento pré-seleciona a forma combinada no orçamento/
      // conta (varredura 10); só sem combinada vale a última usada.
      formaInicial: obterFormaPagamentoPadrao(
        opcoesFormaPagamento,
        conta.formaPagamento ||
          conta.orcamento?.formaPagamento ||
          parcela.pagamentos?.filter((pg) => !pg.estornado).at(-1)?.formaPagamento ||
          conta.pagamentos?.filter((pg) => !pg.estornado).at(-1)?.formaPagamento,
      ),
    });
    setErroPagamento("");
    limparAvisos();
  }

  function fecharPagamento() {
    if (salvandoPagamento) return;
    setPagamentoSelecionado(null);
  }

  // Baixa pelo modal ÚNICO compartilhado com a Gestão Financeira
  // (varredura 12): validações/capacidades moram no componente;
  // aqui ficam o endpoint da ficha e a atualização otimista.
  async function salvarPagamento(dados: DadosBaixaParcela) {
    if (!pagamentoSelecionado) return;
    try {
      setSalvandoPagamento(true);
      limparAvisos();
      const valor = dados.valor;
      const saldo = obterSaldoParcela(pagamentoSelecionado.parcela);
      const parcelaPaga = pagamentoSelecionado.parcela;
      const contaIdPaga = pagamentoSelecionado.contaId;
      await api.post(
        `/parcelas-receber/${pagamentoSelecionado.parcela.id}/pagamentos`,
        {
          valor,
          formaPagamento: dados.formaPagamento,
          dataPagamento: dados.dataPagamento,
          numeroDocumento: dados.numeroDocumento,
          observacoes: dados.observacoes,
        },
      );

      // Varredura 9: parcela/conta/contadores mudam na tela na hora
      // (antes só depois da recarga; atrasada/falha = "parcela paga"
      // continuava pendente na lista). A recarga abaixo reconcilia
      // com o servidor, inclusive o pagamento no histórico.
      const saldoRestanteCentavos = Math.max(
        0,
        (paraCentavos(saldo) ?? 0) - (paraCentavos(valor) ?? 0),
      );
      const saldoRestante = centavosParaNumero(saldoRestanteCentavos);
      const quitada = saldoRestanteCentavos === 0;
      setContas((atuais) =>
        atuais.map((conta) =>
          conta.id !== contaIdPaga
            ? conta
            : {
                ...conta,
                valorPago: centavosParaNumero(
                  centavosOuZero(conta.valorPago) + (paraCentavos(valor) ?? 0),
                ),
                saldo: centavosParaNumero(
                  Math.max(
                    0,
                    centavosOuZero(conta.saldo) - (paraCentavos(valor) ?? 0),
                  ),
                ),
                status:
                  Math.max(
                    0,
                    centavosOuZero(conta.saldo) - (paraCentavos(valor) ?? 0),
                  ) === 0
                    ? "PAGA"
                    : conta.status === "PENDENTE"
                      ? "PARCIAL"
                      : conta.status,
                parcelas: conta.parcelas.map((parcela) =>
                  parcela.id !== parcelaPaga.id
                    ? parcela
                    : {
                        ...parcela,
                        valorPago: centavosParaNumero(
                          centavosOuZero(parcela.valorPago) +
                            (paraCentavos(valor) ?? 0),
                        ),
                        saldo: saldoRestante,
                        status: quitada ? "PAGA" : parcela.status === "PENDENTE" ? "PARCIAL" : parcela.status,
                      },
                ),
              },
        ),
      );
      setResumo((atual) =>
        atual
          ? {
              ...atual,
              totalPago: centavosParaNumero(
                centavosOuZero(atual.totalPago) + (paraCentavos(valor) ?? 0),
              ),
              totalPendente: centavosParaNumero(
                Math.max(
                  0,
                  centavosOuZero(atual.totalPendente) -
                    (paraCentavos(valor) ?? 0),
                ),
              ),
              totalAtrasado:
                parcelaPaga.status === "ATRASADA"
                  ? centavosParaNumero(
                      Math.max(
                        0,
                        centavosOuZero(atual.totalAtrasado) -
                          (paraCentavos(valor) ?? 0),
                      ),
                    )
                  : atual.totalAtrasado,
              parcelasVencidas:
                quitada && parcelaPaga.status === "ATRASADA"
                  ? Math.max(0, Number(atual.parcelasVencidas || 0) - 1)
                  : atual.parcelasVencidas,
              // Saldo restante da conta no card acompanha a baixa na
              // hora (varredura 12), sem esperar a recarga.
              proximoVencimento:
                atual.proximoVencimento &&
                atual.proximoVencimento.contaId === contaIdPaga
                  ? {
                      ...atual.proximoVencimento,
                      saldo: centavosParaNumero(
                        Math.max(
                          0,
                          centavosOuZero(atual.proximoVencimento.saldo) -
                            (paraCentavos(valor) ?? 0),
                        ),
                      ),
                    }
                  : atual.proximoVencimento,
            }
          : atual,
      );

      setPagamentoSelecionado(null);
      setErroPagamento("");
      mostrarMensagem("Pagamento registrado com sucesso.");
      notificarAtualizacaoFinanceira("receber");
      await carregarDados(false);
    } catch (error) {
      console.error(error);
      // Erro dentro do modal único; sucesso antigo não fica junto.
      mostrarMensagem("");
      setErroPagamento(
        extrairMensagemErro(
          error,
          "Não foi possível registrar o pagamento.",
        ),
      );
    } finally {
      setSalvandoPagamento(false);
    }
  }

  function atualizarReciboLocal(
    recibo: ReciboPagamento,
  ) {
    setRecibosPagamento((atuais) =>
      deduplicarPorIdENumero([
        recibo,
        ...atuais.filter(
          (item) =>
            item.id !== recibo.id &&
            !(recibo.numero && item.numero === recibo.numero),
        ),
      ]),
    );

    setReciboVisualizado(
      recibo,
    );
  }

  async function gerarReciboDoPagamento(
    pagamento:
      PagamentoReceber,

    referenteA:
      string,
  ) {
    const chaveProcessamento =
      `recibo-${pagamento.id}`;

    try {
      setProcessandoAcao(
        chaveProcessamento,
      );

      limparAvisos();

      const criado =
        await criarReciboPorPagamento(
          pagamento.id,
          {
            referenteA,
          },
        );

      /*
       * Gerar recibo no Financeiro significa
       * criar + emitir.
       *
       * Assim o usuário já recebe o número
       * REC-AAAA-NNNNNN.
       *
       * Varredura 18: profissional do PDF é opcional — sem
       * profissional/lista vazia o PDF sai só com a clínica.
       * Nunca bloqueia emitir/baixar.
       */
      const profissionalEscolhido =
        criado.status === "RASCUNHO"
          ? await escolherProfissionalPdfRecibo(usuario?.id)
          : null;

      const resultado =
        criado.status ===
        "RASCUNHO"
          ? await emitirRecibo(
              criado.id,
            )
          : {
              recibo:
                criado,
            };

      if (profissionalEscolhido !== null) {
        setProfissionalPdf({
          reciboId: resultado.recibo.id,
          profissionalId: profissionalEscolhido,
        });
        setReciboParaBaixarPdf(resultado.recibo.id);
      }

      atualizarReciboLocal(
        resultado.recibo,
      );
      notificarAtualizacaoFinanceira("recibo");
      void carregarDados(false);

      mostrarMensagem(
        criado.jaExistia && criado.status !== "RASCUNHO"
          ? criado.aviso ||
            `Este pagamento já possuía o recibo ${resultado.recibo.numero || ""}: o existente foi mantido, sem duplicar.`
          : resultado.recibo.numero
            ? `Recibo ${resultado.recibo.numero} ${criado.jaExistia ? "já existia em rascunho e foi emitido" : "gerado"} com sucesso.`
            : "Recibo gerado com sucesso.",
      );
    } catch (
      error
    ) {
      /*
       * Proteção contra duas telas tentando gerar
       * recibo para o mesmo pagamento.
       *
       * O backend devolve o recibo já existente
       * quando ocorrer conflito.
       */
      if (
        axios.isAxiosError(
          error,
        ) &&
        error.response
          ?.status === 409
      ) {
        const existente =
          error.response
            ?.data
            ?.recibo as
            | ReciboPagamento
            | undefined;

        if (
          existente?.id
        ) {
          atualizarReciboLocal(
            existente,
          );

          mostrarMensagem(
            existente.numero
              ? `Este pagamento já possui o recibo ${existente.numero}.`
              : "Este pagamento já possui um recibo em rascunho.",
          );

          return;
        }
      }

      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível gerar o recibo deste pagamento.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function emitirReciboRascunho(
    recibo:
      ReciboPagamento,
  ) {
    const chaveProcessamento =
      `emitir-recibo-${recibo.id}`;

    try {
      setProcessandoAcao(
        chaveProcessamento,
      );

      limparAvisos();

      const profissionalEscolhido =
        await escolherProfissionalPdfRecibo(usuario?.id);

      const resultado =
        await emitirRecibo(
          recibo.id,
        );

      setProfissionalPdf({
        reciboId: resultado.recibo.id,
        profissionalId: profissionalEscolhido,
      });
      setReciboParaBaixarPdf(resultado.recibo.id);

      atualizarReciboLocal(
        resultado.recibo,
      );
      notificarAtualizacaoFinanceira("recibo");
      void carregarDados(false);

      mostrarMensagem(
        resultado.recibo.numero
          ? `Recibo ${resultado.recibo.numero} emitido com sucesso.`
          : "Recibo emitido com sucesso.",
      );
    } catch (
      error
    ) {
      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível emitir o recibo.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  function reciboDoPagamento(
    pagamentoId: string,
  ) {
    return (
      reciboAtivoPorPagamento.get(
        pagamentoId,
      ) || null
    );
  }

  function rotuloAcaoReciboPagamento(
    pagamentoId: string,
  ) {
    const recibo =
      reciboDoPagamento(
        pagamentoId,
      );

    if (!recibo) {
      return processandoAcao ===
        `recibo-${pagamentoId}`
        ? "Gerando..."
        : "Gerar recibo";
    }

    if (
      recibo.status ===
      "RASCUNHO"
    ) {
      return processandoAcao ===
        `emitir-recibo-${recibo.id}`
        ? "Emitindo..."
        : "Emitir recibo";
    }

    return "Ver recibo";
  }

  function processandoAcaoReciboPagamento(
    pagamentoId: string,
  ) {
    const recibo =
      reciboDoPagamento(
        pagamentoId,
      );

    if (!recibo) {
      return (
        processandoAcao ===
        `recibo-${pagamentoId}`
      );
    }

    if (
      recibo.status ===
      "RASCUNHO"
    ) {
      return (
        processandoAcao ===
        `emitir-recibo-${recibo.id}`
      );
    }

    return false;
  }

  function executarAcaoReciboPagamento(
    pagamento:
      PagamentoReceber,

    referenteA:
      string,
  ) {
    const recibo =
      reciboDoPagamento(
        pagamento.id,
      );

    if (!recibo) {
      void gerarReciboDoPagamento(
        pagamento,
        referenteA,
      );

      return;
    }

    if (
      recibo.status ===
      "RASCUNHO"
    ) {
      void emitirReciboRascunho(
        recibo,
      );

      return;
    }

    setReciboVisualizado(
      recibo,
    );
  }

  async function estornarPagamento(
    pagamento: PagamentoReceber,
  ) {
    const motivo = await pedirMotivoInterno({
      titulo: "Estornar este pagamento?",
      detalhes: [
        "O valor voltará ao saldo da parcela e o recibo vinculado será tratado pelo sistema.",
      ],
      rotuloMotivo: "Motivo do estorno",
      confirmar: "Estornar pagamento",
    });
    if (motivo === null) return;

    try {
      setProcessandoAcao(
        pagamento.id,
      );

      limparAvisos();

      await api.patch(
        `/pagamentos-receber/${pagamento.id}/estornar`,
        {
          motivoEstorno: motivo,
        },
      );

      // Cards na hora (varredura 17): estorno devolve o valor ao
      // pendente antes da recarga reconciliar com o servidor.
      setResumo((atual) =>
        atual
          ? {
              ...atual,
              totalPago: centavosParaNumero(Math.max(0, centavosOuZero(atual.totalPago) - (paraCentavos(pagamento.valor) ?? 0))),
              totalPendente: centavosParaNumero(centavosOuZero(atual.totalPendente) + (paraCentavos(pagamento.valor) ?? 0)),
            }
          : atual,
      );
      setContas((atuais) =>
        atuais.map((conta) => ({
          ...conta,
          parcelas: conta.parcelas.map((parcela) => ({
            ...parcela,
            pagamentos: (parcela.pagamentos ?? []).map((item) =>
              item.id === pagamento.id ? { ...item, estornado: true } : item,
            ),
          })),
        })),
      );
      notificarAtualizacaoFinanceira("estornar-recebimento");
      mostrarMensagem(
        "Pagamento estornado com sucesso.",
      );

      await carregarDados(
        false,
      );
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível estornar o pagamento.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function cancelarConta(
    conta: ContaReceber,
  ) {
    const motivo = await pedirMotivoInterno({
      titulo: "Cancelar esta conta?",
      detalhes: [`Conta: ${conta.descricao}.`],
      rotuloMotivo: "Motivo do cancelamento",
      confirmar: "Cancelar conta",
    });
    if (motivo === null) return;

    try {
      setProcessandoAcao(
        conta.id,
      );

      limparAvisos();

      await api.patch(
        `/contas-receber/${conta.id}/cancelar`,
        {
          motivo: motivo || "Conta cancelada.",
        },
      );

      setContas((atuais) =>
        atuais.map((item) =>
          item.id === conta.id
            ? { ...item, status: "CANCELADA" as const, saldo: 0, parcelas: item.parcelas.map((parcela) => ({ ...parcela, status: "CANCELADA" as const, saldo: 0 })) }
            : item,
        ),
      );
      setResumo((atual) =>
        atual
          ? {
              ...atual,
              totalPendente: centavosParaNumero(Math.max(0, centavosOuZero(atual.totalPendente) - centavosOuZero(conta.saldo))),
              contasAbertas: Math.max(0, atual.contasAbertas - 1),
              contasCanceladas: atual.contasCanceladas + 1,
            }
          : atual,
      );
      notificarAtualizacaoFinanceira("cancelar-conta-receber");
      mostrarMensagem(
        "Conta cancelada com sucesso.",
      );

      await carregarDados(
        false,
      );
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível cancelar a conta.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function excluirConta(
    conta: ContaReceber,
  ) {
    const confirmou = await confirmarInterno({
      titulo: "Excluir esta conta?",
      texto: `Tem certeza que deseja excluir a conta "${conta.descricao}"?`,
      confirmar: "Excluir conta",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoAcao(
        conta.id,
      );

      limparAvisos();

      await api.delete(
        `/contas-receber/${conta.id}`,
      );

      setContas((atuais) => atuais.filter((item) => item.id !== conta.id));
      notificarAtualizacaoFinanceira("excluir-conta-receber");
      mostrarMensagem(
        "Conta excluída com sucesso.",
      );

      await carregarDados(
        false,
      );
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairMensagemErro(
          error,
          "Não foi possível excluir a conta.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  if (
    carregando
  ) {
    return (
      <section className="profile-card finance-loading">
        Carregando dados financeiros...
      </section>
    );
  }

  return (
    <>
      <header className="finance-area-header">
        <span className="finance-section-label">
          FINANCEIRO DO PACIENTE — {rotuloAreaFinanceiro.toUpperCase()}
        </span>
        <h2>Financeiro — {rotuloAreaFinanceiro}</h2>
      </header>

      <ProximoPasso
        titulo="Receber na Gestão Financeira"
        acoes={[
          {
            rotulo: "Ir para Receber",
            principal: true,
            href: urlReceberGestao({ pacienteId }),
          },
        ]}
      />

      <FechamentoProcedimentosFinanceiro
        pacienteId={
          pacienteId
        }
        onFechado={
          () =>
            carregarDados(
              false,
            )
        }
      />
      <section className="finance-summary-grid">
        <article className="finance-summary-card contracted">
          <div className="finance-summary-icon">
            R$
          </div>

          <div>
            <span>
              Total contratado
            </span>

            <strong>
              {formatarMoeda(
                resumo?.totalContratado ||
                  0,
              )}
            </strong>

            <small>
              {resumo?.quantidadeContas ||
                0}{" "}
              contas cadastradas
            </small>
          </div>
        </article>

        <article className="finance-summary-card paid">
          <div className="finance-summary-icon">
            ✓
          </div>

          <div>
            <span>
              Total recebido
            </span>

            <strong>
              {formatarMoeda(
                resumo?.totalPago ||
                  0,
              )}
            </strong>

            <small>
              {resumo?.contasPagas ||
                0}{" "}
              contas quitadas
            </small>
          </div>
        </article>

        <article className="finance-summary-card pending">
          <div className="finance-summary-icon">
            ◷
          </div>

          <div>
            <span>
              Total pendente
            </span>

            <strong>
              {formatarMoeda(
                resumo?.totalPendente ||
                  0,
              )}
            </strong>

            <small>
              {resumo?.contasAbertas ||
                0}{" "}
              contas em aberto
            </small>
          </div>
        </article>

        <article className="finance-summary-card overdue">
          <div className="finance-summary-icon">
            !
          </div>

          <div>
            <span>
              Total atrasado
            </span>

            <strong>
              {formatarMoeda(
                resumo?.totalAtrasado ||
                  0,
              )}
            </strong>

            <small>
              {resumo?.parcelasVencidas ||
                0}{" "}
              parcelas vencidas
            </small>
          </div>
        </article>
      </section>

      <div
        className="finance-main-layout"
        hidden={
          modoProfissional
        }
      >
        <section className="profile-card finance-form-card">
          <div className="profile-section-header">
            <div>
              <span className="finance-section-label">
                NOVO LANÇAMENTO
              </span>

              <h2>
                Criar conta a receber
              </h2>

            </div>
          </div>

          <form
            onSubmit={
              salvarConta
            }
          >
            <div className="finance-form-grid">
              <label className="profile-field finance-full-field">
                <span>
                  Vincular orçamento
                </span>

                <select
                  value={
                    formularioConta
                      .orcamentoId
                  }
                  onChange={(
                    event,
                  ) =>
                    selecionarOrcamento(
                      event.target
                        .value,
                    )
                  }
                >
                  <option value="">
                    Conta sem orçamento vinculado
                  </option>

                  {orcamentosDisponiveis.map(
                    (
                      orcamento,
                    ) => (
                      <option
                        key={
                          orcamento.id
                        }
                        value={
                          orcamento.id
                        }
                      >
                        {orcamento.titulo ||
                          "Orçamento de tratamento"}
                        {" — "}
                        {formatarMoeda(
                          orcamento.total,
                        )}
                      </option>
                    ),
                  )}
                </select>

              </label>

              <label className="profile-field finance-full-field">
                <span>
                  Descrição *
                </span>

                <input
                  required
                  value={
                    formularioConta
                      .descricao
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "descricao",
                      event.target
                        .value,
                    )
                  }
                  placeholder={(area ?? areaAtiva) === "ODONTOLOGIA" ? "Ex.: Restauração em resina" : "Ex.: Aplicação de toxina botulínica"}
                />
              </label>

              <label className="profile-field">
                <span>
                  Data da competência
                </span>

                <input
                  type="date"
                  required
                  value={
                    formularioConta
                      .dataCompetencia
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "dataCompetencia",
                      event.target
                        .value,
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>
                  Valor total *
                </span>

                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={
                    formularioConta
                      .valorTotal
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "valorTotal",
                      event.target
                        .value,
                    )
                  }
                  onBlur={(event) =>
                    alterarCampoConta(
                      "valorTotal",
                      normalizarTextoCampoMoeda(event.target.value),
                    )
                  }
                  placeholder="0,00"
                />
              </label>

              <label className="profile-field">
                <span>
                  Quantidade de parcelas
                </span>

                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={
                    formularioConta
                      .numeroParcelas
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "numeroParcelas",
                      event.target
                        .value,
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>
                  Primeiro vencimento
                </span>

                <input
                  type="date"
                  required
                  value={
                    formularioConta
                      .primeiroVencimento
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "primeiroVencimento",
                      event.target
                        .value,
                    )
                  }
                />
              </label>

              <label className="profile-field finance-full-field">
                <span>
                  Observações
                </span>

                <textarea
                  rows={4}
                  value={
                    formularioConta
                      .observacoes
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampoConta(
                      "observacoes",
                      event.target
                        .value,
                    )
                  }
                  placeholder="Condições de pagamento, informações adicionais ou observações internas."
                />
              </label>
            </div>

            {centavosOuZero(formularioConta.valorTotal) > 0 && (
              <p role="status">
                Prévia das parcelas:{" "}
                <strong>
                  {rotuloParcelamento(
                    centavosOuZero(formularioConta.valorTotal),
                    Math.max(
                      1,
                      Math.trunc(Number(formularioConta.numeroParcelas) || 1),
                    ),
                  )}
                </strong>{" "}
                — soma{" "}
                {formatarCentavos(
                  previaParcelasCentavos(
                    centavosOuZero(formularioConta.valorTotal),
                    Math.max(
                      1,
                      Math.trunc(Number(formularioConta.numeroParcelas) || 1),
                    ),
                  ).reduce((soma, valor) => soma + valor, 0),
                )}
                .
              </p>
            )}
            <div className="profile-form-actions">
              <button
                type="button"
                className="profile-button secondary"
                onClick={
                  limparFormularioConta
                }
              >
                Limpar
              </button>

              <button
                type="submit"
                className="profile-button primary"
                disabled={
                  salvandoConta
                }
              >
                {salvandoConta
                  ? "Salvando..."
                  : "Criar conta"}
              </button>
            </div>
          </form>
        </section>

        <aside className="profile-card finance-next-card">
          <span className="finance-section-label">
            AGENDA FINANCEIRA
          </span>

          <h2>
            Próximo vencimento
          </h2>

          {resumo?.proximoVencimento ? (
            <div className="finance-next-content">
              <div className="finance-next-date">
                <span>
                  Vencimento
                </span>

                <strong>
                  {formatarData(
                    resumo
                      .proximoVencimento
                      .vencimento,
                  )}
                </strong>
              </div>

              <div className="finance-next-values">
                <div>
                  <span>
                    Valor da parcela
                  </span>

                  <strong>
                    {formatarMoeda(
                      resumo
                        .proximoVencimento
                        .valor,
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    Saldo restante da conta
                  </span>

                  <strong>
                    {formatarMoeda(
                      resumo
                        .proximoVencimento
                        .saldo,
                    )}
                  </strong>
                </div>
              </div>

              <p>
                Parcela{" "}
                {
                  resumo
                    .proximoVencimento
                    .numero
                }

              </p>
            </div>
          ) : (
            <div className="finance-next-empty">
              <strong>
                Nenhum vencimento futuro
              </strong>

              <p>
                O paciente não possui parcelas futuras pendentes.
              </p>
            </div>
          )}

          <div className="finance-mini-stats">
            <div>
              <strong>
                {resumo?.contasAbertas ||
                  0}
              </strong>

              <span>
                Em aberto
              </span>
            </div>

            <div>
              <strong>
                {resumo?.contasPagas ||
                  0}
              </strong>

              <span>
                Quitadas
              </span>
            </div>

            <div>
              <strong>
                {resumo?.contasCanceladas ||
                  0}
              </strong>

              <span>
                Canceladas
              </span>
            </div>
          </div>
        </aside>
      </div>

      <section className="profile-card finance-history">
        <MensagemAcao erro={erro} sucesso={mensagem} />
        <div className="finance-history-header">
          <div>
            <span className="finance-section-label">
              HISTÓRICO FINANCEIRO
            </span>

            <h2>
              Contas do paciente
            </h2>

          </div>

          <label className="finance-status-filter">
            <span>
              Filtrar
            </span>

            <select
              value={
                filtroStatus
              }
              onChange={(
                event,
              ) =>
                setFiltroStatus(
                  event.target
                    .value as
                    FiltroStatusConta,
                )
              }
            >
              {filtrosStatus.map(
                (
                  filtro,
                ) => (
                  <option
                    key={
                      filtro.valor
                    }
                    value={
                      filtro.valor
                    }
                  >
                    {filtro.nome}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        {contasFiltradas.length ===
        0 ? (
          <div className="profile-empty">
            Nenhuma conta encontrada para este filtro.
          </div>
        ) : (
          <div className="finance-account-list">
            {contasFiltradas.map(
              (
                conta,
              ) => {
                const expandida =
                  contasExpandidas.has(
                    conta.id,
                  );

                const percentualPago =
                  calcularPercentualPago(
                    conta,
                  );

                const possuiHistoricoPagamento =
                  conta.pagamentos
                    .length > 0;

                return (
                  <article
                    className={`finance-account-card finance-account-${conta.status.toLowerCase()}`}
                    key={
                      conta.id
                    }
                  >
                    <div className="finance-account-header">
                      <button
                        type="button"
                        className="finance-account-toggle"
                        onClick={() =>
                          alternarConta(
                            conta.id,
                          )
                        }
                      >
                        <span className="finance-account-arrow">
                          {expandida
                            ? "−"
                            : "+"}
                        </span>

                        <div className="finance-account-title">
                          <span>Conta a receber</span>

                          <h3>{tituloLegivel(conta.descricao, "Conta a receber")}</h3>

                          <p>
                            Competência em{" "}
                            {formatarData(
                              conta.dataCompetencia,
                            )}

                            {conta.possivelDuplicada ? (
                              <>{" • "}⚠ Possível cobrança duplicada — confira antes de cobrar/pagar as duas contas</>
                            ) : conta.orcamento ? (
                              <>{" • "}Cobrança única vinculada ao orçamento aprovado</>
                            ) : conta.evolucaoId ? (
                              <>{" • "}Cobrança única vinculada à evolução clínica</>
                            ) : conta.fechamentoId ? (
                              <>{" • "}Cobrança única vinculada ao fechamento do procedimento</>
                            ) : conta.origem ? (
                              <>{" • "}Origem: {limparCodigosInternos(conta.origem)}</>
                            ) : null}
                          </p>
                        </div>
                      </button>

                      <div className="finance-account-header-values">
                        <span
                          className={`finance-status finance-status-${conta.status.toLowerCase()}`}
                        >
                          {
                            nomesStatus[
                              conta.status
                            ]
                          }
                        </span>

                        <strong>
                          {formatarMoeda(
                            conta.valorTotal,
                          )}
                        </strong>

                        <small>
                          Saldo:{" "}
                          {saldoExibidoContaCancelada(conta.status, formatarMoeda(conta.saldo))}
                        </small>
                      </div>
                    </div>

                    <div className="finance-progress">
                      <div className="finance-progress-track">
                        <span
                          style={{
                            width: `${percentualPago}%`,
                          }}
                        />
                      </div>

                      <div className="finance-progress-labels">
                        <span>
                          Recebido:{" "}
                          <strong>
                            {formatarMoeda(
                              conta.valorPago,
                            )}
                          </strong>
                        </span>

                        <span>
                          {percentualPago.toLocaleString("pt-BR", {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}
                          % pago
                        </span>
                      </div>
                    </div>

                    {expandida && (
                      <div className="finance-account-details">
                        <div className="finance-account-summary">
                          <div>
                            <span>
                              Valor total
                            </span>

                            <strong>
                              {formatarMoeda(
                                conta.valorTotal,
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Valor pago
                            </span>

                            <strong>
                              {formatarMoeda(
                                conta.valorPago,
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Saldo
                            </span>

                            <strong>
                              {saldoExibidoContaCancelada(conta.status, formatarMoeda(conta.saldo))}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Parcelamento
                            </span>

                            <strong>
                              {
                                conta.numeroParcelas
                              }
                              x
                            </strong>
                          </div>
                        </div>

                        {limparTextoInterno(conta.observacoes) && (
                          <div className="finance-account-observation">
                            <strong>
                              Observações
                            </strong>

                            <p>
                              {
                                limparTextoInterno(conta.observacoes)
                              }
                            </p>
                          </div>
                        )}

                        <div className="finance-installment-header">
                          <h4>
                            Parcelas
                          </h4>

                          <span>
                            {conta.parcelas.length}{" "}
                            {conta.parcelas.length === 1 ? "parcela" : "parcelas"}
                          </span>
                        </div>

                        <div className="finance-installment-list">
                          {conta.parcelas.map(
                            (
                              parcela,
                            ) => {
                              const saldoParcela =
                                obterSaldoParcela(
                                  parcela,
                                );

                              const podeReceber =
                                conta.status !==
                                  "CANCELADA" &&
                                parcela.status !==
                                  "CANCELADA" &&
                                parcela.status !==
                                  "PAGA" &&
                                saldoParcela >
                                  0;

                              return (
                                <article
                                  className={`finance-installment finance-installment-${parcela.status.toLowerCase()}`}
                                  key={
                                    parcela.id
                                  }
                                >
                                  <div className="finance-installment-main">
                                    <div className="finance-installment-number">
                                      <span>
                                        Parcela
                                      </span>

                                      <strong>
                                        {
                                          parcela.numero
                                        }
                                        /
                                        {
                                          conta.numeroParcelas
                                        }
                                      </strong>
                                    </div>

                                    <div className="finance-installment-date">
                                      <span>
                                        Vencimento
                                      </span>

                                      <strong>
                                        {formatarData(
                                          parcela.vencimento,
                                        )}
                                      </strong>
                                    </div>

                                    <div className="finance-installment-value">
                                      <span>
                                        Valor
                                      </span>

                                      <strong>
                                        {formatarMoeda(
                                          parcela.valor,
                                        )}
                                      </strong>
                                    </div>

                                    <div className="finance-installment-balance">
                                      <span>
                                        Saldo
                                      </span>

                                      <strong>
                                        {saldoExibidoContaCancelada(parcela.status === "CANCELADA" || conta.status === "CANCELADA" ? "CANCELADA" : parcela.status, formatarMoeda(saldoParcela))}
                                      </strong>
                                    </div>

                                    <span
                                      className={`finance-status finance-status-${parcela.status.toLowerCase()}`}
                                    >
                                      {
                                        nomesStatus[
                                          parcela.status
                                        ]
                                      }
                                    </span>

                                    {/* Um botão de recibo por pagamento, no histórico
                                        abaixo (varredura 13): a parcela paga tinha um
                                        segundo "Gerar recibo" para o mesmo pagamento. */}
                                    {podeReceber && (
                                      <button
                                        type="button"
                                        className="finance-receive-button"
                                        hidden={
                                          modoProfissional
                                        }
                                        onClick={() =>
                                          abrirPagamento(
                                            conta,
                                            parcela,
                                          )
                                        }
                                      >
                                        Receber
                                      </button>
                                    )}
                                  </div>

                                  {parcela.pagamentos.length >
                                    0 && (
                                    <div className="finance-payment-history">
                                      <h5>
                                        Pagamentos desta parcela
                                      </h5>

                                      {parcela.pagamentos.map(
                                        (
                                          pagamento,
                                        ) => (
                                          <div
                                            className={`finance-payment-row ${
                                              pagamento.estornado
                                                ? "is-reversed"
                                                : ""
                                            }`}
                                            key={
                                              pagamento.id
                                            }
                                          >
                                            <div>
                                              <strong>
                                                {formatarMoeda(
                                                  pagamento.valor,
                                                )}
                                              </strong>

                                              <span>
                                                {rotuloFormaPagamento(pagamento)}
                                                {" • "}
                                                {formatarDataHora(
                                                  pagamento.dataPagamento,
                                                )}
                                              </span>
                                            </div>

                                            {pagamento.numeroDocumento && (
                                              <small>
                                                Documento:{" "}
                                                {
                                                  pagamento.numeroDocumento
                                                }
                                              </small>
                                            )}

                                            {pagamento.estornado ? (
                                              <div className="finance-reversal-info">
                                                <strong>
                                                  Estornado
                                                </strong>

                                                <span>
                                                  {pagamento.motivoEstorno ||
                                                    "Motivo não informado"}
                                                </span>
                                              </div>
                                            ) : (
                                              <div className="finance-payment-actions">
                                                {!modoProfissional && (
                                                  <button
                                                    type="button"
                                                    className={
                                                      reciboDoPagamento(
                                                        pagamento.id,
                                                      ) &&
                                                      reciboDoPagamento(
                                                        pagamento.id,
                                                      )?.status !==
                                                        "RASCUNHO"
                                                        ? "finance-receipt-button finance-receipt-button--view"
                                                        : "finance-receipt-button"
                                                    }
                                                    data-recibo-pagamento-id={
                                                      pagamento.id
                                                    }
                                                    disabled={
                                                      processandoAcaoReciboPagamento(
                                                        pagamento.id,
                                                      )
                                                    }
                                                    onClick={() =>
                                                      executarAcaoReciboPagamento(
                                                        pagamento,
                                                        conta.descricao,
                                                      )
                                                    }
                                                  >
                                                    {rotuloAcaoReciboPagamento(
                                                      pagamento.id,
                                                    )}
                                                  </button>
                                                )}

                                                {!modoProfissional && (
                                                  <button
                                                    type="button"
                                                    className="finance-reverse-button"
                                                    disabled={
                                                      processandoAcao ===
                                                        pagamento.id ||
                                                      Boolean(
                                                        reciboAtivoPorPagamento.get(
                                                          pagamento.id,
                                                        ),
                                                      )
                                                    }
                                                    title={
                                                      reciboAtivoPorPagamento.get(
                                                        pagamento.id,
                                                      )
                                                        ? "Cancele o recibo ativo antes de estornar este pagamento."
                                                        : undefined
                                                    }
                                                    onClick={() =>
                                                      estornarPagamento(
                                                        pagamento,
                                                      )
                                                    }
                                                  >
                                                    {processandoAcao ===
                                                    pagamento.id
                                                      ? "Estornando..."
                                                      : "Estornar"}
                                                  </button>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  )}
                                </article>
                              );
                            },
                          )}
                        </div>

                        <div
                          className="finance-account-actions"
                          hidden={
                            modoProfissional
                          }
                        >
                          {conta.status !==
                            "CANCELADA" && (
                            <button
                              type="button"
                              className="finance-action-button cancel"
                              disabled={
                                processandoAcao ===
                                conta.id
                              }
                              onClick={() =>
                                cancelarConta(
                                  conta,
                                )
                              }
                            >
                              {processandoAcao ===
                              conta.id
                                ? "Processando..."
                                : "Cancelar conta"}
                            </button>
                          )}

                          {!possuiHistoricoPagamento && (
                            <button
                              type="button"
                              className="finance-action-button delete"
                              disabled={
                                processandoAcao ===
                                conta.id
                              }
                              onClick={() =>
                                excluirConta(
                                  conta,
                                )
                              }
                            >
                              Excluir conta
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>

      {reciboVisualizado && (
        <div
          className="finance-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-recibo-titulo"
          onClick={() =>
            setReciboVisualizado(
              null,
            )
          }
        >
          <div
            className="finance-modal finance-receipt-modal"
            onClick={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <div className="finance-modal-header">
              <div>
                <span className="finance-section-label">
                  RECIBO DE PAGAMENTO
                </span>

                <h2
                  id="finance-recibo-titulo"
                >
                  {reciboVisualizado.numero ||
                    "Recibo em rascunho"}
                </h2>

                <p>
                  {reciboVisualizado.referenteA}
                </p>
              </div>

              <button
                type="button"
                className="finance-modal-close"
                onClick={() =>
                  setReciboVisualizado(
                    null,
                  )
                }
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="finance-receipt-details">
              <div>
                <span>
                  Status
                </span>

                <strong>
                  {reciboVisualizado.status ===
                  "RASCUNHO"
                    ? "Rascunho"
                    : reciboVisualizado.status ===
                        "EMITIDO"
                      ? "Emitido"
                      : reciboVisualizado.status ===
                          "ASSINADO"
                        ? "Assinado"
                        : "Cancelado"}
                </strong>
              </div>

              <div>
                <span>
                  Valor
                </span>

                <strong>
                  {formatarMoeda(
                    reciboVisualizado.valor,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Forma de pagamento
                </span>

                <strong>
                  {rotuloFormaPagamento(reciboVisualizado)}
                </strong>
              </div>

              <div>
                <span>
                  Data do pagamento
                </span>

                <strong>
                  {formatarDataHora(
                    reciboVisualizado
                      .dataPagamento,
                  )}
                </strong>
              </div>

              <div className="finance-receipt-details__full">
                <span>
                  Referente a
                </span>

                <strong>
                  {reciboVisualizado
                    .referenteA}
                </strong>
              </div>

              {limparTextoInterno(reciboVisualizado.observacoes) && (
                <div className="finance-receipt-details__full">
                  <span>
                    Observações
                  </span>

                  <strong>
                    {limparTextoInterno(reciboVisualizado.observacoes)}
                  </strong>
                </div>
              )}

              {reciboVisualizado
                .pagamentoReceberId && (
                <div className="finance-receipt-details__full">
                  <span>
                    Origem
                  </span>

                  <strong>
                    Vinculado ao pagamento recebido
                  </strong>
                </div>
              )}
            </div>

            <div className="finance-modal-actions finance-receipt-modal-actions">
              <ReciboDocumentoAcoes
                recibo={reciboVisualizado}
                onAtualizado={atualizarReciboLocal}
                baixarPdfAoEmitir={reciboParaBaixarPdf === reciboVisualizado.id}
                profissionalIdInicial={
                  profissionalPdf?.reciboId === reciboVisualizado.id
                    ? profissionalPdf.profissionalId || null
                    : undefined
                }
                onPdfProcessado={() => setReciboParaBaixarPdf("")}
              />
              {reciboVisualizado.status === "RASCUNHO" && (
                <button
                  type="button"
                  className="profile-button primary"
                  disabled={
                    processandoAcao ===
                    `emitir-recibo-${reciboVisualizado.id}`
                  }
                  onClick={() =>
                    void emitirReciboRascunho(reciboVisualizado)
                  }
                >
                  Emitir recibo
                </button>
              )}
              {onAbrirRecibos && (
                <button
                  type="button"
                  className="profile-button secondary"
                  onClick={() => {
                    setReciboVisualizado(null);
                    onAbrirRecibos();
                  }}
                >
                  Abrir na aba Recibos
                </button>
              )}
              <button
                type="button"
                className="profile-button secondary"
                onClick={() =>
                  setReciboVisualizado(
                    null,
                  )
                }
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {!modoProfissional && pagamentoSelecionado && (
        <BaixaParcelaReceberModal
          key={pagamentoSelecionado.parcela.id}
          descricaoConta={pagamentoSelecionado.descricaoConta}
          parcelaNumero={pagamentoSelecionado.parcela.numero}
          parcelaValor={pagamentoSelecionado.parcela.valor}
          parcelaValorPago={pagamentoSelecionado.parcela.valorPago}
          vencimento={pagamentoSelecionado.parcela.vencimento}
          opcoesFormaPagamento={opcoesFormaPagamento.map((forma) => ({
            valor: forma.valor,
            rotulo: forma.nome,
          }))}
          formaInicial={pagamentoSelecionado.formaInicial}
          salvando={salvandoPagamento}
          erroExterno={erroPagamento}
          onFechar={fecharPagamento}
          onConfirmar={salvarPagamento}
        />
      )}
    </>
  );
}

export default FinanceiroPaciente;
