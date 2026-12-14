// Testes da prioridade do tema (varredura 5).
// Rodar com: node --test src/utils/tema.test.mjs (a partir de frontend/).
import assert from "node:assert/strict";
import test from "node:test";

// tema.ts usa document/localStorage só dentro das funções de
// aplicação/marca; resolverCorTema com cor fora do padrão não toca
// no armazenamento. Para o caso "dourado explícito", simulamos o
// localStorage mínimo.
const armazenamento = new Map();
globalThis.window = {
  localStorage: {
    getItem: (chave) => armazenamento.get(chave) ?? null,
    setItem: (chave, valor) => armazenamento.set(chave, valor),
  },
};

const { resolverCorTema, marcarTemaUsuarioExplicito } = await import(
  "./tema.ts"
);

test("Azul salvo vence o tema dourado da clínica", () => {
  assert.equal(
    resolverCorTema({
      corUsuario: "#2563EB",
      corClinica: "#C6A96B",
      usuarioId: "u1",
    }),
    "#2563EB",
  );
});

test("sem preferência explícita, vale a identidade da clínica", () => {
  assert.equal(
    resolverCorTema({
      corUsuario: "#C6A96B",
      corClinica: "#0EA5E9",
      usuarioId: "u2",
    }),
    "#0EA5E9",
  );
});

test("dourado salvo explicitamente vence clínica de outra cor", () => {
  marcarTemaUsuarioExplicito("u3", "#C6A96B");
  assert.equal(
    resolverCorTema({
      corUsuario: "#C6A96B",
      corClinica: "#0EA5E9",
      usuarioId: "u3",
    }),
    "#C6A96B",
  );
});

test("antes do login (sem usuário), vale a clínica", () => {
  assert.equal(
    resolverCorTema({ corClinica: "#16A34A" }),
    "#16A34A",
  );
});

test("cores inválidas caem no padrão", () => {
  assert.equal(
    resolverCorTema({ corUsuario: "azul", corClinica: null }),
    "#C6A96B",
  );
});
