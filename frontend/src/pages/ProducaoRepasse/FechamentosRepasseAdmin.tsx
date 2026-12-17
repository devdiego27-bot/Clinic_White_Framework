import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import axios from "axios";

import SeletorBuscavel from "../../components/SeletorBuscavel";
import { contagemLegivel } from "../../utils/rotulos-clinica";

import {
  confirmarInterno,
  pedirMotivoInterno,
} from "../../utils/dialogo-interno";
import { aoAtualizarFinanceiro, notificarAtualizacaoFinanceira } from "../../utils/atualizacao-financeira";
import { nomeStatusRepasse } from "../../utils/status-repasse";

import {
  FiAlertTriangle,
  FiBarChart2,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiFileText,
  FiRefreshCw,
  FiUser,
} from "react-icons/fi";

import {
  listarOpcoesProducoesProfissionais,
} from "../../services/producao-profissional";

import {
  criarFechamentoRepasse,
  desfazerFechamentoRepasse,
  listarHistoricoFechamentosRepasse,
  simularFechamentoRepasse,
} from "../../services/fechamento-repasse-profissional";

import type {
  OpcoesProducaoProfissional,
} from "../../types/producao-profissional";

import type {
  FechamentoRepasseProfissional,
  RespostaHistoricoFechamentoRepasse,
  SimulacaoFechamentoRepasseProfissional,
  StatusFechamentoRepasseProfissional,
} from "../../types/fechamento-repasse-profissional";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../../services/tenant-contexto";

import {
  gerarPdfFechamentosRepasse,
} from "./gerar-pdf-fechamentos-repasse";

import "./fechamentos-repasse.css";

/*
 * FECHAMENTO_REPASSE_FRONTEND_UI_V3
 * ACABAMENTO_VISUAL_REPASSES_4J_F_V2
 * PDF_FECHAMENTOS_REPASSE_4J_G
 */

interface Props {
  onFechamentoCriado?:
    () =>
      void |
      Promise<void>;
}

type Aba =
  | "NOVO"
  | "HISTORICO";

interface Formulario {
  profissionalId:
    string;

  dataInicio:
    string;

  dataFim:
    string;

  vencimento:
    string;

  observacoes:
    string;
}

interface FiltrosHistorico {
  profissionalId:
    string;

  status:
    StatusFechamentoRepasseProfissional | "";

  dataInicio:
    string;

  dataFim:
    string;
}

function dataLocalTexto(
  data:
    Date,
) {
  const local =
    new Date(
      data.getTime() -
        data.getTimezoneOffset() *
          60000,
    );

  return local
    .toISOString()
    .slice(
      0,
      10,
    );
}

function periodoAtual() {
  const hoje =
    new Date();

  const inicio =
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      1,
    );

  return {
    inicio:
      dataLocalTexto(
        inicio,
      ),

    fim:
      dataLocalTexto(
        hoje,
      ),
  };
}

function vencimentoPadrao() {
  const data =
    new Date();

  data.setDate(
    data.getDate() +
      7,
  );

  return dataLocalTexto(
    data,
  );
}

function formularioInicial():
  Formulario {
  const periodo =
    periodoAtual();

  return {
    profissionalId:
      "",

    dataInicio:
      periodo.inicio,

    dataFim:
      periodo.fim,

    vencimento:
      vencimentoPadrao(),

    observacoes:
      "",
  };
}

function filtrosHistoricoIniciais():
  FiltrosHistorico {
  const periodo =
    periodoAtual();

  return {
    profissionalId:
      "",

    status:
      "",

    dataInicio:
      periodo.inicio,

    dataFim:
      periodo.fim,
  };
}

function moeda(
  valor:
    number,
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
    valor ||
      0,
  );
}

function dataCurta(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "-";
  }

  const partes =
    valor
      .slice(
        0,
        10,
      )
      .split(
        "-",
      );

  if (
    partes.length !==
    3
  ) {
    return "-";
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function dataHora(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "-";
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "-";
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
    data,
  );
}

