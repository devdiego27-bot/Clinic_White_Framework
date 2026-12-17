// Varredura 18 — parte 2 (frontend): avatar único de iniciais
// (auditoria "DE" vazando, rodapé da barra lateral intermitente),
// status de cortesia (não "Cancelado"), recibo nunca emitido sem
// PDF e baixos (badge de fechamentos, "DesfeitoMotivo", busca de
// Usuários com 1ª letra cortada, editor juntando frases).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { iniciaisAvatar } from "./avatar-iniciais.ts";
import {
  classeStatusRepasse,
  ehStatusCortesia,
  nomeStatusRepasse,
} from "./status-repasse.ts";
import {
  quebrasPreservadas,
  textoComQuebrasDoHtml,
} from "./tamanho-fonte-editor.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

function fontes(raiz, extensoes) {
  return readdirSync(new URL(raiz, import.meta.url), { recursive: true })
    .filter(
      (nome) =>
        extensoes.test(nome) &&
        !/Homologacao|GuiaTela|\.test\./.test(nome),
    )
    .map((nome) => [nome, ler(`${raiz}/${nome}`)]);
}

test("avatar único: iniciais de pessoa/marca, fallback e uma palavra", () => {
  assert.equal(iniciaisAvatar("Diego Martins Florentino"), "DF");
  assert.equal(iniciaisAvatar("Marcella Caetano"), "MC");
  assert.equal(iniciaisAvatar("Diego"), "DI");
  assert.equal(iniciaisAvatar(null, "pessoa", "Sistema"), "SI");
  assert.equal(iniciaisAvatar(""), "?");
  assert.equal(
    iniciaisAvatar("Clínica Sorriso Validação", "marca"),
    "CS",
  );
  assert.equal(iniciaisAvatar("Clínica da Marcella", "marca"), "CM");
});

