// Varredura 18 — parte 1/backend (escopo congelado, lista fechada).
// 1) Cortesia concluída exibia produção "Cancelado" (valor 0, sem
//    conta, repasse 0 corretos): status terminal próprio CORTESIA,
//    distinto do cancelamento real, em todos os caminhos/áreas.
// 2) PDF de recibo emitido bloqueado por profissional sem
//    acesso/incompleto: recibo emitido sempre gera PDF com os
//    dados existentes (clínica/profissional), omitindo o que falta.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { resumirTotaisProducao } from "../src/services/consulta-producao-profissional.service.js";
import { agregarProducoesRelatorio } from "../src/services/relatorios-producao-repasses.service.js";
import { motivoExclusaoRepasse } from "../src/services/fechamento-repasse-profissional.service.js";
import { reverterProducoesVinculadas } from "../src/services/gestao-repasse-profissional.service.js";
import {
  cancelarFinanceiroEProducaoEvolucao,
  cancelarFinanceiroEProducaoItemPlano,
  preverCancelamentoEvolucao,
} from "../src/services/producao-profissional.service.js";
import {
  avaliarCadastroProfissionalRecibo,
  montarHtmlRecibo,
} from "../src/services/recibos-documentos.service.js";
import { montarDescricaoAuditoriaGeral } from "../src/middlewares/auditoria-geral.middleware.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

// Cenário conferido à mão: 450/180 válido + cortesia (tabela 500,
// cobrado/repasse 0) + cancelada real 700/960.
function cenario() {
  const base = {
    profissionalId: "prof-1",
    profissionalNome: "Dra. Teste",
    procedimentoId: "proc-1",
    procedimentoNome: "Clareamento",
  };
  return [
    {
      ...base, statusRepasse: "LIBERADO", valorTabela: 500,
      valorCobrado: 450, valorBaseRepasse: 450, valorRepasse: 180,
      valorCustosProfissionais: 0, valorRepasseLiquido: 180,
    },
    {
      ...base, statusRepasse: "CORTESIA", valorTabela: 500,
      valorCobrado: 0, valorBaseRepasse: 0, valorRepasse: 0,
      valorCustosProfissionais: 30, valorRepasseLiquido: 0,
    },
    {
      ...base, statusRepasse: "CANCELADO", valorTabela: 770,
      valorCobrado: 700, valorBaseRepasse: 700, valorRepasse: 960,
      valorCustosProfissionais: 60, valorRepasseLiquido: 900,
    },
  ];
}

test("totais: cortesia conta na quantidade, fora do dinheiro, separada de cancelada", () => {
  const resumo = resumirTotaisProducao(cenario());
  assert.equal(resumo.quantidadeRegistros, 3);
  assert.equal(resumo.quantidade, 2, "450 válido + cortesia concluída");
  assert.equal(resumo.valorCobrado, 450);
  assert.equal(resumo.valorRepasse, 180);
  assert.equal(resumo.valorRepasseLiquido, 180);
  assert.equal(resumo.valorCustosProfissionais, 0, "custo da cortesia fora do dinheiro");
  assert.deepEqual(resumo.cortesias, {
    quantidade: 1, valorTabela: 500, valorCobrado: 0, valorRepasse: 0,
    valorCustosProfissionais: 30, valorRepasseLiquido: 0,
  });
  assert.equal(resumo.cancelados.quantidade, 1);
  assert.equal(resumo.cancelados.valorCobrado, 700);
  assert.match(resumo.definicaoTotais, /cortesias/);
});

test("relatório: mesma regra — quantidade com cortesia, dinheiro sem, buckets separados", () => {
  const { total, porStatus, porProfissional, porProcedimento } =
    agregarProducoesRelatorio(cenario());
  assert.equal(total.quantidade, 2);
  assert.equal(total.valorCobradoCentavos, 45000);
  assert.equal(total.valorRepasseCentavos, 18000);
  assert.equal(porStatus.CORTESIA.quantidade, 1);
  assert.equal(porStatus.CORTESIA.valorRepasseCentavos, 0);
  assert.equal(porStatus.CANCELADO.quantidade, 1);
  const profissional = porProfissional.get("prof-1");
  assert.equal(profissional.quantidade, 2);
  assert.equal(profissional.cortesias.quantidade, 1);
  assert.equal(profissional.cancelados.quantidade, 1);
  assert.equal(profissional.status.CORTESIA, 1);
  assert.equal(porProcedimento.get("proc-1").cortesias.quantidade, 1);
});

