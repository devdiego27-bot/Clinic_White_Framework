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

import {
  SUBPERMISSOES_MARKETING,
  temAcessoMarketing,
} from "./permissoes-marketing";

export interface ModuloConfiguravelUsuario {
  recurso:
    RecursoSistema | string;

  titulo:
    string;

  grupo:
    string;

  ordem:
    number;
}

const modulosBaseProfissional:
  ModuloConfiguravelUsuario[] = [
    ...SUBPERMISSOES_MARKETING.map(
      (subpermissao, indice) => ({
        recurso: subpermissao.recurso,
        titulo: subpermissao.titulo,
        grupo: "Gestão",
        ordem: 5 + indice,
      }),
    ),

    {
      recurso:
        "PRODUCAO_REPASSE",

      titulo:
        "Minha Produção",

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
   * A seleção individual de módulos pertence ao perfil
   * PROFISSIONAL. Os demais perfis não-administradores só
   * recebem as subpermissões do Marketing; ADMIN tem tudo.
   */
  if (perfil === "ADMIN") {
    return [];
  }

  if (perfil !== "PROFISSIONAL") {
    return SUBPERMISSOES_MARKETING.map((subpermissao, indice) => ({
      recurso: subpermissao.recurso,
      titulo: subpermissao.titulo,
      grupo: "Gestão",
      ordem: 5 + indice,
    }));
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
          modulo.recurso.startsWith(
            "MARKETING",
          ) ||
          usuarioPodeAcessar(
            perfil,
            modulo.recurso as RecursoSistema,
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
              modulo.recurso.startsWith(
                "MARKETING",
              ) ||
              recursoDisponivelNaArea(
                modulo.recurso as RecursoSistema,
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
  if (perfil === "ADMIN") {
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
    (modulo) =>
      modulo.startsWith("MARKETING") ||
      usuarioPodeAcessar(
        perfil,
        modulo as RecursoSistema,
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
   * Marketing possui dados gerenciais sensiveis.
   * ADMIN sempre acessa. Os demais perfis acessam somente
   * com subpermissao explicita em modulosPermitidos
   * (MARKETING_VISAO/INVESTIMENTO/LEADS/CONFIGURACAO);
   * o legado MARKETING vale visao, investimento e leads.
   */
  if (
    recurso ===
    "MARKETING"
  ) {
    return temAcessoMarketing(
      perfil,
      modulosPermitidos,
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
