import {
  useEffect,
  useMemo,
  useState,
} from "react";

import api from "../../services/api";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  validarIdContaAnuncios,
  validarTokenMeta,
} from "./validacao-conexao-meta";

import "./marketing.css";

type Aba =
  | "GERAL"
  | "CAMPANHAS"
  | "CONJUNTOS"
  | "ANUNCIOS"
  | "INTELIGENCIA";

interface Metricas {
  investimento: number;
  leads: number;
  mensagens: number;
  impressoes: number;
  alcance: number;
  cliques: number;
  cpl: number;
  ctr: number;
  cpc: number;
  cpm: number;
  frequencia: number;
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
      anuncios: number;
      anunciosAtivos: number;
      campanhas: number;
      campanhasAtivas: number;
    };

  comparacao: {
    investimento: number | null;
    leads: number | null;
    mensagens: number | null;
    cliques: number | null;
    ctr: number | null;
    cpl: number | null;
  };

  serieDiaria: Array<
    Metricas & {
      data: string;
    }
  >;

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

  serieDiaria: Array<
    Metricas & {
      data: string;
    }
  >;
}

function brl(
  valor: number,
) {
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
  valor: number,
) {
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
  valor: number,
  casas = 2,
) {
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
  valor: number,
) {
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
  const mapa:
    Record<
      string,
      string
    > = {
      ACTIVE:
        "Ativo",

      PAUSED:
        "Pausado",

      ARCHIVED:
        "Arquivado",

      DELETED:
        "Excluído",

      CAMPAIGN_PAUSED:
        "Campanha pausada",

      ADSET_PAUSED:
        "Conjunto pausado",
    };

  return valor
    ? mapa[valor] ||
        valor
    : "-";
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
        sem base anterior
      </span>
    );
  }

  const bom =
    inverso
      ? valor <= 0
      : valor >= 0;

  const sinal =
    valor > 0
      ? "+"
      : "";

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
      {sinal}
      {decimal(
        valor,
        1,
      )}
      % vs. período anterior
    </span>
  );
}

