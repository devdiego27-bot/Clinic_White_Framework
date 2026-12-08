import {
  Router,
} from "express";

import {
  atualizarAgendamento,
  atualizarBloqueioAgenda,
  atualizarStatusAgendamento,
  buscarAgendamento,
  criarAgendamento,
  criarBloqueioAgenda,
  excluirAgendamento,
  excluirBloqueioAgenda,
  listarAgenda,
  listarMinhaAgenda,
  listarAgendamentosPaciente,
  listarProfissionaisAgenda,
} from "../controllers/agenda.controller.js";

const agendaRoutes =
  Router();

agendaRoutes.get(
  "/agenda/minha",
  listarMinhaAgenda,
);

agendaRoutes.get(
  "/agenda",
  listarAgenda,
);

agendaRoutes.get(
  "/agenda/profissionais",
  listarProfissionaisAgenda,
);

agendaRoutes.get(
  "/pacientes/:pacienteId/agendamentos",
  listarAgendamentosPaciente,
);

agendaRoutes.post(
  "/agendamentos",
  criarAgendamento,
);

agendaRoutes.get(
  "/agendamentos/:id",
  buscarAgendamento,
);

agendaRoutes.put(
  "/agendamentos/:id",
  atualizarAgendamento,
);

agendaRoutes.patch(
  "/agendamentos/:id/status",
  atualizarStatusAgendamento,
);

agendaRoutes.delete(
  "/agendamentos/:id",
  excluirAgendamento,
);

agendaRoutes.post(
  "/bloqueios-agenda",
  criarBloqueioAgenda,
);

agendaRoutes.put(
  "/bloqueios-agenda/:id",
  atualizarBloqueioAgenda,
);

agendaRoutes.delete(
  "/bloqueios-agenda/:id",
  excluirBloqueioAgenda,
);

export default agendaRoutes;