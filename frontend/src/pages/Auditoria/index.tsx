import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";

import {
  FiActivity,
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiCode,
  FiDatabase,
  FiEye,
  FiFilter,
  FiGlobe,
  FiInfo,
  FiMonitor,
  FiRefreshCw,
  FiSearch,
  FiShield,
  FiUser,
  FiUsers,
  FiX,
} from "react-icons/fi";

import api from "../../services/api";

import type {
  AuditoriaRegistro,
  PaginacaoAuditoria,
  RespostaListaAuditorias,
  ValorJson,
} from "../../types/auditoria";

import type {
  RespostaListaUsuarios,
  UsuarioSistema,
} from "../../types/usuarios";

import "./auditoria.css";

interface FiltrosAuditoria {
  busca: string;
  modulo: string;
  acao: string;
  usuarioId: string;
  inicio: string;
  fim: string;
  limite: number;
}

interface AlteracaoCampo {
  campo: string;

  anterior:
    unknown;

  novo:
    unknown;
}

interface AvisoPagina {
  tipo:
    | "erro"
    | "sucesso";

  texto: string;
}

const filtrosIniciais:
  FiltrosAuditoria = {
    busca: "",
    modulo: "TODOS",
    acao: "TODAS",
    usuarioId: "TODOS",
    inicio: "",
    fim: "",
    limite: 20,
  };

const paginacaoInicial:
  PaginacaoAuditoria = {
    pagina: 1,
    limite: 20,
    total: 0,
    totalPaginas: 1,
  };

const nomesPerfil:
  Record<string, string> = {
    ADMIN:
      "Administrador",

    RECEPCAO:
      "Recepção",

    PROFISSIONAL:
      "Profissional",

    FINANCEIRO:
      "Financeiro",
  };

const nomesModulo:
  Record<string, string> = {
    AUTENTICACAO:
      "Autenticação",

    USUARIOS:
      "Usuários",

    PACIENTES:
      "Pacientes",

    AGENDA:
      "Agenda",

    FINANCEIRO:
      "Financeiro",

    ORCAMENTOS:
      "Orçamentos",

    ANAMNESES:
      "Anamneses",

    EVOLUCOES:
      "Evoluções clínicas",

    FOTOS:
      "Fotos clínicas",

    WHATSAPP:
      "WhatsApp",
  };

const nomesAcao:
  Record<string, string> = {
    LOGIN:
      "Login",

    LOGOUT:
      "Saída do sistema",

    CRIAR:
      "Cadastro",

    EDITAR:
      "Edição",

    EXCLUIR:
      "Exclusão",

    ATIVAR:
      "Ativação",

    DESATIVAR:
      "Desativação",

    ALTERAR_SENHA:
      "Alteração de senha",

    REDEFINIR_SENHA:
      "Redefinição de senha",

    CONFIRMAR:
      "Confirmação",

    CANCELAR:
      "Cancelamento",

    ESTORNAR:
      "Estorno",

    PAGAR:
      "Pagamento",
  };

const modulosDisponiveis = [
  "AUTENTICACAO",
  "USUARIOS",
  "PACIENTES",
  "AGENDA",
  "FINANCEIRO",
  "ORCAMENTOS",
  "ANAMNESES",
  "EVOLUCOES",
  "FOTOS",
  "WHATSAPP",
];

const acoesDisponiveis = [
  "LOGIN",
  "LOGOUT",
  "CRIAR",
  "EDITAR",
  "EXCLUIR",
  "ATIVAR",
  "DESATIVAR",
  "ALTERAR_SENHA",
  "REDEFINIR_SENHA",
  "CONFIRMAR",
  "CANCELAR",
  "PAGAR",
  "ESTORNAR",
];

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

  if (
    error instanceof Error
  ) {
    return (
      error.message ||
      mensagemPadrao
    );
  }

  return mensagemPadrao;
}

function formatarDataHora(
  valor:
    string |
    null |
    undefined,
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
        "medium",
    },
  ).format(
    new Date(valor),
  );
}

function formatarDataResumida(
  valor: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "short",

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(
    new Date(valor),
  );
}

function formatarNomeGenerico(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "Não informado";
  }

  return valor
    .replace(
      /_/g,
      " ",
    )
    .toLowerCase()
    .replace(
      /\b\w/g,
      (
        letra,
      ) =>
        letra.toUpperCase(),
    );
}