function Grafico({
  serie,
}: {
  serie: Array<
    Metricas & {
      data: string;
    }
  >;
}) {
  const pontos =
    useMemo(
      () => {
        if (
          serie.length ===
          0
        ) {
          return {
            investimento:
              "",

            leads:
              "",
          };
        }

        const maxInvestimento =
          Math.max(
            ...serie.map(
              (item) =>
                item.investimento,
            ),
            1,
          );

        const maxLeads =
          Math.max(
            ...serie.map(
              (item) =>
                item.leads,
            ),
            1,
          );

        const gerar =
          (
            campo:
              | "investimento"
              | "leads",
            maximo:
              number,
          ) =>
            serie
              .map(
                (
                  item,
                  indice,
                ) => {
                  const x =
                    serie.length ===
                    1
                      ? 500
                      : 45 +
                        (
                          indice /
                          (
                            serie.length -
                            1
                          )
                        ) *
                          910;

                  const valor =
                    Number(
                      item[
                        campo
                      ] ||
                        0,
                    );

                  const y =
                    215 -
                    (
                      valor /
                      maximo
                    ) *
                      165;

                  return `${x},${y}`;
                },
              )
              .join(" ");

        return {
          investimento:
            gerar(
              "investimento",
              maxInvestimento,
            ),

          leads:
            gerar(
              "leads",
              maxLeads,
            ),
        };
      },
      [serie],
    );

  if (
    serie.length === 0
  ) {
    return (
      <div className="marketing-empty">
        Nenhum dado para este período.
      </div>
    );
  }

  const marcadores =
    serie.length <= 10
      ? serie
      : serie.filter(
          (
            _,
            indice,
          ) =>
            indice === 0 ||
            indice ===
              serie.length -
                1 ||
            indice %
              Math.ceil(
                serie.length /
                  6,
              ) ===
              0,
        );

  return (
    <div className="marketing-chart">
      <div className="marketing-chart-legend">
        <span>
          <i className="legend-investimento" />
          Investimento
        </span>

        <span>
          <i className="legend-leads" />
          Leads
        </span>
      </div>

      <svg
        viewBox="0 0 1000 260"
        preserveAspectRatio="none"
        role="img"
        aria-label="Evolução diária"
      >
        {[50, 90, 130, 170, 210].map(
          (y) => (
            <line
              key={y}
              x1="40"
              y1={y}
              x2="960"
              y2={y}
              className="marketing-grid-line"
            />
          ),
        )}

        <polyline
          points={
            pontos.investimento
          }
          fill="none"
          className="marketing-line-investimento"
        />

        <polyline
          points={
            pontos.leads
          }
          fill="none"
          className="marketing-line-leads"
        />

        {serie.map(
          (
            item,
            indice,
          ) => {
            const x =
              serie.length ===
              1
                ? 500
                : 45 +
                  (
                    indice /
                    (
                      serie.length -
                      1
                    )
                  ) *
                    910;

            const maxLeads =
              Math.max(
                ...serie.map(
                  (linha) =>
                    linha.leads,
                ),
                1,
              );

            const y =
              215 -
              (
                item.leads /
                maxLeads
              ) *
                165;

            return (
              <circle
                key={
                  item.data
                }
                cx={x}
                cy={y}
                r="4"
                className="marketing-point-leads"
              >
                <title>
                  {dataBr(
                    item.data,
                  )}
                  {" — "}
                  {item.leads} leads
                  {" — "}
                  {brl(
                    item.investimento,
                  )}
                </title>
              </circle>
            );
          },
        )}
      </svg>

      <div className="marketing-chart-labels">
        {marcadores.map(
          (item) => (
            <span
              key={
                item.data
              }
            >
              {dataBr(
                item.data,
              )}
            </span>
          ),
        )}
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

function Marketing() {
  const {
    usuario,
  } =
    useAuth();

  const administrador =
    usuario?.perfil ===
    "ADMIN";

  const [
    aba,
    setAba,
  ] =
    useState<Aba>(
      "GERAL",
    );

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

  const [contaAnunciosId, setContaAnunciosId] = useState("");
  const [tokenSistema, setTokenSistema] = useState("");
  const [conectandoToken, setConectandoToken] = useState(false);
  // Checklist de conexão: confirmações manuais + teste aprovado.
  // Mudar ID/token invalida o teste (precisa testar de novo).
  const [checkUsuarioSistema, setCheckUsuarioSistema] = useState(false);
  const [checkPermissoes, setCheckPermissoes] = useState(false);
  const [testandoConexao, setTestandoConexao] = useState(false);
  const [testeConexao, setTesteConexao] = useState<{
    ok: boolean;
    mensagem: string;
  } | null>(null);
  const validacaoId = validarIdContaAnuncios(contaAnunciosId);
  const validacaoToken = validarTokenMeta(tokenSistema);
  const checklistPronto =
    checkUsuarioSistema &&
    checkPermissoes &&
    validacaoId.ok &&
    validacaoToken.ok &&
    testeConexao?.ok === true;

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
        error?.response
          ?.data
          ?.erro ||
          "Não foi possível gerar a análise inteligente do tráfego.",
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
        error?.response
          ?.data
          ?.erro ||
          "Não foi possível carregar o dashboard.",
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
        administrador &&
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

  useEffect(
    () => {
      carregarStatus();
    },
    [],
  );

  useEffect(
    () => {
      if (!statusMeta?.conectado) return;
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
      statusMeta?.conectado,
    ],
  );

  // EFEITO_INTELIGENCIA_MARKETING_V1
  useEffect(
    () => {
      if (aba !== "INTELIGENCIA" || !statusMeta?.conectado) {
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

      await Promise.all([
        carregarStatus(),
        carregarDashboard(),
      ]);
    } catch (
      error: any
    ) {
      setErro(
        error?.response
          ?.data
          ?.erro ||
          "Não foi possível selecionar a conta de anúncios.",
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
        error?.response
          ?.data
          ?.erro ||
          error?.message ||
          "Não foi possível iniciar a conexão com a Meta.",
      );

      setConectando(
        false,
      );
    }
  }

  async function testarConexao() {
    if (!validacaoId.ok || !validacaoToken.ok) {
      setTesteConexao({
        ok: false,
        mensagem: !validacaoId.ok
          ? validacaoId.mensagem
          : validacaoToken.mensagem,
      });
      return;
    }
    try {
      setTestandoConexao(true);
      setTesteConexao(null);
      const resposta = await api.post("/marketing/meta/testar-conexao", {
        adAccountId: contaAnunciosId.trim(),
        token: tokenSistema.trim(),
      });
      const nome = resposta.data?.conta?.nomeConta;
      setTesteConexao({
        ok: true,
        mensagem: nome
          ? `Conexão testada: a Meta reconheceu a conta “${nome}”. Nada foi salvo ainda — clique em Conectar conta de anúncios para guardar.`
          : "Conexão testada: a Meta reconheceu a conta. Nada foi salvo ainda — clique em Conectar conta de anúncios para guardar.",
      });
    } catch (error: any) {
      setTesteConexao({
        ok: false,
        mensagem:
          error?.response?.data?.erro ||
          "O teste falhou e nada foi salvo. Confira o ID, o token e as permissões e teste de novo.",
      });
    } finally {
      setTestandoConexao(false);
    }
  }

  async function conectarComToken() {
    if (!checklistPronto) {
      setErro(
        "Complete o checklist e teste a conexão antes de conectar: assim nenhum dado errado é salvo.",
      );
      return;
    }
    try {
      setConectandoToken(true);
      setErro("");
      setSucesso("");
      const resposta = await api.post("/marketing/meta/conectar-token", {
        adAccountId: contaAnunciosId.trim(),
        token: tokenSistema.trim(),
      });
      setTokenSistema("");
      setSucesso(
        `Conta de anúncios ${resposta.data?.integracao?.nomeConta || contaAnunciosId} conectada. Agora clique em Sincronizar Meta para trazer campanhas, investimento e leads.`,
      );
      await Promise.all([carregarStatus(), carregarDashboard()]);
    } catch (error: any) {
      setErro(
        error?.response?.data?.erro ||
          "Não foi possível conectar a conta de anúncios da Meta.",
      );
    } finally {
      setConectandoToken(false);
    }
  }

  async function sincronizar() {
    try {
      setSincronizando(
        true,
      );

      setErro("");
      setSucesso("");

      const resposta =
        await api.post(
          "/marketing/meta/sincronizar",
          {},
          {
            timeout:
              120000,
          },
        );

      setSucesso(
        `Sincronização concluída: ${resposta.data.campanhas} campanhas, ${resposta.data.conjuntos} conjuntos, ${resposta.data.anuncios} anúncios e ${resposta.data.insights} registros de desempenho.`,
      );

      await Promise.all([
        carregarStatus(),
        carregarDashboard(),
      ]);
    } catch (
      error: any
    ) {
      setErro(
        error?.response
          ?.data
          ?.erro ||
          "Erro ao sincronizar Meta.",
      );
    } finally {
      setSincronizando(
        false,
      );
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
        error?.response
          ?.data
          ?.erro ||
          "Erro ao abrir anúncio.",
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
  }

  const indicadores =
    dashboard
      ?.indicadores;

  const filtroBusca =
    busca
      .trim()
      .toLocaleLowerCase(
        "pt-BR",
      );

  function filtrarBusca(
    itens:
      RankingItem[],
  ) {
    if (
      !filtroBusca
    ) {
      return itens;
    }

    return itens.filter(
      (item) =>
        item.nome
          .toLocaleLowerCase(
            "pt-BR",
          )
          .includes(
            filtroBusca,
          ) ||
        item.metaId.includes(
          filtroBusca,
        ),
    );
  }

  const campanhasTabela =
    filtrarBusca(
      dashboard
        ?.rankings
        ?.campanhas ||
        [],
    );

  const conjuntosTabela =
    filtrarBusca(
      dashboard
        ?.rankings
        ?.conjuntos ||
        [],
    );

  const anunciosTabela =
    filtrarBusca(
      dashboard
        ?.rankings
        ?.anuncios ||
        [],
    );

  return (
    <div className="marketing-page marketing-v3">
      <header className="marketing-header">
        <div>
          <span className="marketing-eyebrow">
            Inteligência de marketing
          </span>

          <h1>
            Dashboard Gerencial
          </h1>

          <p>
            Análise completa de campanhas, conjuntos e anúncios da Meta.
          </p>
        </div>

        <div className="marketing-header-actions">
          <div
            className={
              statusMeta
                ?.conectado
                ? "marketing-status marketing-status-connected"
                : "marketing-status"
            }
          >
            <span className="marketing-status-dot" />

            {statusMeta
              ?.conectado
              ? `Meta conectada • ${
                  statusMeta
                    ?.integracao
                    ?.nomeConta ||
                  "Conta"
                }`
              : statusMeta
                  ?.autorizado
                ? "Meta autorizada • escolha a conta"
                : "Meta desconectada"}
          </div>

          {administrador &&
            !statusMeta?.conectado &&
            !statusMeta?.autorizado && (
            <button
              type="button"
              className={
                statusMeta?.configurado
                  ? "marketing-primary-button"
                  : "marketing-primary-button is-disabled"
              }
              disabled={
                conectando ||
                !statusMeta
                  ?.configurado
              }
              aria-disabled={
                conectando || !statusMeta?.configurado
              }
              title={
                statusMeta?.configurado
                  ? "Conectar com a Meta"
                  : "Indisponível: faltam configurações no servidor. Use a conexão por token abaixo."
              }
              onClick={
                conectarMeta
              }
            >
              {conectando
                ? "Conectando..."
                : statusMeta?.configurado
                  ? "Conectar Meta"
                  : "Conectar Meta (indisponível)"}
            </button>
          )}

          {administrador &&
            statusMeta?.conectado && (
            <button
              type="button"
              className="marketing-primary-button"
              disabled={
                sincronizando
              }
              onClick={
                sincronizar
              }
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

      {administrador && statusMeta && !statusMeta.conectado && (
        <section className="marketing-account-panel">
          <div className="marketing-account-panel-header">
            <div>
              <span className="marketing-eyebrow">Meta Ads</span>
              <h2>Conectar a conta de anúncios da clínica</h2>
              <p>
                O Marketing lê campanhas, investimento, resultados e leads
                direto da Meta — é por ela que o tráfego pago é controlado.
                Cada clínica conecta a própria conta; o token fica guardado
                criptografado no banco da clínica e nunca aparece na tela.
              </p>
              {!statusMeta.configurado && (
                <p role="alert">
                  O botão “Conectar Meta” (login OAuth) está desabilitado
                  porque faltam configurações no servidor:{" "}
                  {(statusMeta.requisitos?.faltantes || []).join(", ") ||
                    "configuração do app da Meta"}
                  . Enquanto isso, conecte pelo token de usuário de sistema
                  abaixo, que não depende do OAuth.
                </p>
              )}
              <ol>
                <li>
                  No Gerenciador de Negócios da Meta (business.facebook.com),
                  em Configurações do negócio → Usuários de sistema, crie ou
                  abra o usuário de sistema e atribua a conta de anúncios da
                  clínica com acesso de leitura.
                </li>
                <li>
                  Gere um token para esse usuário com as permissões
                  ads_read e leads_retrieval (sem expiração, se disponível).
                </li>
                <li>
                  Cole abaixo o ID da conta de anúncios (só números, ex.:
                  somente números, do Gerenciador de Anúncios) e o token, e clique em Conectar conta.
                  Não envie o token por chat ou e-mail.
                </li>
                <li>
                  Depois clique em Sincronizar Meta: campanhas, investimento,
                  resultados/leads e status aparecem nesta tela.
                </li>
              </ol>
            </div>
          </div>
          <div className="marketing-checklist-meta">
            <p className="marketing-checklist-titulo">
              Checklist de conexão — complete na ordem; nada é salvo
              antes do teste passar.
            </p>

            <label className="marketing-checklist-item">
              <input
                type="checkbox"
                checked={checkUsuarioSistema}
                onChange={(evento) =>
                  setCheckUsuarioSistema(evento.target.checked)
                }
              />
              <span>
                1. Criei/abri o usuário de sistema no Gerenciador de
                Negócios e atribuí a conta de anúncios da clínica a ele.
              </span>
            </label>

            <label className="marketing-checklist-item">
              <input
                type="checkbox"
                checked={checkPermissoes}
                onChange={(evento) =>
                  setCheckPermissoes(evento.target.checked)
                }
              />
              <span>
                2. Gerei o token desse usuário com as permissões
                ads_read e leads_retrieval.
              </span>
            </label>

            <label>
              3. ID da conta de anúncios
              <input
                value={contaAnunciosId}
                onChange={(evento) => {
                  setContaAnunciosId(evento.target.value);
                  setTesteConexao(null);
                }}
                placeholder="Somente números"
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={
                  contaAnunciosId.trim() !== "" && !validacaoId.ok
                }
              />
              {contaAnunciosId.trim() !== "" && (
                <small
                  className={
                    validacaoId.ok
                      ? "marketing-campo-ok"
                      : "marketing-campo-erro"
                  }
                >
                  {validacaoId.ok ? "✓ " : "✗ "}
                  {validacaoId.mensagem}
                </small>
              )}
            </label>

            <label>
              4. Token de usuário de sistema da Meta
              <input
                // Token sempre mascarado (varredura 6): campo de
                // senha sem botão de mostrar, sem autocomplete do
                // navegador/gerenciador e sem correção automática.
                type="password"
                name="token-meta-sistema"
                value={tokenSistema}
                onChange={(evento) => {
                  setTokenSistema(evento.target.value);
                  setTesteConexao(null);
                }}
                placeholder="Cole o token gerado na Meta (fica oculto)"
                autoComplete="new-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                aria-invalid={
                  tokenSistema.trim() !== "" && !validacaoToken.ok
                }
              />
              {tokenSistema.trim() !== "" && (
                <small
                  className={
                    validacaoToken.ok
                      ? "marketing-campo-ok"
                      : "marketing-campo-erro"
                  }
                >
                  {validacaoToken.ok ? "✓ " : "✗ "}
                  {validacaoToken.mensagem}
                </small>
              )}
            </label>

            <button
              type="button"
              className="marketing-secondary-button"
              disabled={
                testandoConexao ||
                !checkUsuarioSistema ||
                !checkPermissoes ||
                !validacaoId.ok ||
                !validacaoToken.ok
              }
              onClick={() => void testarConexao()}
            >
              {testandoConexao
                ? "Testando com a Meta..."
                : "5. Testar conexão (não salva nada)"}
            </button>

            {testeConexao && (
              <p
                role={testeConexao.ok ? "status" : "alert"}
                className={
                  testeConexao.ok
                    ? "marketing-campo-ok"
                    : "marketing-campo-erro"
                }
              >
                {testeConexao.ok ? "✓ " : "✗ "}
                {testeConexao.mensagem}
              </p>
            )}

            <button
              type="button"
              className="marketing-primary-button"
              disabled={
                conectandoToken ||
                !checklistPronto ||
                statusMeta.requisitos?.tokenSistemaDisponivel === false
              }
              onClick={() => void conectarComToken()}
            >
              {conectandoToken
                ? "Conectando..."
                : "6. Conectar conta de anúncios"}
            </button>
            {!checklistPronto && (
              <small>
                O botão de conectar libera depois do checklist completo
                e do teste aprovado.
              </small>
            )}
            {statusMeta.requisitos?.tokenSistemaDisponivel === false && (
              <p role="alert">
                Falta a chave de proteção dos tokens no servidor: sem ela o
                token não pode ser guardado com segurança. Peça a
                configuração ao suporte e recarregue esta tela.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Seleção da conta de anúncios */}
      {administrador &&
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

              <p>
                A Meta encontrou {contas.length} {contas.length === 1 ? "conta disponível" : "contas disponíveis"}.
                Selecione qual será utilizada pela Inteligência de marketing.
              </p>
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

      {!statusMeta?.conectado ? (
        <section className="marketing-filter-panel">
          <h2>Meta ainda não conectada nesta clínica</h2>
          <p>
            Conecte a conta Meta acima (token de usuário de sistema colado
            nesta tela) e sincronize para ver campanhas, conjuntos, anúncios
            e leads aqui. Sem a conexão, nenhum número é exibido — zeros não
            são dados reais.
          </p>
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
              Analise exatamente o que quiser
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
                      {
                        item
                      }
                    </option>
                  ),
                )}
            </select>
          </label>
        </div>
      </section>

      {dashboard && (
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

          <span>
            Última sincronização Meta:
            {" "}
            {dataHora(
              statusMeta
                ?.integracao
                ?.ultimaSincronizacao,
            )}
          </span>
        </div>
      )}

      <nav className="marketing-tabs">
        {[
          [
            "GERAL",
            "Visão Geral",
          ],
          [
            "CAMPANHAS",
            "Campanhas",
          ],
          [
            "CONJUNTOS",
            "Conjuntos",
          ],
          [
            "ANUNCIOS",
            "Anúncios",
          ],
          [
            "INTELIGENCIA",
            "Inteligência",
          ],
        ].map(
          ([
            valor,
            label,
          ]) => (
            <button
              key={
                valor
              }
              type="button"
              className={
                aba ===
                valor
                  ? "active"
                  : ""
              }
              onClick={() =>
                setAba(
                  valor as Aba,
                )
              }
            >
              {label}
            </button>
          ),
        )}
      </nav>

      {carregando &&
      !dashboard ? (
        <div className="marketing-loading">
          Carregando dashboard...
        </div>
      ) : null}

      {dashboard &&
        aba ===
          "GERAL" && (
          <>
            <section className="marketing-kpi-grid">
              <Kpi
                titulo="Investimento"
                valor={brl(
                  indicadores
                    ?.investimento ||
                    0,
                )}
                detalhe="Valor investido no período"
                variacao={
                  dashboard
                    .comparacao
                    .investimento
                }
              />

              <Kpi
                titulo="Leads"
                valor={inteiro(
                  indicadores
                    ?.leads ||
                    0,
                )}
                detalhe="Leads atribuídos pela Meta"
                variacao={
                  dashboard
                    .comparacao
                    .leads
                }
              />

              <Kpi
                titulo="CPL"
                valor={brl(
                  indicadores
                    ?.cpl ||
                    0,
                )}
                detalhe="Custo médio por lead"
                variacao={
                  dashboard
                    .comparacao
                    .cpl
                }
                inverso
              />

              <Kpi
                titulo="Conversas"
                valor={inteiro(
                  indicadores
                    ?.mensagens ||
                    0,
                )}
                detalhe="Conversas iniciadas"
                variacao={
                  dashboard
                    .comparacao
                    .mensagens
                }
              />

              <Kpi
                titulo="Cliques"
                valor={inteiro(
                  indicadores
                    ?.cliques ||
                    0,
                )}
                detalhe="Cliques registrados"
                variacao={
                  dashboard
                    .comparacao
                    .cliques
                }
              />

              <Kpi
                titulo="CTR"
                valor={percentual(
                  indicadores
                    ?.ctr ||
                    0,
                )}
                detalhe="Taxa de cliques"
                variacao={
                  dashboard
                    .comparacao
                    .ctr
                }
              />

              <Kpi
                titulo="CPC"
                valor={brl(
                  indicadores
                    ?.cpc ||
                    0,
                )}
                detalhe="Custo por clique"
              />

              <Kpi
                titulo="CPM"
                valor={brl(
                  indicadores
                    ?.cpm ||
                    0,
                )}
                detalhe="Custo por mil impressões"
              />

              <Kpi
                titulo="Alcance"
                valor={inteiro(
                  indicadores
                    ?.alcance ||
                    0,
                )}
                detalhe="Pessoas alcançadas"
              />

              <Kpi
                titulo="Impressões"
                valor={inteiro(
                  indicadores
                    ?.impressoes ||
                    0,
                )}
                detalhe="Exibições dos anúncios"
              />

              <Kpi
                titulo="Frequência"
                valor={decimal(
                  indicadores
                    ?.frequencia ||
                    0,
                  2,
                )}
                detalhe="Média de exibições por pessoa"
              />

              <Kpi
                titulo="Anúncios ativos"
                valor={`${inteiro(
                  indicadores
                    ?.anunciosAtivos ||
                    0,
                )} / ${inteiro(
                  indicadores
                    ?.anuncios ||
                    0,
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
                  serie={
                    dashboard
                      .serieDiaria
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
                        ? `${dashboard.inteligencia.melhorAnuncio.leads} leads • CPL ${brl(
                            dashboard
                              .inteligencia
                              .melhorAnuncio
                              .cpl,
                          )}`
                        : "Aguardando histórico"}
                    </small>
                  </div>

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
                        ? `${dashboard.inteligencia.melhorCampanha.leads} leads`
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
                        ? `CPL ${brl(
                            dashboard
                              .inteligencia
                              .melhorDia
                              .cpl,
                          )}`
                        : "Aguardando histórico"}
                    </small>
                  </div>
                </div>
              </article>
            </section>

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
                              {
                                item.leads
                              }{" "}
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
                              {
                                item.leads
                              }{" "}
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

                  <p>
                    Análise baseada nos dados reais da Meta,
                    comparando eficiência, custo, volume,
                    tendências e desperdícios.
                  </p>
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
                                  {
                                    item.prioridade
                                  }
                                </span>

                                <span className="marketing-ai-category">
                                  {
                                    item.categoria
                                  }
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
                                item.categoria
                              }{" "}
                              • prioridade{" "}
                              {
                                item.prioridade
                              }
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
                              {
                                item.acao
                              }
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

              <div className="marketing-ai-disclaimer">
                As recomendações são consultivas e baseadas no
                histórico disponível. O ERP não altera orçamento,
                pausa campanhas ou modifica anúncios automaticamente.
              </div>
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
                    <th>
                      Nome
                    </th>

                    <th>
                      Status
                    </th>

                    <th>
                      Investimento
                    </th>

                    <th>
                      Leads
                    </th>

                    <th>
                      Conversas
                    </th>

                    <th>
                      CPL
                    </th>

                    <th>
                      Cliques
                    </th>

                    <th>
                      CTR
                    </th>

                    <th>
                      CPC
                    </th>

                    <th>
                      CPM
                    </th>

                    <th>
                      Alcance
                    </th>

                    <th>
                      Impressões
                    </th>

                    <th>
                      Frequência
                    </th>

                    <th />
                  </tr>
                </thead>

                <tbody>
                  {(aba ===
                    "CAMPANHAS"
                    ? campanhasTabela
                    : aba ===
                        "CONJUNTOS"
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
                            {
                              item.metaId
                            }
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

                        <td>
                          {brl(
                            item.investimento,
                          )}
                        </td>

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

                        <td>
                          {item.leads >
                          0
                            ? brl(
                                item.cpl,
                              )
                            : "-"}
                        </td>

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

                        <td>
                          {brl(
                            item.cpc,
                          )}
                        </td>

                        <td>
                          {brl(
                            item.cpm,
                          )}
                        </td>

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
                          {aba ===
                          "ANUNCIOS" ? (
                            <button
                              type="button"
                              className="marketing-detail-button"
                              disabled={
                                detalheCarregando
                              }
                              onClick={() =>
                                abrirAnuncio(
                                  item.metaId,
                                )
                              }
                            >
                              Detalhar
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="marketing-detail-button"
                              onClick={() => {
                                if (
                                  aba ===
                                  "CAMPANHAS"
                                ) {
                                  selecionarCampanha(
                                    item.metaId,
                                  );

                                  setAba(
                                    "GERAL",
                                  );
                                } else {
                                  selecionarConjunto(
                                    item.metaId,
                                  );

                                  setAba(
                                    "ANUNCIOS",
                                  );
                                }
                              }}
                            >
                              Analisar
                            </button>
                          )}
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
            </div>

            <section className="marketing-drawer-kpis">
              <Kpi
                titulo="Investimento"
                valor={brl(
                  detalhe
                    .metricas
                    .investimento,
                )}
                detalhe="Anúncio individual"
              />

              <Kpi
                titulo="Leads"
                valor={inteiro(
                  detalhe
                    .metricas
                    .leads,
                )}
                detalhe="Leads gerados"
              />

              <Kpi
                titulo="CPL"
                valor={brl(
                  detalhe
                    .metricas
                    .cpl,
                )}
                detalhe="Custo por lead"
              />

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

              <Kpi
                titulo="CPC"
                valor={brl(
                  detalhe
                    .metricas
                    .cpc,
                )}
                detalhe="Custo por clique"
              />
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
                serie={
                  detalhe
                    .serieDiaria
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
