// Varredura 15 — parte 1/3: dinheiro/cortesia.
// Falhas: ALTA cortesia exibindo errado (plano 500-500 lista -500,
// detalhe 0; orçamento aprovado 0 lista 500); MÉDIA desconto geral
// do plano não herdado no fechamento (redigitar 50/500); MÉDIA
// estorno permitido com repasse em fechamento; MÉDIA evolução
// cortesia Harmonização criando conta R$ 0 PAGA + mensagem "conta
// gerada"; BAIXA origem produção genérica.
// Invariante por propriedade: lista == detalhe == conta (ou
// ausência na cortesia), desconto 0/parcial/100%, duas áreas,
// orçamento e plano. Contas conferidas à mão: item 500.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  ajustarDescontoAcrescimoParaTotal,
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
  mapearPlanoLegado,
} from "../src/services/orcamento-unificado.service.js";
import { serializarOrcamento } from "../src/controllers/orcamento.controller.js";
import {
  registrarFinanceiroEProducaoEvolucao,
  totalPlanoSeguroCentavos,
} from "../src/services/producao-profissional.service.js";
import { calcularHerancaFechamentoPlano } from "../src/services/fechamento-financeiro-procedimento.service.js";
import {
  garantirEstornoSemRepasseFechado,
  reverterLiberacaoProducoesDaConta,
} from "../src/services/gestao-repasse-profissional.service.js";
import { garantirContaReceberPlanoOdontologico } from "../src/services/recebimento-producao.service.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");
const agora = new Date("2026-12-16T12:00:00Z");

// Fake fiel mínimo: contas criadas são registradas; findFirst por
// vínculo devolve a conta criada (sincronização/cortesia).
function clienteBase() {
  const estado = { contas: [], contasCriadas: 0, producoes: [] };
  const cliente = {
    estado,
    formaPagamento: { findMany: async () => [] },
    contaReceber: {
      findFirst: async ({ where = {} } = {}) => estado.contas.find((conta) => {
        if (where.id && conta.id !== where.id) return false;
        if (where.orcamentoId && conta.orcamentoId !== where.orcamentoId) return false;
        if (where.planoTratamentoOdontologicoId
          && conta.planoTratamentoOdontologicoId !== where.planoTratamentoOdontologicoId) return false;
        if (where.status?.not && conta.status === where.status.not) return false;
        return true;
      }) || null,
      findMany: async () => [],
      findUnique: async ({ where }) => estado.contas.find((c) => c.id === where.id) || null,
      create: async ({ data }) => {
        estado.contasCriadas += 1;
        const conta = {
          id: `conta-${estado.contasCriadas}`,
          ...data,
          valorTotal: Number(data.valorTotal),
          parcelas: (data.parcelas?.create || []).map((parcela, indice) => ({
            id: `parcela-${indice + 1}`,
            ...parcela,
            valor: Number(parcela.valor),
          })),
          pagamentos: [],
        };
        estado.contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) => {
        const conta = estado.contas.find((c) => c.id === where.id);
        Object.assign(conta, data);
        return conta;
      },
    },
    producaoProfissional: {
      findMany: async () => estado.producoes,
      findFirst: async () => null,
      findUnique: async () => null,
      update: async ({ where, data }) => {
        const producao = estado.producoes.find((p) => p.id === where.id);
        Object.assign(producao, data);
        return producao;
      },
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => {
        const producao = { id: `producao-${estado.producoes.length + 1}`, ...data, contaReceber: null };
        estado.producoes.push(producao);
        return producao;
      },
    },
    usuario: { findFirst: async () => ({ id: "prof-1", nome: "Dra. Teste" }) },
  };
  return cliente;
}

function clienteOrcamento({ areaSistema, desconto = 0, acrescimo = 0 }) {
  const cliente = clienteBase();
  const orcamento = {
    id: "orc-1",
    pacienteId: "pac-1",
    areaSistema,
    status: "RASCUNHO",
    titulo: "Tratamento",
    desconto,
    acrescimo,
    parcelas: 1,
    formaPagamento: null,
    primeiroVencimento: agora,
    profissionalId: "prof-1",
    profissionalNome: null,
    itens: [{
      id: "item-orc-1",
      procedimentoId: "proc-1",
      procedimento: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
    }],
    pontosAplicacao: [],
    paciente: { id: "pac-1", nome: "Paciente" },
  };
  cliente.orcamento = {
    findUnique: async () => orcamento,
    update: async ({ data }) => Object.assign(orcamento, data),
  };
  cliente.estado.orcamento = orcamento;
  return cliente;
}

