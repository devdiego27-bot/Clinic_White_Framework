import {
  modulosPublicados,
} from "../modules/modulos-publicados";

import type {
  AreaSistema,
  PerfilUsuario,
} from "../types/auth";

import {
  obterRotaInicialPerfil,
  recursoDisponivelNaArea,
  usuarioPodeAcessar,
} from "./permissoes";

import type {
  RecursoSistema,
} from "./permissoes";

export interface ModuloConfiguravelUsuario {
  recurso:
    RecursoSistema;

  titulo:
    string;

  descricao:
    string;

  grupo:
    string;

  ordem:
    number;
}

const modulosBaseProfissional:
  ModuloConfiguravelUsuario[] = [
    {
      recurso:
        "MARKETING",

      titulo:
        "Marketing Intelligence",

      descricao:
        "Dashboard gerencial de campanhas, anúncios, investimento, leads e performance da Meta.",

      grupo:
        "Gestão",

      ordem:
        5,
    },

    {
      recurso:
        "PRODUCAO_REPASSE",

      titulo:
        "Minha Produção",

      descricao:
        "Produção profissional, custos e acompanhamento de repasses.",

      grupo:
        "Gestão",

      ordem:
        10,
    },

    {
      recurso:
        "AGENDA",

      titulo:
        "Agenda",

      descricao:
        "Agenda de atendimentos e compromissos.",

      grupo:
        "Gestão",

      ordem:
        20,
    },

    {
      recurso:
        "PACIENTES",

      titulo:
        "Pacientes",

      descricao:
        "Cadastro, prontuário e informações clínicas dos pacientes.",

      grupo:
        "Gestão",

      ordem:
        30,
    },

    {
      recurso:
        "ORTODONTIA",

      titulo:
        "Acompanhamento Ortodôntico",

      descricao:
        "Manutenções do aparelho, trocas de alinhador e retornos ortodônticos.",

      grupo:
        "Gestão",

      ordem:
        40,
    },

    {
      recurso:
        "LABORATORIO_PROTESE",

      titulo:
        "Laboratório de Prótese",

      descricao:
        "Pedidos de trabalhos protéticos, prazos e histórico de status.",

      grupo:
        "Gestão",

      ordem:
        50,
    },
  ];

const nomesGrupo:
  Record<
    string,
    string
  > = {
    GESTAO:
      "Gestão",

    CLINICA:
      "Clínica",

    FINANCEIRO:
      "Financeiro",

    ADMINISTRACAO:
      "Administração",
  };

function normalizarModulos(
  modulos:
    readonly string[] |
    null |
    undefined,
) {
  return Array.from(
    new Set(
      (
        modulos ||
        []
      )
        .map(
          (
            modulo,
          ) =>
            String(
              modulo ||
                "",
            )
              .trim()
              .toUpperCase(),
        )
        .filter(Boolean),
    ),
  );
}

export function obterModulosConfiguraveisUsuario(
  perfil:
    PerfilUsuario,

  areas:
    readonly AreaSistema[],
):
  ModuloConfiguravelUsuario[] {
  /*
   * Nesta etapa a selecao individual pertence
   * especificamente ao perfil PROFISSIONAL.
   */
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return [];
  }

  const areasEfetivas =
    areas.length >
    0
      ? areas
      : [
          "HARMONIZACAO" as
            AreaSistema,
        ];

  const publicados:
    ModuloConfiguravelUsuario[] =
    modulosPublicados
      .filter(
        (
          modulo,
        ) =>
          modulo
            .perfisVisualizar
            .includes(
              "PROFISSIONAL",
            ),
      )
      .map(
        (
          modulo,
        ) => ({
          recurso:
            modulo.recurso as
              RecursoSistema,

          titulo:
            modulo.titulo,

          descricao:
            modulo.descricao,

          grupo:
            nomesGrupo[
              modulo.secao
            ] ||
            "Outros",

          ordem:
            100 +
            modulo.ordem,
        }),
      );

  /*
   * Dashboard de Pacientes NAO e colocado
   * no catalogo configuravel do profissional.
   */
  return [
    ...modulosBaseProfissional,
    ...publicados,
  ]
    .filter(
      (
        modulo,
      ) =>
        (
          modulo.recurso ===
            "MARKETING" ||
          usuarioPodeAcessar(
            perfil,
            modulo.recurso,
          )
        ),
    )
    .filter(
      (
        modulo,
      ) =>
        areasEfetivas.some(
          (
            area,
          ) =>
            (
              modulo.recurso ===
                "MARKETING" ||
              recursoDisponivelNaArea(
                modulo.recurso,
                area,
              )
            ),
        ),
    )
    .sort(
      (
        primeiro,
        segundo,
      ) =>
        primeiro.ordem -
        segundo.ordem,
    );
}

