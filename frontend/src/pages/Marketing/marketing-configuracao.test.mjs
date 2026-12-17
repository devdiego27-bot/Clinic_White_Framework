// Testes da primeira entrega Marketing: aba Configuração,
// subpermissões e selo de estado. Rodar a partir de frontend/:
// node --test src/pages/Marketing/marketing-configuracao.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  expandirLegadoMarketing,
  permissoesMarketingUsuario,
  temAcessoMarketing,
} from "../../utils/permissoes-marketing.ts";

import {
  extrairErroMeta,
  resumoSincronizacao,
  rotuloSaudeToken,
  seloConexaoMeta,
  textoErroMeta,
  valorOuTraco,
} from "./configuracao-meta.ts";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SRC = join(AQUI, "..", "..");
const ler = (...partes) => readFileSync(join(...partes), "utf8");

const marketing = ler(AQUI, "index.tsx");
const configuracao = ler(AQUI, "ConfiguracaoMeta.tsx");
const css = ler(AQUI, "marketing.css");
const usuarios = ler(SRC, "pages", "Usuarios", "index.tsx");
const permissoesUsuario = ler(SRC, "utils", "permissoes-usuario.ts");
const app = ler(SRC, "App.tsx");

test("ADMIN tem todas as subpermissões do Marketing", () => {
  assert.deepEqual(permissoesMarketingUsuario("ADMIN", []), {
    visao: true,
    investimento: true,
    leads: true,
    configuracao: true,
  });
});

test("legado MARKETING vale visão, investimento e leads, nunca configuração", () => {
  assert.deepEqual(
    permissoesMarketingUsuario("PROFISSIONAL", ["MARKETING"]),
    { visao: true, investimento: true, leads: true, configuracao: false },
  );
});

test("subpermissões valem uma a uma, em qualquer perfil não-admin", () => {
  assert.deepEqual(
    permissoesMarketingUsuario("RECEPCAO", ["MARKETING_LEADS"]),
    { visao: false, investimento: false, leads: true, configuracao: false },
  );
  assert.equal(
    permissoesMarketingUsuario("FINANCEIRO", ["MARKETING_CONFIGURACAO"])
      .configuracao,
    true,
  );
  assert.equal(temAcessoMarketing("RECEPCAO", []), false);
  assert.equal(temAcessoMarketing("RECEPCAO", ["MARKETING_VISAO"]), true);
});

test("expandir legado troca MARKETING pelas três subpermissões", () => {
  assert.deepEqual(
    expandirLegadoMarketing(["AGENDA", "MARKETING"]).sort(),
    ["AGENDA", "MARKETING_INVESTIMENTO", "MARKETING_LEADS", "MARKETING_VISAO"],
  );
  assert.deepEqual(expandirLegadoMarketing(["MARKETING_LEADS"]), [
    "MARKETING_LEADS",
  ]);
});

test("selo em ERRO_* nunca aparece como conexão saudável", () => {
  assert.equal(seloConexaoMeta("ERRO_TOKEN", "Conta").classe, "erro");
  assert.match(seloConexaoMeta("ERRO_TOKEN").texto, /erro de token/);
  assert.equal(
    seloConexaoMeta("ERRO_DESCRIPTOGRAFIA").classe,
    "erro",
  );
  assert.equal(seloConexaoMeta("CONECTADO", "Marcella").classe, "conectado");
  assert.match(seloConexaoMeta("CONECTADO", "Marcella").texto, /Marcella/);
  assert.equal(seloConexaoMeta("DESCONECTADO").classe, "desconectado");
  assert.equal(rotuloSaudeToken("ERRO_TOKEN"), "Token inválido ou expirado");
});

test("erro pt-BR aceita {codigo,mensagem,acao} e {erro}", () => {
  const novo = extrairErroMeta(
    {
      response: {
        data: {
          codigo: "TOKEN_EXPIRADO",
          mensagem: "O token expirou.",
          acao: "Gere um novo token e cole aqui.",
        },
      },
    },
    "fallback",
  );
  assert.equal(
    textoErroMeta(novo),
    "O token expirou. Gere um novo token e cole aqui.",
  );
  assert.equal(
    extrairErroMeta({ response: { data: { erro: "Falhou." } } }, "x")
      .mensagem,
    "Falhou.",
  );
  assert.equal(extrairErroMeta(new Error("boom"), "Sem conexão.").mensagem, "Sem conexão.");
});

test("valor desconhecido vira — e resumo de sync não inventa número", () => {
  assert.equal(valorOuTraco(null), "—");
  assert.equal(valorOuTraco("  "), "—");
  assert.equal(valorOuTraco("BRL"), "BRL");
  assert.equal(resumoSincronizacao({}), "Sincronização concluída.");
  assert.match(
    resumoSincronizacao({ campanhas: 2, anuncios: 5, insights: 9 }),
    /2 campanhas.*5 anúncios.*9 registros/,
  );
});