function clientePlano({ desconto = 0, acrescimo = 0, valorTotal = null, itemValorTotal = 500, itemDesconto = 0 }) {
  const cliente = clienteBase();
  const plano = {
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    status: "RASCUNHO",
    titulo: "Plano",
    desconto,
    acrescimo,
    valorTotal: valorTotal ?? (500 - desconto + acrescimo),
    dataPlano: agora,
    itens: [{
      id: "item-plano-1",
      procedimentoId: "proc-1",
      procedimentoNome: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
      desconto: itemDesconto,
      acrescimo: 0,
      valorTotal: itemValorTotal,
      status: "PLANEJADO",
    }],
    prontuario: {
      pacienteId: "pac-1",
      paciente: { id: "pac-1", nome: "Paciente" },
    },
    profissionalResponsavelId: "prof-1",
    profissionalResponsavel: { id: "prof-1", nome: "Dra. Teste" },
  };
  cliente.planoTratamentoOdontologico = {
    findUnique: async () => plano,
    update: async ({ data }) => Object.assign(plano, data),
  };
  cliente.estado.plano = plano;
  return cliente;
}

// ---------- Propriedade: lista == detalhe == conta/ausência ----------

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  for (const desconto of [0, 50, 500]) {
    test(`propriedade orçamento ${areaSistema} desconto ${desconto}: lista == detalhe == conta/ausência`, async () => {
      const cliente = clienteOrcamento({ areaSistema, desconto });
      const resultado = await aprovarOrcamentoUnificado({
        cliente,
        orcamentoId: "orc-1",
      });
      const esperado = 500 - desconto;
      const lista = serializarOrcamento({
        ...cliente.estado.orcamento,
        contaReceber: resultado.conta,
      });
      assert.equal(lista.total, esperado, "lista/detalhe");
      assert.equal(lista.subtotal - lista.desconto + lista.acrescimo, esperado);
      if (esperado === 0) {
        assert.equal(resultado.cortesia, true);
        assert.equal(resultado.conta, null);
        assert.equal(cliente.estado.contasCriadas, 0, "cortesia sem conta");
      } else {
        assert.equal(Number(resultado.conta.valorTotal), esperado, "conta");
        assert.equal(lista.contaReceber.valorTotal, esperado);
      }
      // Profissional só com id não exibe em branco.
      assert.equal(cliente.estado.orcamento.profissionalNome, "Dra. Teste");
    });
  }

  for (const valorAprovado of [500, 450, 0]) {
    test(`propriedade orçamento ${areaSistema} edição manual ${valorAprovado}: total exibido acompanha a conta/cortesia`, async () => {
      // Modal de aprovação sempre envia valorTotal editado; era a
      // causa do "aprovado 0, lista R$ 500".
      const cliente = clienteOrcamento({ areaSistema, desconto: 0 });
      const resultado = await aprovarOrcamentoUnificado({
        cliente,
        orcamentoId: "orc-1",
        dados: { valorTotal: valorAprovado },
      });
      const lista = serializarOrcamento({
        ...cliente.estado.orcamento,
        contaReceber: resultado.conta,
      });
      assert.equal(lista.total, valorAprovado);
      assert.equal(lista.desconto, 500 - valorAprovado);
      if (valorAprovado === 0) {
        assert.equal(resultado.conta, null);
        assert.equal(cliente.estado.contasCriadas, 0);
      } else {
        assert.equal(Number(resultado.conta.valorTotal), valorAprovado);
      }
    });
  }
}

for (const desconto of [0, 50, 500]) {
  test(`propriedade plano desconto ${desconto}: lista == detalhe == conta/ausência`, async () => {
    const cliente = clientePlano({ desconto });
    const resultado = await aprovarPlanoLegadoUnificado({
      cliente,
      planoId: "plano-1",
    });
    const esperado = 500 - desconto;
    assert.equal(resultado.orcamento.total, esperado, "lista unificada");
    assert.equal(Number(cliente.estado.plano.valorTotal), esperado, "detalhe");
    assert.equal(
      resultado.orcamento.subtotal - resultado.orcamento.desconto + resultado.orcamento.acrescimo,
      esperado,
    );
    if (esperado === 0) {
      assert.equal(resultado.cortesia, true);
      assert.equal(resultado.conta, null);
      assert.equal(cliente.estado.contasCriadas, 0);
    } else {
      assert.equal(Number(resultado.conta.valorTotal), esperado, "conta");
    }
  });
}

