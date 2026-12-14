// Varredura 7 — baixa automática, produção Odonto/Harmonização,
// conflito de agenda, separação de áreas, contadores e auditoria.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Prisma } from "@prisma/client";

import { consumirEstoqueDoProcedimento } from "../src/services/consumo-procedimento.service.js";
import {
  registrarFinanceiroEProducaoEvolucao,
  registrarProducaoOdontologiaPlanoItem,
} from "../src/services/producao-profissional.service.js";
import { sugerirHorariosLivres } from "../src/services/agenda-conflito.service.js";
import {
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
} from "../src/lib/escopo-area.js";
import {
  comFlagsProfissional,
  escolherProfissionalPadrao,
} from "../src/lib/profissionais-area.js";
import {
  confirmacaoSemMensagem,
  resumirConfirmacoes,
} from "../src/services/whatsapp.service.js";
import {
  identificarRotaAuditoria,
} from "../src/middlewares/auditoria-geral.middleware.js";
import { modulosFiltroAuditoria } from "../src/controllers/auditoria.controller.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

function cenarioConsumo(areaSistema) {
  const estado = { consumos: [], chamadas: [] };
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async ({ where }) =>
        estado.consumos.find(
          (c) =>
            c.areaSistema === where.areaSistema &&
            c.origemTipo === where.origemTipo &&
            c.origemRegistroId === where.origemRegistroId,
        ) || null,
      create: async ({ data }) => {
        const item = { id: `c${estado.consumos.length + 1}`, ...data };
        estado.consumos.push(item);
        return item;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.consumos.find((c) => c.id === where.id), data),
    },
    procedimento: {
      findFirst: async ({ where }) =>
        where.areaSistema === areaSistema
          ? {
              id: where.id,
              nome: "Procedimento",
              construtorIaProcedimentoInsumoProcedimentoId: [
                {
                  produtoId: "prod-1",
                  quantidadePrevista: new Prisma.Decimal("1.000"),
                  produto: { nome: "Produto" },
                },
              ],
            }
          : null,
    },
    consumoEstoqueProcedimentoMovimentacao: {
      create: async ({ data }) => data,
    },
    produtoEstoque: {
      findFirst: async () => ({ saldoAtual: new Prisma.Decimal("10.000") }),
    },
  };
  const registrarConsumo = async ({ entrada }) => {
    estado.chamadas.push({
      produtoId: entrada.produtoId,
      quantidade: entrada.quantidade.toFixed(3),
    });
    return { movimentacao: { id: `m${estado.chamadas.length}` } };
  };
  return { estado, cliente, registrarConsumo };
}

test("baixa: evolução Odonto e Harmonização, pontos, lançamento novo baixa", async () => {
  for (const areaSistema of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const fake = cenarioConsumo(areaSistema);
    const base = {
      cliente: fake.cliente,
      areaSistema,
      usuario: { id: "u1" },
      procedimentoId: "proc-1",
      pacienteId: "pac-1",
      registrarConsumo: fake.registrarConsumo,
    };
    const primeira = await consumirEstoqueDoProcedimento({
      ...base,
      origemTipo: `${areaSistema}_EVOLUCAO`,
      origemRegistroId: "ev-1",
      // Pontos de aplicação somam no mesmo produto.
      consumosExtras:
        areaSistema === "HARMONIZACAO"
          ? [{ produtoId: "prod-1", produtoNome: "Produto", quantidade: "0.500" }]
          : [],
    });
    assert.equal(primeira.idempotente, false);
    assert.equal(
      fake.estado.chamadas[0].quantidade,
      areaSistema === "HARMONIZACAO" ? "1.500" : "1.000",
    );
    // Mesmo lançamento repetido: não baixa 2x.
    const repetida = await consumirEstoqueDoProcedimento({
      ...base,
      origemTipo: `${areaSistema}_EVOLUCAO`,
      origemRegistroId: "ev-1",
    });
    assert.equal(repetida.idempotente, true);
    // Lançamento novo mesmo paciente/procedimento/dia: baixa.
    const nova = await consumirEstoqueDoProcedimento({
      ...base,
      origemTipo: `${areaSistema}_EVOLUCAO`,
      origemRegistroId: "ev-2",
    });
    assert.equal(nova.idempotente, false);
    assert.equal(fake.estado.consumos.length, 2);
  }
});

