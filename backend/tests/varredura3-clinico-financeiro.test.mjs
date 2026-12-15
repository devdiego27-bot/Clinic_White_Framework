import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  calcularRepasseProcedimento,
  dadosRepasseProducaoPrevista,
  atualizarProducoesPrevistasDoProcedimento,
} from "../src/services/repasse-procedimento.js";
import { normalizarDadosRepasse } from "../src/services/procedimentos.service.js";
import {
  identificarRotaAuditoria,
  extrairNomeRegistroAuditoria,
  descreverOperacaoAuditoria,
} from "../src/middlewares/auditoria-geral.middleware.js";
import { extrairNomeRegistroAuditoria as extrairNomeController } from "../src/controllers/auditoria.controller.js";

async function ler(caminho) {
  return readFile(new URL(caminho, import.meta.url), "utf8");
}

test("repasse percentual de 30% persiste e calcula sobre o cobrado", () => {
  const dados = normalizarDadosRepasse({
    tipoRepasseProfissional: "PERCENTUAL",
    percentualRepasseProfissional: 30,
    baseCalculoRepasseProfissional: "VALOR_COBRADO",
  });
  assert.equal(dados.tipoRepasseProfissional, "PERCENTUAL");
  assert.equal(dados.percentualRepasseProfissional, 30);

  // Percentual informado sem tipo não é descartado como "Sem repasse".
  const inferido = normalizarDadosRepasse({ percentualRepasseProfissional: "30" });
  assert.equal(inferido.tipoRepasseProfissional, "PERCENTUAL");
  assert.equal(inferido.percentualRepasseProfissional, 30);

  // "Sem repasse" explícito continua respeitado.
  const nenhum = normalizarDadosRepasse({
    tipoRepasseProfissional: "NENHUM",
    percentualRepasseProfissional: 30,
  });
  assert.equal(nenhum.tipoRepasseProfissional, "NENHUM");
  assert.equal(nenhum.percentualRepasseProfissional, null);

  const repasse = calcularRepasseProcedimento({
    procedimento: {
      tipoRepasseProfissional: "PERCENTUAL",
      percentualRepasseProfissional: 30,
      baseCalculoRepasseProfissional: "VALOR_COBRADO",
    },
    valorTabela: 1200,
    valorCobrado: 1000,
  });
  assert.equal(repasse.valorRepasse, 300);
});

test("produção prevista acompanha a regra atual; liberada preserva snapshot", async () => {
  const procedimento = {
    id: "proc1",
    tipoRepasseProfissional: "PERCENTUAL",
    percentualRepasseProfissional: 30,
    valorFixoRepasseProfissional: null,
    baseCalculoRepasseProfissional: "VALOR_COBRADO",
  };
  const prevista = {
    id: "prod1",
    statusRepasse: "PREVISTO",
    valorTabela: 1000,
    valorCobrado: 1000,
    valorCustosProfissionais: 50,
    dadosSnapshot: { quantidade: 1 },
  };
  const dados = dadosRepasseProducaoPrevista(prevista, procedimento);
  assert.equal(dados.tipoRepasseAplicado, "PERCENTUAL");
  assert.equal(dados.percentualRepasseAplicado, 30);
  assert.equal(dados.valorRepasse, 300);
  assert.equal(dados.valorRepasseLiquido, 250);

  assert.equal(
    dadosRepasseProducaoPrevista(
      { ...prevista, statusRepasse: "LIBERADO" },
      procedimento,
    ),
    null,
  );

  const atualizacoes = [];
  const cliente = {
    producaoProfissional: {
      findMany: async () => [prevista],
      update: async ({ where, data }) => atualizacoes.push({ where, data }),
    },
  };
  assert.equal(
    await atualizarProducoesPrevistasDoProcedimento(cliente, procedimento),
    1,
  );
  assert.equal(atualizacoes[0].data.percentualRepasseAplicado, 30);
});

test("auditoria com entidade e nome do registro em linguagem da clínica", () => {
  assert.deepEqual(identificarRotaAuditoria("/api/procedimentos"), {
    modulo: "PROCEDIMENTOS",
    entidade: "procedimento",
  });
  assert.equal(
    extrairNomeRegistroAuditoria({
      corpoResposta: { item: { id: "x1", nome: "Clareamento" } },
      corpoRequisicao: {},
    }),
    "Clareamento",
  );
  assert.equal(
    descreverOperacaoAuditoria({
      usuarioNome: "Diego",
      acao: "CRIAR",
      entidade: "procedimento",
      nomeRegistro: "Clareamento",
    }),
    "Diego cadastrou procedimento “Clareamento”.",
  );
  assert.equal(
    extrairNomeController({
      descricao: "Diego editou conta a receber “Maria Silva”.",
      dadosNovos: {},
    }),
    "Maria Silva",
  );
});