for (const valorAprovado of [450, 0]) {
  test(`propriedade plano edição manual ${valorAprovado}: desconto gravado fecha lista/detalhe/conta`, async () => {
    const cliente = clientePlano({ desconto: 0 });
    const resultado = await aprovarPlanoLegadoUnificado({
      cliente,
      planoId: "plano-1",
      dados: { valorTotal: valorAprovado },
    });
    assert.equal(resultado.orcamento.total, valorAprovado);
    assert.equal(Number(cliente.estado.plano.valorTotal), valorAprovado);
    assert.equal(Number(cliente.estado.plano.desconto), 500 - valorAprovado);
    if (valorAprovado === 0) assert.equal(resultado.conta, null);
    else assert.equal(Number(resultado.conta.valorTotal), valorAprovado);
  });
}

test("plano cortesia legado com desconto duplo: lista 0 (não -500), detalhe 0, aritmética fecha", () => {
  // Estado criado pelo fechamento antigo: item líquido 0 com
  // desconto redigitado 500 + desconto geral 500, valorTotal 0.
  const mapeado = mapearPlanoLegado({
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    status: "APROVADO",
    desconto: 500,
    acrescimo: 0,
    valorTotal: 0,
    itens: [{
      id: "item-1",
      procedimentoNome: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
      desconto: 500,
      acrescimo: 0,
      valorTotal: 0,
      status: "CONCLUIDO",
    }],
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
  });
  assert.equal(mapeado.total, 0);
  assert.equal(mapeado.subtotal - mapeado.desconto + mapeado.acrescimo, 0);
  assert.equal(totalPlanoSeguroCentavos({
    desconto: 500,
    acrescimo: 0,
    valorTotal: 0,
    itens: [{ status: "CONCLUIDO", valorTotal: 0 }],
  }), 0);
});

test("ajuste desconto/acréscimo para total aprovado: parcial, cortesia e acima do subtotal", () => {
  assert.deepEqual(
    ajustarDescontoAcrescimoParaTotal({
      subtotalCentavos: 50000, descontoCentavos: 0, acrescimoCentavos: 0, valorTotalCentavos: 45000,
    }),
    { descontoCentavos: 5000, acrescimoCentavos: 0 },
  );
  assert.deepEqual(
    ajustarDescontoAcrescimoParaTotal({
      subtotalCentavos: 50000, descontoCentavos: 0, acrescimoCentavos: 0, valorTotalCentavos: 0,
    }),
    { descontoCentavos: 50000, acrescimoCentavos: 0 },
  );
  assert.deepEqual(
    ajustarDescontoAcrescimoParaTotal({
      subtotalCentavos: 50000, descontoCentavos: 5000, acrescimoCentavos: 0, valorTotalCentavos: 55000,
    }),
    { descontoCentavos: 0, acrescimoCentavos: 5000 },
  );
});

// ---------- Desconto geral herdado no fechamento ----------

test("fechamento herda desconto geral 50/500 sem redigitar; cortesia 500/500 fecha em 0", () => {
  const item = {
    id: "item-1", status: "PLANEJADO", quantidade: 1,
    valorUnitario: 500, desconto: 0, acrescimo: 0, valorTotal: 500,
  };
  const parcial = calcularHerancaFechamentoPlano({
    plano: { desconto: 50, acrescimo: 0, itens: [item] },
    item,
  });
  assert.equal(parcial.descontoHerdadoCentavos, 5000);
  assert.equal(parcial.valorFinalHerdadoCentavos, 45000);
  const cortesia = calcularHerancaFechamentoPlano({
    plano: { desconto: 500, acrescimo: 0, itens: [item] },
    item,
  });
  assert.equal(cortesia.descontoHerdadoCentavos, 50000);
  assert.equal(cortesia.valorFinalHerdadoCentavos, 0);
});

test("fechamento multi-item rateia desconto geral em centavos exatos (soma = geral)", () => {
  const itens = [1, 2, 3].map((n) => ({
    id: `item-${n}`, status: "PLANEJADO", quantidade: 1,
    valorUnitario: 100, desconto: 0, acrescimo: 0, valorTotal: 100,
  }));
  const plano = { desconto: 10, acrescimo: 0, itens };
  const fatias = itens.map((item) => calcularHerancaFechamentoPlano({ plano, item })
    .fatiaDescontoGeralCentavos);
  assert.equal(fatias.reduce((a, b) => a + b, 0), 1000);
  const finais = itens.map((item) => calcularHerancaFechamentoPlano({ plano, item })
    .valorFinalHerdadoCentavos);
  assert.equal(finais.reduce((a, b) => a + b, 0), 29000);
});

