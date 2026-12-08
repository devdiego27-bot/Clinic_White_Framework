import {
  useEffect,
  useMemo,
  useState,
} from "react";

import axios from "axios";

import {
  FaWhatsapp,
} from "react-icons/fa";

import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiExternalLink,
  FiMessageCircle,
  FiRefreshCw,
  FiSearch,
  FiSend,
  FiUser,
  FiUsers,
} from "react-icons/fi";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import type {
  AgendaResposta,
  Agendamento,
  StatusAgendamento,
} from "../../types/agenda";

import type {
  MensagemWhatsAppAgenda,
  RegistroMensagemWhatsAppAgenda,
  TipoMensagemWhatsAppAgenda,
} from "../../types/whatsapp-agenda";

import "./central-confirmacoes.css";

type FiltroDia =
  | "TODOS"
  | "HOJE"
  | "AMANHA";

type FiltroStatus =
  | "TODOS"
  | StatusAgendamento;

interface AvisoTela {
  tipo:
    | "sucesso"
    | "erro";

  texto: string;
}

const nomesStatus: Record<
  StatusAgendamento,
  string
> = {
  AGENDADO:
    "Aguardando confirmação",

  CONFIRMADO:
    "Confirmado",

  EM_ATENDIMENTO:
    "Em atendimento",

  ATENDIDO:
    "Atendido",

  FALTOU:
    "Faltou",

  CANCELADO:
    "Cancelado",
};

const statusDisponiveis:
  StatusAgendamento[] = [
    "AGENDADO",
    "CONFIRMADO",
    "EM_ATENDIMENTO",
    "ATENDIDO",
    "FALTOU",
    "CANCELADO",
  ];

function obterInicioHoje() {
  const data =
    new Date();

  data.setHours(
    0,
    0,
    0,
    0,
  );

  return data;
}

function obterFimPeriodo() {
  const data =
    obterInicioHoje();

  data.setDate(
    data.getDate() + 2,
  );

  return data;
}

function obterChaveData(
  valor:
    | string
    | Date,
) {
  const data =
    valor instanceof Date
      ? valor
      : new Date(valor);

  const ano =
    data.getFullYear();

  const mes =
    String(
      data.getMonth() + 1,
    ).padStart(
      2,
      "0",
    );

  const dia =
    String(
      data.getDate(),
    ).padStart(
      2,
      "0",
    );

  return `${ano}-${mes}-${dia}`;
}

function obterChaveHoje() {
  return obterChaveData(
    new Date(),
  );
}

function obterChaveAmanha() {
  const amanha =
    new Date();

  amanha.setDate(
    amanha.getDate() + 1,
  );

  return obterChaveData(
    amanha,
  );
}

function formatarHorario(
  valor: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(
    new Date(valor),
  );
}

function formatarDataCompleta(
  valor: string,
) {
  const texto =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        weekday:
          "long",

        day:
          "2-digit",

        month:
          "long",
      },
    ).format(
      new Date(valor),
    );

  return (
    texto.charAt(0).toUpperCase() +
    texto.slice(1)
  );
}

function formatarDataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return null;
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
    new Date(valor),
  );
}

function obterNomePaciente(
  agendamento:
    Agendamento,
) {
  return (
    agendamento.paciente
      ?.nome ||
    "Paciente sem nome"
  );
}

function obterTelefonePaciente(
  agendamento:
    Agendamento,
) {
  return (
    agendamento.paciente
      ?.whatsapp ||
    agendamento.paciente
      ?.telefone ||
    "Sem telefone cadastrado"
  );
}

function obterDescricaoAtendimento(
  agendamento:
    Agendamento,
) {
  return (
    agendamento.procedimento ||
    agendamento.titulo ||
    "Atendimento"
  );
}

