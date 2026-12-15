// Varredura 6 — financeiro/clínico críticos (escopo A), adversarial.
// Sem banco: clientes Prisma falsos em memória que respeitam os
// filtros usados (paciente/área/status/vínculos) e simulam unique
// (P2002) para corrida. Totais esperados conferidos à mão nos asserts.

import assert from "node:assert/strict";
import test from "node:test";

import {
  avaliarAdocaoContaOrcamento,
  buscarContasManuaisCompativeis,
  contasParecemDuplicadas,
  mapearPossiveisDuplicadas,
} from "../src/services/cobranca-unica.service.js";
import {
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
  gerarParcelasReceber,
  totalOrcamentoCentavos,
  validarFormaPagamentoCadastrada,
  validarProfissionalOrcamento,
} from "../src/services/orcamento-unificado.service.js";
import {
  buscarReciboAtivoExistente,
  criarReciboIdempotente,
} from "../src/services/recibos-idempotencia.service.js";
import { buscarTipoDocumentoOdontologico } from "../src/services/emissao-prescricao-odontologica.service.js";
import { garantirCategoriaRepasse } from "../src/services/fechamento-repasse-profissional.service.js";
import { liberarProducoesDaContaQuitada } from "../src/services/gestao-repasse-profissional.service.js";
import { calcularDre } from "../src/controllers/fluxo-caixa-dre.controller.js";

const agora = new Date("2026-12-14T12:00:00Z");

// ---------- fake de orçamento/contas/produções ----------
function contaBase(over = {}) {
  return {
    id: "conta-1",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PENDENTE",
    descricao: "Procedimento Botox",
    valorTotal: 800,
    dataCompetencia: agora,
    orcamentoId: null,
    planoTratamentoOdontologicoId: null,
    planoTratamentoOdontologicoItemId: null,
    evolucaoClinicaId: null,
    formaPagamento: null,
    parcelas: [{ numero: 1, valor: 800, vencimento: agora }],
    pagamentos: [],
    ...over,
  };
}

