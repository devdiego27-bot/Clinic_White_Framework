import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  FiCheckCircle,
  FiClipboard,
  FiDownload,
  FiLoader,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiTrash2,
} from "react-icons/fi";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../../../services/tenant-contexto";

import {
  adicionarItemPlanoTratamentoPaciente,
  atualizarItemPlanoTratamentoPaciente,
  atualizarPlanoTratamentoPaciente,
  buscarPlanoTratamentoPaciente,
  cancelarConclusaoItemPlanoTratamentoPaciente,
  concluirPlanoTratamentoPaciente,  criarPlanoTratamentoPaciente,
  listarOpcoesPlanoTratamentoPaciente,
  listarPlanosTratamentoPaciente,
  removerItemPlanoTratamentoPaciente,
} from "../../../services/plano-tratamento-odontologico";

import type {
  PlanoTratamentoOdontologico,
  PlanoTratamentoOpcoes,
  PrioridadePlanoTratamentoOdontologico,
  StatusItemPlanoTratamentoOdontologico,
  StatusPlanoTratamentoOdontologico,
  ValorMonetario,
} from "../../../types/plano-tratamento-odontologico";

import type {
  FaceDentaria,
} from "../../../types/odontologia";

import {
  baixarBlobPlanoTratamentoOdontologico,
  criarNomeArquivoPlanoTratamentoOdontologico,
  gerarPdfPlanoTratamentoOdontologico,
} from "./gerar-pdf-plano-tratamento-odontologico";

import AceitePlanoTratamentoOdontologico from "./AceitePlanoTratamentoOdontologico";
import MensagemAcao from "../../../components/MensagemAcao";
import AssinaturaPlanoTratamentoOdontologico from "./AssinaturaPlanoTratamentoOdontologico";

import FechamentoProcedimentosFinanceiro from "../FinanceiroPaciente/FechamentoProcedimentos";

import {
  confirmarInterno,
  pedirMotivoInterno,
} from "../../../utils/dialogo-interno";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  normalizarTextoCampoMoeda,
  paraCentavos,
  textoInputMoedaPtBr,
  totalItemCentavos,
} from "../../../utils/moeda-centavos";
import { useAlteracoesNaoSalvas } from "../../../utils/use-alteracoes-nao-salvas";
import { obterProfissionalPadraoId } from "../../../utils/profissional-padrao";
import AvisoSemProfissionais from "../../../components/AvisoSemProfissionais";
import "./plano-tratamento-odontologico.css";

interface PlanoTratamentoOdontologicoProps {
  pacienteId: string;
  pacienteNome?: string | null;
}

/*
 * FLUXO_FINANCEIRO_AO_CONCLUIR_PLANO
 *
 * Guarda o plano e o profissional enquanto os procedimentos
 * passam pelo fechamento financeiro antes da conclusao clinica.
 */
interface FluxoFinanceiroConclusaoPlano {
  plano: PlanoTratamentoOdontologico;
  profissionalResponsavelId: string;
}

interface FormularioPlano {
  titulo: string;
  status: StatusPlanoTratamentoOdontologico;
  profissionalResponsavelId: string;
  dataPlano: string;
  validadeAte: string;
  descricao: string;
  objetivoClinico: string;
  desconto: string;
  acrescimo: string;
  observacoes: string;
}

interface FormularioItem {
  procedimentoId: string;
  odontogramaId: string;
  denteId: string;
  faceDentaria: FaceDentaria | "";
  quantidade: string;
  valorUnitario: string;
  desconto: string;
  acrescimo: string;
  prioridade: PrioridadePlanoTratamentoOdontologico;
  dataPrevista: string;
  descricao: string;
  observacoes: string;
}

const nomesStatusPlano:
  Record<
    StatusPlanoTratamentoOdontologico,
    string
  > = {
    RASCUNHO:
      "Rascunho",

    EM_ANALISE:
      "Em análise",

    APROVADO:
      "Aprovado",

    EM_EXECUCAO:
      "Em execução",

    CONCLUIDO:
      "Concluído",

    RECUSADO:
      "Recusado",

    CANCELADO:
      "Cancelado",
  };

const nomesStatusItem:
  Record<
    StatusItemPlanoTratamentoOdontologico,
    string
  > = {
    PLANEJADO:
      "Planejado",

    AUTORIZADO:
      "Autorizado",

    AGENDADO:
      "Agendado",

    EM_ANDAMENTO:
      "Em andamento",

    CONCLUIDO:
      "Concluído",

    CANCELADO:
      "Cancelado",
  };

const nomesPrioridade:
  Record<
    PrioridadePlanoTratamentoOdontologico,
    string
  > = {
    BAIXA:
      "Baixa",

    NORMAL:
      "Normal",

    ALTA:
      "Alta",

    URGENTE:
      "Urgente",
  };

const nomesFaces:
  Record<
    FaceDentaria,
    string
  > = {
    VESTIBULAR:
      "Vestibular",

    LINGUAL:
      "Lingual",

    PALATINA:
      "Palatina",

    MESIAL:
      "Mesial",

    DISTAL:
      "Distal",

    OCLUSAL:
      "Oclusal",

    INCISAL:
      "Incisal",

    CERVICAL:
      "Cervical",

    RAIZ:
      "Raiz",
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

function adicionarDias(
  data: string,
  quantidade: number,
) {
  const dataBase =
    new Date(
      `${data}T12:00:00`,
    );

  dataBase.setDate(
    dataBase.getDate() +
    quantidade,
  );

  return dataBase
    .toISOString()
    .slice(
      0,
      10,
    );
}

function formularioPlanoVazio(
  profissionalResponsavelId = "",
): FormularioPlano {
  const dataAtual =
    obterDataAtual();

  return {
    titulo:
      "Plano de tratamento odontológico",

    status:
      "RASCUNHO",

    profissionalResponsavelId,

    dataPlano:
      dataAtual,

    validadeAte:
      adicionarDias(
        dataAtual,
        30,
      ),

    descricao:
      "",

    objetivoClinico:
      "",

    desconto:
      "0",

    acrescimo:
      "0",

    observacoes:
      "",
  };
}

function formularioItemVazio():
  FormularioItem {
  return {
    procedimentoId:
      "",

    odontogramaId:
      "",

    denteId:
      "",

    faceDentaria:
      "",

    quantidade:
      "1",

    valorUnitario:
      "",

    desconto:
      "0",

    acrescimo:
      "0",

    prioridade:
      "NORMAL",

    dataPrevista:
      "",

    descricao:
      "",

    observacoes:
      "",
  };
}

function converterNumero(
  valor: string,
) {
  const bruto = valor.trim();
  const normalizado = bruto.includes(",")
    ? bruto.replace(/\./g, "").replace(",", ".")
    : bruto;

  const numero =
    Number(
      normalizado,
    );

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    return 0;
  }

  return numero;
}

function formatarMoeda(
  valor:
    | ValorMonetario
    | null
    | undefined,
) {
  // Exibição em centavos exatos (varredura 10): sem float drift.
  return formatarCentavos(paraCentavos(valor) ?? 0);
}

