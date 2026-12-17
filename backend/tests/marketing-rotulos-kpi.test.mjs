import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const dash = readFileSync(new URL("../src/services/marketing-dashboard.service.js", import.meta.url), "utf8");
const intel = readFileSync(new URL("../src/services/marketing-inteligencia.service.js", import.meta.url), "utf8");
test("KPI derivado sem denominador é null, nunca zero", () => {
  const bloco = dash.slice(dash.indexOf("function finalizar("), dash.indexOf("function percentual("));
  for (const campo of ["cpl", "ctr", "cpc", "cpm", "frequencia"]) {
    assert.match(bloco, new RegExp("\\n    " + campo + ":[\\s\\S]{0,160}: null,"), campo);
  }
  assert.ok(!bloco.includes(": 0,"));
  // zero real continua zero
  assert.match(bloco, /investimento,/);
  assert.match(bloco, /leads,/);
});
test("status desconhecido legível, sem código cru", () => {
  assert.match(intel, /WITH_ISSUES/);
  assert.ok(!intel.includes("mapa[valor] ||\n    status"));
});
