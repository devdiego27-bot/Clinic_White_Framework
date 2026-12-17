// Varredura 17 — frente backend (matriz de regressão permanente).
// 1) Auditoria: filtro específico isola exatamente o módulo
//    (inclusive legado), busca precisa sem substring numérica
//    solta, comparação útil sem "Em branco -> Detalhe registrado",
//    desfazer com motivo opcional auditado (genérico não rotulado).
// 2) Profissional sem acesso: só dados profissionais, nas duas
//    áreas; com acesso exige e-mail/senha como hoje.
// 3) Conta cancelada: saldo aberto 0 consistente.
// Regressões 5-16 tocadas: reversão 450/180 nomeada e buscável
// (15/16), desfazer completo/idempotente/pago bloqueia (16),
// legado contas pagar por rota (16), saldo parcial exato (11).
import assert from "node:assert/strict";
import test from "node:test";

import {
  moduloEfetivoAuditoria,
  montarComparacaoAuditoria,
  montarDetalheAuditoria,
  registroAuditoriaCorrespondeModulo,
  registroCorrespondeBuscaAuditoria,
} from "../src/controllers/auditoria.controller.js";
import {
  montarDescricaoAuditoriaGeral,
} from "../src/middlewares/auditoria-geral.middleware.js";
import {
  desfazerFechamentoRepasseProfissional,
} from "../src/services/fechamento-repasse-profissional.service.js";
import {
  resolverAcessoSistema,
  emailInternoSemLogin,
} from "../src/controllers/usuarios.controller.js";
import {
  profissionalAtendeArea,
  whereProfissionaisDaArea,
} from "../src/lib/profissionais-area.js";
import {
  saldoContaCentavos,
  saldoParcelaCentavos,
} from "../src/services/cobranca-unica.service.js";
import {
  serializarConta,
  serializarParcela,
} from "../src/controllers/financeiro.controller.js";
import {
  serializarContaPagar,
  serializarParcelaPagar,
} from "../src/controllers/contas-pagar.controller.js";

const admin = { id: "u-admin", nome: "Diego", perfil: "ADMIN" };

test("varredura17 auditoria: filtro específico isola exatamente, legado pela rota, pai agrega", () => {
  const producao = {
    modulo: "PRODUCAO_REPASSE", entidade: "fechamento de repasse",
    rota: "/api/producao-profissional/fechamentos/x/desfazer",
    descricao: "Diego desfez fechamento de repasse.",
    dadosNovos: { valorProducao: 450, valorRepasse: 180 },
  };
  const contasReceberReversao = {
    modulo: "CONTAS_RECEBER", entidade: "conta a receber",
    rota: "/api/contas-receber/x/cancelar",
    descricao: "Diego cancelou conta a receber. Produção/repasse revertidos junto: 1 produção(ões) de R$ 450,00, repasse de R$ 180,00 cancelado(s) (fora dos totais).",
    dadosNovos: {
      motivo: "Paciente desistiu",
      producoesRevertidas: { quantidade: 1, valorProducao: 450, valorRepasse: 180 },
    },
  };
  const legadoContasPagar = {
    modulo: "FINANCEIRO", entidade: "movimentação financeira",
    rota: "/api/financeiro/parcelas-pagar/x/pagamentos",
    descricao: "Diego registrou pagamento em movimentação financeira.",
    dadosNovos: { valorPagamento: 180 },
  };
  const legadoProducao = {
    modulo: "FINANCEIRO", entidade: "movimentação financeira",
    rota: "/api/producao-profissional/fechamentos",
    descricao: "Diego fechou fechamento de repasse.",
    dadosNovos: { valorRepasse: 180 },
  };
  const financeiroGenerico = {
    modulo: "FINANCEIRO", entidade: "movimentação financeira",
    rota: "/api/financeiro/fluxo-caixa",
    descricao: "Diego editou movimentação financeira.",
    dadosNovos: {},
  };

  assert.equal(moduloEfetivoAuditoria(producao), "PRODUCAO_REPASSE");
  assert.equal(moduloEfetivoAuditoria(contasReceberReversao), "CONTAS_RECEBER");
  assert.equal(moduloEfetivoAuditoria(legadoContasPagar), "CONTAS_PAGAR");
  assert.equal(moduloEfetivoAuditoria(legadoProducao), "PRODUCAO_REPASSE");
  assert.equal(moduloEfetivoAuditoria(financeiroGenerico), "FINANCEIRO");

  // O achado da 17: "Produção repasse" trazia Contas receber/Financeiro.
  const todos = [producao, contasReceberReversao, legadoContasPagar,
    legadoProducao, financeiroGenerico];
  const filtrar = (modulo) => todos.filter(
    (registro) => registroAuditoriaCorrespondeModulo(registro, modulo),
  );
  assert.deepEqual(filtrar("Produção repasse"), [producao, legadoProducao]);
  assert.deepEqual(filtrar("Contas receber"), [contasReceberReversao]);
  assert.deepEqual(filtrar("Contas pagar"), [legadoContasPagar]);
  // Pai guarda-chuva continua agregando os filhos (rótulo da tela).
  assert.equal(filtrar("Financeiro").length, 5);
  // Detalhe da reversão continua nomeando 450/180 e motivo (15/16).
  assert.match(montarDetalheAuditoria(contasReceberReversao), /450,00/);
  assert.match(montarDetalheAuditoria(contasReceberReversao), /180,00/);
  assert.match(montarDetalheAuditoria(contasReceberReversao), /Paciente desistiu/);
});