test("baixa: saldo insuficiente parcial+pendência sem travar; estornado relança", async () => {
  const fake = cenarioConsumo("HARMONIZACAO");
  fake.cliente.produtoEstoque.findFirst = async () => ({
    saldoAtual: new Prisma.Decimal("0.400"),
  });
  const registrarComSaldo = async (contexto) => {
    if (contexto.entrada.quantidade.greaterThan("0.400")) {
      const erro = new Error("Estoque insuficiente.");
      erro.codigo = "estoque_insuficiente";
      throw erro;
    }
    return fake.registrarConsumo(contexto);
  };
  const resultado = await consumirEstoqueDoProcedimento({
    cliente: fake.cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1" },
    procedimentoId: "proc-1",
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "ev-1",
    pacienteId: "pac-1",
    registrarConsumo: registrarComSaldo,
  });
  assert.equal(resultado.pendencias.length, 1);
  assert.equal(resultado.pendencias[0].quantidadeBaixada, "0.400");
  assert.equal(resultado.pendencias[0].quantidadeFaltante, "0.600");

  // Cancelamento (estorno) + relançamento do mesmo registro baixa de novo.
  fake.estado.consumos[0].estornadoEm = new Date();
  fake.cliente.produtoEstoque.findFirst = async () => ({
    saldoAtual: new Prisma.Decimal("10.000"),
  });
  const relancada = await consumirEstoqueDoProcedimento({
    cliente: fake.cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1" },
    procedimentoId: "proc-1",
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "ev-1",
    pacienteId: "pac-1",
    registrarConsumo: fake.registrarConsumo,
  });
  assert.equal(relancada.idempotente, false);
  assert.equal(fake.estado.consumos.length, 1);
  assert.equal(fake.estado.consumos[0].estornadoEm, null);
});

function cenarioProducaoEvolucao() {
  const estado = { producoes: [], contas: [] };
  const cliente = {
    producaoProfissional: {
      findUnique: async ({ where }) =>
        estado.producoes.find(
          (p) =>
            p.origem === where.origem_origemRegistroId.origem &&
            p.origemRegistroId === where.origem_origemRegistroId.origemRegistroId,
        ) || null,
      findMany: async () => [],
      create: async ({ data }) => {
        const item = { id: `prod-${estado.producoes.length + 1}`, ...data };
        estado.producoes.push(item);
        return item;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.producoes.find((p) => p.id === where.id), data),
    },
    procedimento: {
      findFirst: async ({ where }) => ({
        id: "proc-1",
        nome: "Procedimento",
        areaSistema: where.areaSistema,
        valorPadrao: new Prisma.Decimal(800),
        tipoRepasseProfissional: "PERCENTUAL",
        percentualRepasseProfissional: new Prisma.Decimal(30),
        valorFixoRepasseProfissional: null,
        baseCalculoRepasseProfissional: "VALOR_COBRADO",
      }),
    },
    usuario: {
      findFirst: async () => ({ id: "prof-1", nome: "Profissional" }),
    },
    orcamento: { findMany: async () => [] },
    contaReceber: {
      create: async ({ data }) => {
        const item = { id: `conta-${estado.contas.length + 1}`, ...data };
        estado.contas.push(item);
        return item;
      },
      findMany: async () => [],
    },
  };
  return { estado, cliente };
}

test("produção via evolução nas duas áreas: uma vez, área isolada, repasse 30%", async () => {
  for (const areaSistema of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const fake = cenarioProducaoEvolucao();
    const entrada = {
      cliente: fake.cliente,
      evolucao: {
        id: "ev-1",
        procedimentoId: "proc-1",
        pacienteId: "pac-1",
        paciente: { nome: "Paciente" },
        quantidadeRealizada: 1,
      },
      profissional: { id: "prof-1", nome: "Profissional" },
      areaSistema,
    };
    const primeira = await registrarFinanceiroEProducaoEvolucao(entrada);
    const segunda = await registrarFinanceiroEProducaoEvolucao(entrada);
    assert.equal(primeira.id, segunda.id);
    assert.equal(fake.estado.producoes.length, 1);
    assert.equal(fake.estado.contas.length, 1);
    assert.equal(primeira.areaSistema, areaSistema);
    assert.equal(primeira.origem, `${areaSistema}_EVOLUCAO`);
    assert.equal(Number(primeira.valorRepasse), 240);
    assert.equal(fake.estado.contas[0].areaSistema, areaSistema);
  }
});

test("produção Odonto só ao concluir item; fechamento não cria antes", async () => {
  const fechamento = await ler(
    "../src/services/fechamento-financeiro-procedimento.service.js",
  );
  assert.match(fechamento, /itemConcluido = itemAtual\.status === "CONCLUIDO"/);
  assert.match(fechamento, /if \(!producao && itemConcluido\)/);
  assert.match(fechamento, /producaoPendenteConclusao/);
  assert.match(fechamento, /formaPagamentoNomeFechamento/);

  // Item não concluído: registrar produção devolve null.
  const cliente = {
    planoTratamentoOdontologicoItem: {
      findFirst: async () => ({
        id: "item-1",
        status: "PLANEJADO",
        procedimentoId: "proc-1",
        procedimentoNome: "Restauração",
        quantidade: 1,
        valorUnitario: 400,
        valorTotal: 400,
        contaReceber: null,
        procedimento: null,
        plano: {
          id: "plano-1",
          profissionalResponsavelId: "prof-1",
          profissionalResponsavel: {
            id: "prof-1",
            nome: "Dra. Teste",
            perfil: "PROFISSIONAL",
            ativo: true,
          },
          prontuario: { paciente: { id: "pac-1", nome: "Paciente" } },
        },
      }),
    },
  };
  const producao = await registrarProducaoOdontologiaPlanoItem({
    cliente,
    pacienteId: "pac-1",
    planoId: "plano-1",
    itemId: "item-1",
  });
  assert.equal(producao, null);
});

