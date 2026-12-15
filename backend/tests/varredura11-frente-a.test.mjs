// Varredura 11 — Frente A (backend): cadeia do dinheiro + auditoria.
// Reproduz os cenários exatos de produção: Odontologia conta de
// R$ 450,00 com R$ 150,00 recebidos e Harmonização conta de
// R$ 333,33 com R$ 111,11 recebidos cancelando evolução sem
// bloquear (conta de orçamento/plano era isenta do bloqueio).
import assert from "node:assert/strict";
import test from "node:test";

import {
  numeroMonetario,
  previsaoParcelas,
  serializarValoresMonetarios,
} from "../src/utils/dinheiro.js";
import {
  avaliarRecebimentoConta,
  saldoContaCentavos,
} from "../src/services/cobranca-unica.service.js";
import {
  cancelarFinanceiroEProducaoEvolucao,
  cancelarFinanceiroEProducaoItemPlano,
  preverCancelamentoEvolucao,
  registrarFinanceiroEProducaoEvolucao,
  valorEfetivoItemPlanoCentavos,
} from "../src/services/producao-profissional.service.js";
import { calcularRepasseProcedimento } from "../src/services/repasse-procedimento.js";
import { calcularRepasseFechamento } from "../src/services/fechamento-financeiro-procedimento.service.js";
import { mapearPlanoLegado } from "../src/services/orcamento-unificado.service.js";
import { serializarOrcamento } from "../src/controllers/orcamento.controller.js";
import {
  calcularTotalOrcamento,
  serializarConta,
  serializarParcela,
} from "../src/controllers/financeiro.controller.js";
import { validarDescontoPagamentoPagar } from "../src/controllers/contas-pagar.controller.js";
import {
  deveAuditarOperacaoGeral,
  extrairNomeRegistroAuditoria,
  identificarRotaAuditoria,
  montarDescricaoAuditoriaGeral,
} from "../src/middlewares/auditoria-geral.middleware.js";
import {
  extrairNomeRegistroAuditoria as extrairNomeController,
  MODULOS_AUDITORIA,
  modulosAuditoriaDaArea,
  montarFiltroAreaAuditoria,
} from "../src/controllers/auditoria.controller.js";

// ------------------------------------------------------------------
// Fakes
// ------------------------------------------------------------------

function cenarioCancelamento({
  areaSistema = "ODONTOLOGIA",
  valorTotal = 450,
  recebido = 150,
  origemConta = "ORCAMENTO",
  statusProducao = "PREVISTO",
} = {}) {
  const conta = {
    id: "conta-1",
    descricao: "Orçamento — Clareamento",
    valorTotal,
    status: recebido > 0 ? "PARCIAL" : "PENDENTE",
    orcamentoId: origemConta === "ORCAMENTO" ? "orc-1" : null,
    planoTratamentoOdontologicoId: origemConta === "PLANO" ? "plano-1" : null,
    planoTratamentoOdontologicoItemId: origemConta === "ITEM_PLANO" ? "item-1" : null,
    evolucaoClinicaId: origemConta === "EVOLUCAO" ? "evo-1" : null,
    parcelas: [{
      id: "par-1", numero: 1, valor: valorTotal,
      valorPago: recebido, status: recebido > 0 ? "PARCIAL" : "PENDENTE",
    }],
    pagamentos: recebido > 0
      ? [{ id: "pag-1", valor: recebido, estornado: false }]
      : [],
  };
  const producao = {
    id: "prod-1",
    origem: areaSistema === "ODONTOLOGIA" ? "ODONTOLOGIA_EVOLUCAO" : "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "evo-1",
    statusRepasse: statusProducao,
    contaReceberId: conta.id,
    contaReceber: conta,
    valorTabela: 500,
    valorCobrado: valorTotal,
    valorRepasse: 180,
    valorRepasseLiquido: 180,
    percentualRepasseAplicado: 40,
    tipoRepasseAplicado: "PERCENTUAL",
    dadosSnapshot: {
      evolucaoId: "evo-1",
      orcamentoId: origemConta === "ORCAMENTO" ? "orc-1" : null,
      planoId: origemConta === "PLANO" ? "plano-1" : null,
      planoItemId: origemConta === "ITEM_PLANO" ? "item-1" : null,
      contaManualReutilizada: origemConta === "MANUAL",
      contaGeradaPelaEvolucao: origemConta === "EVOLUCAO",
    },
  };
  const estado = { conta, producao, parcelasCanceladas: 0, contasCanceladas: 0 };
  const cliente = {
    producaoProfissional: {
      findUnique: async () => estado.producao,
      findMany: async () => [estado.producao],
      update: async ({ data }) => Object.assign(estado.producao, data),
    },
    contaReceber: {
      findFirst: async ({ where }) => {
        if (where.evolucaoClinicaId) {
          return conta.evolucaoClinicaId === where.evolucaoClinicaId ? conta : null;
        }
        if (where.orcamentoId) return conta.orcamentoId === where.orcamentoId ? conta : null;
        if (where.planoTratamentoOdontologicoId) {
          return conta.planoTratamentoOdontologicoId === where.planoTratamentoOdontologicoId ? conta : null;
        }
        if (where.planoTratamentoOdontologicoItemId) {
          return conta.planoTratamentoOdontologicoItemId === where.planoTratamentoOdontologicoItemId ? conta : null;
        }
        return null;
      },
      findMany: async () => [],
      update: async ({ data }) => {
        estado.contasCanceladas += 1;
        return Object.assign(conta, data);
      },
    },
    parcelaReceber: {
      updateMany: async () => {
        estado.parcelasCanceladas += 1;
        return { count: 1 };
      },
    },
    evolucaoClinica: { findMany: async () => [], update: async ({ data }) => data },
    consumoEstoqueProcedimento: { findFirst: async () => null },
  };
  return { estado, cliente };
}