test("varredura17 auditoria: busca precisa — valor exato, palavra/prefixo, sem alheio numérico", () => {
  const reversao = {
    modulo: "CONTAS_RECEBER", entidade: "conta a receber",
    rota: "/api/contas-receber/x/cancelar",
    usuarioNome: "Diego Martins",
    descricao: "Diego cancelou conta a receber. Produção/repasse revertidos junto: 1 produção(ões) de R$ 450,00, repasse de R$ 180,00 cancelado(s).",
    dadosNovos: {
      motivo: "Paciente desistiu do tratamento",
      pacienteNome: "Maria Silva",
      producoesRevertidas: { quantidade: 1, valorProducao: 450, valorRepasse: 180 },
      // Ruído que antes poluía a busca: telefone/data/id/número solto.
      telefone: "61994501234",
      vencimento: "2026-12-17T10:45:00.000Z",
      codigoInterno: 1450,
    },
  };
  const alheio = {
    modulo: "CONTAS_PAGAR", entidade: "conta a pagar",
    rota: "/api/financeiro/contas-pagar/x/pagamentos",
    usuarioNome: "Diego Martins",
    descricao: "Diego registrou pagamento em conta a pagar de R$ 4.500,00.",
    dadosNovos: { valorPagamento: 4500, descricao: "Aluguel 1450" },
  };
  for (const busca of ["450", "450,00", "R$450", "180", "producao repasse",
    "contas a receber", "desistiu", "maria", "revertidos", "450 desistiu"]) {
    assert.equal(registroCorrespondeBuscaAuditoria(reversao, busca), true, busca);
  }
  for (const busca of ["45", "4500", "1450", "61994501234", "2026",
    "silvax", "aria", "450 aluguel", "contas pagar"]) {
    assert.equal(registroCorrespondeBuscaAuditoria(reversao, busca), false, busca);
  }
  assert.equal(registroCorrespondeBuscaAuditoria(alheio, "450"), false);
  assert.equal(registroCorrespondeBuscaAuditoria(alheio, "4500"), true);
  assert.equal(registroCorrespondeBuscaAuditoria(alheio, "4.500,00"), true);
});

