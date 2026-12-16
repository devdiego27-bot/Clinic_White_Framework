import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";

import { filtroPacientePorIdentificador } from "../src/controllers/paciente.controller.js";
import {
  MENSAGEM_ERRO_GENERICA,
  ehMensagemTecnica,
  sanitizarCorpoErro,
  sanitizarRespostasErro,
} from "../src/utils/erro-seguro.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

// ---------- 10) Código público do paciente ----------

test("identificador: código sequencial vira filtro por codigoPublico", () => {
  assert.deepEqual(filtroPacientePorIdentificador("123"), { codigoPublico: 123 });
  assert.deepEqual(filtroPacientePorIdentificador(" 42 "), { codigoPublico: 42 });
  assert.deepEqual(filtroPacientePorIdentificador("0123"), { codigoPublico: 123 });
});

test("identificador: link antigo com id interno continua resolvendo", () => {
  const cuid = "cm1234567890abcdefghijklm";
  assert.deepEqual(filtroPacientePorIdentificador(cuid), { id: cuid });
  const uuid = "123e4567-e89b-12d3-a456-426614174000";
  assert.deepEqual(filtroPacientePorIdentificador(uuid), { id: uuid });
});

test("identificador: casos-limite não viram código nem quebram", () => {
  assert.equal(filtroPacientePorIdentificador(""), null);
  assert.equal(filtroPacientePorIdentificador(null), null);
  assert.equal(filtroPacientePorIdentificador(undefined), null);
  assert.equal(filtroPacientePorIdentificador("0"), null);
  // Número grande demais para ser código: não consulta por código.
  assert.equal(filtroPacientePorIdentificador("99999999999999999999"), null);
  // Não-numérico cai na busca por id (404 genérico, sem vazar nada).
  assert.deepEqual(filtroPacientePorIdentificador("-1"), { id: "-1" });
  assert.deepEqual(filtroPacientePorIdentificador("12a"), { id: "12a" });
});

