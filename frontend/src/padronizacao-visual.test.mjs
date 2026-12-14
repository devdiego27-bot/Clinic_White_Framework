// Testes estáticos da padronização visual do Dm Clinic.
// Rodar com: node --test src/padronizacao-visual.test.mjs
// (a partir de frontend/). Não acessam rede nem banco: leem os
// arquivos-fonte e travam o padrão único para ele não regredir.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const FRAMEWORK = join(SRC, "..", "..");

function ler(...partes) {
  return readFileSync(join(...partes), "utf8").replace(/\r\n/g, "\n");
}

function listarCss(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...listarCss(caminho));
    else if (nome.endsWith(".css")) saida.push(caminho);
  }
  return saida;
}

// Remove comentários para não casar com texto explicativo
// (ex.: o comentário que cita o antigo seletor "main h1").
function semComentarios(texto) {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const indexCss = ler(SRC, "index.css");
const designSystem = ler(SRC, "design-system.css");
const mainTsx = ler(SRC, "main.tsx");
const guias = semComentarios(
  ler(SRC, "components", "GuiaTela", "guias.ts"),
);
const guiaCss = ler(SRC, "components", "GuiaTela", "guia-tela.css");
const guiaTsx = ler(SRC, "components", "GuiaTela", "index.tsx");

test("tokens do design system existem em index.css", () => {
  const tokens = [
    "--bg",
    "--surface",
    "--surface-muted",
    "--border",
    "--border-strong",
    "--field-border",
    "--table-border",
    "--table-head-bg",
    "--table-head-text",
    "--text",
    "--text-soft",
    "--muted",
    "--success",
    "--success-bg",
    "--success-border",
    "--warning",
    "--warning-bg",
    "--warning-border",
    "--danger",
    "--danger-bg",
    "--danger-border",
    "--neutral",
    "--neutral-bg",
    "--radius-button",
    "--radius-field",
    "--radius-card",
    "--radius-kpi",
    "--radius-modal",
    "--radius-badge",
    "--radius-alert",
    "--radius-empty",
    "--shadow-card",
    "--shadow-modal",
    "--backdrop",
    "--page-width",
    "--page-gutter",
    "--page-top",
    "--page-bottom",
    "--control-height",
    "--card-padding",
    "--modal-padding",
    "--z-header",
    "--z-sidebar",
    "--z-modal",
    "--z-swal",
  ];
  for (const token of tokens) {
    assert.match(indexCss, new RegExp(`${token}:`), `falta ${token}`);
  }
  assert.match(indexCss, /--radius-button:\s*11px/);
  assert.match(indexCss, /--radius-card:\s*18px/);
  assert.match(indexCss, /--radius-modal:\s*20px/);
  assert.match(indexCss, /--z-modal:\s*1200/);
  assert.match(indexCss, /--z-swal:\s*3000/);
  assert.match(indexCss, /--primary-muted:\s*rgba\(/);
});

test("design-system.css é importado por último no main.tsx", () => {
  const imports = [...mainTsx.matchAll(/import\s+["']([^"']+)["']/g)].map(
    (m) => m[1],
  );
  const css = imports.filter((i) => i.endsWith(".css"));
  assert.equal(css.at(-1), "./design-system.css");
});

test("padrão de página, cabeçalho e h1 sem caixa na camada", () => {
  assert.match(designSystem, /width:\s*min\(var\(--page-width\)/);
  assert.match(designSystem, /clamp\(30px, 4vw, 44px\)/);
  assert.match(designSystem, /letter-spacing:\s*0\.12em/);
  // h1 nunca vira caixa: borda/fundo/sombra zerados na camada.
  const posH1 = designSystem.indexOf("clamp(30px, 4vw, 44px)");
  const blocoH1 = designSystem.slice(posH1 - 700, posH1 + 300);
  assert.match(blocoH1, /border:\s*0/);
  assert.match(blocoH1, /background:\s*transparent/);
  assert.match(blocoH1, /box-shadow:\s*none/);
});

test("nenhum seletor de guia mira h1, h2, header ou eyebrow", () => {
  const seletores = [...guias.matchAll(/seletor:\s*"([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.ok(seletores.length > 50, "guias devem ter muitos passos");
  for (const seletor of seletores) {
    // Título nunca é alvo, nem como ancestral do destaque.
    assert.doesNotMatch(
      seletor,
      /(^|[\s>+~,])(h1|h2)([\s>+~.:#[,]|$)/,
      `seletor de guia mira título: ${seletor}`,
    );
    // O alvo final (último composto de cada alternativa) não pode
    // ser o bloco de cabeçalho/eyebrow; botão de ação dentro do
    // cabeçalho é alvo válido (a trava ehTituloOuCabecalho também
    // só rejeita o bloco, não o botão).
    for (const alternativa of seletor.split(",")) {
      const alvo = alternativa.trim().split(/[\s>+~]+/).at(-1) ?? "";
      assert.doesNotMatch(
        alvo,
        /^(header|h1|h2)$|eyebrow|etiqueta|cabecalho|-header$/i,
        `seletor de guia mira cabeçalho: ${seletor}`,
      );
    }
  }
  assert.doesNotMatch(guias, /main h1/);
});

test("as 11 rotas antes sem guia têm guia próprio", () => {
  const rotas = [
    "/dashboard-pacientes",
    "/formas-pagamento",
    "/salas-atendimento",
    "/equipamentos",
    "/origens-pacientes",
    "/tipos-documentos",
    "/modelos-documentos",
    "/compras/pedidos",
    "/marketing",
    "/auditoria",
    "/construtor-ia",
  ];
  for (const rota of rotas) {
    assert.ok(guias.includes(`"${rota}"`), `sem guia próprio: ${rota}`);
  }
});

test("destaque do guia é discreto e não altera o alvo", () => {
  const bloco = guiaCss.slice(
    guiaCss.indexOf(".guia-tela-destaque"),
    guiaCss.indexOf(".guia-tela-destaque") + 500,
  );
  assert.match(bloco, /outline:\s*2px/);
  assert.doesNotMatch(bloco, /border-radius/);
  assert.doesNotMatch(bloco, /animation/);
  assert.doesNotMatch(guiaCss, /@keyframes[^}]*guia/i);
});

test("guia esconde com qualquer modal, incl. fluxo e SweetAlert", () => {
  for (const trecho of [
    "fluxo-modal-fundo",
    "swal2-container.swal2-shown",
    "modal-backdrop",
    "modal-overlay",
    "aria-modal",
    "cadastro-rapido-global__overlay",
    "patient-form-backdrop",
    "marketing-drawer-overlay",
  ]) {
    assert.ok(guiaTsx.includes(trecho), `guia não esconde com ${trecho}`);
  }
  // Trava: título/cabeçalho nunca são alvo, mesmo se um guia pedir.
  assert.match(guiaTsx, /ehTituloOuCabecalho/);
});

test("nenhum CSS usa variáveis inexistentes --hatch-widget-*", () => {
  for (const arquivo of listarCss(SRC)) {
    assert.doesNotMatch(
      ler(arquivo),
      /--hatch-widget/,
      `${arquivo} usa --hatch-widget-*`,
    );
  }
});

test("sem vazamento global perigoso nos CSS de página", () => {
  // Seletor global solto = regra que começa logo após o fim da
  // anterior (ou do arquivo); ".pagina\ntable" é escopado e não
  // conta como vazamento.
  const proibidos = [
    /(?:^|\})\s*:root\s*\{/,
    /(?:^|\})\s*\*\s*\{/,
    /(?:^|\})\s*body\s*\{/,
    /(?:^|\})\s*button\s*\{/,
    /(?:^|\})\s*table\s*\{/,
    /(?:^|\})\s*table\s+(td|th)\b/,
  ];
  const permitidos = new Set([
    join(SRC, "index.css"),
    join(SRC, "design-system.css"),
  ]);
  for (const arquivo of listarCss(SRC)) {
    if (permitidos.has(arquivo)) continue;
    // App.css é arquivo morto não importado (remoção exige GitHub UI).
    if (arquivo.endsWith("App.css")) continue;
    const conteudo = semComentarios(ler(arquivo));
    for (const padrao of proibidos) {
      assert.doesNotMatch(
        conteudo,
        padrao,
        `${arquivo} vaza seletor global ${padrao}`,
      );
    }
  }
});

test("login: botão primário no tema, sem degradê dourado fixo", () => {
  const login = ler(SRC, "pages", "Login", "login.css");
  const bloco = login.slice(login.indexOf(".login-submit"));
  const regra = bloco.slice(0, bloco.indexOf("}"));
  assert.match(regra, /background:\s*var\(--primary\)/);
  assert.match(regra, /color:\s*var\(--primary-foreground\)/);
  assert.doesNotMatch(regra, /linear-gradient/);
  assert.doesNotMatch(login, /#d8b978|#b38b49|#c9a45c/i);
});

test("painel do dono: identidade Dm fixa isolada do tema", () => {
  const painel = ler(SRC, "pages", "PainelDono", "painel-dono.css");
  // Redefine --primary* na raiz: o remendo [class*=primary] do
  // index.css passa a usar o dourado Dm dentro do painel.
  assert.match(painel, /\.painel-dono-page\s*\{[^}]*--primary:\s*#c6a96b/);
  assert.match(painel, /--primary-muted:\s*rgba\(198, 169, 107, 0\.14\)/);
  const submit = painel.slice(painel.indexOf(".painel-dono-submit"));
  const regra = submit.slice(0, submit.indexOf("}"));
  assert.match(regra, /background:\s*var\(--primary\)/);
  assert.doesNotMatch(regra, /linear-gradient/);
});

test("Pedidos de Compra e Produtos têm h1 e botão no padrão", () => {
  const pedidos = ler(
    SRC,
    "pages",
    "PedidosCompra",
    "pedidos-compra.css",
  );
  assert.match(pedidos, /clamp\(30px, 4vw, 44px\)/);
  assert.match(pedidos, /\.compras-button--primary/);
  assert.match(pedidos, /--z-modal/);
  const produtos = ler(SRC, "pages", "Produtos", "produtos.css");
  assert.match(produtos, /clamp\(30px, 4vw, 44px\)/);
});

test("agenda PWA: Inter sem Georgia e tokens alinhados", () => {
  const pwaCss = ler(FRAMEWORK, "agenda-pwa", "src", "styles.css");
  assert.doesNotMatch(pwaCss, /Georgia/);
  assert.match(pwaCss, /family=Inter/);
  assert.match(pwaCss, /--primary-muted:\s*rgba\(198, 169, 107, 0\.14\)/);
  assert.match(pwaCss, /--radius-button:\s*11px/);
  assert.match(pwaCss, /--radius-card:\s*18px/);
  assert.match(pwaCss, /--z-modal:\s*1200/);
  const primario = pwaCss.slice(pwaCss.indexOf(".primary-button {"));
  const regra = primario.slice(0, primario.indexOf("}"));
  assert.match(regra, /background:\s*var\(--primary\)/);
  assert.match(regra, /color:\s*var\(--primary-foreground\)/);
});

test("agenda PWA: tema.ts deriva igual ao sistema", () => {
  const temaPwa = ler(FRAMEWORK, "agenda-pwa", "src", "utils", "tema.ts");
  assert.match(temaPwa, /--primary-hover.*0\.14/);
  assert.match(temaPwa, /--primary-active.*0\.24/);
  assert.match(temaPwa, /--primary-light.*0\.84/);
  assert.match(temaPwa, /--primary-muted.*rgba\(\$\{r\}, \$\{g\}, \$\{b\}, 0\.14\)/);
  assert.match(temaPwa, /--focus-ring.*0\.34/);
  const temaSistema = ler(SRC, "utils", "tema.ts");
  for (const peso of ["0.14", "0.24", "0.84"]) {
    assert.ok(temaSistema.includes(peso), `sistema sem peso ${peso}`);
  }
});

test("alertas de erro/sucesso com role nas telas principais", () => {
  const arquivos = [
    ["components", "ModuloCrudGenerico", "index.tsx"],
    ["pages", "Login", "index.tsx"],
    ["pages", "Agenda", "index.tsx"],
    ["pages", "Pacientes", "index.tsx"],
    ["pages", "PedidosCompra", "index.tsx"],
  ];
  for (const partes of arquivos) {
    const conteudo = ler(SRC, ...partes);
    assert.match(conteudo, /role="alert"/, partes.join("/"));
  }
});