const evolucaoBase = (extra = {}) => ({
  id: "evo-1",
  pacienteId: "pac-1",
  paciente: { id: "pac-1", nome: "Paciente Teste" },
  procedimentoId: "proc-1",
  quantidadeRealizada: 1,
  status: "FINALIZADA",
  ...extra,
});

function cenarioRegistro({
  orcamentos = [],
  planos = [],
  producoesIniciais = [],
  valorPadrao = 500,
} = {}) {
  const estado = {
    contas: [],
    producoes: [...producoesIniciais],
    vinculosGravados: [],
  };
  for (const orcamento of orcamentos) {
    if (orcamento.contaReceber) estado.contas.push(orcamento.contaReceber);
  }
  for (const plano of planos) {
    if (plano.contaReceberUnificada) estado.contas.push(plano.contaReceberUnificada);
    for (const item of plano.itens || []) {
      if (item.contaReceber) estado.contas.push(item.contaReceber);
    }
  }
  const cliente = {
    producaoProfissional: {
      findUnique: async ({ where }) => estado.producoes.find(
        (p) => p.origem === where.origem_origemRegistroId.origem
          && p.origemRegistroId === where.origem_origemRegistroId.origemRegistroId,
      ) || null,
      findMany: async () => estado.producoes.filter((p) => p.statusRepasse !== "CANCELADO"),
      create: async ({ data }) => {
        const producao = { id: `prod-${estado.producoes.length + 1}`, ...data };
        estado.producoes.push(producao);
        return producao;
      },
      update: async ({ where, data }) => Object.assign(
        estado.producoes.find((p) => p.id === where.id), data,
      ),
    },
    procedimento: {
      findFirst: async () => ({
        id: "proc-1",
        nome: "Clareamento",
        valorPadrao,
        tipoRepasseProfissional: "PERCENTUAL",
        percentualRepasseProfissional: 40,
        // Mesmo configurado sobre tabela, com desconto vale o cobrado.
        baseCalculoRepasseProfissional: "VALOR_TABELA",
      }),
    },
    usuario: { findFirst: async () => ({ id: "prof-1", nome: "Dra. Teste" }) },
    orcamento: {
      findMany: async () => orcamentos,
      findFirst: async ({ where }) => orcamentos.find((o) => o.id === where.id) || null,
    },
    orcamentoItem: {
      findFirst: async ({ where }) => {
        for (const orcamento of orcamentos) {
          const item = (orcamento.itens || []).find((i) => i.id === where.id);
          if (item) return { ...item, orcamento };
        }
        return null;
      },
    },
    planoTratamentoOdontologico: {
      findMany: async () => planos,
      findFirst: async ({ where }) => planos.find((p) => p.id === where.id) || null,
    },
    planoTratamentoOdontologicoItem: {
      findFirst: async ({ where }) => {
        for (const plano of planos) {
          const item = (plano.itens || []).find((i) => i.id === where.id);
          if (item) return { ...item, plano };
        }
        return null;
      },
    },
    evolucaoClinica: {
      findMany: async () => [],
      update: async ({ where, data }) => {
        estado.vinculosGravados.push({ id: where.id, ...data });
        return data;
      },
    },
    contaReceber: {
      findMany: async () => [],
      findFirst: async () => null,
      create: async ({ data }) => {
        const conta = { id: `conta-nova-${estado.contas.length + 1}`, ...data };
        estado.contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) => Object.assign(
        estado.contas.find((c) => c.id === where.id), data,
      ),
    },
    parcelaReceber: { updateMany: async () => ({ count: 1 }) },
  };
  return { estado, cliente };
}

const profissional = { id: "prof-1", nome: "Dra. Teste" };

// ------------------------------------------------------------------
// 1) Cancelar evolução com recebimento — cenários exatos varredura 11
// ------------------------------------------------------------------

test("Odontologia: conta de orçamento 450 com 150 recebidos bloqueia 409 e não reverte nada", async () => {
  const { estado, cliente } = cenarioCancelamento({
    areaSistema: "ODONTOLOGIA", valorTotal: 450, recebido: 150,
  });
  await assert.rejects(
    cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
      areaSistema: "ODONTOLOGIA", motivo: "lançamento errado",
    }),
    (erro) => {
      assert.equal(erro.statusCode, 409);
      assert.equal(erro.codigo, "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL");
      assert.match(erro.message, /R\$\s150,00/);
      assert.match(erro.message, /Estorne o pagamento no Financeiro/);
      assert.equal(erro.detalhesCancelamento.recebido.valor, 150);
      assert.equal(erro.detalhesCancelamento.recebido.valorCentavos, 15000);
      assert.equal(erro.contasComRecebimento[0].saldo, 300);
      return true;
    },
  );
  assert.equal(estado.producao.statusRepasse, "PREVISTO");
  assert.equal(estado.conta.status, "PARCIAL");
  assert.equal(estado.contasCanceladas, 0);
});

