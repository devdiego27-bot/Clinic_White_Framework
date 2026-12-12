import {
  modulosPublicados,
  obterPerfisModuloPublicado,
} from "../modules/modulos-publicados";

import type {
  RecursoModuloPublicado,
} from "../modules/modulos-publicados";

import type {
  AreaSistema,
  PerfilUsuario,
} from "../types/auth";

type RecursoSistemaBase =
  | "DASHBOARD"
  | "DASHBOARD_PACIENTES"
  | "GESTAO_FINANCEIRA"
  | "PRODUCAO_REPASSE"
  | "RELATORIOS"
  | "AGENDA"
  | "CONFIRMACOES"
  | "WHATSAPP"
  | "ORTODONTIA"
  | "LABORATORIO_PROTESE"
  | "PACIENTES"
  | "USUARIOS"
  | "AUDITORIA"
  | "CONSTRUTOR_IA"
  | "CONFIGURACAO_CLINICA"
  | "MARKETING";

export type RecursoSistema =
  | RecursoSistemaBase
  | RecursoModuloPublicado;

const todasAreas:
  AreaSistema[] = [
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ];

const perfisPorRecursoBase: Record<
  RecursoSistemaBase,
  PerfilUsuario[]
> = {
  DASHBOARD: [
    "ADMIN",
    "FINANCEIRO",
  ],

  DASHBOARD_PACIENTES: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ],

  GESTAO_FINANCEIRA: [
    "ADMIN",
    "FINANCEIRO",
  ],

  PRODUCAO_REPASSE: [
    "ADMIN",
    "FINANCEIRO",
    "PROFISSIONAL",
  ],

  RELATORIOS: [
    "ADMIN",
    "FINANCEIRO",
  ],

  AGENDA: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ],

  CONFIRMACOES: [
    "ADMIN",
    "RECEPCAO",
  ],

  WHATSAPP: [
    "ADMIN",
    "RECEPCAO",
  ],

  ORTODONTIA: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ],

  LABORATORIO_PROTESE: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ],

  PACIENTES: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ],

  USUARIOS: [
    "ADMIN",
  ],

  AUDITORIA: [
    "ADMIN",
  ],

  CONSTRUTOR_IA: [
    "ADMIN",
  ],

  CONFIGURACAO_CLINICA: [
    "ADMIN",
  ],

  MARKETING: [
    "ADMIN",
  ],
};

const areasPorRecursoBase: Record<
  RecursoSistemaBase,
  AreaSistema[]
> = {
  DASHBOARD:
    todasAreas,

  DASHBOARD_PACIENTES:
    todasAreas,

  GESTAO_FINANCEIRA:
    todasAreas,

  PRODUCAO_REPASSE:
    todasAreas,

  RELATORIOS:
    todasAreas,

  AGENDA:
    todasAreas,

  CONFIRMACOES:
    todasAreas,

  WHATSAPP:
    todasAreas,

  ORTODONTIA: [
    "ODONTOLOGIA",
  ],

  LABORATORIO_PROTESE: [
    "ODONTOLOGIA",
  ],

  PACIENTES:
    todasAreas,

  USUARIOS:
    todasAreas,

  AUDITORIA:
    todasAreas,

  CONSTRUTOR_IA:
    todasAreas,

  CONFIGURACAO_CLINICA:
    todasAreas,

  MARKETING:
    todasAreas,
};

const areasPorModuloPublicado:
  Partial<
    Record<
      string,
      AreaSistema[]
    >
  > = {
    PROCEDIMENTOS: [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ],

    MODELOS_DOCUMENTOS: [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ],
  };

const rotasRecursosBase: Array<{
  recurso:
    RecursoSistemaBase;

  rota:
    string;
}> = [
  {
    recurso:
      "DASHBOARD_PACIENTES",

    rota:
      "/dashboard-pacientes",
  },
  {
    recurso:
      "DASHBOARD",

    rota:
      "/dashboard",
  },
  {
    recurso:
      "GESTAO_FINANCEIRA",

    rota:
      "/financeiro",
  },
  {
    recurso:
      "PRODUCAO_REPASSE",

    rota:
      "/producao-repasse",
  },
  {
    recurso:
      "RELATORIOS",

    rota:
      "/relatorios",
  },
  {
    recurso:
      "MARKETING",

    rota:
      "/marketing",
  },
  {
    recurso:
      "AGENDA",

    rota:
      "/agenda",
  },
  {
    recurso:
      "CONFIRMACOES",

    rota:
      "/confirmacoes",
  },
  {
    recurso:
      "WHATSAPP",

    rota:
      "/whatsapp",
  },
  {
    recurso:
      "ORTODONTIA",

    rota:
      "/ortodontia",
  },
  {
    recurso:
      "LABORATORIO_PROTESE",

    rota:
      "/laboratorio-protese",
  },
  {
    recurso:
      "PACIENTES",

    rota:
      "/pacientes",
  },
  {
    recurso:
      "USUARIOS",

    rota:
      "/usuarios",
  },
  {
    recurso:
      "AUDITORIA",

    rota:
      "/auditoria",
  },
  {
    recurso:
      "CONSTRUTOR_IA",

    rota:
      "/construtor-ia",
  },
  {
    recurso:
      "CONFIGURACAO_CLINICA",

    rota:
      "/configuracao-clinica",
  },
];