test("varredura17 auditoria: comparação útil nomeada, nunca Em branco -> Detalhe registrado", () => {
  const registro = {
    modulo: "CONTAS_RECEBER", entidade: "conta a receber",
    descricao: "Diego cancelou conta a receber.",
    dadosAnteriores: null,
    dadosNovos: {
      motivo: "Paciente desistiu",
      statusConta: "CANCELADA",
      saldo: 0,
      producoesRevertidas: { quantidade: 1, valorProducao: 450, valorRepasse: 180 },
      objetoQualquer: { aninhado: { valor: 999 } },
      contaReceberId: "clx1234567890123456789012",
      areaSistema: "HARMONIZACAO",
    },
  };
  const comparacao = montarComparacaoAuditoria(registro);
  const textos = comparacao.map((linha) => `${linha.rotulo}: ${linha.antes} -> ${linha.depois}`);
  assert.ok(textos.some((texto) => /Motivo.*Paciente desistiu/.test(texto)), textos.join("|"));
  assert.ok(textos.some((texto) => /produção revertida.*450,00/i.test(texto)), textos.join("|"));
  assert.ok(textos.some((texto) => /repasse revertido.*180,00/i.test(texto)), textos.join("|"));
  assert.ok(!textos.some((texto) => /Detalhe registrado|objetoQualquer|contaReceberId/.test(texto)));
  // Edição com antes/depois reais mostra os dois lados.
  const edicao = montarComparacaoAuditoria({
    dadosAnteriores: { nome: "Ana", acessoSistema: true },
    dadosNovos: { nome: "Ana Paula", acessoSistema: false },
  });
  assert.deepEqual(edicao, [
    { campo: "nome", rotulo: "Nome", antes: "Ana", depois: "Ana Paula" },
    { campo: "acessoSistema", rotulo: "Acesso ao sistema", antes: "Sim", depois: "Não" },
  ]);
});

function estadoFechamento17() {
  const producoes = [{
    id: "prod-1", pacienteNome: "Paciente", procedimentoNome: "Procedimento",
    valorCobrado: 450, valorRepasse: 180, valorRepasseLiquido: 180,
    statusRepasse: "EM_FECHAMENTO", fechamentoRepasseId: "fech-1",
    contaReceberId: "conta-rec-1", liberadoEm: new Date(), canceladoEm: null,
    contaReceber: {
      id: "conta-rec-1", status: "PAGA", valorTotal: 450,
      pagamentos: [{ valor: 450, estornado: false }],
    },
  }];
  const fechamento = {
    id: "fech-1", numero: 1, areaSistema: "HARMONIZACAO",
    profissionalId: "prof-1", profissionalNome: "Dra. Ana",
    periodoInicio: new Date(), periodoFim: new Date(),
    quantidadeProducoes: 1, valorRepasseBruto: 180,
    valorCustosProfissionais: 0, valorLiquidoPeriodo: 180,
    saldoAnterior: 0, saldoFechamento: 180, valorPagar: 180,
    saldoTransportado: 0, status: "AGUARDANDO_PAGAMENTO",
    contaPagarId: "conta-pagar-1", motivoCancelamento: null,
    itensSnapshot: producoes.map((producao) => ({
      producaoId: producao.id, pacienteNome: producao.pacienteNome,
      procedimentoNome: producao.procedimentoNome,
      valorCobrado: 450, valorRepasse: 180, valorRepasseLiquido: 180,
      contaReceber: { id: "conta-rec-1" },
    })),
    contaPagar: {
      id: "conta-pagar-1", areaSistema: "HARMONIZACAO",
      descricao: "Repasse Dra. Ana", valorTotal: 180, status: "PENDENTE",
      origem: "REPASSE_PROFISSIONAL", observacoes: null,
      parcelas: [{ id: "parc-1", status: "PENDENTE", valorPago: 0 }],
      pagamentos: [],
    },
    producoes,
  };
  const cliente = {
    async $transaction(callback) { return callback(cliente); },
    fechamentoRepasseProfissional: {
      async findUnique() { return fechamento; },
      async findFirst() { return null; },
      async updateMany({ where, data }) {
        if (fechamento.status !== where.status) return { count: 0 };
        Object.assign(fechamento, data);
        return { count: 1 };
      },
    },
    producaoProfissional: {
      async updateMany({ where, data }) {
        const producao = producoes.find((item) => item.id === where.id);
        if (!producao || producao.statusRepasse !== where.statusRepasse) {
          return { count: 0 };
        }
        Object.assign(producao, data);
        return { count: 1 };
      },
    },
    parcelaPagar: {
      async updateMany({ data }) {
        for (const parcela of fechamento.contaPagar.parcelas) Object.assign(parcela, data);
        return { count: 1 };
      },
    },
    contaPagar: {
      async update({ data }) {
        Object.assign(fechamento.contaPagar, data);
        return fechamento.contaPagar;
      },
    },
    contaReceber: { async findFirst() { return null; } },
  };
  return { cliente, fechamento, producoes };
}

