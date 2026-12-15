// Varredura 13 — parte 3 (visual/duplicidades).
// Rodar: node --test src/utils/varredura13-parte3.test.mjs
// (a partir de frontend/). Lógica pura + contratos de fonte que
// travam: mensagem junto à ação (padrão único), um botão de recibo
// por pagamento, baixa em componente único, checkbox padrão,
// combobox sem corte e histórico do plano sem sobreposição.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { validarBaixaParcela } from "./baixa-parcela.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("baixa de parcela: zero, negativo e acima do saldo são recusados na validação única", () => {
  const base = {
    formaPagamento: "Pix",
    dataPagamento: "2026-12-15",
    saldoCentavos: 30000,
    temFormasCadastradas: true,
  };
  assert.match(validarBaixaParcela({ ...base, valorTexto: "0" }), /maior que zero/);
  assert.match(validarBaixaParcela({ ...base, valorTexto: "-10" }), /maior que zero/);
  assert.match(validarBaixaParcela({ ...base, valorTexto: "300.01" }), /não pode ser maior que o saldo/);
  assert.equal(validarBaixaParcela({ ...base, valorTexto: "300" }), null);
});

test("baixa de parcela: mesmo componente/modal na ficha e na Gestão Financeira", () => {
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  const gestao = ler("../components/FluxoModulos/ContasReceberGestao.tsx");
  const modal = ler("../components/FluxoModulos/BaixaParcelaReceberModal.tsx");
  for (const fonte of [ficha, gestao]) {
    assert.match(fonte, /BaixaParcelaReceberModal/);
    assert.match(fonte, /erroExterno=/);
  }
  // Validação mora no modal único, não duplicada nos chamadores.
  assert.match(modal, /validarBaixaParcela/);
  assert.doesNotMatch(ficha, /function validarBaixaParcela/);
  assert.doesNotMatch(gestao, /function validarBaixaParcela/);
});

test("recibo: um só botão por pagamento na parcela (sem o duplicado da parcela paga)", () => {
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  const ocorrencias = ficha.match(/rotuloAcaoReciboPagamento\(/g) || [];
  // 1 definição + 1 uso no histórico de pagamentos da parcela.
  assert.equal(ocorrencias.length, 2);
  assert.doesNotMatch(ficha, /parcela\.status === "PAGA" && !modoProfissional && \(\(\) =>/);
});

test("mensagem junto à ação: padrão único nas telas longas das duas áreas, sem alerta só no topo", () => {
  const telas = [
    "../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx",
    "../pages/PacienteDetalhes/RecibosPaciente/index.tsx",
    "../pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
    "../pages/PacienteDetalhes/ProntuarioPaciente/index.tsx",
    "../pages/PacienteDetalhes/AnamnesePaciente/index.tsx",
    "../pages/PacienteDetalhes/OdontologiaPaciente/AnamneseOdontologica/index.tsx",
    "../pages/PacienteDetalhes/OdontologiaPaciente/PlanoTratamentoOdontologico.tsx",
    "../components/FluxoModulos/ContasReceberGestao.tsx",
    "../components/FluxoModulos/BaixaParcelaReceberModal.tsx",
    "../components/FluxoModulos/AprovacaoOrcamentoModal.tsx",
  ];
  for (const tela of telas) {
    assert.match(ler(tela), /<MensagemAcao /, tela);
  }
  const financeiro = ler(telas[0]);
  assert.doesNotMatch(financeiro, /profile-alert success/);
  assert.doesNotMatch(financeiro, /finance-area-header"\)\s*\n?\s*\.scrollIntoView/);
  // Erro de salvar/vincular/cancelar recibo dentro do próprio modal.
  const recibos = ler(telas[1]);
  assert.equal((recibos.match(/<MensagemAcao erro=\{erro\} \/>/g) || []).length, 3);
});

test("anamnese: aviso de divergência de saúde geral nas duas áreas", () => {
  for (const tela of [
    "../pages/PacienteDetalhes/AnamnesePaciente/index.tsx",
    "../pages/PacienteDetalhes/OdontologiaPaciente/AnamneseOdontologica/index.tsx",
  ]) {
    assert.match(ler(tela), /AvisoDivergenciaSaudeGeral/);
    assert.match(ler(tela), /divergenciasSaudeGeral/);
  }
});

test("checkbox sem acesso: regra de campo não atinge checkbox e tamanho é o padrão do sistema", () => {
  const usuarios = ler("../pages/Usuarios/usuarios.css");
  assert.match(usuarios, /\.users-modal-form input:not\(\[type="checkbox"\]\)/);
  assert.doesNotMatch(usuarios, /^\.users-modal-form input,$/m);
  const design = ler("../design-system.css");
  assert.match(design, /main input\[type="checkbox"\][\s\S]*?width: 18px !important/);
});

test("modal Gerar recibo: combobox de profissional encolhe sem cortar", () => {
  const acoes = ler("../pages/PacienteDetalhes/RecibosPaciente/ReciboDocumentoAcoes.tsx");
  assert.match(acoes, /className="recibos-profissional-select"/);
  const css = ler("../pages/PacienteDetalhes/RecibosPaciente/recibos-paciente.css");
  assert.match(css, /\.recibos-profissional-select \{[^}]*min-width: 0/);
  assert.match(css, /\.recibos-form-grid select \{[^}]*min-width: 0/);
});

test("histórico do plano: título quebra dentro do cartão, sem sobrepor status/data", () => {
  const css = ler(
    "../pages/PacienteDetalhes/OdontologiaPaciente/plano-tratamento-odontologico.css",
  );
  assert.match(
    css,
    /\.plano-tratamento-cartao-abrir > strong \{[^}]*overflow-wrap: anywhere/,
  );
  assert.match(css, /\.plano-tratamento-cartao-abrir footer \{[^}]*flex-wrap: wrap/);
});

test("desconto de 100% na tela: aprovação aceita zero como cortesia e mostra sem conta", () => {
  const modal = ler("../components/FluxoModulos/AprovacaoOrcamentoModal.tsx");
  assert.match(modal, /valorNumerico < 0/);
  assert.match(modal, /cortesia \(valor zero\)/);
  assert.match(modal, /valorTotal: valorNumerico,/);
});
