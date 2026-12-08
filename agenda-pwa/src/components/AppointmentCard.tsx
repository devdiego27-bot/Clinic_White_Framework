import type {
  AgendamentoApp,
} from "../types/agenda";

import {
  duracaoMinutos,
  formatarHora,
} from "../utils/data";

const statusLabel:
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

export default function AppointmentCard({
  item,
  destaque = false,
  onOpen,
}: {
  item: AgendamentoApp;
  destaque?: boolean;
  onOpen?: () => void;
}) {
  const paciente =
    item.paciente?.nome ||
    "Paciente";

  const descricao =
    item.procedimento ||
    item.titulo ||
    "Atendimento";

  const duracao =
    duracaoMinutos(
      item.inicio,
      item.fim,
    );

  return (
    <button
      type="button"
      onClick={onOpen}
      className={
        destaque
          ? "appointment-card appointment-card-button appointment-card-featured"
          : "appointment-card appointment-card-button"
      }
    >
      <div className="appointment-time">
        {formatarHora(
          item.inicio,
        )}
      </div>

      <div className="appointment-main">
        <div className="appointment-heading">
          <strong>
            {paciente}
          </strong>

          <span
            className={`status status-${item.status.toLowerCase()}`}
          >
            {statusLabel[
              item.status
            ] || item.status}
          </span>
        </div>

        <p>
          {descricao}
        </p>

        <div className="appointment-meta">
          <span>
            {duracao} min
          </span>

          <span>
            {item.area ===
            "ODONTOLOGIA"
              ? "Odontologia"
              : "Harmonização"}
          </span>

          <span className="view-detail">
            Ver detalhes →
          </span>
        </div>
      </div>
    </button>
  );
}