test("varredura17 desfazer: motivo informado auditado; sem motivo, genérico não rotulado; idempotente mantém original", async () => {
  const { cliente, fechamento } = estadoFechamento17();
  const resultado = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1",
    motivo: "  Lançamento duplicado do repasse  ",
    usuario: admin,
    cliente,
  });
  assert.equal(resultado.desfazimentoFechamentoRepasse.motivo, "Lançamento duplicado do repasse");
  assert.equal(resultado.desfazimentoFechamentoRepasse.motivoInformado, true);
  assert.equal(fechamento.motivoCancelamento, "Lançamento duplicado do repasse");
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/producao-profissional/fechamentos/fech-1/desfazer",
    metodo: "POST", usuarioNome: "Diego",
    corpoRequisicao: { motivo: "Lançamento duplicado do repasse" },
    corpoResposta: resultado,
  });
  assert.equal(montada.modulo, "PRODUCAO_REPASSE");
  assert.match(montada.descricao, /450,00/);
  assert.match(montada.descricao, /180,00/);
  assert.match(montada.descricao, /Motivo: Lançamento duplicado do repasse/);
  assert.equal(montada.dadosResumo.motivo, "Lançamento duplicado do repasse");

  // Repetição com outro motivo: idempotente, original preservado.
  const repetido = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", motivo: "Outro motivo qualquer",
    usuario: admin, cliente,
  });
  assert.equal(repetido.idempotente, true);
  assert.equal(repetido.desfazimentoFechamentoRepasse.motivo, "Lançamento duplicado do repasse");
  assert.equal(fechamento.motivoCancelamento, "Lançamento duplicado do repasse");

  // Sem motivo: desfaz igual, mas auditoria não inventa motivo.
  const semMotivo = estadoFechamento17();
  const resultadoSem = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", usuario: admin, cliente: semMotivo.cliente,
  });
  assert.equal(resultadoSem.desfazimentoFechamentoRepasse.motivoInformado, false);
  const montadaSem = montarDescricaoAuditoriaGeral({
    caminho: "/api/producao-profissional/fechamentos/fech-1/desfazer",
    metodo: "POST", usuarioNome: "Diego",
    corpoRequisicao: {},
    corpoResposta: resultadoSem,
  });
  assert.match(montadaSem.descricao, /450,00/);
  assert.doesNotMatch(montadaSem.descricao, /Motivo:/);
  assert.equal(montadaSem.dadosResumo.motivo, undefined);

  await assert.rejects(
    desfazerFechamentoRepasseProfissional({
      fechamentoId: "fech-1", motivo: "x".repeat(501),
      usuario: admin, cliente: estadoFechamento17().cliente,
    }),
    (erro) => erro.codigo === "MOTIVO_DESFAZIMENTO_INVALIDO",
  );
});

