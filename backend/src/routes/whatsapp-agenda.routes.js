import {
  Router,
} from "express";

import {
  marcarMensagemWhatsAppEnviada,
  obterMensagemWhatsAppAgendamento,
} from "../controllers/whatsapp-agenda.controller.js";

const whatsappAgendaRoutes =
  Router();

whatsappAgendaRoutes.get(
  "/agendamentos/:id/whatsapp",
  obterMensagemWhatsAppAgendamento,
);

whatsappAgendaRoutes.patch(
  "/agendamentos/:id/whatsapp/enviado",
  marcarMensagemWhatsAppEnviada,
);

export default whatsappAgendaRoutes;