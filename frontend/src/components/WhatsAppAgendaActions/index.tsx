import {
  useEffect,
  useState,
} from "react";

import axios from "axios";

import {
  FaWhatsapp,
} from "react-icons/fa";

import {
  FiAlertTriangle,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiExternalLink,
  FiMessageCircle,
  FiRefreshCw,
  FiSend,
  FiXCircle,
} from "react-icons/fi";

import api from "../../services/api";

import type {
  Agendamento,
} from "../../types/agenda";

import type {
  MensagemWhatsAppAgenda,
  RegistroMensagemWhatsAppAgenda,
  TipoMensagemWhatsAppAgenda,
} from "../../types/whatsapp-agenda";

import "./whatsapp-agenda-actions.css";

interface WhatsAppAgendaActionsProps {
  agendamento: Agendamento;
}

interface ConfiguracaoMensagem {
  titulo: string;
  descricao: string;
  icone: React.ReactNode;
}

type TipoComRegistro =
  | "CONFIRMACAO"
  | "LEMBRETE";

interface RegistrosEnvio {
  CONFIRMACAO: string | null;
  LEMBRETE: string | null;
}

const tiposMensagem: TipoMensagemWhatsAppAgenda[] = [
  "CONFIRMACAO",
  "LEMBRETE",
  "REAGENDAMENTO",
  "CANCELAMENTO",
];

const configuracoesMensagem: Record<
  TipoMensagemWhatsAppAgenda,
  ConfiguracaoMensagem
> = {
  CONFIRMACAO: {
    titulo: "Confirmação",
    descricao:
      "Confirme a presença do paciente.",
    icone:
      <FiCheckCircle />,
  },

  LEMBRETE: {
    titulo: "Lembrete",
    descricao:
      "Lembre o paciente do horário.",
    icone:
      <FiClock />,
  },

  REAGENDAMENTO: {
    titulo: "Reagendamento",
    descricao:
      "Envie a nova data e horário.",
    icone:
      <FiCalendar />,
  },

  CANCELAMENTO: {
    titulo: "Cancelamento",
    descricao:
      "Avise sobre o cancelamento.",
    icone:
      <FiXCircle />,
  },
};

