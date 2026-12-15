// Testes da varredura 11, frente B (listas/seletores/formulários/
// dinheiro na tela). Rodar: node --test src/utils/varredura11-frente-b.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  previaParcelasCentavos,
  rotuloParcelamento,
  saldoParcelaCentavos,
  saldoRestanteCentavos,
  textoInputSaldo,
  totalComDescontoCentavos,
} from "./moeda-centavos.ts";
import { filtrarOpcoesSeletor } from "./busca-e-datas.ts";
import { placeholdersRegistroProfissional } from "./area-sistema.ts";
import {
  detalhesCancelamentoEvolucao,
  ehConflitoVinculoEvolucao,
  itensVinculaveisCompativeis,
  itensVinculaveisDeOrcamentos,
  itensVinculaveisDePlanos,
  mensagemCancelamentoComRecebido,
  payloadVinculoEvolucao,
} from "./evolucao-vinculo-cancelamento.ts";
import { traduzirDescricaoAuditoria } from "../pages/Auditoria/traducao-auditoria.ts";

test("prévia 500 em 3x soma 500,00 e o rótulo mostra os valores reais", () => {
  const previa = previaParcelasCentavos(50000, 3);
  assert.deepEqual(previa, [16667, 16667, 16666]);
  assert.equal(previa.reduce((a, b) => a + b, 0), 50000);
  const rotulo = rotuloParcelamento(50000, 3);
  assert.match(rotulo, /2x de R\$\s?166,67/);
  assert.match(rotulo, /1x de R\$\s?166,66/);
  assert.doesNotMatch(rotulo, /nas demais/);
  // Preserva o provado: 450 em 2x e 100 em 3x.
  assert.equal(rotuloParcelamento(45000, 2), "2x de R$ 225,00");
  assert.deepEqual(previaParcelasCentavos(10000, 3), [3334, 3333, 3333]);
});

test("saldo restante em centavos, sem float exposto no campo", () => {
  // Float que vazava para o campo de recebimento na varredura 11.
  assert.equal(textoInputSaldo(111.11000061035156), "111.11");
  assert.equal(saldoParcelaCentavos({ saldo: 111.11000061035156 }), 11111);
  assert.equal(saldoRestanteCentavos(500, 166.67), 33333);
  assert.equal(saldoRestanteCentavos("500,00", "500,00"), 0);
  assert.equal(
    saldoParcelaCentavos({ valor: 500, valorPago: 200 }),
    30000,
  );
  assert.equal(textoInputSaldo(0), "");
});

test("desconto maior que o total é erro claro na prévia, sem clamp", () => {
  const erro = totalComDescontoCentavos(50000, 60000);
  assert.match(erro.erroDesconto, /desconto de R\$\s?600,00 é maior/);
  const ok = totalComDescontoCentavos(50000, 5000);
  assert.equal(ok.totalCentavos, 45000);
  assert.equal(ok.erroDesconto, null);
});

test("seletor filtra de fato ao digitar (não só ordena)", () => {
  const pacientes = [
    { nome: "Maria Silva", telefone: "61999990000" },
    { nome: "João Pedro", telefone: "61888880000" },
    { nome: "Mariana Costa", telefone: "61777770000" },
  ];
  const filtrados = filtrarOpcoesSeletor(
    pacientes,
    "maria sil",
    (p) => `${p.nome} ${p.telefone}`,
  );
  assert.deepEqual(filtrados.map((p) => p.nome), ["Maria Silva"]);
  assert.equal(
    filtrarOpcoesSeletor(pacientes, "joao", (p) => p.nome).length,
    1,
  );
  assert.equal(filtrarOpcoesSeletor(pacientes, "zzz", (p) => p.nome).length, 0);
  assert.equal(filtrarOpcoesSeletor(pacientes, "", (p) => p.nome).length, 3);
});

test("placeholder Harmonizador/Biomédico sem CRO/12345/GO/Cirurgiã-dentista", () => {
  for (const profissao of ["HARMONIZADOR", "BIOMEDICO"]) {
    const ph = placeholdersRegistroProfissional(profissao, "HARMONIZACAO");
    const tudo = Object.values(ph).join(" ");
    assert.doesNotMatch(tudo, /CRO|12345|\bGO\b|Cirurgiã-dentista/);
  }
  assert.match(
    placeholdersRegistroProfissional("BIOMEDICO", "HARMONIZACAO").conselho,
    /CRBM/,
  );
  // Odontologia mantém o exemplo dela; sem área, neutro.
  assert.match(
    placeholdersRegistroProfissional("DENTISTA", "ODONTOLOGIA").conselho,
    /CRO/,
  );
  assert.doesNotMatch(
    Object.values(placeholdersRegistroProfissional("", null)).join(" "),
    /CRO|CRBM|12345/,
  );
});