function recursoEhBase(
  recurso:
    RecursoSistema,
): recurso is RecursoSistemaBase {
  return Object.prototype
    .hasOwnProperty
    .call(
      perfisPorRecursoBase,
      recurso,
    );
}

export function obterAreasRecurso(
  recurso:
    RecursoSistema,
):
  AreaSistema[] {
  if (
    recursoEhBase(
      recurso,
    )
  ) {
    return areasPorRecursoBase[
      recurso
    ];
  }

  return (
    areasPorModuloPublicado[
      recurso
    ] ||
    todasAreas
  );
}

export function recursoDisponivelNaArea(
  recurso:
    RecursoSistema,

  area:
    AreaSistema,
) {
  return obterAreasRecurso(
    recurso,
  ).includes(
    area,
  );
}

export function usuarioPodeAcessar(
  perfil:
    PerfilUsuario,

  recurso:
    RecursoSistema,

  area?:
    AreaSistema | null,
) {
  let perfilPermitido =
    false;

  if (
    recursoEhBase(
      recurso,
    )
  ) {
    perfilPermitido =
      perfisPorRecursoBase[
        recurso
      ].includes(
        perfil,
      );
  }
  else {
    const perfisModulo =
      obterPerfisModuloPublicado(
        recurso,
      );

    perfilPermitido =
      perfisModulo?.includes(
        perfil,
      ) ??
      false;
  }

  if (
    !perfilPermitido
  ) {
    return false;
  }

  if (!area) {
    return true;
  }

  return recursoDisponivelNaArea(
    recurso,
    area,
  );
}

export function obterRecursoPorRota(
  pathname:
    string,
):
  RecursoSistema | null {
  const rotaNormalizada =
    pathname.length >
    1
      ? pathname.replace(
          /\/+$/,
          "",
        )
      : pathname;

  if (
    rotaNormalizada ===
      "/pacientes" ||
    rotaNormalizada.startsWith(
      "/pacientes/",
    )
  ) {
    return "PACIENTES";
  }

  const recursoBase =
    rotasRecursosBase.find(
      (
        item,
      ) =>
        item.rota ===
        rotaNormalizada,
    );

  if (
    recursoBase
  ) {
    return recursoBase
      .recurso;
  }

  const moduloPublicado =
    modulosPublicados.find(
      (
        modulo,
      ) =>
        modulo.rota ===
        rotaNormalizada,
    );

  if (
    moduloPublicado
  ) {
    return moduloPublicado
      .recurso as
      RecursoModuloPublicado;
  }

  return null;
}

export function obterRotaInicialPerfil(
  perfil:
    PerfilUsuario,

  area:
    AreaSistema =
      "HARMONIZACAO",
) {
  const recursosIniciais:
    RecursoSistemaBase[] = [
      "DASHBOARD",
      "GESTAO_FINANCEIRA",
      "AGENDA",
      "CONFIRMACOES",
      "PACIENTES",
      "DASHBOARD_PACIENTES",
      "USUARIOS",
    ];

  const rotas:
    Record<
      RecursoSistemaBase,
      string
    > = {
      DASHBOARD:
        "/dashboard",

      DASHBOARD_PACIENTES:
        "/dashboard-pacientes",

      GESTAO_FINANCEIRA:
        "/financeiro",

      PRODUCAO_REPASSE:
        "/producao-repasse",

      RELATORIOS:
        "/relatorios",

      MARKETING:
        "/marketing",

      AGENDA:
        "/agenda",

      CONFIRMACOES:
        "/confirmacoes",

      WHATSAPP:
        "/whatsapp",

      ORTODONTIA:
        "/ortodontia",

      LABORATORIO_PROTESE:
        "/laboratorio-protese",

      PACIENTES:
        "/pacientes",

      USUARIOS:
        "/usuarios",

      AUDITORIA:
        "/auditoria",

      CONSTRUTOR_IA:
        "/construtor-ia",

      CONFIGURACAO_CLINICA:
        "/configuracao-clinica",
    };

  for (
    const recurso of
    recursosIniciais
  ) {
    if (
      usuarioPodeAcessar(
        perfil,
        recurso,
        area,
      )
    ) {
      return rotas[
        recurso
      ];
    }
  }

  const primeiroModulo =
    modulosPublicados.find(
      (
        modulo,
      ) => {
        const perfis =
          modulo
            .perfisVisualizar as
            readonly PerfilUsuario[];

        return (
          perfis.includes(
            perfil,
          ) &&
          recursoDisponivelNaArea(
            modulo.recurso as RecursoModuloPublicado,
            area,
          )
        );
      },
    );

  if (
    primeiroModulo
  ) {
    return primeiroModulo
      .rota;
  }

  return "/login";
}