// Varredura 3 (guia + agenda): sugestões de horários livres acompanham
// o expediente da grade (08:00–19:30 de Brasília) e nunca caem em cima
// de um ocupado — inclusive o encaixe colado das 19:00 às 19:30.
import test from "node:test";
import assert from "node:assert/strict";

import {
  intervalosConflitam,
  sugerirHorariosLivres,
} from "../src/services/agenda-conflito.service.js";

// Segunda 14/12/2026. São Paulo = UTC-3: 19:00 SP = 22:00Z.
test("sugestão usa o fim do expediente: 19:00–19:30 livre é sugerido", () => {
  const sugestoes = sugerirHorariosLivres({
    // Pedido 18:30–19:00 SP, ocupado.
    inicio: new Date("2026-12-14T21:30:00Z"),
    fim: new Date("2026-12-14T22:00:00Z"),
    ocupados: [
      // 08:00–19:00 SP ocupado o dia todo até as 19:00.
      { inicio: "2026-12-14T11:00:00Z", fim: "2026-12-14T22:00:00Z" },
    ],
  });
  assert.ok(
    sugestoes.some(
      (s) =>
        s.inicio.toISOString() === "2026-12-14T22:00:00.000Z" &&
        s.fim.toISOString() === "2026-12-14T22:30:00.000Z",
    ),
    `esperava 19:00–19:30 SP nas sugestões: ${JSON.stringify(sugestoes)}`,
  );
});

test("nenhuma sugestão passa das 19:30 nem conflita com ocupado", () => {
  const ocupados = [
    { inicio: "2026-12-14T13:00:00Z", fim: "2026-12-14T14:00:00Z" },
    { inicio: "2026-12-14T15:00:00Z", fim: "2026-12-14T22:00:00Z" },
  ];
  const sugestoes = sugerirHorariosLivres({
    inicio: new Date("2026-12-14T13:00:00Z"),
    fim: new Date("2026-12-14T14:00:00Z"),
    ocupados,
  });
  assert.ok(sugestoes.length > 0);
  for (const sugestao of sugestoes) {
    // Fim no máximo 19:30 SP = 22:30Z do mesmo dia (ou dia seguinte).
    const fimSp = new Date(sugestao.fim.getTime() - 3 * 3600000);
    assert.ok(
      fimSp.getUTCHours() * 60 + fimSp.getUTCMinutes() <= 19 * 60 + 30,
    );
    for (const ocupado of ocupados) {
      assert.equal(
        intervalosConflitam(
          sugestao.inicio,
          sugestao.fim,
          new Date(ocupado.inicio),
          new Date(ocupado.fim),
        ),
        false,
      );
    }
  }
});
