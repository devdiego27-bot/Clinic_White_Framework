// Varredura 8 — Frente B.
// CRÍTICO 2: item livre do orçamento descartado em silêncio
// (formulário R$ 300 = 188,88 cadastrado + 111,12 livre virava
// orçamento de 1 item/R$ 188,88). ALTO 4: recibo com forma "Outro"
// apesar de cadastrada, vínculo posterior sem UI/sem trazer a forma
// e auditoria duplicada (cadastro/emissão).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { prepararItensOrcamento } from "../src/controllers/orcamento.controller.js";
import {
  aprovarOrcamentoUnificado,
  descricaoContaOrcamento,
  totalOrcamentoCentavos,
} from "../src/services/orcamento-unificado.service.js";
import {
  formaDoVinculoRecibo,
  nomeFormaDoVinculo,
} from "../src/controllers/recibos.controller.js";
import {
  montarHtmlRecibo,
  nomeFormaPagamentoRecibo,
} from "../src/services/recibos-documentos.service.js";
import { atualizarReciboComVinculoIdempotente } from "../src/services/recibos-idempotencia.service.js";
import { deveAuditarOperacaoGeral } from "../src/middlewares/auditoria-geral.middleware.js";
import { agruparPorFormaPagamento } from "../src/controllers/fluxo-caixa-dre.controller.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

const formas = [
  { id: "f-harm", nome: "Pix Harmonização", tipo: "PIX", areaSistema: "HARMONIZACAO" },
  { id: "f-odonto", nome: "Pix Odonto", tipo: "PIX", areaSistema: "ODONTOLOGIA" },
  { id: "f-permuta", nome: "Permuta parceiro", tipo: "OUTRO", areaSistema: null },
];

// ------------------------------------------------------------------
// Item livre
// ------------------------------------------------------------------

test("item livre misto: 188,88 cadastrado + 111,12 livre = 300,00 com os dois itens", () => {
  const itens = prepararItensOrcamento([
    { procedimentoId: "proc-1", procedimento: "Clareamento", quantidade: 1, valorUnitario: 188.88 },
    { nomeLivre: "Pacote promocional", quantidade: 1, valorUnitario: "111,12" },
  ]);
  assert.equal(itens.length, 2);
  assert.equal(itens[1].procedimento, "Pacote promocional");
  assert.equal(itens[1].procedimentoId, null);
  assert.equal(Number(itens[1].valorUnitario), 111.12);
  // À mão: 18888 + 11112 = 30000 centavos.
  assert.equal(
    totalOrcamentoCentavos({
      itens: itens.map((item) => ({
        quantidade: Number(item.quantidade),
        valorUnitario: Number(item.valorUnitario),
      })),
    }),
    30000,
  );
  const descricao = descricaoContaOrcamento({ titulo: "Plano", itens });
  assert.match(descricao, /Clareamento/);
  assert.match(descricao, /Pacote promocional/);
});

test("item com valor sem nome nem vínculo recusa o orçamento inteiro (nunca descarta)", () => {
  assert.throws(
    () =>
      prepararItensOrcamento([
        { procedimentoId: "proc-1", quantidade: 1, valorUnitario: 188.88 },
        { quantidade: 1, valorUnitario: 111.12 },
      ]),
    /nome livre do item 2/,
  );
});

