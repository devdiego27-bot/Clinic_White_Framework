// Varredura 16 — frente backend (matriz de regressão permanente).
// ALTA 1: desfazer fechamento de repasse (saída que não existia).
// ALTA 2: auditoria filtro por módulo específico = rótulo da tela,
// detalhe nomeando ação/valores/motivo, busca por módulo e texto.
// MÉDIA: declaração prévia Odontologia com nome da clínica = PDF.
import assert from "node:assert/strict";
import test from "node:test";

import {
  avaliarDesfazimentoFechamentoRepasse,
  desfazerFechamentoRepasseProfissional,
} from "../src/services/fechamento-repasse-profissional.service.js";
import {
  identificarRotaAuditoria,
  montarDescricaoAuditoriaGeral,
  deveAuditarOperacaoGeral,
} from "../src/middlewares/auditoria-geral.middleware.js";
import {
  montarDetalheAuditoria,
  registroAuditoriaCorrespondeModulo,
  textoBuscaAuditoria,
  registroCorrespondeBuscaAuditoria,
} from "../src/controllers/auditoria.controller.js";
import {
  normalizarModuloAuditoria,
  rotuloModuloAuditoria,
} from "../src/utils/auditoria.js";
import { filtrarPorBuscaSemAcento } from "../src/utils/normalizacao-texto.js";
import { montarPreviaDocumento } from "../src/controllers/documentos-pacientes.controller.js";
import {
  construirValoresAutomaticosDocumento,
  renderizarModeloDocumento,
} from "../src/services/documentos-modelo-renderizacao.service.js";
import { DEFINICOES_DOCUMENTOS_PRESCRITOR } from "../src/services/seed-documentos-prescritor.js";

const admin = { id: "u-admin", nome: "Diego", perfil: "ADMIN" };

function estadoFechamento({
  status = "AGUARDANDO_PAGAMENTO",
  valorPagar = 180,
  contaPagarStatus = "PENDENTE",
  pagamentosPagar = [],
  producoes = null,
  posterior = null,
} = {}) {
  const producoesEstado = producoes || [{
    id: "prod-1",
    pacienteNome: "Paciente Teste",
    procedimentoNome: "Procedimento",
    valorCobrado: 450,
    valorRepasse: 180,
    valorRepasseLiquido: 180,
    statusRepasse: "EM_FECHAMENTO",
    fechamentoRepasseId: "fech-1",
    contaReceberId: "conta-rec-1",
    liberadoEm: new Date("2026-12-10T12:00:00Z"),
    canceladoEm: null,
    dadosSnapshot: {},
    contaReceber: {
      id: "conta-rec-1",
      status: "PAGA",
      valorTotal: 450,
      pagamentos: [{ valor: 450, estornado: false }],
    },
  }];
  const fechamento = {
    id: "fech-1",
    numero: 1,
    areaSistema: "HARMONIZACAO",
    profissionalId: "prof-1",
    profissionalNome: "Dra. Ana",
    periodoInicio: new Date("2026-12-01T00:00:00Z"),
    periodoFim: new Date("2026-12-15T00:00:00Z"),
    quantidadeProducoes: producoesEstado.length,
    valorRepasseBruto: 180,
    valorCustosProfissionais: 0,
    valorLiquidoPeriodo: 180,
    saldoAnterior: 0,
    saldoFechamento: valorPagar,
    valorPagar,
    saldoTransportado: valorPagar < 0 ? valorPagar : 0,
    status,
    contaPagarId: valorPagar > 0 ? "conta-pagar-1" : null,
    motivoCancelamento: null,
    itensSnapshot: producoesEstado.map((producao) => ({
      producaoId: producao.id,
      pacienteNome: producao.pacienteNome,
      procedimentoNome: producao.procedimentoNome,
      valorCobrado: producao.valorCobrado,
      valorRepasse: producao.valorRepasse,
      valorRepasseLiquido: producao.valorRepasseLiquido,
      contaReceber: { id: producao.contaReceberId },
    })),
    contaPagar: valorPagar > 0 ? {
      id: "conta-pagar-1",
      areaSistema: "HARMONIZACAO",
      descricao: "Repasse profissional (Harmonização) - Dra. Ana - fechamento #1",
      valorTotal: valorPagar,
      status: contaPagarStatus,
      origem: "REPASSE_PROFISSIONAL",
      observacoes: "Conta gerada automaticamente.",
      parcelas: [{ id: "parc-1", status: contaPagarStatus, valorPago: 0 }],
      pagamentos: pagamentosPagar,
    } : null,
    producoes: producoesEstado,
  };
  const cliente = {
    async $transaction(callback) {
      return callback(cliente);
    },
    fechamentoRepasseProfissional: {
      async findUnique() { return fechamento; },
      async findFirst() { return posterior; },
      async updateMany({ where, data }) {
        if (fechamento.status !== where.status) return { count: 0 };
        Object.assign(fechamento, data);
        return { count: 1 };
      },
    },
    producaoProfissional: {
      async updateMany({ where, data }) {
        const producao = producoesEstado.find((item) => item.id === where.id);
        if (!producao
          || producao.fechamentoRepasseId !== where.fechamentoRepasseId
          || producao.statusRepasse !== where.statusRepasse) {
          return { count: 0 };
        }
        Object.assign(producao, data);
        return { count: 1 };
      },
    },
    parcelaPagar: {
      async updateMany({ data }) {
        for (const parcela of fechamento.contaPagar?.parcelas || []) {
          Object.assign(parcela, data);
        }
        return { count: fechamento.contaPagar?.parcelas.length || 0 };
      },
    },
    contaPagar: {
      async update({ data }) {
        Object.assign(fechamento.contaPagar, data);
        return fechamento.contaPagar;
      },
    },
    contaReceber: {
      async findFirst() { return null; },
    },
  };
  return { cliente, fechamento, producoes: producoesEstado };
}

