// Pacote fluxo por módulos (aprovado pelo Diego em 2026-12-12) — backend:
// orçamento unificado com aprovação gerando conta sincronizada, forma de
// pagamento cadastrada, profissionais reais (ADMIN/logado), pontos de
// aplicação somando na baixa, transferência de saldo entre áreas,
// datas sem deslocamento e horário local de Brasília.
import assert from "node:assert/strict";
import test from "node:test";

import { Prisma } from "@prisma/client";

import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
} from "../src/services/consumo-procedimento.service.js";
import {
  aprovarOrcamentoUnificado,
  formaPagamentoParaEnum,
  gerarParcelasReceber,
  listarProfissionaisClinica,
  mapearPlanoLegado,
  validarFormaPagamentoCadastrada,
  validarProfissionalOrcamento,
} from "../src/services/orcamento-unificado.service.js";
import {
  converterDataCalendario,
  formatarDataHoraSaoPaulo,
} from "../src/utils/data-calendario.js";

const D = (valor) => new Prisma.Decimal(valor);

// ---------------------------------------------------------------- datas
test("data do plano/orçamento não volta um dia e horário local é de Brasília", () => {
  const data = converterDataCalendario("2026-12-12");
  assert.equal(data.toISOString(), "2026-12-12T12:00:00.000Z");
  assert.equal(
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(data),
    "12/12/2026",
  );
  // 13:00 UTC = 10:00 em Brasília (conflito de agenda não mostra +3h).
  assert.equal(formatarDataHoraSaoPaulo(new Date("2026-12-12T13:00:00.000Z")), "12/12/2026, 10:00");
  assert.throws(() => converterDataCalendario("2026-02-30"), /Data inválida/);
});

test("parcelas da aprovação vencem no dia escolhido, sem deslocamento", () => {
  const parcelas = gerarParcelasReceber({
    valorTotalCentavos: 10000,
    numeroParcelas: 3,
    primeiroVencimento: "2027-01-31",
  });
  assert.deepEqual(parcelas.map((p) => p.valor.toFixed(2)), ["33.34", "33.33", "33.33"]);
  assert.equal(parcelas[0].vencimento.toISOString(), "2027-01-31T12:00:00.000Z");
  assert.equal(parcelas[1].vencimento.toISOString().slice(0, 10), "2027-02-28");
});

// ------------------------------------------------------- forma pagamento
function clienteFormas(formas) {
  return { formaPagamento: { findMany: async () => formas } };
}

test("forma de pagamento valida contra cadastradas e grava o nome canônico", async () => {
  const cliente = clienteFormas([
    { id: "f1", nome: "Pix", tipo: "PIX" },
    { id: "f2", nome: "Cartão de crédito", tipo: "CARTAO_CREDITO" },
  ]);
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "pix")).nome, "Pix");
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "CARTAO_CREDITO")).nome, "Cartão de crédito");
  assert.equal((await validarFormaPagamentoCadastrada(cliente, "cartao de credito")).nome, "Cartão de crédito");
  await assert.rejects(
    validarFormaPagamentoCadastrada(cliente, "Permuta"),
    (erro) => erro.codigo === "FORMA_PAGAMENTO_NAO_CADASTRADA",
  );
  assert.equal(await validarFormaPagamentoCadastrada(cliente, ""), null);
  // Sem cadastro, só tipos conhecidos (texto livre continua recusado).
  assert.equal((await validarFormaPagamentoCadastrada(clienteFormas([]), "PIX")).nome, "Pix");
  await assert.rejects(validarFormaPagamentoCadastrada(clienteFormas([]), "Permuta"));
  assert.equal(formaPagamentoParaEnum("Cartão de crédito"), "CARTAO_CREDITO");
  assert.equal(formaPagamentoParaEnum("Pix"), "PIX");
});

// ------------------------------------------------------------ profissionais
test("profissionais só da área ativa: ADMIN sem a área não entra (varredura 5)", async () => {
  let whereCapturado;
  const cliente = {
    usuario: {
      findMany: async ({ where }) => {
        whereCapturado = where;
        return [
          { id: "prof-1", nome: "Marcella", perfil: "PROFISSIONAL", profissao: "DENTISTA", ativo: true, areasPermitidas: ["ODONTOLOGIA"] },
        ];
      },
    },
  };
  const lista = await listarProfissionaisClinica(cliente, {
    areaSistema: "ODONTOLOGIA",
    usuarioLogado: { id: "admin-1", nome: "Diego", perfil: "ADMIN" },
  });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].id, "prof-1");
  assert.equal(lista[0].usuarioLogado, false);
  assert.match(JSON.stringify(whereCapturado), /areasPermitidas/);
});

