// Varredura 7 — recibo manual vinculado duplicava.
// Enumera TODOS os caminhos de entrada: gerar por pagamento, gerar
// por parcela, manual vinculado (parcela/pagamento), manual avulso
// vinculado depois, edição para outra parcela, corrida paralela e
// API repetida. Um recibo ativo por parcela/pagamento; legado
// duplicado alerta sem apagar/fundir; cancelado não bloqueia.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  analisarDuplicadosRecibos,
  buscarReciboAtivoExistente,
  criarReciboIdempotente,
  resumirRecibosAtivos,
  validarVinculoRecibo,
} from "../src/services/recibos-idempotencia.service.js";

const ler = (caminho) =>
  readFile(new URL(caminho, import.meta.url), "utf8");

function clienteRecibo({ existentes = [], pagamentos = [] } = {}) {
  const estado = { recibos: [...existentes], criados: 0, travas: [] };
  let fila = Promise.resolve();
  const casaCondicao = (recibo, condicao) => {
    if (condicao.parcelaReceberId) {
      const valores = condicao.parcelaReceberId.in || [condicao.parcelaReceberId];
      return valores.includes(recibo.parcelaReceberId);
    }
    if (condicao.pagamentoReceberId) {
      const valores = condicao.pagamentoReceberId.in || [condicao.pagamentoReceberId];
      return valores.includes(recibo.pagamentoReceberId);
    }
    if (condicao.pagamentoReceber) {
      const valores = condicao.pagamentoReceber.parcelaId.in;
      const pagamento = pagamentos.find((p) => p.id === recibo.pagamentoReceberId);
      return Boolean(pagamento && valores.includes(pagamento.parcelaId));
    }
    return false;
  };
  const cliente = {
    estado,
    pagamentoReceber: {
      findMany: async ({ where }) =>
        pagamentos.filter((p) => where.id.in.includes(p.id)),
    },
    reciboPagamento: {
      findFirst: async ({ where }) =>
        estado.recibos.find(
          (recibo) =>
            recibo.status !== "CANCELADO" &&
            (!where.id?.not || recibo.id !== where.id.not) &&
            where.OR.some((condicao) => casaCondicao(recibo, condicao)),
        ) || null,
      create: async ({ data }) => {
        // Simula latência para a corrida intercalar sem trava.
        await new Promise((resolve) => setTimeout(resolve, 5));
        estado.criados += 1;
        const recibo = {
          id: `rec-${estado.criados}`,
          status: "RASCUNHO",
          numero: null,
          createdAt: new Date(2026, 11, 14, 10, estado.criados),
          ...data,
        };
        estado.recibos.push(recibo);
        return recibo;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.recibos.find((r) => r.id === where.id), data),
    },
    // Advisory lock simulado: transações serializam.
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

const dados = (valor = 800) => ({
  areaSistema: "HARMONIZACAO",
  tipo: "PAGAMENTO",
  status: "RASCUNHO",
  pacienteId: "pac-1",
  valor,
  formaPagamento: "PIX",
  formaPagamentoNome: "Pix maquininha",
  referenteA: "Botox",
  criadoPorId: "u1",
});

test("todos os caminhos: pagamento, parcela e manual vinculado geram um só", async () => {
  const cliente = clienteRecibo({
    pagamentos: [
      { id: "pag-1", parcelaId: "parc-1" },
      { id: "pag-2", parcelaId: "parc-1" },
    ],
  });
  const porPagamento = await criarReciboIdempotente(cliente, {
    dados: { ...dados(), pagamentoReceberId: "pag-1" },
    parcelaId: "parc-1",
    pagamentoIds: ["pag-1"],
  });
  const porParcela = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: "parc-1",
    pagamentoIds: ["pag-1", "pag-2"],
  });
  const manualParcela = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: "parc-1",
    pagamentoIds: [],
  });
  const manualPagamento = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: null,
    pagamentoIds: ["pag-2"],
  });
  const repetido = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: "parc-1",
    pagamentoIds: ["pag-1"],
  });
  assert.equal(porPagamento.jaExistia, false);
  for (const resultado of [porParcela, manualParcela, manualPagamento, repetido]) {
    assert.equal(resultado.jaExistia, true);
    assert.equal(resultado.recibo.id, porPagamento.recibo.id);
    assert.match(resultado.mensagem, /nenhum novo recibo foi criado/);
  }
  assert.equal(cliente.estado.recibos.length, 1);
  assert.equal(cliente.estado.criados, 1);
});

test("legado só com pagamento (sem parcelaReceberId) bloqueia manual por parcela", async () => {
  const cliente = clienteRecibo({
    existentes: [
      {
        id: "rec-legado",
        status: "EMITIDO",
        numero: "REC-2026-000006",
        parcelaReceberId: null,
        pagamentoReceberId: "pag-1",
        valor: 800,
        createdAt: new Date("2026-12-01"),
      },
    ],
    pagamentos: [{ id: "pag-1", parcelaId: "parc-1" }],
  });
  const manual = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: "parc-1",
    pagamentoIds: [],
  });
  assert.equal(manual.jaExistia, true);
  assert.equal(manual.recibo.numero, "REC-2026-000006");
  assert.equal(cliente.estado.recibos.length, 1);
});

