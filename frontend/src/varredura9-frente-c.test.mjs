// Testes estáticos da varredura 9, frente C (listas atualizadas,
// padronização restante e texto). Rodar a partir de frontend/:
// node --test src/varredura9-frente-c.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const ler = (...partes) =>
  readFileSync(join(SRC, ...partes), "utf8").replace(/\r\n/g, "\n");

test("6: anamnese/parcela/usuários atualizam a tela na hora, sem depender só da recarga", () => {
  const anamnese = ler("pages/PacienteDetalhes/AnamnesePaciente/index.tsx");
  assert.match(anamnese, /aplicarAnamneseLocal\(salva\)/);
  assert.match(anamnese, /aplicarAnamneseLocal\(finalizada\)/);
  assert.match(anamnese, /sequenciaCargaRef/);

  const financeiro = ler("pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  assert.match(financeiro, /saldoRestante/);
  assert.match(financeiro, /parcelasVencidas:/);
  assert.match(financeiro, /sequenciaCargaRef/);

  const receber = ler("components/FluxoModulos/ContasReceberGestao.tsx");
  assert.match(receber, /baixaFeita/);
  assert.match(receber, /aoAtualizarResumo\?\.\(resumoAtualizado\)/);

  const usuarios = ler("pages/Usuarios/index.tsx");
  // Sucesso só depois de recarregar; status otimista com contadores.
  assert.ok(
    usuarios.indexOf("await carregarUsuarios();\n\n      await Swal.fire({") <
      usuarios.indexOf('tituloSucesso = "Usuário criado"') + 2000,
  );
  assert.match(usuarios, /ativos: Math\.max\(0, atual\.ativos \+ delta\)/);
  assert.match(usuarios, /sequenciaCargaRef/);
});

test("7: tabelas sem sticky/anywhere, título sem corte, drawer centralizado, data na largura da coluna", () => {
  for (const arquivo of [
    "pages/Produtos/produtos.css",
    "components/ModuloCrudGenerico/modulo-crud-generico.css",
    "pages/Orcamentos/orcamentos.css",
    "pages/Marketing/marketing.css",
  ]) {
    const css = ler(arquivo);
    assert.ok(!css.includes("position: sticky"), arquivo);
    // anywhere só pode restar fora de tabela (opção de seletor).
    for (const linha of css.split("\n")) {
      if (linha.includes("overflow-wrap: anywhere")) {
        assert.ok(!/table|tabela|th,|td/.test(linha), arquivo);
      }
    }
  }
  const design = ler("design-system.css");
  assert.match(design, /line-height: 1\.08 !important/);
  // Varredura 10: data ocupa a largura da coluna, igual aos demais
  // campos (o teto de 220px deixava o campo estreito/desalinhado).
  assert.match(
    design,
    /input\[type="date"\],\s*\nmain input\[type="datetime-local"\],[\s\S]{0,160}width: 100% !important/,
  );
  assert.match(design, /patient-form-drawer, \.marketing-drawer/);
  assert.match(design, /place-items: center !important/);

  const confirmacoes = ler("pages/CentralConfirmacoes/central-confirmacoes.css");
  assert.match(confirmacoes, /auto-fit, minmax\(min\(210px, 100%\), 1fr\)\)/);
  assert.ok(!confirmacoes.includes("repeat(3, minmax(0, 1fr))"));

  const agendaCss = ler("pages/Agenda/agenda.css");
  assert.match(agendaCss, /agenda-field:has\(\[role="listbox"\]\)/);

  const protegido = ler("components/ProtectedRoute.tsx");
  assert.match(protegido, /contextoTenant \? \(/);
});

test("8: texto sem eyebrow inglês, enum cru, STATUS duplicado; agenda valida ano e preserva título", () => {
  for (const arquivo of [
    "pages/Marketing/index.tsx",
    "pages/Marketing/MetaCallback.tsx",
    "pages/Usuarios/index.tsx",
  ]) {
    assert.ok(!ler(arquivo).includes("Marketing Intelligence"), arquivo);
  }
  const aprovacao = ler("components/FluxoModulos/AprovacaoOrcamentoModal.tsx");
  assert.ok(!aprovacao.includes("{parcela.status}"));
  assert.match(aprovacao, /formatarValorClinica\(parcela\.status\)/);

  const crud = ler("components/ModuloCrudGenerico/index.tsx");
  assert.match(crud, /rotuloIndicadorRegistro/);
  assert.ok(!crud.includes("<th>Status</th>"));
  assert.match(ler("pages/ProdutoLote/index.tsx"), /"rotuloIndicadorRegistro": "Validade"/);

  const agenda = ler("pages/Agenda/index.tsx");
  assert.match(agenda, /dataHoraInputValida\(formularioAgendamento\.inicio\)/);
  assert.match(agenda, /dataHoraInputValida\(formularioBloqueio\.inicio\)/);
  assert.match(agenda, /max="2100-12-31T23:59"/);
  assert.match(agenda, /atual\.titulo === atual\.procedimento/);
  assert.ok(!agenda.includes("titulo: procedimento\n          ? procedimento.nome"));
});
