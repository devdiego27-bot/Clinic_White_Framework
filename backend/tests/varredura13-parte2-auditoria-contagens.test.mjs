// Varredura 13 — parte 2/4: auditoria de estoque, totais de
// produção/repasse sem cancelados, contagens de confirmação de
// fonte única, estoque mínimo e PWA. Um teste por defeito, contas
// conferidas à mão.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  deveAuditarOperacaoGeral,
  montarDescricaoAuditoriaGeral,
  resumirEstoqueAuditoria,
} from "../src/middlewares/auditoria-geral.middleware.js";
import { itensEstoqueComNome } from "../src/services/consumo-procedimento.service.js";
import { resumirTotaisProducao } from "../src/services/consulta-producao-profissional.service.js";
import { agregarProducoesRelatorio } from "../src/services/relatorios-producao-repasses.service.js";
import {
  obterStatusConfirmacao,
  resumirConfirmacoes,
} from "../src/services/whatsapp.service.js";
import {
  estoqueAbaixoDoMinimo,
  obterAlertasEstoque,
} from "../src/services/estoque-alertas.service.js";
import { statusEstoqueArea } from "../src/services/produto-estoque.service.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

// ---------- 1) Auditoria de estoque ----------

test("auditoria estoque: entrada manual nomeia produto, quantidade e saldo", () => {
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/movimentacoes-estoque/acoes/registrar-entrada",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      resultado: {
        produtoNome: "Resina composta",
        movimentacao: {
          produtoNome: "Resina composta",
          tipoMovimentacao: "ENTRADA",
          quantidade: "5.000",
          saldoAnterior: "2.000",
          saldoPosterior: "7.000",
        },
      },
    },
    corpoRequisicao: { produtoId: "prod-1", quantidade: 5 },
  });
  assert.match(montada.descricao, /registrou entrada de estoque de/);
  assert.match(montada.descricao, /Entrada de estoque: Resina composta × 5 \(saldo 2 → 7\)/);
  assert.doesNotMatch(montada.descricao, /produto ×/);
  assert.equal(montada.dadosResumo.movimentacaoEstoque.produtoNome, "Resina composta");
});

test("auditoria estoque: saída, ajuste e estorno manuais nomeiam produto e quantidade", () => {
  const casos = [
    ["/api/movimentacoes-estoque/acoes/registrar-saida", "SAIDA", /Saída de estoque: Luva × 10/],
    ["/api/movimentacoes-estoque/acoes/ajustar-inventario", "AJUSTE_NEGATIVO", /Ajuste de inventário \(saída\): Luva × 10/],
    ["/api/movimentacoes-estoque/acoes/estornar-movimentacao", "ESTORNO", /Estorno de movimentação de estoque: Luva × 10/],
  ];
  for (const [caminho, tipoMovimentacao, padrao] of casos) {
    const montada = montarDescricaoAuditoriaGeral({
      caminho,
      metodo: "POST",
      usuarioNome: "Diego",
      corpoResposta: {
        resultado: {
          produtoNome: "Luva",
          movimentacao: { produtoNome: "Luva", tipoMovimentacao, quantidade: "10" },
        },
      },
      corpoRequisicao: {},
    });
    assert.match(montada.descricao, padrao, caminho);
  }
});

test("auditoria estoque: recebimento e estorno de compra nomeiam itens que entraram/saíram", () => {
  const recebimento = montarDescricaoAuditoriaGeral({
    caminho: "/api/compras/pedido-1/receber",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      pedidoNumero: 42,
      itensEstoque: [
        { produtoNome: "Resina composta", quantidade: "3" },
        { produtoNome: "Ácido fosfórico", quantidade: "2.5" },
      ],
    },
    corpoRequisicao: {},
  });
  assert.match(recebimento.descricao, /Entrada de estoque do recebimento: Resina composta × 3; Ácido fosfórico × 2,5/);

  const estorno = montarDescricaoAuditoriaGeral({
    caminho: "/api/compras/pedido-1/recebimentos/rec-1/estornar",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      itensEstoque: [{ produtoNome: "Resina composta", quantidade: "3" }],
    },
    corpoRequisicao: {},
  });
  assert.match(estorno.descricao, /Saída de estoque por estorno do recebimento: Resina composta × 3/);
});