test("Harmonização: conta de orçamento 333,33 com 111,11 recebidos bloqueia 409", async () => {
  const { estado, cliente } = cenarioCancelamento({
    areaSistema: "HARMONIZACAO", valorTotal: 333.33, recebido: 111.11,
  });
  await assert.rejects(
    cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
      areaSistema: "HARMONIZACAO", motivo: "lançamento errado",
    }),
    (erro) => erro.statusCode === 409
      && /R\$\s111,11/.test(erro.message)
      && erro.detalhesCancelamento.recebido.valorCentavos === 11111,
  );
  assert.equal(estado.producao.statusRepasse, "PREVISTO");
  assert.equal(estado.conta.status, "PARCIAL");
});

test("qualquer origem de conta com recebimento bloqueia: própria, plano, item e manual", async () => {
  for (const origemConta of ["EVOLUCAO", "PLANO", "ITEM_PLANO", "MANUAL"]) {
    const { cliente } = cenarioCancelamento({ origemConta, recebido: 10 });
    await assert.rejects(
      cancelarFinanceiroEProducaoEvolucao({
        cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
        areaSistema: "ODONTOLOGIA", motivo: "erro",
      }),
      (erro) => erro.codigo === "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL",
      origemConta,
    );
  }
});

test("parcela paga sem pagamento ativo e status PARCIAL zerado também contam como recebimento", async () => {
  const { estado, cliente } = cenarioCancelamento({ recebido: 0 });
  estado.conta.pagamentos = [];
  estado.conta.parcelas = [{ id: "par-1", numero: 1, valor: 450, valorPago: 200, status: "PARCIAL" }];
  estado.conta.status = "PARCIAL";
  await assert.rejects(
    cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
      areaSistema: "ODONTOLOGIA", motivo: "erro",
    }),
    (erro) => erro.detalhesCancelamento.recebido.valor === 200,
  );

  const zerado = cenarioCancelamento({ recebido: 0 });
  zerado.estado.conta.status = "PARCIAL";
  assert.equal(avaliarRecebimentoConta(zerado.estado.conta).temRecebimento, true);
});

test("sem recebimento: conta própria cancela, compartilhada preserva, 2º cancelamento idempotente", async () => {
  const propria = cenarioCancelamento({ origemConta: "EVOLUCAO", recebido: 0 });
  const primeira = await cancelarFinanceiroEProducaoEvolucao({
    cliente: propria.cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
    areaSistema: "ODONTOLOGIA", motivo: "erro",
  });
  assert.equal(primeira.statusRepasse, "CANCELADO");
  assert.equal(propria.estado.conta.status, "CANCELADA");
  assert.equal(propria.estado.contasCanceladas, 1);
  const segunda = await cancelarFinanceiroEProducaoEvolucao({
    cliente: propria.cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
    areaSistema: "ODONTOLOGIA", motivo: "erro",
  });
  assert.equal(segunda.statusRepasse, "CANCELADO");
  assert.equal(propria.estado.contasCanceladas, 1, "não cancela de novo");

  const compartilhada = cenarioCancelamento({ origemConta: "ORCAMENTO", recebido: 0 });
  const resultado = await cancelarFinanceiroEProducaoEvolucao({
    cliente: compartilhada.cliente, evolucaoId: "evo-1", evolucao: evolucaoBase(),
    areaSistema: "ODONTOLOGIA", motivo: "erro",
  });
  assert.equal(resultado.statusRepasse, "CANCELADO");
  assert.equal(compartilhada.estado.conta.status, "PENDENTE", "conta do orçamento preservada");
  assert.equal(resultado.cancelamentoFinanceiro.contasPreservadas.length, 1);
  assert.equal(resultado.cancelamentoFinanceiro.contasCanceladas.length, 0);
});

test("prévia de cancelamento expõe valores reais: conta, recebido, saldo, produção, repasse, estoque", async () => {
  const { cliente } = cenarioCancelamento({ recebido: 150 });
  cliente.consumoEstoqueProcedimento.findFirst = async () => ({
    id: "consumo-1",
    areaSistema: "ODONTOLOGIA",
    origemTipo: "ODONTOLOGIA_EVOLUCAO",
    origemRegistroId: "evo-1",
    estornadoEm: null,
    pendenciasEstoque: [{ produtoId: "prod-x", quantidadeFaltante: "0.500" }],
    construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: [{
      areaSistema: "ODONTOLOGIA",
      movimentacaoEstoque: {
        id: "mov-1", produtoId: "prod-x", tipoMovimentacao: "CONSUMO",
        areaSistema: "ODONTOLOGIA", quantidade: "2.000",
        produto: { nome: "Resina", unidadeMedida: "un" },
      },
    }],
  });
  const preview = await preverCancelamentoEvolucao({
    cliente, evolucao: evolucaoBase(), areaSistema: "ODONTOLOGIA",
  });
  assert.equal(preview.podeCancelar, false);
  assert.equal(preview.bloqueadoPorRecebimento, true);
  assert.equal(preview.recebido.valor, 150);
  assert.equal(preview.contas[0].valorTotal, 450);
  assert.equal(preview.contas[0].saldo, 300);
  assert.equal(preview.contas[0].seraCancelada, false);
  assert.equal(preview.producao.valorCobrado, 450);
  assert.equal(preview.repasse.valor, 180);
  assert.equal(preview.estoque.itens[0].produtoNome, "Resina");
  assert.equal(preview.estoque.itens[0].quantidade, 2);
  assert.equal(preview.estoque.pendencias.length, 1);
});