function clienteOrcamentoMisto({ areaSistema, contaEvolucao = null }) {
  const estado = { contas: contaEvolucao ? [contaEvolucao] : [], criadas: 0 };
  const casa = (conta, where) =>
    Object.entries(where).every(([chave, valor]) => {
      if (valor && typeof valor === "object" && "not" in valor) {
        return conta[chave] !== valor.not;
      }
      return conta[chave] === valor;
    });
  const cliente = {
    estado,
    orcamento: {
      findUnique: async () => ({
        id: "orc-misto",
        pacienteId: "pac-1",
        areaSistema,
        status: "RASCUNHO",
        titulo: "Plano misto",
        desconto: 0,
        acrescimo: 0,
        parcelas: 1,
        formaPagamento:
          areaSistema === "ODONTOLOGIA" ? "Pix Odonto" : "Pix Harmonização",
        primeiroVencimento: new Date("2026-12-20T12:00:00Z"),
        itens: [
          {
            procedimentoId: "proc-1",
            procedimento:
              areaSistema === "ODONTOLOGIA" ? "Clareamento" : "Botox",
            quantidade: 1,
            valorUnitario: 188.88,
          },
          {
            procedimentoId: null,
            procedimento: "Pacote promocional",
            quantidade: 1,
            valorUnitario: 111.12,
          },
        ],
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => ({ id: "orc-misto", ...data }),
    },
    formaPagamento: { findMany: async () => formas },
    producaoProfissional: {
      findMany: async () =>
        contaEvolucao ? [{ contaReceberId: contaEvolucao.id }] : [],
    },
    contaReceber: {
      findFirst: async ({ where }) =>
        estado.contas.find((conta) => casa(conta, where)) || null,
      findMany: async () => [],
      create: async ({ data }) => {
        estado.criadas += 1;
        const conta = {
          id: `conta-${estado.criadas}`,
          ...data,
          valorTotal: Number(data.valorTotal),
          parcelas: data.parcelas.create,
          pagamentos: [],
        };
        estado.contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) =>
        Object.assign(
          estado.contas.find((conta) => conta.id === where.id),
          data,
          data.valorTotal !== undefined
            ? { valorTotal: Number(data.valorTotal) }
            : {},
        ),
    },
    parcelaReceber: {
      deleteMany: async () => ({}),
      createMany: async () => ({}),
    },
  };
  return cliente;
}

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  test(`aprovar misto cadastrado+livre (${areaSistema}): conta única de R$ 300 com os dois na descrição`, async () => {
    const cliente = clienteOrcamentoMisto({ areaSistema });
    const resultado = await aprovarOrcamentoUnificado({
      cliente,
      orcamentoId: "orc-misto",
      dados: {},
    });
    assert.equal(cliente.estado.criadas, 1);
    assert.equal(Number(resultado.conta.valorTotal), 300);
    assert.match(resultado.conta.descricao, /Pacote promocional/);
    assert.match(
      resultado.conta.descricao,
      areaSistema === "ODONTOLOGIA" ? /Clareamento/ : /Botox/,
    );
    // Reaprovar não duplica a cobrança (multi-item preservado).
    await aprovarOrcamentoUnificado({
      cliente,
      orcamentoId: "orc-misto",
      dados: {},
    });
    assert.equal(cliente.estado.criadas, 1);
    assert.equal(cliente.estado.contas.length, 1);
  });
}

test("evolução já cobrou os R$ 300: aprovar misto adota a conta, sem segunda cobrança", async () => {
  const contaEvolucao = {
    id: "conta-evolucao",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PENDENTE",
    descricao: "Botox",
    valorTotal: 300,
    numeroParcelas: 1,
    formaPagamento: "Pix Harmonização",
    evolucaoClinicaId: "evo-1",
    orcamentoId: null,
    dataCompetencia: new Date(),
    parcelas: [
      { numero: 1, valor: 300, vencimento: new Date("2026-12-20T12:00:00Z") },
    ],
    pagamentos: [],
  };
  const cliente = clienteOrcamentoMisto({
    areaSistema: "HARMONIZACAO",
    contaEvolucao,
  });
  const resultado = await aprovarOrcamentoUnificado({
    cliente,
    orcamentoId: "orc-misto",
    dados: {},
  });
  assert.equal(cliente.estado.criadas, 0);
  assert.equal(resultado.conta.id, "conta-evolucao");
  assert.equal(resultado.contaAdotada, true);
  assert.equal(Number(resultado.conta.valorTotal), 300);
  assert.match(resultado.conta.descricao, /Pacote promocional/);
});

test("evolução cobrou só o cadastrado (188,88): aprovar misto bloqueia 409 em vez de duplicar", async () => {
  const contaEvolucao = {
    id: "conta-evolucao",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PENDENTE",
    descricao: "Botox",
    valorTotal: 188.88,
    numeroParcelas: 1,
    formaPagamento: "Pix Harmonização",
    evolucaoClinicaId: "evo-1",
    orcamentoId: null,
    dataCompetencia: new Date(),
    parcelas: [
      { numero: 1, valor: 188.88, vencimento: new Date("2026-12-20T12:00:00Z") },
    ],
    pagamentos: [],
  };
  const cliente = clienteOrcamentoMisto({
    areaSistema: "HARMONIZACAO",
    contaEvolucao,
  });
  await assert.rejects(
    aprovarOrcamentoUnificado({ cliente, orcamentoId: "orc-misto", dados: {} }),
    (erro) => erro.codigo === "COBRANCA_POSSIVEL_DUPLICADA" && erro.statusCode === 409,
  );
  assert.equal(cliente.estado.criadas, 0);
});

test("modal novo orçamento: nome livre entra e valor sem nome bloqueia (sem filtro silencioso)", async () => {
  const modal = await ler(
    "../../frontend/src/components/FluxoModulos/NovoOrcamentoModal.tsx",
  );
  assert.match(modal, /nomeLivre/);
  assert.match(modal, /Nome livre do item/);
  assert.doesNotMatch(modal, /itens\.filter\(\(item\) => item\.procedimento\)/);
  assert.match(modal, /Nada foi salvo para não descartar esse valor/);
  assert.match(modal, /procedimento: item\.nomeLivre\.trim\(\)/);
});

// ------------------------------------------------------------------
// Recibo: forma, vínculo posterior, auditoria
// ------------------------------------------------------------------

test("PDF do recibo: forma cadastrada tipo OUTRO sai pelo nome, nunca 'Outro'", () => {
  const recibo = {
    numero: "REC-2026-000001",
    valor: 300,
    dataPagamento: new Date("2026-12-14T12:00:00Z"),
    emitidoEm: new Date("2026-12-14T12:00:00Z"),
    formaPagamento: "OUTRO",
    formaPagamentoNome: "Permuta parceiro",
    referenteA: "Clareamento + Pacote promocional",
    observacoes: null,
    paciente: { nome: "Paciente", cpf: null },
  };
  assert.equal(nomeFormaPagamentoRecibo(recibo), "Permuta parceiro");
  const html = montarHtmlRecibo({
    recibo,
    profissional: {
      nome: "Dra. Exemplo",
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "123",
      ufRegistroProfissional: "GO",
    },
    nomeOrganizacao: "Clínica Exemplo",
  });
  assert.match(html, /Permuta parceiro/);
  assert.doesNotMatch(html, />\s*Outro\s*</);
  // Fallbacks: snapshot e conta combinada também mandam no nome.
  assert.equal(
    nomeFormaPagamentoRecibo({
      formaPagamento: "OUTRO",
      formaPagamentoNome: null,
      dadosSnapshot: { formaPagamentoNome: "Permuta parceiro" },
    }),
    "Permuta parceiro",
  );
  assert.equal(
    nomeFormaPagamentoRecibo({
      formaPagamento: "OUTRO",
      pagamentoReceber: {
        formaPagamentoNome: null,
        contaReceber: { formaPagamento: "Permuta parceiro" },
      },
    }),
    "Permuta parceiro",
  );
  // Sem nome em lugar nenhum, o rótulo do tipo continua valendo.
  assert.equal(
    nomeFormaPagamentoRecibo({ formaPagamento: "PIX" }),
    "Pix",
  );
});

test("vincular traz a forma paga: pagamento, último da parcela e conta; enum solto não é nome", () => {
  assert.deepEqual(
    formaDoVinculoRecibo({
      pagamento: { formaPagamento: "OUTRO", formaPagamentoNome: "Permuta parceiro" },
    }),
    { formaPagamento: "OUTRO", formaPagamentoNome: "Permuta parceiro" },
  );
  assert.deepEqual(
    formaDoVinculoRecibo({
      parcela: {
        contaReceber: { formaPagamento: "Pix Odonto" },
        pagamentos: [
          { formaPagamento: "PIX", formaPagamentoNome: null, estornado: false },
        ],
      },
    }),
    { formaPagamento: "PIX", formaPagamentoNome: "Pix Odonto" },
  );
  assert.equal(
    nomeFormaDoVinculo({ conta: { formaPagamento: "OUTRO" } }),
    null,
  );
});

function clienteVinculo() {
  const estado = {
    recibos: [
      { id: "rec-avulso-1", status: "RASCUNHO", parcelaReceberId: null, pagamentoReceberId: null, createdAt: new Date("2026-12-01") },
      { id: "rec-avulso-2", status: "RASCUNHO", parcelaReceberId: null, pagamentoReceberId: null, createdAt: new Date("2026-12-02") },
    ],
    travas: [],
  };
  let fila = Promise.resolve();
  const cliente = {
    estado,
    pagamentoReceber: {
      findMany: async ({ where }) =>
        where.id.in.map((id) => ({ id, parcelaId: "parc-1" })),
    },
    reciboPagamento: {
      findFirst: async ({ where }) =>
        estado.recibos.find(
          (recibo) =>
            recibo.status !== "CANCELADO" &&
            (!where.id?.not || recibo.id !== where.id.not) &&
            where.OR.some((condicao) => {
              if (condicao.parcelaReceberId) {
                return condicao.parcelaReceberId.in.includes(recibo.parcelaReceberId);
              }
              if (condicao.pagamentoReceberId) {
                return condicao.pagamentoReceberId.in.includes(recibo.pagamentoReceberId);
              }
              return false;
            }),
        ) || null,
      update: async ({ where, data }) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return Object.assign(
          estado.recibos.find((recibo) => recibo.id === where.id),
          data,
        );
      },
    },
    $transaction: (callback) => {
      const executar = () =>
        callback({
          ...cliente,
          $executeRaw: async (strings, chave) => {
            estado.travas.push(chave);
          },
        });
      const resultado = fila.then(executar, executar);
      fila = resultado.catch(() => {});
      return resultado;
    },
  };
  return cliente;
}

