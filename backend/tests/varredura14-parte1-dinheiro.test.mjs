// Varredura 14 — parte 1/3: dinheiro (produção/repasse/conta).
// Defeitos: ALTA produção/repasse não revertiam ao cancelar a conta
// após estorno (450/180 fantasmas nos totais); MÉDIA produção "Sem
// conta vinculada" com cobrança reaproveitada orçamento/plano+
// evolução e repasse previsto que não liberava na quitação.
// Um teste nomeado por caminho, contas conferidas à mão:
// produção R$ 450,00, repasse 40% = R$ 180,00.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  liberarProducoesDaContaQuitada,
  resolverContasProducoesSemVinculo,
  reverterLiberacaoProducoesDaConta,
  reverterProducoesAoCancelarConta,
} from "../src/services/gestao-repasse-profissional.service.js";
import {
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
} from "../src/services/orcamento-unificado.service.js";
import { resumirTotaisProducao } from "../src/services/consulta-producao-profissional.service.js";
import {
  deveAuditarOperacaoGeral,
  montarDescricaoAuditoriaGeral,
} from "../src/middlewares/auditoria-geral.middleware.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");
const agora = new Date("2026-12-16T12:00:00Z");

// Fake fiel mínimo: honra os filtros que os serviços usam
// (contaReceberId, snapshot path/equals, origem/origemRegistroId,
// statusRepasse not, paciente/área), para o teste provar a regra e
// não a generosidade do fake.
function casaCondicao(producao, condicao) {
  if (condicao.contaReceberId !== undefined) {
    const esperado = condicao.contaReceberId;
    if (esperado && typeof esperado === "object" && "not" in esperado) {
      if (producao.contaReceberId === esperado.not) return false;
    } else if (producao.contaReceberId !== esperado) return false;
  }
  if (condicao.dadosSnapshot) {
    const [chave] = condicao.dadosSnapshot.path;
    if (producao.dadosSnapshot?.[chave] !== condicao.dadosSnapshot.equals) {
      return false;
    }
  }
  if (condicao.origem !== undefined) {
    const esperado = condicao.origem;
    if (esperado && typeof esperado === "object" && Array.isArray(esperado.in)) {
      if (!esperado.in.includes(producao.origem)) return false;
    } else if (producao.origem !== esperado) return false;
  }
  if (condicao.origemRegistroId !== undefined) {
    const esperado = condicao.origemRegistroId;
    if (esperado && typeof esperado === "object" && Array.isArray(esperado.in)) {
      if (!esperado.in.includes(producao.origemRegistroId)) return false;
    } else if (producao.origemRegistroId !== esperado) return false;
  }
  return true;
}

function filtrarProducoes(producoes, where = {}) {
  return producoes.filter((producao) => {
    if (where.pacienteId && producao.pacienteId !== where.pacienteId) return false;
    if (where.areaSistema && producao.areaSistema !== where.areaSistema) return false;
    if (where.procedimentoId?.in
      && !where.procedimentoId.in.includes(producao.procedimentoId)) return false;
    if (where.statusRepasse?.not
      && producao.statusRepasse === where.statusRepasse.not) return false;
    if (where.statusRepasse && typeof where.statusRepasse === "string"
      && producao.statusRepasse !== where.statusRepasse) return false;
    if (where.fechamentoRepasseId === null && producao.fechamentoRepasseId) {
      return false;
    }
    if (where.id && producao.id !== where.id) return false;
    const resto = { ...where };
    delete resto.pacienteId;
    delete resto.areaSistema;
    delete resto.procedimentoId;
    delete resto.statusRepasse;
    delete resto.fechamentoRepasseId;
    delete resto.id;
    delete resto.OR;
    if (Object.keys(resto).length && !casaCondicao(producao, resto)) return false;
    if (where.OR?.length
      && !where.OR.some((condicao) => casaCondicao(producao, condicao))) {
      return false;
    }
    return true;
  });
}