function normalizarPesquisa(
  valor:
    string |
    null |
    undefined,
) {
  return String(
    valor || "",
  )
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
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

async function copiarTexto(
  texto: string,
) {
  if (
    navigator.clipboard
      ?.writeText
  ) {
    await navigator.clipboard.writeText(
      texto,
    );

    return;
  }

  const textarea =
    document.createElement(
      "textarea",
    );

  textarea.value =
    texto;

  textarea.style.position =
    "fixed";

  textarea.style.left =
    "-9999px";

  textarea.style.top =
    "0";

  document.body.appendChild(
    textarea,
  );

  textarea.focus();
  textarea.select();

  const copiado =
    document.execCommand(
      "copy",
    );

  document.body.removeChild(
    textarea,
  );

  if (!copiado) {
    throw new Error(
      "Não foi possível copiar a mensagem.",
    );
  }
}

function CentralConfirmacoes() {
  const [
    agendamentos,
    setAgendamentos,
  ] =
    useState<Agendamento[]>(
      [],
    );

  const [
    filtroDia,
    setFiltroDia,
  ] =
    useState<FiltroDia>(
      "TODOS",
    );

  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState<FiltroStatus>(
      "TODOS",
    );

  const [
    pesquisa,
    setPesquisa,
  ] =
    useState("");

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    processando,
    setProcessando,
  ] =
    useState("");

  const [
    aviso,
    setAviso,
  ] =
    useState<AvisoTela | null>(
      null,
    );

  async function carregarConfirmacoes(
    exibirCarregamento = true,
  ) {
    try {
      if (
        exibirCarregamento
      ) {
        setCarregando(
          true,
        );
      }

      setAviso(
        null,
      );

      const response =
        await api.get<AgendaResposta>(
          "/agenda",
          {
            params: {
              inicio:
                obterInicioHoje()
                  .toISOString(),

              fim:
                obterFimPeriodo()
                  .toISOString(),

              status:
                "TODOS",
            },
          },
        );

      setAgendamentos(
        response.data
          .agendamentos
          .slice()
          .sort(
            (
              agendamentoA,
              agendamentoB,
            ) =>
              new Date(
                agendamentoA.inicio,
              ).getTime() -
              new Date(
                agendamentoB.inicio,
              ).getTime(),
          ),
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
            "Não foi possível carregar a central de confirmações.",
          ),
      });
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(() => {
    void carregarConfirmacoes();
  }, []);

  function atualizarAgendamentoLocal(
    agendamentoAtualizado:
      Agendamento,
  ) {
    setAgendamentos(
      (
        estadoAtual,
      ) =>
        estadoAtual.map(
          (
            agendamento,
          ) =>
            agendamento.id ===
            agendamentoAtualizado.id
              ? agendamentoAtualizado
              : agendamento,
        ),
    );
  }

  function atualizarDataEnvioLocal(
    agendamentoId: string,
    tipo:
      | "CONFIRMACAO"
      | "LEMBRETE",
    dataEnvio:
      string |
      null,
  ) {
    setAgendamentos(
      (
        estadoAtual,
      ) =>
        estadoAtual.map(
          (
            agendamento,
          ) => {
            if (
              agendamento.id !==
              agendamentoId
            ) {
              return agendamento;
            }

            if (
              tipo ===
              "CONFIRMACAO"
            ) {
              return {
                ...agendamento,

                confirmacaoEnviadaEm:
                  dataEnvio,
              };
            }

            return {
              ...agendamento,

              lembreteEnviadoEm:
                dataEnvio,
            };
          },
        ),
    );
  }

  async function prepararMensagem(
    agendamento:
      Agendamento,
    tipo:
      TipoMensagemWhatsAppAgenda,
  ) {
    const response =
      await api.get<MensagemWhatsAppAgenda>(
        `/agendamentos/${agendamento.id}/whatsapp`,
        {
          params: {
            tipo,
          },
        },
      );

    return response.data;
  }

  async function registrarEnvio(
    agendamento:
      Agendamento,
    tipo:
      | "CONFIRMACAO"
      | "LEMBRETE",
  ) {
    const response =
      await api.patch<RegistroMensagemWhatsAppAgenda>(
        `/agendamentos/${agendamento.id}/whatsapp/enviado`,
        {
          tipo,
        },
      );

    const dataEnvio =
      tipo ===
      "CONFIRMACAO"
        ? response.data
            .agendamento
            .confirmacaoEnviadaEm
        : response.data
            .agendamento
            .lembreteEnviadoEm;

    atualizarDataEnvioLocal(
      agendamento.id,
      tipo,
      dataEnvio,
    );
  }

  async function abrirWhatsApp(
    agendamento:
      Agendamento,
    tipo:
      | "CONFIRMACAO"
      | "LEMBRETE",
  ) {
    const chaveProcessamento =
      `${agendamento.id}-${tipo}-WHATSAPP`;

    const janelaWhatsApp =
      window.open(
        "",
        "_blank",
      );

    if (
      !janelaWhatsApp
    ) {
      setAviso({
        tipo:
          "erro",

        texto:
          "O navegador bloqueou a abertura do WhatsApp. Permita pop-ups para o MarcellaERP.",
      });

      return;
    }

    try {
      setProcessando(
        chaveProcessamento,
      );

      setAviso(
        null,
      );

      janelaWhatsApp.document.title =
        "Abrindo WhatsApp...";

      janelaWhatsApp.document.body.innerHTML =
        `
          <div style="
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: Arial, sans-serif;
            color: #315d40;
          ">
            Preparando mensagem do WhatsApp...
          </div>
        `;

      const dados =
        await prepararMensagem(
          agendamento,
          tipo,
        );

      janelaWhatsApp.location.href =
        dados.url;

      try {
        await registrarEnvio(
          agendamento,
          tipo,
        );

        setAviso({
          tipo:
            "sucesso",

          texto:
            tipo ===
            "CONFIRMACAO"
              ? "WhatsApp aberto e envio da confirmação registrado."
              : "WhatsApp aberto e envio do lembrete registrado.",
        });
      } catch (
        errorRegistro
      ) {
        console.error(
          errorRegistro,
        );

        setAviso({
          tipo:
            "erro",

          texto:
            "O WhatsApp foi aberto, mas não foi possível registrar o envio.",
        });
      }
    } catch (error) {
      console.error(
        error,
      );

      janelaWhatsApp.close();

      setAviso({
        tipo:
          "erro",

        texto:
          extrairMensagemErro(
            error,
            "Não foi possível abrir o WhatsApp.",
          ),
      });
    } finally {
      setProcessando(
        "",
      );
    }
  }

  async function copiarMensagem(
    agendamento:
      Agendamento,
    tipo:
      | "CONFIRMACAO"
      | "LEMBRETE",
  ) {
    const chaveProcessamento =
      `${agendamento.id}-${tipo}-COPIAR`;

    try {
      setProcessando(
        chaveProcessamento,
      );

      setAviso(
        null,
      );

      const dados =
        await prepararMensagem(
          agendamento,
          tipo,
        );

      await copiarTexto(
        dados.mensagem,
      );

      setAviso({
        tipo:
          "sucesso",

        texto:
          tipo ===
          "CONFIRMACAO"
            ? "Mensagem de confirmação copiada."
            : "Mensagem de lembrete copiada.",
      });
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
            "Não foi possível copiar a mensagem.",
          ),
      });
    } finally {
      setProcessando(
        "",
      );
    }
  }

  async function marcarComoConfirmado(
    agendamento:
      Agendamento,
  ) {
    const chaveProcessamento =
      `${agendamento.id}-CONFIRMAR`;

    try {
      setProcessando(
        chaveProcessamento,
      );

      setAviso(
        null,
      );

      const response =
        await api.patch<Agendamento>(
          `/agendamentos/${agendamento.id}/status`,
          {
            status:
              "CONFIRMADO",
          },
        );

      atualizarAgendamentoLocal(
        response.data,
      );

      setAviso({
        tipo:
          "sucesso",

        texto:
          `${obterNomePaciente(
            agendamento,
          )} foi marcado como confirmado.`,
      });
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
            "Não foi possível confirmar o agendamento.",
          ),
      });
    } finally {
      setProcessando(
        "",
      );
    }
  }

  const estatisticas =
    useMemo(
      () => {
        const chaveHoje =
          obterChaveHoje();

        const chaveAmanha =
          obterChaveAmanha();

        const ativos =
          agendamentos.filter(
            (
              agendamento,
            ) =>
              ![
                "CANCELADO",
                "FALTOU",
              ].includes(
                agendamento.status,
              ),
          );

        return {
          hoje:
            ativos.filter(
              (
                agendamento,
              ) =>
                obterChaveData(
                  agendamento.inicio,
                ) ===
                chaveHoje,
            ).length,

          amanha:
            ativos.filter(
              (
                agendamento,
              ) =>
                obterChaveData(
                  agendamento.inicio,
                ) ===
                chaveAmanha,
            ).length,

          aguardando:
            ativos.filter(
              (
                agendamento,
              ) =>
                agendamento.status ===
                "AGENDADO",
            ).length,

          semMensagem:
            ativos.filter(
              (
                agendamento,
              ) =>
                agendamento.status ===
                  "AGENDADO" &&
                !agendamento
                  .confirmacaoEnviadaEm,
            ).length,

          confirmados:
            ativos.filter(
              (
                agendamento,
              ) =>
                agendamento.status ===
                "CONFIRMADO",
            ).length,
        };
      },
      [
        agendamentos,
      ],
    );

  const agendamentosFiltrados =
    useMemo(
      () => {
        const termo =
          normalizarPesquisa(
            pesquisa,
          );

        const chaveHoje =
          obterChaveHoje();

        const chaveAmanha =
          obterChaveAmanha();

        return agendamentos.filter(
          (
            agendamento,
          ) => {
            const chaveData =
              obterChaveData(
                agendamento.inicio,
              );

            if (
              filtroDia ===
                "HOJE" &&
              chaveData !==
                chaveHoje
            ) {
              return false;
            }

            if (
              filtroDia ===
                "AMANHA" &&
              chaveData !==
                chaveAmanha
            ) {
              return false;
            }

            if (
              filtroStatus !==
                "TODOS" &&
              agendamento.status !==
                filtroStatus
            ) {
              return false;
            }

            if (!termo) {
              return true;
            }

            const conteudo =
              normalizarPesquisa(
                [
                  obterNomePaciente(
                    agendamento,
                  ),

                  agendamento.titulo,

                  agendamento
                    .procedimento,

                  agendamento.sala,

                  agendamento
                    .paciente
                    ?.whatsapp,

                  agendamento
                    .paciente
                    ?.telefone,
                ].join(
                  " ",
                ),
              );

            return conteudo.includes(
              termo,
            );
          },
        );
      },
      [
        agendamentos,
        filtroDia,
        filtroStatus,
        pesquisa,
      ],
    );

  const agendamentosHoje =
    useMemo(
      () =>
        agendamentosFiltrados.filter(
          (
            agendamento,
          ) =>
            obterChaveData(
              agendamento.inicio,
            ) ===
            obterChaveHoje(),
        ),
      [
        agendamentosFiltrados,
      ],
    );

  const agendamentosAmanha =
    useMemo(
      () =>
        agendamentosFiltrados.filter(
          (
            agendamento,
          ) =>
            obterChaveData(
              agendamento.inicio,
            ) ===
            obterChaveAmanha(),
        ),
      [
        agendamentosFiltrados,
      ],
    );

  function renderizarAgendamento(
    agendamento:
      Agendamento,
  ) {
    const confirmacaoEnviada =
      formatarDataHora(
        agendamento
          .confirmacaoEnviadaEm,
      );

    const lembreteEnviado =
      formatarDataHora(
        agendamento
          .lembreteEnviadoEm,
      );

    const processandoConfirmacao =
      processando.startsWith(
        `${agendamento.id}-CONFIRMACAO`,
      );

    const processandoLembrete =
      processando.startsWith(
        `${agendamento.id}-LEMBRETE`,
      );

    const processandoStatus =
      processando ===
      `${agendamento.id}-CONFIRMAR`;

    return (
      <article
        key={
          agendamento.id
        }
        className={`confirmation-appointment-card status-${agendamento.status.toLowerCase()}`}
      >
        <div className="confirmation-time-column">
          <strong>
            {formatarHorario(
              agendamento.inicio,
            )}
          </strong>

          <span>
            até{" "}
            {formatarHorario(
              agendamento.fim,
            )}
          </span>

          <div
            className="confirmation-color-indicator"
            style={{
              backgroundColor:
                agendamento.cor,
            }}
          />
        </div>

        <div className="confirmation-main-info">
          <div className="confirmation-patient-header">
            <div>
              <span className="confirmation-patient-avatar">
                {obterNomePaciente(
                  agendamento,
                )
                  .charAt(0)
                  .toUpperCase()}
              </span>

              <div>
                <Link
                  to={`/pacientes/${agendamento.pacienteId}`}
                >
                  {obterNomePaciente(
                    agendamento,
                  )}
                </Link>

                <span>
                  {obterTelefonePaciente(
                    agendamento,
                  )}
                </span>
              </div>
            </div>

            <span
              className={`confirmation-status-badge status-${agendamento.status.toLowerCase()}`}
            >
              {nomesStatus[
                agendamento.status
              ]}
            </span>
          </div>

          <div className="confirmation-procedure">
            <strong>
              {obterDescricaoAtendimento(
                agendamento,
              )}
            </strong>

            <span>
              {agendamento.sala ||
                "Sala não informada"}

              {agendamento
                .profissional
                ?.nome
                ? ` • ${agendamento.profissional.nome}`
                : ""}
            </span>
          </div>

          <div className="confirmation-message-history">
            <div
              className={
                confirmacaoEnviada
                  ? "sent"
                  : "pending"
              }
            >
              <FiMessageCircle />

              <span>
                {confirmacaoEnviada
                  ? `Confirmação enviada em ${confirmacaoEnviada}`
                  : "Confirmação ainda não enviada"}
              </span>
            </div>

            <div
              className={
                lembreteEnviado
                  ? "sent"
                  : "pending"
              }
            >
              <FiClock />

              <span>
                {lembreteEnviado
                  ? `Lembrete enviado em ${lembreteEnviado}`
                  : "Lembrete ainda não enviado"}
              </span>
            </div>
          </div>
        </div>

        <div className="confirmation-card-actions">
          <div className="confirmation-whatsapp-actions">
            <button
              type="button"
              className="confirmation-whatsapp-button"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void abrirWhatsApp(
                  agendamento,
                  "CONFIRMACAO",
                )
              }
            >
              {processandoConfirmacao ? (
                <FiRefreshCw className="is-spinning" />
              ) : (
                <FaWhatsapp />
              )}

              Confirmação

              {!processandoConfirmacao && (
                <FiExternalLink />
              )}
            </button>

            <button
              type="button"
              className="confirmation-reminder-button"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void abrirWhatsApp(
                  agendamento,
                  "LEMBRETE",
                )
              }
            >
              {processandoLembrete ? (
                <FiRefreshCw className="is-spinning" />
              ) : (
                <FiSend />
              )}

              Lembrete
            </button>
          </div>

          <div className="confirmation-secondary-actions">
            <button
              type="button"
              className="confirmation-copy-button"
              disabled={
                Boolean(
                  processando,
                )
              }
              title="Copiar mensagem de confirmação"
              onClick={() =>
                void copiarMensagem(
                  agendamento,
                  "CONFIRMACAO",
                )
              }
            >
              <FiCopy />

              Copiar
            </button>

            {agendamento.status ===
              "AGENDADO" && (
              <button
                type="button"
                className="confirmation-confirm-button"
                disabled={
                  Boolean(
                    processando,
                  )
                }
                onClick={() =>
                  void marcarComoConfirmado(
                    agendamento,
                  )
                }
              >
                {processandoStatus ? (
                  <FiRefreshCw className="is-spinning" />
                ) : (
                  <FiCheck />
                )}

                Marcar confirmado
              </button>
            )}

            <Link
              to={`/pacientes/${agendamento.pacienteId}`}
              className="confirmation-patient-button"
            >
              <FiUser />

              Abrir paciente
            </Link>
          </div>
        </div>
      </article>
    );
  }

  function renderizarGrupoDia(
    titulo: string,
    subtitulo: string,
    lista:
      Agendamento[],
    icone:
      "hoje" |
      "amanha",
  ) {
    return (
      <section className="confirmation-day-section">
        <header className="confirmation-day-header">
          <div
            className={`confirmation-day-icon ${icone}`}
          >
            <FiCalendar />
          </div>

          <div>
            <span>
              {titulo}
            </span>

            <h2>
              {subtitulo}
            </h2>
          </div>

          <strong>
            {lista.length}
          </strong>
        </header>

        {lista.length >
        0 ? (
          <div className="confirmation-appointments-list">
            {lista.map(
              renderizarAgendamento,
            )}
          </div>
        ) : (
          <div className="confirmation-empty">
            <FiCheckCircle />

            <strong>
              Nenhum atendimento encontrado
            </strong>

            <p>
              Não existem agendamentos correspondentes aos filtros selecionados.
            </p>
          </div>
        )}
      </section>
    );
  }

  return (
    <main className="central-confirmations-page">
      <header className="central-confirmations-header">
        <div>
          <span className="central-confirmations-eyebrow">
            COMUNICAÇÃO E PRESENÇA
          </span>

          <h1>
            Central de confirmações
          </h1>

          <p>
            Acompanhe os atendimentos de hoje e amanhã e envie mensagens pelo WhatsApp.
          </p>
        </div>

        <button
          type="button"
          className="central-refresh-button"
          disabled={
            carregando
          }
          onClick={() =>
            void carregarConfirmacoes(
              false,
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

          Atualizar central
        </button>
      </header>

      {aviso && (
        <div
          className={`central-confirmations-alert ${aviso.tipo}`}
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

      <section className="central-summary-grid">
        <article className="central-summary-card today">
          <div>
            <FiCalendar />
          </div>

          <span>
            Atendimentos hoje
          </span>

          <strong>
            {estatisticas.hoje}
          </strong>
        </article>

        <article className="central-summary-card tomorrow">
          <div>
            <FiClock />
          </div>

          <span>
            Atendimentos amanhã
          </span>

          <strong>
            {estatisticas.amanha}
          </strong>
        </article>

        <article className="central-summary-card waiting">
          <div>
            <FiUsers />
          </div>

          <span>
            Aguardando confirmação
          </span>

          <strong>
            {estatisticas.aguardando}
          </strong>
        </article>

        <article className="central-summary-card messages">
          <div>
            <FiMessageCircle />
          </div>

          <span>
            Sem mensagem enviada
          </span>

          <strong>
            {estatisticas.semMensagem}
          </strong>
        </article>

        <article className="central-summary-card confirmed">
          <div>
            <FiCheckCircle />
          </div>

          <span>
            Confirmados
          </span>

          <strong>
            {estatisticas.confirmados}
          </strong>
        </article>
      </section>

      <section className="central-filters">
        <div className="central-day-tabs">
          <button
            type="button"
            className={
              filtroDia ===
              "TODOS"
                ? "active"
                : ""
            }
            onClick={() =>
              setFiltroDia(
                "TODOS",
              )
            }
          >
            Hoje e amanhã
          </button>

          <button
            type="button"
            className={
              filtroDia ===
              "HOJE"
                ? "active"
                : ""
            }
            onClick={() =>
              setFiltroDia(
                "HOJE",
              )
            }
          >
            Hoje
          </button>

          <button
            type="button"
            className={
              filtroDia ===
              "AMANHA"
                ? "active"
                : ""
            }
            onClick={() =>
              setFiltroDia(
                "AMANHA",
              )
            }
          >
            Amanhã
          </button>
        </div>

        <label className="central-search-field">
          <FiSearch />

          <input
            value={
              pesquisa
            }
            onChange={(
              event,
            ) =>
              setPesquisa(
                event.target
                  .value,
              )
            }
            placeholder="Buscar paciente, procedimento ou telefone"
          />
        </label>

        <label className="central-status-filter">
          <span>
            Status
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
                  FiltroStatus,
              )
            }
          >
            <option value="TODOS">
              Todos os status
            </option>

            {statusDisponiveis.map(
              (
                status,
              ) => (
                <option
                  key={
                    status
                  }
                  value={
                    status
                  }
                >
                  {nomesStatus[status]}
                </option>
              ),
            )}
          </select>
        </label>
      </section>

      {carregando ? (
        <div className="central-confirmations-loading">
          <FiRefreshCw />

          <span>
            Carregando atendimentos...
          </span>
        </div>
      ) : (
        <div className="central-confirmations-content">
          {(filtroDia ===
            "TODOS" ||
            filtroDia ===
              "HOJE") &&
            renderizarGrupoDia(
              "HOJE",
              agendamentosHoje[0]
                ? formatarDataCompleta(
                    agendamentosHoje[0]
                      .inicio,
                  )
                : "Atendimentos de hoje",
              agendamentosHoje,
              "hoje",
            )}

          {(filtroDia ===
            "TODOS" ||
            filtroDia ===
              "AMANHA") &&
            renderizarGrupoDia(
              "AMANHÃ",
              agendamentosAmanha[0]
                ? formatarDataCompleta(
                    agendamentosAmanha[0]
                      .inicio,
                  )
                : "Atendimentos de amanhã",
              agendamentosAmanha,
              "amanha",
            )}
        </div>
      )}
    </main>
  );
}

export default CentralConfirmacoes;