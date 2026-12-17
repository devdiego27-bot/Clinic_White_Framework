// Varredura 19 — frente A: lupa de busca nunca sobrepõe a 1ª
// letra do placeholder/texto. Matriz visual estática de TODOS os
// FiSearch+input do sistema (inventário travado abaixo: FiSearch
// novo junto a input quebra o teste até entrar na matriz).
// Rodar com: node --test src/busca-lupa-sem-sobreposicao.test.mjs
//
// Dois padrões no sistema:
// 1) ícone absoluto sobre o input (Usuários, Categorias,
//    Contas, Produção/Repasse): geometria única left 13px +
//    ícone 16px + padding-left 38px no input. O padding precisa
//    VENCER a cascata: em Usuários a regra genérica
//    `.users-filters input:not([type="checkbox"]):not([type="radio"])`
//    tem especificidade (0,3,1) e o `padding: 0 12px` dela cobria
//    a 1ª letra mesmo existindo `padding-left: 38px` em regra
//    (0,2,1) — por isso o teste calcula especificidade, não só
//    procura o texto da regra (foi o que a varredura 18 fez).
// 2) ícone em fluxo flex/grid com gap (demais telas): texto
//    começa depois de padding do contêiner + ícone + gap >= 8px,
//    sem posicionamento absoluto — sobreposição impossível.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const ler = (...partes) =>
  readFileSync(join(SRC, ...partes), "utf8").replace(/\r\n/g, "\n");

// ---------- inventário FiSearch ----------

function listarTsx(dir) {
  const saida = [];
  for (const nome of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, nome.name);
    if (nome.isDirectory()) saida.push(...listarTsx(caminho));
    else if (nome.name.endsWith(".tsx")) saida.push(caminho);
  }
  return saida;
}

// FiSearch imediatamente antes de <input> = campo de busca.
// Os demais são ícone de botão/título (sem input, sem risco).
function inventario() {
  const comInput = {};
  const semInput = {};
  for (const arquivo of listarTsx(SRC)) {
    const fonte = readFileSync(arquivo, "utf8");
    const rel = relative(SRC, arquivo);
    for (const m of fonte.matchAll(/<FiSearch\s*\/>/g)) {
      const resto = fonte.slice(m.index + m[0].length).trimStart();
      const alvo = resto.startsWith("<input") ? comInput : semInput;
      alvo[rel] = (alvo[rel] ?? 0) + 1;
    }
  }
  return { comInput, semInput };
}

test("inventário: todo FiSearch+input está na matriz (14) e o resto é botão/título (9)", () => {
  const { comInput, semInput } = inventario();
  assert.deepEqual(comInput, {
    "pages/Auditoria/index.tsx": 1,
    "pages/CentralConfirmacoes/index.tsx": 1,
    "pages/GestaoFinanceira/CategoriasFinanceiras/index.tsx": 1,
    "pages/GestaoFinanceira/index.tsx": 1,
    "pages/LaboratorioProtese/index.tsx": 1,
    "pages/Orcamentos/index.tsx": 1,
    "pages/Ortodontia/index.tsx": 1,
    "pages/PacienteDetalhes/DocumentosPaciente/index.tsx": 1,
    "pages/PacienteDetalhes/OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica/index.tsx": 1,
    "pages/PainelDono/index.tsx": 1,
    "pages/ProducaoRepasse/index.tsx": 1,
    "pages/Usuarios/index.tsx": 1,
    "pages/WhatsApp/index.tsx": 2,
  });
  assert.deepEqual(semInput, {
    "pages/Auditoria/index.tsx": 1,
    "pages/GestaoFinanceira/Fornecedores/index.tsx": 2,
    "pages/ModelosDocumentos/index.tsx": 1,
    "pages/Orcamentos/index.tsx": 1,
    "pages/PacienteDetalhes/OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica/index.tsx": 1,
    "pages/Produtos/index.tsx": 2,
    "pages/Usuarios/index.tsx": 1,
  });
});