test("schema+migration: codigoPublico único, sequencial, backfill idempotente", () => {
  const schema = ler("../prisma/schema.prisma");
  assert.match(schema, /codigoPublico Int @unique @default\(autoincrement\(\)\)/);

  const migration = ler(
    "../prisma/migrations/20261214_varredura6_codigo_publico_paciente/migration.sql",
  );
  assert.match(migration, /ADD COLUMN IF NOT EXISTS "codigoPublico"/);
  // Backfill só de quem não tem código (rodar de novo não renumera).
  assert.match(migration, /WHERE p\."codigoPublico" IS NULL/);
  assert.match(migration, /ROW_NUMBER\(\) OVER \(ORDER BY p\."createdAt"/);
  assert.match(migration, /CREATE SEQUENCE IF NOT EXISTS "Paciente_codigoPublico_seq"/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "Paciente_codigoPublico_key"/);
  assert.match(migration, /ALTER COLUMN "codigoPublico" SET NOT NULL/);
  // Nada é apagado na migration.
  assert.doesNotMatch(migration, /\bDELETE\b|\bDROP\b|\bTRUNCATE\b/i);
});

test("buscar/atualizar/excluir resolvem código ou id, sempre com filtro de área", () => {
  const controller = ler("../src/controllers/paciente.controller.js");
  const usos = controller.match(/filtroPacientePorIdentificador\(request\.params\.id\)/g);
  assert.equal(usos.length, 3);
  // Área continua no where das três operações (paciente de outra
  // área/clínica de uma área só não abre pela outra).
  assert.match(controller, /criarFiltroAreaPaciente\(\s*areaSistema,?\s*\)/);
});

// ---------- 10) Contexto de fluxo sem IDs na URL ----------

function instalarWindowFalso() {
  const armazenamento = new Map();
  const historico = [];
  globalThis.window = {
    sessionStorage: {
      getItem: (chave) => armazenamento.get(chave) ?? null,
      setItem: (chave, valor) => armazenamento.set(chave, valor),
    },
    location: { pathname: "/pacientes/cmabc", search: "", hash: "" },
    history: {
      replaceState: (_estado, _titulo, url) => historico.push(url),
    },
  };
  globalThis.document = { title: "" };
  return { armazenamento, historico };
}

test("link evolução→orçamento: código no caminho, nenhum ID na query, contexto recuperável", async () => {
  instalarWindowFalso();
  const { urlOrcamentoPaciente, lerContextoFluxo } = await import(
    "../../frontend/src/utils/contexto-fluxo.ts"
  );
  const url = urlOrcamentoPaciente("123", {
    pacienteNome: "Maria",
    procedimentoId: "cmprocedimento1234567890",
    procedimentoNome: "Botox",
    valor: "800",
    data: "2026-12-14",
  });
  assert.ok(url.startsWith("/pacientes/123?"), url);
  assert.doesNotMatch(url, /pacienteId|procedimentoId|cmprocedimento/);
  assert.match(url, /aba=orcamentos/);
  assert.match(url, /novo=1/);

  const parametros = new URLSearchParams(url.split("?")[1]);
  const contexto = lerContextoFluxo(parametros);
  assert.equal(contexto.procedimentoId, "cmprocedimento1234567890");
  assert.equal(contexto.procedimentoNome, "Botox");
  assert.equal(contexto.valor, "800");
});

test("contexto: links diferentes não se sobrescrevem; ctx desconhecido não quebra", async () => {
  instalarWindowFalso();
  const { montarUrlFluxo, lerContextoFluxo } = await import(
    "../../frontend/src/utils/contexto-fluxo.ts"
  );
  const a = montarUrlFluxo("/financeiro", { aba: "receber", contaId: "conta-a" });
  const b = montarUrlFluxo("/financeiro", { aba: "receber", contaId: "conta-b" });
  assert.notEqual(a, b);
  assert.equal(
    lerContextoFluxo(new URLSearchParams(a.split("?")[1])).contaId,
    "conta-a",
  );
  assert.equal(
    lerContextoFluxo(new URLSearchParams(b.split("?")[1])).contaId,
    "conta-b",
  );
  // Link aberto em outra sessão/aba: sem contexto, sem erro.
  assert.deepEqual(
    lerContextoFluxo(new URLSearchParams("aba=orcamentos&novo=1&ctx=inexistente")),
    {},
  );
});

test("contexto: link antigo com IDs na query continua lido (compatibilidade)", async () => {
  instalarWindowFalso();
  const { lerContextoFluxo } = await import(
    "../../frontend/src/utils/contexto-fluxo.ts"
  );
  const contexto = lerContextoFluxo(
    new URLSearchParams("aba=orcamentos&novo=1&pacienteId=cmx&procedimentoId=cmy"),
  );
  assert.equal(contexto.pacienteId, "cmx");
  assert.equal(contexto.procedimentoId, "cmy");
});

test("URL da ficha: troca id interno por código e limpa IDs legados da query", async () => {
  const { historico } = instalarWindowFalso();
  globalThis.window.location = {
    pathname: "/pacientes/cmabc123",
    search: "?aba=orcamentos&pacienteId=cmabc123&procedimentoId=cmy&novo=1",
    hash: "",
  };
  const { aplicarIdentificadorPublicoNaUrl, identificadorPublicoPaciente } =
    await import("../../frontend/src/utils/texto-legivel.ts");
  assert.equal(
    identificadorPublicoPaciente({ id: "cmabc123", codigoPublico: 123 }),
    "123",
  );
  aplicarIdentificadorPublicoNaUrl({
    id: "cmabc123",
    codigoPublico: 123,
    nome: "Maria",
  });
  assert.equal(historico.length, 1);
  assert.equal(historico[0], "/pacientes/123?aba=orcamentos&novo=1");
  assert.equal(globalThis.document.title, "Maria — Paciente");
});

test("ficha Harmonização resolve paciente antes das sub-rotas (refresh com código)", () => {
  const ficha = ler(
    "../../frontend/src/pages/PacienteDetalhes/PacienteDetalhesHarmonizacao.tsx",
  );
  assert.match(ficha, /pacientes\/\$\{pacienteResponse\.data\.id\}\/anamneses/);
  assert.match(ficha, /pacientes\/\$\{pacienteResponse\.data\.id\}\/evolucoes/);
  const prontuario = ler(
    "../../frontend/src/pages/PacienteDetalhes/ProntuarioPaciente/index.tsx",
  );
  assert.match(
    prontuario,
    /urlOrcamentoPaciente\(identificadorPublicoPaciente\(paciente\)/,
  );
});

// ---------- 10) Erro técnico genérico ----------

test("erro seguro: Prisma/stack/runtime viram genérico; negócio passa intacto", () => {
  const tecnicas = [
    "Invalid `prisma.paciente.findUnique()` invocation:\nArgument id: got invalid value",
    "PrismaClientKnownRequestError: P2025 record not found",
    "Cannot read properties of undefined (reading 'nome')",
    "TypeError: x is not a function",
    "connect ECONNREFUSED 127.0.0.1:5432",
    'relation "Paciente" does not exist',
    "Erro\n    at Object.<anonymous> (/app/src/server.js:10:5)",
  ];
  for (const mensagem of tecnicas) {
    assert.equal(ehMensagemTecnica(mensagem), true, mensagem);
    assert.equal(
      sanitizarCorpoErro({ erro: mensagem }, 500).erro,
      MENSAGEM_ERRO_GENERICA,
    );
  }
  const negocio = [
    "Paciente não encontrado neste ambiente.",
    "Já existe um paciente cadastrado com esse CPF.",
    "Horário já ocupado para este profissional.",
    "O NPS deve ser um número inteiro entre 0 e 10.",
  ];
  for (const mensagem of negocio) {
    assert.equal(ehMensagemTecnica(mensagem), false, mensagem);
    assert.equal(sanitizarCorpoErro({ erro: mensagem }, 422).erro, mensagem);
  }
});

test("erro seguro: stack sai, detalhes estruturados de conflito ficam, sucesso intacto", () => {
  const corpo = sanitizarCorpoErro(
    {
      erro: "Horário já ocupado.",
      codigo: "CONFLITO_AGENDA",
      stack: "at x (/app/y.js:1:1)",
      detalhes: { sugestoesHorariosLivres: [{ inicioLocal: "11:00" }] },
    },
    409,
  );
  assert.equal(corpo.stack, undefined);
  assert.deepEqual(corpo.detalhes.sugestoesHorariosLivres, [
    { inicioLocal: "11:00" },
  ]);
  const sucesso = { erro: "campo qualquer", nome: "Maria" };
  assert.equal(sanitizarCorpoErro(sucesso, 200), sucesso);
});

test("erro seguro: middleware sanitiza a saída JSON de qualquer controller", () => {
  let enviado = null;
  const response = {
    statusCode: 500,
    json(corpo) {
      enviado = corpo;
      return this;
    },
  };
  sanitizarRespostasErro({}, response, () => {});
  response.json({ erro: "Invalid `prisma.conta.create()` invocation" });
  assert.equal(enviado.erro, MENSAGEM_ERRO_GENERICA);

  const app = ler("../src/app.js");
  assert.match(app, /app\.use\(sanitizarRespostasErro\)/);
  const api = ler("../../frontend/src/services/api.ts");
  assert.match(api, /sanitizarCorpoErroApi\(error\.response\?\.data\)/);
});

// ---------- 14) PWA: selo Agora, Minha agenda, ícone, regressões ----------

test("PWA selo Agora: futuro 18h às 10h não é agora; janela real é", async () => {
  const { agendamentoAcontecendoAgora } = await import(
    "../../agenda-pwa/src/utils/data.ts"
  );
  const as10h = new Date("2026-12-14T10:00:00");
  const caso = (inicio, fim, status = "CONFIRMADO") => ({ inicio, fim, status });
  // Futuro no mesmo dia (o defeito da varredura 6).
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T18:00:00", "2026-12-14T19:00:00"),
      as10h,
    ),
    false,
  );
  // Acontecendo agora, início exato, fim exato, passado.
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T09:30:00", "2026-12-14T10:30:00"),
      as10h,
    ),
    true,
  );
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T10:00:00", "2026-12-14T11:00:00"),
      as10h,
    ),
    true,
  );
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T09:00:00", "2026-12-14T10:00:00"),
      as10h,
    ),
    false,
  );
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T08:00:00", "2026-12-14T09:00:00"),
      as10h,
    ),
    false,
  );
  // Status manda: em atendimento é agora; atendido/faltou não.
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T08:00:00", "2026-12-14T09:00:00", "EM_ATENDIMENTO"),
      as10h,
    ),
    true,
  );
  assert.equal(
    agendamentoAcontecendoAgora(
      caso("2026-12-14T09:30:00", "2026-12-14T10:30:00", "ATENDIDO"),
      as10h,
    ),
    false,
  );
  // Virando o dia: 23:30–00:30 é agora às 23:50 e às 00:10.
  const virada = caso("2026-12-14T23:30:00", "2026-12-15T00:30:00");
  assert.equal(
    agendamentoAcontecendoAgora(virada, new Date("2026-12-14T23:50:00")),
    true,
  );
  assert.equal(
    agendamentoAcontecendoAgora(virada, new Date("2026-12-15T00:10:00")),
    true,
  );
  assert.equal(
    agendamentoAcontecendoAgora(virada, new Date("2026-12-15T01:00:00")),
    false,
  );
  // Data inválida não acende o selo.
  assert.equal(agendamentoAcontecendoAgora(caso("x", "y"), as10h), false);
});

