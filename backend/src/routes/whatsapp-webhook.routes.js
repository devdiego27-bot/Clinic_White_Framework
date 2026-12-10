// Rotas do webhook do WhatsApp Business (Cloud API da Meta).
//
// Montadas em app.js ANTES do express.json() global, com express.raw(),
// porque a verificação da assinatura X-Hub-Signature-256 precisa do
// corpo cru. Não passam pelo resolver de tenant nem por autenticação JWT:
// o tenant é resolvido pelo phone_number_id do callback.

import express from "express";

import {
  receberWebhookWhatsApp,
  verificarWebhookWhatsApp,
} from "../controllers/whatsapp-webhook.controller.js";

const router = express.Router();

router.get("/", verificarWebhookWhatsApp);
router.post("/", receberWebhookWhatsApp);

export default router;