test("cancelar conclusão do item do plano com recebimento bloqueia; sem, cancela produção e conta do item", async () => {
  const montar = (recebido) => {
    const contaItem = {
      id: "conta-item", descricao: "Item Clareamento", valorTotal: 450,
      status: recebido ? "PARCIAL" : "PENDENTE",
      planoTratamentoOdontologicoItemId: "item-1",
      parcelas: [{ id: "par-1", numero: 1, valor: 450, valorPago: recebido, status: recebido ? "PARCIAL" : "PENDENTE" }],
      pagamentos: recebido ? [{ id: "pag-1", valor: recebido, estornado: false }] : [],
    };
    const producao = {
      id: "prod-item", origem: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "item-1",
      statusRepasse: "PREVISTO", contaReceberId: contaItem.id, contaReceber: contaItem,
      dadosSnapshot: { planoId: "plano-1", planoItemId: "item-1" },
    };
    const estado = { contaItem, producao, contasCanceladas: 0 };
    const cliente = {
      producaoProfissional: {
        findUnique: async () => producao,
        update: async ({ data }) => Object.assign(producao, data),
      },
      contaReceber: {
        findFirst: async ({ where }) => (
          where.planoTratamentoOdontologicoItemId === "item-1" ? contaItem : null
        ),
        update: async ({ data }) => {
          estado.contasCanceladas += 1;
          return Object.assign(contaItem, data);
        },
      },
      parcelaReceber: { updateMany: async () => ({ count: 1 }) },
    };
    return { estado, cliente };
  };

  const comRecebimento = montar(150);
  await assert.rejects(
    cancelarFinanceiroEProducaoItemPlano({
      cliente: comRecebimento.cliente, itemId: "item-1", planoId: "plano-1", motivo: "erro",
    }),
    (erro) => erro.statusCode === 409 && /Estorne o pagamento/.test(erro.message),
  );
  assert.equal(comRecebimento.estado.producao.statusRepasse, "PREVISTO");

  const sem = montar(0);
  const resultado = await cancelarFinanceiroEProducaoItemPlano({
    cliente: sem.cliente, itemId: "item-1", planoId: "plano-1", motivo: "erro",
  });
  assert.equal(resultado.producao.statusRepasse, "CANCELADO");
  assert.equal(sem.estado.contaItem.status, "CANCELADA");
});

// ------------------------------------------------------------------
// 2) Cobrança única: vínculo, conflito e desconto
// ------------------------------------------------------------------

const orcamentoAprovado450 = () => ({
  id: "orc-1",
  pacienteId: "pac-1",
  areaSistema: "ODONTOLOGIA",
  status: "APROVADO",
  desconto: 50,
  acrescimo: 0,
  itens: [{
    id: "orc-item-1", procedimentoId: "proc-1", procedimento: "Clareamento",
    quantidade: 1, valorUnitario: 500,
  }],
  contaReceber: {
    id: "conta-orc", descricao: "Orçamento Clareamento", valorTotal: 450,
    status: "PENDENTE", orcamentoId: "orc-1", parcelas: [], pagamentos: [],
  },
});

test("evolução vinculada a item de orçamento com desconto: sem 2ª conta, produção 450, repasse 180", async () => {
  const { estado, cliente } = cenarioRegistro({ orcamentos: [orcamentoAprovado450()] });
  const resultado = await registrarFinanceiroEProducaoEvolucao({
    cliente,
    evolucao: evolucaoBase(),
    profissional,
    areaSistema: "ODONTOLOGIA",
    vinculoCobranca: { orcamentoItemId: "orc-item-1" },
  });
  assert.equal(estado.contas.length, 1, "nenhuma conta nova");
  assert.equal(resultado.contaReceberId, "conta-orc");
  assert.equal(resultado.valorTabela, 500);
  assert.equal(resultado.valorCobrado, 450);
  assert.equal(resultado.valorRepasse, 180, "40% de 450, nunca de 500");
  assert.equal(resultado.baseCalculoRepasseAplicada, "VALOR_COBRADO");
  assert.equal(resultado.dadosSnapshot.orcamentoItemId, "orc-item-1");
  assert.deepEqual(estado.vinculosGravados, [{
    id: "evo-1", orcamentoItemId: "orc-item-1", planoTratamentoOdontologicoItemId: null,
  }]);
});