test("PWA textos: Minha agenda clara em Meu dia/Agenda/Perfil/navegação", () => {
  const hoje = ler("../../agenda-pwa/src/pages/Hoje.tsx");
  // Varredura 16 (decisão de Diego): sem parágrafo explicativo na tela;
  // fica só o rótulo curto.
  assert.doesNotMatch(hoje, /Minha agenda — só os/);
  assert.match(hoje, /Minha agenda de hoje/);
  assert.match(hoje, /agendamentoAcontecendoAgora/);
  const agenda = ler("../../agenda-pwa/src/pages/Agenda.tsx");
  assert.match(agenda, /Minha agenda/);
  assert.doesNotMatch(agenda, /não é a agenda de/);
  const perfil = ler("../../agenda-pwa/src/pages/Perfil.tsx");
  assert.match(perfil, /Minha agenda/);
  const nav = ler("../../agenda-pwa/src/components/BottomNav.tsx");
  assert.match(nav, /Minha agenda/);
  // Sem marca de letra genérica (A/M) nas telas de entrada.
  for (const tela of ["Login", "PrimeiroAcesso"]) {
    const fonte = ler(`../../agenda-pwa/src/pages/${tela}.tsx`);
    assert.doesNotMatch(fonte, /brand-mark[^>]*>\s*[AM]\s*</);
    assert.match(fonte, /CalendarIcon/);
  }
});