test("profissional padrão do orçamento nunca é conta administrativa/demo", async () => {
  const clienteDemo = {
    usuario: {
      findFirst: async ({ where }) => ({ id: where.id, nome: "demo", perfil: "ADMIN", profissao: "OUTRO", ativo: true, areasPermitidas: ["ODONTOLOGIA"] }),
    },
  };
  assert.equal(await validarProfissionalOrcamento(clienteDemo, null, {
    areaSistema: "ODONTOLOGIA",
    usuarioLogado: { id: "admin-1", nome: "demo", perfil: "ADMIN" },
  }), null);

  const clienteClinico = {
    usuario: {
      findFirst: async ({ where }) => ({ id: where.id, nome: "Marcella", perfil: "PROFISSIONAL", profissao: "DENTISTA", ativo: true, areasPermitidas: ["ODONTOLOGIA"] }),
    },
  };
  // Varredura 6: nem o logado clínico é presumido como profissional
  // do orçamento — sem responsável/agendamento, fica vazio p/ escolha.
  const profissional = await validarProfissionalOrcamento(clienteClinico, null, {
    areaSistema: "ODONTOLOGIA",
    usuarioLogado: { id: "prof-1", nome: "Marcella", perfil: "PROFISSIONAL" },
  });
  assert.equal(profissional, null);
});

// ------------------------------------------------- aprovação sem duplicar
function cenarioAprovacao() {
  const estado = {
    orcamento: {
      id: "orc-1",
      pacienteId: "pac-1",
      areaSistema: "ODONTOLOGIA",
      status: "RASCUNHO",
      titulo: "Plano de tratamento",
      desconto: D(0),
      acrescimo: D(0),
      parcelas: 2,
      formaPagamento: "Pix",
      primeiroVencimento: null,
      profissionalId: null,
      profissionalNome: null,
      aprovadoEm: null,
      itens: [
        { id: "i1", ordem: 1, procedimentoId: "proc-1", procedimento: "Implante", quantidade: D(1), valorUnitario: D(1000) },
      ],
      paciente: { id: "pac-1", nome: "Paciente Teste" },
    },
    contas: [],
    parcelas: [],
    sequencia: 0,
  };
  const cliente = {
    formaPagamento: { findMany: async () => [{ id: "f1", nome: "Pix", tipo: "PIX" }] },
    orcamento: {
      findUnique: async () => estado.orcamento,
      update: async ({ data }) => Object.assign(estado.orcamento, data),
    },
    contaReceber: {
      findFirst: async ({ where }) => {
        const conta = estado.contas.find((item) => item.orcamentoId === where.orcamentoId);
        if (!conta) return null;
        return {
          ...conta,
          parcelas: estado.parcelas.filter((p) => p.contaReceberId === conta.id),
          pagamentos: conta.pagamentos || [],
        };
      },
      create: async ({ data }) => {
        const { parcelas, ...dadosConta } = data;
        const conta = { id: `conta-${++estado.sequencia}`, pagamentos: [], ...dadosConta };
        estado.contas.push(conta);
        for (const parcela of parcelas.create) {
          estado.parcelas.push({ id: `parc-${++estado.sequencia}`, contaReceberId: conta.id, ...parcela });
        }
        return { ...conta, parcelas: estado.parcelas.filter((p) => p.contaReceberId === conta.id), pagamentos: [] };
      },
      update: async ({ where, data }) => {
        const conta = estado.contas.find((item) => item.id === where.id);
        Object.assign(conta, data);
        return {
          ...conta,
          parcelas: estado.parcelas.filter((p) => p.contaReceberId === conta.id),
          pagamentos: conta.pagamentos || [],
        };
      },
    },
    parcelaReceber: {
      deleteMany: async ({ where }) => {
        estado.parcelas = estado.parcelas.filter((p) => p.contaReceberId !== where.contaReceberId);
      },
      createMany: async ({ data }) => {
        for (const parcela of data) estado.parcelas.push({ id: `parc-${++estado.sequencia}`, ...parcela });
      },
    },
  };
  return { estado, cliente };
}