test("fechamento de repasse: cortesia excluída com motivo próprio, nunca elegível", () => {
  const periodo = { inicio: new Date("2026-12-01"), fim: new Date("2026-12-31") };
  const cortesia = motivoExclusaoRepasse(
    { statusRepasse: "CORTESIA", liberadoEm: new Date(), contaReceber: null },
    periodo,
  );
  assert.equal(cortesia.codigo, "CORTESIA");
  assert.match(cortesia.motivo, /não gera repasse/);
  assert.equal(
    motivoExclusaoRepasse({ statusRepasse: "CANCELADO" }, periodo).codigo,
    "CANCELADO",
  );
});

function clienteReversao(producoes) {
  return {
    producaoProfissional: {
      update: async ({ where, data }) => {
        const producao = producoes.find((item) => item.id === where.id);
        return Object.assign(producao, data);
      },
    },
  };
}

test("aprovação cortesia converte produção 450/180 para CORTESIA zerada, anteriores no snapshot", async () => {
  const producao = {
    id: "prod-1", statusRepasse: "LIBERADO", contaReceberId: null,
    valorCobrado: 450, valorBaseRepasse: 450, valorRepasse: 180,
    valorRepasseLiquido: 180, dadosSnapshot: { orcamentoId: "orc-1" },
  };
  const resultado = await reverterProducoesVinculadas(
    clienteReversao([producao]), [producao],
    {
      destinoCortesia: true,
      motivo: "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse.",
    },
  );
  assert.equal(resultado.quantidade, 1);
  assert.equal(resultado.valorProducao, 450, "auditoria nomeia o valor revertido");
  assert.equal(resultado.valorRepasse, 180);
  assert.equal(resultado.statusDestino, "CORTESIA");
  assert.equal(producao.statusRepasse, "CORTESIA");
  assert.equal(producao.canceladoEm, null);
  assert.equal(producao.valorCobrado, 0);
  assert.equal(producao.valorRepasse, 0);
  assert.equal(producao.valorRepasseLiquido, 0);
  assert.equal(producao.dadosSnapshot.cortesia, true);
  assert.equal(producao.dadosSnapshot.cortesiaConversao.valorCobradoAnterior, 450);
  assert.equal(producao.dadosSnapshot.cortesiaConversao.valorRepasseAnterior, 180);

  // Idempotente: cortesia não vira cancelada numa reversão de conta.
  const deNovo = await reverterProducoesVinculadas(
    clienteReversao([producao]), [producao], { motivo: "cancelar conta" },
  );
  assert.equal(deNovo.quantidade, 0);
  assert.equal(producao.statusRepasse, "CORTESIA");
});

test("cancelamento real continua CANCELADO preservando valores históricos", async () => {
  const producao = {
    id: "prod-2", statusRepasse: "PREVISTO", contaReceberId: "conta-1",
    valorCobrado: 450, valorRepasse: 180, valorRepasseLiquido: 180,
    dadosSnapshot: {},
  };
  const resultado = await reverterProducoesVinculadas(
    clienteReversao([producao]), [producao],
    { motivo: "Produção/repasse cancelados pelo cancelamento da conta." },
  );
  assert.equal(resultado.statusDestino, "CANCELADO");
  assert.equal(producao.statusRepasse, "CANCELADO");
  assert.ok(producao.canceladoEm);
  assert.equal(producao.valorCobrado, 450);
  assert.equal(producao.valorRepasse, 180);
});

test("auditoria da conversão nomeia cortesia e valores, sem dizer cancelado", () => {
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/orcamentos/orc-1/aprovar",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoRequisicao: {},
    corpoResposta: {
      cortesia: true,
      producoesRevertidasCortesia: {
        quantidade: 1, valorProducao: 450, valorRepasse: 180,
        destinoCortesia: true, statusDestino: "CORTESIA",
      },
    },
  });
  assert.match(montada.descricao, /Produção concluída como cortesia/);
  assert.match(montada.descricao, /450,00/);
  assert.match(montada.descricao, /180,00/);
  assert.doesNotMatch(montada.descricao, /cancelado\(s\)/);
});

