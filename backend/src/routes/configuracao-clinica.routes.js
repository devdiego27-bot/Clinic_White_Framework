import { Router } from "express";

import { buscarConfiguracaoClinica } from "../controllers/configuracao-clinica.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const configuracaoClinicaRoutes = Router();

configuracaoClinicaRoutes.use(
  autenticarUsuario,
  autorizarPerfis("ADMIN"),
);

configuracaoClinicaRoutes.get("/", buscarConfiguracaoClinica);

// A gravação do modelo da clínica (modo + nome do sistema) saiu da
// clínica: só o painel do dono define (PUT /painel-dono/tenants/:id/
// configuracao). Um usuário da clínica tentando gravar aqui recebe 403
// — nunca silencioso, para o motivo ficar claro no cliente.
configuracaoClinicaRoutes.put("/", (request, response) =>
  response.status(403).json({
    erro:
      "A configuração da clínica é definida pelo painel do dono.",
  }),
);

export default configuracaoClinicaRoutes;