function extrairErro(
  erro:
    unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const dados =
      erro.response
        ?.data as
        | {
            erro?: string;
            mensagem?: string;
          }
        | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof
    Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function descricaoOrigem(producao: {
  origem?: string | null;
  origemRegistroId?: string | null;
}) {
  const origem =
    producao.origem === "HARMONIZACAO_EVOLUCAO"
      ? "Evolução clínica"
      : producao.origem === "ODONTOLOGIA_EVOLUCAO"
        ? "Evolução odontológica"
        : producao.origem === "ODONTOLOGIA_PLANO_ITEM"
        ? "Item do plano odontológico"
        : producao.origem === "MANUAL"
          ? "Lançamento manual"
          : "Origem não registrada";
  // Sem hash/ID interno na simulação: só a origem legível.
  return origem;
}

function descricaoRegraItem(producao: {
  tipoRepasseAplicado?: string | null;
  percentualRepasseAplicado?: number | null;
  valorFixoRepasseAplicado?: number | null;
  baseCalculoRepasseAplicada?: string | null;
  valorBaseRepasse?: number;
}) {
  if (producao.tipoRepasseAplicado === "PERCENTUAL") {
    return `${Number(producao.percentualRepasseAplicado ?? 0).toLocaleString(
      "pt-BR",
      { minimumFractionDigits: 0, maximumFractionDigits: 2 },
    )}% sobre ${
      producao.baseCalculoRepasseAplicada === "VALOR_TABELA"
        ? "valor de tabela"
        : "valor cobrado"
    } (${moeda(producao.valorBaseRepasse ?? 0)})`;
  }
  if (producao.tipoRepasseAplicado === "VALOR_FIXO") {
    return `Valor fixo de ${moeda(producao.valorFixoRepasseAplicado ?? 0)}`;
  }
  return "Sem repasse configurado no procedimento (R$ 0,00)";
}

function descricaoContaItem(producao: {
  contaReceber?: {
    status: string;
    valorTotal: number;
    valorRecebido: number;
    quitada: boolean;
  } | null;
}) {
  if (!producao.contaReceber) return "Sem conta a receber vinculada";
  return `Conta do paciente: ${moeda(producao.contaReceber.valorRecebido)} recebido de ${moeda(producao.contaReceber.valorTotal)}${producao.contaReceber.quitada ? " (quitada)" : ""}`;
}

function nomeStatus(
  status:
    StatusFechamentoRepasseProfissional,
) {
  if (
    status ===
    "AGUARDANDO_PAGAMENTO"
  ) {
    return "Aguardando pagamento";
  }

  if (
    status ===
    "LIQUIDADO"
  ) {
    return "Liquidado";
  }

  return "Cancelado";
}

function nomeStatusContaPagar(
  status:
    string,
) {
  const nomes:
    Record<
      string,
      string
    > = {
      PENDENTE:
        "Pendente",

      PARCIAL:
        "Parcial",

      PAGA:
        "Paga",

      ATRASADA:
        "Atrasada",

      CANCELADA:
        "Cancelada",
    };

  return (
    nomes[
      status
    ] ||
    status
  );
}

export default function FechamentosRepasseAdmin({
  onFechamentoCriado,
}:
  Props) {
  const {
    contextoTenant,
    areaAtiva,
  } =
    useAuth();

  const [
    aba,
    setAba,
  ] =
    useState<Aba>(
      "NOVO",
    );

  const [
    opcoes,
    setOpcoes,
  ] =
    useState<OpcoesProducaoProfissional | null>(
      null,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<Formulario>(
      formularioInicial(),
    );

  const [
    simulacao,
    setSimulacao,
  ] =
    useState<SimulacaoFechamentoRepasseProfissional | null>(
      null,
    );

  const [
    filtrosHistorico,
    setFiltrosHistorico,
  ] =
    useState<FiltrosHistorico>(
      filtrosHistoricoIniciais(),
    );

  const [
    historico,
    setHistorico,
  ] =
    useState<RespostaHistoricoFechamentoRepasse | null>(
      null,
    );

  const [
    carregandoOpcoes,
    setCarregandoOpcoes,
  ] =
    useState(
      true,
    );

  const [
    simulando,
    setSimulando,
  ] =
    useState(
      false,
    );

  const [
    fechando,
    setFechando,
  ] =
    useState(
      false,
    );

  const [
    carregandoHistorico,
    setCarregandoHistorico,
  ] =
    useState(
      false,
    );

  const [
    gerandoPdf,
    setGerandoPdf,
  ] =
    useState(
      false,
    );

  const [desfazendoId, setDesfazendoId] = useState<string | null>(null);
  const [feedbackDesfazer, setFeedbackDesfazer] = useState<{
    id: string;
    tipo: "sucesso" | "erro";
    texto: string;
  } | null>(null);

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );

  const avisoRef =
    useRef<HTMLDivElement | null>(null);

  useEffect(
    () => {
      if (erro || sucesso) {
        avisoRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    },
    [erro, sucesso],
  );

  // Trocar de área limpa a escolha (varredura 9): profissional da
  // outra área/demo nunca fica pré-selecionado no fechamento.
  useEffect(() => {
    setFormulario((atual) =>
      atual.profissionalId ? { ...atual, profissionalId: "" } : atual,
    );
    setSimulacao(null);
    setFiltrosHistorico((atual) =>
      atual.profissionalId ? { ...atual, profissionalId: "" } : atual,
    );
  }, [areaAtiva]);

  useEffect(
    () => {
      let ativo =
        true;

      async function carregar() {
        try {
          setCarregandoOpcoes(
            true,
          );

          const dados =
            await listarOpcoesProducoesProfissionais();

          if (
            ativo
          ) {
            setOpcoes(
              dados,
            );
          }
        }
        catch (
          erroConsulta
        ) {
          console.error(
            erroConsulta,
          );

          if (
            ativo
          ) {
            setErro(
              extrairErro(
                erroConsulta,
              ),
            );
          }
        }
        finally {
          if (
            ativo
          ) {
            setCarregandoOpcoes(
              false,
            );
          }
        }
      }

      void carregar();

      return () => {
        ativo =
          false;
      };
    },
    [areaAtiva],
  );

  function alterarFormulario(
    campo:
      keyof Formulario,

    valor:
      string,
  ) {
    setFormulario(
      (
        atual,
      ) => ({
        ...atual,

        [campo]:
          valor,
      }),
    );

    if (
      campo ===
        "profissionalId" ||
      campo ===
        "dataInicio" ||
      campo ===
        "dataFim"
    ) {
      setSimulacao(
        null,
      );
    }
  }

  function alterarFiltro(
    campo:
      keyof FiltrosHistorico,

    valor:
      string,
  ) {
    setFiltrosHistorico(
      (
        atual,
      ) =>
        ({
          ...atual,

          [campo]:
            valor,
        }) as
          FiltrosHistorico,
    );
  }

  async function carregarHistorico(
    pagina:
      number,

    filtros:
      FiltrosHistorico =
        filtrosHistorico,
  ) {
    try {
      setCarregandoHistorico(
        true,
      );

      setErro(
        "",
      );

      const dados =
        await listarHistoricoFechamentosRepasse({
          pagina,

          limite:
            15,

          profissionalId:
            filtros.profissionalId,

          status:
            filtros.status,

          dataInicio:
            filtros.dataInicio,

          dataFim:
            filtros.dataFim,
        });

      setHistorico(
        dados,
      );
    }
    catch (
      erroConsulta
    ) {
      console.error(
        erroConsulta,
      );

      setErro(
        extrairErro(
          erroConsulta,
        ),
      );
    }
    finally {
      setCarregandoHistorico(
        false,
      );
    }
  }


  const historicoAtualRef = useRef({ pagina: 1, filtros: filtrosHistorico });
  historicoAtualRef.current = {
    pagina: historico?.paginacao.pagina ?? 1,
    filtros: filtrosHistorico,
  };
  useEffect(
    () =>
      aoAtualizarFinanceiro(() => {
        if (aba === "HISTORICO") {
          void carregarHistorico(
            historicoAtualRef.current.pagina,
            historicoAtualRef.current.filtros,
          );
        }
      }),
    [aba],
  );

  async function desfazerFechamento(
    fechamento: FechamentoRepasseProfissional,
  ) {
    if (desfazendoId) return;
    const pago =
      (fechamento.status === "LIQUIDADO" && fechamento.valorPagar > 0) ||
      fechamento.contaPagar?.status === "PAGA" ||
      (fechamento.contaPagar?.valorPagoAtivo ?? 0) > 0;
    if (pago) {
      setFeedbackDesfazer({
        id: fechamento.id,
        tipo: "erro",
        texto:
          "Fechamento pago: estorne o pagamento do repasse na conta a pagar antes de desfazer.",
      });
      return;
    }
    const motivo = await pedirMotivoInterno({
      titulo: `Desfazer o fechamento #${fechamento.numero}?`,
      detalhes: [
        `${fechamento.profissionalNome} · ${moeda(fechamento.valorPagar)} a pagar.`,
        "Produções voltam ao estado anterior; conta a pagar do fechamento é cancelada.",
      ],
      rotuloMotivo: "Motivo do desfazimento",
      confirmar: "Desfazer fechamento",
      motivoOpcional: true,
    });
    if (motivo === null) return;
    try {
      setDesfazendoId(fechamento.id);
      setFeedbackDesfazer(null);
      const resultado = await desfazerFechamentoRepasse(fechamento.id, motivo || undefined);
      setFeedbackDesfazer({
        id: fechamento.id,
        tipo: "sucesso",
        texto: resultado.mensagem || "Fechamento desfeito.",
      });
      await carregarHistorico(
        historico?.paginacao.pagina ?? 1,
        filtrosHistorico,
      );
      await onFechamentoCriado?.();
      notificarAtualizacaoFinanceira("desfazer-fechamento");
    } catch (erroDesfazer) {
      setFeedbackDesfazer({
        id: fechamento.id,
        tipo: "erro",
        texto: extrairErro(erroDesfazer),
      });
    } finally {
      setDesfazendoId(null);
    }
  }

  function abrirNovo() {
    setAba(
      "NOVO",
    );

    setErro(
      "",
    );
  }

  function abrirHistorico() {
    setAba(
      "HISTORICO",
    );

    setErro(
      "",
    );

    void carregarHistorico(
      1,
      filtrosHistorico,
    );
  }

  async function executarSimulacao(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      !formulario.profissionalId
    ) {
      setErro(
        "Selecione um profissional.",
      );

      return;
    }

    if (
      !formulario.dataInicio ||
      !formulario.dataFim
    ) {
      setErro(
        "Informe o período do fechamento.",
      );

      return;
    }

    try {
      setSimulando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const dados =
        await simularFechamentoRepasse({
          profissionalId:
            formulario.profissionalId,

          dataInicio:
            formulario.dataInicio,

          dataFim:
            formulario.dataFim,
        });

      setSimulacao(
        dados,
      );
    }
    catch (
      erroConsulta
    ) {
      console.error(
        erroConsulta,
      );

      setSimulacao(
        null,
      );

      setErro(
        extrairErro(
          erroConsulta,
        ),
      );
    }
    finally {
      setSimulando(
        false,
      );
    }
  }

  async function confirmar() {
    if (fechando) {
      setErro("Aguarde o fechamento em andamento terminar.");
      return;
    }

    if (!simulacao || !simulacao.podeFechar) {
      setErro(
        "Nenhuma produção liberada disponível neste período. Veja os itens excluídos e o motivo de cada um na simulação.",
      );
      return;
    }

    if (
      simulacao.geraContaPagar &&
      !formulario.vencimento
    ) {
      setErro(
        "Informe o vencimento da conta a pagar.",
      );

      return;
    }

    const explicacao =
      simulacao.valorPagar >
      0
        ? "Será criada uma conta a pagar de " +
          moeda(
            simulacao.valorPagar,
          ) +
          "."
        : simulacao.saldoTransportado <
            0
          ? "O saldo de " +
            moeda(
              simulacao.saldoTransportado,
            ) +
            " será transportado para o próximo fechamento."
          : "Nenhuma conta a pagar será criada.";

    const confirmado = await confirmarInterno({
      titulo: `Fechar repasse de ${simulacao.profissional.nome}?`,
      texto:
        `${contagemLegivel(simulacao.quantidadeProducoes, "produção liberada será incluída", "produções liberadas serão incluídas")}, ` +
        `totalizando ${moeda(simulacao.valorLiquidoPeriodo)} no período. ${explicacao}`,
      confirmar: "Confirmar fechamento",
    });

    if (
      !confirmado
    ) {
      return;
    }

    try {
      setFechando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      await criarFechamentoRepasse({
        profissionalId:
          formulario.profissionalId,

        dataInicio:
          formulario.dataInicio,

        dataFim:
          formulario.dataFim,

        vencimento:
          simulacao.geraContaPagar
            ? formulario.vencimento
            : null,

        observacoes:
          formulario.observacoes,
      });

      if (
        onFechamentoCriado
      ) {
        await onFechamentoCriado();
      }

      const novosFiltros:
        FiltrosHistorico = {
          ...filtrosHistorico,

          profissionalId:
            formulario.profissionalId,
        };

      setFiltrosHistorico(
        novosFiltros,
      );

      setSimulacao(
        null,
      );

      setSucesso(
        "Fechamento criado com sucesso.",
      );

      await carregarHistorico(
        1,
        novosFiltros,
      );

      setAba(
        "HISTORICO",
      );
      notificarAtualizacaoFinanceira("fechar-repasse");
    }
    catch (
      erroCriacao
    ) {
      console.error(
        erroCriacao,
      );

      setErro(
        extrairErro(
          erroCriacao,
        ),
      );
    }
    finally {
      setFechando(
        false,
      );
    }
  }

  async function buscarTodosFechamentosParaPdf() {
    const profissionalId =
      filtrosHistorico
        .profissionalId;

    const dataInicio =
      filtrosHistorico
        .dataInicio;

    const dataFim =
      filtrosHistorico
        .dataFim;

    if (
      !profissionalId
    ) {
      throw new Error(
        "Selecione um profissional para emitir o PDF.",
      );
    }

    if (
      !dataInicio ||
      !dataFim
    ) {
      throw new Error(
        "Informe a data inicial e a data final para emitir o PDF.",
      );
    }

    /*
     * O filtro de status da tela NAO e enviado.
     *
     * O demonstrativo deve conter todos os fechamentos
     * do profissional dentro do periodo selecionado.
     */
    const limite =
      100;

    const primeiraPagina =
      await listarHistoricoFechamentosRepasse({
        pagina:
          1,

        limite,

        profissionalId,

        dataInicio,

        dataFim,
      });

    const porId =
      new Map<
        string,
        (
          typeof primeiraPagina
            .fechamentos
        )[number]
      >();

    for (
      const fechamento of
      primeiraPagina
        .fechamentos
    ) {
      porId.set(
        fechamento.id,
        fechamento,
      );
    }

    const totalPaginas =
      primeiraPagina
        .paginacao
        .totalPaginas;

    /*
     * Protecao contra resposta inesperada do servidor.
     */
    if (
      totalPaginas >
      1000
    ) {
      throw new Error(
        "Quantidade de paginas inesperada ao gerar o demonstrativo.",
      );
    }

    for (
      let pagina =
        2;
      pagina <=
        totalPaginas;
      pagina +=
        1
    ) {
      const respostaPagina =
        await listarHistoricoFechamentosRepasse({
          pagina,

          limite,

          profissionalId,

          dataInicio,

          dataFim,
        });

      for (
        const fechamento of
        respostaPagina
          .fechamentos
      ) {
        porId.set(
          fechamento.id,
          fechamento,
        );
      }
    }

    return Array.from(
      porId.values(),
    ).sort(
      (
        a,
        b,
      ) =>
        a.numero -
        b.numero,
    );
  }

  async function emitirPdfPeriodo() {
    if (
      gerandoPdf
    ) {
      return;
    }

    const profissionalId =
      filtrosHistorico
        .profissionalId;

    if (
      !profissionalId
    ) {
      setErro(
        "Selecione um profissional antes de emitir o PDF.",
      );

      return;
    }

    if (
      !filtrosHistorico
        .dataInicio ||
      !filtrosHistorico
        .dataFim
    ) {
      setErro(
        "Informe o periodo antes de emitir o PDF.",
      );

      return;
    }

    const profissional =
      profissionais.find(
        (
          item,
        ) =>
          item.id ===
          profissionalId,
      );

    if (
      !profissional
    ) {
      setErro(
        "O profissional selecionado nao foi encontrado.",
      );

      return;
    }

    try {
      setGerandoPdf(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const fechamentos =
        await buscarTodosFechamentosParaPdf();

      if (
        fechamentos.length ===
        0
      ) {
        setErro(
          "Nenhum fechamento encontrado para esse profissional no periodo selecionado.",
        );

        return;
      }

      const resultado =
        gerarPdfFechamentosRepasse({
          profissionalNome:
            profissional.nome,

          dataInicio:
            filtrosHistorico
              .dataInicio,

          dataFim:
            filtrosHistorico
              .dataFim,

          fechamentos,

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),
        });

      setSucesso(
        `PDF emitido com ${contagemLegivel(resultado.quantidadeFechamentos, "fechamento", "fechamentos")}.`,
      );
    }
    catch (
      erroPdf
    ) {
      console.error(
        erroPdf,
      );

      setErro(
        extrairErro(
          erroPdf,
        ),
      );
    }
    finally {
      setGerandoPdf(
        false,
      );
    }
  }

  function aplicarHistorico(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    void carregarHistorico(
      1,
      filtrosHistorico,
    );
  }

  function limparHistorico() {
    const novos =
      filtrosHistoricoIniciais();

    setFiltrosHistorico(
      novos,
    );

    void carregarHistorico(
      1,
      novos,
    );
  }

  function mudarPagina(
    pagina:
      number,
  ) {
    if (
      !historico ||
      pagina <
        1 ||
      pagina >
        historico.paginacao.totalPaginas
    ) {
      return;
    }

    void carregarHistorico(
      pagina,
      filtrosHistorico,
    );
  }

  const profissionais =
    opcoes?.profissionais ??
    [];

  return (
    <section className="fechamento-repasse-admin">
      <div className="fechamento-repasse-admin-topo">
        <div>
          <span>
            FECHAMENTO FINANCEIRO
          </span>

          <h2>
            Fechamentos de repasse
          </h2>

        </div>

        <div className="fechamento-repasse-admin-abas">
          <button
            type="button"
            className={
              aba ===
              "NOVO"
                ? "ativo"
                : ""
            }
            onClick={
              abrirNovo
            }
          >
            <FiDollarSign />

            Novo fechamento
          </button>

          <button
            type="button"
            className={
              aba ===
              "HISTORICO"
                ? "ativo"
                : ""
            }
            onClick={
              abrirHistorico
            }
          >
            <FiClock />

            Histórico
          </button>
        </div>
      </div>

      <div ref={avisoRef}>
      {erro && (
        <div
          className="producao-repasse-erro"
          role="alert"
        >
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}

      {sucesso && (
        <div
          className="producao-repasse-sucesso"
          role="status"
        >
          <FiCheckCircle />

          <span>
            {sucesso}
          </span>
        </div>
      )}
      </div>

      {aba ===
      "NOVO" ? (
        <div className="fechamento-repasse-admin-grid">
          <article className="producao-repasse-card">
            <header>
              <div>
                <span>
                  NOVO FECHAMENTO
                </span>

                <h2>
                  Profissional e período
                </h2>



                {profissionais.length === 0 && !carregandoOpcoes && (
                  <p role="alert">
                    Nenhum profissional encontrado para esta área. Cadastre o
                    profissional em Usuários (pode ser sem acesso ao sistema) com
                    esta área permitida para ele aparecer aqui.
                  </p>
                )}
              </div>
            </header>

            <form
              className="fechamento-repasse-admin-form"
              onSubmit={
                executarSimulacao
              }
            >
              <label className="largo">
                <span>
                  Profissional
                </span>

                <SeletorBuscavel
                  ariaLabel="Profissional"
                  placeholder="Selecione o profissional"
                  rotuloVazio="Selecione o profissional"
                  required
                  disabled={carregandoOpcoes}
                  valor={formulario.profissionalId}
                  opcoes={profissionais.map((profissional) => ({
                    valor: profissional.id,
                    rotulo:
                      profissional.nome +
                      (profissional.semLogin ? " (sem login)" : ""),
                  }))}
                  onChange={(valor) =>
                    alterarFormulario(
                      "profissionalId",
                      valor,
                    )
                  }
                />
              </label>

              <label>
                <span>
                  Data inicial
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataInicio
                  }
                  onChange={(
                    evento,
                  ) =>
                    alterarFormulario(
                      "dataInicio",
                      evento.target.value,
                    )
                  }
                />
              </label>

              <label>
                <span>
                  Data final
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataFim
                  }
                  onChange={(
                    evento,
                  ) =>
                    alterarFormulario(
                      "dataFim",
                      evento.target.value,
                    )
                  }
                />
              </label>

              <label className="largo">
                <span>
                  Vencimento da conta a pagar
                </span>

                <input
                  type="date"
                  value={
                    formulario.vencimento
                  }
                  onChange={(
                    evento,
                  ) =>
                    alterarFormulario(
                      "vencimento",
                      evento.target.value,
                    )
                  }
                />

              </label>

              <label className="largo">
                <span>
                  Observações
                </span>

                <textarea
                  rows={
                    4
                  }
                  value={
                    formulario.observacoes
                  }
                  onChange={(
                    evento,
                  ) =>
                    alterarFormulario(
                      "observacoes",
                      evento.target.value,
                    )
                  }
                />
              </label>

              <div className="fechamento-repasse-admin-acoes largo">
                <button
                  type="submit"
                  disabled={
                    simulando ||
                    fechando ||
                    carregandoOpcoes
                  }
                >
                  <FiRefreshCw
                    className={
                      simulando
                        ? "is-spinning"
                        : ""
                    }
                  />

                  {simulando
                    ? "Simulando..."
                    : "Simular fechamento"}
                </button>
              </div>
            </form>
          </article>

          <article className="producao-repasse-card">
            <header>
              <div>
                <span>
                  PRÉVIA
                </span>

                <h2>
                  Resultado da simulação
                </h2>

              </div>

              {simulacao && (
                <div className="producao-repasse-total-registros">
                  {contagemLegivel(simulacao.quantidadeProducoes, "produção", "produções")}
                </div>
              )}
            </header>

            {!simulacao ? (
              <div className="fechamento-repasse-admin-vazio">
                <FiBarChart2 />

                <strong>
                  Nenhuma simulação realizada
                </strong>

              </div>
            ) : (
              <div className="fechamento-repasse-admin-simulacao">
                <div className="fechamento-repasse-admin-profissional">
                  <FiUser />

                  <div>
                    <small>
                      Profissional
                    </small>

                    <strong>
                      {
                        simulacao.profissional.nome
                      }
                    </strong>

                    <span>
                      {dataCurta(
                        simulacao.periodo.inicio,
                      )}{" "}
                      até{" "}
                      {dataCurta(
                        simulacao.periodo.fim,
                      )}
                    </span>
                  </div>
                </div>

                <div className="fechamento-repasse-admin-valores">
                  <article>
                    <small>
                      Saldo anterior
                    </small>

                    <strong
                      className={
                        simulacao.saldoAnterior <
                        0
                          ? "negativo"
                          : ""
                      }
                    >
                      {moeda(
                        simulacao.saldoAnterior,
                      )}
                    </strong>
                  </article>

                  <article>
                    <small>
                      Repasse bruto
                    </small>

                    <strong>
                      {moeda(
                        simulacao.valorRepasseBruto,
                      )}
                    </strong>
                  </article>

                  <article>
                    <small>
                      Custos
                    </small>

                    <strong>
                      {moeda(
                        simulacao.valorCustosProfissionais,
                      )}
                    </strong>
                  </article>

                  <article>
                    <small>
                      Líquido
                    </small>

                    <strong
                      className={
                        simulacao.valorLiquidoPeriodo <
                        0
                          ? "negativo"
                          : ""
                      }
                    >
                      {moeda(
                        simulacao.valorLiquidoPeriodo,
                      )}
                    </strong>
                  </article>

                  <article>
                    <small>
                      Saldo final
                    </small>

                    <strong
                      className={
                        simulacao.saldoFechamento <
                        0
                          ? "negativo"
                          : ""
                      }
                    >
                      {moeda(
                        simulacao.saldoFechamento,
                      )}
                    </strong>
                  </article>

                  <article className="destaque">
                    <small>
                      Valor a pagar
                    </small>

                    <strong>
                      {moeda(
                        simulacao.valorPagar,
                      )}
                    </strong>
                  </article>
                </div>

                {simulacao.saldoTransportado <
                  0 && (
                  <div className="fechamento-repasse-admin-saldo">
                    <FiAlertTriangle />

                    <span>
                      Saldo transportado:{" "}
                      <strong>
                        {moeda(
                          simulacao.saldoTransportado,
                        )}
                      </strong>
                    </span>
                  </div>
                )}

                {!simulacao.podeFechar ? (
                  <div className="fechamento-repasse-admin-aviso">
                    <FiClock />

                    Nenhuma produção liberada disponível nesse período.
                  </div>
                ) : (
                  <>
                    <div className="fechamento-repasse-admin-subtitulo">
                      <strong>
                        Produções incluídas
                      </strong>

                      <span>
                        {contagemLegivel(simulacao.producoes.length, "item", "itens")}
                      </span>
                    </div>

                    <div className="producao-repasse-tabela-wrapper">
                      <table className="producao-repasse-tabela fechamento-repasse-admin-tabela">
                        <thead>
                          <tr>
                            <th>
                              Liberado em
                            </th>

                            <th>
                              Paciente
                            </th>

                            <th>
                              Procedimento
                            </th>

                            <th>
                              Bruto
                            </th>

                            <th>
                              Custos
                            </th>

                            <th>
                              Líquido
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {simulacao.producoes.map(
                            (
                              producao,
                            ) => (
                              <tr
                                key={
                                  producao.id
                                }
                              >
                                <td>
                                  {dataHora(
                                    producao.liberadoEm,
                                  )}
                                </td>

                                <td>
                                  <strong>
                                    {
                                      producao.pacienteNome
                                    }
                                  </strong>
                                </td>

                                <td>
                                  {
                                    producao.procedimentoNome
                                  }
                                  <small>
                                    {descricaoOrigem(producao)}
                                    {" • "}
                                    {descricaoContaItem(producao)}
                                    {" • "}
                                    {descricaoRegraItem(producao)}
                                  </small>
                                </td>

                                <td>
                                  {moeda(
                                    producao.valorRepasse,
                                  )}
                                </td>

                                <td>
                                  {moeda(
                                    producao.valorCustosProfissionais,
                                  )}
                                </td>

                                <td>
                                  <strong
                                    className={
                                      producao.valorRepasseLiquido <
                                      0
                                        ? "valor-negativo"
                                        : ""
                                    }
                                  >
                                    {moeda(
                                      producao.valorRepasseLiquido,
                                    )}
                                  </strong>
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="fechamento-repasse-admin-confirmar">
                      <div>
                        <strong>
                          {simulacao.geraContaPagar
                            ? "Este fechamento gerará uma conta a pagar."
                            : "Este fechamento não gerará conta a pagar."}
                        </strong>

                        <span>
                          {simulacao.geraContaPagar
                            ? moeda(
                                simulacao.valorPagar,
                              ) +
                              " - vencimento " +
                              dataCurta(
                                formulario.vencimento,
                              )
                            : "O saldo será compensado conforme as regras de repasse."}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void confirmar()
                        }
                        disabled={
                          fechando ||
                          (
                            simulacao.geraContaPagar &&
                            !formulario.vencimento
                          )
                        }
                      >
                        <FiCheckCircle />

                        {fechando
                          ? "Confirmando..."
                          : "Confirmar fechamento"}
                      </button>
                    </div>
                  </>
                )}

                {(simulacao.producoesExcluidas?.length ?? 0) > 0 && (
                  <>
                    <div className="fechamento-repasse-admin-subtitulo">
                      <strong>Produções excluídas deste fechamento</strong>
                      <span>
                        {contagemLegivel(simulacao.producoesExcluidas?.length, "item", "itens")}
                      </span>
                    </div>
                    <div className="producao-repasse-tabela-wrapper">
                      <table className="producao-repasse-tabela fechamento-repasse-admin-tabela">
                        <thead>
                          <tr>
                            <th>Produzido em</th>
                            <th>Paciente</th>
                            <th>Procedimento</th>
                            <th>Líquido</th>
                            <th>Motivo da exclusão</th>
                          </tr>
                        </thead>
                        <tbody>
                          {simulacao.producoesExcluidas?.map((producao) => (
                            <tr key={producao.id}>
                              <td>{dataHora(producao.produzidoEm)}</td>
                              <td>
                                <strong>{producao.pacienteNome}</strong>
                              </td>
                              <td>
                                {producao.procedimentoNome}
                                <small>
                                  {descricaoOrigem(producao)}
                                  {" • "}
                                  {descricaoContaItem(producao)}
                                  {" • "}
                                  {descricaoRegraItem(producao)}
                                </small>
                              </td>
                              <td>{moeda(producao.valorRepasseLiquido)}</td>
                              <td>{producao.motivo}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </article>
        </div>
      ) : (
        <article className="producao-repasse-card">
          <header>
            <div>
              <span>
                HISTÓRICO
              </span>

              <h2>
                Fechamentos realizados
              </h2>

            </div>

            <div className="producao-repasse-total-registros">
              {contagemLegivel(historico?.paginacao.total, "fechamento", "fechamentos")}
            </div>
          </header>

          <form
            className="fechamento-repasse-admin-filtros"
            onSubmit={
              aplicarHistorico
            }
          >
            <label>
              <span>
                Profissional
              </span>

              <select
                data-cadastro-rapido-ignorar="true"
                value={
                  filtrosHistorico.profissionalId
                }
                onChange={(
                  evento,
                ) =>
                  alterarFiltro(
                    "profissionalId",
                    evento.target.value,
                  )
                }
              >
                <option value="">
                  Todos
                </option>

                {profissionais.map(
                  (
                    profissional,
                  ) => (
                    <option
                      key={
                        profissional.id
                      }
                      value={
                        profissional.id
                      }
                    >
                      {
                        profissional.nome
                      }
                    </option>
                  ),
                )}
              </select>
            </label>

            <label>
              <span>
                Status
              </span>

              <select
                data-cadastro-rapido-ignorar="true"
                value={
                  filtrosHistorico.status
                }
                onChange={(
                  evento,
                ) =>
                  alterarFiltro(
                    "status",
                    evento.target.value,
                  )
                }
              >
                <option value="">
                  Todos
                </option>

                <option value="AGUARDANDO_PAGAMENTO">
                  Aguardando pagamento
                </option>

                <option value="LIQUIDADO">
                  Liquidado
                </option>

                <option value="CANCELADO">
                  Cancelado
                </option>
              </select>
            </label>

            <label>
              <span>
                Data inicial
              </span>

              <input
                type="date"
                value={
                  filtrosHistorico.dataInicio
                }
                onChange={(
                  evento,
                ) =>
                  alterarFiltro(
                    "dataInicio",
                    evento.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>
                Data final
              </span>

              <input
                type="date"
                value={
                  filtrosHistorico.dataFim
                }
                onChange={(
                  evento,
                ) =>
                  alterarFiltro(
                    "dataFim",
                    evento.target.value,
                  )
                }
              />
            </label>

            <div className="fechamento-repasse-admin-filtros-acoes">
              <button
                type="submit"
                disabled={
                  carregandoHistorico
                }
              >
                <FiRefreshCw
                  className={
                    carregandoHistorico
                      ? "is-spinning"
                      : ""
                  }
                />

                Aplicar
              </button>

              <button
                type="button"
                className="pdf"
                title="Emite todos os fechamentos do profissional no periodo, independentemente do filtro de status."
                onClick={() =>
                  void emitirPdfPeriodo()
                }
                disabled={
                  carregandoHistorico ||
                  gerandoPdf ||
                  !filtrosHistorico
                    .profissionalId ||
                  !filtrosHistorico
                    .dataInicio ||
                  !filtrosHistorico
                    .dataFim
                }
              >
                <FiFileText />

                {gerandoPdf
                  ? "Emitindo..."
                  : "Emitir PDF"}
              </button>

              <button
                type="button"
                className="secundario"
                onClick={
                  limparHistorico
                }
                disabled={
                  carregandoHistorico
                }
              >
                Limpar
              </button>
            </div>
          </form>

          {carregandoHistorico &&
          !historico ? (
            <div className="fechamento-repasse-admin-vazio">
              <FiRefreshCw className="is-spinning" />

              <strong>
                Carregando histórico...
              </strong>
            </div>
          ) : !historico ||
            historico.fechamentos.length ===
              0 ? (
            <div className="fechamento-repasse-admin-vazio">
              <FiClock />

              <strong>
                Nenhum fechamento encontrado
              </strong>
            </div>
          ) : (
            <>
              <div className="fechamento-repasse-admin-resumo">
                <article>
                  <small>
                    Fechamentos
                  </small>

                  <strong>
                    {
                      historico.resumo.quantidade
                    }
                  </strong>
                </article>

                <article>
                  <small>
                    Aguardando
                  </small>

                  <strong>
                    {
                      historico.resumo
                        .porStatus
                        .AGUARDANDO_PAGAMENTO
                        .quantidade
                    }
                  </strong>
                </article>

                <article>
                  <small>
                    Liquidados
                  </small>

                  <strong>
                    {
                      historico.resumo
                        .porStatus
                        .LIQUIDADO
                        .quantidade
                    }
                  </strong>
                </article>

                                {/* AJUSTE_SEMANTICO_TOTAL_GERADO_REPASSE_4K_D */}
                <article className="destaque">
                  <small>
                    Total gerado a pagar
                  </small>

                  <strong>
                    {moeda(
                      historico.resumo.valorPagar,
                    )}
                  </strong>
                </article>
              </div>

              <div className="producao-repasse-tabela-wrapper">
                <table className="producao-repasse-tabela fechamento-repasse-admin-tabela-historico">
                  <colgroup>
                    <col style={{ width: "4%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "11%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "6%" }} />
                    <col style={{ width: "8%" }} />
                    <col style={{ width: "8%" }} />
                    <col style={{ width: "8%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "9%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>
                        Nº
                      </th>

                      <th>
                        Fechado em
                      </th>

                      <th>
                        Profissional
                      </th>

                      <th>
                        Período
                      </th>

                      <th>
                        Produções
                      </th>

                      <th>
                        Líquido
                      </th>

                      <th>
                        Saldo anterior
                      </th>

                      <th>
                        Valor a pagar
                      </th>

                      <th>
                        Status
                      </th>

                      <th>
                        Conta a pagar
                      </th>

                      <th>
                        Itens do fechamento
                      </th>

                      <th>
                        Ações
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {historico.fechamentos.map(
                      (
                        fechamento,
                      ) => (
                        <tr
                          key={
                            fechamento.id
                          }
                        >
                          <td>
                            <strong>
                              #
                              {
                                fechamento.numero
                              }
                            </strong>
                          </td>

                          <td>
                            {dataHora(
                              fechamento.fechadoEm,
                            )}
                          </td>

                          <td>
                            <strong>
                              {
                                fechamento.profissionalNome
                              }
                            </strong>
                          </td>

                          <td>
                            {dataCurta(
                              fechamento.periodoInicio,
                            )}
                            {" - "}
                            {dataCurta(
                              fechamento.periodoFim,
                            )}
                          </td>

                          <td>
                            {
                              fechamento.quantidadeProducoes
                            }
                          </td>

                          <td>
                            <strong
                              className={
                                fechamento.valorLiquidoPeriodo <
                                0
                                  ? "valor-negativo"
                                  : ""
                              }
                            >
                              {moeda(
                                fechamento.valorLiquidoPeriodo,
                              )}
                            </strong>
                          </td>

                          <td>
                            <strong
                              className={
                                fechamento.saldoAnterior <
                                0
                                  ? "valor-negativo"
                                  : ""
                              }
                            >
                              {moeda(
                                fechamento.saldoAnterior,
                              )}
                            </strong>
                          </td>

                          <td>
                            <strong>
                              {moeda(
                                fechamento.valorPagar,
                              )}
                            </strong>

                            {fechamento.saldoTransportado <
                              0 && (
                              <small className="fechamento-repasse-admin-saldo-futuro">
                                Saldo transportado:{" "}
                                {moeda(
                                  fechamento.saldoTransportado,
                                )}
                              </small>
                            )}
                          </td>

                          <td>
                            <span
                              className={
                                "fechamento-repasse-admin-status status-" +
                                fechamento.status
                                  .toLowerCase()
                                  .replace(
                                    /_/g,
                                    "-",
                                  )
                              }
                            >
                              {nomeStatus(
                                fechamento.status,
                              )}
                            </span>
                          </td>

                          <td>
                            {fechamento.contaPagar ? (
                              <div className="fechamento-repasse-admin-conta">
                                <strong>
                                  {moeda(
                                    fechamento.contaPagar.valorTotal,
                                  )}
                                </strong>

                                <span>
                                  {nomeStatusContaPagar(
                                    fechamento.contaPagar.status,
                                  )}
                                </span>

                                <small>
                                  Pago ativo:{" "}
                                  {moeda(
                                    fechamento.contaPagar.valorPagoAtivo,
                                  )}
                                </small>

                                {fechamento.contaPagar.pagamentos.length >
                                  0 && (
                                  <small>
                                    {contagemLegivel(fechamento.contaPagar.pagamentos.length, "lançamento", "lançamentos")} no histórico
                                  </small>
                                )}
                              </div>
                            ) : (
                              <div className="fechamento-repasse-admin-conta sem-conta">
                                <strong>
                                  Sem conta
                                </strong>

                                <small>
                                  Saldo compensado
                                </small>
                              </div>
                            )}
                          </td>

                          <td>
                            {(fechamento.itens?.length ?? 0) > 0 ? (
                              <details>
                                <summary>
                                  {contagemLegivel(fechamento.itens?.length, "item", "itens")}
                                </summary>
                                <ul>
                                  {fechamento.itens?.map((item, indice) => (
                                    <li key={item.producaoId || item.id || indice}>
                                      <strong>{item.pacienteNome}</strong>
                                      {" — "}
                                      {item.procedimentoNome}
                                      <small>
                                        {item.statusRepasse
                                          ? `${nomeStatusRepasse(item.statusRepasse)} • `
                                          : ""}
                                        {descricaoOrigem(item)}
                                        {" • "}
                                        {descricaoContaItem(item)}
                                        {" • "}
                                        {descricaoRegraItem(item)}
                                        {" • Líquido "}
                                        {moeda(item.valorRepasseLiquido)}
                                      </small>
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            ) : (
                              <small>Sem itens registrados</small>
                            )}
                          </td>

                          <td>
                            {fechamento.status !== "CANCELADO" ? (
                              <button
                                type="button"
                                className="fechamento-repasse-admin-desfazer"
                                disabled={desfazendoId === fechamento.id}
                                onClick={() => void desfazerFechamento(fechamento)}
                              >
                                {desfazendoId === fechamento.id
                                  ? "Desfazendo..."
                                  : "Desfazer fechamento"}
                              </button>
                            ) : (
                              <div className="fechamento-repasse-admin-desfeito">
                                <small>Desfeito</small>
                                {fechamento.motivoCancelamento && (
                                  <small>Motivo: {fechamento.motivoCancelamento}</small>
                                )}
                                {fechamento.canceladoPorNome && (
                                  <small>Por: {fechamento.canceladoPorNome}</small>
                                )}
                              </div>
                            )}
                            {feedbackDesfazer?.id === fechamento.id && (
                              <small
                                role={feedbackDesfazer.tipo === "erro" ? "alert" : "status"}
                                className={`fechamento-repasse-admin-feedback ${feedbackDesfazer.tipo}`}
                              >
                                {feedbackDesfazer.texto}
                              </small>
                            )}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>

              {historico.paginacao.totalPaginas >
                1 && (
                <footer className="producao-repasse-paginacao">
                  <button
                    type="button"
                    disabled={
                      carregandoHistorico ||
                      historico.paginacao.pagina <=
                        1
                    }
                    onClick={() =>
                      mudarPagina(
                        historico.paginacao.pagina -
                          1,
                      )
                    }
                  >
                    Anterior
                  </button>

                  <span>
                    {`Página ${historico.paginacao.pagina} de ${historico.paginacao.totalPaginas}`}
                  </span>

                  <button
                    type="button"
                    disabled={
                      carregandoHistorico ||
                      historico.paginacao.pagina >=
                        historico.paginacao.totalPaginas
                    }
                    onClick={() =>
                      mudarPagina(
                        historico.paginacao.pagina +
                          1,
                      )
                    }
                  >
                    Próxima
                  </button>
                </footer>
              )}
            </>
          )}
        </article>
      )}
    </section>
  );
}