test("vínculo: itens abertos compatíveis de plano e orçamento", () => {
  const dePlanos = itensVinculaveisDePlanos([
    {
      status: "APROVADO",
      itens: [
        { id: "p1", status: "PENDENTE", procedimentoId: "proc1", procedimentoNome: "Restauração", valorTotal: 500 },
        { id: "p2", status: "CONCLUIDO", procedimentoId: "proc1", procedimentoNome: "Restauração", valorTotal: 500 },
      ],
    },
  ]);
  const deOrcamentos = itensVinculaveisDeOrcamentos([
    {
      status: "APROVADO",
      titulo: "Tratamento",
      itens: [
        { id: "o1", procedimento: "Restauração", procedimentoId: "proc1", quantidade: 1, valorUnitario: 500 },
      ],
    },
    {
      status: "CANCELADO",
      itens: [{ id: "o2", procedimento: "Restauração", quantidade: 1, valorUnitario: 500 }],
    },
  ]);
  const todos = [...dePlanos, ...deOrcamentos];
  assert.deepEqual(todos.map((i) => i.chave), ["plano:p1", "orcamento:o1"]);
  assert.equal(itensVinculaveisCompativeis(todos, "proc1").length, 2);
  assert.equal(itensVinculaveisCompativeis(todos, "outro", "Clareamento").length, 0);
  assert.deepEqual(payloadVinculoEvolucao("plano:p1"), {
    planoTratamentoItemId: "p1",
  });
  assert.deepEqual(payloadVinculoEvolucao("orcamento:o1"), {
    orcamentoItemId: "o1",
  });
  assert.deepEqual(payloadVinculoEvolucao(""), {});
  assert.equal(ehConflitoVinculoEvolucao({ codigo: "EVOLUCAO_JA_ORCADO" }), true);
  assert.equal(ehConflitoVinculoEvolucao({ codigo: "OUTRO" }), false);
});

test("cancelamento mostra valores reais e 409 orienta estornar", () => {
  const linhas = detalhesCancelamentoEvolucao({
    titulo: "Restauração — Paciente",
    totalPontosPorProduto: [
      { produtoNome: "Resina A2", quantidadeTotal: 2, unidade: "un" },
    ],
    previaCancelamento: {
      contaReceber: { valorTotal: 500, valorPago: 200, saldo: 300 },
      valorProducao: 500,
      valorRepasse: 200,
    },
  }).join("\n");
  assert.match(linhas, /Resina A2: 2 un/);
  assert.match(linhas, /R\$\s?500,00/);
  assert.match(linhas, /já recebido R\$\s?200,00/);
  assert.match(linhas, /repasse de R\$\s?200,00/);

  const mensagem = mensagemCancelamentoComRecebido(409, {
    codigo: "CANCELAMENTO_COM_RECEBIMENTO",
    erro: "Conta com recebimento.",
    valorRecebido: 200,
  });
  assert.match(mensagem, /estorne o recebimento/);
  assert.match(mensagem, /Financeiro/);
  assert.equal(mensagemCancelamentoComRecebido(500, { erro: "x" }), null);
});

test("auditoria: descrição não contradiz a ação gravada", () => {
  const texto = traduzirDescricaoAuditoria({
    acao: "CANCELAR",
    modulo: "EVOLUCOES",
    entidade: "evolucao",
    descricao: "Equipe cadastrou a evolução clínica do paciente.",
    usuarioNome: "Maria",
  });
  assert.match(texto, /cancelou/);
  assert.doesNotMatch(texto, /cadastrou/);
  const ok = traduzirDescricaoAuditoria({
    acao: "CRIAR",
    modulo: "PACIENTES",
    entidade: "paciente",
    descricao: "Maria cadastrou o paciente João.",
    usuarioNome: "Maria",
  });
  assert.match(ok, /cadastrou o paciente/);
});
