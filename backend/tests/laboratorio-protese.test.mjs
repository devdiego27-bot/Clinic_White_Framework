// Testes do módulo Laboratório de Prótese (framework multi-clínica).
// Não precisam de banco real: cobrem catálogo, mapeamento de rota do
// middleware, validação zod dos payloads e as regras puras do service
// (transições de status, pedido editável, atraso e datas automáticas).

import assert from "node:assert/strict";

import test from "node:test";

process.env.REGISTRO_DATABASE_URL = "";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "teste-local-laboratorio-protese-segredo-com-mais-de-32-caracteres";

import {
  MODULOS_BASE,
  MODULOS_OPCIONAIS,
  moduloValido,
  validarConjuntoModulos,
} from "../src/lib/catalogo-modulos.js";

import {
  resolverModulosTenant,
} from "../src/lib/registro.js";

import {
  moduloDaRota,
} from "../src/middlewares/modulo-tenant.middleware.js";

import {
  esquemaAtualizarPedido,
  esquemaCriarPedido,
} from "../src/controllers/laboratorio-protese.controller.js";

import {
  STATUS_PEDIDO_PROTESE,
  TIPOS_TRABALHO_PROTESE,
  TRANSICOES_STATUS_PEDIDO,
  pedidoEstaAtrasado,
  resolverDatasTransicao,
  validarPacienteOdontologiaProtese,
  validarPedidoEditavel,
  validarTransicaoStatus,
} from "../src/services/laboratorio-protese.service.js";

test("catálogo: laboratorio-protese é módulo opcional válido", () => {
  assert.ok(MODULOS_OPCIONAIS.includes("laboratorio-protese"));
  assert.equal(moduloValido("laboratorio-protese"), true);
  assert.equal(
    validarConjuntoModulos([...MODULOS_BASE, "laboratorio-protese"]).valido,
    true,
  );
});

test("catálogo: laboratorio-protese depende de pacientes", () => {
  const semPacientes = [...MODULOS_BASE, "laboratorio-protese"].filter(
    (modulo) => modulo !== "pacientes",
  );

  assert.equal(validarConjuntoModulos(semPacientes).valido, false);
});

test("middleware de módulo: /laboratorio-protese mapeia para o catálogo", () => {
  assert.equal(moduloDaRota("/laboratorio-protese"), "laboratorio-protese");
  assert.equal(
    moduloDaRota("/laboratorio-protese/123"),
    "laboratorio-protese",
  );
  assert.equal(
    moduloDaRota("/laboratorio-protese/laboratorios"),
    "laboratorio-protese",
  );
  // Outras rotas não mudam de módulo.
  assert.equal(moduloDaRota("/ortodontia"), "ortodontia");
  assert.equal(moduloDaRota("/pacientes/123"), null);
});

test("resolverModulosTenant: sem linhas, laboratorio-protese entra habilitado", () => {
  const resolvidos = resolverModulosTenant([]);

  assert.ok(resolvidos.includes("laboratorio-protese"));
});

test("tipos de trabalho: lista fechada do contrato", () => {
  assert.deepEqual(TIPOS_TRABALHO_PROTESE, [
    "COROA",
    "PONTE_FIXA",
    "PROTESE_TOTAL",
    "PROTESE_PARCIAL_REMOVIVEL",
    "PROTESE_SOBRE_IMPLANTE",
    "FACETA_LENTE",
    "APARELHO",
    "OUTRO",
  ]);
});

test("status do pedido: lista fechada do contrato", () => {
  assert.deepEqual(STATUS_PEDIDO_PROTESE, [
    "AGUARDANDO_ENVIO",
    "ENVIADO",
    "EM_PRODUCAO",
    "RECEBIDO",
    "INSTALADO",
    "REFEITO",
    "CANCELADO",
  ]);
});