test("vínculo posterior em corrida: dois avulsos, uma parcela, um só ativo vinculado", async () => {
  const cliente = clienteVinculo();
  const vincular = (reciboId) =>
    atualizarReciboComVinculoIdempotente(cliente, {
      reciboId,
      dados: {
        parcelaReceberId: "parc-1",
        pagamentoReceberId: "pag-1",
        tipo: "PAGAMENTO",
        formaPagamento: "OUTRO",
        formaPagamentoNome: "Permuta parceiro",
      },
      parcelaId: "parc-1",
      pagamentoIds: ["pag-1"],
    });
  const resultados = await Promise.allSettled([
    vincular("rec-avulso-1"),
    vincular("rec-avulso-2"),
  ]);
  assert.equal(resultados.filter((r) => r.status === "fulfilled").length, 1);
  const recusado = resultados.find((r) => r.status === "rejected");
  assert.equal(recusado.reason.codigo, "RECIBO_ATIVO_JA_EXISTE");
  assert.equal(recusado.reason.statusCode, 409);
  const vinculados = cliente.estado.recibos.filter(
    (recibo) => recibo.parcelaReceberId === "parc-1",
  );
  assert.equal(vinculados.length, 1);
  assert.equal(vinculados[0].formaPagamentoNome, "Permuta parceiro");
  assert.ok(
    cliente.estado.travas.every((chave) => chave === "recibo-parcela:parc-1"),
  );
});

