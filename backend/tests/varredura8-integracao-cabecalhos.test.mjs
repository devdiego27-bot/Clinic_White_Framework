// Varredura 8 — integração final: cabeçalhos restantes.
//
// Defeitos que estes testes pegariam:
// 1) Recibo com "Sistema da clínica / Formosa - GO" presumidos
//    (config/recibos.js tinha cidade/UF da clínica original como
//    padrão para toda clínica).
// 2) WhatsApp (serviço + agenda) com endereço hardcoded da clínica
//    original nas variáveis/mensagens de qualquer clínica.
// 3) Documento de orçamento com endereço/símbolo/subtítulo fixos.
// Regra: nome/endereço reais cadastrados ou omitir; genérico só sem
// clínica nenhuma.

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import recibosConfig from "../src/config/recibos.js";
import {
  montarHtmlRecibo,
  resolverIdentidadeRecibo,
} from "../src/services/recibos-documentos.service.js";
import {
  ENDERECO_CLINICA_PADRAO,
  MODELOS_PADRAO_WHATSAPP,
  montarVariaveisMensagem,
  obterIdentidadeClinicaWhatsApp,
  renderizarModeloWhatsApp,
} from "../src/services/whatsapp.service.js";
import { criarMensagem } from "../src/controllers/whatsapp-agenda.controller.js";
import { resolverIdentidadeClinica } from "../src/utils/nome-sistema.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

const reciboBase = {
  numero: "REC-0001",
  valor: 800,
  referenteA: "Procedimento exemplo",
  dataPagamento: new Date("2026-12-14T12:00:00Z"),
  emitidoEm: new Date("2026-12-14T12:00:00Z"),
  formaPagamento: "PIX",
  paciente: { nome: "Paciente Exemplo", cpf: null },
  observacoes: null,
};
const profissionalBase = {
  nome: "Dra. Ana Souza",
  conselhoProfissional: "CRO",
  numeroRegistroProfissional: "12345",
  ufRegistroProfissional: "GO",
};

// -------------------------------------------------------------------
// 1) Recibo
// -------------------------------------------------------------------

test("config de recibos sem cidade/UF/nome presumidos", () => {
  // Sem RECIBOS_* no ambiente de teste, nada vem presumido.
  if (!process.env.RECIBOS_CIDADE) assert.equal(recibosConfig.cidade, null);
  if (!process.env.RECIBOS_UF) assert.equal(recibosConfig.uf, null);
  assert.doesNotMatch(ler("../src/config/recibos.js"), /"Formosa"|"GO"|Praça/);
});

test("recibo sem identidade cadastrada: genérico, sem Formosa nem cidade", () => {
  const html = montarHtmlRecibo({
    recibo: reciboBase,
    profissional: profissionalBase,
    nomeOrganizacao: "Sistema da clínica",
  });
  assert.doesNotMatch(html, /Formosa|Praça Anísio|Giraffas/);
  assert.match(html, /Sistema da clínica/);
  // Data sem prefixo de local presumido.
  assert.match(html, /14\/12\/2026\./);
});

test("recibo com identidade real: nome/endereço/cidade cadastrados", () => {
  const identidade = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Exemplo Real", nomeSistema: "Sistema da clínica" },
    configuracaoClinica: {
      endereco: "Rua Exemplo, 100",
      cidade: "Cidade Exemplo",
      estado: "UF",
      telefone: "(61) 90000-0000",
    },
  });
  const html = montarHtmlRecibo({
    recibo: reciboBase,
    profissional: profissionalBase,
    nomeOrganizacao: identidade.nome,
    identidadeClinica: identidade,
  });
  assert.match(html, /Clínica Exemplo Real/);
  assert.match(html, /Rua Exemplo, 100/);
  assert.match(html, /Cidade Exemplo - UF, 14\/12\/2026/);
  assert.doesNotMatch(html, /Formosa|Sistema da clínica/);

  const resolvida = resolverIdentidadeRecibo({ identidadeClinica: identidade });
  assert.equal(resolvida.nome, "Clínica Exemplo Real");
  assert.equal(resolvida.local, "Cidade Exemplo - UF");
});