test("fechamento: tela pré-preenche herdado e backend bloqueia divergência orientando", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/FinanceiroPaciente/FechamentoProcedimentos/index.tsx",
  );
  assert.match(tela, /descontoHerdadoFechamento/);
  assert.match(tela, /Desconto geral do plano herdado/);
  const servico = await ler("../src/services/fechamento-financeiro-procedimento.service.js");
  assert.match(servico, /DESCONTO_GERAL_PLANO_NAO_HERDADO/);
  assert.match(servico, /ajuste o desconto geral do plano antes de fechar/);
  // Item preserva pré-geral: sem desconto duplo na lista.
  assert.match(servico, /heranca\.temAjusteGeral/);
});

// ---------- Estorno com repasse em fechamento ----------

function clienteEstorno({ statusRepasse, fechamentoRepasseId = null, pagamentos }) {
  const conta = {
    id: "conta-1",
    orcamentoId: "orc-1",
    planoTratamentoOdontologicoId: null,
    planoTratamentoOdontologicoItemId: null,
    evolucaoClinicaId: null,
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PAGA",
    valorTotal: 450,
    pagamentos,
  };
  const producao = {
    id: "producao-1",
    contaReceberId: "conta-1",
    statusRepasse,
    fechamentoRepasseId,
    profissionalNome: "Dra. Teste",
    procedimentoNome: "Procedimento",
    valorCobrado: 450,
    valorRepasse: 180,
    valorRepasseLiquido: 180,
    dadosSnapshot: { orcamentoId: "orc-1" },
  };
  const cliente = {
    contaReceber: { findUnique: async () => conta },
    producaoProfissional: {
      findMany: async () => [producao],
      updateMany: async ({ data }) => {
        Object.assign(producao, data);
        return { count: 1 };
      },
    },
  };
  return { cliente, conta, producao };
}

for (const statusRepasse of ["EM_FECHAMENTO", "COMPENSADO", "PAGO"]) {
  test(`estorno bloqueado com repasse ${statusRepasse}: 409 orientando, nada muda`, async () => {
    const { cliente, producao } = clienteEstorno({
      statusRepasse,
      fechamentoRepasseId: "fechamento-1",
      pagamentos: [{ valor: 450, estornado: false }],
    });
    await assert.rejects(
      garantirEstornoSemRepasseFechado(cliente, {
        contaReceberId: "conta-1",
        valorEstornoCentavos: 45000,
      }),
      (erro) => erro.statusCode === 409
        && erro.codigo === "ESTORNO_COM_REPASSE_FECHADO_OU_PAGO"
        && /Desfaça o fechamento de repasse do profissional em Produção\/repasse > Fechamentos/.test(erro.message)
        && /nada foi alterado/.test(erro.message),
    );
    assert.equal(producao.statusRepasse, statusRepasse);
  });
}

test("estorno que não desquita a conta segue permitido mesmo com repasse fechado", async () => {
  const { cliente } = clienteEstorno({
    statusRepasse: "EM_FECHAMENTO",
    fechamentoRepasseId: "fechamento-1",
    pagamentos: [
      { valor: 450, estornado: false },
      { valor: 150, estornado: false },
    ],
  });
  await garantirEstornoSemRepasseFechado(cliente, {
    contaReceberId: "conta-1",
    valorEstornoCentavos: 15000,
  });
});

test("estorno sem fechamento devolve LIBERADO para PREVISTO (regressão 450/180)", async () => {
  const { cliente, producao } = clienteEstorno({
    statusRepasse: "LIBERADO",
    pagamentos: [{ valor: 450, estornado: false }],
  });
  await garantirEstornoSemRepasseFechado(cliente, {
    contaReceberId: "conta-1",
    valorEstornoCentavos: 45000,
  });
  cliente.contaReceber.findUnique = async () => ({
    id: "conta-1", orcamentoId: "orc-1",
  });
  assert.equal(await reverterLiberacaoProducoesDaConta(cliente, "conta-1"), 1);
  assert.equal(producao.statusRepasse, "PREVISTO");
});

test("estorno no controller bloqueia dentro da transação antes de escrever", async () => {
  const controller = await ler("../src/controllers/financeiro.controller.js");
  const trecho = controller.slice(controller.indexOf("export async function estornarPagamento"));
  assert.ok(
    trecho.indexOf("garantirEstornoSemRepasseFechado")
      < trecho.indexOf("pagamentoReceber.update"),
  );
});

// ---------- Evolução cortesia sem conta R$ 0 ----------