function clienteOrcamento({ itens, contas = [], producoes = [], areaSistema = "HARMONIZACAO", desconto = 0, acrescimo = 0 }) {
  const estado = { contas: [...contas], criadas: 0, seq: 100 };
  const casaWhere = (conta, where = {}) =>
    Object.entries(where).every(([chave, valor]) => {
      if (valor && typeof valor === "object" && "not" in valor) return conta[chave] !== valor.not;
      if (valor && typeof valor === "object" && "gte" in valor) return new Date(conta[chave]) >= valor.gte;
      if (valor && typeof valor === "object" && "lte" in valor) return new Date(conta[chave]) <= valor.lte;
      return conta[chave] === valor;
    });
  const cliente = {
    estado,
    orcamento: {
      findUnique: async () => ({
        id: "orc-1", pacienteId: "pac-1", areaSistema, status: "RASCUNHO",
        titulo: "Tratamento", desconto, acrescimo, parcelas: 1,
        formaPagamento: null, primeiroVencimento: agora, itens,
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => ({ id: "orc-1", ...data }),
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: {
      findMany: async ({ where }) =>
        producoes.filter((prod) =>
          prod.pacienteId === where.pacienteId &&
          prod.areaSistema === where.areaSistema &&
          where.procedimentoId.in.includes(prod.procedimentoId) &&
          prod.statusRepasse !== "CANCELADO" &&
          prod.contaReceberId),
    },
    contaReceber: {
      findMany: async ({ where }) => estado.contas.filter((conta) => casaWhere(conta, where)),
      findFirst: async ({ where }) => estado.contas.find((conta) => casaWhere(conta, where)) || null,
      update: async ({ where, data }) => {
        const conta = estado.contas.find((c) => c.id === where.id);
        Object.assign(conta, data);
        return conta;
      },
      create: async ({ data }) => {
        // unique do vínculo, como no banco
        if (data.orcamentoId && estado.contas.some((c) => c.orcamentoId === data.orcamentoId)) {
          const erro = new Error("unique"); erro.code = "P2002"; throw erro;
        }
        estado.criadas += 1;
        const conta = {
          id: `conta-nova-${estado.seq++}`,
          ...data,
          valorTotal: Number(data.valorTotal),
          parcelas: data.parcelas.create.map((parcela) => ({ ...parcela, valor: Number(parcela.valor) })),
          pagamentos: [],
        };
        estado.contas.push(conta);
        return conta;
      },
    },
    parcelaReceber: { deleteMany: async () => ({}), createMany: async () => ({}) },
  };
  return cliente;
}

const item = (procedimentoId, procedimento, valorUnitario, quantidade = 1) =>
  ({ procedimentoId, procedimento, valorUnitario, quantidade });
const producao = (contaReceberId, procedimentoId = "proc-1", over = {}) => ({
  pacienteId: "pac-1", areaSistema: "HARMONIZACAO", procedimentoId,
  statusRepasse: "PREVISTO", contaReceberId, ...over,
});
const aprovar = (cliente, dados = {}) =>
  aprovarOrcamentoUnificado({ cliente, orcamentoId: "orc-1", usuario: { id: "u1", nome: "Diego" }, dados });

// ---------- 1) multi-item x evolução ----------
test("multi-item 2 itens 400+400=800 adota conta da evolução de 800, sem duplicar", async () => {
  const contaEvolucao = contaBase({ evolucaoClinicaId: "evo-1" });
  const cliente = clienteOrcamento({
    itens: [item("proc-1", "Botox", 400), item("proc-2", "Preenchimento", 400)],
    contas: [contaEvolucao],
    producoes: [producao("conta-1", "proc-1")],
  });
  const resultado = await aprovar(cliente);
  assert.equal(cliente.estado.criadas, 0); // nenhuma conta nova: total continua 800, não 1600
  assert.equal(cliente.estado.contas.length, 1);
  assert.equal(resultado.contaAdotada, true);
  assert.equal(resultado.contaReutilizada, true);
  assert.equal(resultado.origemContaReutilizada, "EVOLUCAO");
  assert.match(resultado.avisoCobrancaUnica, /reutilizada/);
  assert.equal(contaEvolucao.orcamentoId, "orc-1");
  assert.equal(contaEvolucao.evolucaoClinicaId, "evo-1");
});

test("multi-item SEM procedimentoId (nome livre) adota conta da evolução pelo nome", async () => {
  const contaEvolucao = contaBase({ evolucaoClinicaId: "evo-1", descricao: "Procedimento Botox" });
  const cliente = clienteOrcamento({
    itens: [item(null, "Botox", 400), item(null, "Preenchimento", 400)],
    contas: [contaEvolucao],
    producoes: [],
  });
  const resultado = await aprovar(cliente);
  assert.equal(cliente.estado.criadas, 0);
  assert.equal(cliente.estado.contas.length, 1);
  assert.equal(resultado.contaReutilizada, true);
});

test("multi-item 3 itens 300+300+200=800 adota; item único 800 também (regressão)", async () => {
  for (const itens of [
    [item("proc-1", "Botox", 300), item("proc-2", "X", 300), item("proc-3", "Y", 200)],
    [item("proc-1", "Botox", 800)],
    [item("proc-1", "Botox", 400, 2)], // quantidade 2 x 400 = 800
  ]) {
    const cliente = clienteOrcamento({
      itens,
      contas: [contaBase({ evolucaoClinicaId: "evo-1" })],
      producoes: [producao("conta-1")],
    });
    const resultado = await aprovar(cliente);
    assert.equal(cliente.estado.criadas, 0);
    assert.equal(resultado.conta.id, "conta-1");
  }
});

test("soma menor (600) que evolução (800): bloqueia 409, override cria conta de 600", async () => {
  const montar = () => clienteOrcamento({
    itens: [item("proc-1", "Botox", 300), item("proc-2", "X", 300)],
    contas: [contaBase({ evolucaoClinicaId: "evo-1" })],
    producoes: [producao("conta-1")],
  });
  const cliente = montar();
  await assert.rejects(aprovar(cliente), (erro) => {
    assert.equal(erro.statusCode, 409);
    assert.equal(erro.codigo, "COBRANCA_POSSIVEL_DUPLICADA");
    assert.equal(erro.contasExistentes[0].valorTotal, 800);
    return true;
  });
  assert.equal(cliente.estado.criadas, 0);
  const comOverride = await aprovar(montar(), { confirmarCobrancaDistinta: true });
  assert.equal(comOverride.contaCriada, true);
  assert.equal(Number(comOverride.conta.valorTotal), 600);
});

test("soma maior (1000) que evolução (800): bloqueia 409 sem criar", async () => {
  const cliente = clienteOrcamento({
    itens: [item("proc-1", "Botox", 500), item("proc-2", "X", 500)],
    contas: [contaBase({ evolucaoClinicaId: "evo-1" })],
    producoes: [producao("conta-1")],
  });
  await assert.rejects(aprovar(cliente), /duplicada/);
  assert.equal(cliente.estado.criadas, 0);
  assert.equal(cliente.estado.contas.length, 1);
});

test("duas contas de evolução (400+400) x orçamento 800: não unifica sozinho, bloqueia", async () => {
  const cliente = clienteOrcamento({
    itens: [item("proc-1", "Botox", 400), item("proc-2", "X", 400)],
    contas: [
      contaBase({ id: "conta-1", valorTotal: 400, evolucaoClinicaId: "evo-1" }),
      contaBase({ id: "conta-2", valorTotal: 400, evolucaoClinicaId: "evo-2" }),
    ],
    producoes: [producao("conta-1", "proc-1"), producao("conta-2", "proc-2")],
  });
  await assert.rejects(aprovar(cliente), (erro) => erro.codigo === "COBRANCA_POSSIVEL_DUPLICADA");
  assert.equal(cliente.estado.criadas, 0);
});

test("manual multi-item: descrição de qualquer item + total igual adota como MANUAL", async () => {
  const cliente = clienteOrcamento({
    itens: [item("proc-1", "Botox", 400), item("proc-2", "Preenchimento", 400)],
    contas: [contaBase({ descricao: "Preenchimento labial" })],
    producoes: [],
  });
  const resultado = await aprovar(cliente);
  assert.equal(cliente.estado.criadas, 0);
  assert.equal(resultado.origemContaReutilizada, "MANUAL");
});

test("clínica só Harmonização / só Odonto: conta da outra área não é adotada nem mistura", async () => {
  // Orçamento Odonto, produção/conta Harmonização: cria conta Odonto nova.
  const cliente = clienteOrcamento({
    areaSistema: "ODONTOLOGIA",
    itens: [item("proc-1", "Clareamento", 800)],
    contas: [contaBase({ evolucaoClinicaId: "evo-1" })], // HARMONIZACAO
    producoes: [producao("conta-1")], // HARMONIZACAO
  });
  const resultado = await aprovar(cliente);
  assert.equal(resultado.contaCriada, true);
  assert.equal(resultado.conta.areaSistema, "ODONTOLOGIA");
  assert.equal(cliente.estado.contas[0].orcamentoId, null);
});

test("corrida de aprovação em paralelo: uma conta só (unique + P2002 devolve vencedora)", async () => {
  const cliente = clienteOrcamento({ itens: [item("proc-1", "Botox", 800)] });
  const [a, b] = await Promise.all([aprovar(cliente), aprovar(cliente)]);
  assert.equal(cliente.estado.contas.length, 1);
  assert.equal(a.conta.id, b.conta.id);
  assert.equal(Number(a.conta.valorTotal), 800);
});

test("valores zerados/negativos e desconto maior que subtotal não geram conta", async () => {
  // Varredura 10: desconto maior que o total é erro claro, sem clamp.
  assert.throws(
    () => totalOrcamentoCentavos({ itens: [item("p", "X", 100)], desconto: 150 }),
    (erro) => erro.codigo === "DESCONTO_MAIOR_QUE_TOTAL",
  );
  assert.equal(totalOrcamentoCentavos({ itens: [item("p", "X", 100, 2)], desconto: 50, acrescimo: 10 }), 16000);
  // Varredura 13: valor zero (desconto de 100%/cortesia) aprova
  // SEM conta — nunca conta/parcela de R$ 0,00.
  const cliente = clienteOrcamento({ itens: [item("proc-1", "Botox", 0)] });
  const cortesia = await aprovar(cliente);
  assert.equal(cortesia.cortesia, true);
  assert.equal(cortesia.conta, null);
  assert.equal(cliente.estado.criadas, 0);
  assert.throws(
    () => gerarParcelasReceber({ valorTotalCentavos: 2, numeroParcelas: 3, primeiroVencimento: agora }),
    /muito baixo/,
  );
});

test("parcelas virando mês/ano conferidas à mão", () => {
  const parcelas = gerarParcelasReceber({
    valorTotalCentavos: 90000, numeroParcelas: 3, primeiroVencimento: "2026-12-31",
  });
  assert.deepEqual(parcelas.map((p) => Number(p.valor)), [300, 300, 300]);
  assert.deepEqual(
    parcelas.map((p) => p.vencimento.toISOString().slice(0, 10)),
    ["2026-12-31", "2027-01-31", "2027-02-28"],
  );
  const resto = gerarParcelasReceber({
    valorTotalCentavos: 10000, numeroParcelas: 3, primeiroVencimento: "2026-01-31",
  });
  // 100,00 / 3 = 33,34 + 33,33 + 33,33
  assert.deepEqual(resto.map((p) => Number(p.valor)), [33.34, 33.33, 33.33]);
  assert.deepEqual(
    resto.map((p) => p.vencimento.toISOString().slice(0, 10)),
    ["2026-01-31", "2026-02-28", "2026-03-31"],
  );
});

// ---------- selo / duplicada ----------
test("selo: evolução x orçamento mesmo valor é duplicada; diferenças reais não são", () => {
  const evolucao = contaBase({ evolucaoClinicaId: "evo-1" });
  const orcamento = contaBase({ id: "conta-2", descricao: "Tratamento completo", orcamentoId: "orc-1" });
  assert.equal(contasParecemDuplicadas(evolucao, orcamento), true);
  const mapa = mapearPossiveisDuplicadas([evolucao, orcamento]);
  assert.deepEqual(mapa.get("conta-1"), ["conta-2"]);
  assert.equal(contasParecemDuplicadas(evolucao, { ...orcamento, valorTotal: 801 }), false);
  assert.equal(contasParecemDuplicadas(evolucao, { ...orcamento, areaSistema: "ODONTOLOGIA" }), false);
  assert.equal(contasParecemDuplicadas(evolucao, { ...orcamento, status: "CANCELADA" }), false);
  assert.equal(
    contasParecemDuplicadas(evolucao, { ...orcamento, dataCompetencia: new Date("2026-01-01T12:00:00Z") }),
    false,
  );
  // manual descrição equivalente x diferente
  const manual = contaBase({ id: "conta-3", descricao: "Botox" });
  assert.equal(contasParecemDuplicadas(evolucao, manual), true);
  assert.equal(contasParecemDuplicadas(manual, contaBase({ id: "conta-4", descricao: "Consulta" })), false);
});

test("avaliarAdocao: adotável, conflito e vazio", () => {
  assert.equal(avaliarAdocaoContaOrcamento([], { valorTotalCentavos: 80000 }).adotavel, null);
  assert.equal(
    avaliarAdocaoContaOrcamento([contaBase()], { valorTotalCentavos: 80000 }).adotavel.id,
    "conta-1",
  );
  assert.ok(avaliarAdocaoContaOrcamento([contaBase()], { valorTotalCentavos: 60000 }).conflito);
  assert.ok(
    avaliarAdocaoContaOrcamento(
      [contaBase({ orcamentoId: "outro" })],
      { valorTotalCentavos: 80000, orcamentoId: "orc-1" },
    ).conflito,
  );
});

test("manual ambígua: duas candidatas compatíveis são detectadas (bloqueio, não terceira conta)", async () => {
  const cliente = {
    contaReceber: {
      findMany: async () => [
        contaBase({ id: "m1", descricao: "Botox", valorTotal: 500 }),
        contaBase({ id: "m2", descricao: "Botox", valorTotal: 500 }),
      ],
    },
    producaoProfissional: { findFirst: async () => null },
  };
  const candidatas = await buscarContasManuaisCompativeis(cliente, {
    pacienteId: "pac-1", areaSistema: "HARMONIZACAO",
    procedimentoNome: "Botox", valorCentavos: 50000, referenciaEm: agora,
  });
  assert.equal(candidatas.length, 2);
});

// ---------- plano legado Odonto multi-item ----------
function clientePlano({ contas, producoes, valorTotalPlano = 800 }) {
  const base = clienteOrcamento({ itens: [], contas, producoes: [] });
  base.planoTratamentoOdontologico = {
    findUnique: async () => ({
      id: "plano-1", areaSistema: "ODONTOLOGIA", status: "APROVADO",
      titulo: "Plano", desconto: 0, acrescimo: 0, valorTotal: valorTotalPlano,
      parcelas: 1, formaPagamento: null, aprovadoEm: agora,
      itens: [
        { id: "item-1", procedimentoId: "proc-1", procedimentoNome: "Canal", quantidade: 1, valorUnitario: 400, valorTotal: 400, ordem: 1, status: "CONCLUIDO" },
        { id: "item-2", procedimentoId: "proc-2", procedimentoNome: "Coroa", quantidade: 1, valorUnitario: 400, valorTotal: 400, ordem: 2, status: "CONCLUIDO" },
      ],
      prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
      profissionalResponsavel: null, profissionalResponsavelId: null,
    }),
    update: async ({ data }) => ({
      id: "plano-1", areaSistema: "ODONTOLOGIA", titulo: "Plano",
      desconto: 0, acrescimo: 0, valorTotal: valorTotalPlano, parcelas: 1,
      itens: [], prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
      profissionalResponsavel: null, contaReceberUnificada: null, ...data,
    }),
  };
  base.producaoProfissional = {
    findMany: async () => producoes,
  };
  return base;
}

test("plano Odonto multi-item adota conta única do fechamento (800), sem duplicar", async () => {
  const conta = contaBase({
    areaSistema: "ODONTOLOGIA", descricao: "Canal",
    planoTratamentoOdontologicoItemId: "item-1",
  });
  const cliente = clientePlano({
    contas: [conta],
    producoes: [{ contaReceberId: "conta-1" }, { contaReceberId: "conta-1" }],
  });
  const resultado = await aprovarPlanoLegadoUnificado({
    cliente, planoId: "plano-1", usuario: { id: "u1", nome: "Diego" }, dados: {},
  });
  assert.equal(cliente.estado.criadas, 0);
  assert.equal(resultado.contaAdotada, true);
  assert.equal(conta.planoTratamentoOdontologicoId, "plano-1");
});

test("plano Odonto com contas por item (400+400) bloqueia aprovação duplicada", async () => {
  const cliente = clientePlano({
    contas: [
      contaBase({ id: "conta-1", areaSistema: "ODONTOLOGIA", valorTotal: 400 }),
      contaBase({ id: "conta-2", areaSistema: "ODONTOLOGIA", valorTotal: 400 }),
    ],
    producoes: [{ contaReceberId: "conta-1" }, { contaReceberId: "conta-2" }],
  });
  await assert.rejects(
    aprovarPlanoLegadoUnificado({ cliente, planoId: "plano-1", usuario: null, dados: {} }),
    (erro) => erro.codigo === "COBRANCA_POSSIVEL_DUPLICADA",
  );
  assert.equal(cliente.estado.criadas, 0);
});

// ---------- 2) recibo ----------
function clienteRecibo({ existentes = [], falharCreateUmaVez = false } = {}) {
  const estado = { recibos: [...existentes], criados: 0, falhou: false };
  const casa = (recibo, where) => {
    if (where.status?.not && recibo.status === where.status.not) return false;
    return (where.OR || []).some((condicao) => {
      if (condicao.parcelaReceberId) {
        const valores = condicao.parcelaReceberId.in || [condicao.parcelaReceberId];
        return valores.includes(recibo.parcelaReceberId);
      }
      if (condicao.pagamentoReceberId) {
        return condicao.pagamentoReceberId.in.includes(recibo.pagamentoReceberId);
      }
      return false; // relação pagamentoReceber.parcelaId: sem dados no fake
    });
  };
  return {
    estado,
    reciboPagamento: {
      findFirst: async ({ where }) => estado.recibos.find((r) => casa(r, where)) || null,
      create: async ({ data }) => {
        if (falharCreateUmaVez && !estado.falhou) {
          estado.falhou = true;
          // vencedor da corrida entra antes do P2002
          estado.recibos.push({ id: "rec-vencedor", status: "RASCUNHO", ...data });
          const erro = new Error("unique"); erro.code = "P2002"; throw erro;
        }
        const duplicado = estado.recibos.some((r) =>
          r.status !== "CANCELADO" &&
          ((data.parcelaReceberId && r.parcelaReceberId === data.parcelaReceberId) ||
            (data.pagamentoReceberId && r.pagamentoReceberId === data.pagamentoReceberId)));
        if (duplicado) { const erro = new Error("unique"); erro.code = "P2002"; throw erro; }
        estado.criados += 1;
        const recibo = { id: `rec-${estado.criados}`, status: "RASCUNHO", ...data };
        estado.recibos.push(recibo);
        return recibo;
      },
    },
  };
}

test("recibo: parcela com 2 pagamentos gera um só; repetir devolve o mesmo", async () => {
  const cliente = clienteRecibo();
  const dados = { pacienteId: "pac-1", valor: 800, pagamentoReceberId: "pag-2" };
  const primeiro = await criarReciboIdempotente(cliente, {
    dados, parcelaId: "parc-1", pagamentoIds: ["pag-1", "pag-2"],
  });
  const segundo = await criarReciboIdempotente(cliente, {
    dados: { ...dados, pagamentoReceberId: "pag-1" },
    parcelaId: "parc-1", pagamentoIds: ["pag-1"],
  });
  assert.equal(primeiro.jaExistia, false);
  assert.equal(segundo.jaExistia, true);
  assert.equal(segundo.recibo.id, primeiro.recibo.id);
  assert.equal(cliente.estado.criados, 1);
  assert.equal(cliente.estado.recibos.length, 1);
});

test("recibo: corrida P2002 devolve vencedor; cancelado não bloqueia novo", async () => {
  const corrida = clienteRecibo({ falharCreateUmaVez: true });
  const resultado = await criarReciboIdempotente(corrida, {
    dados: { pacienteId: "pac-1", valor: 800, pagamentoReceberId: "pag-1" },
    parcelaId: "parc-1", pagamentoIds: ["pag-1"],
  });
  assert.equal(resultado.jaExistia, true);
  assert.equal(resultado.recibo.id, "rec-vencedor");
  assert.equal(corrida.estado.recibos.length, 1);

  const comCancelado = clienteRecibo({
    existentes: [{ id: "rec-cancelado", status: "CANCELADO", parcelaReceberId: "parc-1", pagamentoReceberId: "pag-1" }],
  });
  assert.equal(
    await buscarReciboAtivoExistente(comCancelado, { parcelaId: "parc-1", pagamentoIds: ["pag-1"] }),
    null,
  );
  const novo = await criarReciboIdempotente(comCancelado, {
    dados: { pacienteId: "pac-1", valor: 800, pagamentoReceberId: "pag-1" },
    parcelaId: "parc-1", pagamentoIds: ["pag-1"],
  });
  assert.equal(novo.jaExistia, false);
});

// ---------- 3) receita ----------
test("receita: tipo buscado por código+área (findFirst), nunca findUnique só código", async () => {
  let argumentos = null;
  const cliente = {
    tipoDocumento: {
      findFirst: async (args) => { argumentos = args; return { id: "tipo-1", nome: "Receituário", codigo: args.where.codigo }; },
      findUnique: async () => { throw new Error("findUnique não deveria ser usado"); },
    },
  };
  const tipo = await buscarTipoDocumentoOdontologico(cliente, "RECEITUARIO_ODONTOLOGICO");
  assert.equal(tipo.id, "tipo-1");
  assert.equal(argumentos.where.codigo, "RECEITUARIO_ODONTOLOGICO");
  assert.deepEqual(argumentos.where.OR, [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }]);
});

// ---------- 4) forma de pagamento ----------
test("forma cadastrada em outra área valida por nome; mesmo tipo não some", async () => {
  const cliente = {
    formaPagamento: {
      findMany: async () => [
        { id: "f1", nome: "Pix", tipo: "PIX", areaSistema: "HARMONIZACAO" },
        { id: "f2", nome: "Pix maquininha", tipo: "PIX", areaSistema: "ODONTOLOGIA" },
        { id: "f3", nome: "Cheque pré", tipo: "CHEQUE", areaSistema: null },
      ],
    },
  };
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "Pix maquininha")).id, "f2");
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "pix")).id, "f1");
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "CHEQUE")).nome, "Cheque pré");
  await assert.rejects(validarFormaPagamentoCadastrada(cliente, "Vale refeição"), /não cadastrada/);
});