function clienteComProducoes(producoes, contas = []) {
  const estado = { producoes, contas, contasCriadas: 0 };
  const cliente = {
    estado,
    producaoProfissional: {
      findMany: async ({ where } = {}) => filtrarProducoes(producoes, where)
        .map((producao) => ({
          ...producao,
          contaReceber: contas.find((c) => c.id === producao.contaReceberId) || null,
        })),
      update: async ({ where, data }) => {
        const producao = producoes.find((p) => p.id === where.id);
        Object.assign(producao, data);
        return producao;
      },
      updateMany: async ({ where, data }) => {
        const alvos = filtrarProducoes(producoes, where);
        for (const producao of alvos) Object.assign(producao, data);
        return { count: alvos.length };
      },
    },
    contaReceber: {
      findUnique: async ({ where }) => contas.find((c) => c.id === where.id) || null,
      findFirst: async ({ where } = {}) => contas.find((conta) => {
        if (where.id && conta.id !== where.id) return false;
        if (where.orcamentoId && conta.orcamentoId !== where.orcamentoId) return false;
        if (where.planoTratamentoOdontologicoId
          && conta.planoTratamentoOdontologicoId !== where.planoTratamentoOdontologicoId) return false;
        if (where.planoTratamentoOdontologicoItemId
          && conta.planoTratamentoOdontologicoItemId !== where.planoTratamentoOdontologicoItemId) return false;
        if (where.evolucaoClinicaId
          && conta.evolucaoClinicaId !== where.evolucaoClinicaId) return false;
        if (where.status?.not && conta.status === where.status.not) return false;
        if (where.pacienteId && conta.pacienteId !== where.pacienteId) return false;
        if (where.areaSistema && conta.areaSistema !== where.areaSistema) return false;
        return true;
      }) || null,
      findMany: async ({ where } = {}) => contas.filter((conta) => {
        if (where.status?.not && conta.status === where.status.not) return false;
        if (where.pacienteId && conta.pacienteId !== where.pacienteId) return false;
        if (where.areaSistema && conta.areaSistema !== where.areaSistema) return false;
        if (where.OR?.length) {
          return where.OR.some((condicao) => Object.entries(condicao)
            .every(([campo, esperado]) => (esperado?.in
              ? esperado.in.includes(conta[campo])
              : conta[campo] === esperado)));
        }
        return true;
      }),
      create: async ({ data }) => {
        estado.contasCriadas += 1;
        const conta = {
          id: `conta-nova-${estado.contasCriadas}`,
          status: "PENDENTE",
          pagamentos: [],
          ...data,
          valorTotal: Number(data.valorTotal),
          parcelas: (data.parcelas?.create || []).map((parcela, i) => ({
            id: `parcela-${i + 1}`,
            ...parcela,
            valor: Number(parcela.valor),
          })),
        };
        contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) => {
        const conta = contas.find((c) => c.id === where.id);
        Object.assign(conta, data);
        return conta;
      },
    },
    formaPagamento: { findMany: async () => [] },
  };
  return cliente;
}

function producao450(sobre = {}) {
  return {
    id: "prod-1",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    profissionalId: "prof-1",
    profissionalNome: "Dra. Teste",
    procedimentoId: "proc-1",
    procedimentoNome: "Procedimento",
    origem: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "evo-1",
    contaReceberId: "conta-1",
    valorTabela: 500,
    valorCobrado: 450,
    valorRepasse: 180,
    valorCustosProfissionais: 0,
    valorRepasseLiquido: 180,
    statusRepasse: "PREVISTO",
    fechamentoRepasseId: null,
    dadosSnapshot: { evolucaoId: "evo-1" },
    ...sobre,
  };
}

function conta450(sobre = {}) {
  return {
    id: "conta-1",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PARCIAL",
    descricao: "Procedimento",
    valorTotal: 450,
    orcamentoId: null,
    planoTratamentoOdontologicoId: null,
    planoTratamentoOdontologicoItemId: null,
    evolucaoClinicaId: "evo-1",
    parcelas: [{ id: "parcela-1", numero: 1, valor: 450, vencimento: agora }],
    pagamentos: [],
    ...sobre,
  };
}

// ---------- ALTA: cancelar conta após estorno reverte 450/180 ----------