test("varredura16 ALTA1: desfazer aguardando 450/180 libera produção, cancela conta a pagar e fechamento", async () => {
  const { cliente, fechamento, producoes } = estadoFechamento();
  const resultado = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1",
    motivo: "Paciente vai estornar",
    usuario: admin,
    cliente,
  });
  assert.equal(resultado.idempotente, false);
  assert.equal(resultado.fechamento.status, "CANCELADO");
  assert.equal(fechamento.status, "CANCELADO");
  assert.equal(fechamento.motivoCancelamento, "Paciente vai estornar");
  assert.equal(fechamento.canceladoPorNome, "Diego");
  assert.equal(producoes[0].statusRepasse, "LIBERADO");
  assert.equal(producoes[0].fechamentoRepasseId, null);
  assert.equal(fechamento.contaPagar.status, "CANCELADA");
  assert.equal(fechamento.contaPagar.parcelas[0].status, "CANCELADA");
  assert.equal(resultado.contaPagarCancelada.valorTotal, 180);
  assert.equal(resultado.totais.valorProducaoCentavos, 45000);
  assert.equal(resultado.totais.valorRepasseCentavos, 18000);
  assert.equal(resultado.totais.valorPagarCentavos, 18000);
  // Auditoria: UMA entrada, módulo Produção repasse, valores+motivo.
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/producao-profissional/fechamentos/fech-1/desfazer",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoRequisicao: { motivo: "Paciente vai estornar" },
    corpoResposta: resultado,
  });
  assert.equal(montada.modulo, "PRODUCAO_REPASSE");
  assert.equal(montada.acao, "DESFAZER_FECHAMENTO");
  assert.match(montada.descricao, /450,00/);
  assert.match(montada.descricao, /180,00/);
  assert.match(montada.descricao, /Paciente vai estornar/);
  assert.equal(montada.dadosResumo.valorProducao, 450);
  assert.equal(montada.dadosResumo.valorRepasse, 180);
  assert.equal(deveAuditarOperacaoGeral({
    request: { usuario: admin },
    statusCode: 200,
    corpoResposta: resultado,
  }), true);
});

test("varredura16 ALTA1: desfazer 2x é idempotente, sem duplicar efeito nem auditoria", async () => {
  const { cliente, fechamento, producoes } = estadoFechamento();
  await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", motivo: "Motivo", usuario: admin, cliente,
  });
  // Segunda vez: produções já desvinculadas no banco real.
  fechamento.producoes = [];
  const repetido = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", motivo: "Motivo", usuario: admin, cliente,
  });
  assert.equal(repetido.idempotente, true);
  assert.equal(repetido.fechamento.status, "CANCELADO");
  assert.equal(repetido.totais.valorProducaoCentavos, 45000);
  assert.equal(repetido.totais.valorRepasseCentavos, 18000);
  assert.equal(producoes[0].statusRepasse, "LIBERADO");
  assert.equal(deveAuditarOperacaoGeral({
    request: { usuario: admin },
    statusCode: 200,
    corpoResposta: repetido,
  }), false);
});

