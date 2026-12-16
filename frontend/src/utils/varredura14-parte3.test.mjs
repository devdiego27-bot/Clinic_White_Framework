// Varredura 14 — frente 3 (frontend): permissões de papel menor
// por rota direta e contrato da baixa de parcela nos dois lugares.
// Fonte (permissoes.ts importa .tsx, não roda em node --test); a
// barreira de verdade é o backend, provada em
// backend/tests/varredura14-parte3-semprova.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

test("rota direta: AuthorizedRoute barra perfil, área e módulo individual", () => {
  const rota = ler("../components/AuthorizedRoute.tsx");
  // Sem login -> /login; perfil fora da lista -> rota inicial do
  // papel (não tela quebrada); área não permitida -> idem; módulo
  // individual não liberado -> idem.
  assert.match(rota, /if \(!usuario\)/);
  assert.match(rota, /!perfisPermitidos\.includes\(\s*usuario\.perfil/);
  assert.match(rota, /!usuario\s*\.areasAcesso\s*\.includes\(/);
  assert.match(rota, /usuarioPodeAcessarIndividual\(/);
  assert.match(rota, /obterRecursoPorRota\(/);
});

test("rota direta: usuários/auditoria só ADMIN; financeiro/relatórios ADMIN+FINANCEIRO", () => {
  const app = ler("../App.tsx");
  const permissoes = ler("./permissoes.ts");
  // Mapa recurso->perfis (fonte do menu e da rota inicial).
  assert.match(permissoes, /USUARIOS: \[\s*"ADMIN",\s*\]/);
  assert.match(permissoes, /AUDITORIA: \[\s*"ADMIN",\s*\]/);
  assert.match(permissoes, /GESTAO_FINANCEIRA: \[\s*"ADMIN",\s*"FINANCEIRO",\s*\]/);
  assert.match(permissoes, /RELATORIOS: \[\s*"ADMIN",\s*"FINANCEIRO",\s*\]/);
  // Grupos de rota no App: /usuarios e /auditoria dentro do grupo
  // só-ADMIN; /financeiro e /relatorios no ADMIN+FINANCEIRO.
  const grupoAdmin = app.slice(app.lastIndexOf('perfisPermitidos={[\n                    "ADMIN",\n                  ]}'));
  assert.match(grupoAdmin, /path="\/usuarios"/);
  assert.match(grupoAdmin, /path="\/auditoria"/);
  assert.match(app, /path="\/financeiro"/);
  assert.match(app, /path="\/relatorios"/);
});

test("baixa de parcela: clique duplo travado nos dois lugares (salvando desabilita)", () => {
  const modal = ler("../components/FluxoModulos/BaixaParcelaReceberModal.tsx");
  assert.match(modal, /disabled=\{salvando\}/);
  assert.match(modal, /if \(!salvando\) onFechar\(\)/);
  const gestao = ler("../components/FluxoModulos/ContasReceberGestao.tsx");
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  // Os dois lugares ligam o estado salvando no mesmo modal.
  assert.match(gestao, /salvando=\{salvando\}/);
  assert.match(ficha, /salvando=\{salvandoPagamento\}/);
  assert.match(gestao, /setSalvando\(true\)/);
  assert.match(ficha, /setSalvandoPagamento\(true\)/);
});
