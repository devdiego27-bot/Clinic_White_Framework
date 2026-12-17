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

import api from "../../../services/api";
import { useAuth } from "../../../contexts/AuthContext";

import type {
  Paciente,
} from "../../../types/paciente";

import type {
  Orcamento,
  OrcamentoFormData,
  OrcamentoItemFormData,
  OrcamentoPontoFormData,
  StatusOrcamento,
  VistaMapaAplicacao,
} from "../../../types/orcamento";

import DocumentoOrcamento from "./DocumentoOrcamento";

import {
  exportarOrcamentoParaPdf,
} from "./gerar-pdf-orcamento";

import MapaFacial from "./MapaFacial";
import { useSearchParams } from "react-router-dom";
import SeletorProcedimento from "../../../components/FluxoModulos/SeletorProcedimento";
import AvisoSemProfissionais from "../../../components/AvisoSemProfissionais";
import MensagemAcao from "../../../components/MensagemAcao";
import AprovacaoOrcamentoModal, {
  type OrcamentoParaAprovar,
} from "../../../components/FluxoModulos/AprovacaoOrcamentoModal";
import ProximoPasso from "../../../components/FluxoModulos/ProximoPasso";
import { confirmarInterno } from "../../../utils/dialogo-interno";
import { exemplosPorArea } from "../../../utils/area-sistema";
import { erroDataAbsurda } from "../../../utils/busca-e-datas";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  normalizarTextoCampoMoeda,
  previaParcelasCentavos,
  rotuloParcelamento,
  totalComDescontoCentavos,
  totalItemCentavos,
  textoInputMoedaPtBr,
} from "../../../utils/moeda-centavos";
import {
  useAlteracoesNaoSalvas,
} from "../../../utils/use-alteracoes-nao-salvas";
import {
  obterProfissionalPadraoId,
  profissionalVisivelNaArea,
} from "../../../utils/profissional-padrao";
import {
  buscarProcedimentosArea,
  listarFormasPagamentoCadastradas,
  listarProfissionaisReais,
  type FormaPagamentoCadastrada,
  type ProcedimentoBusca,
  type ProfissionalReal,
} from "../../../services/fluxo-modulos";
import {
  lerContextoFluxo,
  urlFinanceiroPaciente,
  urlReceberGestao,
} from "../../../utils/contexto-fluxo";

import "./Orcamentos-formulario.css";
import {
  registroDaArea,
  registroLegadoDaOutraArea,
  resolverFormaSelecionadaId,
  rotuloFormaComArea,
} from "../../../services/area-e-forma-pagamento";

interface OrcamentosPacienteProps {
  paciente: Paciente;
}

type CampoGeralOrcamento =
  | "titulo"
  | "data"
  | "validade"
  | "status"
  | "desconto"
  | "acrescimo"
  | "formaPagamento"
  | "parcelas"
  | "primeiroVencimento"
  | "profissionalId"
  | "observacoes";

type CampoItemOrcamento =
  | "procedimento"
  | "procedimentoId"
  | "descricao"
  | "quantidade"
  | "valorUnitario";

type CampoPontoAplicacao =
  | "regiao"
  | "produto"
  | "marca"
  | "quantidade"
  | "unidade"
  | "lote"
  | "observacao"
  | "cor";

const nomesStatus: Record<
  StatusOrcamento,
  string
> = {
  RASCUNHO: "Rascunho",
  ENVIADO: "Enviado",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  CONCLUIDO: "Concluído",
};

const statusDisponiveis: Array<{
  valor: StatusOrcamento;
  nome: string;
}> = [
  {
    valor: "RASCUNHO",
    nome: "Rascunho",
  },
  {
    valor: "ENVIADO",
    nome: "Enviado",
  },
  {
    valor: "APROVADO",
    nome: "Aprovado",
  },
  {
    valor: "RECUSADO",
    nome: "Recusado",
  },
  {
    valor: "CANCELADO",
    nome: "Cancelado",
  },
  {
    valor: "CONCLUIDO",
    nome: "Concluído",
  },
];

const nomesVistas: Record<
  VistaMapaAplicacao,
  string
> = {
  FRONTAL: "Frontal",
  PERFIL_ESQUERDO:
    "Perfil esquerdo",
  PERFIL_DIREITO:
    "Perfil direito",
};

const vistasDisponiveis: Array<{
  valor: VistaMapaAplicacao;
  nome: string;
}> = [
  {
    valor: "FRONTAL",
    nome: "Frontal",
  },
  {
    valor: "PERFIL_ESQUERDO",
    nome: "Perfil esquerdo",
  },
  {
    valor: "PERFIL_DIREITO",
    nome: "Perfil direito",
  },
];

const unidadesDisponiveis = [
  "U",
  "ml",
  "mg",
  "g",
  "fios",
  "sessões",
  "unidades",
];

const coresPontos = [
  "#B38B49",
  "#A86479",
  "#6E8B74",
  "#7867A8",
  "#B76655",
  "#527C91",
  "#996B43",
  "#7D7D7D",
];

