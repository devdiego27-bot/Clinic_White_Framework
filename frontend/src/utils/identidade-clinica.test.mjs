// Varredura 8 (integração final): cabeçalho de documento pela
// identidade cadastrada — sem endereço/cidade/símbolo/subtítulo da
// clínica original presumidos para toda clínica.
// Rodar: node --test src/utils/identidade-clinica.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  enderecoCompletoClinica,
  iniciaisClinica,
  linhaContatoClinica,
  nomeRealClinica,
  subtituloAreaClinica,
} from "./identidade-clinica.ts";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

test("sem cadastro, endereço/contato são omitidos (null), nunca presumidos", () => {
  assert.equal(enderecoCompletoClinica(null), null);
  assert.equal(enderecoCompletoClinica({}), null);
  assert.equal(linhaContatoClinica({}), null);
  assert.equal(
    enderecoCompletoClinica({ endereco: "Rua Exemplo, 100", cidade: "Cidade Exemplo", estado: "uf" }),
    "Rua Exemplo, 100 — Cidade Exemplo/UF",
  );
  assert.equal(
    linhaContatoClinica({ endereco: "Rua Exemplo, 100", cidade: "Cidade Exemplo", estado: "UF", telefone: "(61) 90000-0000" }),
    "Rua Exemplo, 100 · Cidade Exemplo - UF · Telefone: (61) 90000-0000",
  );
});

test("subtítulo pela área do documento; sem área, omitir", () => {
  assert.equal(subtituloAreaClinica("ODONTOLOGIA"), "Odontologia");
  assert.equal(subtituloAreaClinica("HARMONIZACAO"), "Harmonização Facial");
  assert.equal(subtituloAreaClinica(null), null);
  assert.equal(subtituloAreaClinica("AMBOS"), null);
});

test("símbolo são as iniciais do nome real, nunca MC fixo", () => {
  assert.equal(iniciaisClinica("Clínica Exemplo Real"), "CE");
  assert.equal(iniciaisClinica("Odonto Vida"), "OV");
  assert.equal(iniciaisClinica("Sistema da clínica"), "S");
  assert.equal(iniciaisClinica(null), "S");
  assert.equal(nomeRealClinica("Sistema da clínica"), null);
  assert.equal(nomeRealClinica("Clínica Exemplo"), "Clínica Exemplo");
});

test("DocumentoOrcamento sem endereço/símbolo/subtítulo da clínica original", () => {
  const fonte = ler("../pages/PacienteDetalhes/OrcamentosPaciente/DocumentoOrcamento.tsx");
  assert.doesNotMatch(fonte, /Formosa|Praça Anísio|Giraffas/);
  assert.doesNotMatch(fonte, /ODONTOLOGIA E ESTÉTICA/);
  assert.doesNotMatch(fonte, />\s*MC\s*</);
  assert.match(fonte, /identidadeClinicaExibicao/);
  assert.match(fonte, /iniciaisClinica/);
  assert.match(fonte, /subtituloAreaClinica/);
  assert.match(fonte, /linhaContato/);
});

test("geradores frontend: default genérico só via constante, chamador passa nome real", () => {
  for (const arquivo of [
    "../pages/PacienteDetalhes/OdontologiaPaciente/AnamneseOdontologica/gerar-pdf-anamnese-odontologica.ts",
    "../pages/PacienteDetalhes/OdontologiaPaciente/gerar-pdf-plano-tratamento-odontologico.ts",
    "../pages/PacienteDetalhes/OdontologiaPaciente/PrescritorOdontologico/gerar-pdf-receita-odontologica.ts",
    "../pages/PacienteDetalhes/AnamnesePaciente/gerar-pdf-anamnese.ts",
    "../pages/PacienteDetalhes/ProntuarioPaciente/gerar-pdf-evolucao.ts",
    "../pages/ProducaoRepasse/gerar-pdf-fechamentos-repasse.ts",
    "./exportar-relatorios-gerenciais.ts",
  ]) {
    const fonte = ler(arquivo);
    assert.doesNotMatch(fonte, /"Sistema da clínica"|Formosa|Praça Anísio|Odontologia e Estética/, arquivo);
    assert.match(fonte, /NOME_SISTEMA_GENERICO/, arquivo);
  }
});

test("prévia WhatsApp: sem endereço cadastrado a linha some, com endereço entra", async () => {
  const { resolverPreviaModelo } = await import("../pages/WhatsApp/previa-modelo.ts");
  const modelo = "Olá! Aqui é da *{{clinica}}*.\n\n📍 {{endereco}}";
  const sem = resolverPreviaModelo(modelo, { clinica: "Clínica Exemplo", endereco: null });
  assert.equal(sem, "Olá! Aqui é da *Clínica Exemplo*.");
  const com = resolverPreviaModelo(modelo, {
    clinica: "Clínica Exemplo",
    endereco: "Rua Exemplo, 100 — Cidade Exemplo/UF",
  });
  assert.match(com, /📍 Rua Exemplo, 100/);
  assert.doesNotMatch(com, /Formosa/);
});

import { montarRegistroProfissional } from "./identidade-clinica.ts";

test("registro CRO/CRBM formatado; sem cadastro omite", () => {
  assert.equal(
    montarRegistroProfissional({
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "12345",
      ufRegistroProfissional: "go",
    }),
    "CRO-GO 12345",
  );
  assert.equal(
    montarRegistroProfissional({
      conselhoProfissional: "CRBM",
      numeroRegistroProfissional: "6789",
      ufRegistroProfissional: "GO",
    }),
    "CRBM-GO 6789",
  );
  assert.equal(montarRegistroProfissional(null), "");
  assert.equal(
    linhaContatoClinica({
      endereco: "Rua Exemplo, 100",
      cidade: "Cidade Exemplo",
      estado: "GO",
      telefone: "(62) 3000-0000",
      cnpj: "00.000.000/0001-00",
    }),
    "Rua Exemplo, 100 · Cidade Exemplo - GO · Telefone: (62) 3000-0000 · CNPJ: 00.000.000/0001-00",
  );
});
