import {
  Router,
} from "express";

import {
  autenticarUsuario,
} from "../middlewares/autenticacao.middleware.js";

import {
  conversarIaSuporte,
  statusIaSuporte,
} from "../controllers/ia-suporte.controller.js";


import { protegerIaSuporte } from "../middlewares/ia-suporte-protecao.middleware.js";
const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/status",
  statusIaSuporte,
);

router.post(
  "/chat",
  protegerIaSuporte,
  conversarIaSuporte,
);

export default router;