test("PWA regressão: manifest/sw/ícones/403 — estrutura intacta, cache renovado", () => {
  const manifest = JSON.parse(
    ler("../../agenda-pwa/public/manifest.webmanifest"),
  );
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.deepEqual(
    manifest.icons.map((icone) => icone.sizes),
    ["192x192", "512x512"],
  );
  assert.match(manifest.short_name, /Minha agenda/);

  const sw = ler("../../agenda-pwa/public/sw.js");
  // Cache novo purga o ícone "M" antigo; API nunca entra no cache.
  assert.match(sw, /clinica-app-shell-v2/);
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/);

  // Ícone é desenhado no build a partir de fonte textual (sem
  // base64, sem binário novo versionado) e a PWA continua
  // construída na imagem, sem bind mount de dist (causa do 403).
  const gerador = ler("../../agenda-pwa/scripts/gerar-icones.mjs");
  assert.doesNotMatch(gerador, /iVBORw0KGgo/);
  assert.match(gerador, /icon-192\.png/);
  assert.match(gerador, /apple-touch-icon\.png/);
  const dockerfile = ler("../../frontend/Dockerfile");
  assert.match(dockerfile, /node scripts\/gerar-icones\.mjs && npm run build/);
  assert.match(dockerfile, /agenda-app/);
  for (const compose of ["docker-compose.yml", "docker-compose.production.yml"]) {
    // Sem bind mount de dist (a menção nos comentários é histórica).
    const semComentarios = ler(`../../${compose}`)
      .split("\n")
      .filter((linha) => !linha.trim().startsWith("#"))
      .join("\n");
    assert.doesNotMatch(semComentarios, /agenda-pwa\/dist/, compose);
  }
  const nginx = ler("../../frontend/nginx.conf");
  assert.match(nginx, /location = \/agenda-app\/ \{/);
  assert.match(nginx, /try_files \/agenda-app\/index\.html/);

  // Arquivos gerados localmente existem e são PNG de verdade.
  for (const nome of ["icon-192.png", "icon-512.png", "apple-touch-icon.png"]) {
    const caminho = new URL(`../../agenda-pwa/public/${nome}`, import.meta.url);
    if (existsSync(caminho)) {
      const bytes = readFileSync(caminho);
      assert.deepEqual([...bytes.subarray(0, 4)], [137, 80, 78, 71], nome);
    }
  }
});