// Dinheiro do formulário -> número de 2 casas derivado dos
// centavos digitados (o que a tela mostra é o que o backend grava).
function converterMoedaFormulario(valor: string): number {
  return centavosParaNumero(centavosOuZero(valor));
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

  const valor =
    new Date(
      data.length ===
        10
        ? `${data}T12:00:00`
        : data,
    );

  if (
    Number.isNaN(
      valor.getTime(),
    )
  ) {
    return data;
  }

  return valor.toLocaleDateString(
    "pt-BR",
    { timeZone: "UTC" },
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
    const mensagem =
      error.response
        ?.data
        ?.erro;

    if (
      typeof mensagem ===
        "string" &&
      mensagem.trim()
    ) {
      return mensagem;
    }
  }

  if (
    error instanceof
    Error
  ) {
    return error.message;
  }

  return "Não foi possível concluir a operação.";
}

function obterClasseStatus(
  status: string,
) {
  return (
    "plano-tratamento-status " +
    `plano-tratamento-status--${
      status
        .toLowerCase()
        .replace(
          /_/g,
          "-",
        )
    }`
  );
}

function preencherFormularioPlano(
  plano: PlanoTratamentoOdontologico,
): FormularioPlano {
  return {
    titulo:
      plano.titulo ??
      "",

    status:
      plano.status,

    profissionalResponsavelId:
      plano.profissionalResponsavelId ??
      "",

    dataPlano:
      plano.dataPlano
        .slice(
          0,
          10,
        ),

    validadeAte:
      plano.validadeAte
        ?.slice(
          0,
          10,
        ) ??
      "",

    descricao:
      plano.descricao ??
      "",

    objetivoClinico:
      plano.objetivoClinico ??
      "",

    desconto: textoInputMoedaPtBr(plano.desconto, { zero: true }),

    acrescimo: textoInputMoedaPtBr(plano.acrescimo, { zero: true }),

    observacoes:
      plano.observacoes ??
      "",
  };
}