test("aprovar orçamento odonto gera conta sincronizada e reaprovar não duplica", async () => {
  const { estado, cliente } = cenarioAprovacao();
  const usuario = { id: "admin-1", nome: "Diego", perfil: "ADMIN" };

  const primeira = await aprovarOrcamentoUnificado({
    cliente, orcamentoId: "orc-1", usuario,
    dados: { primeiroVencimento: "2027-01-10" },
  });
  assert.equal(primeira.contaCriada, true);
  assert.equal(Number(primeira.conta.valorTotal), 1000);
  assert.equal(primeira.conta.formaPagamento, "Pix");
  assert.equal(primeira.conta.parcelas.length, 2);
  assert.equal(primeira.conta.parcelas[0].vencimento.toISOString().slice(0, 10), "2027-01-10");
  assert.equal(estado.orcamento.status, "APROVADO");
  assert.equal(estado.orcamento.profissionalId, null); // aprovador não vira profissional (varredura 6)

  // Reaprovação idêntica: nada muda, nenhuma conta nova.
  const segunda = await aprovarOrcamentoUnificado({
    cliente, orcamentoId: "orc-1", usuario,
    dados: { primeiroVencimento: "2027-01-10" },
  });
  assert.equal(segunda.idempotente, true);
  assert.equal(estado.contas.length, 1);

  // Edição manual na reaprovação vale e sincroniza a mesma conta.
  const terceira = await aprovarOrcamentoUnificado({
    cliente, orcamentoId: "orc-1", usuario,
    dados: { valorTotal: 900, numeroParcelas: 3, primeiroVencimento: "2027-02-15" },
  });
  assert.equal(terceira.contaSincronizada, true);
  assert.equal(estado.contas.length, 1);
  assert.equal(Number(terceira.conta.valorTotal), 900);
  assert.equal(terceira.conta.parcelas.length, 3);
  assert.equal(terceira.conta.parcelas[0].vencimento.toISOString().slice(0, 10), "2027-02-15");
  assert.equal(estado.orcamento.parcelas, 3);
});

test("reaprovar com pagamento registrado não reescreve valor/parcelas", async () => {
  const { estado, cliente } = cenarioAprovacao();
  const usuario = { id: "admin-1", nome: "Diego", perfil: "ADMIN" };
  await aprovarOrcamentoUnificado({ cliente, orcamentoId: "orc-1", usuario, dados: {} });
  estado.contas[0].pagamentos = [{ id: "pag-1", estornado: false, valor: D(500) }];
  await assert.rejects(
    aprovarOrcamentoUnificado({
      cliente, orcamentoId: "orc-1", usuario, dados: { valorTotal: 800 },
    }),
    (erro) => erro.codigo === "CONTA_APROVACAO_COM_PAGAMENTO",
  );
  assert.equal(estado.contas.length, 1);
});