test("cancelar conta após estorno: produção 450 e repasse 180 revertem e saem dos totais", async () => {
  // Cenário exato: parcial recebido e estornado (pagamento ativo 0),
  // conta cancelada no Financeiro.
  const producao = producao450();
  const conta = conta450({
    pagamentos: [{ id: "pag-1", valor: 150, estornado: true }],
  });
  const cliente = clienteComProducoes([producao], [conta]);

  const antes = resumirTotaisProducao([producao]);
  assert.equal(antes.valorCobrado, 450);
  assert.equal(antes.valorRepasse, 180);

  const revertidas = await reverterProducoesAoCancelarConta(cliente, conta, {
    motivo: "Cancelamento da conta após estorno",
  });
  assert.equal(revertidas.quantidade, 1);
  assert.equal(revertidas.valorProducao, 450);
  assert.equal(revertidas.valorRepasse, 180);
  assert.equal(producao.statusRepasse, "CANCELADO");
  assert.ok(producao.canceladoEm);
  assert.match(producao.observacoes, /estorno/);

  const depois = resumirTotaisProducao([producao]);
  assert.equal(depois.quantidade, 0);
  assert.equal(depois.valorCobrado, 0);
  assert.equal(depois.valorRepasse, 0);
  assert.equal(depois.cancelados.valorCobrado, 450);
  assert.equal(depois.cancelados.valorRepasse, 180);

  // Idempotente: cancelar de novo não reverte outra vez.
  const denovo = await reverterProducoesAoCancelarConta(cliente, conta);
  assert.equal(denovo.quantidade, 0);
});

test("cancelar conta reverte produção de todas as origens (avulsa/manual, orçamento, plano, item, evolução)", async () => {
  const casos = [
    {
      nome: "manual adotada (vínculo direto)",
      conta: conta450({ evolucaoClinicaId: null }),
      producao: producao450({ dadosSnapshot: { contaManualReutilizada: true } }),
    },
    {
      nome: "orçamento reaproveitado sem contaReceberId (snapshot)",
      conta: conta450({ evolucaoClinicaId: null, orcamentoId: "orc-1" }),
      producao: producao450({
        contaReceberId: null,
        dadosSnapshot: { orcamentoId: "orc-1", orcamentoItemId: "item-orc-1" },
      }),
    },
    {
      nome: "plano reaproveitado sem contaReceberId (snapshot)",
      conta: conta450({
        areaSistema: "ODONTOLOGIA",
        evolucaoClinicaId: null,
        planoTratamentoOdontologicoId: "plano-1",
      }),
      producao: producao450({
        areaSistema: "ODONTOLOGIA",
        origem: "ODONTOLOGIA_PLANO_ITEM",
        origemRegistroId: "item-plano-1",
        contaReceberId: null,
        dadosSnapshot: { planoId: "plano-1", planoItemId: "item-plano-1" },
      }),
    },
    {
      nome: "item do plano (fechamento, origem do item)",
      conta: conta450({
        areaSistema: "ODONTOLOGIA",
        evolucaoClinicaId: null,
        planoTratamentoOdontologicoItemId: "item-plano-1",
      }),
      producao: producao450({
        areaSistema: "ODONTOLOGIA",
        origem: "ODONTOLOGIA_PLANO_ITEM",
        origemRegistroId: "item-plano-1",
        contaReceberId: null,
        dadosSnapshot: {},
      }),
    },
    {
      nome: "evolução Odontologia (origem da evolução)",
      conta: conta450({ areaSistema: "ODONTOLOGIA" }),
      producao: producao450({
        areaSistema: "ODONTOLOGIA",
        origem: "ODONTOLOGIA_EVOLUCAO",
        contaReceberId: null,
        dadosSnapshot: {},
      }),
    },
  ];
  for (const caso of casos) {
    const cliente = clienteComProducoes([caso.producao], [caso.conta]);
    const revertidas = await reverterProducoesAoCancelarConta(cliente, caso.conta);
    assert.equal(revertidas.quantidade, 1, caso.nome);
    assert.equal(caso.producao.statusRepasse, "CANCELADO", caso.nome);
    assert.equal(resumirTotaisProducao([caso.producao]).valorRepasse, 0, caso.nome);
  }
});

test("repasse LIBERADO sem fechamento reverte ao cancelar a conta; PAGO/fechado bloqueia 409 sem tocar em nada", async () => {
  const liberada = producao450({ statusRepasse: "LIBERADO", liberadoEm: agora });
  const clienteLiberada = clienteComProducoes([liberada], [conta450()]);
  const revertidas = await reverterProducoesAoCancelarConta(
    clienteLiberada,
    conta450(),
  );
  assert.equal(revertidas.quantidade, 1);
  assert.equal(liberada.statusRepasse, "CANCELADO");
  assert.equal(liberada.liberadoEm, null);

  for (const sobre of [
    { statusRepasse: "PAGO", pagoEm: agora },
    { statusRepasse: "EM_FECHAMENTO", fechamentoRepasseId: "fech-1" },
    { statusRepasse: "COMPENSADO", fechamentoRepasseId: "fech-1" },
    { statusRepasse: "LIBERADO", fechamentoRepasseId: "fech-1" },
  ]) {
    const producao = producao450(sobre);
    const cliente = clienteComProducoes([producao], [conta450()]);
    await assert.rejects(
      reverterProducoesAoCancelarConta(cliente, conta450()),
      (erro) => erro.statusCode === 409
        && erro.codigo === "REPASSE_FECHADO_OU_PAGO_NAO_CANCELAVEL"
        && /fechamento de repasse/.test(erro.message),
      sobre.statusRepasse,
    );
    assert.equal(producao.statusRepasse, sobre.statusRepasse);
    assert.equal(producao.canceladoEm, undefined);
  }
});