function PlanoTratamentoOdontologicoView({
  pacienteId,
}: PlanoTratamentoOdontologicoProps) {
  const {
    usuario,
    contextoTenant,
  } =
    useAuth();

  const [
    planos,
    setPlanos,
  ] =
    useState<
      PlanoTratamentoOdontologico[]
    >(
      [],
    );

  const [
    planoSelecionado,
    setPlanoSelecionado,
  ] =
    useState<
      PlanoTratamentoOdontologico |
      null
    >(
      null,
    );

  const [
    opcoes,
    setOpcoes,
  ] =
    useState<
      PlanoTratamentoOpcoes |
      null
    >(
      null,
    );

  const [
    formularioPlano,
    setFormularioPlano,
  ] =
    useState<FormularioPlano>(
      formularioPlanoVazio(),
    );

  const [
    formularioItem,
    setFormularioItem,
  ] =
    useState<FormularioItem>(
      formularioItemVazio(),
    );

  const [
    modoNovoPlano,
    setModoNovoPlano,
  ] =
    useState(
      false,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    operacao,
    setOperacao,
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

  const [
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );

  const [
    fluxoFinanceiroConclusao,
    setFluxoFinanceiroConclusao,
  ] =
    useState<
      FluxoFinanceiroConclusaoPlano |
      null
    >(
      null,
    );

  /*
   * AUTO_PREENCHIMENTO_PROFISSIONAL_PLANO
   *
   * Para um usuario com perfil PROFISSIONAL, o proprio usuario
   * autenticado e usado como responsavel inicial do novo plano,
   * desde que ele esteja entre os profissionais habilitados
   * para Odontologia.
   *
   * O select permanece editavel e pode ser trocado antes
   * de salvar o plano.
   */
  function obterProfissionalPadraoNovoPlano(
    opcoesDisponiveis: PlanoTratamentoOpcoes | null,
  ) {
    return obterProfissionalPadraoId(
      opcoesDisponiveis?.profissionais ?? [],
      usuario?.id,
      "ODONTOLOGIA",
    );
  }

  // Odontograma mais recente pré-selecionado: dente/face habilitados
  // sem exigir caçar o odontograma antes (continua trocável).
  useEffect(() => {
    const odontogramas = opcoes?.odontogramas ?? [];
    if (!odontogramas.length) return;
    setFormularioItem((atual) => {
      if (atual.odontogramaId) return atual;
      const recente = [...odontogramas].sort(
        (a, b) =>
          b.versao - a.versao ||
          new Date(b.dataAvaliacao || 0).getTime() -
            new Date(a.dataAvaliacao || 0).getTime(),
      )[0];
      return recente ? { ...atual, odontogramaId: recente.id } : atual;
    });
  }, [opcoes]);

  const odontogramaSelecionado =
    useMemo(
      () =>
        opcoes
          ?.odontogramas
          .find(
            (
              odontograma,
            ) =>
              odontograma.id ===
              formularioItem
                .odontogramaId,
          ) ??
        null,
      [
        opcoes,
        formularioItem
          .odontogramaId,
      ],
    );

  const denteSelecionado =
    useMemo(
      () =>
        odontogramaSelecionado
          ?.dentes
          .find(
            (
              dente,
            ) =>
              dente.id ===
              formularioItem
                .denteId,
          ) ??
        null,
      [
        odontogramaSelecionado,
        formularioItem
          .denteId,
      ],
    );

  const quantidadeItensConcluidos =
    useMemo(
      () =>
        planoSelecionado
          ?.itens
          .filter(
            (
              item,
            ) =>
              item.status ===
              "CONCLUIDO",
          )
          .length ??
        0,
      [
        planoSelecionado,
      ],
    );

  function atualizarPlanoLocal(
    planoAtualizado:
      PlanoTratamentoOdontologico,
  ) {
    setPlanoSelecionado(
      planoAtualizado,
    );

    setPlanos(
      (
        listaAtual,
      ) =>
        listaAtual.map(
          (
            plano,
          ) =>
            plano.id ===
            planoAtualizado.id
              ? planoAtualizado
              : plano,
        ),
    );

    setFormularioPlano(
      preencherFormularioPlano(
        planoAtualizado,
      ),
    );
  }

  // Alterações não salvas (varredura 9): "Novo plano", trocar de
  // plano ou Atualizar apagavam o preenchido sem aviso. Compara o
  // formulário com o plano carregado (ou com o formulário novo
  // vazio) e o item em digitação.
  function formularioPlanoAlterado() {
    const base = planoSelecionado
      ? preencherFormularioPlano(planoSelecionado)
      : formularioPlanoVazio(
          obterProfissionalPadraoNovoPlano(opcoes),
        );
    const planoAlterado = (
      Object.keys(base) as Array<keyof FormularioPlano>
    ).some((campo) => formularioPlano[campo] !== base[campo]);
    const itemAlterado = Boolean(
      formularioItem.procedimentoId ||
        formularioItem.descricao.trim() ||
        formularioItem.observacoes.trim() ||
        formularioItem.denteId,
    );
    return planoAlterado || itemAlterado;
  }

  async function confirmarDescartarAlteracoes() {
    if (!formularioPlanoAlterado()) {
      return true;
    }
    return confirmarInterno({
      titulo: "Descartar alterações não salvas?",
      texto:
        "Você preencheu campos do plano que ainda não foram salvos. Continuar apaga esse preenchimento.",
      confirmar: "Descartar e continuar",
      cancelar: "Voltar e salvar",
      perigo: true,
    });
  }

  useAlteracoesNaoSalvas(formularioPlanoAlterado());

  async function carregarPlano(
    planoId: string,
  ) {
    if (!(await confirmarDescartarAlteracoes())) {
      return;
    }
    try {
      setOperacao(
        "carregar-plano",
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const plano =
        await buscarPlanoTratamentoPaciente(
          pacienteId,
          planoId,
        );

      setPlanoSelecionado(
        plano,
      );

      setFormularioPlano(
        preencherFormularioPlano(
          plano,
        ),
      );

      setFormularioItem(
        formularioItemVazio(),
      );

      setModoNovoPlano(
        false,
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  async function cancelarConclusaoItem(
    itemId: string,
    procedimentoNome: string,
  ) {
    const motivo = await pedirMotivoInterno({
      titulo: "Cancelar a conclusão deste procedimento?",
      detalhes: [
        `Procedimento: ${procedimentoNome}.`,
        "O consumo de estoque deste procedimento será estornado.",
      ],
      rotuloMotivo: "Motivo do cancelamento da conclusão",
      confirmar: "Cancelar conclusão e estornar",
    });

    if (!motivo) {
      return;
    }

    if (!planoSelecionado) {
      return;
    }

    try {
      setOperacao(
        `cancelar-conclusao-${itemId}`,
      );
      setErro("");
      setSucesso("");

      await cancelarConclusaoItemPlanoTratamentoPaciente(
        pacienteId,
        planoSelecionado.id,
        itemId,
        motivo,
      );

      const planoAtualizado =
        await buscarPlanoTratamentoPaciente(
          pacienteId,
          planoSelecionado.id,
        );

      atualizarPlanoLocal(
        planoAtualizado,
      );
      setSucesso(
        "Conclusão cancelada e consumo de estoque estornado com sucesso.",
      );
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setOperacao("");
    }
  }

  async function carregarBase(
    confirmarDescartar = false,
  ) {
    if (
      confirmarDescartar &&
      !(await confirmarDescartarAlteracoes())
    ) {
      return;
    }
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const [
        listaPlanos,
        opcoesCarregadas,
      ] =
        await Promise.all([
          listarPlanosTratamentoPaciente(
            pacienteId,
          ),

          listarOpcoesPlanoTratamentoPaciente(
            pacienteId,
          ),
        ]);

      setPlanos(
        listaPlanos,
      );

      setOpcoes(
        opcoesCarregadas,
      );

      if (
        listaPlanos.length >
        0
      ) {
        const primeiroPlano =
          await buscarPlanoTratamentoPaciente(
            pacienteId,
            listaPlanos[
              0
            ].id,
          );

        setPlanoSelecionado(
          primeiroPlano,
        );

        setFormularioPlano(
          preencherFormularioPlano(
            primeiroPlano,
          ),
        );

        setModoNovoPlano(
          false,
        );
      }
      else {
        setPlanoSelecionado(
          null,
        );

        setFormularioPlano(
          formularioPlanoVazio(
            obterProfissionalPadraoNovoPlano(
              opcoesCarregadas,
            ),
          ),
        );

        setModoNovoPlano(
          true,
        );
      }
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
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
      void carregarBase();
    },
    [
      pacienteId,
    ],
  );

  async function iniciarNovoPlano() {
    if (!(await confirmarDescartarAlteracoes())) {
      return;
    }

    // Novo plano nasce limpo (varredura 15): nada do plano
    // anterior vaza para a tela — nem aceite/assinatura (seções
    // guardadas por !modoNovoPlano abaixo), nem mensagem de
    // aceite registrado, nem fluxo financeiro de conclusão.
    setFluxoFinanceiroConclusao(
      null,
    );

    setPlanoSelecionado(
      null,
    );

    setFormularioPlano(
      formularioPlanoVazio(
        obterProfissionalPadraoNovoPlano(
          opcoes,
        ),
      ),
    );

    setFormularioItem(
      formularioItemVazio(),
    );

    setModoNovoPlano(
      true,
    );

    setErro(
      "",
    );

    setSucesso(
      "",
    );
  }

  function cancelarNovoPlano() {
    if (
      planos.length ===
      0
    ) {
      return;
    }

    void carregarPlano(
      planos[
        0
      ].id,
    );
  }

  async function salvarPlano(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !formularioPlano
        .titulo
        .trim()
    ) {
      setErro(
        "Informe o título do plano de tratamento.",
      );

      return;
    }

    // Desconto maior que o subtotal (varredura 10): aviso claro
    // antes de salvar, em centavos — nunca total negativo/quebrado.
    if (planoSelecionado && planoSelecionado.itens.length > 0) {
      const subtotalCentavos = planoSelecionado.itens.reduce(
        (soma, item) => soma + (paraCentavos(item.valorTotal) ?? 0),
        0,
      );
      const descontoCentavos = centavosOuZero(formularioPlano.desconto);
      const acrescimoCentavos = centavosOuZero(formularioPlano.acrescimo);
      if (descontoCentavos > subtotalCentavos + acrescimoCentavos) {
        setErro(
          `O desconto de ${formatarCentavos(descontoCentavos)} é maior que o subtotal dos itens (${formatarCentavos(subtotalCentavos)}). Reduza o desconto para salvar.`,
        );
        return;
      }
    }
    if (
      centavosOuZero(formularioPlano.desconto) < 0 ||
      centavosOuZero(formularioPlano.acrescimo) < 0
    ) {
      setErro("Desconto e acréscimo não podem ser negativos.");
      return;
    }

    try {
      setOperacao(
        "salvar-plano",
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      if (
        modoNovoPlano
      ) {
        const novoPlano =
          await criarPlanoTratamentoPaciente(
            pacienteId,
            {
              titulo:
                formularioPlano
                  .titulo
                  .trim(),

              status:
                formularioPlano
                  .status,

              profissionalResponsavelId:
                formularioPlano
                  .profissionalResponsavelId ||
                null,

              dataPlano:
                formularioPlano
                  .dataPlano,

              validadeAte:
                formularioPlano
                  .validadeAte ||
                null,

              descricao:
                formularioPlano
                  .descricao
                  .trim(),

              objetivoClinico:
                formularioPlano
                  .objetivoClinico
                  .trim(),

              desconto:
                converterMoedaFormulario(
                  formularioPlano
                    .desconto,
                ),

              acrescimo:
                converterMoedaFormulario(
                  formularioPlano
                    .acrescimo,
                ),

              observacoes:
                formularioPlano
                  .observacoes
                  .trim(),
            },
          );

        const listaAtualizada =
          await listarPlanosTratamentoPaciente(
            pacienteId,
          );

        setPlanos(
          listaAtualizada,
        );

        setPlanoSelecionado(
          novoPlano,
        );

        setFormularioPlano(
          preencherFormularioPlano(
            novoPlano,
          ),
        );

        setModoNovoPlano(
          false,
        );

        setSucesso(
          "Plano de tratamento criado com sucesso.",
        );

        return;
      }

      if (
        !planoSelecionado
      ) {
        // Nunca falhar em silêncio (varredura 9): sem plano
        // carregado, "Salvar alterações" avisa em vez de parecer
        // que salvou.
        setErro(
          "Nenhum plano está carregado para salvar. Clique em Atualizar ou em Novo plano e tente novamente.",
        );

        return;
      }

      if (planoSelecionado.aceitePacienteEm) {
        const base = preencherFormularioPlano(planoSelecionado);
        const estruturalAlterado = (
          Object.keys(base) as Array<keyof FormularioPlano>
        ).some(
          (campo) =>
            campo !== "status" &&
            formularioPlano[campo] !== base[campo],
        );
        if (estruturalAlterado) {
          setErro(
            "Plano já aceito pelo paciente: só o status pode ser alterado. As alterações nos demais campos NÃO foram salvas — crie um novo plano para mudanças estruturais.",
          );

          return;
        }
      }

      const dadosAtualizacao =
        planoSelecionado
          .aceitePacienteEm
          ? {
              status:
                formularioPlano
                  .status,
            }
          : {
              titulo:
                formularioPlano
                  .titulo
                  .trim() ||
                null,

              status:
                formularioPlano
                  .status,

              profissionalResponsavelId:
                formularioPlano
                  .profissionalResponsavelId ||
                null,

              dataPlano:
                formularioPlano
                  .dataPlano,

              validadeAte:
                formularioPlano
                  .validadeAte ||
                null,

              descricao:
                formularioPlano
                  .descricao
                  .trim() ||
                null,

              objetivoClinico:
                formularioPlano
                  .objetivoClinico
                  .trim() ||
                null,

              desconto:
                converterMoedaFormulario(
                  formularioPlano
                    .desconto,
                ),

              acrescimo:
                converterMoedaFormulario(
                  formularioPlano
                    .acrescimo,
                ),

              observacoes:
                formularioPlano
                  .observacoes
                  .trim() ||
                null,
            };

      const planoAtualizado =
        await atualizarPlanoTratamentoPaciente(
          pacienteId,
          planoSelecionado.id,
          dadosAtualizacao,
        );

      atualizarPlanoLocal(
        planoAtualizado,
      );

      setSucesso(
        "Plano de tratamento atualizado.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  function alterarProcedimento(
    procedimentoId: string,
  ) {
    const procedimento =
      opcoes
        ?.procedimentos
        .find(
          (
            item,
          ) =>
            item.id ===
            procedimentoId,
        );

    setFormularioItem(
      (
        atual,
      ) => ({
        ...atual,

        procedimentoId,

        valorUnitario:
          procedimento
            ? textoInputMoedaPtBr(
                procedimento
                  .valorPadrao,
              )
            : "",
      }),
    );
  }

  async function adicionarItem(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!planoSelecionado) return;
    if (planoSelecionado.aceitePacienteEm) {
      setErro("Plano já aceito pelo paciente: inclusão de procedimentos está bloqueada. Crie um novo plano para alterações estruturais.");
      return;
    }
    const procedimento =
      opcoes
        ?.procedimentos
        .find(
          (
            item,
          ) =>
            item.id ===
            formularioItem
              .procedimentoId,
        );

    if (
      !procedimento
    ) {
      setErro(
        "Selecione o procedimento do plano.",
      );

      return;
    }

    const brutoItemCentavos = totalItemCentavos(
      formularioItem.quantidade,
      formularioItem.valorUnitario,
    );
    if (
      centavosOuZero(formularioItem.desconto) >
      brutoItemCentavos + centavosOuZero(formularioItem.acrescimo)
    ) {
      setErro(
        `O desconto do item (${formatarCentavos(centavosOuZero(formularioItem.desconto))}) é maior que o valor do item (${formatarCentavos(brutoItemCentavos)}). Reduza o desconto para adicionar.`,
      );
      return;
    }

    const faceExistente =
      denteSelecionado
        ?.faces
        .find(
          (
            face,
          ) =>
            face.face ===
            formularioItem
              .faceDentaria,
        );

    try {
      setOperacao(
        "adicionar-item",
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resultado =
        await adicionarItemPlanoTratamentoPaciente(
          pacienteId,
          planoSelecionado.id,
          {
            procedimentoId:
              procedimento.id,

            procedimentoNome:
              procedimento.nome,

            odontogramaId:
              formularioItem
                .odontogramaId ||
              null,

            denteId:
              formularioItem
                .denteId ||
              null,

            faceId:
              faceExistente
                ?.id ??
              null,

            denteNumero:
              denteSelecionado
                ?.numero ??
              null,

            faceDentaria:
              formularioItem
                .faceDentaria ||
              null,

            quantidade:
              converterNumero(
                formularioItem
                  .quantidade,
              ),

            valorUnitario:
              converterMoedaFormulario(
                formularioItem
                  .valorUnitario,
              ),

            desconto:
              converterMoedaFormulario(
                formularioItem
                  .desconto,
              ),

            acrescimo:
              converterMoedaFormulario(
                formularioItem
                  .acrescimo,
              ),

            prioridade:
              formularioItem
                .prioridade,

            dataPrevista:
              formularioItem
                .dataPrevista ||
              null,

            descricao:
              formularioItem
                .descricao
                .trim() ||
              null,

            observacoes:
              formularioItem
                .observacoes
                .trim() ||
              null,
          },
        );

      atualizarPlanoLocal(
        resultado.plano,
      );

      setFormularioItem(
        formularioItemVazio(),
      );

      setSucesso(
        "Procedimento adicionado ao plano.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  async function alterarStatusItem(
    itemId: string,
    status:
      StatusItemPlanoTratamentoOdontologico,
  ) {
    if (
      !planoSelecionado
    ) {
      return;
    }

    if (planoSelecionado.aceitePacienteEm) {
      setErro(
        "O paciente já registrou o aceite deste plano: o status dos itens não pode ser alterado por aqui.",
      );
      return;
    }

    try {
      setOperacao(
        `status-${itemId}`,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resultado =
        await atualizarItemPlanoTratamentoPaciente(
          pacienteId,
          planoSelecionado.id,
          itemId,
          {
            status,
          },
        );

      atualizarPlanoLocal(
        resultado.plano,
      );

      setSucesso(
        "Status do procedimento atualizado.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  async function removerItem(
    itemId: string,
    procedimentoNome: string,
  ) {
    if (
      !planoSelecionado
    ) {
      return;
    }

    if (planoSelecionado.aceitePacienteEm) {
      setErro(
        "O paciente já registrou o aceite deste plano: os itens aceitos não podem ser removidos.",
      );
      return;
    }

    const confirmado = await confirmarInterno({
      titulo: "Remover este item do plano?",
      texto: `Remover "${procedimentoNome}" deste plano?`,
      confirmar: "Remover item",
      perigo: true,
    });

    if (
      !confirmado
    ) {
      return;
    }

    try {
      setOperacao(
        `remover-${itemId}`,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resultado =
        await removerItemPlanoTratamentoPaciente(
          pacienteId,
          planoSelecionado.id,
          itemId,
        );

      atualizarPlanoLocal(
        resultado.plano,
      );

      setSucesso(
        "Procedimento removido do plano.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  async function executarConclusaoIndividual(
    plano:
      PlanoTratamentoOdontologico,
    profissionalResponsavelId:
      string,
  ) {
    try {
      setOperacao(
        `concluir-plano-${plano.id}`,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const planoAtualizado =
        await concluirPlanoTratamentoPaciente(
          pacienteId,
          plano.id,
          profissionalResponsavelId,
        );

      setPlanos(
        (
          listaAtual,
        ) =>
          listaAtual.map(
            (
              item,
            ) =>
              item.id ===
              planoAtualizado.id
                ? planoAtualizado
                : item,
          ),
      );

      if (
        planoSelecionado
          ?.id ===
        planoAtualizado.id
      ) {
        setPlanoSelecionado(
          planoAtualizado,
        );

        setFormularioPlano(
          preencherFormularioPlano(
            planoAtualizado,
          ),
        );

        setFormularioItem(
          formularioItemVazio(),
        );

        setModoNovoPlano(
          false,
        );
      }



      setSucesso(
        `Plano de ${formatarData(
          planoAtualizado.dataPlano,
        )} concluído com sucesso. A produção profissional foi registrada.`,
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  /*
   * FLUXO_FINANCEIRO_AO_CONCLUIR_PLANO
   *
   * O fechamento financeiro continua sendo o mesmo usado na
   * aba Financeiro. Aqui apenas iniciamos o modo sequencial
   * limitado ao plano escolhido.
   */
  function iniciarFluxoFinanceiroConclusao(
    plano:
      PlanoTratamentoOdontologico,
    profissionalResponsavelId:
      string,
  ) {
    if (
      operacao !==
        "" ||
      fluxoFinanceiroConclusao
    ) {
      return;
    }

    setErro(
      "",
    );

    setSucesso(
      "",
    );



    setFluxoFinanceiroConclusao({
      plano,
      profissionalResponsavelId,
    });
  }

  async function finalizarFluxoFinanceiroConclusao() {
    const fluxo =
      fluxoFinanceiroConclusao;

    if (!fluxo) {
      return;
    }

    /*
     * O componente financeiro somente chama esta funcao quando
     * nao restar procedimento financeiro pendente no plano.
     */
    setFluxoFinanceiroConclusao(
      null,
    );

    await executarConclusaoIndividual(
      fluxo.plano,
      fluxo.profissionalResponsavelId,
    );
  }

  function cancelarFluxoFinanceiroConclusao() {
    setFluxoFinanceiroConclusao(
      null,
    );
  }

  function solicitarConclusaoIndividual(
    plano:
      PlanoTratamentoOdontologico,
  ) {
    if (
      ![
        "APROVADO",
        "EM_EXECUCAO",
      ].includes(
        plano.status,
      )
    ) {
      return;
    }

    const itensAtivos =
      plano.itens.filter(
        (
          item,
        ) =>
          item.status !==
          "CANCELADO",
      );

    if (
      itensAtivos.length ===
      0
    ) {
      setErro(
        "Este plano não possui procedimentos ativos para concluir.",
      );

      return;
    }

    const profissionalAtualValido =
      Boolean(
        plano.profissionalResponsavelId &&
        opcoes
          ?.profissionais
          .some(
            (
              profissional,
            ) =>
              profissional.id ===
              plano.profissionalResponsavelId,
          ),
      );

    setErro(
      "",
    );

    setSucesso(
      "",
    );

    const profissionalConclusao = profissionalAtualValido
      ? (plano.profissionalResponsavelId as string)
      : obterProfissionalPadraoId(opcoes?.profissionais ?? [], usuario?.id, "ODONTOLOGIA");

    if (!profissionalConclusao) {
      setErro(
        "Selecione o profissional responsável do plano antes de concluir (nenhum padrão seguro foi encontrado).",
      );

      return;
    }

    iniciarFluxoFinanceiroConclusao(
      plano,
      profissionalConclusao,
    );
  }

  /*
   * LIMPEZA_MODAL_PROFISSIONAL_CONCLUSAO
   *
   * O profissional responsavel e definido no proprio plano.
   * A conclusao segue diretamente para o fechamento financeiro.
   */

  const [
    gerandoPdf,
    setGerandoPdf,
  ] =
    useState(
      false,
    );

  async function baixarPdfPlanoSelecionado() {
    if (!planoSelecionado) {
      setErro(
        "Selecione um plano de tratamento para gerar o PDF.",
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

      const pdf =
        await gerarPdfPlanoTratamentoOdontologico({
          plano:
            planoSelecionado,

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),
        });

      const nomeArquivo =
        criarNomeArquivoPlanoTratamentoOdontologico(
          planoSelecionado,
        );

      baixarBlobPlanoTratamentoOdontologico(
        pdf,
        nomeArquivo,
      );

      setSucesso(
        "PDF do plano de tratamento gerado com sucesso.",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        "Não foi possível gerar o PDF do plano de tratamento.",
      );
    }
    finally {
      setGerandoPdf(
        false,
      );
    }
  }

  if (
    carregando
  ) {
    return (
      <section className="plano-tratamento-carregando">
        <FiLoader />

        <p>
          Carregando planos de tratamento...
        </p>
      </section>
    );
  }

  return (
    <section className="plano-tratamento">
      <header className="plano-tratamento-cabecalho">
        <div>
          <span className="plano-tratamento-sobretitulo">
            Odontologia
          </span>

          <h2>
            Plano de tratamento
          </h2>

        </div>

        <div className="plano-tratamento-cabecalho-acoes">
          {!modoNovoPlano &&
            planoSelecionado && (
              <button
                type="button"
                className="plano-tratamento-botao-pdf"
                disabled={
                  gerandoPdf ||
                  operacao !==
                    ""
                }
                onClick={() =>
                  void baixarPdfPlanoSelecionado()
                }
              >
                {gerandoPdf ? (
                  <FiLoader className="plano-tratamento-girando" />
                ) : (
                  <FiDownload />
                )}

                {gerandoPdf
                  ? "Gerando PDF..."
                  : "Baixar PDF"}
              </button>
            )}
          <button
            type="button"
            className="plano-tratamento-botao-secundario"
            disabled={
              operacao !==
              ""
            }
            onClick={() =>
              void carregarBase(true)
            }
          >
            <FiRefreshCw />
            Atualizar
          </button>

          <button
            type="button"
            className="plano-tratamento-botao-principal"
            disabled={
              operacao !==
              ""
            }
            onClick={() =>
              void iniciarNovoPlano()
            }
          >
            <FiPlus />
            Novo plano
          </button>
        </div>
      </header>

      {/* Mensagem junto à ação (varredura 13): erro/sucesso mora
          colado ao rodapé de salvar do formulário longo. */}
      <div className="plano-tratamento-layout">
        <aside className="plano-tratamento-lista">
          <div className="plano-tratamento-lista-cabecalho">
            <div>
              <span>
                Histórico
              </span>

              <strong>
                {planos.length}
              </strong>
            </div>

          </div>

          {planos.length ===
          0 ? (
            <div className="plano-tratamento-lista-vazia">
              <FiClipboard />

              <strong>
                Nenhum plano
              </strong>

              <span>
                Crie o primeiro planejamento clínico.
              </span>
            </div>
          ) : (
            <div className="plano-tratamento-lista-itens">
              {planos.map(
                (
                  plano,
                ) => (
                  <article
                    key={
                      plano.id
                    }
                    className={
                      planoSelecionado
                        ?.id ===
                      plano.id
                        ? "plano-tratamento-cartao plano-tratamento-cartao--ativo"
                        : "plano-tratamento-cartao"
                    }
                  >
                    <button
                      type="button"
                      className="plano-tratamento-cartao-abrir"
                      disabled={
                        operacao !==
                        ""
                      }
                      onClick={() =>
                        void carregarPlano(
                          plano.id,
                        )
                      }
                    >
                      <strong title={plano.titulo || "Plano sem título"}>
                        {plano.titulo ||
                          "Plano sem título"}
                      </strong>

                      <small>
                        {formatarData(
                          plano.dataPlano,
                        )}
                      </small>

                      <footer>
                        <span>
                          {
                            plano.itens
                              .length
                          }{" "}
                          procedimentos
                        </span>

                        <strong>
                          {formatarMoeda(
                            plano.valorTotal,
                          )}
                        </strong>
                      </footer>
                    </button>

                    <div className="plano-tratamento-cartao-status-acoes">
                      <span
                        className={
                          obterClasseStatus(
                            plano.status,
                          )
                        }
                      >
                        {
                          nomesStatusPlano[
                            plano.status
                          ]
                        }
                      </span>

                      {[
                        "APROVADO",
                        "EM_EXECUCAO",
                      ].includes(
                        plano.status,
                      ) && (
                        <button
                          type="button"
                          className="plano-tratamento-cartao-concluir"
                          disabled={
                            operacao !==
                            ""
                          }
                          onClick={() =>
                            solicitarConclusaoIndividual(
                              plano,
                            )
                          }
                        >
                          {operacao ===
                          `concluir-plano-${plano.id}` ? (
                            <FiLoader className="plano-tratamento-girando" />
                          ) : (
                            <FiCheckCircle />
                          )}

                          Concluir
                        </button>
                      )}
                    </div>
                  </article>
                ),
              )}            </div>
          )}
        </aside>

        <main className="plano-tratamento-conteudo">
          <form
            // Remonta ao trocar de plano / entrar em novo plano:
            // estado de DOM do plano anterior (aceite incluso)
            // não sobrevive na tela do novo plano (varredura 15).
            key={
              modoNovoPlano
                ? "novo-plano"
                : planoSelecionado?.id || "sem-plano"
            }
            className="plano-tratamento-formulario"
            onSubmit={
              salvarPlano
            }
          >
            <div className="plano-tratamento-secao-titulo">
              <div>
                <span>
                  {modoNovoPlano
                    ? "Novo planejamento"
                    : "Dados do planejamento"}
                </span>

                <h3>
                  {modoNovoPlano
                    ? "Criar plano de tratamento"
                    : planoSelecionado
                        ?.titulo ||
                      "Plano de tratamento"}
                </h3>
              </div>

              {!modoNovoPlano &&
                planoSelecionado && (
                <span
                  className={
                    obterClasseStatus(
                      planoSelecionado
                        .status,
                    )
                  }
                >
                  {
                    nomesStatusPlano[
                      planoSelecionado
                        .status
                    ]
                  }
                </span>
              )}
            </div>

            {!modoNovoPlano &&
              planoSelecionado && (
              <div className="plano-tratamento-indicadores">
                <article>
                  <span>
                    Valor total
                  </span>

                  <strong>
                    {formatarMoeda(
                      planoSelecionado
                        .valorTotal,
                    )}
                  </strong>
                </article>

                <article>
                  <span>
                    Procedimentos
                  </span>

                  <strong>
                    {
                      planoSelecionado
                        .itens
                        .length
                    }
                  </strong>
                </article>

                <article>
                  <span>
                    Concluídos
                  </span>

                  <strong>
                    {
                      quantidadeItensConcluidos
                    }
                  </strong>
                </article>

                <article>
                  <span>
                    Validade
                  </span>

                  <strong>
                    {formatarData(
                      planoSelecionado
                        .validadeAte,
                    )}
                  </strong>
                </article>
              </div>
            )}

            {!modoNovoPlano &&
              planoSelecionado?.aceitePacienteEm && (
                <p role="alert">
                  Plano aceito: só o status pode mudar.
                </p>
              )}

            <div className="plano-tratamento-grade plano-tratamento-grade--principal">
              <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                <span>
                  Título
                </span>

                <input
                  type="text"
                  value={
                    formularioPlano
                      .titulo
                  }
                  maxLength={
                    180
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          titulo:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo">
                <span>
                  Status
                </span>

                <select
                  value={
                    formularioPlano
                      .status
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          status:
                            event
                              .target
                              .value as
                              StatusPlanoTratamentoOdontologico,
                        }),
                      )
                  }
                >
                  {Object.entries(
                    nomesStatusPlano,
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

              <label className="plano-tratamento-campo">
                <span>
                  Profissional responsável
                </span>

                <select
                  value={
                    formularioPlano
                      .profissionalResponsavelId
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          profissionalResponsavelId:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                >
                  <option value="">
                    Não definido
                  </option>

                  {opcoes
                    ?.profissionais
                    .map(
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
                          {profissional.nome}
                        </option>
                      ),
                    )}
                </select>
                {opcoes !== null &&
                  opcoes.profissionais.length === 0 && (
                    <AvisoSemProfissionais areaRotulo="Odontologia" />
                  )}
              </label>

              <label className="plano-tratamento-campo">
                <span>
                  Data do plano
                </span>

                <input
                  type="date"
                  value={
                    formularioPlano
                      .dataPlano
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          dataPlano:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo">
                <span>
                  Validade
                </span>

                <input
                  type="date"
                  value={
                    formularioPlano
                      .validadeAte
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          validadeAte:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo">
                <span>
                  Desconto geral
                </span>

                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={
                    formularioPlano
                      .desconto
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          desconto:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                  onBlur={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          desconto: normalizarTextoCampoMoeda(
                            event.target.value,
                          ),
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo">
                <span>
                  Acréscimo geral
                </span>

                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={
                    formularioPlano
                      .acrescimo
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          acrescimo:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                  onBlur={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          acrescimo: normalizarTextoCampoMoeda(
                            event.target.value,
                          ),
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                <span>
                  Descrição
                </span>

                <textarea
                  rows={
                    3
                  }
                  value={
                    formularioPlano
                      .descricao
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          descricao:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                <span>
                  Objetivo clínico
                </span>

                <textarea
                  rows={
                    3
                  }
                  value={
                    formularioPlano
                      .objetivoClinico
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          objetivoClinico:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>

              <label className="plano-tratamento-campo plano-tratamento-campo--total">
                <span>
                  Observações
                </span>

                <textarea
                  rows={
                    3
                  }
                  value={
                    formularioPlano
                      .observacoes
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setFormularioPlano(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          observacoes:
                            event
                              .target
                              .value,
                        }),
                      )
                  }
                />
              </label>
            </div>

            <MensagemAcao erro={erro} sucesso={sucesso} />
            <footer className="plano-tratamento-formulario-acoes">
              {modoNovoPlano &&
                planos.length >
                  0 && (
                  <button
                    type="button"
                    className="plano-tratamento-botao-secundario"
                    disabled={
                      operacao !==
                      ""
                    }
                    onClick={
                      cancelarNovoPlano
                    }
                  >
                    Cancelar
                  </button>
                )}

              <button
                type="submit"
                className="plano-tratamento-botao-principal"
                disabled={
                  operacao !==
                  ""
                }
              >
                {operacao ===
                "salvar-plano" ? (
                  <FiLoader className="plano-tratamento-girando" />
                ) : (
                  <FiSave />
                )}

                {modoNovoPlano
                  ? "Criar plano"
                  : "Salvar alterações"}
              </button>
            </footer>
          </form>



          {!modoNovoPlano &&
            planoSelecionado && (
              <>
                <form
                  className="plano-tratamento-formulario plano-tratamento-formulario--item"
                  onSubmit={adicionarItem}
                >
                  {planoSelecionado.aceitePacienteEm && (
                    <p role="alert">Plano aceito pelo paciente — adicionar procedimento está bloqueado.</p>
                  )}
                  <fieldset disabled={Boolean(planoSelecionado.aceitePacienteEm)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                  <div className="plano-tratamento-secao-titulo">
                    <div>
                      <span>
                        Etapas clínicas
                      </span>

                      <h3>
                        Adicionar procedimento
                      </h3>
                    </div>

                    <FiPlus />
                  </div>

                  <div className="plano-tratamento-grade">
                    <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                      <span>
                        Procedimento
                      </span>

                      <select
                        value={
                          formularioItem
                            .procedimentoId
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            alterarProcedimento(
                              event
                                .target
                                .value,
                            )
                        }
                      >
                        <option value="">
                          Selecione
                        </option>

                        {opcoes
                          ?.procedimentos
                          .map(
                            (
                              procedimento,
                            ) => (
                              <option
                                key={
                                  procedimento.id
                                }
                                value={
                                  procedimento.id
                                }
                              >
                                {procedimento.nome} —{" "}
                                {formatarMoeda(
                                  procedimento
                                    .valorPadrao,
                                )}
                              </option>
                            ),
                          )}
                      </select>
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Quantidade
                      </span>

                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={
                          formularioItem
                            .quantidade
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                quantidade:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                      />
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Valor unitário
                      </span>

                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={
                          formularioItem
                            .valorUnitario
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                valorUnitario:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                        onBlur={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                valorUnitario: normalizarTextoCampoMoeda(
                                  event.target.value,
                                ),
                              }),
                            )
                        }
                      />
                    </label>


                    <label className="plano-tratamento-campo">
                      <span>
                        Odontograma
                      </span>

                      <select
                        value={
                          formularioItem
                            .odontogramaId
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                odontogramaId:
                                  event
                                    .target
                                    .value,

                                denteId:
                                  "",

                                faceDentaria:
                                  "",
                              }),
                            )
                        }
                      >
                        <option value="">
                          Não vincular
                        </option>

                        {opcoes
                          ?.odontogramas
                          .map(
                            (
                              odontograma,
                            ) => (
                              <option
                                key={
                                  odontograma.id
                                }
                                value={
                                  odontograma.id
                                }
                              >
                                {odontograma.titulo ||
                                  `Odontograma ${odontograma.versao}`}
                              </option>
                            ),
                          )}
                      </select>
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Dente
                      </span>

                      <select
                        value={
                          formularioItem
                            .denteId
                        }
                        disabled={
                          !odontogramaSelecionado
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                denteId:
                                  event
                                    .target
                                    .value,

                                faceDentaria:
                                  "",
                              }),
                            )
                        }
                      >
                        <option value="">
                          Não vincular
                        </option>

                        {odontogramaSelecionado
                          ?.dentes
                          .map(
                            (
                              dente,
                            ) => (
                              <option
                                key={
                                  dente.id
                                }
                                value={
                                  dente.id
                                }
                              >
                                Dente {dente.numero}
                                {dente.nome
                                  ? ` — ${dente.nome}`
                                  : ""}
                              </option>
                            ),
                          )}
                      </select>
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Face dentária
                      </span>

                      <select
                        value={
                          formularioItem
                            .faceDentaria
                        }
                        disabled={
                          !denteSelecionado
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                faceDentaria:
                                  event
                                    .target
                                    .value as
                                    FaceDentaria |
                                    "",
                              }),
                            )
                        }
                      >
                        <option value="">
                          Não vincular
                        </option>

                        {opcoes
                          ?.facesDentarias
                          .map(
                            (
                              face,
                            ) => (
                              <option
                                key={
                                  face
                                }
                                value={
                                  face
                                }
                              >
                                {
                                  nomesFaces[
                                    face
                                  ]
                                }
                              </option>
                            ),
                          )}
                      </select>
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Prioridade
                      </span>

                      <select
                        value={
                          formularioItem
                            .prioridade
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                prioridade:
                                  event
                                    .target
                                    .value as
                                    PrioridadePlanoTratamentoOdontologico,
                              }),
                            )
                        }
                      >
                        {Object.entries(
                          nomesPrioridade,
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

                    <label className="plano-tratamento-campo">
                      <span>
                        Data prevista
                      </span>

                      <input
                        type="date"
                        value={
                          formularioItem
                            .dataPrevista
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                dataPrevista:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                      />
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Desconto
                      </span>

                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={
                          formularioItem
                            .desconto
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                desconto:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                        onBlur={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                desconto: normalizarTextoCampoMoeda(
                                  event.target.value,
                                ),
                              }),
                            )
                        }
                      />
                    </label>

                    <label className="plano-tratamento-campo">
                      <span>
                        Acréscimo
                      </span>

                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={
                          formularioItem
                            .acrescimo
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                acrescimo:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                        onBlur={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                acrescimo: normalizarTextoCampoMoeda(
                                  event.target.value,
                                ),
                              }),
                            )
                        }
                      />
                    </label>

                    <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                      <span>
                        Descrição clínica
                      </span>

                      <textarea
                        rows={
                          2
                        }
                        value={
                          formularioItem
                            .descricao
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                descricao:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                      />
                    </label>

                    <label className="plano-tratamento-campo plano-tratamento-campo--largo">
                      <span>
                        Observações
                      </span>

                      <textarea
                        rows={
                          2
                        }
                        value={
                          formularioItem
                            .observacoes
                        }
                        onChange={
                          (
                            event,
                          ) =>
                            setFormularioItem(
                              (
                                atual,
                              ) => ({
                                ...atual,

                                observacoes:
                                  event
                                    .target
                                    .value,
                              }),
                            )
                        }
                      />
                    </label>
                  </div>

                  <footer className="plano-tratamento-formulario-acoes">
                    <button
                      type="submit"
                      className="plano-tratamento-botao-principal"
                      disabled={
                        operacao !==
                        ""
                      }
                    >
                      {operacao ===
                      "adicionar-item" ? (
                        <FiLoader className="plano-tratamento-girando" />
                      ) : (
                        <FiPlus />
                      )}

                      Adicionar procedimento
                    </button>
                  </footer>
                  </fieldset>
                </form>

                <section className="plano-tratamento-procedimentos">
                  <div className="plano-tratamento-secao-titulo">
                    <div>
                      <span>
                        Composição
                      </span>

                      <h3>
                        Procedimentos planejados
                      </h3>
                    </div>

                    <strong>
                      {formatarMoeda(
                        planoSelecionado
                          .valorTotal,
                      )}
                    </strong>
                  </div>

                  {planoSelecionado
                    .itens
                    .length ===
                  0 ? (
                    <div className="plano-tratamento-procedimentos-vazio">
                      <FiClipboard />

                      <strong>
                        Nenhum procedimento adicionado
                      </strong>

                    </div>
                  ) : (
                    <div className="plano-tratamento-procedimentos-lista">
                      {planoSelecionado
                        .itens
                        .map(
                          (
                            item,
                            indice,
                          ) => (
                            <article
                              key={
                                item.id
                              }
                              className="plano-tratamento-procedimento"
                            >
                              <div className="plano-tratamento-procedimento-ordem">
                                {
                                  indice +
                                  1
                                }
                              </div>

                              <div className="plano-tratamento-procedimento-conteudo">
                                <header>
                                  <div>
                                    <strong>
                                      {
                                        item.procedimentoNome
                                      }
                                    </strong>

                                    <span>
                                      Etapa{" "}
                                      {
                                        item.etapa
                                      }{" "}
                                      ·{" "}
                                      {
                                        nomesPrioridade[
                                          item
                                            .prioridade
                                        ]
                                      }
                                    </span>
                                  </div>

                                  <strong>
                                    {formatarMoeda(
                                      item.valorTotal,
                                    )}
                                  </strong>
                                </header>

                                <div className="plano-tratamento-procedimento-detalhes">
                                  {item.denteNumero && (
                                    <span>
                                      Dente{" "}
                                      {
                                        item.denteNumero
                                      }
                                    </span>
                                  )}

                                  {item.faceDentaria && (
                                    <span>
                                      {
                                        nomesFaces[
                                          item
                                            .faceDentaria
                                        ]
                                      }
                                    </span>
                                  )}

                                  <span>
                                    Qtd.{" "}
                                    {String(
                                      item.quantidade,
                                    )}
                                  </span>

                                  <span>
                                    Previsto:{" "}
                                    {formatarData(
                                      item.dataPrevista,
                                    )}
                                  </span>
                                </div>

                                {item.descricao && (
                                  <p>
                                    {
                                      item.descricao
                                    }
                                  </p>
                                )}

                                <footer>
                                  <select
                                    aria-label="Status do procedimento"
                                    title={
                                      planoSelecionado.aceitePacienteEm
                                        ? "Aceite registrado: status do item bloqueado"
                                        : undefined
                                    }
                                    value={
                                      item.status
                                    }
                                    disabled={
                                      operacao !==
                                        "" ||
                                      Boolean(planoSelecionado.aceitePacienteEm)
                                    }
                                    className={
                                      obterClasseStatus(
                                        item.status,
                                      )
                                    }
                                    onChange={
                                      (
                                        event,
                                      ) =>
                                        void alterarStatusItem(
                                          item.id,
                                          event
                                            .target
                                            .value as
                                            StatusItemPlanoTratamentoOdontologico,
                                        )
                                    }
                                  >
                                    {Object.entries(
                                      nomesStatusItem,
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
                                          {
                                            nome
                                          }
                                        </option>
                                      ),
                                    )}
                                  </select>

                                  {item.status ===
                                    "CONCLUIDO" &&
                                    (usuario?.perfil ===
                                      "ADMIN" ||
                                      usuario?.perfil ===
                                        "PROFISSIONAL") && (
                                      <button
                                        type="button"
                                        className="plano-tratamento-remover"
                                        disabled={
                                          operacao !==
                                          ""
                                        }
                                        onClick={() =>
                                          void cancelarConclusaoItem(
                                            item.id,
                                            item.procedimentoNome,
                                          )
                                        }
                                      >
                                        {operacao ===
                                        `cancelar-conclusao-${item.id}` ? (
                                          <FiLoader className="plano-tratamento-girando" />
                                        ) : (
                                          <FiRefreshCw />
                                        )}

                                        Cancelar conclusão
                                      </button>
                                    )}

                                  <button
                                    type="button"
                                    className="plano-tratamento-remover"
                                    title={
                                      planoSelecionado.aceitePacienteEm
                                        ? "Aceite registrado: item não pode ser removido"
                                        : undefined
                                    }
                                    disabled={
                                      operacao !==
                                        "" ||
                                      Boolean(planoSelecionado.aceitePacienteEm)
                                    }
                                    onClick={() =>
                                      void removerItem(
                                        item.id,
                                        item
                                          .procedimentoNome,
                                      )
                                    }
                                  >
                                    {operacao ===
                                    `remover-${item.id}` ? (
                                      <FiLoader className="plano-tratamento-girando" />
                                    ) : (
                                      <FiTrash2 />
                                    )}

                                    Remover
                                  </button>
                                </footer>
                              </div>
                            </article>
                          ),
                        )}
                    </div>
                  )}
                </section>
              </>
            )}

          {!modoNovoPlano &&
            planoSelecionado && (
              <AceitePlanoTratamentoOdontologico
                key={
                  planoSelecionado.id
                }
                pacienteId={
                  pacienteId
                }
                plano={
                  planoSelecionado
                }
                bloqueado={
                  operacao !==
                  ""
                }
                onAtualizado={
                  atualizarPlanoLocal
                }
                onErro={
                  setErro
                }
                onSucesso={
                  setSucesso
                }
              />
            )}

          {!modoNovoPlano &&
            planoSelecionado &&
            planoSelecionado.aceitePacienteEm && (
              <AssinaturaPlanoTratamentoOdontologico
                key={
                  planoSelecionado.id +
                  (planoSelecionado.assinadoProfissionalEm ||
                    "")
                }
                pacienteId={
                  pacienteId
                }
                plano={
                  planoSelecionado
                }
                bloqueado={
                  operacao !==
                  ""
                }
                onAtualizado={
                  atualizarPlanoLocal
                }
                onErro={
                  setErro
                }
                onSucesso={
                  setSucesso
                }
              />
            )}
        </main>
      </div>

      {fluxoFinanceiroConclusao && (
        <FechamentoProcedimentosFinanceiro
          pacienteId={
            pacienteId
          }
          planoId={
            fluxoFinanceiroConclusao
              .plano
              .id
          }
          modoFluxoConclusao
          onFluxoConcluido={
            finalizarFluxoFinanceiroConclusao
          }
          onCancelarFluxo={
            cancelarFluxoFinanceiroConclusao
          }
        />
      )}

    </section>
  );
}
export default PlanoTratamentoOdontologicoView;