test("auditoria estoque: concluir item/plano baixa nomeada e cancelar conclusão devolve nomeado", () => {
  const baixa = montarDescricaoAuditoriaGeral({
    caminho: "/api/pacientes/pac-1/odontologia/planos-tratamento/plano-1/itens/item-1",
    metodo: "PATCH",
    usuarioNome: "Diego",
    corpoResposta: {
      item: { procedimentoNome: "Restauração" },
      baixaEstoque: {
        itens: [{ produtoNome: "Resina composta", quantidade: "1" }],
        pendencias: [],
      },
    },
    corpoRequisicao: { status: "CONCLUIDO" },
  });
  assert.match(baixa.descricao, /Baixa de estoque: Resina composta × 1/);

  const devolucao = montarDescricaoAuditoriaGeral({
    caminho: "/api/pacientes/pac-1/odontologia/planos-tratamento/plano-1/itens/item-1/cancelar-conclusao",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      procedimentoNome: "Restauração",
      cancelamento: {
        estoqueEstornado: true,
        itensDevolvidos: [{ produtoNome: "Resina composta", quantidade: "1" }],
      },
    },
    corpoRequisicao: {},
  });
  assert.match(devolucao.descricao, /Devolução ao estoque: Resina composta × 1/);
});

test("auditoria estoque: sem nome resolvido nunca vira 'produto × N' genérico", () => {
  const resumo = resumirEstoqueAuditoria({
    baixaEstoque: { itens: [{ produtoId: "x", produtoNome: null, quantidade: "2" }] },
  });
  assert.match(resumo.detalhe, /item sem nome resolvido × 2/);
  assert.doesNotMatch(resumo.detalhe, /^Baixa de estoque: produto ×/);
});

test("auditoria estoque: itensEstoqueComNome resolve nome pelo produtoId (legado)", async () => {
  const cliente = {
    produto: {
      findMany: async () => [{ id: "prod-1", nome: "Gel clareador" }],
    },
  };
  const itens = await itensEstoqueComNome(cliente, [
    { produtoId: "prod-1", quantidade: "2.000" },
  ]);
  assert.deepEqual(itens, [
    { produtoId: "prod-1", produtoNome: "Gel clareador", quantidade: "2.000" },
  ]);
});

test("auditoria: uma entrada por ação e repetição idempotente não audita de novo", () => {
  const request = { usuario: { nome: "Diego" } };
  assert.equal(
    deveAuditarOperacaoGeral({ request, statusCode: 200, corpoResposta: {} }),
    true,
  );
  assert.equal(
    deveAuditarOperacaoGeral({
      request,
      statusCode: 200,
      corpoResposta: { idempotente: true },
    }),
    false,
  );
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { ...request, auditoriaExplicitaRegistrada: true },
      statusCode: 200,
      corpoResposta: {},
    }),
    false,
  );
});

// ---------- 2) Totais Produção/Repasse sem cancelados ----------

// Cenário da varredura 13, conferido à mão: 12 registros, produção
// cobrada bruta R$ 6.200 (11 válidas × R$ 500 = R$ 5.500 + 1
// cancelada de R$ 700); repasse bruto com a cancelada seria
// R$ 2.200 + R$ 960 = R$ 3.160.
function cenarioProducaoVarredura13() {
  const validas = Array.from({ length: 11 }, (_, indice) => ({
    statusRepasse: indice % 2 ? "LIBERADO" : "PREVISTO",
    profissionalId: "prof-1",
    profissionalNome: "Dra. Teste",
    procedimentoId: "proc-1",
    procedimentoNome: "Clareamento",
    valorTabela: 550,
    valorCobrado: 500,
    valorBaseRepasse: 500,
    valorRepasse: 200,
    valorCustosProfissionais: 20,
    valorRepasseLiquido: 180,
  }));
  const cancelada = {
    statusRepasse: "CANCELADO",
    profissionalId: "prof-1",
    profissionalNome: "Dra. Teste",
    procedimentoId: "proc-1",
    procedimentoNome: "Clareamento",
    valorTabela: 770,
    valorCobrado: 700,
    valorBaseRepasse: 700,
    valorRepasse: 960,
    valorCustosProfissionais: 60,
    valorRepasseLiquido: 900,
  };
  return [...validas, cancelada];
}