test("avatar único em todas as listas/topo/rodapé, sem ad-hoc divergente", () => {
  const tsx = fontes("..", /\.(tsx|ts)$/);
  const classesMortas =
    /auditoria-avatar|users-avatar|patients-list-avatar|patients-person-avatar|confirmation-patient-avatar|whatsapp-patient-avatar|ortodontia-patient-avatar|protese-patient-avatar|odonto-profile-avatar|patient-avatar|sidebar-user-avatar|sidebar-logo(?![a-z])|painel-dono-tenant-monogram/;
  for (const [nome, fonte] of tsx) {
    assert.doesNotMatch(fonte, classesMortas, nome);
    if (nome !== "components/AvatarIniciais.tsx") {
      assert.doesNotMatch(
        fonte,
        /function (obterIniciais|iniciaisDaMarca|obterIniciaisPerfil)/,
        nome,
      );
    }
  }
  const css = fontes("..", /\.css$/);
  for (const [nome, fonte] of css) {
    assert.doesNotMatch(fonte, classesMortas, nome);
  }
  // Quem usa: auditoria, usuários/profissionais, pacientes,
  // dashboard (pacientes+financeiro), topo/marca, rodapé, perfil.
  for (const arquivo of [
    "../pages/Auditoria/index.tsx",
    "../pages/Usuarios/index.tsx",
    "../pages/Pacientes/index.tsx",
    "../pages/DashboardPacientes/index.tsx",
    "../pages/DashboardFinanceiro/index.tsx",
    "../components/Sidebar.tsx",
    "../pages/Login/index.tsx",
    "../pages/CentralConfirmacoes/index.tsx",
    "../pages/WhatsApp/index.tsx",
    "../pages/Ortodontia/index.tsx",
    "../pages/LaboratorioProtese/index.tsx",
    "../pages/PacienteDetalhes/PacienteDetalhesHarmonizacao.tsx",
    "../pages/PacienteDetalhes/OdontologiaPaciente/index.tsx",
    "../pages/PainelDono/index.tsx",
  ]) {
    assert.match(ler(arquivo), /<AvatarIniciais/, arquivo);
  }
  const avatarCss = ler("../components/avatar-iniciais.css");
  assert.match(avatarCss, /display: inline-flex !important/);
  assert.match(avatarCss, /align-items: center !important/);
  assert.match(avatarCss, /justify-content: center !important/);
  assert.match(avatarCss, /flex: 0 0 var\(--avatar-tamanho\) !important/);
  assert.match(avatarCss, /white-space: nowrap !important/);
  // Causa raiz da auditoria corrigida na origem.
  const auditoriaCss = ler("../pages/Auditoria/auditoria.css");
  assert.doesNotMatch(auditoriaCss, /^\.auditoria-user-cell span \{/m);
  assert.match(auditoriaCss, /\.auditoria-user-cell > div > span/);
});

test("rodapé da barra lateral sempre visível: só a navegação rola", () => {
  const sidebar = ler("../components/Sidebar.tsx");
  assert.match(sidebar, /className="sidebar-scroll"/);
  const css = ler("../components/sidebar.css");
  assert.match(css, /\.main-sidebar \{[^}]*overflow: hidden;/s);
  assert.match(css, /\.sidebar-scroll \{[^}]*overflow-y: auto;/s);
  assert.match(css, /\.sidebar-footer \{[^}]*flex-shrink: 0;/s);
});

test("cortesia concluída exibe Cortesia, nunca Cancelado", () => {
  assert.equal(nomeStatusRepasse("CORTESIA"), "Cortesia");
  assert.equal(nomeStatusRepasse("CORTESIA_CONCLUIDA"), "Cortesia");
  assert.equal(nomeStatusRepasse("CANCELADO"), "Cancelado");
  assert.equal(ehStatusCortesia("CORTESIA"), true);
  assert.equal(ehStatusCortesia("CANCELADO"), false);
  assert.equal(classeStatusRepasse("CORTESIA"), "status-cortesia");
  assert.equal(
    classeStatusRepasse("CONCLUIDO_CORTESIA"),
    "status-cortesia",
  );
  const producao = ler("../pages/ProducaoRepasse/index.tsx");
  assert.match(producao, /CORTESIA:\s*"Cortesia"/);
  assert.match(producao, /ehStatusCortesia\(/);
  assert.match(
    ler("../types/producao-profissional.ts"),
    /\| "CORTESIA"/,
  );
  assert.match(
    ler("../pages/ProducaoRepasse/producao-repasse.css"),
    /\.status-cortesia \{/,
  );
  assert.match(
    ler("../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx"),
    /nomeStatusRepasse\(item\.statusRepasse\)/,
  );
  assert.match(
    ler("../pages/Relatorios/RelatorioProducaoRepasses.tsx"),
    /"CORTESIA",\s*"Cortesia"/,
  );
  assert.match(
    ler("./exportar-relatorios-gerenciais.ts"),
    /"CORTESIA",/,
  );
  // Buckets separados cancelados/cortesias (contrato backend).
  assert.match(producao, /resumo\?\.cortesias/);
  assert.match(producao, /Cortesias/);
  assert.match(
    ler("../types/producao-profissional.ts"),
    /CORTESIA_SEM_REPASSE/,
  );
});

test("recibo: profissional opcional, aviso nunca bloqueio, PDF ao emitir", () => {
  const util = ler("./recibo-pdf.ts");
  assert.match(util, /escolherProfissionalPdfRecibo/);
  assert.match(util, /Só com a clínica/);
  assert.match(util, /registroCompleto/);
  assert.match(util, /semLogin/);
  assert.doesNotMatch(util, /Complete o cadastro|não emite|bloqueia a emissão/);
  for (const arquivo of [
    "../pages/PacienteDetalhes/RecibosPaciente/index.tsx",
    "../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx",
  ]) {
    const fonte = ler(arquivo);
    assert.match(fonte, /escolherProfissionalPdfRecibo\(usuario\?\.id\)/, arquivo);
    assert.match(fonte, /baixarPdfAoEmitir=\{/, arquivo);
    assert.match(fonte, /profissionalIdInicial=\{/, arquivo);
    assert.doesNotMatch(fonte, /Complete o cadastro/, arquivo);
  }
  const acoes = ler(
    "../pages/PacienteDetalhes/RecibosPaciente/ReciboDocumentoAcoes.tsx",
  );
  assert.match(acoes, /profissionalIdInicial\?: string \| null/);
  assert.match(acoes, /avisoCadastroProfissional/);
  assert.match(acoes, /registroCompleto/);
  assert.match(acoes, /Só com a clínica/);
  assert.match(acoes, /"Baixar PDF"/);
  assert.match(acoes, /"Gerar PDF"/);
  // Sem seleção gera só com a clínica: POST sem profissionalId.
  assert.match(acoes, /profissionalEscolhido\s*\? \{ profissionalId: profissionalEscolhido \}\s*: \{\}/);
  assert.doesNotMatch(acoes, /complete o cadastro|Complete o cadastro/);
  assert.doesNotMatch(acoes, /Selecione o profissional e clique/);
});

test("baixos: badge de fechamentos, Desfeito/Motivo, busca de Usuários", () => {
  const fechamentosCss = ler(
    "../pages/ProducaoRepasse/fechamentos-repasse.css",
  );
  assert.match(
    fechamentosCss,
    /\.fechamento-repasse-admin-status \{[^}]*white-space: normal;/s,
  );
  assert.match(
    fechamentosCss,
    /\.fechamento-repasse-admin-desfeito small \{\s*display: block;/,
  );
  const fechamentos = ler(
    "../pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
  );
  assert.match(fechamentos, /fechamento-repasse-admin-desfeito/);
  assert.match(fechamentos, /<colgroup>/);
  const design = ler("../design-system.css");
  assert.match(design, /Varredura 18: badge de status em tabela/);
  const usuariosCss = ler("../pages/Usuarios/usuarios.css");
  // Varredura 19: o seletor antigo (0,2,1) perdia para a regra
  // genérica (0,3,1); o atual é 0,3,2. Cascata provada em
  // src/busca-lupa-sem-sobreposicao.test.mjs.
  assert.match(
    usuariosCss,
    /\.users-filters \.users-search-field > div > input\[type="search"\] \{\s*padding-left: 38px;/,
  );
  assert.match(usuariosCss, /pointer-events: none;/);
});

test("editor de modelos preserva quebra/espaço ao formatar", () => {
  assert.equal(
    textoComQuebrasDoHtml("<p>PDF.</p><p>TESTE</p>"),
    "PDF.\nTESTE",
  );
  assert.equal(
    textoComQuebrasDoHtml("<p>PDF.<br>TESTE</p>"),
    "PDF.\nTESTE",
  );
  assert.equal(
    quebrasPreservadas(
      "<p>PDF.</p><p>TESTE</p>",
      "<p><span style=\"font-size: 18pt\">PDF.</span></p><p><span style=\"font-size: 18pt\">TESTE</span></p>",
    ),
    true,
  );
  assert.equal(
    quebrasPreservadas(
      "<p>PDF.</p><p>TESTE</p>",
      "<p>PDF.TESTE</p>",
    ),
    false,
  );
  assert.equal(
    quebrasPreservadas("<p>PDF. TESTE</p>", "<p>PDF.TESTE</p>"),
    false,
  );
  const editor = ler("../pages/ModelosDocumentos/index.tsx");
  assert.match(editor, /envolverSelecao/);
  assert.match(editor, /quebrasPreservadas\(htmlAntes, editor\.innerHTML\)/);
  assert.doesNotMatch(editor, /execCommand\(\s*"fontSize"/);
  assert.doesNotMatch(editor, /substituirMarcadorTamanhoFonte/);
});