test("varredura16 ALTA1: fechamento já pago (total ou parcial) bloqueia orientando estornar antes, nada muda", async () => {
  for (const pagamentosPagar of [
    [{ valor: 180, estornado: false }],
    [{ valor: 50, estornado: false }],
  ]) {
    const { cliente, fechamento, producoes } = estadoFechamento({
      status: pagamentosPagar[0].valor === 180
        ? "LIQUIDADO"
        : "AGUARDANDO_PAGAMENTO",
      contaPagarStatus: pagamentosPagar[0].valor === 180 ? "PAGA" : "PARCIAL",
      pagamentosPagar,
      producoes: [{
        id: "prod-1", pacienteNome: "P", procedimentoNome: "X",
        valorCobrado: 450, valorRepasse: 180, valorRepasseLiquido: 180,
        statusRepasse: pagamentosPagar[0].valor === 180
          ? "PAGO"
          : "EM_FECHAMENTO",
        fechamentoRepasseId: "fech-1", contaReceberId: "c1",
        liberadoEm: new Date(), canceladoEm: null, dadosSnapshot: {},
        contaReceber: {
          id: "c1", status: "PAGA", valorTotal: 450,
          pagamentos: [{ valor: 450, estornado: false }],
        },
      }],
    });
    await assert.rejects(
      desfazerFechamentoRepasseProfissional({
        fechamentoId: "fech-1", usuario: admin, cliente,
      }),
      (erro) => erro.statusCode === 409
        && erro.codigo === "FECHAMENTO_REPASSE_JA_PAGO"
        && /Estorne o pagamento do repasse/.test(erro.message),
    );
    assert.notEqual(fechamento.status, "CANCELADO");
    assert.equal(producoes[0].fechamentoRepasseId, "fech-1");
    assert.notEqual(fechamento.contaPagar.status, "CANCELADA");
  }
  // Pagamento estornado não bloqueia (pagar+estornar volta a desfazível).
  const { cliente } = estadoFechamento({
    pagamentosPagar: [{ valor: 180, estornado: true }],
  });
  const resultado = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", usuario: admin, cliente,
  });
  assert.equal(resultado.fechamento.status, "CANCELADO");
});

test("varredura16 ALTA1: compensado sem conta volta LIBERADO/PREVISTO conforme conta do paciente", async () => {
  const base = {
    pacienteNome: "P", procedimentoNome: "X", valorCobrado: 450,
    valorRepasse: 180, valorRepasseLiquido: -20,
    statusRepasse: "COMPENSADO", fechamentoRepasseId: "fech-1",
    liberadoEm: new Date(), canceladoEm: null, dadosSnapshot: {},
  };
  const { cliente, producoes } = estadoFechamento({
    status: "LIQUIDADO",
    valorPagar: 0,
    producoes: [
      {
        ...base, id: "prod-quitada", contaReceberId: "c1",
        contaReceber: {
          id: "c1", status: "PAGA", valorTotal: 450,
          pagamentos: [{ valor: 450, estornado: false }],
        },
      },
      {
        ...base, id: "prod-aberta", contaReceberId: "c2",
        contaReceber: {
          id: "c2", status: "PENDENTE", valorTotal: 450,
          pagamentos: [{ valor: 100, estornado: false }],
        },
      },
    ],
  });
  const resultado = await desfazerFechamentoRepasseProfissional({
    fechamentoId: "fech-1", usuario: admin, cliente,
  });
  assert.equal(resultado.contaPagarCancelada, null);
  assert.equal(producoes[0].statusRepasse, "LIBERADO");
  assert.equal(producoes[1].statusRepasse, "PREVISTO");
  assert.equal(producoes[1].liberadoEm, null);
});

