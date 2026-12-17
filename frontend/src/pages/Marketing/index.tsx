import {
  useEffect,
  useMemo,
  useState,
} from "react";

import api from "../../services/api";

import {
  useAuth,
} from "../../contexts/AuthContext";

import ConfiguracaoMeta from "./ConfiguracaoMeta";

import LeadsFunil from "./LeadsFunil";

import {
  OPCOES_CATALOGO,
  formatarVariacao,
  normalizarSerieDiaria,
  ordenarPorCampo,
  periodoParaDatas,
  rotuloAcaoInteligencia,
  rotuloCatalogo,
  rotuloObjetivoMeta,
  rotuloOtimizacaoMeta,
  rotuloPrioridade,
  rotuloStatusMeta,
  variacaoKpi,
} from "./marketing-fase2";

import type {
  CatalogoFiltro,
  CatalogoInfo,
  Comparativo,
  DirecaoOrdenacao,
  SerieDiariaBruta,
  SerieDiariaPonto,
} from "./marketing-fase2";

import {
  extrairErroMeta,
  resumoSincronizacao,
  seloConexaoMeta,
  textoErroMeta,
} from "./configuracao-meta";

import type {
  ConfiguracaoMeta as ConfiguracaoMetaDados,
} from "./configuracao-meta";

import {
  permissoesMarketingUsuario,
} from "../../utils/permissoes-marketing";

import "./marketing.css";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";

type Aba =
  | "GERAL"
  | "CAMPANHAS"
  | "CONJUNTOS"
  | "ANUNCIOS"
  | "LEADS"
  | "FUNIL"
  | "INTELIGENCIA"
  | "CONFIGURACAO";

interface Metricas {
  investimento: number | null;
  leads: number | null;
  mensagens: number | null;
  impressoes: number | null;
  alcance: number | null;
  cliques: number | null;
  cpl: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  frequencia: number | null;
}

interface RankingItem
  extends Metricas {
  metaId: string;
  nome: string;
  status?: string | null;
  objetivo?: string | null;
  objetivoOtimizacao?: string | null;
  campanhaMetaId?: string | null;
  conjuntoMetaId?: string | null;
}

interface Dashboard {
  periodo: {
    inicio: string;
    fim: string;
    dias: number;
  };

  indicadores:
    Metricas & {
      anuncios: number | null;
      anunciosAtivos: number | null;
      campanhas: number | null;
      campanhasAtivas: number | null;
    };

  catalogo?: CatalogoInfo | null;

  comparativo?: Comparativo | null;

  comparacao?: {
    investimento: number | null;
    leads: number | null;
    mensagens: number | null;
    cliques: number | null;
    ctr: number | null;
    cpl: number | null;
  };

  serieDiaria: SerieDiariaBruta[];

  rankings: {
    campanhas: RankingItem[];
    conjuntos: RankingItem[];
    anuncios: RankingItem[];
  };

  inteligencia: {
    melhorAnuncio: RankingItem | null;
    menorCpl: RankingItem | null;
    gastoSemLead: RankingItem | null;
    melhorCampanha: RankingItem | null;
    melhorDia:
      | (
          Metricas & {
            data: string;
          }
        )
      | null;
  };

  filtros: {
    campanhas: Array<{
      metaId: string;
      nome: string;
      status?: string | null;
      objetivo?: string | null;
    }>;

    conjuntos: Array<{
      metaId: string;
      campanhaMetaId?: string | null;
      nome: string;
      status?: string | null;
    }>;

    anuncios: Array<{
      metaId: string;
      campanhaMetaId?: string | null;
      conjuntoMetaId?: string | null;
      nome: string;
      status?: string | null;
    }>;

    objetivos: string[];
  };
}

interface RecomendacaoInteligencia {
  prioridade:
    "ALTA" |
    "MEDIA" |
    "BAIXA";

  categoria:
    "ESCALAR" |
    "OTIMIZAR" |
    "REVISAR" |
    "MANTER";

  tipo:
    string;

  titulo:
    string;

  descricao:
    string;

  acao:
    string;

  impacto:
    string;

  confianca:
    "ALTA" |
    "MEDIA" |
    "BAIXA";

  entidade?: {
    nivel:
      string;

    metaId:
      string;

    nome:
      string;

    status?:
      string;

    statusTexto?:
      string;

    campanhaMetaId?:
      string;

    campanhaNome?:
      string | null;

    conjuntoMetaId?:
      string;

    conjuntoNome?:
      string | null;

    contexto?:
      string;
  };

  metricas?: {
    investimento:
      number;

    leads:
      number;

    cpl:
      number;

    ctr:
      number;

    cpc:
      number;

    frequencia:
      number;
  };
}

interface RelatorioInteligencia {
  geradoEm:
    string;

  saude: {
    score:
      number;

    status:
      "SAUDAVEL" |
      "ATENCAO" |
      "CRITICO";

    fatores?: Array<{
      rotulo:
        string;

      impacto:
        number;

      detalhe:
        string;
    }>;
  };

  resumoExecutivo:
    string[];

  ultimos7Dias: {
    indicadores:
      Metricas;

    comparacao: {
      investimento:
        number | null;

      leads:
        number | null;

      cpl:
        number | null;

      ctr:
        number | null;

      cliques:
        number | null;
    };
  };

  recomendacoes:
    RecomendacaoInteligencia[];

  porCategoria: {
    ESCALAR:
      RecomendacaoInteligencia[];

    OTIMIZAR:
      RecomendacaoInteligencia[];

    REVISAR:
      RecomendacaoInteligencia[];

    MANTER:
      RecomendacaoInteligencia[];
  };

  planoAcao: Array<{
    ordem:
      number;

    prioridade:
      string;

    categoria:
      string;

    titulo:
      string;

    acao:
      string;

    entidade?: {
      contexto?:
        string;

      statusTexto?:
        string;
    };

    reavaliarEm:
      string;
  }>;

  totais: {
    recomendacoes:
      number;

    escalar:
      number;

    otimizar:
      number;

    revisar:
      number;

    manter:
      number;
  };
}

interface StatusMeta {
  configurado: boolean;
  conectado: boolean;
  autorizado?: boolean;
  requisitos?: {
    oauthConfigurado: boolean;
    faltantes: string[];
    tokenSistemaDisponivel: boolean;
  };

  integracao?: {
    adAccountId?: string | null;
    nomeConta?: string | null;
    moeda?: string | null;
    timezone?: string | null;
    ultimaSincronizacao?: string | null;
  } | null;
}

interface ContaMeta {
  id: string;
  account_id?: string;
  name?: string;
  currency?: string;
  timezone_name?: string;
  account_status?: number | string;
}

interface DetalheAnuncio {
  anuncio: {
    metaId: string;
    nome: string;
    status?: string | null;
    criadoMetaEm?: string | null;
    atualizadoMetaEm?: string | null;

    campanha?: {
      metaId: string;
      nome: string;
      objetivo?: string | null;
    } | null;

    conjunto?: {
      metaId: string;
      nome: string;
      objetivoOtimizacao?: string | null;
    } | null;
  };

  periodo: {
    inicio: string;
    fim: string;
  };

  metricas: Metricas;

  serieDiaria: SerieDiariaBruta[];
}

function brl(
  valor?: number | null,
) {
  if (valor === null || valor === undefined) {
    return "—";
  }

  return new Intl.NumberFormat(
    "pt-BR",
    {
      style:
        "currency",

      currency:
        "BRL",

      minimumFractionDigits:
        2,
    },
  ).format(
    Number(
      valor || 0,
    ),
  );
}

function inteiro(
  valor?: number | null,
) {
  if (valor === null || valor === undefined) {
    return "—";
  }

  return new Intl.NumberFormat(
    "pt-BR",
    {
      maximumFractionDigits:
        0,
    },
  ).format(
    Number(
      valor || 0,
    ),
  );
}

function decimal(
  valor?: number | null,
  casas = 2,
) {
  if (valor === null || valor === undefined) {
    return "—";
  }

  return new Intl.NumberFormat(
    "pt-BR",
    {
      minimumFractionDigits:
        casas,

      maximumFractionDigits:
        casas,
    },
  ).format(
    Number(
      valor || 0,
    ),
  );
}

function percentual(
  valor?: number | null,
) {
  if (valor === null || valor === undefined) {
    return "—";
  }

  return `${decimal(
    valor,
    2,
  )}%`;
}

function dataBr(
  valor?: string | null,
) {
  if (!valor) {
    return "-";
  }

  const data =
    new Date(
      `${valor.slice(0, 10)}T12:00:00`,
    );

  return new Intl.DateTimeFormat(
    "pt-BR",
  ).format(data);
}