test("aba Configuração sempre visível para quem tem a permissão", () => {
  assert.match(marketing, /\["CONFIGURACAO", "Configuração"\]/);
  assert.match(marketing, /permissoes\.configuracao\s*\n?\s*\? \(\[\["CONFIGURACAO"/);
  // Conteúdo da aba fora do ramo "conectado": aparece também
  // desconectado e em erro.
  assert.match(
    marketing,
    /aba === "CONFIGURACAO" && permissoes\.configuracao \? \(/,
  );
  assert.ok(
    marketing.indexOf('aba === "CONFIGURACAO"') <
      marketing.indexOf("Meta ainda não conectada"),
  );
});

test("configuração consome o contrato e as rotas existentes", () => {
  assert.match(marketing, /"\/marketing\/meta\/configuracao"/);
  assert.match(configuracao, /"\/marketing\/meta\/testar-conexao"/);
  assert.match(configuracao, /"\/marketing\/meta\/conectar-token"/);
  assert.match(configuracao, /"\/marketing\/meta\/desconectar"/);
  assert.match(marketing, /"\/marketing\/meta\/sincronizar"/);
  assert.match(configuracao, /adAccountId: contaAnunciosId\.trim\(\)/);
});

test("token mascarado, autocomplete off e limpo após testar/salvar", () => {
  assert.match(configuracao, /type="password"/);
  assert.match(configuracao, /autoComplete="off"/);
  assert.ok(
    (configuracao.match(/setTokenSistema\(""\)/g) || []).length >= 2,
    "limpa o token no finally de testar e de salvar",
  );
  assert.doesNotMatch(configuracao, /console\./);
  assert.doesNotMatch(marketing, /console\.log\([^)]*token/i);
});

test("desconectar pede confirmação e mantém o histórico", () => {
  assert.match(configuracao, /confirmandoDesconexao/);
  assert.match(configuracao, /O histórico sincronizado permanece/);
  assert.match(configuracao, /Histórico de sincronizações/);
  assert.match(configuracao, /Nenhuma sincronização registrada/);
});

test("estado, conta, moeda, fuso, página, Instagram e último erro na aba", () => {
  for (const rotulo of [
    "Saúde do token",
    "Conta de anúncios",
    "Moeda",
    "Fuso horário",
    "Página",
    "Instagram",
    "Última sincronização",
    "Último erro",
    "Atribuição",
  ]) {
    assert.ok(configuracao.includes(rotulo), rotulo);
  }
  assert.match(configuracao, /valorOuTraco\(conexao\?\.paginaId\)/);
  assert.match(configuracao, /valorOuTraco\(conexao\?\.instagramId\)/);
});

test("sem texto explicativo/subtítulo didático na aba", () => {
  assert.doesNotMatch(configuracao, /marketing-eyebrow/);
  assert.doesNotMatch(configuracao, /<p[ >]/);
});

test("sync manual com feedback pt-BR e atualização sem reload", () => {
  assert.match(marketing, /"Sincronizar Meta"/);
  assert.match(marketing, /resumoSincronizacao\(resposta\.data\)/);
  assert.match(marketing, /await atualizarTudo\(\)/);
  assert.doesNotMatch(marketing, /location\.reload/);
});

test("investimento escondido sem a subpermissão", () => {
  assert.ok(
    (marketing.match(/permissoes\.investimento && \(/g) || []).length >= 8,
    "KPIs, destaques, rankings, colunas e detalhe condicionais",
  );
  assert.match(marketing, /mostrarInvestimento=\{\s*permissoes\.investimento/);
  assert.match(
    marketing,
    /temPermissaoDados && permissoes\.investimento/,
    "aba Inteligência só com investimento",
  );
});

test("Usuários marca subpermissões reaproveitando a grade de módulos", () => {
  assert.match(permissoesUsuario, /SUBPERMISSOES_MARKETING/);
  assert.match(usuarios, /expandirLegadoMarketing/);
  assert.match(usuarios, /users-modules-grid/);
  assert.match(
    usuarios,
    /formulario\.perfil !== "ADMIN"/,
    "grade aparece para perfis não-admin (subpermissões do Marketing)",
  );
  assert.match(app, /"RECEPCAO",\s*\n\s*"FINANCEIRO",/);
});

test("matriz visual estática: 1257px e celular sem overflow", () => {
  assert.match(css, /\.marketing-status-error/);
  assert.match(css, /\.marketing-config-grid \{[^}]*minmax\(0, 1fr\)/s);
  assert.match(css, /overflow-wrap: anywhere/);
  assert.match(css, /\.marketing-tabs \{[^}]*overflow-x: auto/s);
  assert.match(css, /@media \(max-width: 700px\) \{[^}]*\.marketing-config-grid/s);
  assert.match(configuracao, /marketing-table-wrapper/);
});