test("evolução avulsa com orçamento aberto (rascunho) sinaliza 409 vinculável; vínculo e confirmação resolvem", async () => {
  const rascunho = orcamentoAprovado450();
  rascunho.status = "RASCUNHO";
  rascunho.contaReceber = null;
  const { estado, cliente } = cenarioRegistro({ orcamentos: [rascunho] });

  await assert.rejects(
    registrarFinanceiroEProducaoEvolucao({
      cliente, evolucao: evolucaoBase(), profissional, areaSistema: "ODONTOLOGIA",
    }),
    (erro) => {
      assert.equal(erro.statusCode, 409);
      assert.equal(erro.codigo, "COBRANCA_POSSIVEL_DUPLICADA");
      assert.equal(erro.vinculosDisponiveis[0].orcamentoItemId, "orc-item-1");
      assert.equal(erro.vinculosDisponiveis[0].valorEfetivo, 450);
      assert.equal(erro.instrucaoVinculo.campo, "vinculoCobranca");
      return true;
    },
  );
  assert.equal(estado.producoes.length, 0);
  assert.equal(estado.contas.length, 0);

  // Com vínculo: consome o item; conta nasce vinculada ao orçamento
  // (aprovação posterior adota esta, nunca gera a segunda).
  const vinculada = await registrarFinanceiroEProducaoEvolucao({
    cliente, evolucao: evolucaoBase(), profissional, areaSistema: "ODONTOLOGIA",
    vinculoCobranca: { orcamentoItemId: "orc-item-1" },
  });
  assert.equal(vinculada.valorCobrado, 450);
  assert.equal(estado.contas.length, 1);
  assert.equal(estado.contas[0].orcamentoId, "orc-1");
  assert.equal(estado.contas[0].evolucaoClinicaId, "evo-1");

  // Confirmando cobrança distinta: conta própria, sem consumir item.
  const distinta = cenarioRegistro({ orcamentos: [rascunho] });
  const avulsa = await registrarFinanceiroEProducaoEvolucao({
    cliente: distinta.cliente, evolucao: evolucaoBase(), profissional,
    areaSistema: "ODONTOLOGIA", confirmarCobrancaDistinta: true,
  });
  assert.equal(avulsa.valorCobrado, 500);
  assert.equal(avulsa.dadosSnapshot.confirmarCobrancaDistinta, true);
  assert.equal(distinta.estado.contas[0].orcamentoId, undefined);
});

test("item já totalmente consumido não aceita novo vínculo", async () => {
  const { cliente } = cenarioRegistro({
    orcamentos: [orcamentoAprovado450()],
    producoesIniciais: [{
      id: "prod-anterior", origem: "ODONTOLOGIA_EVOLUCAO", origemRegistroId: "evo-0",
      statusRepasse: "PREVISTO", procedimentoId: "proc-1",
      dadosSnapshot: { evolucaoId: "evo-0", orcamentoItemId: "orc-item-1", quantidade: 1 },
    }],
  });
  await assert.rejects(
    registrarFinanceiroEProducaoEvolucao({
      cliente, evolucao: evolucaoBase(), profissional, areaSistema: "ODONTOLOGIA",
      vinculoCobranca: { orcamentoItemId: "orc-item-1" },
    }),
    (erro) => erro.codigo === "ITEM_VINCULADO_JA_CONSUMIDO" && erro.statusCode === 409,
  );
});

const planoAprovado450 = (statusItem = "PENDENTE") => ({
  id: "plano-1",
  areaSistema: "ODONTOLOGIA",
  status: "APROVADO",
  desconto: 50,
  acrescimo: 0,
  valorTotal: 450,
  prontuario: { pacienteId: "pac-1" },
  itens: [{
    id: "plano-item-1", procedimentoId: "proc-1", procedimentoNome: "Clareamento",
    quantidade: 1, valorUnitario: 500, valorTotal: 500, status: statusItem,
    contaReceber: null,
  }],
  contaReceberUnificada: {
    id: "conta-plano", descricao: "Plano Clareamento", valorTotal: 450,
    status: "PENDENTE", planoTratamentoOdontologicoId: "plano-1",
    parcelas: [], pagamentos: [],
  },
});

test("evolução vinculada a item de plano com desconto: sem duplicar conta/produção, repasse sobre 450", async () => {
  const { estado, cliente } = cenarioRegistro({ planos: [planoAprovado450()] });
  const resultado = await registrarFinanceiroEProducaoEvolucao({
    cliente, evolucao: evolucaoBase(), profissional, areaSistema: "ODONTOLOGIA",
    vinculoCobranca: { planoItemId: "plano-item-1" },
  });
  assert.equal(estado.contas.length, 1);
  assert.equal(resultado.contaReceberId, "conta-plano");
  assert.equal(resultado.valorCobrado, 450);
  assert.equal(resultado.valorRepasse, 180);
  assert.equal(estado.vinculosGravados[0].planoTratamentoOdontologicoItemId, "plano-item-1");
});

test("item de plano concluído vinculado devolve a produção existente, sem segunda conta/produção", async () => {
  const producaoItem = {
    id: "prod-item", origem: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "plano-item-1",
    statusRepasse: "PREVISTO", contaReceberId: "conta-plano",
    valorCobrado: 450, valorRepasse: 180, dadosSnapshot: { planoItemId: "plano-item-1" },
  };
  const { estado, cliente } = cenarioRegistro({
    planos: [planoAprovado450("CONCLUIDO")],
    producoesIniciais: [producaoItem],
  });
  const resultado = await registrarFinanceiroEProducaoEvolucao({
    cliente, evolucao: evolucaoBase(), profissional, areaSistema: "ODONTOLOGIA",
    vinculoCobranca: { planoItemId: "plano-item-1" },
  });
  assert.equal(resultado.id, "prod-item");
  assert.equal(resultado.producaoExistente, true);
  assert.equal(estado.producoes.length, 1);
  assert.equal(estado.contas.length, 1);
});