test("corrida paralela/clique duplo: um só, com trava por parcela", async () => {
  const cliente = clienteRecibo({
    pagamentos: [{ id: "pag-1", parcelaId: "parc-1" }],
  });
  const resultados = await Promise.all(
    Array.from({ length: 5 }, () =>
      criarReciboIdempotente(cliente, {
        dados: dados(),
        parcelaId: "parc-1",
        pagamentoIds: ["pag-1"],
      }),
    ),
  );
  assert.equal(new Set(resultados.map((r) => r.recibo.id)).size, 1);
  assert.equal(cliente.estado.recibos.length, 1);
  assert.ok(cliente.estado.travas.every((chave) => chave === "recibo-parcela:parc-1"));
});

test("vínculo posterior e edição para outra parcela: destino ocupado recusa 409", async () => {
  const cliente = clienteRecibo({
    existentes: [
      {
        id: "rec-avulso",
        status: "RASCUNHO",
        parcelaReceberId: null,
        pagamentoReceberId: null,
        valor: 800,
        createdAt: new Date("2026-12-02"),
      },
      {
        id: "rec-parcela",
        status: "EMITIDO",
        numero: "REC-2026-000007",
        parcelaReceberId: "parc-1",
        pagamentoReceberId: "pag-1",
        valor: 800,
        createdAt: new Date("2026-12-01"),
      },
    ],
    pagamentos: [{ id: "pag-1", parcelaId: "parc-1" }],
  });
  await assert.rejects(
    validarVinculoRecibo(cliente, { reciboId: "rec-avulso", parcelaId: "parc-1" }),
    (erro) =>
      erro.codigo === "RECIBO_ATIVO_JA_EXISTE" &&
      erro.statusCode === 409 &&
      erro.reciboExistente.id === "rec-parcela",
  );
  // Destino livre: vínculo posterior permitido.
  const livre = await validarVinculoRecibo(cliente, {
    reciboId: "rec-avulso",
    parcelaId: "parc-livre",
  });
  assert.equal(livre.ok, true);
  // Editar o próprio recibo sem trocar de parcela não conflita consigo.
  const proprio = await validarVinculoRecibo(cliente, {
    reciboId: "rec-parcela",
    parcelaId: "parc-1",
    pagamentoIds: ["pag-1"],
  });
  assert.equal(proprio.ok, true);
});

test("cancelado não bloqueia novo; legado duplicado alerta e valor não dobra", async () => {
  const cliente = clienteRecibo({
    existentes: [
      {
        id: "rec-cancelado",
        status: "CANCELADO",
        parcelaReceberId: "parc-1",
        pagamentoReceberId: "pag-1",
        valor: 800,
        createdAt: new Date("2026-12-01"),
      },
    ],
    pagamentos: [{ id: "pag-1", parcelaId: "parc-1" }],
  });
  const novo = await criarReciboIdempotente(cliente, {
    dados: dados(),
    parcelaId: "parc-1",
    pagamentoIds: ["pag-1"],
  });
  assert.equal(novo.jaExistia, false);

  const duplicados = [
    { id: "r1", status: "EMITIDO", numero: "REC-1", parcelaReceberId: "p1", valor: 800, createdAt: new Date("2026-12-01") },
    { id: "r2", status: "EMITIDO", numero: "REC-2", parcelaReceberId: "p1", valor: 800, createdAt: new Date("2026-12-02") },
    { id: "r3", status: "CANCELADO", parcelaReceberId: "p1", valor: 800, createdAt: new Date("2026-12-03") },
    { id: "r4", status: "EMITIDO", parcelaReceberId: "p2", valor: 400, createdAt: new Date("2026-12-01") },
  ];
  const analise = analisarDuplicadosRecibos(duplicados);
  assert.equal(analise.duplicados.length, 1);
  assert.deepEqual(analise.duplicados[0].recibosExcedentesIds, ["r2"]);
  const resumo = resumirRecibosAtivos(duplicados);
  // À mão: ativo sem duplicar = 800 + 400 = 1200 (não 2000).
  assert.equal(resumo.valorAtivo, 1200);
  assert.equal(resumo.valorAtivoBruto, 2000);
  assert.equal(resumo.valorExcedenteDuplicado, 800);
  assert.equal(resumo.quantidadeAtivos, 3);
  assert.equal(resumo.quantidadeAtivosSemDuplicar, 2);
  assert.equal(resumo.quantidadeDuplicadosLegado, 1);
});

test("controller aceita todos os aliases de vínculo e expõe edição/resumo", async () => {
  const controller = await ler("../src/controllers/recibos.controller.js");
  for (const alias of [
    "parcelaReceberId",
    "pagamentoId",
    "contaReceberId",
    "atualizarReciboManual",
    "resumirRecibosAtivos",
    "RECIBO_DUPLICADO_LEGADO",
    "duplicadoLegado",
  ]) {
    assert.match(controller, new RegExp(alias), alias);
  }
  const rotas = await ler("../src/routes/recibos.routes.js");
  assert.match(rotas, /atualizarReciboManual/);
  assert.match(rotas, /"\/:id"/);
  const existente = await buscarReciboAtivoExistente(
    clienteRecibo({ existentes: [] }),
    { parcelaId: null, pagamentoIds: [] },
  );
  assert.equal(existente, null);
});