test("agenda: horários livres só disputam profissional escolhido/geral", async () => {
  const controller = await ler("../src/controllers/agenda.controller.js");
  assert.match(controller, /whereBloqueio\.OR = profissionalId/);
  assert.match(controller, /profissionalNome: profissionalConflitante/);
  assert.match(controller, /profissionalNome: profissionalBloqueio/);
  // Sugestão livre não cai dentro do ocupado do profissional.
  const inicio = new Date("2026-12-14T13:00:00Z"); // 10:00 SP
  const fim = new Date("2026-12-14T14:00:00Z");
  const sugestoes = sugerirHorariosLivres({
    inicio,
    fim,
    ocupados: [{ inicio, fim }],
  });
  assert.ok(sugestoes.length > 0);
  for (const sugestao of sugestoes) {
    assert.ok(sugestao.fim <= inicio || sugestao.inicio >= fim);
  }
});

test("separação: ácido fora Odonto, anestésico fora Harmonização, Ambas selado", () => {
  assert.equal(
    registroLegadoDeOutraArea(
      { nome: "Ácido hialurônico 1ml", areaSistema: null },
      "ODONTOLOGIA",
    ),
    true,
  );
  assert.equal(
    registroLegadoDeOutraArea(
      { nome: "Anestésico lidocaína", areaSistema: null },
      "HARMONIZACAO",
    ),
    true,
  );
  assert.equal(
    registroLegadoDeOutraArea(
      { nome: "Anestésico tópico", areaSistema: null },
      "HARMONIZACAO",
    ),
    false,
  );
  assert.equal(inferirAreaInequivocaPorTexto("Luvas descartáveis"), null);
});

test("profissionais: demo/OUTRO nunca padrão, flags na listagem", () => {
  const demo = {
    id: "demo",
    nome: "Demo Clínica",
    email: "demo@clinica.test",
    perfil: "ADMIN",
    profissao: "OUTRO",
    ativo: true,
    areasPermitidas: ["ODONTOLOGIA"],
  };
  const real = {
    id: "prof-1",
    nome: "Dra. Real",
    perfil: "PROFISSIONAL",
    profissao: "DENTISTA",
    ativo: true,
    areasPermitidas: ["ODONTOLOGIA"],
  };
  assert.equal(
    escolherProfissionalPadrao({
      areaSistema: "ODONTOLOGIA",
      responsavelPaciente: demo,
      usuarioLogado: demo,
    }),
    null,
  );
  assert.equal(comFlagsProfissional(demo, "ODONTOLOGIA").podeSerPadrao, false);
  assert.equal(comFlagsProfissional(demo, "ODONTOLOGIA").ehDemo, true);
  assert.equal(comFlagsProfissional(real, "ODONTOLOGIA").podeSerPadrao, true);
});

test("contadores: confirmações sem mensagem e definições expostas", async () => {
  const confirmacoes = [
    { statusConfirmacao: "pendente" },
    { statusConfirmacao: "enviado" },
    { statusConfirmacao: "confirmado" },
    { statusConfirmacao: "cancelado" },
    { statusConfirmacao: "encerrado" },
  ];
  const resumo = resumirConfirmacoes(confirmacoes);
  assert.equal(resumo.semMensagem, 1);
  assert.equal(resumo.total, 5);
  assert.equal(confirmacaoSemMensagem({ status: "AGENDADO" }, []), true);
  assert.equal(confirmacaoSemMensagem({ status: "ATENDIDO" }, []), false);
  assert.equal(confirmacaoSemMensagem({ status: "CANCELADO" }, []), false);
  assert.equal(
    confirmacaoSemMensagem(
      { status: "AGENDADO", confirmacaoEnviadaEm: new Date() },
      [],
    ),
    false,
  );

  const producao = await ler(
    "../src/services/consulta-producao-profissional.service.js",
  );
  assert.match(producao, /emFechamento: \{/);
  assert.match(producao, /330\+400=730/);
  const laboratorio = await ler(
    "../src/controllers/laboratorio-protese.controller.js",
  );
  assert.match(laboratorio, /aguardando,/);
  assert.match(laboratorio, /definicaoAguardando/);
  const dashboard = await ler(
    "../src/controllers/dashboard-pacientes.controller.js",
  );
  assert.match(dashboard, /pacientesNaListaSemFiltro/);
});

test("auditoria: módulo específico e filtro pai inclui específicos", () => {
  assert.equal(identificarRotaAuditoria("/api/recibos/manual").modulo, "RECIBOS");
  assert.equal(
    identificarRotaAuditoria("/api/formas-pagamento/123").modulo,
    "FORMAS_PAGAMENTO",
  );
  assert.ok(modulosFiltroAuditoria("FINANCEIRO").includes("RECIBOS"));
  assert.deepEqual(modulosFiltroAuditoria("RECIBOS"), ["RECIBOS"]);
});
