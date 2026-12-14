// Testes de rótulos/plural (varredura 6, item 13).
// Rodar: node --test src/utils/rotulos-clinica.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { contagemLegivel, formatarRotuloClinica, formatarValorClinica } from "./rotulos-clinica.ts";

test("códigos internos viram texto acentuado, nunca cru", () => {
  assert.equal(formatarValorClinica("CRIACAO"), "Criação");
  assert.equal(formatarValorClinica("CARIE"), "Cárie");
  assert.equal(formatarValorClinica("HARMONIZACAO"), "Harmonização");
  assert.equal(formatarValorClinica("SAUDAVEL"), "Saudável");
  assert.equal(formatarValorClinica("RESTAURACAO"), "Restauração");
});

test("camelCase ganha espaço e acento (áreaOdontologia)", () => {
  assert.equal(formatarRotuloClinica("areaOdontologia"), "Área odontologia");
  assert.equal(formatarRotuloClinica("areaSistema"), "Área");
  assert.equal(formatarRotuloClinica("historicoClinico"), "Histórico clínico");
  assert.equal(formatarRotuloClinica("dataCriacao"), "Data criação");
});

test("contagem com plural certo e espaço (0/1/2)", () => {
  assert.equal(contagemLegivel(0, "produção", "produções"), "0 produções");
  assert.equal(contagemLegivel(1, "produção", "produções"), "1 produção");
  assert.equal(contagemLegivel(2, "item", "itens"), "2 itens");
  assert.equal(contagemLegivel(1, "conta pendente", "contas pendentes"), "1 conta pendente");
  assert.equal(contagemLegivel(undefined, "registro", "registros"), "0 registros");
});

test("Passo/Página/item com espaços (varredura 8)", async () => {
  const { rotuloPasso, rotuloPagina } = await import("./rotulos-clinica.ts");
  assert.equal(rotuloPasso(1, 1), "Passo 1 de 1");
  assert.equal(rotuloPasso(1, 3), "Passo 1 de 3");
  assert.equal(rotuloPagina(1, 2), "Página 1 de 2");
  assert.equal(contagemLegivel(1, "item", "itens"), "1 item");
});

test("padrões neutros: cadastro sem área presumida, orçamento sem logado padrão", async () => {
  const fs = await import("node:fs");
  const ler = (caminho) => fs.readFileSync(new URL(caminho, import.meta.url), "utf8");
  for (const pagina of [
    "CategoriasProdutos", "OrigensPacientes", "UnidadesMedida",
    "TiposDocumentos", "SalasAtendimento", "MarcasProdutos", "Equipamentos",
  ]) {
    const fonte = ler(`../pages/${pagina}/index.tsx`);
    assert.ok(!fonte.includes("valorPadrao: areaAtiva"), pagina);
  }
  const modal = ler("../components/FluxoModulos/NovoOrcamentoModal.tsx");
  assert.ok(!modal.includes("Usuário logado (padrão)"));
  const seletor = ler("../components/SeletorBuscavel.tsx");
  assert.ok(seletor.includes("min(28rem, calc(100vw - 2rem))"));
});
