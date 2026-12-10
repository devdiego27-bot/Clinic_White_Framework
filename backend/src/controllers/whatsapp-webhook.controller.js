// Webhook do WhatsApp Business (Cloud API da Meta).
//
// Endpoint único, fora do /api e fora do resolver de tenant: a Meta não
// manda Host de clínica nem token JWT — o tenant é resolvido pelo
// phone_number_id que vem dentro do callback.
//
// GET  /webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
//   Verificação da Meta: o verify_token precisa ser igual ao guardado na
//   configuração da clínica (ou, em último caso, ao WHATSAPP_VERIFY_TOKEN
//   do ambiente). Devolve o challenge como texto puro.
//
// POST /webhooks/whatsapp
//   Callbacks de status (sent/delivered/read/failed) e de mensagens
//   recebidas. A assinatura X-Hub-Signature-256 (HMAC-SHA256 do corpo cru
//   com o app secret) é verificada antes de qualquer processamento; sem
//   assinatura válida, 401. O status de entrega atualiza a mensagem
//   correspondente (pelo id externo wamid) no banco da clínica. Mensagem
//   recebida não é tratada (sem caixa de entrada no módulo): só registrada
//   no log, sem erro, para não quebrar o webhook da Meta.
//
// O corpo precisa chegar cru (Buffer) para o HMAC bater — por isso a
// rota é montada em app.js ANTES do express.json(), com express.raw().
// Responde sempre 200 aos callbacks válidos (a Meta reenvia quando não
// recebe 200).

import {
  listarConfiguracoesWhatsApp,
  resolverTenantPorPhoneNumberId,
  verificarAssinaturaWebhook,
} from "../services/whatsapp-business.service.js";

// Mapeia o status da Meta para o statusEntrega guardado no histórico.
const MAPA_STATUS_ENTREGA = {
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
  deleted: "deleted",
};

export function verificarWebhookWhatsApp(request, response) {
  const mode = String(request.query["hub.mode"] || "");
  const token = String(request.query["hub.verify_token"] || "");
  const challenge = String(request.query["hub.challenge"] || "");

  if (mode !== "subscribe" || !token || !challenge) {
    return response.status(400).json({
      erro: "Parâmetros de verificação do webhook incompletos.",
    });
  }

  return listarConfiguracoesWhatsApp()
    .then((configuracoes) => {
      const tokenValido =
        configuracoes.some(
          (item) => item.configuracao.verifyToken === token,
        ) ||
        (process.env.WHATSAPP_VERIFY_TOKEN &&
          token === process.env.WHATSAPP_VERIFY_TOKEN);

      if (!tokenValido) {
        return response.status(403).json({
          erro: "Verify token inválido.",
        });
      }

      return response.status(200).send(challenge);
    })
    .catch((error) => {
      console.error(
        "[webhook-whatsapp] Erro na verificação:",
        error,
      );

      return response.status(500).json({
        erro: "Não foi possível verificar o webhook.",
      });
    });
}

export async function receberWebhookWhatsApp(request, response) {
  const corpoCru = request.body;

  if (!Buffer.isBuffer(corpoCru)) {
    return response.status(400).json({
      erro: "Corpo do webhook inválido.",
    });
  }

  let payload;

  try {
    payload = JSON.parse(corpoCru.toString("utf8"));
  } catch {
    return response.status(400).json({
      erro: "Corpo do webhook não é JSON.",
    });
  }

  const assinatura = request.headers["x-hub-signature-256"];

  // A assinatura depende do segredo da clínica, que só é conhecido depois
  // de resolver o tenant pelo phone_number_id do primeiro status.
  const primeiroStatus = extrairPrimeiroStatus(payload);
  const phoneNumberId = primeiroStatus?.phoneNumberId || null;

  if (!phoneNumberId) {
    // Sem phone_number_id não há como resolver o tenant nem verificar a
    // assinatura: responde 200 para não gerar reenvios em loop da Meta,
    // mas não processa nada.
    console.warn(
      "[webhook-whatsapp] Callback sem phone_number_id; ignorado.",
    );

    return response.status(200).json({ recebido: true });
  }

  const resolvido = await resolverTenantPorPhoneNumberId(phoneNumberId);

  if (!resolvido) {
    console.warn(
      "[webhook-whatsapp] phone_number_id desconhecido:",
      phoneNumberId,
    );

    return response.status(200).json({ recebido: true });
  }

  const assinaturaValida = verificarAssinaturaWebhook(
    corpoCru,
    assinatura,
    resolvido.configuracao,
  );

  if (!assinaturaValida) {
    console.warn(
      "[webhook-whatsapp] Assinatura inválida para o tenant",
      resolvido.tenant.slug,
    );

    return response.status(401).json({
      erro: "Assinatura do webhook inválida.",
    });
  }

  const resultados = await processarPayload(
    resolvido.prisma,
    payload,
  );

  return response.status(200).json({
    recebido: true,
    processados: resultados.processados,
  });
}

function extrairPrimeiroStatus(payload) {
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    for (const change of changes) {
      const statuses = change?.value?.statuses;

      if (Array.isArray(statuses) && statuses.length > 0) {
        return { phoneNumberId: change.value.metadata?.phone_number_id };
      }
    }
  }

  return null;
}

async function processarPayload(prisma, payload) {
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  let processados = 0;

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    for (const change of changes) {
      const value = change?.value || {};
      const statuses = Array.isArray(value.statuses) ? value.statuses : [];

      for (const status of statuses) {
        const idExterno = String(status.id || "").trim();
        const statusMeta = MAPA_STATUS_ENTREGA[status.status];

        if (!idExterno || !statusMeta) continue;

        const atualizacao = { statusEntrega: statusMeta };

        if (statusMeta === "failed") {
          atualizacao.status = "FALHOU";

          const erro = status.errors?.[0];

          atualizacao.motivoFalha = erro
            ? `Meta (${erro.code || "?"}): ${erro.title || erro.message || "Falha na entrega."}`
            : "A Meta informou falha na entrega.";
        }

        try {
          const resultado = await prisma.mensagemWhatsApp.updateMany({
            where: { mensagemExternaId: idExterno },
            data: atualizacao,
          });

          processados += resultado.count;
        } catch (error) {
          console.error(
            "[webhook-whatsapp] Falha ao atualizar status da mensagem",
            idExterno,
            error,
          );
        }
      }
    }
  }

  return { processados };
}