test("produção/repasse: totais líquidos excluem cancelada, separada e rotulada (12/R$6.200/R$960)", () => {
  const resumo = resumirTotaisProducao(cenarioProducaoVarredura13());
  assert.equal(resumo.quantidadeRegistros, 12);
  assert.equal(resumo.quantidade, 11);
  assert.equal(resumo.valorCobrado, 5500);
  assert.equal(resumo.valorRepasse, 2200);
  assert.equal(resumo.valorCustosProfissionais, 220);
  assert.equal(resumo.valorRepasseLiquido, 1980);
  assert.deepEqual(resumo.cancelados, {
    quantidade: 1,
    valorTabela: 770,
    valorCobrado: 700,
    valorRepasse: 960,
    valorCustosProfissionais: 60,
    valorRepasseLiquido: 900,
  });
  // Bruto com cancelada fecharia 6.200/3.160 — fora dos líquidos.
  assert.equal(resumo.valorCobrado + resumo.cancelados.valorCobrado, 6200);
  assert.equal(resumo.valorRepasse + resumo.cancelados.valorRepasse, 3160);
  assert.match(resumo.definicaoTotais, /excluem produções canceladas/);
});

test("produção/repasse: centavos exatos com cancelada fracionada", () => {
  const resumo = resumirTotaisProducao([
    { statusRepasse: "PAGO", valorTabela: "333.33", valorCobrado: "333.33", valorRepasse: "111.11", valorCustosProfissionais: "0.01", valorRepasseLiquido: "111.10" },
    { statusRepasse: "CANCELADO", valorTabela: "0.01", valorCobrado: "0.01", valorRepasse: "0.01", valorCustosProfissionais: "0.00", valorRepasseLiquido: "0.01" },
  ]);
  assert.equal(resumo.quantidade, 1);
  assert.equal(resumo.valorCobrado, 333.33);
  assert.equal(resumo.valorRepasseLiquido, 111.1);
  assert.equal(resumo.cancelados.valorRepasse, 0.01);
});

test("relatório produção/repasses: mesma regra — total/profissional/procedimento sem cancelada", () => {
  const { total, porStatus, porProfissional, porProcedimento } =
    agregarProducoesRelatorio(cenarioProducaoVarredura13());
  assert.equal(total.quantidade, 11);
  assert.equal(total.valorCobradoCentavos, 550000);
  assert.equal(total.valorRepasseCentavos, 220000);
  assert.equal(porStatus.CANCELADO.quantidade, 1);
  assert.equal(porStatus.CANCELADO.valorRepasseCentavos, 96000);
  const profissional = porProfissional.get("prof-1");
  assert.equal(profissional.quantidade, 11);
  assert.equal(profissional.cancelados.quantidade, 1);
  assert.equal(profissional.status.CANCELADO, 1);
  const procedimento = porProcedimento.get("proc-1");
  assert.equal(procedimento.quantidade, 11);
  assert.equal(procedimento.cancelados.valorRepasseCentavos, 96000);
});

// ---------- 3) Contagens Confirmações × WhatsApp × Agenda ----------

test("confirmações: fonte única hoje/amanhã — hoje 4, aguardando 1, confirmados 3", () => {
  const inicio = new Date("2026-12-15T03:00:00.000Z"); // meia-noite SP
  const fim = new Date("2026-12-17T03:00:00.000Z");
  const item = (status, statusConfirmacao, dia) => ({
    status,
    statusConfirmacao,
    inicio: `2026-12-${dia}T13:00:00.000Z`,
  });
  const resumo = resumirConfirmacoes(
    [
      item("CONFIRMADO", "confirmado", "15"),
      item("CONFIRMADO", "confirmado", "15"),
      item("CONFIRMADO", "confirmado", "15"),
      item("AGENDADO", "pendente", "15"),
      item("AGENDADO", "enviado", "16"),
      item("AGENDADO", "falhou", "16"),
      item("CANCELADO", "cancelado", "15"),
      item("FALTOU", "encerrado", "15"),
    ],
    { inicio, fim, agora: new Date("2026-12-15T15:00:00.000Z") },
  );
  assert.equal(resumo.hoje, 4);
  assert.equal(resumo.amanha, 2);
  assert.equal(resumo.confirmados, 3);
  // Aguardando = AGENDADO (sem mensagem + enviada + falhou).
  assert.equal(resumo.aguardando, 3);
  assert.equal(resumo.semMensagem, 1);
  assert.equal(resumo.enviadosAguardandoResposta, 1);
  assert.equal(resumo.falhou, 1);
  assert.equal(
    resumo.aguardando,
    resumo.semMensagem + resumo.enviadosAguardandoResposta + resumo.falhou,
  );
  assert.equal(resumo.periodo.rotulo, "Hoje e amanhã");
  assert.match(resumo.definicoes.aguardando, /AGENDADO/);
});