test("transições: fluxo feliz completo é permitido", () => {
  const fluxo = [
    "AGUARDANDO_ENVIO",
    "ENVIADO",
    "EM_PRODUCAO",
    "RECEBIDO",
    "INSTALADO",
  ];

  for (let i = 0; i < fluxo.length - 1; i += 1) {
    assert.doesNotThrow(() => validarTransicaoStatus(fluxo[i], fluxo[i + 1]));
  }
});

test("transições: atalhos e retrabalho são permitidos", () => {
  // Laboratório que entrega sem etapa de produção registrada.
  assert.doesNotThrow(() => validarTransicaoStatus("ENVIADO", "RECEBIDO"));
  // Retrabalho depois de recebido e depois de instalado.
  assert.doesNotThrow(() => validarTransicaoStatus("RECEBIDO", "REFEITO"));
  assert.doesNotThrow(() => validarTransicaoStatus("INSTALADO", "REFEITO"));
  // Reenvio após retrabalho.
  assert.doesNotThrow(() => validarTransicaoStatus("REFEITO", "ENVIADO"));
  // Cancelamento antes da instalação.
  for (const status of [
    "AGUARDANDO_ENVIO",
    "ENVIADO",
    "EM_PRODUCAO",
    "RECEBIDO",
    "REFEITO",
  ]) {
    assert.doesNotThrow(() => validarTransicaoStatus(status, "CANCELADO"));
  }
});

test("transições: instalar antes de receber é proibido", () => {
  for (const status of ["AGUARDANDO_ENVIO", "ENVIADO", "EM_PRODUCAO", "REFEITO"]) {
    assert.throws(
      () => validarTransicaoStatus(status, "INSTALADO"),
      /Não é possível mudar o pedido/,
    );
  }
});

test("transições: cancelado é terminal e instalado não cancela", () => {
  for (const status of STATUS_PEDIDO_PROTESE) {
    if (status === "CANCELADO") continue;
    assert.throws(() => validarTransicaoStatus("CANCELADO", status));
  }

  assert.throws(() => validarTransicaoStatus("INSTALADO", "CANCELADO"));
  assert.throws(() => validarTransicaoStatus("INSTALADO", "RECEBIDO"));
  assert.deepEqual(TRANSICOES_STATUS_PEDIDO.CANCELADO, []);
});

test("transições: mesmo status é sem mudança (permitido)", () => {
  for (const status of STATUS_PEDIDO_PROTESE) {
    assert.doesNotThrow(() => validarTransicaoStatus(status, status));
  }
});

test("pedido editável: cancelado e instalado bloqueiam edição", () => {
  assert.throws(
    () => validarPedidoEditavel({ status: "CANCELADO" }),
    /cancelado/,
  );
  assert.throws(
    () => validarPedidoEditavel({ status: "INSTALADO" }),
    /instalado/,
  );
  assert.doesNotThrow(() => validarPedidoEditavel({ status: "ENVIADO" }));
  assert.throws(() => validarPedidoEditavel(null), /não encontrado/);
});

test("paciente: precisa estar na área de Odontologia", () => {
  assert.doesNotThrow(() =>
    validarPacienteOdontologiaProtese({
      areasAtendimento: [{ areaSistema: "ODONTOLOGIA" }],
    }),
  );
  // Sem classificação de área: permitido (mesma regra da ortodontia).
  assert.doesNotThrow(() =>
    validarPacienteOdontologiaProtese({ areasAtendimento: [] }),
  );
  assert.throws(
    () =>
      validarPacienteOdontologiaProtese({
        areasAtendimento: [{ areaSistema: "HARMONIZACAO" }],
      }),
    /Odontologia/,
  );
  assert.throws(() => validarPacienteOdontologiaProtese(null), /Paciente/);
});