function formatarModulo(
  modulo: string,
) {
  return (
    nomesModulo[
      modulo
    ] ||
    formatarNomeGenerico(
      modulo,
    )
  );
}

function formatarAcao(
  acao: string,
) {
  return (
    nomesAcao[
      acao
    ] ||
    formatarNomeGenerico(
      acao,
    )
  );
}

function formatarPerfil(
  perfil:
    string |
    null,
) {
  if (!perfil) {
    return "Sistema";
  }

  return (
    nomesPerfil[
      perfil
    ] ||
    formatarNomeGenerico(
      perfil,
    )
  );
}

function obterIniciais(
  nome:
    string |
    null |
    undefined,
) {
  const palavras =
    String(
      nome ||
        "Sistema",
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  if (
    palavras.length ===
    1
  ) {
    return palavras[0]
      .slice(
        0,
        2,
      )
      .toUpperCase();
  }

  return (
    `${palavras[0]?.charAt(0) || ""}${
      palavras[
        palavras.length - 1
      ]?.charAt(0) || ""
    }`
  ).toUpperCase();
}

function converterDataInicial(
  valor: string,
) {
  if (!valor) {
    return undefined;
  }

  return new Date(
    `${valor}T00:00:00.000`,
  ).toISOString();
}

function converterDataFinal(
  valor: string,
) {
  if (!valor) {
    return undefined;
  }

  return new Date(
    `${valor}T23:59:59.999`,
  ).toISOString();
}

function ehObjetoPlano(
  valor: unknown,
): valor is Record<
  string,
  unknown
> {
  return (
    typeof valor ===
      "object" &&
    valor !== null &&
    !Array.isArray(
      valor,
    )
  );
}

function valoresSaoIguais(
  primeiro: unknown,
  segundo: unknown,
) {
  try {
    return (
      JSON.stringify(
        primeiro,
      ) ===
      JSON.stringify(
        segundo,
      )
    );
  } catch {
    return (
      primeiro ===
      segundo
    );
  }
}

function criarComparacao(
  dadosAnteriores:
    ValorJson | null,
  dadosNovos:
    ValorJson | null,
) {
  if (
    !ehObjetoPlano(
      dadosAnteriores,
    ) ||
    !ehObjetoPlano(
      dadosNovos,
    )
  ) {
    if (
      valoresSaoIguais(
        dadosAnteriores,
        dadosNovos,
      )
    ) {
      return [];
    }

    return [
      {
        campo:
          "Conteúdo",

        anterior:
          dadosAnteriores,

        novo:
          dadosNovos,
      },
    ];
  }

  const chaves =
    Array.from(
      new Set([
        ...Object.keys(
          dadosAnteriores,
        ),

        ...Object.keys(
          dadosNovos,
        ),
      ]),
    ).sort();

  return chaves
    .filter(
      (
        chave,
      ) =>
        !valoresSaoIguais(
          dadosAnteriores[
            chave
          ],

          dadosNovos[
            chave
          ],
        ),
    )
    .map<AlteracaoCampo>(
      (
        chave,
      ) => ({
        campo:
          formatarNomeGenerico(
            chave,
          ),

        anterior:
          dadosAnteriores[
            chave
          ],

        novo:
          dadosNovos[
            chave
          ],
      }),
    );
}

function formatarValor(
  valor: unknown,
) {
  if (
    valor === undefined
  ) {
    return "Não existia";
  }

  if (
    valor === null
  ) {
    return "Nulo";
  }

  if (
    typeof valor ===
    "boolean"
  ) {
    return valor
      ? "Sim"
      : "Não";
  }

  if (
    typeof valor ===
      "string" ||
    typeof valor ===
      "number"
  ) {
    return String(
      valor,
    );
  }

  try {
    return JSON.stringify(
      valor,
      null,
      2,
    );
  } catch {
    return String(
      valor,
    );
  }
}

function formatarJson(
  valor:
    ValorJson |
    null,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return "Nenhum dado registrado.";
  }

  try {
    return JSON.stringify(
      valor,
      null,
      2,
    );
  } catch {
    return String(
      valor,
    );
  }
}