test("confirmações: marcar confirmado reflete igual (status CONFIRMADO sai de aguardando)", () => {
  const inicio = new Date("2026-12-15T03:00:00.000Z");
  const antes = resumirConfirmacoes(
    [{ status: "AGENDADO", statusConfirmacao: "enviado", inicio: "2026-12-15T13:00:00.000Z" }],
    { inicio, agora: new Date("2026-12-15T15:00:00.000Z") },
  );
  assert.equal(antes.aguardando, 1);
  assert.equal(antes.confirmados, 0);
  const depois = resumirConfirmacoes(
    [{ status: "CONFIRMADO", statusConfirmacao: "confirmado", inicio: "2026-12-15T13:00:00.000Z" }],
    { inicio, agora: new Date("2026-12-15T15:00:00.000Z") },
  );
  assert.equal(depois.aguardando, 0);
  assert.equal(depois.confirmados, 1);
  assert.equal(depois.hoje, antes.hoje);
});

test("confirmações: mensagem de outro tipo não muda a conta; falha após envio não apaga envio", () => {
  const base = { status: "AGENDADO", confirmacaoEnviadaEm: null, lembreteEnviadoEm: null };
  assert.equal(
    obterStatusConfirmacao(base, [{ tipo: "CANCELAMENTO", status: "FALHOU" }]),
    "pendente",
  );
  assert.equal(
    obterStatusConfirmacao(
      { ...base, confirmacaoEnviadaEm: new Date() },
      [{ tipo: "LEMBRETE", status: "FALHOU" }],
    ),
    "enviado",
  );
  assert.equal(
    obterStatusConfirmacao(base, [{ tipo: "CONFIRMACAO", status: "FALHOU" }]),
    "falhou",
  );
});

test("confirmações: telas leem o resumo único, sem recontar com período/critério próprios", async () => {
  const [central, whatsapp, agenda, controller] = await Promise.all([
    ler("../../frontend/src/pages/CentralConfirmacoes/index.tsx"),
    ler("../../frontend/src/pages/WhatsApp/index.tsx"),
    ler("../../frontend/src/pages/Agenda/index.tsx"),
    ler("../src/controllers/whatsapp.controller.js"),
  ]);
  assert.match(central, /obterResumoConfirmacoes/);
  assert.match(whatsapp, /resumoConfirmacoes\?\.aguardando/);
  assert.match(whatsapp, /obterFimPeriodo\(dias = 2\)/);
  assert.match(agenda, /mesma conta de Confirmações\/WhatsApp/);
  assert.match(controller, /fimPadrao\.setDate\(fimPadrao\.getDate\(\) \+ 2\)/);
});

test("histórico reconciliado: envio pela Central/Agenda grava MensagemWhatsApp com trava de repetição", async () => {
  const fonte = await ler("../src/controllers/whatsapp-agenda.controller.js");
  assert.match(fonte, /tx\.mensagemWhatsApp\.create/);
  assert.match(fonte, /status: "ENVIADO"/);
  assert.match(fonte, /idempotente: true/);
  assert.match(fonte, /Histórico reconciliado \(varredura 13\)/);
});

// ---------- 4) Estoque mínimo e PWA ----------