function clienteCancelamentoCortesia() {
  const producao = {
    id: "prod-cortesia", statusRepasse: "CORTESIA", contaReceberId: null,
    contaReceber: null, valorCobrado: 0, valorTabela: 500,
    valorRepasse: 0, valorRepasseLiquido: 0,
    dadosSnapshot: { cortesia: true },
  };
  const cliente = {
    producaoProfissional: {
      findUnique: async () => producao,
      update: async ({ data }) => Object.assign(producao, data),
    },
    contaReceber: { findFirst: async () => null, findMany: async () => [] },
    parcelaReceber: { updateMany: async () => ({ count: 0 }) },
    procedimento: { findFirst: async () => null },
    consumoEstoqueProcedimento: { findFirst: async () => null },
  };
  return { producao, cliente };
}

for (const areaSistema of ["HARMONIZACAO", "ODONTOLOGIA"]) {
  test(`cancelar evolução cortesia ${areaSistema}: prévia permite e vira CANCELADO real`, async () => {
    const { producao, cliente } = clienteCancelamentoCortesia();
    const evolucao = { id: "evo-1", pacienteId: "pac-1", procedimentoId: null };
    const previa = await preverCancelamentoEvolucao({
      cliente, evolucao, areaSistema,
    });
    assert.equal(previa.podeCancelar, true);
    assert.equal(previa.producao.statusRepasse, "CORTESIA");
    assert.equal(previa.producao.seraCancelada, true);
    const resultado = await cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo-1", evolucao, areaSistema,
      motivo: "Cancelamento real do ato",
    });
    assert.equal(resultado.statusRepasse, "CANCELADO");
    assert.equal(producao.statusRepasse, "CANCELADO");
    assert.ok(producao.canceladoEm);
  });
}

test("cancelar conclusão de item cortesia vira CANCELADO real", async () => {
  const { producao, cliente } = clienteCancelamentoCortesia();
  const resultado = await cancelarFinanceiroEProducaoItemPlano({
    cliente, itemId: "item-1", planoId: "plano-1",
    motivo: "Cancelamento real da conclusão",
  });
  assert.equal(resultado.producao.statusRepasse, "CANCELADO");
  assert.equal(resultado.jaCancelado, false);
  assert.equal(producao.statusRepasse, "CANCELADO");
});

test("nascimento cortesia CORTESIA nos três caminhos; enum e migrations declaradas", async () => {
  const producao = await ler("../src/services/producao-profissional.service.js");
  assert.match(producao, /statusRepasse: cortesia \? "CORTESIA" : "PREVISTO"/);
  assert.match(producao, /cortesiaPlanoItem \? "CORTESIA" : "PREVISTO"/);
  assert.doesNotMatch(producao, /cortesia \? "CANCELADO"|cortesiaPlanoItem \? "CANCELADO"/);
  const fechamento = await ler(
    "../src/services/fechamento-financeiro-procedimento.service.js",
  );
  assert.match(fechamento, /statusRepasse: cortesiaFechamento \? "CORTESIA" : "PREVISTO"/);
  assert.match(fechamento, /"PREVISTO", "LIBERADO", "CORTESIA"/);
  assert.doesNotMatch(fechamento, /cortesiaFechamento \? "CANCELADO"/);
  const schema = await ler("../prisma/schema.prisma");
  assert.match(schema, /enum StatusRepasseProfissional \{[^}]*CORTESIA/);
  const migrationStatus = await ler(
    "../prisma/migrations/20261217_varredura18_cortesia_01_status/migration.sql",
  );
  assert.match(migrationStatus, /ADD VALUE IF NOT EXISTS 'CORTESIA'/);
  const migrationDados = await ler(
    "../prisma/migrations/20261217_varredura18_cortesia_02_dados/migration.sql",
  );
  assert.match(migrationDados, /"statusRepasse" = 'CORTESIA'/);
  // Conservadora: só pela observação de cortesia, nunca só snapshot.
  assert.match(migrationDados, /Cortesia \(valor zero\)/);
  assert.doesNotMatch(migrationDados, /dadosSnapshot.*cortesia.*=.*true.*WHERE|WHERE[^;]*->>'cortesia'/);
});

