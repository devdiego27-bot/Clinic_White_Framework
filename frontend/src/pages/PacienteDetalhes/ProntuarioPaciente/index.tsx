import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import axios from "axios";
import { useSearchParams } from "react-router-dom";
import SeletorProcedimento from "../../../components/FluxoModulos/SeletorProcedimento";
import AvisoSemProfissionais from "../../../components/AvisoSemProfissionais";
import MapaPontosEvolucao from "../../../components/FluxoModulos/MapaPontosEvolucao";
import ProximoPasso from "../../../components/FluxoModulos/ProximoPasso";
import {
  buscarProcedimentosArea,
  listarInsumosProcedimento,
  listarProfissionaisReais,
  type ProcedimentoBusca,
  type ProfissionalReal,
} from "../../../services/fluxo-modulos";
import { obterAreaAtivaArmazenada } from "../../../services/auth-storage";
import {
  lerContextoFluxo,
  urlOrcamentoPaciente,
} from "../../../utils/contexto-fluxo";
import { identificadorPublicoPaciente } from "../../../utils/texto-legivel";

import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiEdit2,
  FiFileText,
  FiLock,
  FiRefreshCw,
  FiSave,
  FiShield,
  FiSlash,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import {
  atualizarEvolucaoPaciente,
  buscarPreviaCancelamentoEvolucao,
  cancelarEvolucaoPaciente,
  criarEvolucaoPaciente,
  excluirRascunhoEvolucao,
  finalizarEvolucaoPaciente,
  listarEvolucoesPaciente,
} from "../../../services/evolucoes";

import type {
  BaixaEstoqueEvolucao,
  EvolucaoClinica,
  EvolucaoFormData,
  PontoAplicacaoFormData,
  StatusEvolucaoClinica,
  TipoEvolucaoClinica,
} from "../../../types/evolucao";

import type {
  Paciente,
} from "../../../types/paciente";

import AcoesPdfEvolucao from "./AcoesPdfEvolucao";
import {
  confirmarInterno,
  pedirMotivoInterno,
} from "../../../utils/dialogo-interno";
import { exemplosPorArea } from "../../../utils/area-sistema";
import { erroDataAbsurda } from "../../../utils/busca-e-datas";
import {
  useAlteracoesNaoSalvas,
} from "../../../utils/use-alteracoes-nao-salvas";
import {
  obterProfissionalPadraoId,
  profissionalVisivelNaArea,
} from "../../../utils/profissional-padrao";
import { formatarRotuloClinica } from "../../../utils/rotulos-clinica";
import api from "../../../services/api";
import { listarPlanosTratamentoPaciente } from "../../../services/plano-tratamento-odontologico";
import {
  detalhesCancelamentoEvolucao,
  ehConflitoVinculoEvolucao,
  itensVinculaveisCompativeis,
  itensVinculaveisDeOrcamentos,
  itensVinculaveisDePlanos,
  mensagemCancelamentoComRecebido,
  type ItemVinculavelEvolucao,
} from "../../../utils/evolucao-vinculo-cancelamento";
import "./prontuario-paciente.css";

interface ProntuarioPacienteProps {
  paciente: Paciente;

  onEvolucoesAtualizadas?: (
    evolucoes: EvolucaoClinica[],
  ) => void;
}

const nomesTipo: Record<
  TipoEvolucaoClinica,
  string
> = {
  AVALIACAO: "Avaliação",
  PROCEDIMENTO: "Procedimento",
  RETORNO: "Retorno",
  INTERCORRENCIA: "Intercorrência",
  OBSERVACAO: "Observação",
};

const nomesStatus: Record<
  StatusEvolucaoClinica,
  string
> = {
  RASCUNHO: "Rascunho",
  FINALIZADA: "Finalizada",
  ASSINADA: "Assinada",
  CANCELADA: "Cancelada",
};

function obterDataAtual() {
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
    .slice(
      0,
      10,
    );
}

function criarFormularioVazio():
  EvolucaoFormData {
  return {
    data:
      obterDataAtual(),

    tipo:
      "AVALIACAO",

    procedimentoId:
      "",

    quantidadeRealizada:
      "1.000",

    titulo:
      "",

    descricao:
      "",

    produtosUtilizados:
      "",

    fotos:
      "",

    observacoes:
      "",

    proximoRetorno:
      "",

    profissionalId: "",

    pontosAplicacao: [],
  };
}

interface ItemConferenciaBaixa {
  produtoId: string;
  produtoNome: string;
  unidade: string;
  origem: string;
  quantidade: string;
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return valor;
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function formatarDataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
  );
}

// Observações antigas podem trazer o código interno da origem
// (ex.: "ODONTOLOGIA_EVOLUCAO: ..."): na tela vai só o texto clínico.
function limparTextoInterno(valor: string | null | undefined) {
  return String(valor || "")
    .replace(/\b(ODONTOLOGIA|HARMONIZACAO)_EVOLUCAO\s*:\s*/gi, "")
    .replace(/\bRECIBO_PAGAMENTO\b/g, "recibo de pagamento")
    .replace(/\bdataValidade\b/g, "data de validade")
    .trim();
}

function extrairMensagemErro(
  erro: unknown,
  mensagemPadrao: string,
) {
  if (
    axios.isAxiosError<{
      erro?: string;
      mensagem?: string;
      message?: string;
    }>(
      erro,
    )
  ) {
    return (
      erro.response
        ?.data
        ?.erro ||
      erro.response
        ?.data
        ?.mensagem ||
      erro.response
        ?.data
        ?.message ||
      mensagemPadrao
    );
  }

  if (
    erro instanceof Error &&
    erro.message
  ) {
    return erro.message;
  }

  return mensagemPadrao;
}

function snapshotEvolucao(formulario: EvolucaoFormData): string {
  return JSON.stringify({
    descricao: formulario.descricao,
    titulo: formulario.titulo,
    produtosUtilizados: formulario.produtosUtilizados,
    observacoes: formulario.observacoes,
    fotos: formulario.fotos,
    pontos: formulario.pontosAplicacao ?? [],
  });
}