// -------------------------------------------------------------------
// 2) WhatsApp
// -------------------------------------------------------------------

const agendamentoBase = {
  inicio: new Date("2026-12-15T14:30:00-03:00"),
  procedimento: "Avaliação",
  titulo: "Avaliação",
  sala: "Sala 1",
  paciente: { nome: "Ana Souza" },
  profissional: { nome: "Dra. Ana Souza" },
};

test("whatsapp serviço: sem endereço cadastrado, variável vazia e linha omitida", () => {
  if (!process.env.ENDERECO_CLINICA) {
    assert.equal(ENDERECO_CLINICA_PADRAO, null);
    const variaveis = montarVariaveisMensagem(agendamentoBase, {
      nomeClinica: "Clínica Exemplo Real",
    });
    assert.equal(variaveis.clinica, "Clínica Exemplo Real");
    assert.equal(variaveis.endereco, "");

    const modelo = MODELOS_PADRAO_WHATSAPP.find((m) => m.tipo === "CONFIRMACAO");
    const mensagem = renderizarModeloWhatsApp(modelo.conteudo, variaveis);
    assert.doesNotMatch(mensagem, /Formosa|Praça Anísio|Giraffas|📍/);
    assert.match(mensagem, /Clínica Exemplo Real/);
  }
});

test("whatsapp serviço: endereço/nome cadastrados entram na mensagem", () => {
  const identidade = obterIdentidadeClinicaWhatsApp(
    { nome: "Clínica Exemplo Real", nomeSistema: "Sistema da clínica" },
    { endereco: "Rua Exemplo, 100", cidade: "Cidade Exemplo", estado: "UF" },
  );
  assert.equal(identidade.nome, "Clínica Exemplo Real");
  assert.equal(identidade.endereco, "Rua Exemplo, 100 — Cidade Exemplo/UF");

  const variaveis = montarVariaveisMensagem(agendamentoBase, {
    nomeClinica: identidade.nome,
    enderecoClinica: identidade.endereco,
  });
  const modelo = MODELOS_PADRAO_WHATSAPP.find((m) => m.tipo === "LEMBRETE");
  const mensagem = renderizarModeloWhatsApp(modelo.conteudo, variaveis);
  assert.match(mensagem, /📍 Rua Exemplo, 100 — Cidade Exemplo\/UF/);
  assert.doesNotMatch(mensagem, /Formosa|Sistema da clínica/);
});

test("whatsapp agenda: sem endereço, rodapé sem linha de local presumido", () => {
  const semEndereco = criarMensagem(
    "CONFIRMACAO",
    agendamentoBase,
    "Clínica Exemplo Real",
    null,
  );
  assert.doesNotMatch(semEndereco, /Formosa|Praça Anísio|Giraffas|📍/);
  assert.match(semEndereco, /Clínica Exemplo Real/);

  const comEndereco = criarMensagem(
    "CONFIRMACAO",
    agendamentoBase,
    "Clínica Exemplo Real",
    "Rua Exemplo, 100 — Cidade Exemplo/UF",
  );
  assert.match(comEndereco, /📍 Rua Exemplo, 100 — Cidade Exemplo\/UF/);
});

test("fontes whatsapp/recibo/orçamento sem endereço da clínica original", () => {
  for (const arquivo of [
    "../src/services/whatsapp.service.js",
    "../src/controllers/whatsapp-agenda.controller.js",
    "../src/controllers/whatsapp.controller.js",
    "../src/services/recibos-documentos.service.js",
    "../src/config/recibos.js",
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/DocumentoOrcamento.tsx",
  ]) {
    assert.doesNotMatch(ler(arquivo), /Formosa|Praça Anísio|Giraffas/, arquivo);
  }
  const orcamento = ler(
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/DocumentoOrcamento.tsx",
  );
  assert.doesNotMatch(orcamento, /ODONTOLOGIA E ESTÉTICA|>\s*MC\s*</);
  assert.match(orcamento, /identidadeClinicaExibicao/);
});