test("contratos: simulação encontra ADMIN, produção nasce no fechamento", async () => {
  const fechamentoRepasse = await ler(
    "../src/services/fechamento-repasse-profissional.service.js",
  );
  assert.match(fechamentoRepasse, /in: \["PROFISSIONAL", "ADMIN"\]/);
  assert.doesNotMatch(fechamentoRepasse, /nao encontrado/);

  const fechamentoFinanceiro = await ler(
    "../src/services/fechamento-financeiro-procedimento.service.js",
  );
  assert.match(fechamentoFinanceiro, /FECHAMENTO_FINANCEIRO/);
  assert.match(fechamentoFinanceiro, /producaoProfissional\.create/);
  assert.match(fechamentoFinanceiro, /calcularRepasseFechamento/);

  const gestao = await ler(
    "../src/services/gestao-repasse-profissional.service.js",
  );
  assert.match(gestao, /dadosRepasseProducaoPrevista/);
});

test("contratos front: sem confirmação nativa nos fluxos da frente", async () => {
  const arquivos = [
    "../../frontend/src/pages/PacienteDetalhes/AnamnesePaciente/index.tsx",
    "../../frontend/src/pages/PacienteDetalhes/OdontologiaPaciente/AnamneseOdontologica/index.tsx",
    "../../frontend/src/pages/PacienteDetalhes/OdontologiaPaciente/AceitePlanoTratamentoOdontologico.tsx",
    "../../frontend/src/pages/PacienteDetalhes/RecibosPaciente/index.tsx",
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
    "../../frontend/src/pages/ProducaoRepasse/index.tsx",
    "../../frontend/src/pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
  ];
  for (const arquivo of arquivos) {
    const conteudo = await ler(arquivo);
    assert.doesNotMatch(conteudo, /window\.confirm|window\.alert/, arquivo);
    assert.match(conteudo, /confirmarInterno/, arquivo);
  }

  const recibos = await ler(arquivos[3]);
  assert.match(recibos, /baixarPdfAoEmitir/);
  const acoesRecibo = await ler(
    "../../frontend/src/pages/PacienteDetalhes/RecibosPaciente/ReciboDocumentoAcoes.tsx",
  );
  assert.match(acoesRecibo, /Emitiu -> gera e baixa o PDF/);

  const aceite = await ler(arquivos[2]);
  assert.match(aceite, /Registrado por/);
  assert.match(aceite, /registradoPor/);
});

test("contratos front: status e forma de pagamento sem contradição", async () => {
  const orcamentos = await ler(
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
  );
  assert.match(orcamentos, /"APROVADO", "CONCLUIDO", "CANCELADO", "RECUSADO"/);
  assert.match(orcamentos, /Orçamento aprovado/);
  // Varredura 10: a forma combinada no orçamento segue para a conta
  // (formaPagamento do orçamento na aprovação) sem texto contraditório.
  assert.match(orcamentos, /formaPagamento: orcamento\.formaPagamento/);

  const contas = await ler(
    "../../frontend/src/components/FluxoModulos/ContasReceberGestao.tsx",
  );
  // Contrato novo (varredura 10): o recebimento pré-seleciona a forma
  // combinada na conta — casando com o cadastro ou como opção própria
  // — em vez de abrir em branco; sem forma combinada, exige seleção.
  assert.match(contas, /const combinada = String\(conta\.formaPagamento/);
  assert.match(contas, /setFormaInicialBaixa\(cadastrada\?\.nome \|\| combinada\)/);
  assert.doesNotMatch(contas, /setFormaInicialBaixa\(""\)/);
  const baixaModal = await ler(
    "../../frontend/src/components/FluxoModulos/BaixaParcelaReceberModal.tsx",
  );
  assert.match(baixaModal, /Selecione a forma cadastrada/);

  const fluxo = await ler("../../frontend/src/services/fluxo-modulos.ts");
  assert.match(fluxo, /formasPagamentoPadrao/);
  assert.match(fluxo, /nome: "Boleto"/);
});

test("contratos front: auditoria responsiva com nome do registro", async () => {
  const pagina = await ler("../../frontend/src/pages/Auditoria/index.tsx");
  assert.match(pagina, /data-label="Descrição"/);
  assert.match(pagina, /nomeRegistro/);
  const css = await ler("../../frontend/src/pages/Auditoria/auditoria.css");
  assert.match(css, /attr\(data-label\)/);
  const traducao = await ler(
    "../../frontend/src/pages/Auditoria/traducao-auditoria.ts",
  );
  assert.match(traducao, /recibopagamento/);
  assert.match(traducao, /LIBERAR: "liberou o repasse de"/);
});
