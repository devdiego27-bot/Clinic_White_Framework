// Rotas do módulo WhatsApp (framework multi-clínica).
// Montado em /api/whatsapp (ver app.js). O bloqueio por módulo do tenant
// ("whatsapp" desligado -> 403) é feito pelo middleware de módulo, pelo
// prefixo /whatsapp; os perfis, pelo middleware de permissões.

import { Router } from "express";

import {
  atualizarModeloMensagem,
  cancelarMensagem,
  criarModeloMensagem,
  enviarMensagemWhatsApp,
  excluirModeloMensagem,
  listarConfirmacoesWhatsApp,
  listarHistoricoMensagens,
  listarHistoricoPaciente,
  listarModelosMensagem,
  marcarMensagemEnviada,
  marcarMensagemFalhou,
  obterStatusWhatsApp,
} from "../controllers/whatsapp.controller.js";

const whatsappRoutes = Router();

whatsappRoutes.get("/status", obterStatusWhatsApp);

whatsappRoutes.get("/confirmacoes", listarConfirmacoesWhatsApp);

whatsappRoutes.get("/modelos", listarModelosMensagem);
whatsappRoutes.post("/modelos", criarModeloMensagem);
whatsappRoutes.patch("/modelos/:id", atualizarModeloMensagem);
whatsappRoutes.delete("/modelos/:id", excluirModeloMensagem);

whatsappRoutes.get("/historico", listarHistoricoMensagens);
whatsappRoutes.get(
  "/historico/paciente/:pacienteId",
  listarHistoricoPaciente,
);

whatsappRoutes.post("/enviar", enviarMensagemWhatsApp);
whatsappRoutes.patch("/historico/:id/enviado", marcarMensagemEnviada);
whatsappRoutes.patch("/historico/:id/falhou", marcarMensagemFalhou);
whatsappRoutes.patch("/historico/:id/cancelar", cancelarMensagem);

export default whatsappRoutes;