test("auditoria uma entrada por ação: explícita/idempotente não duplica no middleware", () => {
  const usuario = { id: "u1", nome: "Diego" };
  assert.equal(
    deveAuditarOperacaoGeral({ request: { usuario }, statusCode: 201 }),
    true,
  );
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { usuario, auditoriaExplicitaRegistrada: true },
      statusCode: 201,
    }),
    false,
  );
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { usuario, auditoriaSuprimida: true },
      statusCode: 200,
    }),
    false,
  );
  assert.equal(
    deveAuditarOperacaoGeral({ request: { usuario }, statusCode: 409 }),
    false,
  );
});

test("controller de recibos suprime auditoria nas respostas idempotentes e traz forma no vínculo", async () => {
  const controller = await ler("../src/controllers/recibos.controller.js");
  assert.ok(
    (controller.match(/suprimirAuditoriaIdempotente\(request\)/g) || [])
      .length >= 6,
  );
  assert.match(controller, /atualizarReciboComVinculoIdempotente/);
  assert.match(controller, /Vincular traz a forma paga/);
  const auditoria = await ler("../src/utils/auditoria.js");
  assert.match(auditoria, /auditoriaExplicitaRegistrada = true/);
});

test("fluxo/DRE: pagamento sem nome usa forma da conta, sem agrupar como OUTRO", () => {
  const agrupado = agruparPorFormaPagamento([
    {
      valor: 300,
      formaPagamento: "OUTRO",
      formaPagamentoNome: null,
      contaReceber: { formaPagamento: "Permuta parceiro" },
    },
    { valor: 100, formaPagamento: "PIX", formaPagamentoNome: "Pix Odonto" },
    // Nome gravado como enum solto não esconde o nome da conta.
    {
      valor: 50,
      formaPagamento: "OUTRO",
      formaPagamentoNome: "OUTRO",
      contaReceber: { formaPagamento: "Permuta parceiro" },
    },
  ]);
  assert.deepEqual(
    agrupado.map((item) => [item.formaPagamentoNome, item.total]),
    [
      ["Permuta parceiro", 350],
      ["Pix Odonto", 100],
    ],
  );
});

test("UI vínculo posterior: botão no avulso, modal e PATCH sem criar recibo novo", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/RecibosPaciente/index.tsx",
  );
  assert.match(tela, /Vincular a parcela/);
  assert.match(tela, /vincularReciboAParcela/);
  assert.match(tela, /formaPagamentoNome \|\|\s*\n?\s*vinculo\.conta\.formaPagamento/);
  const servico = await ler("../../frontend/src/services/recibos.ts");
  assert.match(servico, /api\.patch[\s\S]*\/recibos\//);
  assert.match(servico, /vincularReciboAParcela/);
});