test("varredura16 ALTA1: posterior válido bloqueia e perfil sem permissão recebe 403", async () => {
  const { cliente } = estadoFechamento({
    posterior: { id: "fech-2", numero: 2, status: "AGUARDANDO_PAGAMENTO" },
  });
  await assert.rejects(
    desfazerFechamentoRepasseProfissional({
      fechamentoId: "fech-1", usuario: admin, cliente,
    }),
    (erro) => erro.codigo === "FECHAMENTO_REPASSE_POSTERIOR_EXISTENTE",
  );
  await assert.rejects(
    desfazerFechamentoRepasseProfissional({
      fechamentoId: "fech-1",
      usuario: { id: "p", nome: "Prof", perfil: "PROFISSIONAL" },
      cliente,
    }),
    (erro) => erro.statusCode === 403,
  );
  assert.equal(avaliarDesfazimentoFechamentoRepasse({
    status: "AGUARDANDO_PAGAMENTO", valorPagar: 180,
    contaPagar: { status: "PENDENTE", pagamentos: [] },
  }).podeDesfazer, true);
  assert.equal(avaliarDesfazimentoFechamentoRepasse({
    status: "LIQUIDADO", valorPagar: 180,
    contaPagar: { status: "PAGA", pagamentos: [{ valor: 180, estornado: false }] },
  }).podeDesfazer, false);
});

test("varredura16 ALTA2: rota aninhada grava módulo específico, filtro aceita rótulo da tela e legado", () => {
  assert.equal(
    identificarRotaAuditoria("/api/financeiro/contas-pagar/abc/cancelar").modulo,
    "CONTAS_PAGAR",
  );
  assert.equal(
    identificarRotaAuditoria("/api/financeiro/parcelas-pagar/abc/pagamentos").modulo,
    "CONTAS_PAGAR",
  );
  assert.equal(
    identificarRotaAuditoria("/api/financeiro/pagamentos-receber/abc/estornar").modulo,
    "CONTAS_RECEBER",
  );
  assert.equal(normalizarModuloAuditoria("Contas pagar"), "CONTAS_PAGAR");
  assert.equal(normalizarModuloAuditoria("Contas a pagar"), "CONTAS_PAGAR");
  assert.equal(normalizarModuloAuditoria("Produção repasse"), "PRODUCAO_REPASSE");
  assert.equal(normalizarModuloAuditoria("Produção / repasse"), "PRODUCAO_REPASSE");
  assert.equal(rotuloModuloAuditoria("CONTAS_PAGAR"), "Contas pagar");
  assert.equal(rotuloModuloAuditoria("PRODUCAO_REPASSE"), "Produção repasse");

  const legadoContasPagar = {
    modulo: "FINANCEIRO",
    entidade: "movimentação financeira",
    rota: "/api/financeiro/parcelas-pagar/x/pagamentos",
    descricao: "Diego registrou pagamento em movimentação financeira.",
    dadosNovos: { valor: 180 },
  };
  assert.equal(registroAuditoriaCorrespondeModulo(legadoContasPagar, "Contas pagar"), true);
  assert.equal(registroAuditoriaCorrespondeModulo(legadoContasPagar, "CONTAS_PAGAR"), true);
  assert.equal(registroAuditoriaCorrespondeModulo(legadoContasPagar, "FINANCEIRO"), true);
  assert.equal(registroAuditoriaCorrespondeModulo(legadoContasPagar, "Produção repasse"), false);

  const reversao = {
    modulo: "CONTAS_RECEBER",
    entidade: "conta a receber",
    rota: "/api/contas-receber/x/cancelar",
    descricao: "Diego cancelou conta a receber.",
    dadosNovos: {
      motivo: "Paciente desistiu",
      producoesRevertidas: { quantidade: 1, valorProducao: 450, valorRepasse: 180 },
    },
  };
  // Varredura 17: específico isola; reversão é Contas receber.
  assert.equal(registroAuditoriaCorrespondeModulo(reversao, "Produção repasse"), false);
  assert.equal(registroAuditoriaCorrespondeModulo(reversao, "Contas receber"), true);
  assert.equal(registroAuditoriaCorrespondeModulo(reversao, "Financeiro"), true);
  assert.match(montarDetalheAuditoria(reversao), /450,00/);
  assert.match(montarDetalheAuditoria(reversao), /180,00/);
  assert.match(montarDetalheAuditoria(reversao), /Paciente desistiu/);
  for (const busca of ["producao repasse", "450", "180", "desistiu"]) {
    assert.equal(
      registroCorrespondeBuscaAuditoria(reversao, busca),
      true,
      `busca ${busca}`,
    );
  }
});

