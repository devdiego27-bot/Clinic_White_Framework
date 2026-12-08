import assert from "node:assert/strict";

import test from "node:test";

import {
  autorizarAcessoIndividualPorModulo,
} from "../src/middlewares/permissoes.middleware.js";

function executarMiddleware({
  path,
  perfil =
    "PROFISSIONAL",

  modulosPermitidos = [],
  method =
    "GET",
}) {
  let chamouNext =
    false;

  let status =
    200;

  let corpo =
    null;

  const request = {
    method,
    path,

    usuario: {
      id:
        "usuario-teste",

      perfil,
      modulosPermitidos,
    },
  };

  const response = {
    status(
      novoStatus,
    ) {
      status =
        novoStatus;

      return this;
    },

    json(
      novoCorpo,
    ) {
      corpo =
        novoCorpo;

      return this;
    },
  };

  autorizarAcessoIndividualPorModulo(
    request,
    response,
    () => {
      chamouNext =
        true;
    },
  );

  return {
    chamouNext,
    status,
    corpo,
  };
}

const modulosProfissionalPadrao = [
  "PRODUCAO_REPASSE",
  "AGENDA",
  "PACIENTES",
  "PROCEDIMENTOS",
];

test(
  "profissional acessa os modulos explicitamente permitidos",
  () => {
    const cenarios = [
      {
        path:
          "/producao-profissional/resumo",

        modulo:
          "PRODUCAO_REPASSE",
      },

      {
        path:
          "/agenda",

        modulo:
          "AGENDA",
      },

      {
        path:
          "/pacientes",

        modulo:
          "PACIENTES",
      },

      {
        path:
          "/procedimentos",

        modulo:
          "PROCEDIMENTOS",
      },
    ];

    for (
      const cenario of
      cenarios
    ) {
      const resultado =
        executarMiddleware({
          path:
            cenario.path,

          modulosPermitidos:
            modulosProfissionalPadrao,
        });

      assert.equal(
        resultado.chamouNext,
        true,
        `${cenario.modulo} deveria ser permitido.`,
      );

      assert.equal(
        resultado.status,
        200,
      );
    }
  },
);

test(
  "PACIENTES libera as dependencias clinicas do prontuario",
  () => {
    const rotasPaciente = [
      "/pacientes/paciente-1/odontologia",
      "/pacientes/paciente-1/anamneses",
      "/pacientes/paciente-1/evolucoes",
      "/pacientes/paciente-1/fotos",
      "/pacientes/paciente-1/orcamentos",
      "/pacientes/paciente-1/agendamentos",
      "/pacientes/paciente-1/financeiro/resumo",
    ];

    for (
      const path of
      rotasPaciente
    ) {
      const resultado =
        executarMiddleware({
          path,

          modulosPermitidos: [
            "PACIENTES",
          ],
        });

      assert.equal(
        resultado.chamouNext,
        true,
        `${path} deveria acompanhar o modulo PACIENTES.`,
      );
    }
  },
);

test(
  "AGENDA libera suas dependencias",
  () => {
    const rotasAgenda = [
      "/agenda",
      "/agenda/profissionais",
      "/agendamentos/agendamento-1",
      "/bloqueios-agenda/bloqueio-1",
    ];

    for (
      const path of
      rotasAgenda
    ) {
      const resultado =
        executarMiddleware({
          path,

          modulosPermitidos: [
            "AGENDA",
          ],
        });

      assert.equal(
        resultado.chamouNext,
        true,
        `${path} deveria acompanhar AGENDA.`,
      );
    }
  },
);

test(
  "modulo desmarcado e bloqueado com HTTP 403",
  () => {
    const resultado =
      executarMiddleware({
        path:
          "/produtos",

        modulosPermitidos:
          modulosProfissionalPadrao,
      });

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      403,
    );

    assert.equal(
      resultado.corpo
        ?.modulo,
      "PRODUTOS",
    );
  },
);

test(
  "dashboard de pacientes e bloqueado para profissional",
  () => {
    const resultado =
      executarMiddleware({
        path:
          "/pacientes/dashboard/geral",

        modulosPermitidos:
          modulosProfissionalPadrao,
      });

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      403,
    );

    assert.equal(
      resultado.corpo
        ?.modulo,
      "DASHBOARD_PACIENTES",
    );
  },
);

test(
  "profissional legado sem lista recebe fallback seguro",
  () => {
    const agenda =
      executarMiddleware({
        path:
          "/agenda",

        modulosPermitidos: [],
      });

    const pacientes =
      executarMiddleware({
        path:
          "/pacientes",

        modulosPermitidos: [],
      });

    const produtos =
      executarMiddleware({
        path:
          "/produtos",

        modulosPermitidos: [],
      });

    assert.equal(
      agenda.chamouNext,
      true,
    );

    assert.equal(
      pacientes.chamouNext,
      true,
    );

    assert.equal(
      produtos.chamouNext,
      false,
    );

    assert.equal(
      produtos.status,
      403,
    );
  },
);

test(
  "ADMIN nao e limitado por modulosPermitidos",
  () => {
    const resultado =
      executarMiddleware({
        path:
          "/produtos",

        perfil:
          "ADMIN",

        modulosPermitidos: [],
      });

    assert.equal(
      resultado.chamouNext,
      true,
    );

    assert.equal(
      resultado.status,
      200,
    );
  },
);

test(
  "RECEPCAO mantem comportamento anterior nesta camada",
  () => {
    const resultado =
      executarMiddleware({
        path:
          "/produtos",

        perfil:
          "RECEPCAO",

        modulosPermitidos: [],
      });

    assert.equal(
      resultado.chamouNext,
      true,
    );
  },
);

test(
  "rota desconhecida segue para as demais politicas",
  () => {
    const resultado =
      executarMiddleware({
        path:
          "/rota-nao-classificada",

        modulosPermitidos:
          modulosProfissionalPadrao,
      });

    assert.equal(
      resultado.chamouNext,
      true,
    );
  },
);