function clienteEvolucaoCortesia(areaSistema) {
  const cliente = clienteBase();
  const orcamento = {
    id: "orc-1",
    pacienteId: "pac-1",
    areaSistema,
    status: "APROVADO",
    desconto: 500,
    acrescimo: 0,
    contaReceber: null,
    itens: [{
      id: "item-orc-1",
      procedimentoId: "proc-1",
      procedimento: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
    }],
  };
  cliente.orcamentoItem = {
    findFirst: async () => ({ ...orcamento.itens[0], orcamento }),
  };
  cliente.orcamento = { findMany: async () => [orcamento] };
  cliente.procedimento = {
    findFirst: async () => ({
      id: "proc-1",
      nome: "Procedimento",
      valorPadrao: 500,
      tipoRepasseProfissional: "PERCENTUAL",
      percentualRepasseProfissional: 40,
      baseCalculoRepasseProfissional: "VALOR_COBRADO",
    }),
  };
  cliente.evolucaoClinica = {
    findMany: async () => [],
    update: async () => ({}),
  };
  cliente.contaReceber.create = async () => {
    throw new Error("cortesia não pode criar conta");
  };
  return cliente;
}

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  test(`evolução cortesia ${areaSistema} vinculada: sem conta R$ 0, sem repasse previsto`, async () => {
    const cliente = clienteEvolucaoCortesia(areaSistema);
    const resultado = await registrarFinanceiroEProducaoEvolucao({
      cliente,
      evolucao: {
        id: "evo-1",
        pacienteId: "pac-1",
        paciente: { id: "pac-1", nome: "Paciente" },
        procedimentoId: "proc-1",
        quantidadeRealizada: 1,
        orcamentoItemId: "item-orc-1",
      },
      profissional: { id: "prof-1", nome: "Dra. Teste" },
      areaSistema,
      vinculoCobranca: { orcamentoItemId: "item-orc-1" },
    });
    assert.equal(resultado.cortesia, true);
    assert.equal(resultado.contaReceberId, null);
    assert.equal(cliente.estado.contasCriadas, 0);
    assert.equal(Number(resultado.valorCobrado), 0);
    assert.equal(Number(resultado.valorRepasse), 0);
    assert.equal(resultado.statusRepasse, "CANCELADO");
    assert.match(resultado.avisoCobrancaUnica, /nenhuma conta a receber foi gerada/);
  });
}

test("mensagem de conta só quando conta existe (evolução e aprovação na tela)", async () => {
  const evolucao = await ler("../src/controllers/evolucao.controller.js");
  assert.match(evolucao, /Evolução finalizada como cortesia \(valor zero\): nenhuma conta/);
  const orcamentosPaciente = await ler(
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
  );
  assert.match(orcamentosPaciente, /aprovado como cortesia \(valor zero\): nenhuma conta/);
  const orcamentos = await ler("../../frontend/src/pages/Orcamentos/index.tsx");
  assert.match(orcamentos, /aprovado como cortesia \(valor zero\): nenhuma conta/);
});

test("conclusão de plano cortesia: sem conta R$ 0 e sem travar a conclusão", async () => {
  const cliente = {
    planoTratamentoOdontologico: {
      findFirst: async () => ({
        id: "plano-1",
        titulo: "Plano cortesia",
        valorTotal: 0,
        concluidoEm: agora,
        prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
        itens: [{
          id: "item-1",
          procedimentoId: "proc-1",
          procedimentoNome: "Procedimento",
          status: "CONCLUIDO",
          valorTotal: 500,
          statusFechamentoFinanceiro: "ABERTO",
          contaReceber: null,
        }],
      }),
    },
    producaoProfissional: {
      findMany: async () => [{
        id: "producao-1", origemRegistroId: "item-1",
        contaReceberId: null, valorCobrado: 0,
      }],
      updateMany: async () => ({ count: 0 }),
    },
    contaReceber: {
      findFirst: async () => null,
      create: async () => { throw new Error("cortesia não pode criar conta"); },
    },
    orcamento: { findMany: async () => [] },
  };
  const resultado = await garantirContaReceberPlanoOdontologico({
    cliente,
    pacienteId: "pac-1",
    planoId: "plano-1",
  });
  assert.equal(resultado.conta, null);
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.motivo, "CORTESIA_SEM_CONTA");
});

test("conta manual de valor zero continua bloqueada (cortesia manual sem conta)", async () => {
  const financeiro = await ler("../src/controllers/financeiro.controller.js");
  assert.match(financeiro, /Informe um valor total maior que zero/);
});

test("origem da produção: evolução odontológica não cai em lançamento manual genérico", async () => {
  const tela = await ler("../../frontend/src/pages/ProducaoRepasse/index.tsx");
  assert.match(tela, /ODONTOLOGIA_EVOLUCAO"[\s\S]{0,80}Evolução odontológica/);
  assert.match(tela, /Cortesia \(valor zero\) — sem conta a receber/);
});
