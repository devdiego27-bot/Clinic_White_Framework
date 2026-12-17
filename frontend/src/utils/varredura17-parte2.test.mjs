// Varredura 17 — parte 2 (frontend): cards atualizam na hora,
// subtítulos didáticos fora, tabelas cabem a 1257px/celular,
// motivo opcional no desfazer, auditoria sem comparação genérica,
// profissional sem acesso sem e-mail/senha, estorno de estoque
// distinguível e saldo de conta cancelada "—".
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { saldoExibidoContaCancelada } from "./atualizacao-financeira.ts";
import { traduzirValorAuditoria } from "../pages/Auditoria/traducao-auditoria.ts";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

function fontes(raiz) {
  return readdirSync(new URL(raiz, import.meta.url), { recursive: true })
    .filter((nome) => /\.(tsx|ts)$/.test(nome) && !/Homologacao|GuiaTela|\.test\./.test(nome))
    .map((nome) => ler(`${raiz}/${nome}`))
    .join("\n");
}

test("saldo de conta cancelada exibido 0/—", () => {
  assert.equal(saldoExibidoContaCancelada("CANCELADA", "R$ 450,00"), "—");
  assert.equal(saldoExibidoContaCancelada("CANCELADO", "R$ 450,00"), "—");
  assert.equal(saldoExibidoContaCancelada("PENDENTE", "R$ 450,00"), "R$ 450,00");
  for (const arquivo of [
    "../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx",
    "../pages/GestaoFinanceira/index.tsx",
    "../components/FluxoModulos/ContasReceberGestao.tsx",
  ]) {
    assert.match(ler(arquivo), /saldoExibidoContaCancelada/, arquivo);
  }
});

test("auditoria sem Comparação: Em branco → Detalhe registrado", () => {
  assert.equal(traduzirValorAuditoria(null), "—");
  assert.equal(traduzirValorAuditoria(undefined), "—");
  const objeto = traduzirValorAuditoria({ status: "CANCELADO", valorPagar: 180, motivo: "erro de lançamento" });
  assert.match(objeto, /Cancelado/);
  assert.match(objeto, /180/);
  assert.doesNotMatch(objeto, /Detalhe registrado|Em branco/);
  assert.doesNotMatch(ler("../pages/Auditoria/traducao-auditoria.ts"), /"Detalhe registrado"|"Em branco"/);
});