function ProntuarioPaciente({
  paciente,
  onEvolucoesAtualizadas,
}: ProntuarioPacienteProps) {
  /*
   * EVOLUCAO_CLINICA_V2_COMPONENTE
   */

  const [
    evolucoes,
    setEvolucoes,
  ] =
    useState<EvolucaoClinica[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<EvolucaoFormData>(
      criarFormularioVazio(),
    );

  const [baseEvolucao, setBaseEvolucao] = useState(() =>
    snapshotEvolucao(criarFormularioVazio()),
  );
  const [parametrosBusca] = useSearchParams();
  const contextoFluxo = lerContextoFluxo(parametrosBusca);
  const areaAtiva = obterAreaAtivaArmazenada();
  const ehHarmonizacao = areaAtiva === "HARMONIZACAO";

  const [procedimentoSelecionado, setProcedimentoSelecionado] =
    useState<ProcedimentoBusca | null>(null);
  const [profissionais, setProfissionais] = useState<ProfissionalReal[]>([]);
  // Profissional nas DUAS áreas (evolução odontológica também escolhe):
  // padrão = agendamento, depois responsável do paciente, depois
  // logado clínico seguro; demo/OUTRO/outra área nunca.
  useEffect(() => {
    listarProfissionaisReais()
      .then(({ itens, profissionalPadraoId }) => {
        const daArea = itens.filter((profissional) =>
            profissionalVisivelNaArea(profissional, areaAtiva),
          );
        setProfissionais(daArea);
        setFormulario((atual) =>
          atual.profissionalId
            ? atual
            : {
                ...atual,
                profissionalId: obterProfissionalPadraoId(
                  daArea,
                  profissionalPadraoId,
                  areaAtiva,
                  contextoFluxo.profissionalId || paciente.responsavelAtendimentoId,
                ),
              },
        );
      })
      .catch(() => setProfissionais([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaAtiva]);
  const [tituloEditadoManualmente, setTituloEditadoManualmente] =
    useState(false);
  const [conferenciaBaixa, setConferenciaBaixa] = useState<
    ItemConferenciaBaixa[] | null
  >(null);
  const [conferenciaModo, setConferenciaModo] = useState<
    "SALVAR_FINALIZAR" | "FINALIZAR_EXISTENTE"
  >("SALVAR_FINALIZAR");
  const [evolucaoConferenciaId, setEvolucaoConferenciaId] =
    useState<string | null>(null);
  const [resultadoBaixa, setResultadoBaixa] =
    useState<BaixaEstoqueEvolucao | null>(null);
  // Itens abertos de plano/orçamento do paciente (varredura 11):
  // evolução de procedimento já planejado/orçado oferece vínculo
  // em vez de lançar avulso e duplicar cobrança/produção.
  const [itensVinculaveis, setItensVinculaveis] = useState<
    ItemVinculavelEvolucao[]
  >([]);
  const carregarItensVinculaveis = async () => {
    const [planos, orcamentos] = await Promise.allSettled([
      ehHarmonizacao
        ? Promise.resolve([])
        : listarPlanosTratamentoPaciente(paciente.id),
      api
        .get(`/pacientes/${paciente.id}/orcamentos`)
        .then((resposta) => resposta.data),
    ]);
    setItensVinculaveis([
      ...(planos.status === "fulfilled"
        ? itensVinculaveisDePlanos(planos.value)
        : []),
      ...(orcamentos.status === "fulfilled"
        ? itensVinculaveisDeOrcamentos(orcamentos.value)
        : []),
    ]);
  };
  useEffect(() => {
    void carregarItensVinculaveis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente.id, areaAtiva]);
  const itensCompativeis = itensVinculaveisCompativeis(
    itensVinculaveis,
    formulario.procedimentoId,
    procedimentoSelecionado?.nome,
  );
  const [proximoPasso, setProximoPasso] = useState<{
    procedimentoId?: string;
    procedimentoNome?: string;
    valor?: string;
  } | null>(null);

  // Contexto vindo da agenda (próximo passo): data herdada do
  // agendamento, procedimento pré-selecionado e título gerado.
  useEffect(() => {
    if (!contextoFluxo.procedimentoId && !contextoFluxo.data) return;
    setFormulario((atual) => ({
      ...atual,
      tipo: contextoFluxo.procedimentoId ? "PROCEDIMENTO" : atual.tipo,
      procedimentoId: contextoFluxo.procedimentoId || atual.procedimentoId,
      data: contextoFluxo.data || atual.data,
      titulo:
        atual.titulo ||
        (contextoFluxo.procedimentoNome
          ? `${contextoFluxo.procedimentoNome} — ${paciente.nome || "paciente"}`
          : atual.titulo),
    }));
    if (contextoFluxo.procedimentoId) {
      buscarProcedimentosArea(contextoFluxo.procedimentoNome || "")
        .then((itens) => {
          const encontrado = itens.find(
            (item) => item.id === contextoFluxo.procedimentoId,
          );
          if (encontrado) setProcedimentoSelecionado(encontrado);
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextoFluxo.procedimentoId, contextoFluxo.data]);

  const [
    evolucaoEmEdicao,
    setEvolucaoEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    processandoId,
    setProcessandoId,
  ] =
    useState<string | null>(
      null,
    );

  // Alterações não salvas: conteúdo clínico digitado e ainda não
  // salvo avisa ao sair/trocar de área/recarregar (padrão único).
  useAlteracoesNaoSalvas(snapshotEvolucao(formulario) !== baseEvolucao && !salvando);

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  function atualizarLista(
    itens: EvolucaoClinica[],
  ) {
    // Histórico sempre do mais recente para o mais antigo
    // (varredura 10: fora de ordem conforme a origem da lista —
    // carga, salvamento otimista ou cancelamento). Desempate por
    // criação e id para a ordem não oscilar entre recargas.
    const ordenados = [...itens].sort((a, b) => {
      const dataA = String(a.data || "").slice(0, 10);
      const dataB = String(b.data || "").slice(0, 10);
      if (dataA !== dataB) return dataB.localeCompare(dataA);
      const criacao = String(b.createdAt || "").localeCompare(
        String(a.createdAt || ""),
      );
      return criacao !== 0 ? criacao : b.id.localeCompare(a.id);
    });
    setEvolucoes(ordenados);
    onEvolucoesAtualizadas?.(ordenados);
  }

  async function carregarEvolucoes(
    mostrarCarregamento =
      true,
  ) {
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregando(
          true,
        );
      }

      setErro(
        "",
      );

      const itens =
        await listarEvolucoesPaciente(
          paciente.id,
        );

      // Histórico não zera após salvar: recarga vazia tendo
      // registros na tela é resposta parcial/antiga — mantém a
      // lista atual até uma recarga consistente.
      if (itens.length === 0 && evolucoes.length > 0) {
        return;
      }

      atualizarLista(
        itens,
      );
    }
    catch (erroCarregamento) {
      console.error(
        erroCarregamento,
      );

      setErro(
        extrairMensagemErro(
          erroCarregamento,
          "Não foi possível carregar o prontuário.",
        ),
      );
    }
    finally {
      if (
        mostrarCarregamento
      ) {
        setCarregando(
          false,
        );
      }
    }
  }

  useEffect(
    () => {
      setFormulario({
        ...criarFormularioVazio(),
        ...(contextoFluxo.procedimentoId
          ? {
              tipo: "PROCEDIMENTO" as TipoEvolucaoClinica,
              procedimentoId: contextoFluxo.procedimentoId,
              titulo: contextoFluxo.procedimentoNome
                ? `${contextoFluxo.procedimentoNome} — ${paciente.nome || "paciente"}`
                : "",
            }
          : {}),
        ...(contextoFluxo.data ? { data: contextoFluxo.data } : {}),
      });

      setEvolucaoEmEdicao(
        null,
      );

      void carregarEvolucoes();
    },
    [
      paciente.id,
    ],
  );

  function limparAvisos() {
    setMensagem(
      "",
    );

    setErro(
      "",
    );
  }

  function limparFormulario() {
    setProcedimentoSelecionado(null);
    setTituloEditadoManualmente(false);
    setConferenciaBaixa(null);
    const inicial = criarFormularioVazio();
    setFormulario(inicial);
    setBaseEvolucao(snapshotEvolucao(inicial));

    setEvolucaoEmEdicao(
      null,
    );

    limparAvisos();
  }

  function alterarCampo<
    Campo extends keyof EvolucaoFormData,
  >(
    campo: Campo,
    valor: EvolucaoFormData[Campo],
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

  async function salvarEvolucao(
    evento: FormEvent,
    finalizar = false,
    ajustesBaixa: Array<{ produtoId: string; quantidade: number }> = [],
  ) {
    evento.preventDefault();

    if (
      formulario.tipo === "PROCEDIMENTO" &&
      !formulario.procedimentoId
    ) {
      setErro(
        "Selecione o procedimento realizado na lista de procedimentos cadastrados da área.",
      );
      return;
    }

    if (
      formulario.tipo === "PROCEDIMENTO" &&
      !formulario.profissionalId
    ) {
      setErro(
        "Selecione o profissional que realizou o procedimento.",
      );
      return;
    }

    const erroData =
      erroDataAbsurda(formulario.data, "A data da evolução") ||
      erroDataAbsurda(formulario.proximoRetorno, "A data do próximo retorno");
    if (erroData) {
      setErro(erroData);
      return;
    }

    if (
      formulario
        .descricao
        .trim()
        .length <
      3
    ) {
      setErro(
        "Informe uma descrição clínica com pelo menos 3 caracteres.",
      );

      return;
    }

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      const opcoes = { finalizar, ajustesBaixa };
      const salva = evolucaoEmEdicao
        ? await atualizarEvolucaoPaciente(
            evolucaoEmEdicao,
            formulario,
            opcoes,
          )
        : await criarEvolucaoPaciente(paciente.id, formulario, opcoes);

      if (salva.baixaEstoque) {
        setResultadoBaixa(salva.baixaEstoque);
      }
      setProximoPasso({
        procedimentoId: salva.procedimentoId || undefined,
        procedimentoNome:
          salva.procedimento?.nome ||
          procedimentoSelecionado?.nome ||
          undefined,
        valor:
          salva.procedimento?.valorPadrao != null
            ? String(salva.procedimento.valorPadrao)
            : procedimentoSelecionado
              ? String(procedimentoSelecionado.valorPadrao)
              : undefined,
      });
      setMensagem(
        finalizar
          ? `Evolução salva e finalizada.${salva.financeiro?.mensagem ? ` ${salva.financeiro.mensagem}` : ""}`
          : evolucaoEmEdicao
            ? "Rascunho atualizado com sucesso."
            : "Evolução salva como rascunho.",
      );
      setConferenciaBaixa(null);

      setFormulario(criarFormularioVazio());
      setBaseEvolucao(snapshotEvolucao(criarFormularioVazio()));
      setProcedimentoSelecionado(null);
      setTituloEditadoManualmente(false);

      setEvolucaoEmEdicao(
        null,
      );

      atualizarLista([
        salva,
        ...evolucoes.filter((item) => item.id !== salva.id),
      ]);

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroSalvamento) {
      console.error(
        erroSalvamento,
      );
      // Conflito de vínculo do backend (varredura 11): oferece
      // vincular ao item aberto ou confirmar avulso, sem perder o
      // formulário nem duplicar cobrança em silêncio.
      const dadosErro = axios.isAxiosError(erroSalvamento)
        ? erroSalvamento.response?.data
        : null;
      if (
        ehConflitoVinculoEvolucao(dadosErro) &&
        !formulario.vinculoItemChave &&
        !formulario.confirmarEvolucaoAvulsa
      ) {
        await carregarItensVinculaveis();
        const vincular = await confirmarInterno({
          titulo: "Este procedimento já está em plano/orçamento aberto",
          texto:
            `${extrairMensagemErro(erroSalvamento, "Já existe item aberto compatível para este paciente.")} ` +
            "Vincular a evolução a esse item evita cobrança/produção duplicadas. " +
            "Escolha o item no campo “Vincular a item de plano/orçamento” e salve de novo; " +
            "ou confirme abaixo que é um lançamento avulso, distinto do planejado/orçado.",
          confirmar: "É avulso: salvar sem vincular",
          cancelar: "Voltar e vincular",
          perigo: true,
        });
        if (vincular) {
          setFormulario((atual) => ({
            ...atual,
            confirmarEvolucaoAvulsa: true,
          }));
          setErro(
            "Confirme o salvamento novamente para lançar como avulso (sem vínculo), ou escolha o item de plano/orçamento para vincular.",
          );
        } else {
          setErro(
            "Selecione o item aberto no campo “Vincular a item de plano/orçamento” e salve novamente.",
          );
        }
        return;
      }
      setErro(
        extrairMensagemErro(
          erroSalvamento,
          "Não foi possível salvar a evolução clínica.",
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  function editarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser editadas.",
      );

      return;
    }

    limparAvisos();

    setEvolucaoEmEdicao(
      evolucao.id,
    );

    setProcedimentoSelecionado(
      evolucao.procedimento
        ? {
            id: evolucao.procedimento.id,
            nome: evolucao.procedimento.nome,
            categoria: null,
            descricao: null,
            valorPadrao: evolucao.procedimento.valorPadrao,
            duracaoMinutos: evolucao.procedimento.duracaoMinutos,
            areaSistema: evolucao.procedimento.areaSistema,
            controlaEstoque: true,
          }
        : null,
    );
    setTituloEditadoManualmente(Boolean(evolucao.titulo));

    const formularioEdicao: EvolucaoFormData = {
      data:
        evolucao.data.slice(
          0,
          10,
        ),

      tipo:
        evolucao.tipo,

      procedimentoId:
        evolucao.procedimentoId || "",

      quantidadeRealizada:
        evolucao.quantidadeRealizada || "1.000",

      titulo:
        evolucao.titulo ||
        "",

      descricao:
        evolucao.descricao,

      produtosUtilizados:
        evolucao.produtosUtilizados ||
        "",

      fotos:
        evolucao.fotos ||
        "",

      observacoes:
        limparTextoInterno(evolucao.observacoes),

      profissionalId: evolucao.profissionalId || "",

      proximoRetorno:
        evolucao.proximoRetorno
          ?.slice(
            0,
            10,
          ) ||
        "",

      pontosAplicacao: (evolucao.pontosAplicacao ?? []).map(
        (ponto): PontoAplicacaoFormData => ({
          localId: ponto.id || `${ponto.numero}-${ponto.posicaoX}-${ponto.posicaoY}`,
          numero: ponto.numero,
          regiao: ponto.regiao || "",
          produtoId: ponto.produtoId || "",
          produtoNome: ponto.produtoNome || "",
          quantidade: String(ponto.quantidade),
          unidade: ponto.unidade || "U",
          vista: ponto.vista,
          posicaoX: ponto.posicaoX,
          posicaoY: ponto.posicaoY,
          marca: ponto.marca || "",
          lote: ponto.lote || "",
          observacao: ponto.observacao || "",
          cor: ponto.cor || "#B38B49",
        }),
      ),
    };
    setFormulario(formularioEdicao);
    setBaseEvolucao(snapshotEvolucao(formularioEdicao));

    window.scrollTo({
      top:
        0,

      behavior:
        "smooth",
    });
  }

  async function excluirEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser excluídas.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir este rascunho?",
      texto: "Esta ação não poderá ser desfeita.",
      confirmar: "Excluir rascunho",
      perigo: true,
    });

    if (!confirmou) {
      return;
    }

    try {
      setProcessandoId(
        evolucao.id,
      );

      limparAvisos();

      await excluirRascunhoEvolucao(
        evolucao.id,
      );

      if (
        evolucaoEmEdicao ===
        evolucao.id
      ) {
        setFormulario(criarFormularioVazio());
        setBaseEvolucao(snapshotEvolucao(criarFormularioVazio()));

        setEvolucaoEmEdicao(
          null,
        );
      }

      setMensagem(
        "Rascunho excluído com sucesso.",
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroExclusao) {
      console.error(
        erroExclusao,
      );

      setErro(
        extrairMensagemErro(
          erroExclusao,
          "Não foi possível excluir o rascunho.",
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function montarConferenciaBaixa(
    procedimentoId: string,
    quantidadeRealizada: number,
    pontos: PontoAplicacaoFormData[],
  ): Promise<ItemConferenciaBaixa[]> {
    const itens = new Map<string, ItemConferenciaBaixa>();
    try {
      const insumos = await listarInsumosProcedimento(procedimentoId);
      for (const insumo of insumos) {
        const quantidade =
          Number(insumo.quantidadePrevista) * quantidadeRealizada;
        itens.set(insumo.produtoId, {
          produtoId: insumo.produtoId,
          produtoNome: insumo.produto.nome,
          unidade: insumo.produto.unidadeMedida || "un",
          origem: "Ficha de insumos",
          quantidade: String(Math.round(quantidade * 1000) / 1000),
        });
      }
    } catch {
      // Sem ficha legível, a conferência mostra só os pontos; a
      // baixa do backend continua valendo e o resultado é exibido.
    }
    if (ehHarmonizacao) {
      // Pontos são a quantidade real detalhada da mesma aplicação:
      // somam entre si e substituem a prevista da ficha do mesmo
      // produto (ficha 2 + pontos 2 mostra/baixa 2, nunca 4).
      const totalPontos = new Map<string, { quantidade: number; ponto: PontoAplicacaoFormData }>();
      for (const ponto of pontos) {
        if (!ponto.produtoId) continue;
        const quantidade =
          Number(String(ponto.quantidade).replace(",", ".")) || 0;
        const atual = totalPontos.get(ponto.produtoId);
        totalPontos.set(ponto.produtoId, {
          quantidade: (atual?.quantidade ?? 0) + quantidade,
          ponto,
        });
      }
      for (const [produtoId, { quantidade, ponto }] of totalPontos) {
        const daFicha = itens.get(produtoId);
        itens.set(produtoId, {
          produtoId,
          produtoNome: daFicha?.produtoNome || ponto.produtoNome,
          unidade: daFicha?.unidade || ponto.unidade,
          origem: daFicha
            ? "Pontos de aplicação (quantidade real; ficha não soma)"
            : "Pontos de aplicação",
          quantidade: String(Math.round(quantidade * 1000) / 1000),
        });
      }
    }
    return [...itens.values()];
  }

  async function pedirSalvarEFinalizar(evento: FormEvent) {
    evento.preventDefault();
    if (formulario.tipo !== "PROCEDIMENTO" || !formulario.procedimentoId) {
      await salvarEvolucao(evento, true);
      return;
    }
    const itens = await montarConferenciaBaixa(
      formulario.procedimentoId,
      Number(formulario.quantidadeRealizada) || 1,
      formulario.pontosAplicacao ?? [],
    );
    if (itens.length === 0) {
      await salvarEvolucao(evento, true);
      return;
    }
    setConferenciaModo("SALVAR_FINALIZAR");
    setEvolucaoConferenciaId(null);
    setConferenciaBaixa(itens);
  }

  async function confirmarConferenciaBaixa(evento: FormEvent) {
    const ajustes = (conferenciaBaixa ?? []).map((item) => ({
      produtoId: item.produtoId,
      quantidade: Number(String(item.quantidade).replace(",", ".")) || 0,
    }));
    if (conferenciaModo === "SALVAR_FINALIZAR") {
      await salvarEvolucao(evento, true, ajustes);
      return;
    }
    const evolucao = evolucoes.find(
      (item) => item.id === evolucaoConferenciaId,
    );
    if (evolucao) {
      await executarFinalizacao(evolucao, ajustes);
    }
    setConferenciaBaixa(null);
  }

  async function finalizarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser finalizadas.",
      );

      return;
    }

    if (evolucao.tipo === "PROCEDIMENTO" && evolucao.procedimentoId) {
      const itens = await montarConferenciaBaixa(
        evolucao.procedimentoId,
        Number(evolucao.quantidadeRealizada) || 1,
        (evolucao.pontosAplicacao ?? []).map((ponto) => ({
          localId: ponto.id || String(ponto.numero),
          numero: ponto.numero,
          regiao: ponto.regiao || "",
          produtoId: ponto.produtoId || "",
          produtoNome: ponto.produtoNome,
          quantidade: String(ponto.quantidade),
          unidade: ponto.unidade,
          vista: ponto.vista,
          posicaoX: ponto.posicaoX,
          posicaoY: ponto.posicaoY,
          marca: ponto.marca || "",
          lote: ponto.lote || "",
          observacao: ponto.observacao || "",
          cor: ponto.cor,
        })),
      );
      if (itens.length > 0) {
        setConferenciaModo("FINALIZAR_EXISTENTE");
        setEvolucaoConferenciaId(evolucao.id);
        setConferenciaBaixa(itens);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    await executarFinalizacao(evolucao, []);
  }

  async function executarFinalizacao(
    evolucao: EvolucaoClinica,
    ajustesBaixa: Array<{ produtoId: string; quantidade: number }>,
  ) {
    try {
      setProcessandoId(
        evolucao.id,
      );

      limparAvisos();

      const finalizada = await finalizarEvolucaoPaciente(
        evolucao.id,
        ajustesBaixa,
      );
      if (finalizada.baixaEstoque) {
        setResultadoBaixa(finalizada.baixaEstoque);
      }
      setProximoPasso({
        procedimentoId: finalizada.procedimentoId || undefined,
        procedimentoNome: finalizada.procedimento?.nome || undefined,
        valor:
          finalizada.procedimento?.valorPadrao != null
            ? String(finalizada.procedimento.valorPadrao)
            : undefined,
      });

      if (
        evolucaoEmEdicao ===
        evolucao.id
      ) {
        setFormulario(criarFormularioVazio());
        setBaseEvolucao(snapshotEvolucao(criarFormularioVazio()));

        setEvolucaoEmEdicao(
          null,
        );
      }

      setMensagem(
        finalizada.financeiro?.mensagem
          ? `Evolução finalizada e protegida. ${finalizada.financeiro.mensagem}`
          : "Evolução finalizada e protegida.",
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroFinalizacao) {
      console.error(
        erroFinalizacao,
      );
      const dadosErro = axios.isAxiosError(erroFinalizacao)
        ? erroFinalizacao.response?.data
        : null;
      setErro(
        ehConflitoVinculoEvolucao(dadosErro)
          ? `${extrairMensagemErro(erroFinalizacao, "Já existe item aberto compatível.")} Edite o rascunho e vincule ao item de plano/orçamento, ou confirme o lançamento avulso ao salvar, para não duplicar a cobrança.`
          : extrairMensagemErro(
              erroFinalizacao,
              "Não foi possível finalizar a evolução.",
            ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function cancelarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    // Causa raiz (varredura 10): o motivo era pedido com
    // prompt nativo, suprimido no navegador/ambiente da clínica —
    // o clique não abria diálogo, não mostrava mensagem e não
    // devolvia estoque (inerte, clicado 2×). Agora é o diálogo
    // interno único, com o que será revertido, nas duas áreas
    // (este componente é o prontuário da Harmonização e da
    // Odontologia; lista/ficha/histórico são esta mesma tela).
    if (processandoId === evolucao.id) return;
    if (
      evolucao.status !==
        "FINALIZADA" &&
      evolucao.status !==
        "ASSINADA"
    ) {
      setErro(
        evolucao.status === "CANCELADA"
          ? "Esta evolução já está cancelada."
          : "Somente evoluções finalizadas ou assinadas podem ser canceladas. Rascunho pode ser excluído.",
      );
      return;
    }

    // Prévia real do backend (varredura 11): valores que serão
    // revertidos; se a prévia falhar, o diálogo usa os dados da
    // própria evolução e diz o que não veio detalhado.
    const previaCancelamento = await buscarPreviaCancelamentoEvolucao(
      evolucao.id,
    ).catch(() => null);
    const evolucaoComPrevia = previaCancelamento
      ? { ...evolucao, cancelamentoPreview: previaCancelamento }
      : evolucao;

    const motivo = await pedirMotivoInterno({
      titulo: "Cancelar esta evolução?",
      // Valores reais (varredura 11), não texto genérico: produtos/
      // quantidades, conta, produção, repasse e recebido a partir
      // da evolução e da prévia do backend quando houver.
      detalhes: [
        `Registro: ${evolucao.titulo || nomesTipo[evolucao.tipo]} (${nomesStatus[evolucao.status].toLowerCase()}).`,
        ...detalhesCancelamentoEvolucao(evolucaoComPrevia).filter(
          (linha) => !linha.startsWith("Registro:"),
        ),
      ],
      rotuloMotivo: "Motivo do cancelamento",
      confirmar: "Cancelar evolução e reverter",
    });
    if (motivo === null) return;

    try {
      setProcessandoId(evolucao.id);
      limparAvisos();
      const cancelada = await cancelarEvolucaoPaciente(
        evolucao.id,
        motivo,
      );
      // Idempotência visual imediata: some o botão Cancelar e o
      // status vira Cancelada sem esperar a recarga.
      atualizarLista(
        evolucoes.map((item) =>
          item.id === evolucao.id
            ? {
                ...item,
                ...cancelada,
                status: "CANCELADA" as StatusEvolucaoClinica,
                motivoCancelamento:
                  cancelada.motivoCancelamento || motivo,
                canceladaEm:
                  cancelada.canceladaEm || new Date().toISOString(),
              }
            : item,
        ),
      );
      // Painel de pendência/resultado de baixa não fica órfão após
      // cancelar (varredura 11): limpa e recarrega lista + itens
      // vinculáveis (o item volta a ficar aberto, se for o caso).
      setResultadoBaixa(null);
      setConferenciaBaixa(null);
      // Texto fiel (varredura 12): conta do orçamento/plano
      // preservada continua pendente com o item reaberto — a
      // mensagem não diz que tudo foi estornado nesse caso.
      const contasPreservadas =
        (cancelada as { cancelamento?: { contasPreservadas?: unknown[] } })
          .cancelamento?.contasPreservadas ?? [];
      setMensagem(
        contasPreservadas.length > 0
          ? "Evolução cancelada: estoque devolvido e produção revertida. A conta do orçamento/plano NÃO foi cancelada: ela permanece pendente no Financeiro e o item voltou a ficar aberto. O histórico foi preservado."
          : "Evolução cancelada: estoque devolvido e vínculos financeiros/produção estornados conforme o registro. O histórico foi preservado.",
      );
      await carregarEvolucoes(false);
      await carregarItensVinculaveis();
    } catch (erroCancelamento) {
      console.error(erroCancelamento);
      const statusHttp = axios.isAxiosError(erroCancelamento)
        ? erroCancelamento.response?.status
        : undefined;
      const dadosErro = axios.isAxiosError(erroCancelamento)
        ? erroCancelamento.response?.data
        : null;
      setErro(
        mensagemCancelamentoComRecebido(statusHttp, dadosErro) ||
          extrairMensagemErro(
            erroCancelamento,
            "Não foi possível cancelar a evolução. Nada foi revertido; tente novamente.",
          ),
      );
    } finally {
      setProcessandoId(null);
    }
  }

  return (
    <section className="evolucao-v2">
      <header className="evolucao-v2__cabecalho">
        <div>
          <span className="evolucao-v2__rotulo">
            Prontuário eletrônico
          </span>

          <h2>
            Evolução clínica
          </h2>

          <p>
            Histórico clínico de{" "}
            {paciente.nome ||
              "paciente não identificado"}.
          </p>
        </div>

        <button
          type="button"
          className="evolucao-v2__atualizar"
          onClick={() =>
            void carregarEvolucoes()
          }
          disabled={
            carregando
          }
        >
          <FiRefreshCw />

          Atualizar
        </button>
      </header>

      {mensagem && (
        <div role="status" className="evolucao-v2__aviso evolucao-v2__aviso--sucesso">
          <FiCheckCircle />

          <span>
            {mensagem}
          </span>

          <button
            type="button"
            aria-label="Fechar mensagem"
            onClick={() =>
              setMensagem("")
            }
          >
            <FiX />
          </button>
        </div>
      )}

      {erro && (
        <div role="alert" className="evolucao-v2__aviso evolucao-v2__aviso--erro">
          <FiAlertCircle />

          <span>
            {erro}
          </span>

          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() =>
              setErro("")
            }
          >
            <FiX />
          </button>
        </div>
      )}

      <div className="evolucao-v2__layout">
        <section className="evolucao-v2__cartao">
          <div className="evolucao-v2__titulo-secao">
            <div>
              <span>
                {evolucaoEmEdicao
                  ? "Rascunho selecionado"
                  : "Novo registro"}
              </span>

              <h3>
                {evolucaoEmEdicao
                  ? "Editar evolução"
                  : "Nova evolução clínica"}
              </h3>
            </div>

            {evolucaoEmEdicao && (
              <button
                type="button"
                className="evolucao-v2__botao evolucao-v2__botao--secundario"
                onClick={
                  limparFormulario
                }
              >
                <FiX />

                Cancelar edição
              </button>
            )}
          </div>

          <form
            onSubmit={
              salvarEvolucao
            }
          >
            <div className="evolucao-v2__grade">
              <label>
                <span>
                  Data da evolução
                </span>

                <input
                  type="date"
                  required
                  value={
                    formulario.data
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "data",
                      evento.target.value,
                    )
                  }
                />
              </label>

              {formulario.tipo === "PROCEDIMENTO" && <>
                <SeletorProcedimento
                  rotulo="Procedimento realizado *"
                  procedimentoSelecionado={procedimentoSelecionado}
                  nomeInicial={contextoFluxo.procedimentoNome || ""}
                  onSelecionar={(procedimento) => {
                    setProcedimentoSelecionado(procedimento);
                    setFormulario((atual) => ({
                      ...atual,
                      procedimentoId: procedimento?.id || "",
                      titulo:
                        procedimento && !tituloEditadoManualmente
                          ? `${procedimento.nome} — ${paciente.nome || "paciente"}`
                          : atual.titulo,
                    }));
                  }}
                />
                <label>
                  <span>Quantidade realizada *</span>
                  <input type="number" required min="0.001" step="0.001" value={formulario.quantidadeRealizada} onChange={(evento) => alterarCampo("quantidadeRealizada", evento.target.value)} />
                </label>
                {itensCompativeis.length > 0 && (
                  <label>
                    <span>Vincular a item de plano/orçamento</span>
                    <select
                      value={formulario.vinculoItemChave || ""}
                      onChange={(evento) =>
                        setFormulario((atual) => ({
                          ...atual,
                          vinculoItemChave: evento.target.value,
                          confirmarEvolucaoAvulsa: false,
                        }))
                      }
                    >
                      <option value="">
                        Não vincular (lançamento avulso)
                      </option>
                      {itensCompativeis.map((item) => (
                        <option key={item.chave} value={item.chave}>
                          {item.rotulo}
                        </option>
                      ))}
                    </select>
                    <small>
                      Há item aberto deste procedimento para o paciente.
                      Vincular evita cobrança e produção duplicadas.
                    </small>
                  </label>
                )}
              </>}

              <label>
                <span>
                  Tipo de registro
                </span>

                <select
                  value={
                    formulario.tipo
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "tipo",
                      evento.target
                        .value as TipoEvolucaoClinica,
                    )
                  }
                >
                  <option value="AVALIACAO">
                    Avaliação
                  </option>

                  <option value="PROCEDIMENTO">
                    Procedimento
                  </option>

                  <option value="RETORNO">
                    Retorno
                  </option>

                  <option value="INTERCORRENCIA">
                    Intercorrência
                  </option>

                  <option value="OBSERVACAO">
                    Observação
                  </option>
                </select>
              </label>

              {(
                <label>
                  <span>Profissional que realizou {formulario.tipo === "PROCEDIMENTO" ? "*" : ""}</span>
                  <select
                    required={formulario.tipo === "PROCEDIMENTO"}
                    value={formulario.profissionalId || ""}
                    onChange={(evento) =>
                      alterarCampo("profissionalId", evento.target.value)
                    }
                  >
                    <option value="">Selecione o profissional</option>
                    {profissionais.map((profissional) => (
                      <option key={profissional.id} value={profissional.id}>
                        {profissional.nome}
                        {profissional.profissao
                          ? ` — ${formatarRotuloClinica(profissional.profissao)}`
                          : ""}
                        {profissional.semLogin ? " (sem login)" : ""}
                      </option>
                    ))}
                  </select>
                  {profissionais.length === 0 && <AvisoSemProfissionais />}
                </label>
              )}

              <label>
                <span>
                  Título
                </span>

                <input
                  value={
                    formulario.titulo
                  }
                  onChange={(evento) => {
                    setTituloEditadoManualmente(true);
                    alterarCampo(
                      "titulo",
                      evento.target.value,
                    );
                  }}
                  placeholder="Gerado do procedimento — editável"
                />
              </label>

              <label>
                <span>
                  Próximo retorno
                </span>

                <input
                  type="date"
                  value={
                    formulario.proximoRetorno
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "proximoRetorno",
                      evento.target.value,
                    )
                  }
                />
              </label>
            </div>

            <label className="evolucao-v2__campo-completo">
              <span>
                Descrição clínica *
              </span>

              <textarea
                required
                rows={6}
                value={
                  formulario.descricao
                }
                onChange={(evento) =>
                  alterarCampo(
                    "descricao",
                    evento.target.value,
                  )
                }
                placeholder="Descreva a avaliação, o procedimento, a evolução apresentada e as condutas adotadas."
              />
            </label>

            <div className="evolucao-v2__grade">
              <label>
                <span>
                  Produtos utilizados
                </span>

                <textarea
                  rows={4}
                  value={
                    formulario.produtosUtilizados
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "produtosUtilizados",
                      evento.target.value,
                    )
                  }
                  placeholder={exemplosPorArea.produtosUtilizadosEvolucao(areaAtiva)}
                />
              </label>

              <label>
                <span>
                  Referências das fotos
                </span>

                <textarea
                  rows={4}
                  value={
                    formulario.fotos
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "fotos",
                      evento.target.value,
                    )
                  }
                  placeholder="Informe as referências ou URLs das fotos."
                />
              </label>
            </div>

            <label className="evolucao-v2__campo-completo">
              <span>
                Observações adicionais
              </span>

              <textarea
                rows={4}
                value={
                  formulario.observacoes
                }
                onChange={(evento) =>
                  alterarCampo(
                    "observacoes",
                    evento.target.value,
                  )
                }
              />
            </label>

            {ehHarmonizacao && formulario.tipo === "PROCEDIMENTO" && (
              <MapaPontosEvolucao
                pontos={formulario.pontosAplicacao ?? []}
                onChange={(pontos) =>
                  alterarCampo("pontosAplicacao", pontos)
                }
              />
            )}

            <div className="evolucao-v2__seguranca">
              <FiShield />

              <span>
                Depois de finalizado, o registro fica protegido e não pode ser alterado.
              </span>
            </div>

            <div className="evolucao-v2__acoes-formulario">
              <button
                type="button"
                className="evolucao-v2__botao evolucao-v2__botao--secundario"
                onClick={
                  limparFormulario
                }
                disabled={
                  salvando
                }
              >
                Limpar
              </button>

              <button
                type="submit"
                className="evolucao-v2__botao evolucao-v2__botao--principal"
                disabled={
                  salvando
                }
              >
                <FiSave />

                {salvando
                  ? "Salvando..."
                  : evolucaoEmEdicao
                    ? "Atualizar rascunho"
                    : "Salvar rascunho"}
              </button>

              <button
                type="button"
                className="evolucao-v2__botao evolucao-v2__botao--principal"
                disabled={salvando}
                onClick={(evento) =>
                  void pedirSalvarEFinalizar(
                    evento as unknown as FormEvent,
                  )
                }
              >
                <FiLock />
                Salvar e finalizar
              </button>
            </div>
          </form>

          {conferenciaBaixa && (
            <section
              className="fluxo-conferencia"
              aria-label="Conferência da baixa de estoque"
            >
              <h4>Conferência da baixa de estoque</h4>
              <p>
                Confira o que será baixado ao finalizar (ficha de insumos
                {ehHarmonizacao ? " + pontos de aplicação" : ""}). Ajuste as
                quantidades se necessário — zero significa não baixar o item.
                {conferenciaBaixa.length === 0 &&
                  " Nenhum produto na ficha de insumos deste procedimento: nenhuma baixa automática será feita. Cadastre a ficha em Procedimentos para baixar estoque."}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Origem</th>
                    <th>Quantidade a baixar</th>
                  </tr>
                </thead>
                <tbody>
                  {conferenciaBaixa.map((item) => (
                    <tr key={item.produtoId}>
                      <td>{item.produtoNome}</td>
                      <td>{item.origem}</td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.001"
                          aria-label={`Quantidade de ${item.produtoNome}`}
                          value={item.quantidade}
                          onChange={(evento) =>
                            setConferenciaBaixa((atual) =>
                              (atual ?? []).map((linha) =>
                                linha.produtoId === item.produtoId
                                  ? { ...linha, quantidade: evento.target.value }
                                  : linha,
                              ),
                            )
                          }
                        />{" "}
                        {item.unidade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="evolucao-v2__acoes-formulario">
                <button
                  type="button"
                  className="evolucao-v2__botao evolucao-v2__botao--secundario"
                  onClick={() => setConferenciaBaixa(null)}
                  disabled={salvando}
                >
                  Voltar e revisar
                </button>
                <button
                  type="button"
                  className="evolucao-v2__botao evolucao-v2__botao--principal"
                  disabled={salvando || Boolean(processandoId)}
                  onClick={(evento) =>
                    void confirmarConferenciaBaixa(
                      evento as unknown as FormEvent,
                    )
                  }
                >
                  Confirmar baixa e finalizar
                </button>
              </div>
            </section>
          )}

          {resultadoBaixa && (
            <section
              className={`fluxo-resultado-baixa${resultadoBaixa.pendencias.length ? " fluxo-resultado-baixa--pendencia" : ""}`}
              aria-label="Resultado da baixa de estoque"
            >
              <strong>
                {resultadoBaixa.idempotente
                  ? "Baixa já registrada anteriormente (sem baixar de novo)."
                  : resultadoBaixa.movimentacoes > 0
                    ? `Baixa de estoque realizada (${resultadoBaixa.movimentacoes} ${resultadoBaixa.movimentacoes === 1 ? "movimentação" : "movimentações"}).`
                    : "Finalizada sem movimentação de estoque."}
              </strong>
              {resultadoBaixa.transferencias.length > 0 && (
                <ul>
                  {resultadoBaixa.transferencias.map((transferencia, indice) => (
                    <li key={indice}>
                      Transferência entre áreas registrada:{" "}
                      {transferencia.produtoNome} — {transferencia.quantidade}{" "}
                      de {transferencia.areaOrigem === "ODONTOLOGIA" ? "Odontologia" : "Harmonização"} para{" "}
                      {transferencia.areaDestino === "ODONTOLOGIA" ? "Odontologia" : "Harmonização"}.
                    </li>
                  ))}
                </ul>
              )}
              {resultadoBaixa.pendencias.length > 0 && (
                <>
                  <div>Pendências de estoque (baixa parcial ou não realizada):</div>
                  <ul>
                    {resultadoBaixa.pendencias.map((pendencia, indice) => (
                      <li key={indice}>
                        {pendencia.produtoNome}: faltam{" "}
                        {pendencia.quantidadeFaltante} de{" "}
                        {pendencia.quantidadeNecessaria} — {pendencia.motivo}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {proximoPasso && (
            <ProximoPasso
              titulo="Próximo passo"
              descricao="Evolução registrada. Monte o orçamento já pré-preenchido com o procedimento realizado."
              acoes={[
                {
                  rotulo: "Criar orçamento",
                  principal: true,
                  href: urlOrcamentoPaciente(identificadorPublicoPaciente(paciente), {
                    pacienteNome: paciente.nome || undefined,
                    procedimentoId: proximoPasso.procedimentoId,
                    procedimentoNome: proximoPasso.procedimentoNome,
                    valor: proximoPasso.valor,
                    data: formulario.data || undefined,
                  }),
                },
              ]}
            />
          )}
        </section>

        <aside className="evolucao-v2__cartao">
          <div className="evolucao-v2__titulo-secao">
            <div>
              <span>
                Histórico
              </span>

              <h3>
                Evoluções clínicas
              </h3>
            </div>

            <strong className="evolucao-v2__contador">
              {evolucoes.length}
            </strong>
          </div>

          {carregando ? (
            <div className="evolucao-v2__vazio">
              <FiRefreshCw />

              <strong>
                Carregando prontuário...
              </strong>
            </div>
          ) : evolucoes.length === 0 ? (
            <div className="evolucao-v2__vazio">
              <FiFileText />

              <strong>
                Nenhuma evolução cadastrada
              </strong>

              <span>
                O primeiro registro clínico aparecerá aqui.
              </span>
            </div>
          ) : (
            <div className="evolucao-v2__historico">
              {evolucoes.map(
                (
                  evolucao,
                ) => {
                  const rascunho =
                    evolucao.status ===
                    "RASCUNHO";

                  const podeCancelar =
                    evolucao.status ===
                      "FINALIZADA" ||
                    evolucao.status ===
                      "ASSINADA";

                  const processando =
                    processandoId ===
                    evolucao.id;

                  return (
                    <article
                      className={[
                        "evolucao-v2__registro",
                        `evolucao-v2__registro--${evolucao.status.toLowerCase()}`,
                      ].join(
                        " ",
                      )}
                      key={
                        evolucao.id
                      }
                    >
                      <div className="evolucao-v2__registro-topo">
                        <div>
                          <span className="evolucao-v2__tipo">
                            {
                              nomesTipo[
                                evolucao.tipo
                              ]
                            }
                          </span>

                          <h4>
                            {evolucao.titulo ||
                              nomesTipo[
                                evolucao.tipo
                              ]}
                          </h4>
                        </div>

                        <span
                          className={`evolucao-v2__status evolucao-v2__status--${evolucao.status.toLowerCase()}`}
                        >
                          {evolucao.status ===
                            "RASCUNHO" && (
                            <FiClock />
                          )}

                          {evolucao.status ===
                            "FINALIZADA" && (
                            <FiLock />
                          )}

                          {evolucao.status ===
                            "ASSINADA" && (
                            <FiShield />
                          )}

                          {evolucao.status ===
                            "CANCELADA" && (
                            <FiSlash />
                          )}

                          {
                            nomesStatus[
                              evolucao.status
                            ]
                          }
                        </span>
                      </div>

                      <div className="evolucao-v2__metadados">
                        <span>
                          <FiCalendar />

                          {formatarData(
                            evolucao.data,
                          )}
                        </span>

                        {evolucao.profissionalNome && (
                          <span>
                            Profissional:{" "}
                            {
                              evolucao.profissionalNome
                            }
                          </span>
                        )}
                      </div>

                      <p className="evolucao-v2__descricao">
                        {evolucao.descricao}
                      </p>

                      {evolucao.procedimento && (
                        <div className="evolucao-v2__detalhe">
                          <span>Procedimento realizado</span>
                          <strong>{evolucao.procedimento.nome}</strong>
                        </div>
                      )}

                      {(evolucao.totalPontosPorProduto?.length ?? 0) > 0 && (
                        <div className="evolucao-v2__detalhe">
                          <span>Pontos de aplicação (total)</span>
                          <strong>
                            {evolucao.totalPontosPorProduto
                              ?.map(
                                (total) =>
                                  `${total.produtoNome}: ${total.quantidadeTotal} ${total.unidade}`,
                              )
                              .join(" • ")}
                          </strong>
                        </div>
                      )}

                      {evolucao.produtosUtilizados && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Produtos utilizados
                          </span>

                          <strong>
                            {
                              evolucao.produtosUtilizados
                            }
                          </strong>
                        </div>
                      )}

                      {limparTextoInterno(evolucao.observacoes) && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Observações
                          </span>

                          <strong>
                            {limparTextoInterno(evolucao.observacoes)}
                          </strong>
                        </div>
                      )}

                      {evolucao.proximoRetorno && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Próximo retorno
                          </span>

                          <strong>
                            {formatarData(
                              evolucao.proximoRetorno,
                            )}
                          </strong>
                        </div>
                      )}

                      {(evolucao.status ===
                        "FINALIZADA" ||
                        evolucao.status ===
                          "ASSINADA") && (
                        <div className="evolucao-v2__integridade">
                          <FiShield />

                          <div>
                            <strong>
                              Registro protegido
                            </strong>

                            <span>
                              Finalizado em{" "}
                              {formatarDataHora(
                                evolucao.finalizadaEm,
                              )}
                            </span>

                          </div>
                        </div>
                      )}

                      {evolucao.status ===
                        "CANCELADA" && (
                        <div className="evolucao-v2__cancelamento">
                          <FiAlertCircle />

                          <div>
                            <strong>
                              Registro cancelado
                            </strong>

                            <span>
                              {evolucao.motivoCancelamento ||
                                "Motivo não informado"}
                            </span>

                            <small>
                              {formatarDataHora(
                                evolucao.canceladaEm,
                              )}
                            </small>
                          </div>
                        </div>
                      )}

                      <div className="evolucao-v2__acoes-registro">
                        {rascunho && (
                          <button
                            type="button"
                            onClick={() =>
                              editarEvolucao(
                                evolucao,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiEdit2 />

                            Editar
                          </button>
                        )}

                        {rascunho && (
                          <button
                            type="button"
                            onClick={() =>
                              void finalizarEvolucao(
                                evolucao,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiLock />

                            Finalizar
                          </button>
                        )}

                        {rascunho && (
                          <button
                            type="button"
                            className="evolucao-v2__acao-perigo"
                            onClick={() =>
                              void excluirEvolucao(
                                evolucao,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiTrash2 />

                            Excluir
                          </button>
                        )}

                        {(evolucao.status ===
                          "FINALIZADA" ||
                          evolucao.status ===
                            "ASSINADA") && (
                          <AcoesPdfEvolucao
                            evolucao={
                              evolucao
                            }
                            paciente={
                              paciente
                            }
                            desabilitado={
                              processando
                            }
                            onAtualizar={
                              async () => {
                                await carregarEvolucoes();
                              }
                            }
                            onMensagem={(
                              texto,
                            ) => {
                              setErro(
                                "",
                              );

                              setMensagem(
                                texto,
                              );
                            }}
                            onErro={(
                              texto,
                            ) => {
                              setMensagem(
                                "",
                              );

                              setErro(
                                texto,
                              );
                            }}
                          />
                        )}
                        {podeCancelar && (
                          <button
                            type="button"
                            className="evolucao-v2__acao-perigo"
                            onClick={() =>
                              void cancelarEvolucao(
                                evolucao,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiSlash />

                            Cancelar
                          </button>
                        )}
                      </div>

                      {processando && (
                        <span className="evolucao-v2__processando">
                          Processando...
                        </span>
                      )}
                    </article>
                  );
                },
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

export default ProntuarioPaciente;
