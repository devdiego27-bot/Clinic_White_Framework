import { Router } from "express";

import { listarProfissionais } from "../controllers/profissionais.controller.js";

const profissionaisRoutes = Router();

profissionaisRoutes.get("/profissionais", listarProfissionais);

export default profissionaisRoutes;