function dataHora(
  valor?: string | null,
) {
  if (!valor) {
    return "-";
  }

  const data =
    new Date(valor);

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
  ).format(data);
}

function statusPt(
  valor?: string | null,
) {
  return rotuloStatusMeta(valor);
}

function Variacao({
  valor,
  inverso = false,
}: {
  valor?: number | null;
  inverso?: boolean;
}) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return (
      <span className="marketing-comparison neutral">
        —
      </span>
    );
  }

  const bom =
    inverso
      ? valor <= 0
      : valor >= 0;

  return (
    <span
      className={
        `marketing-comparison ${
          bom
            ? "positive"
            : "negative"
        }`
      }
    >
      {formatarVariacao(valor)}
    </span>
  );
}

// Série diária investimento x leads: legenda em linha própria
// acima, datas em linha própria abaixo, nenhum valor sobre o
// desenho (máximos vão na legenda). Investimento null (sem
// permissão) não desenha linha nem valor.
function Grafico({
  serie,
  mostrarInvestimento = true,
}: {
  serie: SerieDiariaPonto[];
  mostrarInvestimento?: boolean;
}) {
  const temInvestimento =
    mostrarInvestimento &&
    serie.some((item) => item.investimento !== null);

  const maxInvestimento = Math.max(
    ...serie.map((item) => item.investimento ?? 0),
    1,
  );

  const maxLeads = Math.max(
    ...serie.map((item) => item.leads),
    1,
  );

  const xDe = (indice: number) =>
    serie.length === 1
      ? 500
      : 45 + (indice / (serie.length - 1)) * 910;

  const yDe = (valor: number, maximo: number) =>
    215 - (valor / maximo) * 165;

  const pontosInvestimento = serie
    .map((item, indice) =>
      item.investimento === null
        ? null
        : `${xDe(indice)},${yDe(item.investimento, maxInvestimento)}`,
    )
    .filter(Boolean)
    .join(" ");

  const pontosLeads = serie
    .map(
      (item, indice) =>
        `${xDe(indice)},${yDe(item.leads, maxLeads)}`,
    )
    .join(" ");

  if (serie.length === 0) {
    return (
      <div className="marketing-empty">
        Nenhum dado para este período.
      </div>
    );
  }

  const passo = Math.max(1, Math.ceil(serie.length / 6));
  const marcadores = serie.filter(
    (_, indice) =>
      indice === 0 ||
      indice === serie.length - 1 ||
      indice % passo === 0,
  );

  return (
    <div className="marketing-chart">
      <div className="marketing-chart-legend">
        {temInvestimento && (
          <span>
            <i className="legend-investimento" />
            Investimento (máx. {brl(maxInvestimento)})
          </span>
        )}

        <span>
          <i className="legend-leads" />
          Leads (máx. {inteiro(maxLeads)})
        </span>
      </div>

      <svg
        viewBox="0 0 1000 260"
        preserveAspectRatio="none"
        role="img"
        aria-label="Investimento e leads por dia"
      >
        {[50, 90, 130, 170, 210].map((y) => (
          <line
            key={y}
            x1="40"
            y1={y}
            x2="960"
            y2={y}
            className="marketing-grid-line"
          />
        ))}

        {temInvestimento && pontosInvestimento && (
          <polyline
            points={pontosInvestimento}
            fill="none"
            className="marketing-line-investimento"
          />
        )}

        <polyline
          points={pontosLeads}
          fill="none"
          className="marketing-line-leads"
        />

        {serie.map((item, indice) => (
          <circle
            key={`${item.data}-${indice}`}
            cx={xDe(indice)}
            cy={yDe(item.leads, maxLeads)}
            r="4"
            className="marketing-point-leads"
          >
            <title>
              {dataBr(item.data)}
              {" — "}
              {inteiro(item.leads)} leads
              {temInvestimento
                ? ` — ${brl(item.investimento)}`
                : ""}
            </title>
          </circle>
        ))}
      </svg>

      <div className="marketing-chart-labels">
        {marcadores.map((item, indice) => (
          <span key={`${item.data}-${indice}`}>
            {dataBr(item.data)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Kpi({
  titulo,
  valor,
  detalhe,
  variacao,
  inverso,
}: {
  titulo: string;
  valor: string;
  detalhe: string;
  variacao?: number | null;
  inverso?: boolean;
}) {
  return (
    <article className="marketing-kpi">
      <span>
        {titulo}
      </span>

      <strong>
        {valor}
      </strong>

      <small>
        {detalhe}
      </small>

      {variacao !==
        undefined && (
        <Variacao
          valor={
            variacao
          }
          inverso={
            inverso
          }
        />
      )}
    </article>
  );
}

function CabecalhoOrdenavel({
  rotulo,
  campo,
  ordenacao,
  onOrdenar,
}: {
  rotulo: string;
  campo: string;
  ordenacao: { campo: string; direcao: DirecaoOrdenacao } | null;
  onOrdenar: (campo: string) => void;
}) {
  const ativo = ordenacao?.campo === campo;
  return (
    <th
      aria-sort={
        ativo
          ? ordenacao.direcao === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <button
        type="button"
        className="marketing-sort-button"
        aria-label={`Ordenar por ${rotulo}`}
        onClick={() => onOrdenar(campo)}
      >
        {rotulo}
        <span aria-hidden="true">
          {ativo ? (ordenacao.direcao === "asc" ? " ↑" : " ↓") : ""}
        </span>
      </button>
    </th>
  );
}

function Marketing() {
  const {
    usuario,
  } =
    useAuth();

  const permissoesLocais =
    permissoesMarketingUsuario(
      usuario?.perfil,
      usuario?.modulosPermitidos,
    );

  const [
    aba,
    setAba,
  ] =
    useState<Aba>(
      permissoesLocais.visao ||
        permissoesLocais.investimento
        ? "GERAL"
        : permissoesLocais.leads
          ? "LEADS"
          : "CONFIGURACAO",
    );

  const [catalogo, setCatalogo] =
    useState<CatalogoFiltro>("atual");

  const [ordenacao, setOrdenacao] = useState<{
    campo: string;
    direcao: DirecaoOrdenacao;
  } | null>(null);

  const [
    periodo,
    setPeriodo,
  ] =
    useState(
      "30",
    );

  const [
    inicio,
    setInicio,
  ] =
    useState("");

  const [
    fim,
    setFim,
  ] =
    useState("");

  const [
    campanhaId,
    setCampanhaId,
  ] =
    useState("");

  const [
    conjuntoId,
    setConjuntoId,
  ] =
    useState("");

  const [
    anuncioId,
    setAnuncioId,
  ] =
    useState("");

  const [
    status,
    setStatus,
  ] =
    useState("");

  const [
    objetivo,
    setObjetivo,
  ] =
    useState("");

  const [
    busca,
    setBusca,
  ] =
    useState("");

  const [
    dashboard,
    setDashboard,
  ] =
    useState<Dashboard | null>(
      null,
    );

  const [
    relatorioInteligencia,
    setRelatorioInteligencia,
  ] =
    useState<RelatorioInteligencia | null>(
      null,
    );

  const [
    carregandoInteligencia,
    setCarregandoInteligencia,
  ] =
    useState(false);



  const [
    statusMeta,
    setStatusMeta,
  ] =
    useState<StatusMeta | null>(
      null,
    );

  const [
    configuracao,
    setConfiguracao,
  ] =
    useState<ConfiguracaoMetaDados | null>(
      null,
    );

  const [
    carregandoConfiguracao,
    setCarregandoConfiguracao,
  ] =
    useState(true);

  const [
    erroConfiguracao,
    setErroConfiguracao,
  ] =
    useState("");

  const [
    contas,
    setContas,
  ] =
    useState<ContaMeta[]>(
      [],
    );

  const [
    selecionandoConta,
    setSelecionandoConta,
  ] =
    useState("");

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    conectando,
    setConectando,
  ] =
    useState(false);

  const [
    sincronizando,
    setSincronizando,
  ] =
    useState(false);

  const [
    erro,
    setErro,
  ] =
    useState("");

  const [
    sucesso,
    setSucesso,
  ] =
    useState("");

  const [
    detalhe,
    setDetalhe,
  ] =
    useState<DetalheAnuncio | null>(
      null,
    );

  const [
    detalheCarregando,
    setDetalheCarregando,
  ] =
    useState(false);

  // O backend confirma as permissoes do usuario; ADMIN tem tudo.
  const permissoes =
    usuario?.perfil === "ADMIN"
      ? permissoesLocais
      : configuracao?.permissoesUsuario ||
        permissoesLocais;

  const estadoConexao =
    configuracao?.conexao.estado;

  const temConexaoDados =
    estadoConexao
      ? estadoConexao !== "DESCONECTADO"
      : Boolean(statusMeta?.conectado);

  const temPermissaoDados =
    permissoes.visao ||
    permissoes.investimento ||
    permissoes.leads;

  function params() {
    const resultado:
      Record<
        string,
        string
      > = {};

    if (
      periodo ===
      "PERSONALIZADO"
    ) {
      if (inicio) {
        resultado.inicio =
          inicio;
      }

      if (fim) {
        resultado.fim =
          fim;
      }
    } else {
      resultado.dias =
        periodo;
    }

    if (campanhaId) {
      resultado.campanhaId =
        campanhaId;
    }

    if (conjuntoId) {
      resultado.conjuntoId =
        conjuntoId;
    }

    if (anuncioId) {
      resultado.anuncioId =
        anuncioId;
    }

    if (status) {
      resultado.status =
        status;
    }

    if (objetivo) {
      resultado.objetivo =
        objetivo;
    }

    resultado.catalogo = catalogo;

    return resultado;
  }

  async function carregarInteligencia() {
    try {
      setCarregandoInteligencia(
        true,
      );

      setErro("");

      const parametros:
        Record<
          string,
          string
        > = {};

      if (campanhaId) {
        parametros.campanhaId =
          campanhaId;
      }

      if (conjuntoId) {
        parametros.conjuntoId =
          conjuntoId;
      }

      if (anuncioId) {
        parametros.anuncioId =
          anuncioId;
      }

      if (status) {
        parametros.status =
          status;
      }

      if (objetivo) {
        parametros.objetivo =
          objetivo;
      }

      const resposta =
        await api.get(
          "/marketing/inteligencia",
          {
            params:
              parametros,
          },
        );

      setRelatorioInteligencia(
        resposta.data,
      );
    } catch (
      error: any
    ) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível gerar a análise inteligente do tráfego.",
          ),
        ),
      );
    } finally {
      setCarregandoInteligencia(
        false,
      );
    }
  }

  async function carregarDashboard() {
    try {
      setCarregando(
        true,
      );

      setErro("");

      const resposta =
        await api.get(
          "/marketing/gerencial",
          {
            params:
              params(),
          },
        );

      setDashboard(
        resposta.data,
      );
    } catch (
      error: any
    ) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível carregar o dashboard.",
          ),
        ),
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  async function carregarStatus() {
    try {
      const resposta =
        await api.get(
          "/marketing/meta/status",
        );

      const dados =
        resposta.data as StatusMeta;

      setStatusMeta(
        dados,
      );

      if (
        permissoesLocais.configuracao &&
        dados.autorizado &&
        !dados.conectado
      ) {
        const respostaContas =
          await api.get(
            "/marketing/meta/contas",
          );

        setContas(
          respostaContas
            .data
            ?.contas ||
            [],
        );
      } else {
        setContas([]);
      }
    } catch (
      error: any
    ) {
      setContas([]);

      console.error(
        "Erro ao carregar Meta:",
        error,
      );
    }
  }

  async function carregarConfiguracao() {
    try {
      setCarregandoConfiguracao(true);
      const resposta = await api.get(
        "/marketing/meta/configuracao",
      );
      const dados =
        resposta.data as ConfiguracaoMetaDados;
      setConfiguracao(dados);
      setErroConfiguracao("");
      return dados;
    } catch (error: any) {
      setConfiguracao(null);
      setErroConfiguracao(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível carregar a configuração do Marketing.",
          ),
        ),
      );
      return null;
    } finally {
      setCarregandoConfiguracao(false);
    }
  }

  async function atualizarTudo() {
    const [dados] = await Promise.all([
      carregarConfiguracao(),
      carregarStatus(),
    ]);
    // Desconectado nao busca dashboard: o historico fica na
    // aba Configuracao e nenhum erro falso aparece na tela.
    if (
      !dados ||
      dados.conexao.estado !== "DESCONECTADO"
    ) {
      await carregarDashboard();
    }
  }

  useEffect(
    () => {
      carregarStatus();
      carregarConfiguracao();
    },
    [],
  );

  useEffect(
    () => {
      if (!temConexaoDados) return;
      // Leads/Funil têm chamadas próprias, só com permissão.
      if (aba === "LEADS" || aba === "FUNIL") return;
      const timer =
        window.setTimeout(
          () => {
            carregarDashboard();
          },
          180,
        );

      return () =>
        window.clearTimeout(
          timer,
        );
    },
    [
      periodo,
      inicio,
      fim,
      campanhaId,
      conjuntoId,
      anuncioId,
      status,
      objetivo,
      catalogo,
      aba,
      temConexaoDados,
    ],
  );

  // Aba fora da permissao volta para uma aba permitida.
  useEffect(
    () => {
      if (
        aba === "CONFIGURACAO" &&
        !permissoes.configuracao
      ) {
        setAba("GERAL");
      } else if (
        aba === "INTELIGENCIA" &&
        !permissoes.investimento
      ) {
        setAba("GERAL");
      } else if (
        (aba === "LEADS" || aba === "FUNIL") &&
        !permissoes.leads
      ) {
        setAba("GERAL");
      } else if (
        aba !== "CONFIGURACAO" &&
        !temPermissaoDados &&
        permissoes.configuracao
      ) {
        setAba("CONFIGURACAO");
      }
    },
    [
      aba,
      permissoes.configuracao,
      permissoes.investimento,
      permissoes.leads,
      temPermissaoDados,
    ],
  );

  // EFEITO_INTELIGENCIA_MARKETING_V1
  useEffect(
    () => {
      if (aba !== "INTELIGENCIA" || !temConexaoDados) {
        return;
      }

      const timer =
        window.setTimeout(
          () => {
            carregarInteligencia();
          },
          150,
        );

      return () =>
        window.clearTimeout(
          timer,
        );
    },
    [
      aba,
      campanhaId,
      conjuntoId,
      anuncioId,
      status,
      objetivo,
    ],
  );

  const conjuntosDisponiveis =
    useMemo(
      () =>
        (
          dashboard
            ?.filtros
            ?.conjuntos ||
          []
        ).filter(
          (item) =>
            !campanhaId ||
            item
              .campanhaMetaId ===
              campanhaId,
        ),
      [
        dashboard,
        campanhaId,
      ],
    );

  const anunciosDisponiveis =
    useMemo(
      () =>
        (
          dashboard
            ?.filtros
            ?.anuncios ||
          []
        ).filter(
          (item) =>
            (
              !campanhaId ||
              item
                .campanhaMetaId ===
                campanhaId
            ) &&
            (
              !conjuntoId ||
              item
                .conjuntoMetaId ===
                conjuntoId
            ),
        ),
      [
        dashboard,
        campanhaId,
        conjuntoId,
      ],
    );

  function selecionarCampanha(
    valor: string,
  ) {
    setCampanhaId(
      valor,
    );

    setConjuntoId(
      "",
    );

    setAnuncioId(
      "",
    );
  }

  function selecionarConjunto(
    valor: string,
  ) {
    setConjuntoId(
      valor,
    );

    setAnuncioId(
      "",
    );
  }

  async function selecionarContaMeta(
    conta: ContaMeta,
  ) {
    try {
      setSelecionandoConta(
        conta.id,
      );

      setErro("");
      setSucesso("");

      await api.put(
        "/marketing/meta/conta",
        {
          adAccountId:
            conta.id,
        },
      );

      setContas([]);

      setSucesso(
        `Conta ${conta.name || conta.id} conectada com sucesso.`,
      );

      await atualizarTudo();
    } catch (
      error: any
    ) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível selecionar a conta de anúncios.",
          ),
        ),
      );
    } finally {
      setSelecionandoConta(
        "",
      );
    }
  }

  async function conectarMeta() {
    try {
      setConectando(
        true,
      );

      setErro("");
      setSucesso("");

      const resposta =
        await api.get(
          "/marketing/meta/oauth-url",
        );

      const url =
        resposta.data
          ?.url;

      if (!url) {
        throw new Error(
          "URL de autorização Meta não recebida.",
        );
      }

      window.location.href =
        url;
    } catch (
      error: any
    ) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível iniciar a conexão com a Meta.",
          ),
        ),
      );

      setConectando(
        false,
      );
    }
  }

  async function sincronizar() {
    try {
      setSincronizando(true);
      setErro("");
      setSucesso("");

      const resposta = await api.post(
        "/marketing/meta/sincronizar",
        {},
        { timeout: 120000 },
      );

      setSucesso(resumoSincronizacao(resposta.data));
      await atualizarTudo();
    } catch (error: any) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível sincronizar com a Meta.",
          ),
        ),
      );
      // Atualiza estado/ultimo erro sem recarregar a pagina.
      await carregarConfiguracao();
    } finally {
      setSincronizando(false);
    }
  }

  async function abrirAnuncio(
    metaId: string,
  ) {
    try {
      setDetalheCarregando(
        true,
      );

      setErro("");

      const parametros:
        Record<
          string,
          string
        > = {};

      if (
        periodo ===
        "PERSONALIZADO"
      ) {
        if (inicio) {
          parametros.inicio =
            inicio;
        }

        if (fim) {
          parametros.fim =
            fim;
        }
      } else {
        parametros.dias =
          periodo;
      }

      const resposta =
        await api.get(
          `/marketing/gerencial/anuncios/${encodeURIComponent(
            metaId,
          )}`,
          {
            params:
              parametros,
          },
        );

      setDetalhe(
        resposta.data,
      );
    } catch (
      error: any
    ) {
      setErro(
        textoErroMeta(
          extrairErroMeta(error, "Erro ao abrir anúncio."),
        ),
      );
    } finally {
      setDetalheCarregando(
        false,
      );
    }
  }

  function limparFiltros() {
    setCampanhaId("");
    setConjuntoId("");
    setAnuncioId("");
    setStatus("");
    setObjetivo("");
    setBusca("");
    setCatalogo("atual");
    setOrdenacao(null);
  }

  function alternarOrdenacao(campo: string) {
    setOrdenacao((atual) =>
      atual?.campo === campo
        ? {
            campo,
            direcao: atual.direcao === "asc" ? "desc" : "asc",
          }
        : { campo, direcao: "desc" },
    );
  }

  function ordenarTabela(itens: RankingItem[]) {
    if (!ordenacao) return itens;
    return ordenarPorCampo(
      itens as unknown as Array<Record<string, unknown>>,
      ordenacao.campo,
      ordenacao.direcao,
    ) as unknown as RankingItem[];
  }

  const indicadores =
    dashboard
      ?.indicadores;

  const filtroBusca = busca.trim();

  function filtrarBusca(
    itens:
      RankingItem[],
  ) {
    if (
      !filtroBusca
    ) {
      return itens;
    }

    return itens.filter((item) =>
      textoCorrespondeBusca(`${item.nome} ${item.metaId}`, filtroBusca),
    );
  }

  const campanhasTabela = ordenarTabela(
    filtrarBusca(
      dashboard
        ?.rankings
        ?.campanhas ||
        [],
    ),
  );

  const conjuntosTabela = ordenarTabela(
    filtrarBusca(
      dashboard
        ?.rankings
        ?.conjuntos ||
        [],
    ),
  );

  const anunciosTabela = ordenarTabela(
    filtrarBusca(
      dashboard
        ?.rankings
        ?.anuncios ||
        [],
    ),
  );

  return (
    <div className="marketing-page marketing-v3">
      <header className="marketing-header">
        <div>
          <span className="marketing-eyebrow">
            Inteligência de marketing
          </span>

          <h1>
            Marketing
          </h1>

        </div>

        <div className="marketing-header-actions">
          {(() => {
            const selo = estadoConexao
              ? seloConexaoMeta(
                  estadoConexao,
                  configuracao?.conexao.nomeConta,
                )
              : statusMeta?.autorizado && !statusMeta?.conectado
                ? {
                    texto: "Meta autorizada • escolha a conta",
                    classe: "desconectado" as const,
                  }
                : seloConexaoMeta(
                    statusMeta?.conectado
                      ? "CONECTADO"
                      : "DESCONECTADO",
                    statusMeta?.integracao?.nomeConta,
                  );
            return (
              <div
                className={
                  selo.classe === "conectado"
                    ? "marketing-status marketing-status-connected"
                    : selo.classe === "erro"
                      ? "marketing-status marketing-status-error"
                      : "marketing-status"
                }
              >
                <span className="marketing-status-dot" />
                {selo.texto}
              </div>
            );
          })()}

          {permissoes.configuracao &&
            estadoConexao === "DESCONECTADO" &&
            statusMeta?.configurado &&
            !statusMeta?.autorizado && (
            <button
              type="button"
              className="marketing-primary-button"
              disabled={conectando}
              onClick={conectarMeta}
            >
              {conectando ? "Conectando..." : "Conectar Meta"}
            </button>
          )}

          {permissoes.configuracao &&
            temConexaoDados && (
            <button
              type="button"
              className="marketing-primary-button"
              disabled={sincronizando}
              onClick={sincronizar}
            >
              {sincronizando
                ? "Sincronizando..."
                : "Sincronizar Meta"}
            </button>
          )}
        </div>
      </header>

      {erro && (
        <div role="alert" className="marketing-error">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="marketing-success">
          {sucesso}
        </div>
      )}

      {/* Seleção da conta de anúncios */}
      {permissoes.configuracao &&
        statusMeta?.autorizado &&
        !statusMeta?.conectado &&
        contas.length > 0 && (
        <section className="marketing-account-panel">
          <div className="marketing-account-panel-header">
            <div>
              <span className="marketing-eyebrow">
                Meta Ads
              </span>

              <h2>
                Escolha a conta de anúncios
              </h2>

            </div>

            <span className="marketing-account-count">
              {contas.length} {contas.length === 1 ? "conta" : "contas"}
            </span>
          </div>

          <div className="marketing-account-grid">
            {contas.map(
              (conta) => (
                <button
                  type="button"
                  key={conta.id}
                  className="marketing-account-card"
                  disabled={
                    Boolean(
                      selecionandoConta,
                    )
                  }
                  onClick={() =>
                    selecionarContaMeta(
                      conta,
                    )
                  }
                >
                  <div>
                    <strong>
                      {conta.name ||
                        "Conta de anúncios"}
                    </strong>

                    <span>
                      {conta.id}
                    </span>
                  </div>

                  <div className="marketing-account-card-meta">
                    {conta.currency && (
                      <span>
                        {conta.currency}
                      </span>
                    )}

                    {conta.timezone_name && (
                      <span>
                        {conta.timezone_name}
                      </span>
                    )}
                  </div>

                  <b>
                    {selecionandoConta ===
                    conta.id
                      ? "Selecionando..."
                      : "Usar esta conta"}
                  </b>
                </button>
              ),
            )}
          </div>
        </section>
      )}

      <nav className="marketing-tabs">
        {(
          [
            ...(temPermissaoDados
              ? ([
                  ["GERAL", "Visão Geral"],
                  ["CAMPANHAS", "Campanhas"],
                  ["CONJUNTOS", "Conjuntos"],
                  ["ANUNCIOS", "Anúncios"],
                ] as Array<[Aba, string]>)
              : []),
            ...(permissoes.leads
              ? ([
                  ["LEADS", "Leads"],
                  ["FUNIL", "Funil"],
                ] as Array<[Aba, string]>)
              : []),
            ...(temPermissaoDados && permissoes.investimento
              ? ([["INTELIGENCIA", "Inteligência"]] as Array<
                  [Aba, string]
                >)
              : []),
            ...(permissoes.configuracao
              ? ([["CONFIGURACAO", "Configuração"]] as Array<
                  [Aba, string]
                >)
              : []),
          ] as Array<[Aba, string]>
        ).map(([valor, label]) => (
          <button
            key={valor}
            type="button"
            className={aba === valor ? "active" : ""}
            onClick={() => setAba(valor)}
          >
            {label}
          </button>
        ))}
      </nav>

      {aba === "CONFIGURACAO" && permissoes.configuracao ? (
        <ConfiguracaoMeta
          configuracao={configuracao}
          carregando={carregandoConfiguracao}
          erroCarregamento={erroConfiguracao}
          onRecarregar={() => void carregarConfiguracao()}
          onAtualizar={atualizarTudo}
        />
      ) : !temConexaoDados ? (
        <section className="marketing-filter-panel">
          <h2>Meta ainda não conectada nesta clínica</h2>
        </section>
      ) : (
        <>
      <section className="marketing-filter-panel">
        <div className="marketing-filter-header">
          <div>
            <span className="marketing-eyebrow">
              Filtros globais
            </span>

            <h2>
              Filtros
            </h2>
          </div>

          <button
            type="button"
            className="marketing-link-button"
            onClick={
              limparFiltros
            }
          >
            Limpar filtros
          </button>
        </div>

        <div className="marketing-filters">
          <label>
            <span>
              Período
            </span>

            <select
              value={
                periodo
              }
              onChange={(
                event,
              ) =>
                setPeriodo(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="1">
                Hoje
              </option>

              <option value="7">
                Últimos 7 dias
              </option>

              <option value="30">
                Últimos 30 dias
              </option>

              <option value="90">
                Últimos 90 dias
              </option>

              <option value="PERSONALIZADO">
                Personalizado
              </option>
            </select>
          </label>

          {periodo ===
            "PERSONALIZADO" && (
            <>
              <label>
                <span>
                  Início
                </span>

                <input
                  type="date"
                  value={
                    inicio
                  }
                  onChange={(
                    event,
                  ) =>
                    setInicio(
                      event
                        .target
                        .value,
                    )
                  }
                />
              </label>

              <label>
                <span>
                  Fim
                </span>

                <input
                  type="date"
                  value={
                    fim
                  }
                  onChange={(
                    event,
                  ) =>
                    setFim(
                      event
                        .target
                        .value,
                    )
                  }
                />
              </label>
            </>
          )}

          <label>
            <span>Catálogo</span>
            <select
              value={catalogo}
              onChange={(event) =>
                setCatalogo(event.target.value as CatalogoFiltro)
              }
            >
              {OPCOES_CATALOGO.map((opcao) => (
                <option key={opcao.valor} value={opcao.valor}>
                  {opcao.rotulo}
                </option>
              ))}
            </select>
          </label>

          {aba !== "LEADS" && aba !== "FUNIL" && (
            <>
          <label>
            <span>
              Campanha
            </span>

            <select
              value={
                campanhaId
              }
              onChange={(
                event,
              ) =>
                selecionarCampanha(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todas
              </option>

              {dashboard
                ?.filtros
                ?.campanhas
                ?.map(
                  (
                    item,
                  ) => (
                    <option
                      key={
                        item.metaId
                      }
                      value={
                        item.metaId
                      }
                    >
                      {
                        item.nome
                      }
                    </option>
                  ),
                )}
            </select>
          </label>

          <label>
            <span>
              Conjunto
            </span>

            <select
              value={
                conjuntoId
              }
              onChange={(
                event,
              ) =>
                selecionarConjunto(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              {conjuntosDisponiveis.map(
                (
                  item,
                ) => (
                  <option
                    key={
                      item.metaId
                    }
                    value={
                      item.metaId
                    }
                  >
                    {
                      item.nome
                    }
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Anúncio
            </span>

            <select
              value={
                anuncioId
              }
              onChange={(
                event,
              ) =>
                setAnuncioId(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              {anunciosDisponiveis.map(
                (
                  item,
                ) => (
                  <option
                    key={
                      item.metaId
                    }
                    value={
                      item.metaId
                    }
                  >
                    {
                      item.nome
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
              value={
                status
              }
              onChange={(
                event,
              ) =>
                setStatus(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              <option value="ACTIVE">
                Ativos
              </option>

              <option value="PAUSED">
                Pausados
              </option>

              <option value="ARCHIVED">
                Arquivados
              </option>
            </select>
          </label>

          <label>
            <span>
              Objetivo
            </span>

            <select
              value={
                objetivo
              }
              onChange={(
                event,
              ) =>
                setObjetivo(
                  event
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              {dashboard
                ?.filtros
                ?.objetivos
                ?.map(
                  (
                    item,
                  ) => (
                    <option
                      key={
                        item
                      }
                      value={
                        item
                      }
                    >
                      {rotuloObjetivoMeta(item)}
                    </option>
                  ),
                )}
            </select>
          </label>
            </>
          )}
        </div>
      </section>

      {dashboard &&
        aba !== "LEADS" &&
        aba !== "FUNIL" && (
        <div className="marketing-period-line">
          Período analisado:
          {" "}
          <strong>
            {dataBr(
              dashboard
                .periodo
                .inicio,
            )}
          </strong>
          {" até "}
          <strong>
            {dataBr(
              dashboard
                .periodo
                .fim,
            )}
          </strong>

          {dashboard.comparativo?.periodoAnterior?.inicio && (
            <span className="marketing-period-anterior">
              Anterior:{" "}
              <strong>
                {dataBr(dashboard.comparativo.periodoAnterior.inicio)}
              </strong>
              {" até "}
              <strong>
                {dataBr(dashboard.comparativo.periodoAnterior.fim)}
              </strong>
            </span>
          )}

          {dashboard.catalogo && (
            <span className="marketing-period-anterior">
              Catálogo:{" "}
              <strong>
                {rotuloCatalogo(dashboard.catalogo.filtro || catalogo)}
              </strong>
              {dashboard.catalogo.totais && (
                <>
                  {" "}• Atual {inteiro(dashboard.catalogo.totais.atual)}
                  {" "}• Histórico{" "}
                  {inteiro(dashboard.catalogo.totais.historico)}
                </>
              )}
              {dashboard.catalogo.snapshotEm && (
                <>
                  {" "}• Snapshot{" "}
                  {dataHora(dashboard.catalogo.snapshotEm)}
                </>
              )}
            </span>
          )}

          <span>
            Última sincronização Meta:
            {" "}
            {dataHora(
              configuracao?.conexao
                .ultimaSincronizacao ||
                statusMeta
                  ?.integracao
                  ?.ultimaSincronizacao,
            )}
          </span>
        </div>
      )}

      {carregando &&
      !dashboard &&
      aba !== "LEADS" &&
      aba !== "FUNIL" ? (
        <div className="marketing-loading">
          Carregando dashboard...
        </div>
      ) : null}

      {(aba === "LEADS" || aba === "FUNIL") &&
        permissoes.leads && (
          <LeadsFunil
            modo={aba}
            inicio={periodoParaDatas(periodo, inicio, fim).inicio}
            fim={periodoParaDatas(periodo, inicio, fim).fim}
            catalogo={catalogo}
            campanhaMetaId={campanhaId}
            mostrarInvestimento={permissoes.investimento}
          />
        )}

      {dashboard &&
        aba ===
          "GERAL" && (
          <>
            <section className="marketing-kpi-grid">
              {permissoes.investimento && (
              <Kpi
                titulo="Investimento"
                valor={brl(
                  indicadores
                    ?.investimento,
                )}
                detalhe="Valor investido no período"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["investimento", "investimentoCentavos"],
                  dashboard.comparacao?.investimento,
                )}
              />
              )}

              <Kpi
                titulo="Leads"
                valor={inteiro(
                  indicadores
                    ?.leads,
                )}
                detalhe="Leads atribuídos pela Meta"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["leads"],
                  dashboard.comparacao?.leads,
                )}
              />

              {permissoes.investimento && (
              <Kpi
                titulo="CPL"
                valor={brl(
                  indicadores
                    ?.cpl,
                )}
                detalhe="Custo médio por lead"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["cpl", "cplCentavos"],
                  dashboard.comparacao?.cpl,
                )}
                inverso
              />
              )}

              <Kpi
                titulo="Conversas"
                valor={inteiro(
                  indicadores
                    ?.mensagens,
                )}
                detalhe="Conversas iniciadas"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["conversas", "mensagens"],
                  dashboard.comparacao?.mensagens,
                )}
              />

              <Kpi
                titulo="Cliques"
                valor={inteiro(
                  indicadores
                    ?.cliques,
                )}
                detalhe="Cliques registrados"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["cliques"],
                  dashboard.comparacao?.cliques,
                )}
              />

              <Kpi
                titulo="CTR"
                valor={percentual(
                  indicadores
                    ?.ctr,
                )}
                detalhe="Taxa de cliques"
                variacao={variacaoKpi(
                  dashboard.comparativo,
                  ["ctr"],
                  dashboard.comparacao?.ctr,
                )}
              />

              {permissoes.investimento && (
              <Kpi
                titulo="CPC"
                valor={brl(
                  indicadores
                    ?.cpc,
                )}
                detalhe="Custo por clique"
              />
              )}

              {permissoes.investimento && (
              <Kpi
                titulo="CPM"
                valor={brl(
                  indicadores
                    ?.cpm,
                )}
                detalhe="Custo por mil impressões"
              />
              )}

              <Kpi
                titulo="Alcance"
                valor={inteiro(
                  indicadores
                    ?.alcance,
                )}
                detalhe="Pessoas alcançadas"
              />

              <Kpi
                titulo="Impressões"
                valor={inteiro(
                  indicadores
                    ?.impressoes,
                )}
                detalhe="Exibições dos anúncios"
              />

              <Kpi
                titulo="Frequência"
                valor={decimal(
                  indicadores
                    ?.frequencia,
                  2,
                )}
                detalhe="Média de exibições por pessoa"
              />

              <Kpi
                titulo="Anúncios ativos"
                valor={`${inteiro(
                  indicadores
                    ?.anunciosAtivos,
                )} / ${inteiro(
                  indicadores
                    ?.anuncios,
                )}`}
                detalhe="Ativos no filtro atual"
              />
            </section>

            <section className="marketing-dashboard-columns">
              <article className="marketing-panel marketing-chart-panel">
                <div className="marketing-panel-header">
                  <div>
                    <span className="marketing-eyebrow">
                      Performance
                    </span>

                    <h2>
                      Evolução diária
                    </h2>
                  </div>

                  <span className="marketing-badge">
                    {dashboard
                      .periodo
                      .dias} dias
                  </span>
                </div>

                <Grafico
                  serie={normalizarSerieDiaria(
                    dashboard.serieDiaria,
                  )}
                  mostrarInvestimento={
                    permissoes.investimento
                  }
                />
              </article>

              <article className="marketing-panel">
                <span className="marketing-eyebrow">
                  Inteligência Gerencial
                </span>

                <h2>
                  Destaques
                </h2>

                <div className="marketing-intelligence-list">
                  <div>
                    <span>
                      Melhor anúncio
                    </span>

                    <strong>
                      {dashboard
                        .inteligencia
                        .melhorAnuncio
                        ?.nome ||
                        "Sem dados"}
                    </strong>

                    <small>
                      {dashboard
                        .inteligencia
                        .melhorAnuncio
                        ? permissoes.investimento
                          ? `${inteiro(dashboard.inteligencia.melhorAnuncio.leads)} leads • CPL ${brl(
                              dashboard
                                .inteligencia
                                .melhorAnuncio
                                .cpl,
                            )}`
                          : `${inteiro(dashboard.inteligencia.melhorAnuncio.leads)} leads`
                        : "Aguardando histórico"}
                    </small>
                  </div>

                  {permissoes.investimento && (
                  <div>
                    <span>
                      Menor CPL
                    </span>

                    <strong>
                      {dashboard
                        .inteligencia
                        .menorCpl
                        ?.nome ||
                        "Sem dados"}
                    </strong>

                    <small>
                      {dashboard
                        .inteligencia
                        .menorCpl
                        ? brl(
                            dashboard
                              .inteligencia
                              .menorCpl
                              .cpl,
                          )
                        : "Aguardando leads"}
                    </small>
                  </div>
                  )}

                  {permissoes.investimento && (
                  <div>
                    <span>
                      Maior gasto sem lead
                    </span>

                    <strong>
                      {dashboard
                        .inteligencia
                        .gastoSemLead
                        ?.nome ||
                        "Nenhum"}
                    </strong>

                    <small>
                      {dashboard
                        .inteligencia
                        .gastoSemLead
                        ? `${brl(
                            dashboard
                              .inteligencia
                              .gastoSemLead
                              .investimento,
                          )} investidos`
                        : "Nenhum desperdício identificado"}
                    </small>
                  </div>
                  )}

                  <div>
                    <span>
                      Melhor campanha
                    </span>

                    <strong>
                      {dashboard
                        .inteligencia
                        .melhorCampanha
                        ?.nome ||
                        "Sem dados"}
                    </strong>

                    <small>
                      {dashboard
                        .inteligencia
                        .melhorCampanha
                        ? `${inteiro(dashboard.inteligencia.melhorCampanha.leads)} leads`
                        : "Aguardando histórico"}
                    </small>
                  </div>

                  <div>
                    <span>
                      Melhor dia
                    </span>

                    <strong>
                      {dashboard
                        .inteligencia
                        .melhorDia
                        ? dataBr(
                            dashboard
                              .inteligencia
                              .melhorDia
                              .data,
                          )
                        : "Sem dados"}
                    </strong>

                    <small>
                      {dashboard
                        .inteligencia
                        .melhorDia
                        ? permissoes.investimento
                          ? `CPL ${brl(
                              dashboard
                                .inteligencia
                                .melhorDia
                                .cpl,
                            )}`
                          : `${inteiro(dashboard.inteligencia.melhorDia.leads)} leads`
                        : "Aguardando histórico"}
                    </small>
                  </div>
                </div>
              </article>
            </section>

            {permissoes.investimento && (
            <section className="marketing-dashboard-columns equal">
              <article className="marketing-panel">
                <div className="marketing-panel-header">
                  <div>
                    <span className="marketing-eyebrow">
                      Ranking
                    </span>

                    <h2>
                      Campanhas com maior investimento
                    </h2>
                  </div>

                  <button
                    type="button"
                    className="marketing-link-button"
                    onClick={() =>
                      setAba(
                        "CAMPANHAS",
                      )
                    }
                  >
                    Ver todas
                  </button>
                </div>

                <div className="marketing-ranking-list">
                  {dashboard
                    .rankings
                    .campanhas
                    .slice(
                      0,
                      5,
                    )
                    .map(
                      (
                        item,
                        indice,
                      ) => (
                        <div
                          key={
                            item.metaId
                          }
                        >
                          <b>
                            {indice +
                              1}
                          </b>

                          <span>
                            <strong>
                              {
                                item.nome
                              }
                            </strong>

                            <small>
                              {inteiro(item.leads)}{" "}
                              leads • CPL{" "}
                              {brl(
                                item.cpl,
                              )}
                            </small>
                          </span>

                          <em>
                            {brl(
                              item.investimento,
                            )}
                          </em>
                        </div>
                      ),
                    )}
                </div>
              </article>

              <article className="marketing-panel">
                <div className="marketing-panel-header">
                  <div>
                    <span className="marketing-eyebrow">
                      Ranking
                    </span>

                    <h2>
                      Anúncios com maior investimento
                    </h2>
                  </div>

                  <button
                    type="button"
                    className="marketing-link-button"
                    onClick={() =>
                      setAba(
                        "ANUNCIOS",
                      )
                    }
                  >
                    Ver todos
                  </button>
                </div>

                <div className="marketing-ranking-list">
                  {dashboard
                    .rankings
                    .anuncios
                    .slice(
                      0,
                      5,
                    )
                    .map(
                      (
                        item,
                        indice,
                      ) => (
                        <button
                          type="button"
                          className="ranking-button"
                          key={
                            item.metaId
                          }
                          onClick={() =>
                            abrirAnuncio(
                              item.metaId,
                            )
                          }
                        >
                          <b>
                            {indice +
                              1}
                          </b>

                          <span>
                            <strong>
                              {
                                item.nome
                              }
                            </strong>

                            <small>
                              {inteiro(item.leads)}{" "}
                              leads • CTR{" "}
                              {percentual(
                                item.ctr,
                              )}
                            </small>
                          </span>

                          <em>
                            {brl(
                              item.investimento,
                            )}
                          </em>
                        </button>
                      ),
                    )}
                </div>
              </article>
            </section>
            )}
          </>
        )}

      {/* PAINEL_INTELIGENCIA_MARKETING_V1 */}
      {aba ===
        "INTELIGENCIA" && (
        <section className="marketing-ai-page">
          {carregandoInteligencia &&
          !relatorioInteligencia ? (
            <div className="marketing-loading">
              Analisando campanhas, anúncios e tendências...
            </div>
          ) : relatorioInteligencia ? (
            <>
              <section className="marketing-ai-hero">
                <div>
                  <span className="marketing-eyebrow">
                    Diagnóstico automático
                  </span>

                  <h2>
                    Relatório de Inteligência de Tráfego
                  </h2>

                </div>

                <div
                  className={`marketing-health ${
                    relatorioInteligencia
                      .saude
                      .status
                      .toLowerCase()
                  }`}
                >
                  <strong>
                    {
                      relatorioInteligencia
                        .saude
                        .score
                    }
                  </strong>

                  <span>
                    /100
                  </span>

                  <small>
                    {
                      relatorioInteligencia
                        .saude
                        .status ===
                      "SAUDAVEL"
                        ? "Tráfego saudável"
                        : relatorioInteligencia
                            .saude
                            .status ===
                          "ATENCAO"
                          ? "Requer atenção"
                          : "Situação crítica"
                    }
                  </small>
                </div>
              </section>

              {relatorioInteligencia
                .saude
                .fatores &&
                relatorioInteligencia
                  .saude
                  .fatores
                  .length > 0 && (
                <section className="marketing-score-explanation">
                  <span className="marketing-eyebrow">
                    Como a nota foi calculada
                  </span>

                  <div className="marketing-score-factors">
                    {relatorioInteligencia
                      .saude
                      .fatores
                      .map(
                        (
                          fator,
                          indice,
                        ) => (
                          <div key={indice}>
                            <strong
                              className={
                                fator.impacto >= 0
                                  ? "positivo"
                                  : "negativo"
                              }
                            >
                              {fator.impacto > 0
                                ? "+"
                                : ""}
                              {fator.impacto}
                            </strong>

                            <div>
                              <b>
                                {fator.rotulo}
                              </b>

                              <span>
                                {fator.detalhe}
                              </span>
                            </div>
                          </div>
                        ),
                      )}
                  </div>
                </section>
              )}

              <section className="marketing-ai-summary-grid">
                <article className="marketing-panel">
                  <span className="marketing-eyebrow">
                    Resumo executivo
                  </span>

                  <h2>
                    O que os números estão dizendo
                  </h2>

                  <div className="marketing-ai-summary">
                    {relatorioInteligencia
                      .resumoExecutivo
                      .map(
                        (
                          texto,
                          indice,
                        ) => (
                          <p key={indice}>
                            {texto}
                          </p>
                        ),
                      )}
                  </div>
                </article>

                <article className="marketing-panel">
                  <span className="marketing-eyebrow">
                    Ações identificadas
                  </span>

                  <h2>
                    Prioridades
                  </h2>

                  <div className="marketing-ai-counts">
                    <div className="scale">
                      <strong>
                        {
                          relatorioInteligencia
                            .totais
                            .escalar
                        }
                      </strong>
                      <span>
                        Escalar
                      </span>
                    </div>

                    <div className="optimize">
                      <strong>
                        {
                          relatorioInteligencia
                            .totais
                            .otimizar
                        }
                      </strong>
                      <span>
                        Otimizar
                      </span>
                    </div>

                    <div className="review">
                      <strong>
                        {
                          relatorioInteligencia
                            .totais
                            .revisar
                        }
                      </strong>
                      <span>
                        Revisar
                      </span>
                    </div>

                    <div>
                      <strong>
                        {
                          relatorioInteligencia
                            .totais
                            .manter
                        }
                      </strong>
                      <span>
                        Manter
                      </span>
                    </div>
                  </div>
                </article>
              </section>

              <section className="marketing-panel">
                <div className="marketing-panel-header">
                  <div>
                    <span className="marketing-eyebrow">
                      Recomendações automáticas
                    </span>

                    <h2>
                      O que fazer para gerar mais leads
                    </h2>
                  </div>

                  <span className="marketing-badge">
                    {
                      relatorioInteligencia
                        .totais
                        .recomendacoes
                    }{" "}
                    recomendações
                  </span>
                </div>

                <div className="marketing-ai-recommendations">
                  {relatorioInteligencia
                    .recomendacoes
                    .length === 0 ? (
                    <div className="marketing-empty">
                      Nenhuma recomendação relevante foi encontrada
                      com os dados disponíveis.
                    </div>
                  ) : (
                    relatorioInteligencia
                      .recomendacoes
                      .map(
                        (
                          item,
                          indice,
                        ) => (
                          <article
                            className={`marketing-ai-recommendation ${item.categoria.toLowerCase()}`}
                            key={`${item.tipo}-${item.entidade?.metaId || indice}`}
                          >
                            <div className="marketing-ai-rec-top">
                              <div>
                                <span
                                  className={`marketing-ai-priority ${item.prioridade.toLowerCase()}`}
                                >
                                  Prioridade{" "}
                                  {rotuloPrioridade(item.prioridade)}
                                </span>

                                <span className="marketing-ai-category">
                                  {rotuloAcaoInteligencia(item.categoria)}
                                </span>
                              </div>

                              <span className="marketing-ai-confidence">
                                Confiança:{" "}
                                {
                                  item.confianca
                                }
                              </span>
                            </div>

                            <h3>
                              {item.titulo}
                            </h3>

                            {item.entidade?.contexto && (
                              <div className="marketing-ai-context">
                                <span>
                                  {item.entidade.contexto}
                                </span>

                                {item.entidade.statusTexto && (
                                  <b>
                                    {item.entidade.statusTexto}
                                  </b>
                                )}
                              </div>
                            )}

                            <p>
                              {item.descricao}
                            </p>

                            {item.metricas && (
                              <div className="marketing-ai-metrics">
                                <span>
                                  Investimento
                                  <strong>
                                    {brl(
                                      item
                                        .metricas
                                        .investimento,
                                    )}
                                  </strong>
                                </span>

                                <span>
                                  Leads
                                  <strong>
                                    {
                                      item
                                        .metricas
                                        .leads
                                    }
                                  </strong>
                                </span>

                                <span>
                                  CPL
                                  <strong>
                                    {brl(
                                      item
                                        .metricas
                                        .cpl,
                                    )}
                                  </strong>
                                </span>

                                <span>
                                  CTR
                                  <strong>
                                    {percentual(
                                      item
                                        .metricas
                                        .ctr,
                                    )}
                                  </strong>
                                </span>
                              </div>
                            )}

                            <div className="marketing-ai-action">
                              <strong>
                                Ação recomendada
                              </strong>

                              <p>
                                {item.acao}
                              </p>
                            </div>

                            <div className="marketing-ai-impact">
                              <strong>
                                Objetivo:
                              </strong>
                              {" "}
                              {item.impacto}
                            </div>
                          </article>
                        ),
                      )
                  )}
                </div>
              </section>

              <section className="marketing-panel">
                <span className="marketing-eyebrow">
                  Plano de ação
                </span>

                <h2>
                  Ordem recomendada de execução
                </h2>

                <div className="marketing-action-plan">
                  {relatorioInteligencia
                    .planoAcao
                    .map(
                      (
                        item,
                      ) => (
                        <div
                          key={
                            item.ordem
                          }
                        >
                          <b>
                            {
                              item.ordem
                            }
                          </b>

                          <div>
                            <span>
                              {
                                rotuloAcaoInteligencia(item.categoria)
                              }{" "}
                              • prioridade{" "}
                              {rotuloPrioridade(item.prioridade)}
                            </span>

                            <strong>
                              {
                                item.titulo
                              }
                            </strong>

                            {item.entidade?.contexto && (
                              <small className="marketing-plan-context">
                                {
                                  item.entidade.contexto
                                }
                                {item.entidade.statusTexto
                                  ? ` • ${item.entidade.statusTexto}`
                                  : ""}
                              </small>
                            )}

                            <p>
                              {item.acao}
                            </p>

                            <small>
                              Reavaliar em:{" "}
                              {
                                item.reavaliarEm
                              }
                            </small>
                          </div>
                        </div>
                      ),
                    )}
                </div>
              </section>

            </>
          ) : (
            <div className="marketing-empty">
              Não foi possível gerar o relatório.
            </div>
          )}
        </section>
      )}

      {dashboard &&
        (
          aba === "CAMPANHAS" ||
          aba === "CONJUNTOS" ||
          aba === "ANUNCIOS"
        ) && (
          <section className="marketing-panel marketing-table-panel">
            <div className="marketing-table-toolbar">
              <div>
                <span className="marketing-eyebrow">
                  Análise detalhada
                </span>

                <h2>
                  {aba ===
                    "CAMPANHAS"
                    ? "Campanhas"
                    : aba ===
                        "CONJUNTOS"
                      ? "Conjuntos de anúncios"
                      : "Anúncios individuais"}
                </h2>
              </div>

              {(campanhaId || conjuntoId) && (
                <span className="marketing-drill-chip">
                  {campanhaId &&
                    (dashboard.filtros?.campanhas?.find(
                      (item) => item.metaId === campanhaId,
                    )?.nome ||
                      campanhaId)}
                  {conjuntoId &&
                    ` • ${
                      dashboard.filtros?.conjuntos?.find(
                        (item) => item.metaId === conjuntoId,
                      )?.nome || conjuntoId
                    }`}
                  <button
                    type="button"
                    aria-label="Limpar filtro da campanha"
                    onClick={() => selecionarCampanha("")}
                  >
                    ×
                  </button>
                </span>
              )}

              <input
                type="search"
                placeholder="Buscar por nome..."
                value={
                  busca
                }
                onChange={(
                  event,
                ) =>
                  setBusca(
                    event
                      .target
                      .value,
                  )
                }
              />
            </div>

            <div className="marketing-table-wrapper">
              <table className="marketing-data-table">
                <thead>
                  <tr>
                    <CabecalhoOrdenavel rotulo="Nome" campo="nome" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <CabecalhoOrdenavel rotulo="Status" campo="status" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    {permissoes.investimento && (
                    <CabecalhoOrdenavel rotulo="Investimento" campo="investimento" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    )}
                    <CabecalhoOrdenavel rotulo="Leads" campo="leads" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <CabecalhoOrdenavel rotulo="Conversas" campo="mensagens" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    {permissoes.investimento && (
                    <CabecalhoOrdenavel rotulo="CPL" campo="cpl" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    )}
                    <CabecalhoOrdenavel rotulo="Cliques" campo="cliques" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <CabecalhoOrdenavel rotulo="CTR" campo="ctr" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    {permissoes.investimento && (
                    <CabecalhoOrdenavel rotulo="CPC" campo="cpc" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    )}
                    {permissoes.investimento && (
                    <CabecalhoOrdenavel rotulo="CPM" campo="cpm" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    )}
                    <CabecalhoOrdenavel rotulo="Alcance" campo="alcance" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <CabecalhoOrdenavel rotulo="Impressões" campo="impressoes" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <CabecalhoOrdenavel rotulo="Frequência" campo="frequencia" ordenacao={ordenacao} onOrdenar={alternarOrdenacao} />
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(aba === "CAMPANHAS"
                    ? campanhasTabela
                    : aba === "CONJUNTOS"
                      ? conjuntosTabela
                      : anunciosTabela
                  ).length === 0 && (
                    <tr>
                      <td colSpan={14}>Nenhum registro no período.</td>
                    </tr>
                  )}

                  {(aba === "CAMPANHAS"
                    ? campanhasTabela
                    : aba === "CONJUNTOS"
                      ? conjuntosTabela
                      : anunciosTabela
                  ).map(
                    (
                      item,
                    ) => (
                      <tr
                        key={
                          item.metaId
                        }
                      >
                        <td className="marketing-name-cell">
                          <strong>
                            {
                              item.nome
                            }
                          </strong>

                          <small>
                            {item.metaId}
                            {item.objetivo
                              ? ` • ${rotuloObjetivoMeta(item.objetivo)}`
                              : item.objetivoOtimizacao
                                ? ` • ${rotuloOtimizacaoMeta(item.objetivoOtimizacao)}`
                                : ""}
                          </small>
                        </td>

                        <td>
                          <span
                            className={
                              item.status ===
                              "ACTIVE"
                                ? "marketing-table-status active"
                                : "marketing-table-status"
                            }
                          >
                            {statusPt(
                              item.status,
                            )}
                          </span>
                        </td>

                        {permissoes.investimento && (
                        <td>
                          {brl(
                            item.investimento,
                          )}
                        </td>
                        )}

                        <td>
                          {inteiro(
                            item.leads,
                          )}
                        </td>

                        <td>
                          {inteiro(
                            item.mensagens,
                          )}
                        </td>

                        {permissoes.investimento && (
                        <td>
                          {(item.leads ?? 0) > 0
                            ? brl(item.cpl)
                            : "—"}
                        </td>
                        )}

                        <td>
                          {inteiro(
                            item.cliques,
                          )}
                        </td>

                        <td>
                          {percentual(
                            item.ctr,
                          )}
                        </td>

                        {permissoes.investimento && (
                        <td>
                          {brl(
                            item.cpc,
                          )}
                        </td>
                        )}

                        {permissoes.investimento && (
                        <td>
                          {brl(
                            item.cpm,
                          )}
                        </td>
                        )}

                        <td>
                          {inteiro(
                            item.alcance,
                          )}
                        </td>

                        <td>
                          {inteiro(
                            item.impressoes,
                          )}
                        </td>

                        <td>
                          {decimal(
                            item.frequencia,
                            2,
                          )}
                        </td>

                        <td>
                          <div className="marketing-row-actions">
                            {aba === "ANUNCIOS" ? (
                              <button
                                type="button"
                                className="marketing-detail-button"
                                disabled={detalheCarregando}
                                onClick={() => abrirAnuncio(item.metaId)}
                              >
                                Detalhar
                              </button>
                            ) : aba === "CAMPANHAS" ? (
                              <>
                                <button
                                  type="button"
                                  className="marketing-detail-button"
                                  onClick={() => {
                                    selecionarCampanha(item.metaId);
                                    setAba("CONJUNTOS");
                                  }}
                                >
                                  Conjuntos
                                </button>
                                <button
                                  type="button"
                                  className="marketing-detail-button"
                                  onClick={() => {
                                    selecionarCampanha(item.metaId);
                                    setAba("ANUNCIOS");
                                  }}
                                >
                                  Anúncios
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="marketing-detail-button"
                                onClick={() => {
                                  if (item.campanhaMetaId) {
                                    setCampanhaId(item.campanhaMetaId);
                                  }
                                  selecionarConjunto(item.metaId);
                                  setAba("ANUNCIOS");
                                }}
                              >
                                Anúncios
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {detalhe && (
        <div
          className="marketing-drawer-overlay"
          onMouseDown={() =>
            setDetalhe(
              null,
            )
          }
        >
          <aside
            className="marketing-drawer"
            onMouseDown={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <div className="marketing-drawer-header">
              <div>
                <span className="marketing-eyebrow">
                  Análise individual
                </span>

                <h2>
                  {
                    detalhe
                      .anuncio
                      .nome
                  }
                </h2>

                <small>
                  ID:{" "}
                  {
                    detalhe
                      .anuncio
                      .metaId
                  }
                </small>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDetalhe(
                    null,
                  )
                }
              >
                ×
              </button>
            </div>

            <div className="marketing-drawer-meta">
              <div>
                <span>
                  Status
                </span>

                <strong>
                  {statusPt(
                    detalhe
                      .anuncio
                      .status,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Campanha
                </span>

                <strong>
                  {detalhe
                    .anuncio
                    .campanha
                    ?.nome ||
                    "-"}
                </strong>
              </div>

              <div>
                <span>
                  Conjunto
                </span>

                <strong>
                  {detalhe
                    .anuncio
                    .conjunto
                    ?.nome ||
                    "-"}
                </strong>
              </div>

              <div>
                <span>Objetivo</span>
                <strong>
                  {rotuloObjetivoMeta(
                    detalhe.anuncio.campanha?.objetivo,
                  )}
                </strong>
              </div>

              <div>
                <span>Otimização</span>
                <strong>
                  {rotuloOtimizacaoMeta(
                    detalhe.anuncio.conjunto?.objetivoOtimizacao,
                  )}
                </strong>
              </div>
            </div>

            <section className="marketing-drawer-kpis">
              {permissoes.investimento && (
              <Kpi
                titulo="Investimento"
                valor={brl(
                  detalhe
                    .metricas
                    .investimento,
                )}
                detalhe="Anúncio individual"
              />
              )}

              <Kpi
                titulo="Leads"
                valor={inteiro(
                  detalhe
                    .metricas
                    .leads,
                )}
                detalhe="Leads gerados"
              />

              {permissoes.investimento && (
              <Kpi
                titulo="CPL"
                valor={brl(
                  detalhe
                    .metricas
                    .cpl,
                )}
                detalhe="Custo por lead"
              />
              )}

              <Kpi
                titulo="Conversas"
                valor={inteiro(
                  detalhe
                    .metricas
                    .mensagens,
                )}
                detalhe="Conversas iniciadas"
              />

              <Kpi
                titulo="CTR"
                valor={percentual(
                  detalhe
                    .metricas
                    .ctr,
                )}
                detalhe="Taxa de cliques"
              />

              {permissoes.investimento && (
              <Kpi
                titulo="CPC"
                valor={brl(
                  detalhe
                    .metricas
                    .cpc,
                )}
                detalhe="Custo por clique"
              />
              )}
            </section>

            <article className="marketing-panel">
              <div className="marketing-panel-header">
                <div>
                  <span className="marketing-eyebrow">
                    Histórico
                  </span>

                  <h3>
                    Performance diária do anúncio
                  </h3>
                </div>
              </div>

              <Grafico
                serie={normalizarSerieDiaria(
                  detalhe.serieDiaria,
                )}
                mostrarInvestimento={
                  permissoes.investimento
                }
              />
            </article>

            <section className="marketing-detail-metrics">
              <div>
                <span>
                  Impressões
                </span>

                <strong>
                  {inteiro(
                    detalhe
                      .metricas
                      .impressoes,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Alcance
                </span>

                <strong>
                  {inteiro(
                    detalhe
                      .metricas
                      .alcance,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Cliques
                </span>

                <strong>
                  {inteiro(
                    detalhe
                      .metricas
                      .cliques,
                  )}
                </strong>
              </div>

              {permissoes.investimento && (
              <div>
                <span>
                  CPM
                </span>

                <strong>
                  {brl(
                    detalhe
                      .metricas
                      .cpm,
                  )}
                </strong>
              </div>
              )}

              <div>
                <span>
                  Frequência
                </span>

                <strong>
                  {decimal(
                    detalhe
                      .metricas
                      .frequencia,
                    2,
                  )}
                </strong>
              </div>
            </section>
          </aside>
        </div>
      )}
        </>
      )}
    </div>
  );
}

export default Marketing;