test("cancelar conta duplicada legada preserva produção cuja outra conta continua ativa", async () => {
  const contaOrcamento = conta450({
    id: "conta-orcamento",
    evolucaoClinicaId: null,
    orcamentoId: "orc-1",
  });
  const contaEvolucao = conta450({ id: "conta-evolucao" });
  const producao = producao450({
    contaReceberId: "conta-evolucao",
    dadosSnapshot: { orcamentoId: "orc-1", evolucaoId: "evo-1" },
  });
  const cliente = clienteComProducoes(
    [producao],
    [contaOrcamento, contaEvolucao],
  );
  const revertidas = await reverterProducoesAoCancelarConta(
    cliente,
    contaOrcamento,
  );
  assert.equal(revertidas.quantidade, 0);
  assert.equal(revertidas.preservadasOutraContaAtiva, 1);
  assert.equal(producao.statusRepasse, "PREVISTO");
});

test("financeiro: cancelar conta é transação única com reversão e excluir com produção bloqueia orientando cancelar", async () => {
  const fonte = await ler("../src/controllers/financeiro.controller.js");
  const cancelar = fonte.slice(
    fonte.indexOf("export async function cancelarContaReceber"),
    fonte.indexOf("export async function excluirContaReceber"),
  );
  assert.match(cancelar, /\$transaction/);
  assert.match(cancelar, /reverterProducoesAoCancelarConta\(\s*transaction/);
  assert.match(cancelar, /pagamentosAtivos/);
  assert.match(cancelar, /producoesRevertidas/);
  const excluir = fonte.slice(
    fonte.indexOf("export async function excluirContaReceber"),
    fonte.indexOf("export async function registrarPagamento"),
  );
  assert.match(excluir, /CONTA_COM_PRODUCAO_VINCULADA/);
  assert.match(excluir, /Cancele a conta/);
});

// ---------- MÉDIA: vínculo reaproveitado e liberação na quitação ----------

test("quitação libera repasse previsto de produção sem conta (snapshot plano) e grava o vínculo; estorno devolve a previsto", async () => {
  const conta = conta450({
    areaSistema: "ODONTOLOGIA",
    evolucaoClinicaId: null,
    planoTratamentoOdontologicoId: "plano-1",
    status: "PAGA",
  });
  const producao = producao450({
    areaSistema: "ODONTOLOGIA",
    origem: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: "item-plano-1",
    contaReceberId: null,
    procedimentoId: null,
    dadosSnapshot: { planoId: "plano-1", planoItemId: "item-plano-1" },
  });
  const cliente = clienteComProducoes([producao], [conta]);

  assert.equal(await liberarProducoesDaContaQuitada(cliente, conta.id), 1);
  assert.equal(producao.statusRepasse, "LIBERADO");
  assert.equal(producao.contaReceberId, conta.id);

  assert.equal(await reverterLiberacaoProducoesDaConta(cliente, conta.id), 1);
  assert.equal(producao.statusRepasse, "PREVISTO");
  assert.equal(producao.liberadoEm, null);
});

test("consulta resolve conta reaproveitada de produção sem vínculo (orçamento e plano), nunca sem conta com cobrança existente", async () => {
  const contaOrcamento = conta450({
    id: "conta-orcamento",
    evolucaoClinicaId: null,
    orcamentoId: "orc-1",
    pagamentos: [{ id: "pag-1", valor: 450, estornado: false }],
  });
  const contaPlano = conta450({
    id: "conta-plano",
    areaSistema: "ODONTOLOGIA",
    evolucaoClinicaId: null,
    planoTratamentoOdontologicoId: "plano-1",
  });
  const semVinculoOrcamento = producao450({
    id: "prod-orcamento",
    contaReceberId: null,
    dadosSnapshot: { orcamentoId: "orc-1" },
  });
  const semVinculoPlano = producao450({
    id: "prod-plano",
    areaSistema: "ODONTOLOGIA",
    origem: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: "item-plano-1",
    contaReceberId: null,
    dadosSnapshot: { planoId: "plano-1" },
  });
  const cliente = clienteComProducoes(
    [semVinculoOrcamento, semVinculoPlano],
    [contaOrcamento, contaPlano],
  );
  const resolvidas = await resolverContasProducoesSemVinculo(cliente, [
    { ...semVinculoOrcamento, contaReceber: null },
    { ...semVinculoPlano, contaReceber: null },
  ]);
  assert.equal(resolvidas[0].contaReceberId, "conta-orcamento");
  assert.equal(resolvidas[0].contaReceber.valorTotal, 450);
  assert.equal(resolvidas[1].contaReceberId, "conta-plano");
});

function clienteOrcamento({ areaSistema, desconto = 50, producoes = [], contas = [] }) {
  const cliente = clienteComProducoes(producoes, contas);
  cliente.orcamento = {
    findUnique: async () => ({
      id: "orc-1",
      pacienteId: "pac-1",
      areaSistema,
      status: "RASCUNHO",
      titulo: "Tratamento",
      desconto,
      acrescimo: 0,
      parcelas: 1,
      formaPagamento: null,
      primeiroVencimento: agora,
      itens: [{
        id: "item-orc-1",
        procedimentoId: "proc-1",
        procedimento: "Procedimento",
        quantidade: 1,
        valorUnitario: 500,
      }],
      paciente: { id: "pac-1", nome: "Paciente" },
    }),
    update: async ({ data }) => ({ id: "orc-1", ...data }),
  };
  return cliente;
}

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  test(`aprovar orçamento ${areaSistema} vincula produção sem conta à conta única 450 e quitação libera 180`, async () => {
    const producao = producao450({
      areaSistema,
      origem: areaSistema === "ODONTOLOGIA"
        ? "ODONTOLOGIA_EVOLUCAO"
        : "HARMONIZACAO_EVOLUCAO",
      contaReceberId: null,
      procedimentoId: null,
      dadosSnapshot: { orcamentoId: "orc-1", orcamentoItemId: "item-orc-1" },
    });
    const cliente = clienteOrcamento({ areaSistema, producoes: [producao] });
    const resultado = await aprovarOrcamentoUnificado({
      cliente,
      orcamentoId: "orc-1",
    });
    assert.equal(cliente.estado.contasCriadas, 1);
    assert.equal(Number(resultado.conta.valorTotal), 450);
    assert.equal(resultado.producoesVinculadas, 1);
    assert.equal(producao.contaReceberId, resultado.conta.id);
    assert.equal(producao.statusRepasse, "PREVISTO");

    resultado.conta.status = "PAGA";
    assert.equal(
      await liberarProducoesDaContaQuitada(cliente, resultado.conta.id),
      1,
    );
    assert.equal(producao.statusRepasse, "LIBERADO");
    assert.equal(producao.valorRepasse, 180);
  });
}

