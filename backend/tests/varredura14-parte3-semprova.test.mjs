// Varredura 14 — frente 3 (sem-prova: código + regressão).
// Complementa o que a varredura 13 provou: desconto de 100% nas
// OUTRAS combinações de área (orçamento Odontologia, plano
// Harmonização) e cortesia com conta existente; contrato da baixa
// de parcela nos dois lugares (mesmo handler/tabela, dupla baixa
// bloqueia pelo saldo); PWA só do próprio usuário; permissões de
// papel menor por rota direta (guardas próprias das rotas montadas
// antes do middleware de módulo).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
} from "../src/services/orcamento-unificado.service.js";
import {
  autorizarAcessoIndividualPorModulo,
  autorizarAcessoPorModulo,
} from "../src/middlewares/permissoes.middleware.js";
import { autorizarPerfis } from "../src/middlewares/autenticacao.middleware.js";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

// ---------- desconto de 100% (cortesia) ----------

function clienteOrcamento({ areaSistema, contaExistente = null }) {
  const estado = { contasCriadas: 0, atualizado: null };
  return {
    estado,
    orcamento: {
      findUnique: async () => ({
        id: "orc-1",
        pacienteId: "pac-1",
        areaSistema,
        status: "RASCUNHO",
        titulo: "Tratamento",
        desconto: 500,
        acrescimo: 0,
        parcelas: 1,
        formaPagamento: null,
        primeiroVencimento: new Date("2026-12-20T12:00:00Z"),
        itens: [{
          id: "item-1",
          procedimentoId: "proc-1",
          procedimento: "Procedimento",
          quantidade: 1,
          valorUnitario: 500,
        }],
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => {
        estado.atualizado = data;
        return { id: "orc-1", ...data };
      },
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: { findMany: async () => [] },
    contaReceber: {
      findFirst: async () => contaExistente,
      findMany: async () => [],
      create: async () => {
        estado.contasCriadas += 1;
        throw new Error("cortesia não pode criar conta");
      },
    },
  };
}

function clientePlano({ areaSistema, contaExistente = null }) {
  const estado = { contasCriadas: 0 };
  const plano = {
    id: "plano-1",
    areaSistema,
    status: "RASCUNHO",
    titulo: "Plano",
    desconto: 500,
    acrescimo: 0,
    valorTotal: 0,
    dataPlano: new Date("2026-12-15T12:00:00Z"),
    itens: [{
      id: "item-1",
      procedimentoId: "proc-1",
      procedimentoNome: "Procedimento",
      quantidade: 1,
      valorUnitario: 500,
      valorTotal: 500,
      status: "PENDENTE",
    }],
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
    profissionalResponsavel: null,
  };
  return {
    estado,
    planoTratamentoOdontologico: {
      findUnique: async () => plano,
      update: async ({ data }) => ({ ...plano, ...data, itens: plano.itens }),
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: { findMany: async () => [] },
    contaReceber: {
      findFirst: async () => contaExistente,
      create: async () => {
        estado.contasCriadas += 1;
        throw new Error("cortesia não pode criar conta");
      },
    },
  };
}

test("desconto de 100%: orçamento ODONTOLOGIA aprova como cortesia, sem conta", async () => {
  const cliente = clienteOrcamento({ areaSistema: "ODONTOLOGIA" });
  const resultado = await aprovarOrcamentoUnificado({ cliente, orcamentoId: "orc-1" });
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.conta, null);
  assert.equal(cliente.estado.contasCriadas, 0);
  assert.equal(cliente.estado.atualizado.status, "APROVADO");
});

test("desconto de 100%: plano HARMONIZACAO aprova como cortesia, sem conta nem soma cheia", async () => {
  const cliente = clientePlano({ areaSistema: "HARMONIZACAO" });
  const resultado = await aprovarPlanoLegadoUnificado({ cliente, planoId: "plano-1" });
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.conta, null);
  assert.equal(cliente.estado.contasCriadas, 0);
});

test("cortesia com conta vinculada existente bloqueia 409 (orçamento e plano, sem apagar cobrança)", async () => {
  const existente = { id: "conta-1", status: "PENDENTE", valorTotal: 500 };
  await assert.rejects(
    aprovarOrcamentoUnificado({
      cliente: clienteOrcamento({ areaSistema: "HARMONIZACAO", contaExistente: existente }),
      orcamentoId: "orc-1",
    }),
    (erro) => erro.codigo === "CONTA_EXISTENTE_PARA_CORTESIA" && erro.status === 409,
  );
  await assert.rejects(
    aprovarPlanoLegadoUnificado({
      cliente: clientePlano({ areaSistema: "ODONTOLOGIA", contaExistente: existente }),
      planoId: "plano-1",
    }),
    (erro) => erro.codigo === "CONTA_EXISTENTE_PARA_CORTESIA" && erro.status === 409,
  );
});

// ---------- baixa de parcela nos dois lugares ----------

test("baixa de parcela: ficha e Gestão chamam o mesmo handler e a mesma tabela", () => {
  const rotasFicha = ler("../src/routes/financeiro.routes.js");
  const rotasGestao = ler("../src/routes/financeiro-gestao.routes.js");
  // Mesmo controller (registrarPagamento) nas duas montagens:
  // /parcelas-receber/:id/pagamentos (ficha) e
  // /financeiro/parcelas-receber/:id/pagamentos (Gestão).
  assert.match(rotasFicha, /"\/parcelas-receber\/:parcelaId\/pagamentos",\s*registrarPagamento/);
  assert.match(rotasGestao, /"\/parcelas-receber\/:parcelaId\/pagamentos",\s*registrarPagamento/);
  const ficha = ler("../../frontend/src/pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  const servico = ler("../../frontend/src/services/fluxo-modulos.ts");
  assert.match(ficha, /`\/parcelas-receber\/\$\{pagamentoSelecionado\.parcela\.id\}\/pagamentos`/);
  assert.match(servico, /`\/financeiro\/parcelas-receber\/\$\{parcelaId\}\/pagamentos`/);
  // Um componente de modal só nos dois lugares (varredura 12/13).
  const gestao = ler("../../frontend/src/components/FluxoModulos/ContasReceberGestao.tsx");
  assert.match(ficha, /<BaixaParcelaReceberModal/);
  assert.match(gestao, /<BaixaParcelaReceberModal/);
});

test("dupla baixa bloqueia: saldo zero recusa e corrida tem trava com 409", () => {
  const controller = ler("../src/controllers/financeiro.controller.js");
  const inicio = controller.indexOf("export async function registrarPagamento(");
  const trecho = controller.slice(inicio, inicio + 9000);
  // Segunda baixa integral (de qualquer um dos dois lugares, pois é
  // o mesmo handler/tabela): saldo 0 -> erro claro, nada grava.
  assert.match(trecho, /saldoCentavos ===\s*0/);
  assert.match(trecho, /Esta parcela já está totalmente paga\./);
  // Pagamento acima do saldo recusa antes de gravar.
  assert.match(trecho, /valorPagamentoCentavos >\s*saldoCentavos/);
  // Corrida simultânea: advisory lock por parcela + reconferência
  // do total ativo dentro da transação, excedente vira 409.
  assert.match(trecho, /pg_advisory_xact_lock\(hashtextextended\(\$\{`parcela-receber:\$\{parcela\.id\}`\}/);
  assert.match(trecho, /O pagamento excede o saldo atual da parcela\.", 409/);
  // Conta/parcela cancelada também não recebe baixa.
  assert.match(trecho, /Não é possível registrar pagamento em uma conta cancelada\./);
});

// ---------- PWA: só o próprio usuário ----------

test("PWA minha agenda: profissional vem do token, query do cliente é ignorada", () => {
  const controller = ler("../src/controllers/agenda.controller.js");
  const inicio = controller.indexOf("export async function listarMinhaAgenda(");
  const trecho = controller.slice(inicio, inicio + 1600);
  assert.match(trecho, /request\.usuario\?\.id/);
  assert.match(trecho, /status\(401\)/);
  assert.doesNotMatch(trecho, /request\.query\.profissionalId/);
  // O filtro obrigatório vence qualquer profissionalId da query.
  assert.match(controller, /profissionalIdObrigatorio \|\|\s*textoOuNull\(/);
  assert.match(controller, /whereAgendamento\.profissionalId =\s*profissionalId/);
  const rotas = ler("../src/routes/agenda.routes.js");
  assert.match(rotas, /"\/agenda\/minha",\s*listarMinhaAgenda/);
});

// ---------- permissões de papel menor (rota direta) ----------

function executar(middleware, { perfil, method = "GET", path = "/x", modulosPermitidos = [] }) {
  let status = null;
  let passou = false;
  const request = {
    method,
    path,
    usuario: { id: "u1", perfil, modulosPermitidos, areasAcesso: ["ODONTOLOGIA", "HARMONIZACAO"] },
  };
  const response = {
    status(codigo) { status = codigo; return this; },
    json() { return this; },
  };
  middleware(request, response, () => { passou = true; });
  return passou ? 200 : status;
}

test("permissões: guardas próprias recusam papel menor (usuários/auditoria/gestão/relatórios)", () => {
  // Rotas montadas antes do middleware de módulo têm guarda própria
  // no router (app.js): usuários e auditoria só ADMIN; gestão
  // financeira e relatórios ADMIN+FINANCEIRO.
  const soAdmin = autorizarPerfis("ADMIN");
  const adminFinanceiro = autorizarPerfis("ADMIN", "FINANCEIRO");
  for (const perfil of ["RECEPCAO", "PROFISSIONAL", "FINANCEIRO"]) {
    assert.equal(executar(soAdmin, { perfil }), 403, `usuários/auditoria ${perfil}`);
  }
  for (const perfil of ["RECEPCAO", "PROFISSIONAL"]) {
    assert.equal(executar(adminFinanceiro, { perfil }), 403, `gestão/relatórios ${perfil}`);
  }
  assert.equal(executar(adminFinanceiro, { perfil: "FINANCEIRO" }), 200);
  assert.equal(executar(soAdmin, { perfil: "ADMIN" }), 200);
  // E as guardas estão de fato nos routers.
  assert.match(ler("../src/routes/usuarios.routes.js"), /autorizarPerfis\(\s*"ADMIN",\s*\)/);
  assert.match(ler("../src/routes/auditoria.routes.js"), /autorizarPerfis\(\s*"ADMIN",\s*\)/);
  assert.match(ler("../src/routes/financeiro-gestao.routes.js"), /autorizarPerfis\(\s*"ADMIN",\s*"FINANCEIRO",\s*\)/);
  assert.match(ler("../src/routes/relatorios-gerenciais.routes.js"), /autorizarPerfis\(\s*"ADMIN",\s*"FINANCEIRO",\s*\)/);
});

test("permissões: baixa pela ficha é ADMIN/RECEPCAO/FINANCEIRO; PROFISSIONAL nunca", () => {
  const caminho = "/parcelas-receber/p1/pagamentos";
  for (const perfil of ["ADMIN", "RECEPCAO", "FINANCEIRO"]) {
    assert.equal(
      executar(autorizarAcessoPorModulo, { perfil, method: "POST", path: caminho }),
      200,
      perfil,
    );
  }
  assert.equal(
    executar(autorizarAcessoPorModulo, { perfil: "PROFISSIONAL", method: "POST", path: caminho }),
    403,
  );
  // Segunda barreira: profissional sem módulo financeiro liberado
  // nem lista contas a receber da Gestão.
  assert.equal(
    executar(autorizarAcessoIndividualPorModulo, {
      perfil: "PROFISSIONAL", method: "GET", path: "/financeiro/contas-receber",
    }),
    403,
  );
});

test("permissões: rota sem política de acesso recusa papel menor (seguro por padrão)", () => {
  for (const perfil of ["RECEPCAO", "PROFISSIONAL", "FINANCEIRO"]) {
    assert.equal(
      executar(autorizarAcessoPorModulo, { perfil, method: "GET", path: "/rota-nova-sem-regra" }),
      403,
      perfil,
    );
  }
});
