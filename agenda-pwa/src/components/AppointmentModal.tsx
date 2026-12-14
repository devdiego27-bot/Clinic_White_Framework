import {
  useState,
} from "react";

import type {
  AgendamentoApp,
  StatusAgendamento,
} from "../types/agenda";

import {
  atualizarMeuStatus,
} from "../services/agenda";

import {
  duracaoMinutos,
  formatarHora,
} from "../utils/data";

import {
  mensagemErro,
} from "../utils/erro";

const nomesStatus:
  Record<string, string> = {
    AGENDADO:
      "Agendado",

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

export default function AppointmentModal({
  item,
  onClose,
  onAtualizado,
}: {
  item: AgendamentoApp;
  onClose: () => void;
  onAtualizado: () => Promise<void>;
}) {
  const [
    processando,
    setProcessando,
  ] =
    useState<
      StatusAgendamento | ""
    >("");

  const [
    erro,
    setErro,
  ] =
    useState("");

  async function mudarStatus(
    novoStatus:
      StatusAgendamento,
  ) {
    try {
      setProcessando(
        novoStatus,
      );

      setErro("");

      await atualizarMeuStatus(
        item.id,
        novoStatus,
        item.area,
      );

      await onAtualizado();

      onClose();
    } catch (error) {
      setErro(
        mensagemErro(
          error,
          "Não foi possível atualizar o atendimento.",
        ),
      );
    } finally {
      setProcessando("");
    }
  }

  const duracao =
    duracaoMinutos(
      item.inicio,
      item.fim,
    );

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
    >
      <section
        className="appointment-modal"
        onClick={(event) =>
          event.stopPropagation()
        }
      >
        <div className="modal-handle" />

        <header className="modal-header">
          <div>
            <span className="eyebrow">
              ATENDIMENTO
            </span>

            <h2>
              {item.paciente?.nome ||
                "Paciente"}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="modal-status-line">
          <span
            className={`status status-${item.status.toLowerCase()}`}
          >
            {nomesStatus[
              item.status
            ]}
          </span>

          <span>
            {item.area ===
            "ODONTOLOGIA"
              ? "Odontologia"
              : "Harmonização"}
          </span>
        </div>

        <div className="detail-grid">
          <div>
            <span>
              Horário
            </span>

            <strong>
              {formatarHora(
                item.inicio,
              )}
              {" – "}
              {formatarHora(
                item.fim,
              )}
            </strong>
          </div>

          <div>
            <span>
              Duração
            </span>

            <strong>
              {duracao} min
            </strong>
          </div>
        </div>

        <div className="detail-section">
          <span>
            Procedimento
          </span>

          <strong>
            {item.procedimento ||
              item.titulo ||
              "Não informado"}
          </strong>
        </div>

        {item.sala && (
          <div className="detail-section">
            <span>
              Sala
            </span>

            <strong>
              {item.sala}
            </strong>
          </div>
        )}

        {item.observacoes && (
          <div className="detail-section">
            <span>
              Observações
            </span>

            <p>
              {item.observacoes}
            </p>
          </div>
        )}

        {erro && (
          <div role="alert" className="alert">
            {erro}
          </div>
        )}

        <div className="quick-actions">
          {item.status ===
            "AGENDADO" && (
            <button
              type="button"
              className="action-confirm"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void mudarStatus(
                  "CONFIRMADO",
                )
              }
            >
              {processando ===
              "CONFIRMADO"
                ? "Confirmando..."
                : "✓ Confirmar"}
            </button>
          )}

          {item.status ===
            "CONFIRMADO" && (
            <button
              type="button"
              className="action-start"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void mudarStatus(
                  "EM_ATENDIMENTO",
                )
              }
            >
              {processando ===
              "EM_ATENDIMENTO"
                ? "Iniciando..."
                : "Iniciar atendimento"}
            </button>
          )}

          {item.status ===
            "EM_ATENDIMENTO" && (
            <button
              type="button"
              className="action-finish"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void mudarStatus(
                  "ATENDIDO",
                )
              }
            >
              {processando ===
              "ATENDIDO"
                ? "Finalizando..."
                : "✓ Finalizar atendimento"}
            </button>
          )}

          {(
            item.status ===
              "AGENDADO" ||
            item.status ===
              "CONFIRMADO"
          ) && (
            <button
              type="button"
              className="action-missed"
              disabled={
                Boolean(
                  processando,
                )
              }
              onClick={() =>
                void mudarStatus(
                  "FALTOU",
                )
              }
            >
              Marcar falta
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
