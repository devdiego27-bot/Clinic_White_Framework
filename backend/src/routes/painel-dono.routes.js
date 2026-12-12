// Painel do Diego (super-admin do framework).
// Tudo aqui usa o REGISTRO — nunca abre o banco de uma clínica, exceto o
// provisionamento (criar banco + migrations + admin), que é o único ponto
// de contato com bancos de clínicas.

import { Router } from "express";

import {
  adicionarDominio,
  alterarStatusTenant,
  atualizarAcessoTenant,
  atualizarBaseTenant,
  atualizarTodasBasesPainel,
  atualizarConfiguracaoTenant,
  atualizarModulosTenant,
  atualizarTemaTenant,
  criarTenant,
  executarMigrations,
  excluirTenant,
  listarLogsTenant,
  listarTenants,
  loginPainel,
  obterBackupTenant,
  obterEstadoBaseTenant,
  obterConfiguracaoTenant,
  obterTenant,
  removerDominio,
  restaurarBackupTenant,
} from "../controllers/painel-dono.controller.js";

import { autenticarPainel } from "../middlewares/autenticacao-painel.middleware.js";

const router = Router();

router.post("/login", loginPainel);

router.use(autenticarPainel);

router.post("/migrations/executar", executarMigrations);
router.get("/tenants", listarTenants);
router.post("/tenants", criarTenant);
router.get("/tenants/:id", obterTenant);
router.get("/tenants/:id/logs", listarLogsTenant);
router.patch("/tenants/:id/status", alterarStatusTenant);
router.put("/tenants/:id/tema", atualizarTemaTenant);
router.put("/tenants/:id/modulos", atualizarModulosTenant);
router.get("/tenants/:id/configuracao", obterConfiguracaoTenant);
router.put("/tenants/:id/configuracao", atualizarConfiguracaoTenant);
router.put("/tenants/:id/acesso", atualizarAcessoTenant);
router.post("/tenants/:id/dominios", adicionarDominio);
router.delete("/tenants/:id/dominios/:dominioId", removerDominio);
router.get("/tenants/:id/backup", obterBackupTenant);
router.post("/tenants/:id/backup/restaurar", restaurarBackupTenant);
router.get("/tenants/:id/atualizacao-base", obterEstadoBaseTenant);
router.post("/tenants/:id/atualizacao-base/atualizar", atualizarBaseTenant);
router.post("/atualizacao-base/atualizar-todas", atualizarTodasBasesPainel);
router.post("/tenants/:id/excluir", excluirTenant);

export default router;
