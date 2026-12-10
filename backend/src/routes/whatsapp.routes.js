// Rotas do módulo WhatsApp (framework multi-clínica).
// Montado em /api/whatsapp (ver app.js). O bloqueio por módulo do tenant
// ("whatsapp" desligado -> 403) é feito pelo middleware de módulo, pelo
// prefixo /whatsapp; os perfis, pelo middleware de permissões.

import { Router } from "express";

import {
  atualizarModeloMensagem,
  cancelarMensagem,
  criarModeloMensagem,
  desconectarWhatsAppController,
  enviarMensagemWhatsApp,
  excluirModeloMensagem,
  listarConfirmacoesWhatsApp,
  listarHistoricoMensagens,
  listarHistoricoPaciente,
  listarModelosMensagem,
  marcarMensagemEnviada,
  marcarMensagemFalhou,
  obterConfiguracaoWhatsAppController,
  obterLinkClinicaWhatsAppController,
  obterStatusWhatsApp,
  salvarConfiguracaoWhatsAppController,
  salvarLinkClinicaWhatsAppController,
  testarConexaoWhatsAppController,
} from "../controllers/whatsapp.controller.js";

const whatsappRoutes = Router();

whatsappRoutes.get("/status", obterStatusWhatsApp);

// Conexão do WhatsApp Business (Cloud API da Meta) — uma por clínica.
// Escrita e teste exigem ADMIN (verificado no controller); a leitura
// usa as permissões do módulo como as demais rotas.
whatsappRoutes.get("/conexao", obterConfiguracaoWhatsAppController);
whatsappRoutes.post("/conexao", salvarConfiguracaoWhatsAppController);
whatsappRoutes.post(
  "/conexao/testar",
  testarConexaoWhatsAppController,
);
whatsappRoutes.delete("/conexao", desconectarWhatsAppController);

whatsappRoutes.get("/confirmacoes", listarConfirmacoesWhatsApp);

// Link wa.me + QR da própria clínica (número de atendimento). Só
// exibe o link/QR — não conecta sessão nenhuma. A escrita exige
// ADMIN (verificado no controller).
whatsappRoutes.get("/link-clinica", obterLinkClinicaWhatsAppController);
whatsappRoutes.put("/link-clinica", salvarLinkClinicaWhatsAppController);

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