test("varredura17 profissional sem acesso: flags concordantes, utilizável nas duas áreas", () => {
  assert.equal(resolverAcessoSistema({ acessoSistema: false }), false);
  assert.equal(resolverAcessoSistema({ acessoSistema: "false" }), false);
  assert.equal(resolverAcessoSistema({ semAcesso: true }), false);
  assert.equal(resolverAcessoSistema({ semAcesso: "true" }), false);
  assert.equal(resolverAcessoSistema({ acessoSistema: true, semAcesso: false }), true);
  assert.equal(resolverAcessoSistema({}), null);
  assert.throws(
    () => resolverAcessoSistema({ acessoSistema: true, semAcesso: true }),
    /contraditória/,
  );
  assert.equal(emailInternoSemLogin("sem-acesso-x@interno.local"), true);
  assert.equal(emailInternoSemLogin("ana@clinica.com"), false);

  const semLogin = {
    nome: "Dra. Sem Login", perfil: "PROFISSIONAL", profissao: "DENTISTA",
    ativo: true, acessoSistema: false,
    areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"],
  };
  assert.equal(profissionalAtendeArea(semLogin, "ODONTOLOGIA"), true);
  assert.equal(profissionalAtendeArea(semLogin, "HARMONIZACAO"), true);
  // Seletor nunca filtra por acesso (varredura 8 preservada).
  assert.equal("acessoSistema" in whereProfissionaisDaArea("ODONTOLOGIA"), false);
});

test("varredura17 saldo: conta/parcela cancelada saldo 0, parcial exato preservado", () => {
  const cancelada = {
    status: "CANCELADA", valorTotal: 450,
    parcelas: [{ numero: 1, valor: 450, valorPago: 0, status: "CANCELADA", pagamentos: [] }],
    pagamentos: [],
  };
  assert.equal(saldoContaCentavos(cancelada), 0);
  assert.equal(saldoParcelaCentavos(cancelada.parcelas[0]), 0);
  const serializada = serializarConta(cancelada);
  assert.equal(serializada.saldo, 0);
  assert.equal(serializada.saldoCentavos, 0);
  assert.equal(serializada.valorTotal, 450);
  assert.equal(serializada.parcelas[0].saldo, 0);
  assert.equal(serializarParcela(cancelada.parcelas[0]).saldoCentavos, 0);

  const pagarCancelada = serializarContaPagar({
    status: "CANCELADA", valorTotal: 450, descricao: "Repasse",
    parcelas: [{ numero: 1, valor: 450, valorPago: 0, status: "CANCELADA", pagamentos: [] }],
    pagamentos: [],
  });
  assert.equal(pagarCancelada.saldo, 0);
  assert.equal(pagarCancelada.saldoCentavos, 0);
  assert.equal(pagarCancelada.valorTotal, 450);
  assert.equal(pagarCancelada.parcelas[0].saldo, 0);
  assert.equal(serializarParcelaPagar(pagarCancelada.parcelas[0]).saldoCentavos, 0);

  // Parcial continua exato (varredura 11/12): 450 - 150 = 300.
  const parcial = {
    status: "PARCIAL", valorTotal: 450,
    parcelas: [{ numero: 1, valor: 450, valorPago: 150, status: "PARCIAL", pagamentos: [] }],
    pagamentos: [{ valor: 150, estornado: false }],
  };
  assert.equal(saldoContaCentavos(parcial), 30000);
  assert.equal(serializarConta(parcial).saldo, 300);
  const pagarParcial = serializarContaPagar({
    status: "PARCIAL", valorTotal: 450, descricao: "Fornecedor",
    parcelas: [{ numero: 1, valor: 450, valorPago: 150, status: "PARCIAL", pagamentos: [] }],
    pagamentos: [{ valor: 150, estornado: false }],
  });
  assert.equal(pagarParcial.saldo, 300);
  assert.equal(pagarParcial.valorPago, 150);
});