test("repasse com desconto nunca usa tabela: procedimento, fechamento snapshot e fatia do plano", async () => {
  const repasse = calcularRepasseProcedimento({
    procedimento: {
      tipoRepasseProfissional: "PERCENTUAL",
      percentualRepasseProfissional: 40,
      baseCalculoRepasseProfissional: "VALOR_TABELA",
    },
    quantidade: 1, valorTabela: 500, valorCobrado: 450,
  });
  assert.equal(repasse.baseCalculo, "VALOR_COBRADO");
  assert.equal(repasse.valorRepasse, 180);

  const fechamento = calcularRepasseFechamento({
    producao: {
      statusRepasse: "LIBERADO", valorTabela: 500,
      baseCalculoRepasseAplicada: "VALOR_TABELA",
      tipoRepasseAplicado: "PERCENTUAL", percentualRepasseAplicado: 40,
    },
    procedimento: null, valorCobrado: 450, quantidade: 1, valorTabela: 500,
  });
  assert.equal(fechamento.baseCalculoRepasseAplicada, "VALOR_COBRADO");
  assert.equal(fechamento.valorRepasse, 180);

  const clientePlano = {
    planoTratamentoOdontologico: {
      findFirst: async () => planoAprovado450(),
    },
  };
  assert.equal(
    await valorEfetivoItemPlanoCentavos(clientePlano, {
      planoId: "plano-1", itemId: "plano-item-1",
    }),
    45000,
  );
});

// ------------------------------------------------------------------
// 3) Centavos: parcelas, saldo, float JSON, desconto maior que total
// ------------------------------------------------------------------

test("prévia de parcelas 500/3 soma exatamente 500,00", () => {
  const previsao = previsaoParcelas(50000, 3);
  assert.deepEqual(previsao.map((p) => p.valor), [166.67, 166.67, 166.66]);
  assert.equal(previsao.reduce((soma, p) => soma + p.valorCentavos, 0), 50000);
});

test("orçamento e plano mapeado expõem previsaoParcelas completa", () => {
  const orcamento = serializarOrcamento({
    id: "orc-1", status: "APROVADO", desconto: 0, acrescimo: 0, parcelas: 3,
    itens: [{ id: "i1", procedimento: "Clareamento", quantidade: 1, valorUnitario: 500 }],
    pontosAplicacao: [],
    paciente: { id: "pac-1", nome: "Paciente" },
    profissional: { id: "prof-1", nome: "Dra. Teste" },
    contaReceber: null,
  });
  assert.deepEqual(orcamento.previsaoParcelas.map((p) => p.valor), [166.67, 166.67, 166.66]);
  assert.equal(orcamento.total, 500);

  const plano = mapearPlanoLegado({
    id: "plano-1", areaSistema: "ODONTOLOGIA", status: "APROVADO",
    desconto: 0, acrescimo: 0, valorTotal: 500, parcelas: 3,
    itens: [{
      id: "item-1", ordem: 1, procedimentoNome: "Clareamento",
      quantidade: 1, valorUnitario: 500, valorTotal: 500, status: "PENDENTE",
    }],
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
  });
  assert.deepEqual(plano.previsaoParcelas.map((p) => p.valor), [166.67, 166.67, 166.66]);
});

test("saldo restante correto antes/depois do recebimento, em centavos", () => {
  const conta = {
    id: "conta-1", descricao: "Conta", valorTotal: 333.33, numeroParcelas: 3,
    status: "PENDENTE", parcelas: [], pagamentos: [],
  };
  assert.equal(saldoContaCentavos(conta), 33333);
  let serializada = serializarConta(conta);
  assert.equal(serializada.saldo, 333.33);
  assert.equal(serializada.recebido, 0);

  conta.status = "PARCIAL";
  conta.pagamentos = [{ id: "pag-1", valor: 111.11, estornado: false }];
  conta.parcelas = [{
    id: "par-1", numero: 1, valor: 111.11, valorPago: 111.11, status: "PAGA",
  }];
  assert.equal(saldoContaCentavos(conta), 22222);
  serializada = serializarConta(conta);
  assert.equal(serializada.recebido, 111.11);
  assert.equal(serializada.saldo, 222.22);
  assert.equal(serializada.saldoCentavos, 22222);

  const parcela = serializarParcela({
    id: "par-2", numero: 2, valor: 111.11, valorPago: 50, status: "PARCIAL",
  });
  assert.equal(parcela.saldo, 61.11);
  assert.equal(parcela.saldoCentavos, 6111);
});