function clientePlano({ desconto = 50, producoes = [], contas = [] }) {
  const cliente = clienteComProducoes(producoes, contas);
  const plano = {
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    status: "RASCUNHO",
    titulo: "Plano",
    desconto,
    acrescimo: 0,
    valorTotal: desconto >= 500 ? 0 : 450,
    dataPlano: agora,
    itens: [{
      id: "item-plano-1",
      procedimentoId: "proc-1",
      procedimentoNome: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
      valorTotal: 500,
      status: "CONCLUIDO",
    }],
    prontuario: {
      pacienteId: "pac-1",
      paciente: { id: "pac-1", nome: "Paciente" },
    },
    profissionalResponsavel: null,
  };
  cliente.planoTratamentoOdontologico = {
    findUnique: async () => plano,
    update: async ({ data }) => ({ ...plano, ...data, itens: plano.itens }),
  };
  return cliente;
}

test("aprovar plano vincula produção do item concluído sem conta à conta do plano 450 (cobrança única)", async () => {
  const producao = producao450({
    areaSistema: "ODONTOLOGIA",
    origem: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: "item-plano-1",
    contaReceberId: null,
    procedimentoId: null,
    dadosSnapshot: { planoId: "plano-1", planoItemId: "item-plano-1" },
  });
  const cliente = clientePlano({ producoes: [producao] });
  const resultado = await aprovarPlanoLegadoUnificado({
    cliente,
    planoId: "plano-1",
  });
  assert.equal(cliente.estado.contasCriadas, 1);
  assert.equal(Number(resultado.conta.valorTotal), 450);
  assert.equal(resultado.producoesVinculadas, 1);
  assert.equal(producao.contaReceberId, resultado.conta.id);

  resultado.conta.status = "PAGA";
  assert.equal(await liberarProducoesDaContaQuitada(cliente, resultado.conta.id), 1);
  assert.equal(producao.statusRepasse, "LIBERADO");
});