function tipoPossuiRegistro(
  tipo: TipoMensagemWhatsAppAgenda,
): tipo is TipoComRegistro {
  return (
    tipo === "CONFIRMACAO" ||
    tipo === "LEMBRETE"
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

  const campo =
    document.createElement(
      "textarea",
    );

  campo.value =
    texto;

  campo.style.position =
    "fixed";

  campo.style.left =
    "-9999px";

  campo.style.top =
    "0";

  document.body.appendChild(
    campo,
  );

  campo.focus();
  campo.select();

  const copiado =
    document.execCommand(
      "copy",
    );

  document.body.removeChild(
    campo,
  );

  if (!copiado) {
    throw new Error(
      "Não foi possível copiar a mensagem.",
    );
  }
}

function WhatsAppAgendaActions({
  agendamento,
}: WhatsAppAgendaActionsProps) {
  const tipoInicial:
    TipoMensagemWhatsAppAgenda =
    agendamento.status ===
    "CANCELADO"
      ? "CANCELAMENTO"
      : "CONFIRMACAO";

  const [
    tipoSelecionado,
    setTipoSelecionado,
  ] =
    useState<TipoMensagemWhatsAppAgenda>(
      tipoInicial,
    );

  const [
    mensagemAtual,
    setMensagemAtual,
  ] =
    useState<MensagemWhatsAppAgenda | null>(
      null,
    );

  const [
    registrosEnvio,
    setRegistrosEnvio,
  ] =
    useState<RegistrosEnvio>({
      CONFIRMACAO:
        agendamento.confirmacaoEnviadaEm,

      LEMBRETE:
        agendamento.lembreteEnviadoEm,
    });

  const [
    carregando,
    setCarregando,
  ] =
    useState(false);

  const [
    abrindoWhatsApp,
    setAbrindoWhatsApp,
  ] =
    useState(false);

  const [
    copiando,
    setCopiando,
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

  async function carregarMensagem(
    tipo:
      TipoMensagemWhatsAppAgenda,
  ) {
    try {
      setCarregando(
        true,
      );

      setErro("");
      setSucesso("");

      const response =
        await api.get<MensagemWhatsAppAgenda>(
          `/agendamentos/${agendamento.id}/whatsapp`,
          {
            params: {
              tipo,
            },
          },
        );

      setMensagemAtual(
        response.data,
      );

      return response.data;
    } catch (error) {
      console.error(
        error,
      );

      setMensagemAtual(
        null,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível preparar a mensagem do WhatsApp.",
        ),
      );

      return null;
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(() => {
    const novoTipo:
      TipoMensagemWhatsAppAgenda =
      agendamento.status ===
      "CANCELADO"
        ? "CANCELAMENTO"
        : "CONFIRMACAO";

    setTipoSelecionado(
      novoTipo,
    );

    setMensagemAtual(
      null,
    );

    setRegistrosEnvio({
      CONFIRMACAO:
        agendamento.confirmacaoEnviadaEm,

      LEMBRETE:
        agendamento.lembreteEnviadoEm,
    });

    setErro("");
    setSucesso("");

    void carregarMensagem(
      novoTipo,
    );
  }, [
    agendamento.id,
    agendamento.status,
  ]);

  async function selecionarTipo(
    tipo:
      TipoMensagemWhatsAppAgenda,
  ) {
    setTipoSelecionado(
      tipo,
    );

    await carregarMensagem(
      tipo,
    );
  }

  async function obterMensagemSelecionada() {
    if (
      mensagemAtual?.tipo ===
      tipoSelecionado
    ) {
      return mensagemAtual;
    }

    return carregarMensagem(
      tipoSelecionado,
    );
  }

  async function registrarEnvio(
    dados:
      MensagemWhatsAppAgenda,
  ) {
    if (
      !dados.podeMarcarEnviado ||
      !tipoPossuiRegistro(
        dados.tipo,
      )
    ) {
      return;
    }

    try {
      const response =
        await api.patch<RegistroMensagemWhatsAppAgenda>(
          `/agendamentos/${agendamento.id}/whatsapp/enviado`,
          {
            tipo:
              dados.tipo,
          },
        );

      const registro =
        dados.tipo ===
        "CONFIRMACAO"
          ? response.data
              .agendamento
              .confirmacaoEnviadaEm
          : response.data
              .agendamento
              .lembreteEnviadoEm;

      setRegistrosEnvio(
        (
          estadoAtual,
        ) => ({
          ...estadoAtual,
          [dados.tipo]:
            registro,
        }),
      );

      setMensagemAtual(
        (
          estadoAtual,
        ) =>
          estadoAtual
            ? {
                ...estadoAtual,
                enviadoEm:
                  registro,
              }
            : estadoAtual,
      );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        "O WhatsApp foi aberto, mas não foi possível registrar o envio no sistema.",
      );
    }
  }

  async function abrirWhatsApp() {
    try {
      setAbrindoWhatsApp(
        true,
      );

      setErro("");
      setSucesso("");

      const dados =
        await obterMensagemSelecionada();

      if (!dados) {
        return;
      }

      const novaJanela =
        window.open(
          dados.url,
          "_blank",
        );

      if (!novaJanela) {
        throw new Error(
          "O navegador bloqueou a abertura do WhatsApp. Permita pop-ups para este sistema.",
        );
      }

      try {
        novaJanela.opener =
          null;
      } catch {
        // O navegador pode bloquear essa alteração.
      }

      setSucesso(
        "WhatsApp aberto com a mensagem preenchida.",
      );

      await registrarEnvio(
        dados,
      );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível abrir o WhatsApp.",
        ),
      );
    } finally {
      setAbrindoWhatsApp(
        false,
      );
    }
  }

  async function copiarMensagem() {
    try {
      setCopiando(
        true,
      );

      setErro("");
      setSucesso("");

      const dados =
        await obterMensagemSelecionada();

      if (!dados) {
        return;
      }

      await copiarTexto(
        dados.mensagem,
      );

      setSucesso(
        "Mensagem copiada para a área de transferência.",
      );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível copiar a mensagem.",
        ),
      );
    } finally {
      setCopiando(
        false,
      );
    }
  }

  async function atualizarMensagem() {
    await carregarMensagem(
      tipoSelecionado,
    );
  }

  return (
    <section className="whatsapp-agenda-panel">
      <header className="whatsapp-agenda-header">
        <div className="whatsapp-agenda-title">
          <span className="whatsapp-agenda-icon">
            <FaWhatsapp />
          </span>

          <div>
            <span>
              COMUNICAÇÃO COM O PACIENTE
            </span>

            <h3>
              WhatsApp do agendamento
            </h3>

            <p>
              Selecione a mensagem, confira o texto e abra o WhatsApp.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="whatsapp-refresh-button"
          onClick={() =>
            void atualizarMensagem()
          }
          disabled={
            carregando
          }
          title="Atualizar mensagem"
        >
          <FiRefreshCw
            className={
              carregando
                ? "is-spinning"
                : ""
            }
          />
        </button>
      </header>

      <div className="whatsapp-message-types">
        {tiposMensagem.map(
          (
            tipo,
          ) => {
            const configuracao =
              configuracoesMensagem[
                tipo
              ];

            const registro =
              tipoPossuiRegistro(
                tipo,
              )
                ? registrosEnvio[
                    tipo
                  ]
                : null;

            return (
              <button
                key={
                  tipo
                }
                type="button"
                className={`whatsapp-message-type ${
                  tipoSelecionado ===
                  tipo
                    ? "active"
                    : ""
                }`}
                onClick={() =>
                  void selecionarTipo(
                    tipo,
                  )
                }
                disabled={
                  carregando
                }
              >
                <span className="whatsapp-message-type-icon">
                  {
                    configuracao.icone
                  }
                </span>

                <span className="whatsapp-message-type-text">
                  <strong>
                    {
                      configuracao.titulo
                    }
                  </strong>

                  <small>
                    {
                      configuracao.descricao
                    }
                  </small>

                  {registro && (
                    <em>
                      Enviado em{" "}
                      {formatarDataHora(
                        registro,
                      )}
                    </em>
                  )}
                </span>
              </button>
            );
          },
        )}
      </div>

      {erro && (
        <div role="alert" className="whatsapp-agenda-alert error">
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}

      {sucesso && (
        <div role="status" className="whatsapp-agenda-alert success">
          <FiCheckCircle />

          <span>
            {sucesso}
          </span>
        </div>
      )}

      <div className="whatsapp-message-preview">
        <div className="whatsapp-preview-header">
          <div>
            <FiMessageCircle />

            <span>
              Pré-visualização
            </span>
          </div>

          {mensagemAtual?.telefone && (
            <small>
              +{
                mensagemAtual.telefone
              }
            </small>
          )}
        </div>

        {carregando ? (
          <div className="whatsapp-preview-loading">
            <FiRefreshCw />

            <span>
              Preparando mensagem...
            </span>
          </div>
        ) : mensagemAtual ? (
          <pre>
            {
              mensagemAtual.mensagem
            }
          </pre>
        ) : (
          <div className="whatsapp-preview-empty">
            <FiSend />

            <span>
              Selecione um modelo para visualizar a mensagem.
            </span>
          </div>
        )}
      </div>

      <div className="whatsapp-agenda-actions">
        <button
          type="button"
          className="whatsapp-copy-button"
          onClick={() =>
            void copiarMensagem()
          }
          disabled={
            carregando ||
            copiando ||
            abrindoWhatsApp
          }
        >
          {copiando ? (
            <FiRefreshCw className="is-spinning" />
          ) : (
            <FiCopy />
          )}

          {copiando
            ? "Copiando..."
            : "Copiar mensagem"}
        </button>

        <button
          type="button"
          className="whatsapp-open-button"
          onClick={() =>
            void abrirWhatsApp()
          }
          disabled={
            carregando ||
            abrindoWhatsApp ||
            copiando
          }
        >
          {abrindoWhatsApp ? (
            <FiRefreshCw className="is-spinning" />
          ) : (
            <FaWhatsapp />
          )}

          {abrindoWhatsApp
            ? "Abrindo..."
            : "Abrir WhatsApp"}

          {!abrindoWhatsApp && (
            <FiExternalLink />
          )}
        </button>
      </div>

      <footer className="whatsapp-agenda-footer">
        <FiAlertTriangle />

        <span>
          Confirmações e lembretes são registrados quando o WhatsApp é aberto. O envio final ainda deve ser realizado pelo atendente.
        </span>
      </footer>
    </section>
  );
}

export default WhatsAppAgendaActions;