// ---------- permissões por área/usuário ----------
test("profissional sem a área não vira responsável do orçamento", async () => {
  const cliente = {
    usuario: {
      findFirst: async () => ({
        id: "prof-1", nome: "Prof", perfil: "PROFISSIONAL", profissao: "DENTISTA",
        ativo: true, areasPermitidas: ["ODONTOLOGIA"],
      }),
    },
  };
  await assert.rejects(
    validarProfissionalOrcamento(cliente, "prof-1", { areaSistema: "HARMONIZACAO" }),
    (erro) => erro.codigo === "PROFISSIONAL_SEM_ACESSO_AREA",
  );
  const ok = await validarProfissionalOrcamento(cliente, "prof-1", { areaSistema: "ODONTOLOGIA" });
  assert.equal(ok.id, "prof-1");
});

// ---------- repasse/DRE ----------
test("repasse libera pagando conta do orçamento mesmo com produção na conta legada", async () => {
  const chamadas = [];
  const cliente = {
    contaReceber: { findUnique: async () => ({ orcamentoId: "orc-1" }) },
    producaoProfissional: {
      findMany: async ({ where }) => { chamadas.push(where); return [{ id: "prod-1", procedimentoId: null }]; },
      updateMany: async () => ({ count: 1 }),
    },
  };
  assert.equal(await liberarProducoesDaContaQuitada(cliente, "conta-orcamento"), 1);
  assert.deepEqual(chamadas[0].OR[1], {
    dadosSnapshot: { path: ["orcamentoId"], equals: "orc-1" },
  });
});

