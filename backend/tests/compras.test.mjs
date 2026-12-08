import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calcularTotaisPedido, gerarParcelasCompra, validarCondicaoPagamentoCompra } from "../src/services/compras.service.js";

test("calcula multiplos itens, descontos e frete somente com Decimal", () => {
  const resultado = calcularTotaisPedido([
    { produtoId: "p1", quantidade: "2.000", valorUnitario: "100.0000", desconto: "10.00" },
    { produtoId: "p2", quantidade: "0.500", valorUnitario: "120.0000", desconto: "0" },
  ], "5", "20");
  assert.equal(resultado.subtotal.toFixed(2), "250.00");
  assert.equal(resultado.valorTotal.toFixed(2), "265.00");
  assert.equal(resultado.itens[0].valorTotal.toFixed(2), "190.00");
});

test("rejeita quantidade, escala e descontos invalidos", () => {
  assert.throws(() => calcularTotaisPedido([{ produtoId: "p", quantidade: 0, valorUnitario: 1 }]), (e) => e.codigo === "quantidade_invalido");
  assert.throws(() => calcularTotaisPedido([{ produtoId: "p", quantidade: "1.0001", valorUnitario: 1 }]), (e) => e.codigo === "quantidade_invalido");
  assert.throws(() => calcularTotaisPedido([{ produtoId: "p", quantidade: 1, valorUnitario: 1, desconto: 2 }]), (e) => e.codigo === "desconto_item_invalido");
});

test("parcelamento fecha centavos e respeita intervalo", () => {
  const parcelas = gerarParcelasCompra("100.01", 3, new Date("2026-08-20T12:00:00Z"), 30);
  assert.deepEqual(parcelas.map((p) => p.valor.toFixed(2)), ["33.34", "33.34", "33.33"]);
  assert.equal(parcelas.reduce((s, p) => s.plus(p.valor), parcelas[0].valor.minus(parcelas[0].valor)).toFixed(2), "100.01");
  assert.equal((parcelas[1].vencimento - parcelas[0].vencimento) / 86400000, 30);
  assert.equal(validarCondicaoPagamentoCompra({ numeroParcelas: 2, intervaloParcelasDias: 15 }).numeroParcelas, 2);
  assert.throws(() => validarCondicaoPagamentoCompra({ numeroParcelas: 0 }), (e) => e.codigo === "parcelas_invalidas");
});

test("rotas protegem aprovacao e profissional nao recebe acesso ao modulo", async () => {
  const [rotas, modulo, servico] = await Promise.all([
    readFile(new URL("../src/routes/compras.routes.js", import.meta.url), "utf8"),
    readFile(new URL("../../frontend/src/modules/modulos-publicados.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/services/compras.service.js", import.meta.url), "utf8"),
  ]);
  assert.match(rotas, /\/:id\/aprovar[\s\S]*autorizarPerfis\("ADMIN"\)/);
  assert.match(rotas, /recebimentos\/:recebimentoId\/estornar[\s\S]*autorizarPerfis\("ADMIN"\)/);
  assert.doesNotMatch(modulo.match(/recurso: "PEDIDOS_COMPRA"[\s\S]*?Componente:/)?.[0] || "", /PROFISSIONAL/);
  assert.match(servico, /pedidoCompraId_chaveIdempotencia/);
  assert.match(servico, /pg_advisory_xact_lock/);
  assert.match(servico, /quantidade_excede_pendente/);
  assert.match(servico, /origem: "COMPRA"/);
  assert.match(servico, /recebimento-consumido-nao-estornavel|recebimento_consumido_nao_estornavel/);
  assert.match(servico, /recebimento-compra:\$\{recebimentoId\}/);
  assert.match(servico, /movimentacaoEstornoId/);
  assert.match(servico, /PARCIALMENTE_RECEBIDO/);
  assert.match(servico, /gerarContaPagarRecebimento/);
  assert.match(servico, /recebimentoCompraId/);
  assert.match(servico, /recebimento_financeiro_pago/);
  assert.match(servico, /status: "CANCELADA"/);
});
