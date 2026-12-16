// Varredura 14 — primeiros testes do agenda-pwa (antes: 0).
// Contagem de hoje (0 / exatamente 1 / vários, cancelado e falta
// fora), dedupe entre áreas e selo Agora. O "só os meus" é do
// backend (/agenda/minha ignora profissionalId do cliente) e está
// provado por contrato em backend/tests/varredura14-parte3-semprova.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  agendamentoAcontecendoAgora,
  contarAtendimentosAtivos,
  deduplicarPorId,
  resumoAgendamentosDoDia,
} from "./data.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

// Meio-dia local: mesmaData compara dia local, sem borda de fuso.
const hoje = new Date(2026, 11, 16, 12, 0, 0);
const item = (id, status, hora = 9, dia = 16) => ({
  id,
  status,
  inicio: new Date(2026, 11, dia, hora, 0, 0).toISOString(),
  fim: new Date(2026, 11, dia, hora + 1, 0, 0).toISOString(),
});

test("PWA contagem: dia sem atendimento conta 0 em tudo", () => {
  const resumo = resumoAgendamentosDoDia([], hoje);
  assert.equal(resumo.ativos.length, 0);
  assert.equal(resumo.pendentes, 0);
  assert.equal(resumo.faltas, 0);
});

test("PWA contagem: exatamente 1 atendimento conta 1 (singular da tela)", () => {
  const resumo = resumoAgendamentosDoDia([item("a1", "CONFIRMADO")], hoje);
  assert.equal(resumo.ativos.length, 1);
  assert.equal(resumo.confirmados, 1);
  assert.equal(resumo.pendentes, 0);
});

test("PWA contagem: cancelado e falta fora dos ativos; falta conta à parte", () => {
  const resumo = resumoAgendamentosDoDia(
    [
      item("a1", "AGENDADO", 8),
      item("a2", "CONFIRMADO", 9),
      item("a3", "ATENDIDO", 10),
      item("a4", "EM_ATENDIMENTO", 11),
      item("a5", "CANCELADO", 13),
      item("a6", "FALTOU", 14),
      item("a7", "AGENDADO", 9, 17), // amanhã não entra em hoje
    ],
    hoje,
  );
  assert.equal(resumo.ativos.length, 4);
  assert.equal(resumo.pendentes, 1);
  assert.equal(resumo.confirmados, 1);
  assert.equal(resumo.atendidos, 1);
  assert.equal(resumo.emAtendimento, 1);
  assert.equal(resumo.faltas, 1);
  // Pendentes+confirmados+atendidos+em atendimento fecham os ativos.
  assert.equal(
    resumo.pendentes + resumo.confirmados + resumo.atendidos + resumo.emAtendimento,
    resumo.ativos.length,
  );
});

test("PWA contagem: Agenda e Hoje usam o mesmo critério (função única)", () => {
  const itens = [item("a1", "AGENDADO"), item("a2", "CANCELADO"), item("a3", "FALTOU")];
  assert.equal(contarAtendimentosAtivos(itens), 1);
  assert.match(ler("../pages/Hoje.tsx"), /resumoAgendamentosDoDia\(agendamentos\)/);
  assert.match(ler("../pages/Agenda.tsx"), /contarAtendimentosAtivos\(agendamentos\)/);
  // Nenhuma das telas volta a filtrar cancelado/falta por conta própria.
  for (const tela of ["../pages/Hoje.tsx", "../pages/Agenda.tsx"]) {
    assert.doesNotMatch(ler(tela), /\["CANCELADO", "FALTOU"\]\.includes/);
  }
});

test("PWA duas áreas: mesmo id nas duas áreas lista/conta uma vez só", () => {
  const dasDuasAreas = [
    { id: "bloq-ambas", area: "ODONTOLOGIA" },
    { id: "ag-1", area: "ODONTOLOGIA" },
    { id: "bloq-ambas", area: "HARMONIZACAO" },
    { id: "ag-2", area: "HARMONIZACAO" },
  ];
  assert.deepEqual(
    deduplicarPorId(dasDuasAreas).map((i) => i.id),
    ["bloq-ambas", "ag-1", "ag-2"],
  );
  assert.match(ler("../services/agenda.ts"), /deduplicarPorId\(respostas/);
  // Só o endpoint do próprio usuário, sem profissionalId do cliente.
  const servico = ler("../services/agenda.ts");
  assert.match(servico, /"\/agenda\/minha"/);
  assert.doesNotMatch(servico, /profissionalId/);
});

test("PWA selo Agora: futuro não é agora; em atendimento é; encerrado não", () => {
  const agora = new Date(2026, 11, 16, 10, 0, 0);
  assert.equal(agendamentoAcontecendoAgora(item("f", "CONFIRMADO", 18), agora), false);
  assert.equal(agendamentoAcontecendoAgora(item("a", "EM_ATENDIMENTO", 8), agora), true);
  assert.equal(agendamentoAcontecendoAgora({ ...item("d", "CONFIRMADO", 9), fim: new Date(2026, 11, 16, 10, 30).toISOString() }, agora), true);
  assert.equal(agendamentoAcontecendoAgora(item("x", "ATENDIDO", 9), agora), false);
  assert.equal(agendamentoAcontecendoAgora(item("c", "CANCELADO", 9), agora), false);
});
