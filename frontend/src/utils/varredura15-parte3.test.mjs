// Varredura 15 — frente 3 (frontend): auditoria nomeando a
// reversão produção/repasse e visual de cartão (nome do paciente
// e título sem corte/sobreposição, aceite do plano anterior fora
// da tela de novo plano).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { traduzirDescricaoAuditoria } from "../pages/Auditoria/traducao-auditoria.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

test("auditoria varredura 15: descrição com Produção/repasse 450/180 não vira genérica", () => {
  const texto = traduzirDescricaoAuditoria({
    acao: "CANCELAR",
    modulo: "CONTAS_RECEBER",
    entidade: "conta a receber",
    descricao:
      "Diego cancelou conta a receber “Procedimento”. Produção/repasse revertidos junto: 1 produção(ões) de R$ 450,00, repasse de R$ 180,00 cancelado(s) (fora dos totais).",
    usuarioNome: "Diego",
    nomeRegistro: "Procedimento",
  });
  assert.match(texto, /Produção\/repasse revertidos/);
  assert.match(texto, /450,00/);
  assert.match(texto, /180,00/);
  // Rota de verdade continua reconstruída (não vaza bastidor).
  const tecnica = traduzirDescricaoAuditoria({
    acao: "CANCELAR",
    modulo: "CONTAS_RECEBER",
    entidade: "conta a receber",
    descricao: "Diego executou PATCH em /api/contas-receber/abc/cancelar",
    usuarioNome: "Diego",
  });
  assert.doesNotMatch(tecnica, /\/api\//);
  assert.match(tecnica, /cancelou conta a receber/);
});

test("visual varredura 15: padrão compartilhado quebra nome/título de cartão sem ellipsis", () => {
  const ds = ler("../design-system.css");
  const secao = ds.slice(ds.indexOf("Varredura 15: título/nome em cartão"));
  assert.ok(secao.length > 0, "seção varredura 15 no design-system");
  // Título de cartão (h2/h3/h4) e nome do paciente nos cartões
  // nomeados: quebra entre palavras, sem nowrap/ellipsis/altura
  // fixa cortando, contêiner com min-width:0 (sem sobrepor).
  assert.match(secao, /main :is\(h2, h3, h4\)/);
  for (const seletor of [
    ".agenda-upcoming-description strong",
    ".confirmation-patient-header a",
    ".patients-dashboard-list-item strong",
    ".patients-ranking-item strong",
    ".patients-person-copy strong",
    ".plano-tratamento-cartao-abrir > strong",
  ]) {
    assert.ok(secao.includes(seletor), `seletor ${seletor} no padrão`);
  }
  assert.match(secao, /white-space: normal !important/);
  assert.match(secao, /text-overflow: clip !important/);
  assert.match(secao, /overflow-wrap: break-word/);
  assert.match(secao, /min-width: 0/);
});

test("visual varredura 15: aceite do plano anterior não vaza para novo plano", () => {
  const plano = ler(
    "../pages/PacienteDetalhes/OdontologiaPaciente/PlanoTratamentoOdontologico.tsx",
  );
  // Iniciar novo plano limpa plano, mensagens e fluxo residual.
  const iniciar = plano.slice(
    plano.indexOf("async function iniciarNovoPlano()"),
    plano.indexOf("function cancelarNovoPlano()"),
  );
  assert.match(iniciar, /setPlanoSelecionado\(\s*null,\s*\)/);
  assert.match(iniciar, /setModoNovoPlano\(\s*true,\s*\)/);
  assert.match(iniciar, /setErro\(\s*"",\s*\)/);
  assert.match(iniciar, /setSucesso\(\s*"",\s*\)/);
  assert.match(iniciar, /setFluxoFinanceiroConclusao\(\s*null,\s*\)/);
  // Aceite, assinatura e alertas de aceite só fora do modo novo.
  const guardas = plano.match(/!modoNovoPlano &&/g) || [];
  assert.ok(
    guardas.length >= 5,
    `guardas !modoNovoPlano: ${guardas.length}`,
  );
  assert.match(
    plano,
    /!modoNovoPlano &&\s*planoSelecionado && \(\s*<AceitePlanoTratamentoOdontologico/,
  );
  assert.match(plano, /key=\{\s*planoSelecionado\.id\s*\}/);
  // Formulário remonta em novo plano (DOM do anterior não fica).
  assert.match(plano, /"novo-plano"/);
});
