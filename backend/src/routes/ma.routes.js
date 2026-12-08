import {
  Router,
  raw,
} from "express";

import {
  autenticarUsuario,
} from "../middlewares/autenticacao.middleware.js";

import {
  protegerMaVoice,
} from "../middlewares/ma-voice-protecao.middleware.js";

import {
  statusMaVoice,
  transcreverMaVoice,
} from "../modules/ma/voice/ma-voice.controller.js";

import {
  acoesMa,
  politicaMa,
  prepararMa,
  statusMa,
} from "../controllers/ma.controller.js";

import {
  interpretarSecretariaMa,
} from "../modules/ma/secretaria/ma-secretaria.controller.js";

import {
  capacidadesMaCompleta,
  interpretarMaCompleta,
} from "../modules/ma/core/ma-completa.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/status",
  statusMa,
);

router.get(
  "/politica",
  politicaMa,
);

router.get(
  "/acoes",
  acoesMa,
);

/*
 * ==========================================================
 * MA VOICE
 * ==========================================================
 */

router.get(
  "/voice/status",
  statusMaVoice,
);

router.post(
  "/voice/transcrever",

  raw({
    type: [
      "audio/webm",
      "video/webm",
      "audio/wav",
      "audio/x-wav",
      "audio/mpeg",
      "audio/mp3",
      "audio/mp4",
      "audio/aac",
      "audio/ogg",
      "application/octet-stream",
    ],

    limit:
      "40mb",
  }),

  protegerMaVoice,

  transcreverMaVoice,
);


/*
 * SOMENTE PREPARA.
 * Nao existe endpoint executar.
 */
router.post(
  "/acoes/preparar",
  prepararMa,
);


router.post(
  "/secretaria/interpretar",
  interpretarSecretariaMa,
);

router.get(
  "/assistente/capacidades",
  capacidadesMaCompleta,
);

router.post(
  "/assistente/interpretar",
  interpretarMaCompleta,
);

export default router;