test("categoria repasse: cria Ambas/FOLHA se ausente, reativa existente", async () => {
  let criada = null;
  const semCategoria = {
    categoriaFinanceira: {
      findFirst: async () => null,
      create: async ({ data }) => { criada = data; return { id: "cat-1" }; },
    },
  };
  assert.equal(await garantirCategoriaRepasse(semCategoria), "cat-1");
  assert.equal(criada.nome, "Repasse profissional");
  assert.equal(criada.areaSistema, null);
  assert.equal(criada.natureza, "FOLHA");

  let reativada = false;
  const comInativa = {
    categoriaFinanceira: {
      findFirst: async () => ({ id: "cat-2", ativa: false }),
      update: async () => { reativada = true; return {}; },
    },
  };
  assert.equal(await garantirCategoriaRepasse(comInativa), "cat-2");
  assert.equal(reativada, true);
});

test("DRE conferido à mão: repasse sem categoriaId não cai em Sem categoria", () => {
  const dre = calcularDre({
    receitasRealizadas: [{ valor: 1000 }],
    despesasRealizadas: [
      { valor: 300, categoria: null, origem: "REPASSE_PROFISSIONAL" },
      { valor: 100, categoria: { id: "c1", nome: "Insumos" } },
    ],
    receitasPrevistas: [],
    despesasPrevistas: [],
  });
  assert.equal(dre.despesas.total, 400);
  assert.equal(dre.resultado, 600);
  const repasse = dre.despesas.porCategoria.find((c) => c.categoria === "Repasse profissional");
  assert.equal(repasse.total, 300);
  assert.equal(repasse.percentual, 30);
  assert.equal(dre.despesas.porCategoria.some((c) => c.categoria === "Sem categoria"), false);
});