export function filtrarModulosPermitidosUsuario(
  perfil:
    PerfilUsuario,

  areas:
    readonly AreaSistema[],

  modulos:
    readonly string[],
) {
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return [];
  }

  const recursosValidos =
    new Set(
      obterModulosConfiguraveisUsuario(
        perfil,
        areas,
      ).map(
        (
          modulo,
        ) =>
          modulo.recurso,
      ),
    );

  return normalizarModulos(
    modulos,
  ).filter(
    (
      modulo,
    ) =>
      recursosValidos.has(
        modulo as
          RecursoSistema,
      ),
  );
}

export function obterModulosPadraoUsuario(
  perfil:
    PerfilUsuario,

  areas:
    readonly AreaSistema[],
) {
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return [];
  }

  const preferidos = [
    "PRODUCAO_REPASSE",
    "AGENDA",
    "PACIENTES",
    "PROCEDIMENTOS",
  ];

  const disponiveis =
    new Set(
      obterModulosConfiguraveisUsuario(
        perfil,
        areas,
      ).map(
        (
          modulo,
        ) =>
          modulo.recurso,
      ),
    );

  return preferidos.filter(
    (
      recurso,
    ) =>
      disponiveis.has(
        recurso as
          RecursoSistema,
      ),
  );
}

export function possuiModuloSelecionadoNaArea(
  perfil:
    PerfilUsuario,

  area:
    AreaSistema,

  modulos:
    readonly string[],
) {
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return true;
  }

  return normalizarModulos(
    modulos,
  ).some(
    (
      modulo,
    ) =>
      usuarioPodeAcessar(
        perfil,
        modulo as
          RecursoSistema,
        area,
      ),
  );
}
export function usuarioPodeAcessarIndividual(
  perfil:
    PerfilUsuario,

  recurso:
    RecursoSistema,

  area:
    AreaSistema,

  modulosPermitidos:
    readonly string[] |
    null |
    undefined,
) {

  /*
   * PERMISSAO_INDIVIDUAL_MARKETING_V1
   *
   * Marketing possui dados gerenciais sensiveis.
   * ADMIN sempre acessa.
   * PROFISSIONAL somente acessa mediante liberacao
   * explicita em modulosPermitidos.
   */
  if (
    recurso ===
    "MARKETING"
  ) {
    if (
      perfil ===
      "ADMIN"
    ) {
      return true;
    }

    if (
      perfil !==
      "PROFISSIONAL"
    ) {
      return false;
    }

    return normalizarModulos(
      modulosPermitidos,
    ).includes(
      "MARKETING",
    );
  }

  /*
   * Perfil + ambiente continuam sendo o teto máximo.
   */
  if (
    !usuarioPodeAcessar(
      perfil,
      recurso,
      area,
    )
  ) {
    return false;
  }

  /*
   * Permissão individual é aplicada ao profissional.
   * Os demais perfis mantêm a regra existente.
   */
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return true;
  }

  /*
   * Dashboard de Pacientes é gerencial e nunca faz
   * parte do acesso padrão do profissional.
   */
  if (
    recurso ===
    "DASHBOARD_PACIENTES"
  ) {
    return false;
  }

  const informados =
    normalizarModulos(
      modulosPermitidos,
    );

  const efetivos =
    informados.length >
    0
      ? filtrarModulosPermitidosUsuario(
          perfil,
          [
            area,
          ],
          informados,
        )
      : obterModulosPadraoUsuario(
          perfil,
          [
            area,
          ],
        );

  return efetivos.includes(
    recurso,
  );
}

export function obterRotaInicialUsuario(
  perfil:
    PerfilUsuario,

  area:
    AreaSistema,

  modulosPermitidos:
    readonly string[] |
    null |
    undefined,
) {
  /*
   * Outros perfis continuam exatamente com
   * o redirecionamento já existente.
   */
  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return obterRotaInicialPerfil(
      perfil,
      area,
    );
  }

  const rotasPrincipais:
    Array<{
      recurso:
        RecursoSistema;

      rota:
        string;
    }> = [
      {
        recurso:
          "PRODUCAO_REPASSE",

        rota:
          "/producao-repasse",
      },
      {
        recurso:
          "AGENDA",

        rota:
          "/agenda",
      },
      {
        recurso:
          "PACIENTES",

        rota:
          "/pacientes",
      },
    ];

  for (
    const item of
    rotasPrincipais
  ) {
    if (
      usuarioPodeAcessarIndividual(
        perfil,
        item.recurso,
        area,
        modulosPermitidos,
      )
    ) {
      return item.rota;
    }
  }

  const primeiroPublicado =
    modulosPublicados.find(
      (
        modulo,
      ) =>
        usuarioPodeAcessarIndividual(
          perfil,
          modulo.recurso as
            RecursoSistema,
          area,
          modulosPermitidos,
        ),
    );

  if (
    primeiroPublicado
  ) {
    return primeiroPublicado
      .rota;
  }

  return "/login";
}