// ---------- Recibo emitido sempre com PDF ----------

const reciboBase = {
  numero: "REC-2026-000001",
  valor: 450,
  dataPagamento: new Date("2026-12-17T12:00:00Z"),
  emitidoEm: new Date("2026-12-17T12:00:00Z"),
  formaPagamento: "PIX",
  referenteA: "Clareamento",
  observacoes: null,
  paciente: { nome: "Paciente Teste", cpf: null },
};

test("PDF recibo: profissional sem acesso/incompleto sai com nome e registro parcial, sem inventar", () => {
  const html = montarHtmlRecibo({
    recibo: reciboBase,
    profissional: {
      nome: "Dra. Sem Acesso",
      profissao: "OUTRO",
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: null,
      ufRegistroProfissional: null,
      acessoSistema: false,
    },
    nomeOrganizacao: "Clínica Teste",
  });
  assert.match(html, /Dra\. Sem Acesso/);
  assert.match(html, />\s*CRO\s*</);
  assert.match(html, /REC-2026-000001/);
  assert.match(html, /R\$\s?450,00/);
  assert.doesNotMatch(html, /undefined|null|Complete o cadastro/);
});

test("PDF recibo: sem profissional sai com identidade da clínica; completo preservado", () => {
  const semProfissional = montarHtmlRecibo({
    recibo: reciboBase,
    profissional: null,
    nomeOrganizacao: "Clínica Teste",
  });
  assert.match(semProfissional, /Clínica Teste/);
  assert.match(semProfissional, /RECIBO/);
  assert.doesNotMatch(semProfissional, /undefined|null/);

  const completo = montarHtmlRecibo({
    recibo: reciboBase,
    profissional: {
      nome: "Dra. Completa", profissao: "DENTISTA",
      conselhoProfissional: "CRO", numeroRegistroProfissional: "12345",
      ufRegistroProfissional: "GO",
    },
    nomeOrganizacao: "Clínica Teste",
  });
  assert.match(completo, /Dra\. Completa/);
  assert.match(completo, /CRO 12345 GO/);
});

test("cadastro recibo: avaliação nomeia faltantes sem bloquear", () => {
  assert.deepEqual(
    avaliarCadastroProfissionalRecibo({
      profissao: "OUTRO", conselhoProfissional: null,
      numeroRegistroProfissional: "123", ufRegistroProfissional: null,
    }),
    { completo: false, camposFaltantes: ["profissão clínica", "conselho", "UF do registro"] },
  );
  assert.equal(
    avaliarCadastroProfissionalRecibo({
      profissao: "BIOMEDICO", conselhoProfissional: "CRBM",
      numeroRegistroProfissional: "123", ufRegistroProfissional: "GO",
    }).completo,
    true,
  );
});

test("recibo: lista sem filtro de registro/profissão e documento sem profissional no contrato", async () => {
  const servico = await ler("../src/services/recibos-documentos.service.js");
  const trechoLista = servico.slice(
    servico.indexOf("export async function listarProfissionaisRecibo"),
    servico.indexOf("export async function prepararDocumentoRecibo"),
  );
  assert.match(trechoLista, /whereProfissionaisDaArea\(area\)/);
  assert.doesNotMatch(trechoLista, /conselhoProfissional: \{\s*not:/);
  assert.match(trechoLista, /registroCompleto/);
  assert.match(trechoLista, /camposFaltantes/);
  assert.doesNotMatch(servico, /REGISTRO_PROFISSIONAL_INCOMPLETO|PROFISSAO_RECIBO_INVALIDA/);
  assert.match(servico, /const profissional = profissionalId/);
  assert.match(servico, /profissional\?\.id \?\? null/);
  assert.match(servico, /avisoCadastroProfissional/);
  const controller = await ler("../src/controllers/recibos-documentos.controller.js");
  assert.doesNotMatch(controller, /Selecione o profissional responsável pelo recibo/);
  assert.match(controller, /avisoCadastroProfissional/);
});
