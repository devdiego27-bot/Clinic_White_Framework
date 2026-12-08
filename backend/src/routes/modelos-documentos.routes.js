import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  alterarStatusModeloDocumento,
  atualizarModeloDocumento,
  buscarModeloDocumento,
  criarModeloDocumento,
  excluirModeloDocumento,
  listarModelosDocumentos,
  listarVersoesModeloDocumento,
} from "../controllers/modelos-documentos.controller.js";

const router = Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  listarModelosDocumentos,
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  buscarModeloDocumento,
);

router.get(
  "/:id/versoes",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  listarVersoesModeloDocumento,
);

router.post(
  "/",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  criarModeloDocumento,
);

router.put(
  "/:id",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  atualizarModeloDocumento,
);

router.patch(
  "/:id/status",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  alterarStatusModeloDocumento,
);

router.delete(
  "/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  excluirModeloDocumento,
);

export default router;