function criarIdLocal() {
  if (
    typeof crypto !==
      "undefined" &&
    typeof crypto.randomUUID ===
      "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()
    .toString(16)
    .slice(2)}`;
}

function obterDataLocalAtual() {
  const agora = new Date();

  const local = new Date(
    agora.getTime() -
      agora.getTimezoneOffset() *
        60 *
        1000,
  );

  return local
    .toISOString()
    .slice(0, 10);
}

function adicionarDias(
  data: string,
  quantidadeDias: number,
) {
  const dataBase = new Date(
    `${data}T12:00:00`,
  );

  dataBase.setDate(
    dataBase.getDate() +
      quantidadeDias,
  );

  const local = new Date(
    dataBase.getTime() -
      dataBase.getTimezoneOffset() *
        60 *
        1000,
  );

  return local
    .toISOString()
    .slice(0, 10);
}

function criarItem(
  ordem = 1,
): OrcamentoItemFormData {
  return {
    localId: criarIdLocal(),
    ordem,
    procedimento: "",
    descricao: "",
    quantidade: "1",
    valorUnitario: "",
  };
}

function criarFormularioOrcamento(): OrcamentoFormData {
  const dataAtual =
    obterDataLocalAtual();

  return {
    // Sem título presumido: nasce vazio (placeholder exemplifica).
    titulo: "",

    data: dataAtual,

    validade: adicionarDias(
      dataAtual,
      15,
    ),

    status: "RASCUNHO",

    desconto: "0",
    acrescimo: "0",

    formaPagamento: "",

    parcelas: "1",
    primeiroVencimento: dataAtual,
    profissionalId: "",

    // Sem observação presumida: nasce vazia.
    observacoes: "",

    itens: [criarItem(1)],

    pontosAplicacao: [],
  };
}

function converterNumero(
  valor: string,
) {
  const texto = String(
    valor ?? "",
  ).trim();

  if (!texto) {
    return 0;
  }

  const normalizado =
    texto.includes(",")
      ? texto
          .replace(/\./g, "")
          .replace(",", ".")
      : texto;

  const numero =
    Number(normalizado);

  return Number.isFinite(numero)
    ? numero
    : 0;
}

function numeroSeguro(valor: unknown) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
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
  ).format(numeroSeguro(valor));
}

// Valores do card/documento nunca exibem NaN: plano legado ou registro
// antigo pode vir sem subtotal/valorParcela/parcelas válidos.
function valoresSegurosOrcamento(orcamento: Orcamento) {
  const parcelas =
    Math.max(1, Math.trunc(numeroSeguro(orcamento.parcelas)) || 1);
  const total = numeroSeguro(orcamento.total);
  return {
    parcelas,
    total,
    valorParcela:
      numeroSeguro(orcamento.valorParcela) || total / parcelas,
  };
}

function formatarData(
  data: string | null,
) {
  if (!data) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(new Date(data));
}

function sanitizarNomeArquivo(
  nome: string,
) {
  return nome
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9-_]/g,
      "-",
    )
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// Snapshot p/ dirty-check: forma/profissional fora (resolução
// nome->id e padrão automático não são edição do usuário).
function snapshotOrcamento(formulario: OrcamentoFormData): string {
  return JSON.stringify({
    titulo: formulario.titulo,
    desconto: formulario.desconto,
    acrescimo: formulario.acrescimo,
    observacoes: formulario.observacoes,
    itens: formulario.itens.map((item) => ({
      procedimento: item.procedimento,
      descricao: item.descricao,
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario,
    })),
    pontos: formulario.pontosAplicacao,
  });
}

function OrcamentosPaciente({
  paciente,
}: OrcamentosPacienteProps) {
  const [
    orcamentos,
    setOrcamentos,
  ] = useState<Orcamento[]>([]);

  const [
    formulario,
    setFormulario,
  ] =
    useState<OrcamentoFormData>(
      criarFormularioOrcamento(),
    );

  const [baseOrcamento, setBaseOrcamento] = useState(() =>
    snapshotOrcamento(criarFormularioOrcamento()),
  );

  const [
    orcamentoEmEdicaoId,
    setOrcamentoEmEdicaoId,
  ] = useState<string | null>(
    null,
  );

  const [
    vistaAtiva,
    setVistaAtiva,
  ] =
    useState<VistaMapaAplicacao>(
      "FRONTAL",
    );

  const [
    pontoSelecionadoId,
    setPontoSelecionadoId,
  ] = useState<string | null>(
    null,
  );

  const [
    orcamentoVisualizado,
    setOrcamentoVisualizado,
  ] = useState<Orcamento | null>(
    null,
  );

  const [
    orcamentoParaPdf,
    setOrcamentoParaPdf,
  ] = useState<Orcamento | null>(
    null,
  );

  const [
    gerandoPdfId,
    setGerandoPdfId,
  ] = useState<string | null>(
    null,
  );

  const { areaAtiva } = useAuth();
  const mostrarMapaAplicacao = areaAtiva !== "ODONTOLOGIA";
  const [progressoPdf, setProgressoPdf] = useState("");
  const [erroPdf, setErroPdf] = useState<{
    orcamento: Orcamento;
    mensagem: string;
  } | null>(null);

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    salvando,
    setSalvando,
  ] = useState(false);

  const [
    mensagem,
    setMensagem,
  ] = useState("");

  const [
    erro,
    setErro,
  ] = useState("");

  const [parametrosBusca] = useSearchParams();
  const contextoFluxo = lerContextoFluxo(parametrosBusca);
  const [formasPagamento, setFormasPagamento] =
    useState<FormaPagamentoCadastrada[]>([]);
  const [profissionais, setProfissionais] = useState<ProfissionalReal[]>([]);
  const [orcamentoParaAprovar, setOrcamentoParaAprovar] =
    useState<OrcamentoParaAprovar | null>(null);
  const [ultimoAprovado, setUltimoAprovado] = useState<{
    orcamentoId: string;
    contaId?: string;
  } | null>(null);
  const [procedimentosItens, setProcedimentosItens] = useState<
    Record<string, ProcedimentoBusca | null>
  >({});

  // Forma gravada é o nome; o seletor guarda o ID (varredura 9:
  // valor=nome colidia entre áreas e trocava sozinho V8->V6).
  useEffect(() => {
    if (!formulario.formaPagamento || formasPagamento.length === 0) return;
    if (formasPagamento.some((forma) => forma.id === formulario.formaPagamento)) return;
    const resolvido = resolverFormaSelecionadaId(
      formasPagamento,
      formulario.formaPagamento,
      areaAtiva,
    );
    if (resolvido) {
      setFormulario((atual) =>
        atual.formaPagamento === formulario.formaPagamento
          ? { ...atual, formaPagamento: resolvido }
          : atual,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formasPagamento, formulario.formaPagamento, areaAtiva]);

  useEffect(() => {
    listarFormasPagamentoCadastradas(areaAtiva)
      .then((itens) => {
        setFormasPagamento(itens);
        // Sem pré-seleção (varredura 7): forma é escolha explícita.
      })
      .catch(() => setFormasPagamento([]));
    listarProfissionaisReais()
      .then(({ itens, profissionalPadraoId }) => {
        // Nunca listar demo/Outro nem profissional só da outra área.
        const filtrados = itens.filter((profissional) =>
            profissionalVisivelNaArea(profissional, areaAtiva),
          );
        setProfissionais(filtrados);
        setFormulario((atual) =>
          atual.profissionalId
            ? atual
            : {
                ...atual,
                profissionalId: obterProfissionalPadraoId(
                  filtrados,
                  profissionalPadraoId,
                  areaAtiva,
                  contextoFluxo.profissionalId || paciente.responsavelAtendimentoId,
                ),
              },
        );
      })
      .catch(() => setProfissionais([]));
    // Contexto do próximo passo: item pré-preenchido da evolução.
    if (contextoFluxo.procedimentoId) {
      buscarProcedimentosArea(contextoFluxo.procedimentoNome || "")
        .then((itens) => {
          const encontrado = itens.find(
            (item) => item.id === contextoFluxo.procedimentoId,
          );
          if (!encontrado) return;
          setFormulario((atual) => {
            const primeiro = atual.itens[0];
            if (primeiro?.procedimentoId) return atual;
            const itemPreenchido: OrcamentoItemFormData = {
              ...(primeiro ?? criarItem(1)),
              procedimento: encontrado.nome,
              procedimentoId: encontrado.id,
              duracaoMinutos: encontrado.duracaoMinutos,
              valorUnitario:
                contextoFluxo.valor || textoInputMoedaPtBr(encontrado.valorPadrao),
            };
            setProcedimentosItens((mapa) => ({
              ...mapa,
              [itemPreenchido.localId]: encontrado,
            }));
            return {
              ...atual,
              data: contextoFluxo.data || atual.data,
              itens: [itemPreenchido, ...atual.itens.slice(1)],
            };
          });
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente.id]);

  const formularioRef =
    useRef<HTMLDivElement | null>(
      null,
    );

  const documentoPdfRef =
    useRef<HTMLDivElement | null>(
      null,
    );

  // Totais em centavos inteiros (varredura 10): a tela exibe e
  // envia o mesmo valor, sem drift de float.
  const subtotalCentavos = useMemo(
    () =>
      formulario.itens.reduce(
        (soma, item) =>
          soma + totalItemCentavos(item.quantidade, item.valorUnitario),
        0,
      ),
    [formulario.itens],
  );
  const subtotal = centavosParaNumero(subtotalCentavos);

  const descontoCentavos = Math.max(0, centavosOuZero(formulario.desconto));
  const desconto = centavosParaNumero(descontoCentavos);

  const acrescimoCentavos = Math.max(0, centavosOuZero(formulario.acrescimo));
  const acrescimo = centavosParaNumero(acrescimoCentavos);

  // Sem clamp silencioso (varredura 11): desconto > total é erro
  // visível já na prévia, não total R$ 0,00 aparentemente certo.
  const { totalCentavos, erroDesconto } = totalComDescontoCentavos(
    subtotalCentavos,
    descontoCentavos,
    acrescimoCentavos,
  );
  const total = centavosParaNumero(totalCentavos);

  const parcelas = useMemo(
    () =>
      Math.max(
        1,
        Math.trunc(
          converterNumero(
            formulario.parcelas,
          ),
        ),
      ),
    [formulario.parcelas],
  );


  const pontoSelecionado =
    formulario.pontosAplicacao.find(
      (ponto) =>
        ponto.localId ===
        pontoSelecionadoId,
    ) ?? null;

  useAlteracoesNaoSalvas(snapshotOrcamento(formulario) !== baseOrcamento);

  async function carregarOrcamentos(
    mostrarCarregamento = true,
  ) {
    try {
      if (mostrarCarregamento) {
        setCarregando(true);
      }

      setErro("");

      const response =
        await api.get<
          Orcamento[]
        >(
          `/pacientes/${paciente.id}/orcamentos`,
        );

      let itens = response.data;
      try {
        const unificados = await api.get<{ itens: Orcamento[] }>(
          "/orcamentos/unificados",
          { params: { busca: paciente.nome || "", limite: 100 } },
        );
        const legados = (unificados.data.itens ?? []).filter(
          (item) =>
            item.pacienteId === paciente.id &&
            item.origem === "PLANO_ODONTOLOGICO_LEGADO" &&
            !itens.some((existente) => existente.id === item.id),
        );
        itens = [...itens, ...legados];
      } catch {
        // Leitura unificada é complementar; a lista principal vale.
      }
      setOrcamentos(itens);
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível carregar os orçamentos.",
        );
      } else {
        setErro(
          "Não foi possível carregar os orçamentos.",
        );
      }
    } finally {
      if (mostrarCarregamento) {
        setCarregando(false);
      }
    }
  }

  useEffect(() => {
    void carregarOrcamentos();
  }, [paciente.id]);

  // Mensagem junto à ação (varredura 13): MensagemAcao colada ao
  // rodapé de salvar do formulário longo (aprovar/cancelar na lista
  // abaixo se traz para a vista se estiver fora dela).

  function limparAvisos() {
    setMensagem("");
    setErro("");
  }

  function alterarCampoGeral(
    campo: CampoGeralOrcamento,
    valor: string,
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function adicionarItem() {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,

        itens: [
          ...estadoAtual.itens,

          criarItem(
            estadoAtual.itens.length +
              1,
          ),
        ],
      }),
    );
  }

  function alterarItem(
    localId: string,
    campo: CampoItemOrcamento,
    valor: string,
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,

        itens:
          estadoAtual.itens.map(
            (item) =>
              item.localId ===
              localId
                ? {
                    ...item,
                    [campo]: valor,
                  }
                : item,
          ),
      }),
    );
  }

  function removerItem(
    localId: string,
  ) {
    setFormulario(
      (estadoAtual) => {
        if (
          estadoAtual.itens.length <=
          1
        ) {
          return {
            ...estadoAtual,
            itens: [criarItem(1)],
          };
        }

        const itensAtualizados =
          estadoAtual.itens
            .filter(
              (item) =>
                item.localId !==
                localId,
            )
            .map(
              (
                item,
                index,
              ) => ({
                ...item,
                ordem: index + 1,
              }),
            );

        return {
          ...estadoAtual,
          itens: itensAtualizados,
        };
      },
    );
  }

  function adicionarPonto(
    posicaoX: number,
    posicaoY: number,
  ) {
    const localId =
      criarIdLocal();

    setFormulario(
      (estadoAtual) => {
        const maiorNumero =
          estadoAtual.pontosAplicacao.reduce(
            (
              maior,
              ponto,
            ) =>
              Math.max(
                maior,
                ponto.numero,
              ),
            0,
          );

        const numero =
          maiorNumero + 1;

        const novoPonto: OrcamentoPontoFormData =
          {
            localId,
            numero,
            vista: vistaAtiva,

            posicaoX,
            posicaoY,

            regiao: "",
            produto: "",
            marca: "",

            quantidade: "0",
            unidade: "U",

            lote: "",
            observacao: "",

            cor:
              coresPontos[
                (numero - 1) %
                  coresPontos.length
              ],
          };

        return {
          ...estadoAtual,

          pontosAplicacao: [
            ...estadoAtual.pontosAplicacao,
            novoPonto,
          ],
        };
      },
    );

    setPontoSelecionadoId(
      localId,
    );
  }

  function moverPonto(
    localId: string,
    posicaoX: number,
    posicaoY: number,
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,

        pontosAplicacao:
          estadoAtual.pontosAplicacao.map(
            (ponto) =>
              ponto.localId ===
              localId
                ? {
                    ...ponto,
                    posicaoX,
                    posicaoY,
                  }
                : ponto,
          ),
      }),
    );
  }

  function alterarPonto(
    localId: string,
    campo: CampoPontoAplicacao,
    valor: string,
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,

        pontosAplicacao:
          estadoAtual.pontosAplicacao.map(
            (ponto) =>
              ponto.localId ===
              localId
                ? {
                    ...ponto,
                    [campo]: valor,
                  }
                : ponto,
          ),
      }),
    );
  }

  function removerPonto(
    localId: string,
  ) {
    setFormulario(
      (estadoAtual) => {
        const pontosAtualizados =
          estadoAtual.pontosAplicacao
            .filter(
              (ponto) =>
                ponto.localId !==
                localId,
            )
            .map(
              (
                ponto,
                index,
              ) => ({
                ...ponto,
                numero: index + 1,
              }),
            );

        return {
          ...estadoAtual,

          pontosAplicacao:
            pontosAtualizados,
        };
      },
    );

    setPontoSelecionadoId(null);
  }

  function limparFormulario() {
    const inicial = criarFormularioOrcamento();
    setFormulario(inicial);
    setBaseOrcamento(snapshotOrcamento(inicial));

    setOrcamentoEmEdicaoId(
      null,
    );

    setPontoSelecionadoId(null);

    setVistaAtiva("FRONTAL");

    limparAvisos();
  }

  function editarOrcamento(
    orcamento: Orcamento,
  ) {
    setOrcamentoEmEdicaoId(
      orcamento.id,
    );

    const formularioEdicao: OrcamentoFormData = {
      titulo:
        orcamento.titulo ?? "",

      data:
        orcamento.data.slice(
          0,
          10,
        ),

      validade:
        orcamento.validade
          ? orcamento.validade.slice(
              0,
              10,
            )
          : "",

      status: orcamento.status,

      desconto: textoInputMoedaPtBr(orcamento.desconto, {
        zero: true,
      }),

      acrescimo: textoInputMoedaPtBr(orcamento.acrescimo, {
        zero: true,
      }),

      formaPagamento:
        orcamento.formaPagamento ??
        "",

      parcelas: String(
        orcamento.parcelas,
      ),

      primeiroVencimento:
        orcamento.primeiroVencimento?.slice(0, 10) ||
        obterDataLocalAtual(),

      profissionalId: orcamento.profissionalId || "",

      observacoes:
        orcamento.observacoes ??
        "",

      itens: orcamento.itens.map(
        (
          item,
          index,
        ) => ({
          localId:
            item.id ||
            criarIdLocal(),

          ordem: index + 1,

          procedimento:
            item.procedimento,

          procedimentoId: item.procedimentoId || "",
          duracaoMinutos: item.duracaoMinutos ?? null,

          descricao:
            item.descricao ?? "",

          quantidade: String(
            item.quantidade,
          ),

          valorUnitario: textoInputMoedaPtBr(item.valorUnitario, {
            zero: true,
          }),
        }),
      ),

      pontosAplicacao:
        orcamento.pontosAplicacao.map(
          (ponto) => ({
            localId:
              ponto.id ||
              criarIdLocal(),

            numero: ponto.numero,
            vista: ponto.vista,

            posicaoX:
              ponto.posicaoX,

            posicaoY:
              ponto.posicaoY,

            regiao:
              ponto.regiao ?? "",

            produto:
              ponto.produto,

            marca:
              ponto.marca ?? "",

            quantidade: String(
              ponto.quantidade,
            ),

            unidade:
              ponto.unidade,

            lote:
              ponto.lote ?? "",

            observacao:
              ponto.observacao ?? "",

            cor:
              ponto.cor ||
              "#B38B49",
          }),
        ),
    };
    setFormulario(formularioEdicao);
    setBaseOrcamento(snapshotOrcamento(formularioEdicao));

    setProcedimentosItens(
      Object.fromEntries(
        orcamento.itens
          .filter((item) => item.procedimentoId)
          .map((item) => [
            item.id,
            {
              id: item.procedimentoId as string,
              nome: item.procedimento,
              categoria: null,
              descricao: item.descricao,
              valorPadrao: item.valorUnitario,
              duracaoMinutos: item.duracaoMinutos || 0,
              areaSistema: "",
              controlaEstoque: true,
            } satisfies ProcedimentoBusca,
          ]),
      ),
    );
    setPontoSelecionadoId(null);
    setVistaAtiva("FRONTAL");

    limparAvisos();

    window.setTimeout(() => {
      formularioRef.current?.scrollIntoView(
        {
          behavior: "smooth",
          block: "start",
        },
      );
    }, 0);
  }

  function validarFormulario() {
    const erroData =
      erroDataAbsurda(formulario.data, "A data do orçamento") ||
      erroDataAbsurda(formulario.validade, "A validade do orçamento") ||
      erroDataAbsurda(formulario.primeiroVencimento, "O primeiro vencimento");
    if (erroData) return erroData;
    if (erroDesconto) {
      return `${erroDesconto} Reduza o desconto para salvar.`;
    }
    const itensValidos =
      formulario.itens.filter(
        (item) =>
          item.procedimento.trim(),
      );

    if (
      itensValidos.length === 0
    ) {
      return "Adicione pelo menos um procedimento.";
    }

    for (
      let index = 0;
      index <
      formulario.itens.length;
      index += 1
    ) {
      const item =
        formulario.itens[index];

      if (
        !item.procedimento.trim()
      ) {
        return `Informe o procedimento do item ${
          index + 1
        }.`;
      }

      if (
        converterNumero(
          item.quantidade,
        ) <= 0
      ) {
        return `Informe uma quantidade válida no item ${
          index + 1
        }.`;
      }

      if (
        converterNumero(
          item.valorUnitario,
        ) < 0
      ) {
        return `Informe um valor válido no item ${
          index + 1
        }.`;
      }
    }

    for (
      const ponto of
      mostrarMapaAplicacao
        ? formulario.pontosAplicacao
        : []
    ) {
      if (
        !ponto.produto.trim()
      ) {
        return `Informe o produto do ponto ${ponto.numero}.`;
      }

      if (
        !ponto.unidade.trim()
      ) {
        return `Informe a unidade do ponto ${ponto.numero}.`;
      }

      if (
        converterNumero(
          ponto.quantidade,
        ) < 0
      ) {
        return `Informe uma quantidade válida no ponto ${ponto.numero}.`;
      }
    }

    return null;
  }

  async function salvarOrcamento(
    event: FormEvent,
  ) {
    event.preventDefault();

    const erroValidacao =
      validarFormulario();

    if (erroValidacao) {
      setErro(erroValidacao);

      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const dados = {
        titulo:
          formulario.titulo.trim() ||
          null,

        data: formulario.data || undefined,

        validade: formulario.validade || null,

        status: formulario.status,

        desconto: centavosParaNumero(descontoCentavos),

        acrescimo: centavosParaNumero(acrescimoCentavos),

        formaPagamento:
          formulario.formaPagamento.trim() ||
          null,

        parcelas,

        primeiroVencimento: formulario.primeiroVencimento || undefined,
        profissionalId: formulario.profissionalId || undefined,

        observacoes:
          formulario.observacoes.trim() ||
          null,

        itens: formulario.itens.map(
          (
            item,
            index,
          ) => ({
            ordem: index + 1,

            procedimento:
              item.procedimento.trim(),

            ...(item.procedimentoId
              ? { procedimentoId: item.procedimentoId }
              : {}),

            descricao:
              item.descricao.trim() ||
              null,

            quantidade:
              converterNumero(
                item.quantidade,
              ),

            valorUnitario: centavosParaNumero(
              centavosOuZero(item.valorUnitario),
            ),
          }),
        ),

        pontosAplicacao: (
          mostrarMapaAplicacao
            ? formulario.pontosAplicacao
            : []
        ).map(
            (
              ponto,
              index,
            ) => ({
              numero: index + 1,

              vista: ponto.vista,

              posicaoX:
                ponto.posicaoX,

              posicaoY:
                ponto.posicaoY,

              regiao:
                ponto.regiao.trim() ||
                null,

              produto:
                ponto.produto.trim(),

              marca:
                ponto.marca.trim() ||
                null,

              quantidade:
                converterNumero(
                  ponto.quantidade,
                ),

              unidade:
                ponto.unidade.trim(),

              lote:
                ponto.lote.trim() ||
                null,

              observacao:
                ponto.observacao.trim() ||
                null,

              cor:
                ponto.cor ||
                "#B38B49",
            }),
          ),
      };

      const salvo = orcamentoEmEdicaoId
        ? (
            await api.put<Orcamento>(
              `/orcamentos/${orcamentoEmEdicaoId}`,
              dados,
            )
          ).data
        : (
            await api.post<Orcamento>(
              `/pacientes/${paciente.id}/orcamentos`,
              dados,
            )
          ).data;

      setMensagem(
        orcamentoEmEdicaoId
          ? "Orçamento atualizado com sucesso."
          : "Orçamento criado com sucesso.",
      );
      if (salvo?.id && salvo.status !== "APROVADO") {
        setOrcamentoParaAprovar({
          id: salvo.id,
          titulo: salvo.titulo,
          total: valoresSegurosOrcamento(salvo).total,
          parcelas: valoresSegurosOrcamento(salvo).parcelas,
          formaPagamento: salvo.formaPagamento,
          primeiroVencimento: salvo.primeiroVencimento,
          origem: salvo.origem,
          pacienteId: paciente.id,
          pacienteNome: paciente.nome,
          contaReceber: salvo.contaReceber,
        });
      }

      const inicialAposSalvar = criarFormularioOrcamento();
      setFormulario(inicialAposSalvar);
      setBaseOrcamento(snapshotOrcamento(inicialAposSalvar));

      setOrcamentoEmEdicaoId(
        null,
      );

      setPontoSelecionadoId(null);
      setVistaAtiva("FRONTAL");

      await carregarOrcamentos(
        false,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível salvar o orçamento.",
        );
      } else {
        setErro(
          "Não foi possível salvar o orçamento.",
        );
      }
    } finally {
      setSalvando(false);
    }
  }

  async function excluirOrcamento(
    orcamento: Orcamento,
  ) {
    const confirmou = await confirmarInterno({
      titulo: "Excluir este orçamento?",
      texto: `O orçamento "${orcamento.titulo || "sem título"}" será excluído.`,
      confirmar: "Excluir orçamento",
      perigo: true,
    });

    if (!confirmou) {
      return;
    }

    try {
      limparAvisos();

      await api.delete(
        `/orcamentos/${orcamento.id}`,
      );

      if (
        orcamentoEmEdicaoId ===
        orcamento.id
      ) {
        limparFormulario();
      }

      setUltimoAprovado(null);
      setMensagem(
        `Orçamento "${orcamento.titulo || "sem título"}" excluído. O histórico foi atualizado.`,
      );

      await carregarOrcamentos(
        false,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível excluir o orçamento.",
        );
      } else {
        setErro(
          "Não foi possível excluir o orçamento.",
        );
      }
    }
  }

  async function alterarStatus(
    orcamento: Orcamento,
    status: StatusOrcamento,
  ) {
    if (status === "APROVADO" && orcamento.status === "APROVADO") {
      setMensagem(
        "Este orçamento já está aprovado; a conta a receber já foi gerada.",
      );
      return;
    }
    if (status === "APROVADO") {
      setOrcamentoParaAprovar({
        id: orcamento.id,
        titulo: orcamento.titulo,
        total: valoresSegurosOrcamento(orcamento).total,
        parcelas: valoresSegurosOrcamento(orcamento).parcelas,
        formaPagamento: orcamento.formaPagamento,
        primeiroVencimento: orcamento.primeiroVencimento,
        origem: orcamento.origem,
        pacienteId: paciente.id,
        pacienteNome: paciente.nome,
        contaReceber: orcamento.contaReceber,
      });
      return;
    }
    try {
      limparAvisos();

      await api.patch(
        `/orcamentos/${orcamento.id}/status`,
        {
          status,
        },
      );

      setUltimoAprovado(null);
      setMensagem(
        `Status do orçamento "${orcamento.titulo || "sem título"}" atualizado para ${
          statusDisponiveis.find((item) => item.valor === status)?.nome || status
        }. O histórico foi atualizado.`,
      );

      await carregarOrcamentos(
        false,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível atualizar o status.",
        );
      } else {
        setErro(
          "Não foi possível atualizar o status.",
        );
      }
    }
  }

  async function gerarPdf(
    orcamento: Orcamento,
  ) {
    try {
      setGerandoPdfId(orcamento.id);
      setErroPdf(null);
      setErro("");
      setMensagem("");
      setProgressoPdf("Preparando o documento do orçamento...");
      setOrcamentoParaPdf(orcamento);

      await new Promise<void>((resolve) => {
        let resolvido = false;
        const finalizar = () => {
          if (!resolvido) {
            resolvido = true;
            resolve();
          }
        };
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(finalizar);
        });
        window.setTimeout(finalizar, 500);
      });

      const elemento = documentoPdfRef.current;
      if (!elemento) {
        throw new Error("Documento do orçamento não encontrado.");
      }

      const nomePaciente = sanitizarNomeArquivo(
        paciente.nome || "Paciente",
      );
      const dataOrcamento = String(orcamento.data || "").slice(0, 10);

      await exportarOrcamentoParaPdf({
        elemento,
        nomeArquivo: `Orcamento-${nomePaciente}-${dataOrcamento}.pdf`,
        onProgresso: setProgressoPdf,
      });
      setMensagem("PDF do orçamento gerado e baixado com sucesso.");
    } catch (error) {
      console.error(error);
      const mensagemErro =
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível gerar o PDF do orçamento.";
      setErroPdf({ orcamento, mensagem: mensagemErro });
      setErro(mensagemErro);
    } finally {
      setGerandoPdfId(null);
      setOrcamentoParaPdf(null);
      setProgressoPdf("");
    }
  }

  if (carregando) {
    return (
      <section className="profile-card budgets-loading">
        Carregando orçamentos...
      </section>
    );
  }

  return (
    <>
      <div
        ref={formularioRef}
        className="budget-editor-card profile-card"
      >
        <div className="budget-page-header">
          <div>
            <span>
              PLANEJAMENTO FINANCEIRO
            </span>

            <h2>
              {orcamentoEmEdicaoId
                ? "Editar orçamento"
                : "Novo orçamento"}
            </h2>

            <p>
              {mostrarMapaAplicacao
                ? "Itens do orçamento"
                : "Itens do plano"}
            </p>
          </div>

          {orcamentoEmEdicaoId && (
            <button
              type="button"
              className="profile-button secondary"
              onClick={
                limparFormulario
              }
            >
              Cancelar edição
            </button>
          )}
        </div>

        <form
          onSubmit={
            salvarOrcamento
          }
        >
          <section className="budget-form-section">
            <div className="budget-section-title">
              <div>
                <strong>
                  Informações gerais
                </strong>

                <span>
                  Dados principais do orçamento
                </span>
              </div>
            </div>

            <div className="budget-form-grid">
              <label className="profile-field budget-title-field">
                <span>
                  Título do orçamento
                </span>

                <input
                  value={
                    formulario.titulo
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "titulo",
                      event.target.value,
                    )
                  }
                  placeholder={exemplosPorArea.tituloOrcamento(areaAtiva)}
                />
              </label>

              <label className="profile-field">
                <span>Status</span>

                <select
                  value={
                    formulario.status
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "status",
                      event.target
                        .value as
                        StatusOrcamento,
                    )
                  }
                >
                  {statusDisponiveis.map(
                    (status) => (
                      <option
                        key={
                          status.valor
                        }
                        value={
                          status.valor
                        }
                      >
                        {status.nome}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <label className="profile-field">
                <span>
                  Data do orçamento
                </span>

                <input
                  type="date"
                  value={
                    formulario.data
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "data",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>Validade</span>

                <input
                  type="date"
                  value={
                    formulario.validade
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "validade",
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          </section>

          <section className="budget-form-section">
            <div className="budget-section-title">
              <div>
                <strong>
                  Procedimentos
                </strong>

                <span>
                  Adicione os itens do planejamento
                </span>
              </div>

              <button
                type="button"
                className="budget-add-button"
                onClick={
                  adicionarItem
                }
              >
                + Adicionar procedimento
              </button>
            </div>

            <div className="budget-items-list">
              {formulario.itens.map(
                (
                  item,
                  index,
                ) => {
                  const totalItem = centavosParaNumero(
                    totalItemCentavos(item.quantidade, item.valorUnitario),
                  );

                  return (
                    <article
                      className="budget-item-card"
                      key={
                        item.localId
                      }
                    >
                      <div className="budget-item-heading">
                        <strong>
                          Item{" "}
                          {index + 1}
                        </strong>

                        <button
                          type="button"
                          className="budget-remove-button"
                          onClick={() =>
                            removerItem(
                              item.localId,
                            )
                          }
                        >
                          Remover
                        </button>
                      </div>

                      <div className="budget-item-grid">
                        <div className="profile-field budget-procedure-field">
                          <SeletorProcedimento
                            rotulo="Procedimento *"
                            procedimentoSelecionado={
                              procedimentosItens[item.localId] ??
                              (item.procedimentoId
                                ? {
                                    id: item.procedimentoId,
                                    nome: item.procedimento,
                                    categoria: null,
                                    descricao: null,
                                    valorPadrao:
                                      converterNumero(item.valorUnitario),
                                    duracaoMinutos: item.duracaoMinutos || 0,
                                    areaSistema: "",
                                    controlaEstoque: true,
                                  }
                                : null)
                            }
                            nomeInicial={item.procedimento}
                            onSelecionar={(procedimento) => {
                              setProcedimentosItens((mapa) => ({
                                ...mapa,
                                [item.localId]: procedimento,
                              }));
                              setFormulario((atual) => ({
                                ...atual,
                                itens: atual.itens.map((linha) =>
                                  linha.localId === item.localId
                                    ? {
                                        ...linha,
                                        // Nome livre aceito: desvincular
                                        // não apaga o nome digitado.
                                        procedimento:
                                          procedimento?.nome || linha.procedimento,
                                        procedimentoId: procedimento?.id || "",
                                        duracaoMinutos:
                                          procedimento?.duracaoMinutos ?? null,
                                        valorUnitario: procedimento
                                          ? textoInputMoedaPtBr(procedimento.valorPadrao)
                                          : linha.valorUnitario,
                                      }
                                    : linha,
                                ),
                              }));
                            }}
                          />
                          {item.duracaoMinutos ? (
                            <small>Duração: {item.duracaoMinutos} min</small>
                          ) : null}
                          {!item.procedimentoId ? (
                            <label className="profile-field">
                              <span>Nome livre do item (sem vincular procedimento)</span>
                              <input
                                value={item.procedimento}
                                onChange={(event) =>
                                  alterarItem(item.localId, "procedimento", event.target.value)
                                }
                                placeholder="Ex.: Pacote promocional de avaliação"
                              />
                            </label>
                          ) : null}
                        </div>

                        <label className="profile-field">
                          <span>
                            Quantidade
                          </span>

                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={
                              item.quantidade
                            }
                            onChange={(event) =>
                              alterarItem(
                                item.localId,
                                "quantidade",
                                event.target.value,
                              )
                            }
                          />
                        </label>

                        <label className="profile-field">
                          <span>
                            Valor unitário
                          </span>

                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              item.valorUnitario
                            }
                            onChange={(event) =>
                              alterarItem(
                                item.localId,
                                "valorUnitario",
                                event.target.value,
                              )
                            }
                            onBlur={(event) =>
                              alterarItem(
                                item.localId,
                                "valorUnitario",
                                normalizarTextoCampoMoeda(
                                  event.target.value,
                                ),
                              )
                            }
                            placeholder="0,00"
                          />
                        </label>

                        <label className="profile-field budget-description-field">
                          <span>
                            Descrição
                          </span>

                          <textarea
                            rows={4}
                            value={
                              item.descricao
                            }
                            onChange={(event) =>
                              alterarItem(
                                item.localId,
                                "descricao",
                                event.target.value,
                              )
                            }
                            placeholder={exemplosPorArea.descricaoItemOrcamento(areaAtiva)}
                          />
                        </label>

                        <div className="budget-item-total">
                          <span>
                            Total do item
                          </span>

                          <strong>
                            {formatarMoeda(
                              totalItem,
                            )}
                          </strong>
                        </div>
                      </div>
                    </article>
                  );
                },
              )}
            </div>
          </section>

          <section className="budget-form-section">
            <div className="budget-section-title">
              <div>
                <strong>
                  Pagamento
                </strong>

                <span>
                  Descontos e condições comerciais
                </span>
              </div>
            </div>

            <div className="budget-payment-grid">
              <label className="profile-field">
                <span>
                  Desconto em reais
                </span>

                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={
                    formulario.desconto
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "desconto",
                      event.target.value,
                    )
                  }
                  onBlur={(event) =>
                    alterarCampoGeral(
                      "desconto",
                      normalizarTextoCampoMoeda(event.target.value),
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>
                  Acréscimo em reais
                </span>

                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={
                    formulario.acrescimo
                  }
                  onChange={(event) =>
                    alterarCampoGeral(
                      "acrescimo",
                      event.target.value,
                    )
                  }
                  onBlur={(event) =>
                    alterarCampoGeral(
                      "acrescimo",
                      normalizarTextoCampoMoeda(event.target.value),
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>Forma de pagamento</span>
                <select
                  value={formulario.formaPagamento}
                  onChange={(event) =>
                    alterarCampoGeral("formaPagamento", event.target.value)
                  }
                >
                  <option value="">Selecione a forma cadastrada</option>
                  {formasPagamento
                    .filter(
                      (forma) =>
                        registroDaArea(forma.areaSistema, areaAtiva) &&
                        !registroLegadoDaOutraArea(forma, areaAtiva),
                    )
                    .map((forma) => (
                      <option
                        key={forma.id}
                        value={forma.id}
                        title={rotuloFormaComArea(forma.nome, forma.areaSistema)}
                      >
                        {rotuloFormaComArea(forma.nome, forma.areaSistema)}
                      </option>
                    ))}
                  {formulario.formaPagamento &&
                  !formasPagamento.some(
                    (forma) =>
                      forma.id === formulario.formaPagamento ||
                      forma.nome === formulario.formaPagamento,
                  ) ? (
                    <option value={formulario.formaPagamento}>
                      {rotuloFormaComArea(formulario.formaPagamento, null)}
                    </option>
                  ) : null}
                </select>
                {formasPagamento.length === 0 &&
                !formulario.formaPagamento ? (
                  <small>
                    Nenhuma forma cadastrada ativa; cadastre em Formas de
                    Pagamento.
                  </small>
                ) : null}
              </label>

              <label className="profile-field">
                <span>Parcelas</span>
                <input
                  type="number"
                  min="1"
                  max="24"
                  step="1"
                  value={formulario.parcelas}
                  onChange={(event) =>
                    alterarCampoGeral("parcelas", event.target.value)
                  }
                />
              </label>

              <label className="profile-field">
                <span>Primeiro vencimento</span>
                <input
                  type="date"
                  value={formulario.primeiroVencimento || ""}
                  onChange={(event) =>
                    alterarCampoGeral(
                      "primeiroVencimento",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="profile-field">
                <span>Profissional responsável</span>
                <select
                  value={formulario.profissionalId || ""}
                  onChange={(event) =>
                    alterarCampoGeral("profissionalId", event.target.value)
                  }
                >
                  <option value="">Selecione o profissional responsável</option>
                  {profissionais.map((profissional) => (
                    <option key={profissional.id} value={profissional.id}>
                      {profissional.nome}
                      {profissional.usuarioLogado ? " (você)" : ""}
                      {profissional.semLogin ? " (sem login)" : ""}
                    </option>
                  ))}
                </select>
                {profissionais.length === 0 && <AvisoSemProfissionais />}
              </label>
            </div>

            <div className="budget-summary-bar">
              <div>
                <span>Subtotal</span>

                <strong>
                  {formatarMoeda(
                    subtotal,
                  )}
                </strong>
              </div>

              <div>
                <span>Desconto</span>

                <strong>
                  -{" "}
                  {formatarMoeda(
                    desconto,
                  )}
                </strong>
              </div>

              <div>
                <span>Acréscimo</span>

                <strong>
                  +{" "}
                  {formatarMoeda(
                    acrescimo,
                  )}
                </strong>
              </div>

              <div className="budget-summary-total">
                <span>Total</span>

                <strong>
                  {formatarMoeda(
                    total,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Parcelamento
                </span>

                <strong>
                  {erroDesconto
                    ? "—"
                    : `${rotuloParcelamento(totalCentavos, parcelas)} (soma ${formatarCentavos(previaParcelasCentavos(totalCentavos, parcelas).reduce((soma, valor) => soma + valor, 0))})`}
                </strong>
              </div>
            </div>
            {erroDesconto && (
              <div role="alert" style={{ marginTop: 10, padding: "10px 12px", borderRadius: 10, background: "rgba(185,28,28,.10)", color: "#991b1b", fontWeight: 600 }}>
                {erroDesconto}
              </div>
            )}
          </section>

          {mostrarMapaAplicacao && (
          <section className="budget-form-section">
            <div className="budget-section-title">
              <div>
                <strong>
                  Mapa de aplicação
                </strong>

                <span>
                  Clique no rosto para adicionar os pontos
                </span>
              </div>

              <strong className="budget-point-count">
                {
                  formulario
                    .pontosAplicacao
                    .length
                }{" "}
                pontos
              </strong>
            </div>

            <div className="budget-map-tabs">
              {vistasDisponiveis.map(
                (vista) => (
                  <button
                    type="button"
                    key={
                      vista.valor
                    }
                    className={
                      vistaAtiva ===
                      vista.valor
                        ? "active"
                        : ""
                    }
                    onClick={() => {
                      setVistaAtiva(
                        vista.valor,
                      );

                      setPontoSelecionadoId(
                        null,
                      );
                    }}
                  >
                    {vista.nome}

                    <span>
                      {
                        formulario
                          .pontosAplicacao
                          .filter(
                            (ponto) =>
                              ponto.vista ===
                              vista.valor,
                          )
                          .length
                      }
                    </span>
                  </button>
                ),
              )}
            </div>

            <div className="budget-map-workspace">
              <div className="budget-map-panel">
                <div className="budget-map-panel-title">
                  <strong>
                    {
                      nomesVistas[
                        vistaAtiva
                      ]
                    }
                  </strong>

                  <span>
                    Clique para adicionar e arraste para mover
                  </span>
                </div>

                <MapaFacial
                  vista={
                    vistaAtiva
                  }
                  pontos={
                    formulario.pontosAplicacao
                  }
                  pontoSelecionadoId={
                    pontoSelecionadoId
                  }
                  onAdicionarPonto={
                    adicionarPonto
                  }
                  onSelecionarPonto={
                    setPontoSelecionadoId
                  }
                  onMoverPonto={
                    moverPonto
                  }
                />
              </div>

              <aside className="budget-point-editor">
                {pontoSelecionado ? (
                  <>
                    <div className="budget-point-editor-header">
                      <div>
                        <span>
                          PONTO DE APLICAÇÃO
                        </span>

                        <strong>
                          Ponto{" "}
                          {
                            pontoSelecionado.numero
                          }
                        </strong>
                      </div>

                      <button
                        type="button"
                        className="budget-remove-button"
                        onClick={() =>
                          removerPonto(
                            pontoSelecionado.localId,
                          )
                        }
                      >
                        Excluir ponto
                      </button>
                    </div>

                    <div className="budget-point-grid">
                      <label className="profile-field">
                        <span>
                          Região
                        </span>

                        <input
                          value={
                            pontoSelecionado.regiao
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "regiao",
                              event.target.value,
                            )
                          }
                          placeholder="Ex.: Glabela"
                        />
                      </label>

                      <label className="profile-field">
                        <span>
                          Produto *
                        </span>

                        <input
                          required
                          value={
                            pontoSelecionado.produto
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "produto",
                              event.target.value,
                            )
                          }
                          placeholder="Ex.: Toxina botulínica"
                        />
                      </label>

                      <label className="profile-field">
                        <span>Marca</span>

                        <input
                          value={
                            pontoSelecionado.marca
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "marca",
                              event.target.value,
                            )
                          }
                          placeholder="Ex.: Botulift"
                        />
                      </label>

                      <label className="profile-field">
                        <span>Lote</span>

                        <input
                          value={
                            pontoSelecionado.lote
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "lote",
                              event.target.value,
                            )
                          }
                          placeholder="Número do lote"
                        />
                      </label>

                      <label className="profile-field">
                        <span>
                          Quantidade
                        </span>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={
                            pontoSelecionado.quantidade
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "quantidade",
                              event.target.value,
                            )
                          }
                        />
                      </label>

                      <label className="profile-field">
                        <span>Unidade</span>

                        <select
                          value={
                            pontoSelecionado.unidade
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "unidade",
                              event.target.value,
                            )
                          }
                        >
                          {unidadesDisponiveis.map(
                            (unidade) => (
                              <option
                                key={
                                  unidade
                                }
                                value={
                                  unidade
                                }
                              >
                                {unidade}
                              </option>
                            ),
                          )}
                        </select>
                      </label>

                      <label className="profile-field budget-color-field">
                        <span>
                          Cor do marcador
                        </span>

                        <input
                          type="color"
                          value={
                            pontoSelecionado.cor
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "cor",
                              event.target.value,
                            )
                          }
                        />
                      </label>

                      <label className="profile-field budget-point-observation-field">
                        <span>
                          Observação
                        </span>

                        <textarea
                          rows={4}
                          value={
                            pontoSelecionado.observacao
                          }
                          onChange={(event) =>
                            alterarPonto(
                              pontoSelecionado.localId,
                              "observacao",
                              event.target.value,
                            )
                          }
                          placeholder="Técnica, profundidade, região ou cuidados."
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <div className="budget-point-empty">
                    <span>+</span>

                    <strong>
                      Nenhum ponto selecionado
                    </strong>

                  </div>
                )}
              </aside>
            </div>

            {formulario.pontosAplicacao
              .length > 0 && (
              <div className="budget-point-list">
                {[...formulario.pontosAplicacao]
                  .sort(
                    (
                      pontoA,
                      pontoB,
                    ) =>
                      pontoA.numero -
                      pontoB.numero,
                  )
                  .map(
                    (ponto) => (
                      <button
                        type="button"
                        key={
                          ponto.localId
                        }
                        className={
                          pontoSelecionadoId ===
                          ponto.localId
                            ? "active"
                            : ""
                        }
                        onClick={() => {
                          setVistaAtiva(
                            ponto.vista,
                          );

                          setPontoSelecionadoId(
                            ponto.localId,
                          );
                        }}
                      >
                        <span
                          style={{
                            backgroundColor:
                              ponto.cor,
                          }}
                        >
                          {ponto.numero}
                        </span>

                        <div>
                          <strong>
                            {ponto.regiao ||
                              `Ponto ${ponto.numero}`}
                          </strong>

                          <small>
                            {ponto.produto ||
                              "Produto não informado"}

                            {ponto.quantidade &&
                              ` • ${ponto.quantidade} ${ponto.unidade}`}
                          </small>
                        </div>
                      </button>
                    ),
                  )}
              </div>
            )}
          </section>

          )}

          <section className="budget-form-section">
            <label className="profile-field">
              <span>
                Observações do orçamento
              </span>

              <textarea
                rows={5}
                value={
                  formulario.observacoes
                }
                onChange={(event) =>
                  alterarCampoGeral(
                    "observacoes",
                    event.target.value,
                  )
                }
                placeholder="Validade, orientações, condições e informações importantes."
              />
            </label>
          </section>

          <MensagemAcao erro={erro} sucesso={mensagem} aviso={progressoPdf} />
          {erroPdf && (
            <button
              type="button"
              className="profile-button secondary"
              disabled={gerandoPdfId === erroPdf.orcamento.id}
              onClick={() => void gerarPdf(erroPdf.orcamento)}
            >
              Tentar gerar o PDF novamente
            </button>
          )}
          <div className="profile-form-actions">
            <button
              type="button"
              className="profile-button secondary"
              onClick={
                limparFormulario
              }
            >
              Limpar
            </button>

            <button
              type="submit"
              className="profile-button primary"
              disabled={
                salvando
              }
            >
              {salvando
                ? "Salvando..."
                : orcamentoEmEdicaoId
                  ? "Atualizar orçamento"
                  : "Salvar orçamento"}
            </button>
          </div>
        </form>
      </div>

      <section className="profile-card budget-history-section">
        <div className="budget-page-header">
          <div>
            <span>
              HISTÓRICO
            </span>

            <h2>
              Orçamentos do paciente
            </h2>

          </div>

          <strong className="budget-history-count">
            {orcamentos.length}
          </strong>
        </div>

        {orcamentos.length === 0 ? (
          <div className="profile-empty">
            Nenhum orçamento cadastrado.
          </div>
        ) : (
          <div className="budget-history-grid">
            {orcamentos.map(
              (orcamento) => (
                <article
                  className="budget-history-card"
                  key={
                    orcamento.id
                  }
                >
                  <div className="budget-history-card-header">
                    <div>
                      <span>
                        #
                        {orcamento.id
                          .slice(-8)
                          .toUpperCase()}
                      </span>

                      <h3>
                        {orcamento.titulo ||
                          "Orçamento de tratamento"}
                      </h3>

                      <p>
                        Criado em{" "}
                        {formatarData(
                          orcamento.data,
                        )}
                      </p>
                    </div>

                    <span
                      className={`budget-status budget-status-${orcamento.status.toLowerCase()}`}
                    >
                      {
                        nomesStatus[
                          orcamento.status
                        ]
                      }
                    </span>
                  </div>

                  <div className="budget-history-values">
                    <div>
                      <span>
                        Procedimentos
                      </span>

                      <strong>
                        {
                          orcamento
                            .itens
                            .length
                        }
                      </strong>
                    </div>

                    {mostrarMapaAplicacao && (
                      <div>
                        <span>Pontos</span>
                        <strong>
                          {orcamento.pontosAplicacao?.length ?? 0}
                        </strong>
                      </div>
                    )}

                    <div>
                      <span>Total</span>

                      <strong>
                        {formatarMoeda(
                          valoresSegurosOrcamento(orcamento).total,
                        )}
                      </strong>
                    </div>
                  </div>

                  <div className="budget-history-payment">
                    <span>
                      {valoresSegurosOrcamento(orcamento).parcelas}x de{" "}
                      {formatarMoeda(
                        valoresSegurosOrcamento(orcamento).valorParcela,
                      )}
                    </span>

                    <span>
                      Validade:{" "}
                      {formatarData(
                        orcamento.validade,
                      )}
                    </span>
                  </div>

                  <label className="budget-history-status-select">
                    <span>Status</span>

                    <select
                      value={
                        orcamento.status
                      }
                      onChange={(event) =>
                        void alterarStatus(
                          orcamento,
                          event.target
                            .value as
                            StatusOrcamento,
                        )
                      }
                    >
                      {statusDisponiveis.map(
                        (status) => (
                          <option
                            key={
                              status.valor
                            }
                            value={
                              status.valor
                            }
                          >
                            {status.nome}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  {orcamento.origem === "PLANO_ODONTOLOGICO_LEGADO" && (
                    <div className="budget-history-payment">
                      <span>Plano de tratamento anterior (dados preservados)</span>
                    </div>
                  )}
                  {orcamento.profissionalNome && (
                    <div className="budget-history-payment">
                      <span>Profissional: {orcamento.profissionalNome}</span>
                    </div>
                  )}
                  {orcamento.contaReceber && (
                    <div className="budget-history-payment">
                      <span>
                        Conta gerada: {formatarMoeda(orcamento.contaReceber.valorTotal)}{" "}
                        em {orcamento.contaReceber.numeroParcelas}x —{" "}
                        {({
                          ABERTA: "em aberto",
                          PARCIALMENTE_PAGA: "parcialmente paga",
                          PAGA: "paga",
                          PAGO: "paga",
                          QUITADA: "quitada",
                          VENCIDA: "vencida",
                          CANCELADA: "cancelada",
                        } as Record<string, string>)[
                          String(orcamento.contaReceber.status || "").toUpperCase()
                        ] || "registrada"}
                      </span>
                    </div>
                  )}

                  <div className="budget-history-actions">
                    {!["APROVADO", "CONCLUIDO", "CANCELADO", "RECUSADO"].includes(
                      orcamento.status,
                    ) &&
                      !["PAGA", "PAGO", "QUITADA", "QUITADO"].includes(
                        String(orcamento.contaReceber?.status || "").toUpperCase(),
                      ) && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        setOrcamentoParaAprovar({
                          id: orcamento.id,
                          titulo: orcamento.titulo,
                          total: valoresSegurosOrcamento(orcamento).total,
                          parcelas: valoresSegurosOrcamento(orcamento).parcelas,
                          formaPagamento: orcamento.formaPagamento,
                          primeiroVencimento: orcamento.primeiroVencimento,
                          origem: orcamento.origem,
                          pacienteId: paciente.id,
                          pacienteNome: paciente.nome,
                          contaReceber: orcamento.contaReceber,
                        })
                      }
                    >
                      {orcamento.contaReceber
                        ? "Aprovar e sincronizar conta"
                        : "Aprovar e gerar conta"}
                    </button>
                    )}
                    {orcamento.status === "APROVADO" && (
                      <span className="fluxo-status fluxo-status--paga">
                        Orçamento aprovado
                        {orcamento.contaReceber ? " — conta gerada" : ""}
                      </span>
                    )}

                    {orcamento.contaReceber && (
                      <a
                        className="fluxo-botao"
                        href={urlReceberGestao({
                          pacienteId: paciente.id,
                          pacienteNome: paciente.nome || undefined,
                          contaId: orcamento.contaReceber.id,
                          orcamentoId: orcamento.id,
                        })}
                      >
                        Ver conta / Receber
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setOrcamentoVisualizado(
                          orcamento,
                        )
                      }
                    >
                      Visualizar
                    </button>

                    {orcamento.origem !== "PLANO_ODONTOLOGICO_LEGADO" && (
                      <button
                        type="button"
                        onClick={() =>
                          editarOrcamento(
                            orcamento,
                          )
                        }
                      >
                        Editar
                      </button>
                    )}

                    <button
                      type="button"
                      className="primary"
                      disabled={
                        gerandoPdfId ===
                        orcamento.id
                      }
                      onClick={() =>
                        void gerarPdf(
                          orcamento,
                        )
                      }
                    >
                      {gerandoPdfId ===
                      orcamento.id
                        ? progressoPdf || "Gerando PDF..."
                        : "Gerar PDF"}
                    </button>

                    {orcamento.origem !== "PLANO_ODONTOLOGICO_LEGADO" && (
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          void excluirOrcamento(
                            orcamento,
                          )
                        }
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>

      {ultimoAprovado && (
        <ProximoPasso
          titulo="Próximo passo"
          acoes={[
            {
              rotulo: "Ir para Receber",
              principal: true,
              href: urlReceberGestao({
                pacienteId: paciente.id,
                pacienteNome: paciente.nome || undefined,
                contaId: ultimoAprovado.contaId,
                orcamentoId: ultimoAprovado.orcamentoId,
              }),
            },
            {
              rotulo: "Ver conta do paciente",
              href: urlFinanceiroPaciente(paciente.id, {
                contaId: ultimoAprovado.contaId,
                orcamentoId: ultimoAprovado.orcamentoId,
              }),
            },
          ]}
        />
      )}

      <AprovacaoOrcamentoModal
        orcamento={orcamentoParaAprovar}
        onFechar={() => setOrcamentoParaAprovar(null)}
        onAprovado={(resultado) => {
          // Cortesia (valor zero) não gera conta: sem próximo
          // passo de recebimento nem mensagem de conta gerada.
          setUltimoAprovado(
            resultado.contaReceberGerada
              ? {
                  orcamentoId: orcamentoParaAprovar?.id || "",
                  contaId: resultado.contaReceberGerada.id,
                }
              : null,
          );
          setMensagem(
            resultado.contaReceberGerada
              ? "Orçamento aprovado e conta sincronizada."
              : "Orçamento aprovado como cortesia (valor zero): nenhuma conta a receber foi gerada.",
          );
          void carregarOrcamentos(false);
        }}
      />

      {orcamentoVisualizado && (
        <div
          className="budget-preview-modal"
          role="dialog"
          aria-modal="true"
          onClick={() =>
            setOrcamentoVisualizado(
              null,
            )
          }
        >
          <div
            className="budget-preview-modal-content"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="budget-preview-toolbar">
              <strong>
                Visualização do orçamento
              </strong>

              <div>
                <button
                  type="button"
                  onClick={() =>
                    void gerarPdf(
                      orcamentoVisualizado,
                    )
                  }
                >
                  Gerar PDF
                </button>

                <button
                  type="button"
                  className="danger"
                  onClick={() =>
                    setOrcamentoVisualizado(
                      null,
                    )
                  }
                >
                  Fechar
                </button>
              </div>
            </div>

            <div className="budget-preview-scroll">
              <DocumentoOrcamento
                paciente={paciente}
                orcamento={
                  orcamentoVisualizado
                }
              />
            </div>
          </div>
        </div>
      )}

      <div className="budget-pdf-render-host">
        {orcamentoParaPdf && (
          <DocumentoOrcamento
            ref={documentoPdfRef}
            paciente={paciente}
            orcamento={
              orcamentoParaPdf
            }
          />
        )}
      </div>
    </>
  );
}

export default OrcamentosPaciente;