test("nenhum float monetário exposto em JSON; percentual/quantidade/centavos intactos", () => {
  assert.equal(numeroMonetario(111.11000061035156), 111.11);
  const serializado = serializarValoresMonetarios({
    valorTotal: 111.11000061035156,
    saldo: 222.22000122070312,
    percentualRepasse: 33.333333,
    quantidade: 1.5000001,
    valorCentavos: 11111,
    totalPaginas: 3,
    itens: [{ valorUnitario: 49.93000030517578, desconto: 0.1 + 0.2 }],
  });
  assert.equal(serializado.valorTotal, 111.11);
  assert.equal(serializado.saldo, 222.22);
  assert.equal(serializado.percentualRepasse, 33.333333);
  assert.equal(serializado.quantidade, 1.5000001);
  assert.equal(serializado.valorCentavos, 11111);
  assert.equal(serializado.totalPaginas, 3);
  assert.equal(serializado.itens[0].valorUnitario, 49.93);
  assert.equal(serializado.itens[0].desconto, 0.3);
  assert.ok(!JSON.stringify(serializado).includes("111.11000061035156"));
});

test("desconto maior que o total é erro claro em orçamento financeiro e contas a pagar", () => {
  assert.throws(
    () => calcularTotalOrcamento({
      itens: [{ quantidade: 1, valorUnitario: 100 }],
      desconto: 150, acrescimo: 0,
    }),
    (erro) => erro.codigo === "DESCONTO_MAIOR_QUE_TOTAL",
  );
  assert.equal(calcularTotalOrcamento({
    itens: [{ quantidade: 2, valorUnitario: "166,67" }],
    desconto: "50,00", acrescimo: 0,
  }), 28334);
  assert.throws(
    () => validarDescontoPagamentoPagar({ desconto: 200, saldoCentavos: 15000 }),
    (erro) => erro.codigo === "DESCONTO_MAIOR_QUE_TOTAL" && erro.statusCode === 422,
  );
  assert.equal(
    validarDescontoPagamentoPagar({ desconto: "50,00", saldoCentavos: 15000 }),
    5000,
  );
});

// ------------------------------------------------------------------
// 4) Auditoria: uma entrada por ação, objeto certo, filtro por área
// ------------------------------------------------------------------

const usuarioAuditoria = { id: "u1", nome: "Diego" };

function montar(caminho, metodo, corpoResposta, corpoRequisicao = {}) {
  return montarDescricaoAuditoriaGeral({
    caminho, metodo, corpoResposta, corpoRequisicao,
    usuarioNome: usuarioAuditoria.nome,
  });
}

test("auditoria descreve o objeto certo em cada ação relevante", () => {
  const casos = [
    {
      caminho: "/api/recibos/rec-1/emitir", metodo: "POST",
      resposta: { recibo: { id: "rec-1", numero: 42 } },
      modulo: "RECIBOS", acao: "EMITIR", contem: "recibo “Recibo nº 42”",
    },
    {
      caminho: "/api/movimentacoes-estoque/acoes/registrar-entrada", metodo: "POST",
      resposta: { resultado: { movimentacao: { produto: { nome: "Resina" } } } },
      modulo: "MOVIMENTACOES_ESTOQUE", acao: "ENTRADA_ESTOQUE", contem: "entrada de estoque de movimentação de estoque “Resina”",
    },
    {
      caminho: "/api/movimentacoes-estoque/acoes/registrar-saida", metodo: "POST",
      resposta: { resultado: { estoque: { produto: { nome: "Resina" } } } },
      modulo: "MOVIMENTACOES_ESTOQUE", acao: "SAIDA_ESTOQUE", contem: "saída de estoque",
    },
    {
      caminho: "/api/compras", metodo: "POST",
      resposta: { id: "ped-1", numero: "Pedido 15/12/2026-1234" },
      modulo: "COMPRAS", acao: "CRIAR", contem: "pedido de compra “Pedido 15/12/2026-1234”",
    },
    {
      caminho: "/api/compras/ped-1/enviar", metodo: "POST",
      resposta: { id: "ped-1", numero: "Pedido 15/12/2026-1234" },
      modulo: "COMPRAS", acao: "ENVIAR", contem: "enviou para aprovação",
    },
    {
      caminho: "/api/compras/ped-1/aprovar", metodo: "POST",
      resposta: { id: "ped-1", numero: "Pedido 15/12/2026-1234" },
      modulo: "COMPRAS", acao: "APROVAR", contem: "aprovou pedido de compra",
    },
    {
      caminho: "/api/compras/ped-1/receber", metodo: "POST",
      resposta: { recebimento: { id: "recb-1" }, pedidoNumero: "Pedido 15/12/2026-1234", idempotente: false },
      modulo: "COMPRAS", acao: "RECEBER", contem: "recebimento de pedido de compra “Pedido 15/12/2026-1234”",
    },
    {
      caminho: "/api/compras/ped-1/cancelar", metodo: "POST",
      resposta: { id: "ped-1", numero: "Pedido 15/12/2026-1234" },
      modulo: "COMPRAS", acao: "CANCELAR", contem: "cancelou pedido de compra",
    },
    {
      caminho: "/api/procedimentos/proc-1/insumos", metodo: "PUT",
      resposta: { itens: [], procedimentoNome: "Clareamento" },
      modulo: "FICHA_INSUMOS", acao: "EDITAR", contem: "ficha de insumos do procedimento “Clareamento”",
    },
    {
      caminho: "/api/pacientes/pac-1/odontologia/prontuario", metodo: "PATCH",
      resposta: { paciente: { nome: "Paciente Teste" } },
      modulo: "PRONTUARIOS", acao: "EDITAR", contem: "prontuário odontológico “Paciente Teste”",
    },
    {
      caminho: "/api/pacientes/pac-1/odontologia/prescricoes/pres-1/emitir", metodo: "POST",
      resposta: { prescricao: { tipo: "ATESTADO", titulo: "Atestado de comparecimento", pacienteNome: "Paciente Teste" } },
      modulo: "PRESCRICOES", acao: "EMITIR", contem: "emitiu atestado",
    },
    {
      caminho: "/api/documentos-pacientes/paciente/pac-1", metodo: "POST",
      resposta: {
        documento: {
          titulo: "Atestado", pacienteNome: "Paciente Teste",
          tipoDocumento: { nome: "Atestado odontológico", categoriaDocumento: "ATESTADO" },
        },
      },
      modulo: "DOCUMENTOS_PACIENTE", acao: "CRIAR", contem: "atestado",
    },
    {
      caminho: "/api/orcamentos/orc-1/status", metodo: "PATCH",
      resposta: {
        id: "orc-1", status: "CANCELADO", descricao: "Orçamento Clareamento",
        profissionalNome: "Dra. Teste", pacienteNome: "Paciente Teste",
      },
      requisicao: { status: "CANCELADO" },
      modulo: "ORCAMENTOS", acao: "CANCELAR", contem: "cancelou orçamento “Orçamento Clareamento”",
      naoContem: "Dra. Teste",
    },
    {
      caminho: "/api/pacientes/pac-1/odontologia/planos-tratamento/plano-1/itens/item-1/cancelar-conclusao",
      metodo: "POST",
      resposta: { id: "item-1", procedimentoNome: "Clareamento", profissionalNome: "Dra. Teste" },
      modulo: "PLANOS_TRATAMENTO", acao: "CANCELAR_CONCLUSAO",
      contem: "cancelou a conclusão de item do plano de tratamento “Clareamento”",
      naoContem: "Dra. Teste",
    },
  ];
  for (const caso of casos) {
    const montada = montar(caso.caminho, caso.metodo, caso.resposta, caso.requisicao || {});
    assert.ok(montada, caso.caminho);
    assert.equal(montada.modulo, caso.modulo, caso.caminho);
    assert.equal(montada.acao, caso.acao, caso.caminho);
    assert.ok(montada.descricao.includes(caso.contem),
      `${caso.caminho}: ${montada.descricao}`);
    if (caso.naoContem) {
      assert.ok(!montada.descricao.includes(caso.naoContem),
        `${caso.caminho}: ${montada.descricao}`);
    }
    assert.equal(montada.idempotente, false, caso.caminho);
  }
});