// ---------- parser de CSS + especificidade ----------

function regrasCss(texto) {
  const limpo = texto.replace(/\/\*[\s\S]*?\*\//g, "");
  const regras = [];
  let ordem = 0;
  for (const m of limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declaracoes = {};
    for (const parte of m[2].split(";")) {
      const i = parte.indexOf(":");
      if (i > 0) {
        declaracoes[parte.slice(0, i).trim()] = parte
          .slice(i + 1)
          .trim();
      }
    }
    // Seletores separados por vírgula fora de () e [].
    const seletores = [];
    let atual = "";
    let nivel = 0;
    for (const ch of m[1]) {
      if ("([".includes(ch)) nivel += 1;
      if (")]".includes(ch)) nivel -= 1;
      if (ch === "," && nivel === 0) {
        seletores.push(atual);
        atual = "";
      } else atual += ch;
    }
    seletores.push(atual);
    for (const seletor of seletores) {
      const s = seletor.replace(/\s+/g, " ").trim();
      if (s && !s.startsWith("@")) {
        regras.push({ seletor: s, declaracoes, ordem: ordem++ });
      }
    }
  }
  return regras;
}

// Especificidade (a,b,c): :not/:is contam pelo argumento,
// :where conta zero, atributo/classe/pseudo-classe = b.
function especificidade(seletor) {
  let resto = seletor;
  let a = 0;
  let b = 0;
  let c = 0;
  resto = resto.replace(/:where\([^)]*\)/g, " ");
  for (const m of resto.matchAll(/:(?:not|is|has)\(([^)]*)\)/g)) {
    const [ia, ib, ic] = especificidade(m[1]);
    a += ia;
    b += ib;
    c += ic;
  }
  resto = resto.replace(/:(?:not|is|has)\([^)]*\)/g, " ");
  a += (resto.match(/#[\w-]+/g) ?? []).length;
  b += (resto.match(/\.[\w-]+/g) ?? []).length;
  b += (resto.match(/\[[^\]]*\]/g) ?? []).length;
  c += (resto.match(/::[\w-]+/g) ?? []).length;
  resto = resto.replace(/::[\w-]+/g, " ");
  b += (resto.match(/:[\w-]+/g) ?? []).length;
  resto = resto
    .replace(/#[\w-]+/g, " ")
    .replace(/\.[\w-]+/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/:[\w-]+/g, " ");
  c += resto
    .split(/[\s>+~]+/)
    .filter((t) => /^[a-zA-Z][\w-]*$/.test(t)).length;
  return [a, b, c];
}

const cmpEsp = (x, y) =>
  x[0] - y[0] || x[1] - y[1] || x[2] - y[2];

function px(valor) {
  if (valor == null) return null;
  const m = String(valor).match(/^(-?[\d.]+)(px|rem|em)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
}

// padding-left efetivo declarado numa regra (shorthand incluso).
function paddingLeftDaRegra(declaracoes) {
  if (declaracoes["padding-left"] != null) {
    return px(declaracoes["padding-left"].replace("!important", "").trim());
  }
  if (declaracoes["padding-inline"] != null) {
    return px(
      declaracoes["padding-inline"]
        .replace("!important", "")
        .trim()
        .split(/\s+/)[0],
    );
  }
  if (declaracoes.padding != null) {
    const partes = declaracoes.padding
      .replace("!important", "")
      .trim()
      .split(/\s+/);
    const esquerda =
      partes.length === 1
        ? partes[0]
        : partes.length === 2 || partes.length === 3
          ? partes[1]
          : partes[3];
    return px(esquerda);
  }
  return null;
}

const globais = [
  ...regrasCss(ler("index.css")),
  ...regrasCss(ler("design-system.css")),
];

// ---------- padrão 1: ícone absoluto ----------

const ABSOLUTOS = [
  {
    nome: "Usuários",
    css: ["pages/Usuarios/usuarios.css"],
    conteiner: "users-search-field",
    pai: "users-filters",
  },
  {
    nome: "Categorias financeiras",
    css: [
      "pages/GestaoFinanceira/CategoriasFinanceiras/categorias-financeiras.css",
    ],
    conteiner: "categories-search",
    pai: "categories-filters",
  },
  {
    nome: "Contas (Gestão Financeira)",
    css: [
      "pages/GestaoFinanceira/gestao-financeira.css",
      "pages/GestaoFinanceira/contas-pagar.css",
    ],
    conteiner: "accounts-filter-search",
    pai: "accounts-filters",
  },
  {
    nome: "Produção/Repasse",
    css: ["pages/ProducaoRepasse/producao-repasse.css"],
    conteiner: "producao-repasse-busca",
    pai: "producao-repasse-filtros",
  },
];

for (const caso of ABSOLUTOS) {
  test(`lupa absoluta sem sobreposição: ${caso.nome} (padding-left vence a cascata)`, () => {
    const regras = [
      ...caso.css.flatMap((arquivo) => regrasCss(ler(arquivo))),
      ...globais,
    ];

    // Ícone: geometria única e sem bloquear o clique no campo.
    const icone = regras.filter(
      (r) =>
        r.seletor.includes(`.${caso.conteiner}`) &&
        /(^|[\s>])svg$/.test(r.seletor),
    );
    assert.equal(icone.length, 1, `${caso.nome}: regra do ícone`);
    const declIcone = icone[0].declaracoes;
    assert.equal(declIcone.position, "absolute", caso.nome);
    assert.equal(px(declIcone.left), 13, `${caso.nome}: left do ícone`);
    assert.equal(px(declIcone.width), 16, `${caso.nome}: largura do ícone`);
    assert.equal(px(declIcone.height), 16, `${caso.nome}: altura do ícone`);
    assert.equal(
      declIcone["pointer-events"],
      "none",
      `${caso.nome}: ícone não bloqueia o campo`,
    );

    // Regra do input de busca (a que reserva o espaço da lupa).
    const doCampo = regras.filter(
      (r) =>
        r.seletor.includes(`.${caso.conteiner}`) &&
        r.seletor.includes("input") &&
        paddingLeftDaRegra(r.declaracoes) != null,
    );
    assert.ok(doCampo.length >= 1, `${caso.nome}: regra de padding do campo`);
    const campo = doCampo.sort(
      (x, y) =>
        cmpEsp(especificidade(x.seletor), especificidade(y.seletor)) ||
        x.ordem - y.ordem,
    )[doCampo.length - 1];
    const paddingLeft = paddingLeftDaRegra(campo.declaracoes);
    // Texto começa depois do ícone com respiro >= 8px.
    assert.ok(
      paddingLeft >= 13 + 16 + 8,
      `${caso.nome}: padding-left ${paddingLeft}px cobre ícone até 29px`,
    );
    assert.equal(paddingLeft, 38, `${caso.nome}: geometria única 38px`);

    // Nenhuma regra genérica de input do pai/global pode vencer
    // esse padding (causa raiz de Usuários na varredura 19).
    const espCampo = especificidade(campo.seletor);
    for (const regra of regras) {
      if (regra === campo) continue;
      if (!regra.seletor.includes("input")) continue;
      if (regra.seletor.includes(`.${caso.conteiner}`)) continue;
      if (/\[type="(checkbox|radio|color|file|range|hidden)"\]/.test(regra.seletor) && !regra.seletor.includes(":not")) continue;
      const classes = [...regra.seletor.matchAll(/\.([\w-]+)/g)].map(
        (m) => m[1],
      );
      // Só compete quem alcança o campo: sem classe (global) ou
      // só com a classe do pai dos filtros.
      if (!classes.every((classe) => classe === caso.pai)) continue;
      if (paddingLeftDaRegra(regra.declaracoes) == null) continue;
      assert.ok(
        cmpEsp(espCampo, especificidade(regra.seletor)) > 0,
        `${caso.nome}: "${campo.seletor}" ${espCampo} precisa vencer ` +
          `"${regra.seletor}" ${especificidade(regra.seletor)}`,
      );
    }
  });
}

test("lupa absoluta: largura externa não muda a 1257px (border-box + width 100%)", () => {
  assert.match(ler("index.css"), /\*\s*\{\s*box-sizing: border-box;/);
  // Usuários a 1257px cai na grade de 3 colunas minmax(0,1fr)
  // (breakpoint 1280px): padding-left é interno, sem overflow.
  const usuarios = ler("pages/Usuarios/usuarios.css");
  assert.match(
    usuarios,
    /@media \(max-width: 1280px\) \{[\s\S]*?\.users-filters \{\s*grid-template-columns:\s*repeat\(\s*3,\s*minmax\(0, 1fr\)\s*\);/,
  );
});

// ---------- padrão 2: ícone em fluxo flex/grid ----------

const EM_FLUXO = [
  ["Auditoria", "pages/Auditoria/auditoria.css", ".auditoria-search-field > div"],
  ["Central de confirmações", "pages/CentralConfirmacoes/central-confirmacoes.css", ".central-search-field"],
  ["Laboratório de prótese", "pages/LaboratorioProtese/laboratorio-protese.css", ".protese-search-field"],
  ["Orçamentos", "pages/Orcamentos/orcamentos.css", ".orcamentos-filter-search"],
  ["Ortodontia", "pages/Ortodontia/ortodontia.css", ".ortodontia-search-field"],
  ["Documentos do paciente", "pages/PacienteDetalhes/DocumentosPaciente/documentos-paciente.css", ".documentos-paciente__busca"],
  ["Editor de receita", "pages/PacienteDetalhes/OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica/editor-receita-odontologica.css", ".editor-receita-campo-pesquisa"],
  ["Painel do dono", "pages/PainelDono/painel-dono.css", ".painel-dono-search"],
  ["WhatsApp (2 buscas)", "pages/WhatsApp/whatsapp.css", ".whatsapp-search-field"],
];

for (const [nome, arquivo, seletor] of EM_FLUXO) {
  test(`lupa em fluxo sem sobreposição: ${nome} (gap separa ícone e texto)`, () => {
    const regras = regrasCss(ler(arquivo));
    const doConteiner = regras.filter((r) => r.seletor === seletor);
    assert.ok(doConteiner.length >= 1, `${nome}: contêiner ${seletor}`);
    // Base = regra que define o layout; padding vale o último
    // declarado (media query pode ajustar, nunca abaixo de 11px).
    const base = doConteiner.find((r) =>
      ["flex", "grid"].includes(r.declaracoes.display),
    );
    assert.ok(base, `${nome}: display flex/grid`);
    const gap = px(base.declaracoes.gap?.split(/\s+/)[0]);
    assert.ok(gap >= 8, `${nome}: gap ${gap}px entre lupa e texto`);
    let paddingLeft = null;
    for (const regra of doConteiner) {
      const valor = paddingLeftDaRegra(regra.declaracoes);
      if (valor != null) paddingLeft = valor;
    }
    assert.ok(
      paddingLeft >= 11,
      `${nome}: padding-left do contêiner ${paddingLeft}px`,
    );
    // Nada posiciona ícone/input por cima do texto neste padrão.
    const classe = seletor.match(/\.([\w-]+)/)[1];
    for (const regra of regras) {
      if (!regra.seletor.includes(`.${classe}`)) continue;
      if (!/(svg|input)/.test(regra.seletor)) continue;
      assert.notEqual(
        regra.declaracoes.position,
        "absolute",
        `${nome}: ${regra.seletor} não pode ser absoluto`,
      );
    }
  });
}