function Auditoria() {
  const [
    auditorias,
    setAuditorias,
  ] =
    useState<AuditoriaRegistro[]>(
      [],
    );

  const [
    usuarios,
    setUsuarios,
  ] =
    useState<UsuarioSistema[]>(
      [],
    );

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosAuditoria>(
      filtrosIniciais,
    );

  const [
    paginacao,
    setPaginacao,
  ] =
    useState<PaginacaoAuditoria>(
      paginacaoInicial,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    carregandoDetalhes,
    setCarregandoDetalhes,
  ] =
    useState(false);

  const [
    auditoriaSelecionada,
    setAuditoriaSelecionada,
  ] =
    useState<AuditoriaRegistro | null>(
      null,
    );

  const [
    aviso,
    setAviso,
  ] =
    useState<AvisoPagina | null>(
      null,
    );

  async function carregarUsuarios() {
    try {
      const response =
        await api.get<RespostaListaUsuarios>(
          "/usuarios",
          {
            params: {
              perfil:
                "TODOS",

              ativo:
                "TODOS",
            },
          },
        );

      setUsuarios(
        response.data
          .usuarios,
      );
    } catch (error) {
      console.error(
        "Erro ao carregar usuários da auditoria:",
        error,
      );
    }
  }

  async function carregarAuditorias(
    paginaSolicitada = 1,
    filtrosInformados =
      filtros,
  ) {
    try {
      setCarregando(
        true,
      );

      setAviso(
        null,
      );

      const response =
        await api.get<RespostaListaAuditorias>(
          "/auditorias",
          {
            params: {
              pagina:
                paginaSolicitada,

              limite:
                filtrosInformados
                  .limite,

              busca:
                filtrosInformados
                  .busca
                  .trim() ||
                undefined,

              modulo:
                filtrosInformados
                  .modulo ===
                "TODOS"
                  ? undefined
                  : filtrosInformados
                      .modulo,

              acao:
                filtrosInformados
                  .acao ===
                "TODAS"
                  ? undefined
                  : filtrosInformados
                      .acao,

              usuarioId:
                filtrosInformados
                  .usuarioId ===
                "TODOS"
                  ? undefined
                  : filtrosInformados
                      .usuarioId,

              inicio:
                converterDataInicial(
                  filtrosInformados
                    .inicio,
                ),

              fim:
                converterDataFinal(
                  filtrosInformados
                    .fim,
                ),
            },
          },
        );

      setAuditorias(
        response.data
          .auditorias,
      );

      setPaginacao(
        response.data
          .paginacao,
      );
    } catch (error) {
      console.error(
        error,
      );

      setAviso({
        tipo:
          "erro",

        texto:
          extrairMensagemErro(
            error,
            "Não foi possível carregar o histórico de auditoria.",
          ),
      });
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(() => {
    void Promise.all([
      carregarUsuarios(),

      carregarAuditorias(
        1,
        filtrosIniciais,
      ),
    ]);
  }, []);

  function alterarFiltro(
    campo:
      keyof FiltrosAuditoria,
    valor:
      string |
      number,
  ) {
    setFiltros(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function aplicarFiltros(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    void carregarAuditorias(
      1,
      filtros,
    );
  }

  function limparFiltros() {
    setFiltros(
      filtrosIniciais,
    );

    void carregarAuditorias(
      1,
      filtrosIniciais,
    );
  }

  async function abrirDetalhes(
    auditoria:
      AuditoriaRegistro,
  ) {
    try {
      setAuditoriaSelecionada(
        auditoria,
      );

      setCarregandoDetalhes(
        true,
      );

      const response =
        await api.get<AuditoriaRegistro>(
          `/auditorias/${auditoria.id}`,
        );

      setAuditoriaSelecionada(
        response.data,
      );
    } catch (error) {
      console.error(
        error,
      );

      setAuditoriaSelecionada(
        null,
      );

      setAviso({
        tipo:
          "erro",

        texto:
          extrairMensagemErro(
            error,
            "Não foi possível abrir os detalhes da auditoria.",
          ),
      });
    } finally {
      setCarregandoDetalhes(
        false,
      );
    }
  }

  function fecharDetalhes() {
    if (
      carregandoDetalhes
    ) {
      return;
    }

    setAuditoriaSelecionada(
      null,
    );
  }

  function mudarPagina(
    novaPagina: number,
  ) {
    if (
      novaPagina < 1 ||
      novaPagina >
        paginacao.totalPaginas ||
      novaPagina ===
        paginacao.pagina
    ) {
      return;
    }

    void carregarAuditorias(
      novaPagina,
      filtros,
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  const estatisticas =
    useMemo(
      () => {
        const usuariosUnicos =
          new Set(
            auditorias
              .map(
                (
                  auditoria,
                ) =>
                  auditoria.usuarioId,
              )
              .filter(
                Boolean,
              ),
          ).size;

        const logins =
          auditorias.filter(
            (
              auditoria,
            ) =>
              auditoria.acao ===
              "LOGIN",
          ).length;

        const alteracoes =
          auditorias.filter(
            (
              auditoria,
            ) =>
              [
                "EDITAR",
                "CRIAR",
                "EXCLUIR",
                "ATIVAR",
                "DESATIVAR",
                "REDEFINIR_SENHA",
                "ALTERAR_SENHA",
              ].includes(
                auditoria.acao,
              ),
          ).length;

        return {
          usuariosUnicos,
          logins,
          alteracoes,

          ultimoRegistro:
            auditorias[0]
              ?.createdAt ||
            null,
        };
      },
      [
        auditorias,
      ],
    );

  const comparacaoSelecionada =
    useMemo(
      () =>
        auditoriaSelecionada
          ? criarComparacao(
              auditoriaSelecionada
                .dadosAnteriores,

              auditoriaSelecionada
                .dadosNovos,
            )
          : [],
      [
        auditoriaSelecionada,
      ],
    );

  return (
    <main className="auditoria-page">
      <header className="auditoria-header">
        <div>
          <span className="auditoria-eyebrow">
            SEGURANÇA E RASTREABILIDADE
          </span>

          <h1>
            Auditoria e histórico
          </h1>

          <p>
            Acompanhe acessos, alterações e operações realizadas dentro do sistema.
          </p>
        </div>

        <button
          type="button"
          className="auditoria-refresh-button"
          disabled={
            carregando
          }
          onClick={() =>
            void carregarAuditorias(
              paginacao.pagina,
              filtros,
            )
          }
        >
          <FiRefreshCw
            className={
              carregando
                ? "is-spinning"
                : ""
            }
          />

          Atualizar histórico
        </button>
      </header>

      {aviso && (
        <div
          className={`auditoria-alert ${aviso.tipo}`}
        >
          {aviso.tipo ===
          "sucesso" ? (
            <FiCheckCircle />
          ) : (
            <FiAlertTriangle />
          )}

          <span>
            {aviso.texto}
          </span>
        </div>
      )}

      <section className="auditoria-summary-grid">
        <article className="auditoria-summary-card total">
          <div>
            <FiDatabase />
          </div>

          <span>
            Registros encontrados
          </span>

          <strong>
            {paginacao.total}
          </strong>
        </article>

        <article className="auditoria-summary-card page">
          <div>
            <FiActivity />
          </div>

          <span>
            Registros nesta página
          </span>

          <strong>
            {auditorias.length}
          </strong>
        </article>

        <article className="auditoria-summary-card users">
          <div>
            <FiUsers />
          </div>

          <span>
            Usuários nesta página
          </span>

          <strong>
            {estatisticas.usuariosUnicos}
          </strong>
        </article>

        <article className="auditoria-summary-card logins">
          <div>
            <FiShield />
          </div>

          <span>
            Logins nesta página
          </span>

          <strong>
            {estatisticas.logins}
          </strong>
        </article>

        <article className="auditoria-summary-card changes">
          <div>
            <FiCode />
          </div>

          <span>
            Alterações nesta página
          </span>

          <strong>
            {estatisticas.alteracoes}
          </strong>
        </article>
      </section>

      <form
        className="auditoria-filters"
        onSubmit={
          aplicarFiltros
        }
      >
        <div className="auditoria-filters-heading">
          <FiFilter />

          <div>
            <strong>
              Filtros do histórico
            </strong>

            <span>
              Refine os registros por operação, usuário ou período.
            </span>
          </div>
        </div>

        <div className="auditoria-filters-grid">
          <label className="auditoria-search-field">
            <span>
              Pesquisa
            </span>

            <div>
              <FiSearch />

              <input
                value={
                  filtros.busca
                }
                onChange={(
                  event,
                ) =>
                  alterarFiltro(
                    "busca",
                    event.target
                      .value,
                  )
                }
                placeholder="Usuário, descrição, entidade ou ID"
              />
            </div>
          </label>

          <label>
            <span>
              Usuário
            </span>

            <select
              value={
                filtros.usuarioId
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "usuarioId",
                  event.target
                    .value,
                )
              }
            >
              <option value="TODOS">
                Todos os usuários
              </option>

              {usuarios.map(
                (
                  usuario,
                ) => (
                  <option
                    key={
                      usuario.id
                    }
                    value={
                      usuario.id
                    }
                  >
                    {usuario.nome} —{" "}
                    {
                      nomesPerfil[
                        usuario.perfil
                      ]
                    }
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Módulo
            </span>

            <select
              value={
                filtros.modulo
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "modulo",
                  event.target
                    .value,
                )
              }
            >
              <option value="TODOS">
                Todos os módulos
              </option>

              {modulosDisponiveis.map(
                (
                  modulo,
                ) => (
                  <option
                    key={
                      modulo
                    }
                    value={
                      modulo
                    }
                  >
                    {formatarModulo(
                      modulo,
                    )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Ação
            </span>

            <select
              value={
                filtros.acao
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "acao",
                  event.target
                    .value,
                )
              }
            >
              <option value="TODAS">
                Todas as ações
              </option>

              {acoesDisponiveis.map(
                (
                  acao,
                ) => (
                  <option
                    key={
                      acao
                    }
                    value={
                      acao
                    }
                  >
                    {formatarAcao(
                      acao,
                    )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Data inicial
            </span>

            <input
              type="date"
              value={
                filtros.inicio
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "inicio",
                  event.target
                    .value,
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
                filtros.fim
              }
              min={
                filtros.inicio ||
                undefined
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "fim",
                  event.target
                    .value,
                )
              }
            />
          </label>

          <label>
            <span>
              Registros por página
            </span>

            <select
              value={
                filtros.limite
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "limite",
                  Number(
                    event.target
                      .value,
                  ),
                )
              }
            >
              <option value={20}>
                20 registros
              </option>

              <option value={30}>
                30 registros
              </option>

              <option value={50}>
                50 registros
              </option>

              <option value={100}>
                100 registros
              </option>
            </select>
          </label>
        </div>

        <footer className="auditoria-filter-actions">
          <button
            type="button"
            className="auditoria-clear-button"
            onClick={
              limparFiltros
            }
            disabled={
              carregando
            }
          >
            Limpar filtros
          </button>

          <button
            type="submit"
            className="auditoria-filter-button"
            disabled={
              carregando
            }
          >
            {carregando ? (
              <FiRefreshCw className="is-spinning" />
            ) : (
              <FiSearch />
            )}

            Aplicar filtros
          </button>
        </footer>
      </form>

      <section className="auditoria-list-card">
        <header className="auditoria-list-header">
          <div>
            <span>
              LINHA DO TEMPO
            </span>

            <h2>
              Histórico de operações
            </h2>

            <p>
              Página {paginacao.pagina} de{" "}
              {paginacao.totalPaginas}.
            </p>
          </div>

          {estatisticas.ultimoRegistro && (
            <div className="auditoria-last-record">
              <FiClock />

              <span>
                Último registro:
                <strong>
                  {formatarDataResumida(
                    estatisticas.ultimoRegistro,
                  )}
                </strong>
              </span>
            </div>
          )}
        </header>

        {carregando ? (
          <div className="auditoria-loading">
            <FiRefreshCw />

            <span>
              Carregando histórico...
            </span>
          </div>
        ) : auditorias.length >
          0 ? (
          <div className="auditoria-table-wrapper">
            <table className="auditoria-table">
              <thead>
                <tr>
                  <th>
                    Data e hora
                  </th>

                  <th>
                    Usuário
                  </th>

                  <th>
                    Ação
                  </th>

                  <th>
                    Módulo
                  </th>

                  <th>
                    Descrição
                  </th>

                  <th>
                    Origem
                  </th>

                  <th>
                    Detalhes
                  </th>
                </tr>
              </thead>

              <tbody>
                {auditorias.map(
                  (
                    auditoria,
                  ) => (
                    <tr
                      key={
                        auditoria.id
                      }
                    >
                      <td>
                        <div className="auditoria-date-cell">
                          <FiClock />

                          <span>
                            {formatarDataHora(
                              auditoria.createdAt,
                            )}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="auditoria-user-cell">
                          <span className="auditoria-avatar">
                            {obterIniciais(
                              auditoria.usuarioNome,
                            )}
                          </span>

                          <div>
                            <strong>
                              {auditoria.usuarioNome ||
                                "Sistema"}
                            </strong>

                            <span>
                              {formatarPerfil(
                                auditoria.usuarioPerfil,
                              )}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`auditoria-action-badge action-${auditoria.acao.toLowerCase()}`}
                        >
                          {formatarAcao(
                            auditoria.acao,
                          )}
                        </span>
                      </td>

                      <td>
                        <span className="auditoria-module-badge">
                          {formatarModulo(
                            auditoria.modulo,
                          )}
                        </span>
                      </td>

                      <td>
                        <div className="auditoria-description-cell">
                          <strong>
                            {auditoria.descricao}
                          </strong>

                          {auditoria.entidade && (
                            <span>
                              {auditoria.entidade}

                              {auditoria.entidadeId
                                ? ` • ${auditoria.entidadeId}`
                                : ""}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div className="auditoria-origin-cell">
                          <span>
                            {auditoria.metodoHttp ||
                              "—"}
                          </span>

                          <small>
                            {auditoria.ip ||
                              "IP não identificado"}
                          </small>
                        </div>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="auditoria-details-button"
                          onClick={() =>
                            void abrirDetalhes(
                              auditoria,
                            )
                          }
                        >
                          <FiEye />

                          Ver
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="auditoria-empty">
            <FiActivity />

            <strong>
              Nenhum registro encontrado
            </strong>

            <p>
              Não existem operações correspondentes aos filtros selecionados.
            </p>

            <button
              type="button"
              onClick={
                limparFiltros
              }
            >
              Limpar filtros
            </button>
          </div>
        )}

        {!carregando &&
          paginacao.total >
            0 && (
          <footer className="auditoria-pagination">
            <div>
              Exibindo até{" "}
              <strong>
                {paginacao.limite}
              </strong>{" "}
              registros por página, de{" "}
              <strong>
                {paginacao.total}
              </strong>{" "}
              encontrado(s).
            </div>

            <div className="auditoria-pagination-buttons">
              <button
                type="button"
                disabled={
                  paginacao.pagina <=
                  1
                }
                onClick={() =>
                  mudarPagina(
                    paginacao.pagina -
                      1,
                  )
                }
              >
                <FiChevronLeft />

                Anterior
              </button>

              <span>
                {paginacao.pagina}
                <small>
                  de
                </small>
                {
                  paginacao.totalPaginas
                }
              </span>

              <button
                type="button"
                disabled={
                  paginacao.pagina >=
                  paginacao.totalPaginas
                }
                onClick={() =>
                  mudarPagina(
                    paginacao.pagina +
                      1,
                  )
                }
              >
                Próxima

                <FiChevronRight />
              </button>
            </div>
          </footer>
        )}
      </section>

      {auditoriaSelecionada && (
        <div
          className="auditoria-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={
            fecharDetalhes
          }
        >
          <section
            className="auditoria-modal"
            onClick={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <header className="auditoria-modal-header">
              <div className="auditoria-modal-title">
                <span>
                  <FiActivity />
                </span>

                <div>
                  <small>
                    DETALHES DO REGISTRO
                  </small>

                  <h2>
                    {formatarAcao(
                      auditoriaSelecionada.acao,
                    )}
                  </h2>

                  <p>
                    {auditoriaSelecionada.descricao}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="auditoria-modal-close"
                onClick={
                  fecharDetalhes
                }
                disabled={
                  carregandoDetalhes
                }
                aria-label="Fechar detalhes"
              >
                <FiX />
              </button>
            </header>

            {carregandoDetalhes ? (
              <div className="auditoria-modal-loading">
                <FiRefreshCw />

                <span>
                  Carregando detalhes...
                </span>
              </div>
            ) : (
              <div className="auditoria-modal-content">
                <section className="auditoria-detail-grid">
                  <article>
                    <FiClock />

                    <span>
                      Data e hora
                    </span>

                    <strong>
                      {formatarDataHora(
                        auditoriaSelecionada.createdAt,
                      )}
                    </strong>
                  </article>

                  <article>
                    <FiUser />

                    <span>
                      Usuário
                    </span>

                    <strong>
                      {auditoriaSelecionada.usuarioNome ||
                        "Sistema"}
                    </strong>

                    <small>
                      {auditoriaSelecionada.usuarioEmail ||
                        formatarPerfil(
                          auditoriaSelecionada.usuarioPerfil,
                        )}
                    </small>
                  </article>

                  <article>
                    <FiDatabase />

                    <span>
                      Módulo
                    </span>

                    <strong>
                      {formatarModulo(
                        auditoriaSelecionada.modulo,
                      )}
                    </strong>

                    <small>
                      {auditoriaSelecionada.entidade ||
                        "Entidade não informada"}
                    </small>
                  </article>

                  <article>
                    <FiGlobe />

                    <span>
                      Origem
                    </span>

                    <strong>
                      {auditoriaSelecionada.ip ||
                        "IP não identificado"}
                    </strong>

                    <small>
                      {auditoriaSelecionada.metodoHttp ||
                        "Método não informado"}
                    </small>
                  </article>
                </section>

                <section className="auditoria-request-card">
                  <div>
                    <FiCode />

                    <span>
                      Rota da requisição
                    </span>
                  </div>

                  <code>
                    {auditoriaSelecionada.metodoHttp ||
                      "—"}{" "}
                    {auditoriaSelecionada.rota ||
                      "Rota não informada"}
                  </code>
                </section>

                <section className="auditoria-entity-card">
                  <div>
                    <FiInfo />

                    <span>
                      Identificação da operação
                    </span>
                  </div>

                  <dl>
                    <div>
                      <dt>
                        ID da auditoria
                      </dt>

                      <dd>
                        {auditoriaSelecionada.id}
                      </dd>
                    </div>

                    <div>
                      <dt>
                        Entidade
                      </dt>

                      <dd>
                        {auditoriaSelecionada.entidade ||
                          "Não informada"}
                      </dd>
                    </div>

                    <div>
                      <dt>
                        ID da entidade
                      </dt>

                      <dd>
                        {auditoriaSelecionada.entidadeId ||
                          "Não informado"}
                      </dd>
                    </div>
                  </dl>
                </section>

                {comparacaoSelecionada.length >
                  0 && (
                  <section className="auditoria-comparison-section">
                    <header>
                      <FiArrowRight />

                      <div>
                        <span>
                          COMPARAÇÃO
                        </span>

                        <h3>
                          Alterações detectadas
                        </h3>

                        <p>
                          Campos que apresentaram diferença entre o estado anterior e o novo.
                        </p>
                      </div>
                    </header>

                    <div className="auditoria-comparison-list">
                      {comparacaoSelecionada.map(
                        (
                          alteracao,
                          index,
                        ) => (
                          <article
                            key={`${alteracao.campo}-${index}`}
                          >
                            <strong>
                              {alteracao.campo}
                            </strong>

                            <div>
                              <section className="before">
                                <span>
                                  Antes
                                </span>

                                <pre>
                                  {formatarValor(
                                    alteracao.anterior,
                                  )}
                                </pre>
                              </section>

                              <FiArrowRight />

                              <section className="after">
                                <span>
                                  Depois
                                </span>

                                <pre>
                                  {formatarValor(
                                    alteracao.novo,
                                  )}
                                </pre>
                              </section>
                            </div>
                          </article>
                        ),
                      )}
                    </div>
                  </section>
                )}

                <section className="auditoria-json-section">
                  <header>
                    <FiCode />

                    <div>
                      <span>
                        DADOS TÉCNICOS
                      </span>

                      <h3>
                        Conteúdo registrado
                      </h3>
                    </div>
                  </header>

                  <div className="auditoria-json-grid">
                    <article>
                      <span>
                        Dados anteriores
                      </span>

                      <pre>
                        {formatarJson(
                          auditoriaSelecionada.dadosAnteriores,
                        )}
                      </pre>
                    </article>

                    <article>
                      <span>
                        Dados novos
                      </span>

                      <pre>
                        {formatarJson(
                          auditoriaSelecionada.dadosNovos,
                        )}
                      </pre>
                    </article>
                  </div>
                </section>

                <section className="auditoria-user-agent">
                  <FiMonitor />

                  <div>
                    <strong>
                      Dispositivo e navegador
                    </strong>

                    <span>
                      {auditoriaSelecionada.userAgent ||
                        "Não identificado"}
                    </span>
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default Auditoria;