// Custo do laboratório ligado ao financeiro + horário do backup em
// Brasília: regras puras (descrição/vencimento da conta, detecção de
// baixa e conversão UTC -> America/Sao_Paulo do nome da pasta).
import assert from "node:assert/strict";
import test from "node:test";

import {
  contaTemBaixa,
  descricaoContaLaboratorio,
  vencimentoContaLaboratorio,
} from "../src/services/laboratorio-protese-financeiro.service.js";
import { dataHoraBrasiliaDoBackup } from "../src/services/restauracao-backup.service.js";

const pedidoBase = {
  tipo: "COROA",
  laboratorio: "Lab Sorriso",
  paciente: { nome: "Maria Teste" },
  createdAt: new Date("2026-12-01T12:00:00Z"),
};

test("descrição da conta identifica origem, tipo, paciente e laboratório", () => {
  assert.equal(
    descricaoContaLaboratorio(pedidoBase),
    "Laboratório de prótese — Coroa — Maria Teste — Lab Sorriso",
  );
});

test("vencimento: recebimento manda, depois prazo prometido, depois +30 dias", () => {
  assert.equal(
    vencimentoContaLaboratorio({
      ...pedidoBase,
      dataRecebimento: new Date("2026-12-20T00:00:00Z"),
      prazoEntrega: new Date("2026-12-15T00:00:00Z"),
    }).toISOString(),
    "2026-12-20T00:00:00.000Z",
  );
  assert.equal(
    vencimentoContaLaboratorio({
      ...pedidoBase,
      prazoEntrega: new Date("2026-12-15T00:00:00Z"),
    }).toISOString(),
    "2026-12-15T00:00:00.000Z",
  );
  assert.equal(
    vencimentoContaLaboratorio(pedidoBase).toISOString(),
    "2026-12-31T12:00:00.000Z",
  );
});

test("conta com baixa é detectada por status, pagamento ou valorPago", () => {
  assert.equal(contaTemBaixa(null), false);
  assert.equal(
    contaTemBaixa({ status: "PENDENTE", pagamentos: [], parcelas: [{ valorPago: 0 }] }),
    false,
  );
  assert.equal(contaTemBaixa({ status: "PAGA", pagamentos: [], parcelas: [] }), true);
  assert.equal(contaTemBaixa({ status: "PARCIAL", pagamentos: [], parcelas: [] }), true);
  assert.equal(
    contaTemBaixa({ status: "PENDENTE", pagamentos: [{ id: "p1" }], parcelas: [] }),
    true,
  );
  assert.equal(
    contaTemBaixa({ status: "PENDENTE", pagamentos: [], parcelas: [{ valorPago: "10.00" }] }),
    true,
  );
});

test("horário do backup: pasta em UTC exibida em Brasília", () => {
  // Backup diário das 03:00 de Brasília nasce 06:00 UTC na VPS.
  assert.equal(dataHoraBrasiliaDoBackup("2026-12-12_0600"), "2026-12-12 03:00");
  assert.equal(dataHoraBrasiliaDoBackup("2026-12-12_1242"), "2026-12-12 09:42");
  // Virada de dia na conversão.
  assert.equal(dataHoraBrasiliaDoBackup("2026-01-01_0200"), "2025-12-31 23:00");
  assert.equal(dataHoraBrasiliaDoBackup("lixo"), null);
  assert.equal(dataHoraBrasiliaDoBackup(""), null);
});