test("estoque mínimo: critério único — mínimo zero não alerta, saldo igual ao mínimo alerta", () => {
  assert.equal(estoqueAbaixoDoMinimo(0, 0), false);
  assert.equal(estoqueAbaixoDoMinimo(5, 5), true);
  assert.equal(estoqueAbaixoDoMinimo(6, 5), false);
  assert.equal(statusEstoqueArea({ saldoAtual: 3, estoqueMinimo: 0 }), "EM_ESTOQUE");
  assert.equal(statusEstoqueArea({ saldoAtual: 3, estoqueMinimo: 5 }), "ESTOQUE_BAIXO");
  assert.equal(statusEstoqueArea({ saldoAtual: 0, estoqueMinimo: 0 }), "SEM_ESTOQUE");
});

test("estoque mínimo: alerta inclui produto sem saldo operacional e exclui inativo/mínimo zero", async () => {
  const decimal = (valor) => ({
    valor: Number(valor),
    lte: (outro) => Number(valor) <= Number(outro?.valor ?? outro),
    toString: () => String(valor),
  });
  const alertas = await obterAlertasEstoque({
    areaSistema: "HARMONIZACAO",
    clientePrisma: {
      produtoEstoque: {
        findMany: async () => [
          {
            produtoId: "p1", saldoAtual: decimal(4), estoqueMinimo: decimal(2),
            produto: { nome: "Com saldo", ativo: true, deletedAt: null, estoqueMinimo: decimal(5) },
          },
          {
            produtoId: "p2", saldoAtual: decimal(0), estoqueMinimo: decimal(0),
            produto: { nome: "Sem mínimo", ativo: true, deletedAt: null, estoqueMinimo: decimal(0) },
          },
          {
            produtoId: "p3", saldoAtual: decimal(0), estoqueMinimo: decimal(9),
            produto: { nome: "Inativo", ativo: false, deletedAt: null, estoqueMinimo: decimal(9) },
          },
        ],
      },
      produto: {
        findMany: async () => [
          { id: "p1", nome: "Com saldo", estoqueMinimo: decimal(5) },
          { id: "p4", nome: "Sem saldo operacional", estoqueMinimo: decimal(3) },
          { id: "p5", nome: "Sem saldo sem mínimo", estoqueMinimo: decimal(0) },
        ],
      },
      produtoLote: { findMany: async () => [] },
    },
  });
  // Mínimo lido de Produtos (5), não da cópia velha (2): saldo 4 alerta.
  assert.deepEqual(
    alertas.estoqueBaixo.itens.map((item) => item.produtoNome),
    ["Com saldo", "Sem saldo operacional"],
  );
  assert.equal(alertas.estoqueBaixo.quantidade, 2);
  assert.match(alertas.estoqueBaixo.definicao, /mínimo definido em Produtos/);
});

test("PWA: contagem coerente com a agenda — dedupe entre áreas e sem cancelados/faltas", async () => {
  const [servico, hoje, agendaPwa] = await Promise.all([
    ler("../../agenda-pwa/src/services/agenda.ts"),
    ler("../../agenda-pwa/src/pages/Hoje.tsx"),
    ler("../../agenda-pwa/src/pages/Agenda.tsx"),
  ]);
  assert.match(servico, /deduplicarPorId\(respostas/); // varredura 14: extraído p/ utils/data com teste próprio
  assert.match(hoje, /resumoAgendamentosDoDia\(agendamentos\)/); // varredura 14: critério único em utils/data
  assert.match(agendaPwa, /sem cancelados\/faltas/);
});

test("confirmações: hoje é o dia em São Paulo, não o início UTC da janela", async () => {
  const { inicioDiaSaoPaulo } = await import("../src/services/whatsapp.service.js");
  const agora = new Date();
  const inicio = inicioDiaSaoPaulo(agora);
  // Início do dia SP nunca está no futuro e está a menos de 24h.
  assert.ok(inicio.getTime() <= agora.getTime());
  assert.ok(agora.getTime() - inicio.getTime() < 24 * 3600 * 1000);
  const fonte = await ler("../src/services/whatsapp.service.js");
  assert.match(fonte, /const chaveHoje = chaveDataSaoPaulo\(agora \? new Date\(agora\) : new Date\(\)\)/);
});

test("histórico reconciliado: transação interativa (array quebra no proxy multi-área)", async () => {
  const fonte = await ler("../src/controllers/whatsapp-agenda.controller.js");
  assert.match(fonte, /prisma\.\$transaction\(\s*async \(tx\) =>/);
  assert.doesNotMatch(fonte, /prisma\.\$transaction\(\[/);
});