test("varredura16 ALTA2: fechar, pagar e estornar nomeiam valores e motivo na entrada única", () => {
  const fechar = montarDescricaoAuditoriaGeral({
    caminho: "/api/producao-profissional/fechamentos",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoRequisicao: { profissionalId: "prof-1" },
    corpoResposta: {
      nomeRegistro: "Fechamento #1 - Dra. Ana",
      fechamento: {
        numero: 1, profissionalNome: "Dra. Ana", quantidadeProducoes: 1,
        valorRepasseBruto: 180, valorPagar: 180,
        status: "AGUARDANDO_PAGAMENTO",
        producoes: [{ valorCobrado: 450 }],
      },
    },
  });
  assert.equal(fechar.acao, "FECHAR");
  assert.equal(fechar.modulo, "PRODUCAO_REPASSE");
  assert.match(fechar.descricao, /450,00/);
  assert.match(fechar.descricao, /180,00/);

  const pagar = montarDescricaoAuditoriaGeral({
    caminho: "/api/financeiro/parcelas-pagar/p1/pagamentos",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoRequisicao: { valor: 180, formaPagamento: "PIX" },
    corpoResposta: {
      pagamento: { valor: 180, formaPagamento: "PIX" },
      conta: {
        descricao: "Repasse profissional - Dra. Ana - fechamento #1",
        valorTotal: 180, status: "PAGA", origem: "REPASSE_PROFISSIONAL",
      },
    },
  });
  assert.equal(pagar.modulo, "CONTAS_PAGAR");
  assert.match(pagar.descricao, /Valor pago: R\$\s180,00/);
  assert.equal(pagar.dadosResumo.valorPagamento, 180);

  const estornar = montarDescricaoAuditoriaGeral({
    caminho: "/api/financeiro/pagamentos-pagar/pg1/estornar",
    metodo: "PATCH",
    usuarioNome: "Diego",
    corpoRequisicao: { motivoEstorno: "Pagamento duplicado" },
    corpoResposta: {
      pagamento: { valor: 180, estornado: true },
      conta: { descricao: "Repasse", valorTotal: 180, status: "PENDENTE" },
    },
  });
  assert.equal(estornar.modulo, "CONTAS_PAGAR");
  assert.match(estornar.descricao, /Valor estornado: R\$\s180,00/);
  assert.match(estornar.descricao, /Motivo: Pagamento duplicado/);
});

test("varredura16 MÉDIA: declaração prévia Odontologia tem nome da clínica igual à emissão", () => {
  const definicao = DEFINICOES_DOCUMENTOS_PRESCRITOR.DECLARACAO_COMPARECIMENTO;
  const modelo = {
    id: "modelo-declaracao",
    nome: definicao.dadosModelo("tipo-1").nome,
    conteudoHtml: definicao.conteudoHtml,
    parametros: definicao.parametros,
    tipoDocumento: { nome: "Declaração de Comparecimento" },
  };
  const paciente = { nome: "Paciente Teste", cpf: "000.000.000-00" };
  const profissional = {
    nome: "Dra. Ana",
    conselhoProfissional: "CRO",
    numeroRegistroProfissional: "12345",
    ufRegistroProfissional: "GO",
  };
  const identidadeClinica = {
    nome: "Clínica Exemplo",
    cidade: "Formosa",
    estado: "GO",
  };
  const previa = montarPreviaDocumento({
    modelo,
    paciente,
    profissional,
    camposAdicionais: { "clinica.nome": "" },
    identidadeClinica,
  });
  assert.match(previa.conteudoHtml, /compareceu à <strong>Clínica Exemplo<\/strong>/);
  assert.equal(previa.identidadeClinica.nome, "Clínica Exemplo");
  assert.equal(previa.valoresAutomaticos["clinica.nome"], "Clínica Exemplo");
  assert.deepEqual(previa.variaveisFaltantes, []);

  const emitido = renderizarModeloDocumento({
    modelo,
    valoresAutomaticos: construirValoresAutomaticosDocumento({
      paciente,
      profissional,
      codigo: "DOC-1",
      data: new Date(),
      nomeClinica: identidadeClinica.nome,
      identidadeClinica,
    }),
    camposAdicionais: { "clinica.nome": "" },
  });
  assert.match(emitido, /compareceu à <strong>Clínica Exemplo<\/strong>/);
});