test("auditoria não duplica resposta idempotente e nome nunca é o profissional", () => {
  for (const corpoResposta of [
    { idempotente: true },
    { jaCancelado: true },
    { jaEmitido: true },
    { contaReutilizada: true },
    { contaReceberGerada: { idempotente: true } },
  ]) {
    assert.equal(deveAuditarOperacaoGeral({
      request: { usuario: usuarioAuditoria }, statusCode: 200, corpoResposta,
    }), false);
  }
  assert.equal(deveAuditarOperacaoGeral({
    request: { usuario: usuarioAuditoria }, statusCode: 201,
    corpoResposta: { idempotente: false },
  }), true);
  assert.equal(
    extrairNomeRegistroAuditoria({
      corpoResposta: { profissionalNome: "Dra. Teste" },
      corpoRequisicao: { profissionalNome: "Dra. Teste" },
    }),
    null,
  );
  assert.equal(
    extrairNomeController({
      descricao: "Diego cancelou orçamento “Orçamento Clareamento”.",
      dadosNovos: { profissionalNome: "Dra. Teste" },
    }),
    "Orçamento Clareamento",
  );
});

test("módulos de auditoria completos e metadado de filtro por área", () => {
  for (const modulo of [
    "PLANOS_TRATAMENTO", "PRESCRICOES", "DOCUMENTOS_PACIENTE",
    "PRONTUARIOS", "FICHA_INSUMOS",
  ]) {
    assert.ok(MODULOS_AUDITORIA.includes(modulo), modulo);
  }
  const harmonizacao = modulosAuditoriaDaArea("HARMONIZACAO");
  assert.ok(!harmonizacao.includes("PRONTUARIOS"));
  assert.ok(!harmonizacao.includes("PLANOS_TRATAMENTO"));
  assert.ok(harmonizacao.includes("DOCUMENTOS_PACIENTE"),
    "atestado da Harmonização não some");
  const filtro = montarFiltroAreaAuditoria("HARMONIZACAO");
  assert.equal(filtro.aplicado, true);
  assert.equal(filtro.rotulo, "Harmonização");
  assert.equal(filtro.incluiLegadoSemArea, true);
  assert.ok(filtro.modulosExclusivosOutraArea.includes("PRONTUARIOS"));
  assert.match(filtro.mensagem, /Harmonização/);
  assert.equal(
    identificarRotaAuditoria("/api/pacientes/pac-1/odontologia/odontogramas/odo-1").modulo,
    "PRONTUARIOS",
  );
});