// ---------- Cortesia 100% sem conta, sem produção fantasma ----------

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  test(`cortesia 100% orçamento ${areaSistema}: sem conta e produção prevista revertida`, async () => {
    const producao = producao450({
      areaSistema,
      contaReceberId: null,
      dadosSnapshot: { orcamentoId: "orc-1", orcamentoItemId: "item-orc-1" },
    });
    const cliente = clienteOrcamento({
      areaSistema,
      desconto: 500,
      producoes: [producao],
    });
    const resultado = await aprovarOrcamentoUnificado({
      cliente,
      orcamentoId: "orc-1",
    });
    assert.equal(resultado.cortesia, true);
    assert.equal(resultado.conta, null);
    assert.equal(cliente.estado.contasCriadas, 0);
    assert.equal(resultado.producoesRevertidasCortesia.quantidade, 1);
    assert.equal(producao.statusRepasse, "CANCELADO");
    assert.equal(resumirTotaisProducao([producao]).valorCobrado, 0);
  });
}

test("cortesia 100% plano: sem conta e produção do item revertida; com conta ativa bloqueia orientando cancelar", async () => {
  const producao = producao450({
    areaSistema: "ODONTOLOGIA",
    origem: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: "item-plano-1",
    contaReceberId: null,
    dadosSnapshot: { planoId: "plano-1", planoItemId: "item-plano-1" },
  });
  const cliente = clientePlano({ desconto: 500, producoes: [producao] });
  const resultado = await aprovarPlanoLegadoUnificado({
    cliente,
    planoId: "plano-1",
  });
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.conta, null);
  assert.equal(cliente.estado.contasCriadas, 0);
  assert.equal(producao.statusRepasse, "CANCELADO");

  const contaAtiva = conta450({ id: "conta-ativa", evolucaoClinicaId: null });
  const producaoComConta = producao450({
    areaSistema: "ODONTOLOGIA",
    origem: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: "item-plano-1",
    contaReceberId: "conta-ativa",
    dadosSnapshot: { planoId: "plano-1", planoItemId: "item-plano-1" },
  });
  const clienteBloqueado = clientePlano({
    desconto: 500,
    producoes: [producaoComConta],
    contas: [contaAtiva],
  });
  await assert.rejects(
    aprovarPlanoLegadoUnificado({ cliente: clienteBloqueado, planoId: "plano-1" }),
    (erro) => erro.codigo === "CONTA_EXISTENTE_PARA_CORTESIA"
      && /cancele a conta/.test(erro.message),
  );
  assert.equal(producaoComConta.statusRepasse, "PREVISTO");
});

// ---------- Auditoria: 1 entrada nomeando a reversão ----------

test("auditoria cancelar conta: uma entrada nomeia produção 450 e repasse 180 revertidos", () => {
  const corpoResposta = {
    id: "conta-1",
    descricao: "Procedimento",
    status: "CANCELADA",
    producoesRevertidas: {
      quantidade: 1,
      valorProducao: 450,
      valorRepasse: 180,
    },
  };
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/contas-receber/conta-1/cancelar",
    metodo: "PATCH",
    usuarioNome: "Diego",
    corpoResposta,
    corpoRequisicao: { motivo: "Estorno do parcial" },
  });
  assert.equal(montada.acao, "CANCELAR");
  assert.match(montada.descricao, /cancelou conta a receber/);
  assert.match(montada.descricao, /Produção\/repasse revertidos junto: 1/);
  assert.match(montada.descricao, /450,00/);
  assert.match(montada.descricao, /180,00/);
  assert.equal(montada.dadosResumo.producoesRevertidas.quantidade, 1);
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { usuario: { nome: "Diego" } },
      statusCode: 200,
      corpoResposta,
    }),
    true,
  );
});