test("atraso: prazo vencido e ainda no laboratório", () => {
  const agora = new Date("2026-12-11T15:00:00.000Z");

  assert.equal(
    pedidoEstaAtrasado(
      { status: "ENVIADO", prazoEntrega: "2026-12-10T00:00:00.000Z" },
      agora,
    ),
    true,
  );
  assert.equal(
    pedidoEstaAtrasado(
      { status: "EM_PRODUCAO", prazoEntrega: "2026-12-01T00:00:00.000Z" },
      agora,
    ),
    true,
  );
  // Prazo de hoje não é atraso; prazo futuro também não.
  assert.equal(
    pedidoEstaAtrasado(
      { status: "ENVIADO", prazoEntrega: "2026-12-11T00:00:00.000Z" },
      agora,
    ),
    false,
  );
  assert.equal(
    pedidoEstaAtrasado(
      { status: "ENVIADO", prazoEntrega: "2026-12-20T00:00:00.000Z" },
      agora,
    ),
    false,
  );
  // Já recebido/instalado/cancelado não atrasa, mesmo com prazo vencido.
  for (const status of ["RECEBIDO", "INSTALADO", "CANCELADO"]) {
    assert.equal(
      pedidoEstaAtrasado(
        { status, prazoEntrega: "2026-12-01T00:00:00.000Z" },
        agora,
      ),
      false,
    );
  }
  // Sem prazo: nunca atrasado.
  assert.equal(
    pedidoEstaAtrasado({ status: "ENVIADO", prazoEntrega: null }, agora),
    false,
  );
});

test("datas automáticas da transição", () => {
  const agora = new Date("2026-12-11T15:00:00.000Z");

  assert.deepEqual(
    resolverDatasTransicao({ status: "AGUARDANDO_ENVIO" }, "ENVIADO", agora),
    { dataEnvio: agora },
  );
  assert.deepEqual(
    resolverDatasTransicao({ status: "EM_PRODUCAO" }, "RECEBIDO", agora),
    { dataRecebimento: agora },
  );
  assert.deepEqual(
    resolverDatasTransicao({ status: "RECEBIDO" }, "INSTALADO", agora),
    { dataInstalacao: agora },
  );
  assert.deepEqual(
    resolverDatasTransicao({ status: "INSTALADO" }, "REFEITO", agora),
    { dataRecebimento: null, dataInstalacao: null },
  );
  assert.deepEqual(
    resolverDatasTransicao({ status: "ENVIADO" }, "EM_PRODUCAO", agora),
    {},
  );
  assert.deepEqual(
    resolverDatasTransicao({ status: "ENVIADO" }, "CANCELADO", agora),
    {},
  );
});

test("zod criar: payload válido passa", () => {
  const resultado = esquemaCriarPedido.safeParse({
    pacienteId: "pac-1",
    tipo: "COROA",
    dentes: "36, 37",
    laboratorio: "Laboratório Teste",
    prazoEntrega: "2026-12-20",
    custoLaboratorio: 450.5,
  });

  assert.equal(resultado.success, true);
});

test("zod criar: tipo fora da lista, sem laboratório e custo negativo falham", () => {
  const base = {
    pacienteId: "pac-1",
    tipo: "COROA",
    laboratorio: "Laboratório Teste",
  };

  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, tipo: "IMPLANTE" }).success,
    false,
  );
  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, laboratorio: "  " }).success,
    false,
  );
  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, custoLaboratorio: -10 }).success,
    false,
  );
  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, prazoEntrega: "não é data" })
      .success,
    false,
  );
  // Status inicial só aguardando envio ou enviado.
  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, status: "INSTALADO" }).success,
    false,
  );
  assert.equal(
    esquemaCriarPedido.safeParse({ ...base, status: "ENVIADO" }).success,
    true,
  );
});

test("zod atualizar: status fora da lista falha, campos parciais passam", () => {
  assert.equal(
    esquemaAtualizarPedido.safeParse({ status: "PRONTO" }).success,
    false,
  );
  assert.equal(
    esquemaAtualizarPedido.safeParse({ status: "EM_PRODUCAO" }).success,
    true,
  );
  assert.equal(
    esquemaAtualizarPedido.safeParse({ custoLaboratorio: null }).success,
    true,
  );
  assert.equal(esquemaAtualizarPedido.safeParse({}).success, true);
});
