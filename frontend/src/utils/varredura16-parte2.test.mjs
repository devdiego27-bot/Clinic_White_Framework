// Varredura 16 — parte 2 (frontend): textos explicativos fora,
// desfazer fechamento, cards com total real, centavos formatados,
// modal de evolução cortesia, Assinar com feedback e Fechar do
// orçamento sempre visível.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { textoInputMoedaPtBr } from "./moeda-centavos.ts";
import { detalhesCancelamentoEvolucao } from "./evolucao-vinculo-cancelamento.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

test("centavos internos não vazam: 33.34000015258789 vira 33,34", () => {
  assert.equal(textoInputMoedaPtBr(33.34000015258789), "33,34");
  assert.equal(textoInputMoedaPtBr(500), "500,00");
  assert.equal(textoInputMoedaPtBr(0), "");
  assert.equal(textoInputMoedaPtBr(0, { zero: true }), "0,00");
  assert.equal(textoInputMoedaPtBr(null), "");
  assert.equal(textoInputMoedaPtBr("1234.56"), "1.234,56");
});

test("modal cancelar evolução cortesia não cita conta do orçamento parcial", () => {
  const linhas = detalhesCancelamentoEvolucao({
    previaCancelamento: {
      producao: { valorCobrado: 0 },
      contas: [
        {
          origem: "ORCAMENTO",
          valorTotal: 450,
          saldo: 450,
          recebido: 0,
          seraCancelada: false,
        },
      ],
    },
    orcamentoItemId: "item-1",
  });
  assert.ok(
    !linhas.some((linha) => /450/.test(linha)),
    `não cita 450: ${linhas.join(" | ")}`,
  );
  assert.ok(linhas.some((linha) => /Cortesia/.test(linha)));
});

test("modal cancelar evolução com recebimento real continua citando o bloqueio", () => {
  const linhas = detalhesCancelamentoEvolucao({
    previaCancelamento: {
      producao: { valorCobrado: 0 },
      contas: [
        {
          origem: "ORCAMENTO",
          valorTotal: 450,
          saldo: 350,
          recebido: 100,
          seraCancelada: false,
        },
      ],
    },
    orcamentoItemId: "item-1",
  });
  assert.ok(linhas.some((linha) => /100,00/.test(linha)));
});

test("cards de fechamento exibem total real, nunca valorTotal de tabela", () => {
  const fonte = ler(
    "../pages/PacienteDetalhes/FinanceiroPaciente/FechamentoProcedimentos/index.tsx",
  );
  assert.match(fonte, /valorRealItemCentavos/);
  assert.match(fonte, /valorFinalHerdadoFechamento/);
  assert.doesNotMatch(fonte, /moeda\(\s*item\.valorTotal/);
});

test("desfazer fechamento: histórico e conta a pagar chamam a rota real", () => {
  const servico = ler("../services/fechamento-repasse-profissional.ts");
  assert.match(
    servico,
    /\/producao-profissional\/fechamentos\/\$\{encodeURIComponent\(fechamentoId\)\}\/desfazer/,
  );
  const historico = ler(
    "../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
  );
  assert.match(historico, /Desfazer fechamento/);
  assert.match(historico, /estorne o pagamento do repasse/);
  const conta = ler(
    "../pages/GestaoFinanceira/EditarContaPagarModal/index.tsx",
  );
  assert.match(conta, /Desfazer fechamento/);
  assert.match(conta, /desfazerFechamentoRepasse/);
});

test("declaração prévia: contexto autenticado identifica a clínica sem contexto público", () => {
  const auth = ler("../contexts/AuthContext.tsx");
  assert.match(auth, /configuracaoClinica\?\.nomeClinica/);
  assert.match(auth, /nomeClinica: configuracaoClinica\.nomeClinica/);
});

test("Assinar com feedback junto ao card e rótulo Assinando", () => {
  const fonte = ler(
    "../pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.match(fonte, /feedbackAssinar/);
  assert.match(fonte, /"Assinando\.\.\."/);
  assert.match(fonte, /Selecione um modelo para assinar\/emitir/);
});

test("Fechar do orçamento: toolbar fixa e documento rola dentro do modal", () => {
  const css = ler(
    "../pages/PacienteDetalhes/OrcamentosPaciente/Orcamentos-formulario.css",
  );
  assert.match(css, /\.budget-preview-modal-content \{[^}]*max-height: calc\(100dvh - 50px\)/s);
  assert.match(css, /\.budget-preview-toolbar \{\s*flex: 0 0 auto;/);
  assert.match(css, /\.budget-preview-scroll \{[^}]*overflow: auto;/s);
});

test("textos explicativos inventariados ausentes das telas", () => {
  const proibidos = [
    "Como os cards somam",
    "Como o repasse é calculado",
    "Consolide produções liberadas",
    "Única tela de emissão",
    "Esta conta foi criada automaticamente pelo módulo",
    "Para pagamento parcial, informe somente",
    "Será integrado às compras e custos",
  ];
  const arquivos = [
    "../pages/ProducaoRepasse/index.tsx",
    "../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
    "../pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
    "../pages/GestaoFinanceira/EditarContaPagarModal/index.tsx",
    "../pages/GestaoFinanceira/index.tsx",
    "../components/FluxoModulos/BaixaParcelaReceberModal.tsx",
  ];
  for (const arquivo of arquivos) {
    const fonte = ler(arquivo);
    for (const frase of proibidos) {
      assert.ok(!fonte.includes(frase), `${frase} ainda em ${arquivo}`);
    }
  }
});
