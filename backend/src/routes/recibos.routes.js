import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  buscarReciboPorId,
  cancelarRecibo,
  criarReciboManual,
  criarReciboPorParcela,
  atualizarReciboManual,
  criarReciboPorPagamento,
  emitirRecibo,
  listarRecibosPaciente,
} from "../controllers/recibos.controller.js";

import {
  listarProfissionaisParaRecibo,
  prepararDocumentoDoRecibo,
} from "../controllers/recibos-documentos.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/pacientes/:pacienteId",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),

  listarRecibosPaciente,
);

router.get(
  "/profissionais",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),

  listarProfissionaisParaRecibo,
);

router.get(
  "/:id",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),

  buscarReciboPorId,
);

router.post(
  "/pagamentos/:pagamentoId",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  criarReciboPorPagamento,
);

router.post(
  "/parcelas/:parcelaId",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  criarReciboPorParcela,
);

router.post(
  "/manual",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  criarReciboManual,
);

router.patch(
  "/:id",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  atualizarReciboManual,
);

router.patch(
  "/:id/emitir",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  emitirRecibo,
);

router.post(
  "/:id/documento",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  prepararDocumentoDoRecibo,
);

router.patch(
  "/:id/cancelar",

  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "FINANCEIRO",
  ),

  cancelarRecibo,
);

export default router;