// ------------------------------------------------------------- plano legado
test("plano legado é mapeado para o formato unificado sem perder itens", () => {
  const mapeado = mapearPlanoLegado({
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    dataPlano: new Date("2026-12-12T12:00:00.000Z"),
    validadeAte: null,
    status: "APROVADO",
    titulo: "Plano legado",
    desconto: D(0),
    acrescimo: D(0),
    valorTotal: D(1500),
    profissionalResponsavelId: "prof-1",
    profissionalResponsavel: { nome: "Marcella" },
    aprovadoEm: null,
    observacoes: null,
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
    itens: [{
      id: "item-1", ordem: 1, procedimentoId: "proc-1", procedimentoNome: "Coroa",
      descricao: null, quantidade: D(1), valorUnitario: D(1500), status: "PLANEJADO",
      procedimento: { duracaoMinutos: 60 },
    }],
    contaReceberUnificada: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  assert.equal(mapeado.origem, "PLANO_ODONTOLOGICO_LEGADO");
  assert.equal(mapeado.total, 1500);
  assert.equal(mapeado.itens[0].procedimento, "Coroa");
  assert.equal(mapeado.itens[0].duracaoMinutos, 60);
  assert.equal(mapeado.profissionalNome, "Marcella");
});

// ------------------------------------------- baixa: pontos + outra área
function cenarioConsumo() {
  const estado = { consumos: [], vinculos: [], chamadas: [], transferencias: [], estornos: [] };
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async ({ where }) => {
        const consumo = estado.consumos.find(
          (item) => item.areaSistema === where.areaSistema
            && item.origemTipo === where.origemTipo
            && item.origemRegistroId === where.origemRegistroId,
        );
        if (!consumo) return null;
        return {
          ...consumo,
          construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId:
            estado.vinculos.map((vinculo) => ({
              ...vinculo,
              movimentacaoEstoque: {
                id: vinculo.movimentacaoEstoqueId,
                produtoId: vinculo.produtoId,
                tipoMovimentacao: vinculo.tipoMovimentacao,
                areaSistema: vinculo.areaSistema,
              },
            })),
        };
      },
      create: async ({ data }) => {
        const item = { id: `c${estado.consumos.length + 1}`, ...data };
        estado.consumos.push(item);
        return item;
      },
      update: async ({ where, data }) => Object.assign(
        estado.consumos.find((item) => item.id === where.id),
        data,
      ),
    },
    procedimento: {
      findFirst: async ({ where }) => ({
        id: where.id,
        nome: "Harmonização facial",
        construtorIaProcedimentoInsumoProcedimentoId: [
          { produtoId: "toxina", quantidadePrevista: D("1.000"), produto: { nome: "Toxina" } },
        ],
      }),
    },
    produtoEstoque: {
      // Saldo só na Odontologia; Harmonização (área do atendimento) zerada.
      findFirst: async ({ where }) => ({
        saldoAtual: where.areaSistema === "ODONTOLOGIA" ? D("10.000") : D("0.000"),
      }),
    },
    consumoEstoqueProcedimentoMovimentacao: {
      create: async ({ data }) => {
        const tipoMovimentacao = data.movimentacaoEstoqueId === "t-saida"
          ? "TRANSFERENCIA_SAIDA"
          : data.movimentacaoEstoqueId === "t-entrada"
            ? "TRANSFERENCIA_ENTRADA"
            : "CONSUMO";
        estado.vinculos.push({ ...data, produtoId: "toxina", tipoMovimentacao });
        return data;
      },
    },
  };
  const registrarConsumo = async ({ entrada, areaSistema }) => {
    estado.chamadas.push({
      produtoId: entrada.produtoId,
      quantidade: entrada.quantidade.toFixed(3),
      areaSistema,
      tipo: "CONSUMO",
    });
    return { movimentacao: { id: `m${estado.chamadas.length}`, areaSistema } };
  };
  const transferirEstoque = async ({ entrada }) => {
    estado.transferencias.push({
      produtoId: entrada.produtoId,
      quantidade: entrada.quantidade.toFixed(3),
      areaOrigem: entrada.areaOrigem,
      areaDestino: entrada.areaDestino,
      tipo: "TRANSFERENCIA_SAIDA",
    });
    estado.transferencias.push({ produtoId: entrada.produtoId, tipo: "TRANSFERENCIA_ENTRADA" });
    return {
      movimentacaoSaida: { id: "t-saida", areaSistema: entrada.areaOrigem },
      movimentacaoEntrada: { id: "t-entrada", areaSistema: entrada.areaDestino },
    };
  };
  const estornarMovimentacao = async ({ entrada, areaSistema }) => {
    estado.estornos.push([entrada.movimentacaoId, areaSistema]);
    return { movimentacao: { id: `e-${entrada.movimentacaoId}` } };
  };
  return { estado, cliente, registrarConsumo, transferirEstoque, estornarMovimentacao };
}

test("pontos de aplicação somam na baixa e saldo da outra área é transferido", async () => {
  const fake = cenarioConsumo();
  const resultado = await consumirEstoqueDoProcedimento({
    cliente: fake.cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1", nome: "Marcella" },
    procedimentoId: "proc-harm",
    quantidadeRealizada: 1,
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "ev-1",
    pacienteId: "pac-1",
    pacienteNome: "Paciente Teste",
    // Pontos: 2 + 3 unidades de toxina além da ficha (1) = 6 no total.
    consumosExtras: [{ produtoId: "toxina", produtoNome: "Toxina", quantidade: D("5.000") }],
    registrarConsumo: fake.registrarConsumo,
    transferirEstoque: fake.transferirEstoque,
  });
  assert.equal(resultado.idempotente, false);
  assert.deepEqual(fake.estado.chamadas.map((c) => [c.produtoId, c.quantidade, c.areaSistema]),
    [["toxina", "6.000", "HARMONIZACAO"]]);
  assert.equal(resultado.transferencias.length, 1);
  assert.equal(resultado.transferencias[0].quantidade, "6.000");
  assert.equal(resultado.transferencias[0].areaOrigem, "ODONTOLOGIA");
  assert.deepEqual(resultado.pendencias, []);

  // Estorno desfaz consumo, entrada e saída da transferência, nessa ordem.
  const estorno = await estornarEstoqueDoProcedimento({
    cliente: fake.cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1" },
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "ev-1",
    estornarMovimentacao: fake.estornarMovimentacao,
  });
  assert.equal(estorno.idempotente, false);
  assert.deepEqual(fake.estado.estornos.map(([id]) => id), ["m1", "t-entrada", "t-saida"]);
  assert.deepEqual(fake.estado.estornos.map(([, area]) => area),
    ["HARMONIZACAO", "HARMONIZACAO", "ODONTOLOGIA"]);
});