test("cards/contagens atualizam sem reload após toda ação de dinheiro", () => {
  const telas = {
    financeiro: ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx"),
    gestao: ler("../pages/GestaoFinanceira/index.tsx"),
    receber: ler("../components/FluxoModulos/ContasReceberGestao.tsx"),
    producao: ler("../pages/ProducaoRepasse/index.tsx"),
    fechamentos: ler("../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx"),
    dashboard: ler("../pages/DashboardFinanceiro/index.tsx"),
    recibos: ler("../pages/PacienteDetalhes/RecibosPaciente/index.tsx"),
  };
  for (const [nome, fonte] of Object.entries(telas)) {
    assert.match(fonte, /aoAtualizarFinanceiro/, `${nome} assina atualização`);
  }
  for (const origem of [
    "receber", "estornar-recebimento", "cancelar-conta-receber",
    "fechar-repasse", "desfazer-fechamento", "pagar-repasse-ou-conta",
    "estornar-pagamento", "recibo", "cancelar-recibo", "liberar-repasse",
    "fechamento-procedimento",
  ]) {
    const tudo = Object.values(telas).join("\n") +
      ler("../pages/GestaoFinanceira/EditarContaPagarModal/index.tsx") +
      ler("../pages/PacienteDetalhes/FinanceiroPaciente/FechamentoProcedimentos/index.tsx");
    assert.ok(tudo.includes(`notificarAtualizacaoFinanceira("${origem}")`), origem);
  }
  // Causa raiz Gestão: nenhum aviso ao pai dentro de updater de estado.
  assert.doesNotMatch(telas.receber, /setResposta\(\(atual\) => \{[\s\S]*?aoAtualizarResumo/);
});

test("subtítulos didáticos e textos instrucionais ausentes do sistema inteiro", () => {
  const tudo = fontes("..") + fontes("../../../agenda-pwa/src").replaceAll("../", "");
  for (const frase of [
    "Acompanhe os procedimentos produzidos",
    "Acompanhe a produção clínica",
    "Clique em um horário vazio para agendar",
    "Arraste um evento para reagendar",
    "Selecione um procedimento da lista para vincular",
    "Selecione o produto do estoque para a baixa automática",
    "Clique no mapa para marcar",
    "o PDF será gerado e baixado",
    "Conta gerada automaticamente por compra",
    "gerada automaticamente por um fechamento",
    "Analise exatamente o que quiser",
    "recomendações são consultivas",
    "Sem a conexão, nenhum número é exibido",
    "botão de conectar libera depois do checklist",
    "Use este campo para criar uma subcategoria",
    "Cadastro dos procedimentos utilizados exclusivamente",
    "Gestão completa para uma clínica extraordinária",
    "Toque no atendimento",
    "Avaliação dentária, registros e histórico clínico",
    "Receita, atestado, exames, termos, PDFs e assinaturas",
    "Novos procedimentos do plano aparecerão aqui",
    "A conta a receber será criada automaticamente",
    "Crie o primeiro pedido ou ajuste os filtros",
    "assim o paciente recebe",
    "Gerencie ", "Personalize ", "Controle entradas",
  ]) {
    assert.ok(!tudo.includes(frase), `frase presente: ${frase}`);
  }
});

test("tabelas cabem a 1257px e no celular, sem sticky sobrepondo ações", () => {
  const css = ler("../design-system.css");
  const camada = css.slice(css.indexOf("Varredura 17: tabela cabe"));
  assert.match(camada, /min-width: 0 !important/);
  assert.match(camada, /table-layout: fixed !important/);
  assert.match(camada, /position: static !important/);
  assert.match(camada, /overflow-x: hidden !important/);
  assert.match(camada, /@media \(max-width: 1400px\)/);
  assert.match(camada, /@media \(max-width: 900px\)/);
});

test("desfazer fechamento pede motivo opcional, envia e exibe", () => {
  for (const arquivo of [
    "../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
    "../pages/GestaoFinanceira/EditarContaPagarModal/index.tsx",
  ]) {
    const fonte = ler(arquivo);
    assert.match(fonte, /motivoOpcional: true/, arquivo);
    assert.match(fonte, /desfazerFechamentoRepasse\([^,]+, motivo \|\| undefined\)/, arquivo);
  }
  assert.match(ler("../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx"), /Motivo: \{fechamento\.motivoCancelamento\}/);
  assert.match(ler("./dialogo-interno.ts"), /\(opcional\)/);
});

test("profissional sem acesso não exige e-mail/senha; com acesso exige", () => {
  const fonte = ler("../pages/Usuarios/index.tsx");
  assert.match(fonte, /Sem acesso ao sistema/);
  assert.match(fonte, /\{!formulario\.semAcesso && \(\s*<label className="users-field-wide">/);
  assert.match(fonte, /email: formulario\.semAcesso\s*\? ""/);
  assert.match(fonte, /senha: formulario\.semAcesso \? "" : formulario\.senha/);
  assert.match(fonte, /!formulario\.semAcesso &&\s*!formulario\s*\.email/);
});

test("opções de estorno de estoque distinguíveis por produto/lote/qtd/data", () => {
  const config = ler("../pages/MovimentacaoEstoque/index.tsx");
  assert.match(config, /"camposRotulo": \["produto\.nome", "produtoNome", "tipoMovimentacao", "numeroLote", "quantidade", "createdAt"\]/);
  const crud = ler("../components/ModuloCrudGenerico/index.tsx");
  assert.match(crud, /rotuloCompostoOpcao/);
  assert.match(crud, /Lote \$\{String\(valor\)\}/);
  assert.match(crud, /Qtd\. /);
});
