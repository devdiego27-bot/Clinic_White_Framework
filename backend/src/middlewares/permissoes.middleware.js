const PERFIL_ADMIN =
  "ADMIN";

const PERFIL_PROFISSIONAL =
  "PROFISSIONAL";

const PERFIS_TODOS = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
  "FINANCEIRO",
];

const PERFIS_PACIENTE_EDICAO = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_AGENDA_LEITURA = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_AGENDA_GESTAO = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_ATENDIMENTO_STATUS = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_WHATSAPP = [
  "ADMIN",
  "RECEPCAO",
];

const PERFIS_ORTODONTIA = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_LABORATORIO_PROTESE = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
];

const PERFIS_CLINICOS = [
  "ADMIN",
  "PROFISSIONAL",
];

const PERFIS_ORCAMENTOS = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
  "FINANCEIRO",
];

const PERFIS_FINANCEIRO_PACIENTE_LEITURA = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
  "FINANCEIRO",
];
const PERFIS_FINANCEIRO_PACIENTE = [
  "ADMIN",
  "RECEPCAO",
  "FINANCEIRO",
];

const PERFIS_DASHBOARD_FINANCEIRO = [
  "ADMIN",
  "FINANCEIRO",
];

/*
 * PERMISSOES_INDIVIDUAIS_BACKEND_4L_H_B2_C
 *
 * Um profissional continua limitado pelo seu perfil.
 * A lista abaixo adiciona uma segunda barreira:
 * o modulo precisa ter sido liberado especificamente
 * no cadastro daquele usuario.
 *
 * Usuarios profissionais legados com [] recebem
 * temporariamente o mesmo conjunto seguro do frontend.
 */
const MODULOS_PADRAO_PROFISSIONAL =
  new Set([
    "PRODUCAO_REPASSE",
    "AGENDA",
    "PACIENTES",
    "PROCEDIMENTOS",
  ]);

/*
 * Rotas que nao passam pelas regras clinicas detalhadas
 * mais abaixo ou que representam modulos publicados.
 */
const regrasModulosIndividuaisDiretas = [
  {
    modulo:
      "MARKETING",

    caminho:
      /^\/marketing(?:\/.*)?$/,
  },


  {
    modulo:
      "DASHBOARD_PACIENTES",

    caminho:
      /^\/pacientes\/dashboard\/geral\/?$/,
  },

  {
    modulo:
      "PRODUCAO_REPASSE",

    caminho:
      /^\/producao-profissional(?:\/.*)?$/,
  },

  {
    modulo:
      "PACIENTES",

    caminho:
      /^\/fechamento-procedimento(?:\/.*)?$/,
  },

  {
    modulo:
      "PACIENTES",

    caminho:
      /^\/recibos(?:\/.*)?$/,
  },


  {
    modulo:
      "PROCEDIMENTOS",

    caminho:
      /^\/procedimentos(?:\/.*)?$/,
  },

  {
    modulo:
      "PRODUTOS",

    caminho:
      /^\/produtos(?:\/.*)?$/,
  },

  {
    modulo:
      "CATEGORIAS_PRODUTOS",

    caminho:
      /^\/categorias-produtos(?:\/.*)?$/,
  },

  {
    modulo:
      "MARCAS_PRODUTOS",

    caminho:
      /^\/marcas-produtos(?:\/.*)?$/,
  },

  {
    modulo:
      "UNIDADES_MEDIDA",

    caminho:
      /^\/unidades-medida(?:\/.*)?$/,
  },

  {
    modulo:
      "SALAS_ATENDIMENTO",

    caminho:
      /^\/salas-atendimento(?:\/.*)?$/,
  },

  {
    modulo:
      "EQUIPAMENTOS",

    caminho:
      /^\/equipamentos(?:\/.*)?$/,
  },

  {
    modulo:
      "ORIGENS_PACIENTES",

    caminho:
      /^\/origens-pacientes(?:\/.*)?$/,
  },

  {
    modulo:
      "TIPOS_DOCUMENTOS",

    caminho:
      /^\/tipos-documentos(?:\/.*)?$/,
  },

  {
    modulo:
      "MODELOS_DOCUMENTOS",

    caminho:
      /^\/modelos-documentos(?:\/.*)?$/,
  },

  {
    modulo:
      "CONVENIOS",

    caminho:
      /^\/convenios(?:\/.*)?$/,
  },

  {
    modulo:
      "FORMAS_PAGAMENTO",

    caminho:
      /^\/formas-pagamento(?:\/.*)?$/,
  },

  {
    modulo:
      "GESTAO_FINANCEIRA",

    caminho:
      /^\/financeiro(?:\/.*)?$/,
  },

  {
    modulo:
      "RELATORIOS",

    caminho:
      /^\/relatorios(?:\/.*)?$/,
  },
];

/*
 * As regras antigas sao mais detalhadas que os modulos
 * exibidos na Sidebar.
 *
 * Aqui cada subfuncao e vinculada ao modulo pai.
 */
const moduloPaiPorRegraLegada = {
  OPCOES_CADASTRO_PACIENTES:
    "PACIENTES",

  ODONTOLOGIA_CLINICA:
    "PACIENTES",

  DASHBOARD_FINANCEIRO:
    "DASHBOARD",

  RESUMO_FINANCEIRO_PACIENTE:
    "PACIENTES",

  CONTAS_RECEBER_PACIENTE:
    "PACIENTES",

  CONTA_RECEBER:
    "PACIENTES",

  CANCELAMENTO_CONTA_RECEBER:
    "PACIENTES",

  PAGAMENTO_PARCELA:
    "PACIENTES",

  ESTORNO_PAGAMENTO:
    "PACIENTES",

  ANAMNESES_PACIENTE:
    "PACIENTES",

  ANAMNESE:
    "PACIENTES",

  EVOLUCOES_PACIENTE:
    "PACIENTES",

  FINALIZAR_EVOLUCAO_CLINICA:
    "PACIENTES",

  CANCELAR_EVOLUCAO_CLINICA:
    "PACIENTES",

  ASSINAR_EVOLUCAO_CLINICA:
    "PACIENTES",

  BAIXAR_PDF_ASSINADO_EVOLUCAO:
    "PACIENTES",

  EVOLUCAO_CLINICA:
    "PACIENTES",

  FOTOS_PACIENTE:
    "PACIENTES",

  FOTO_PACIENTE:
    "PACIENTES",

  ORCAMENTOS_PACIENTE:
    "PACIENTES",

  ORCAMENTOS_GERAL:
    "PACIENTES",

  STATUS_ORCAMENTO:
    "PACIENTES",

  ORCAMENTO:
    "PACIENTES",

  ORCAMENTOS_UNIFICADOS:
    "PACIENTES",

  APROVAR_ORCAMENTO:
    "PACIENTES",

  PROFISSIONAIS_CLINICA:
    "PACIENTES",

  WHATSAPP_AGENDAMENTO_ENVIADO:
    "AGENDA",

  WHATSAPP_AGENDAMENTO:
    "AGENDA",

  // Módulo WhatsApp: as rotas /whatsapp usam o mesmo recurso individual da
  // agenda (quem confirma consultas usa o WhatsApp). O perfil continua
  // restrito pela regra de rota (ADMIN e RECEPCAO).
  WHATSAPP:
    "AGENDA",

  STATUS_AGENDAMENTO:
    "AGENDA",

  /*
   * Consultar os agendamentos dentro do prontuario
   * continua sendo uma funcao do modulo Pacientes.
   */
  AGENDAMENTOS_PACIENTE:
    "PACIENTES",

  AGENDA_PROFISSIONAIS:
    "AGENDA",

  AGENDA:
    "AGENDA",

  AGENDAMENTOS:
    "AGENDA",

  AGENDAMENTO:
    "AGENDA",

  BLOQUEIOS_AGENDA:
    "AGENDA",

  BLOQUEIO_AGENDA:
    "AGENDA",

  PACIENTES:
    "PACIENTES",

  PACIENTE:
    "PACIENTES",
};

const regrasPermissao = [
  /*
   * PERMISSAO_MARKETING_BACKEND_V1
   *
   * Leitura do dashboard:
   * ADMIN + PROFISSIONAL.
   *
   * O profissional ainda passa pela segunda camada
   * de modulosPermitidos.
   *
   * POST/PUT/PATCH/DELETE nao sao liberados aqui,
   * portanto continuam restritos ao administrador.
   */
  {
    modulo:
      "MARKETING",

    caminho:
      /^\/marketing(?:\/.*)?$/,

    metodos: {
      GET: [
        "ADMIN",
        "PROFISSIONAL",
      ],
    },
  },


  /*
   * Opcoes auxiliares do cadastro de pacientes.
   *
   * Regra somente de leitura para carregar listas do formulario.
   */
  {
    modulo:
      "OPCOES_CADASTRO_PACIENTES",

    caminho:
      /^\/pacientes\/opcoes\/cadastro\/?$/,

    metodos: {
      GET:
        PERFIS_TODOS,
    },
  },

  /*
   * Prontuario e odontograma.
   *
   * A verificacao da area ODONTOLOGIA tambem e realizada
   * pelas rotas e pelo service odontologico.
   */
  {
    modulo:
      "ODONTOLOGIA_CLINICA",

    caminho:
      /^\/pacientes\/[^/]+\/odontologia(?:\/.*)?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      POST:
        PERFIS_CLINICOS,

      PUT:
        PERFIS_CLINICOS,

      PATCH:
        PERFIS_CLINICOS,
    },
  },

  /*
   * Dashboard financeiro.
   */
  {
    modulo:
      "DASHBOARD_FINANCEIRO",

    caminho:
      /^\/financeiro\/dashboard\/?$/,

    metodos: {
      GET:
        PERFIS_DASHBOARD_FINANCEIRO,
    },
  },

  /*
   * Financeiro do paciente.
   */
  {
    modulo:
      "RESUMO_FINANCEIRO_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/financeiro\/resumo\/?$/,

    metodos: {
      GET:
        PERFIS_FINANCEIRO_PACIENTE_LEITURA,
    },
  },

  {
    modulo:
      "CONTAS_RECEBER_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/contas-receber\/?$/,

    metodos: {
      GET:
        PERFIS_FINANCEIRO_PACIENTE_LEITURA,

      POST:
        PERFIS_FINANCEIRO_PACIENTE,
    },
  },

  {
    modulo:
      "CONTA_RECEBER",

    caminho:
      /^\/contas-receber\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_FINANCEIRO_PACIENTE_LEITURA,

      PUT:
        PERFIS_FINANCEIRO_PACIENTE,

      DELETE: [
        "ADMIN",
        "FINANCEIRO",
      ],
    },
  },

  {
    modulo:
      "CANCELAMENTO_CONTA_RECEBER",

    caminho:
      /^\/contas-receber\/[^/]+\/cancelar\/?$/,

    metodos: {
      PATCH:
        PERFIS_FINANCEIRO_PACIENTE,
    },
  },

  {
    modulo:
      "PAGAMENTO_PARCELA",

    caminho:
      /^\/parcelas-receber\/[^/]+\/pagamentos\/?$/,

    metodos: {
      POST:
        PERFIS_FINANCEIRO_PACIENTE,
    },
  },

  {
    modulo:
      "ESTORNO_PAGAMENTO",

    caminho:
      /^\/pagamentos-receber\/[^/]+\/estornar\/?$/,

    metodos: {
      PATCH: [
        "ADMIN",
        "FINANCEIRO",
      ],
    },
  },

  /*
   * Anamneses.
   */
  {
    modulo:
      "ANAMNESES_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/anamneses\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      POST:
        PERFIS_CLINICOS,
    },
  },

  {
    modulo:
      "ANAMNESE",

    caminho:
      /^\/anamneses\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      PUT:
        PERFIS_CLINICOS,

      DELETE:
        PERFIS_CLINICOS,
    },
  },

  /*
   * Evoluções clínicas.
   */
  {
    modulo:
      "EVOLUCOES_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/evolucoes\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      POST:
        PERFIS_CLINICOS,
    },
  },

  /*
   * EVOLUCAO_CLINICA_V2_PERMISSOES_INICIO
   */
  {
    modulo:
      "FINALIZAR_EVOLUCAO_CLINICA",

    caminho:
      /^\/evolucoes\/[^/]+\/finalizar\/?$/,

    metodos: {
      POST:
        PERFIS_CLINICOS,
    },
  },

  {
    modulo:
      "CANCELAR_EVOLUCAO_CLINICA",

    caminho:
      /^\/evolucoes\/[^/]+\/cancelar\/?$/,

    metodos: {
      POST:
        PERFIS_CLINICOS,
    },
  },
  /*
   * ASSINATURA_LOCAL_EVOLUCAO_PERMISSOES
   */
  {
    modulo:
      "ASSINAR_EVOLUCAO_CLINICA",

    caminho:
      /^\/evolucoes\/[^/]+\/assinatura-local\/?$/,

    metodos: {
      POST:
        PERFIS_CLINICOS,
    },
  },

  {
    modulo:
      "BAIXAR_PDF_ASSINADO_EVOLUCAO",

    caminho:
      /^\/evolucoes\/[^/]+\/pdf-assinado-local\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,
    },
  },
  /*
   * ASSINATURA_LOCAL_EVOLUCAO_PERMISSOES_FIM
   */

  /*
   * EVOLUCAO_CLINICA_V2_PERMISSOES_FIM
   */

  {
    modulo:
      "EVOLUCAO_CLINICA",

    caminho:
      /^\/evolucoes\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      PUT:
        PERFIS_CLINICOS,

      DELETE:
        PERFIS_CLINICOS,
    },
  },

  /*
   * Fotos clínicas.
   */
  {
    modulo:
      "FOTOS_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/fotos\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      POST:
        PERFIS_CLINICOS,
    },
  },

  {
    modulo:
      "FOTO_PACIENTE",

    caminho:
      /^\/fotos\/[^/]+(?:\/arquivo)?\/?$/,

    metodos: {
      GET:
        PERFIS_CLINICOS,

      PUT:
        PERFIS_CLINICOS,

      DELETE:
        PERFIS_CLINICOS,
    },
  },

  /*
   * Orçamentos.
   */
  {
    modulo:
      "ORCAMENTOS_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/orcamentos\/?$/,

    metodos: {
      GET:
        PERFIS_ORCAMENTOS,

      POST:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "ORCAMENTOS_GERAL",

    caminho:
      /^\/orcamentos\/?$/,

    metodos: {
      GET:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "STATUS_ORCAMENTO",

    caminho:
      /^\/orcamentos\/[^/]+\/status\/?$/,

    metodos: {
      PATCH:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "ORCAMENTOS_UNIFICADOS",

    caminho:
      /^\/orcamentos\/unificados\/?$/,

    metodos: {
      GET:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "APROVAR_ORCAMENTO",

    caminho:
      /^\/orcamentos\/(?:[^/]+\/aprovar|unificados\/plano-legado\/[^/]+\/aprovar)\/?$/,

    metodos: {
      POST:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "PROFISSIONAIS_CLINICA",

    caminho:
      /^\/profissionais\/?$/,

    metodos: {
      GET:
        PERFIS_ORCAMENTOS,
    },
  },

  {
    modulo:
      "ORCAMENTO",

    caminho:
      /^\/orcamentos\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_ORCAMENTOS,

      PUT:
        PERFIS_ORCAMENTOS,

      DELETE: [
        "ADMIN",
      ],
    },
  },

  /*
   * Módulo WhatsApp (modelos, histórico e confirmações).
   * Leitura e escrita: ADMIN e RECEPCAO.
   */
  {
    modulo:
      "WHATSAPP",

    caminho:
      /^\/whatsapp(?:\/.*)?$/,

    metodos: {
      GET:
        PERFIS_WHATSAPP,

      POST:
        PERFIS_WHATSAPP,

      PATCH:
        PERFIS_WHATSAPP,

      DELETE:
        PERFIS_WHATSAPP,
    },
  },

  /*
   * Módulo Acompanhamento Ortodôntico (tratamentos, manutenções, trocas
   * de alinhador e retornos). Leitura e escrita: ADMIN, RECEPCAO e
   * PROFISSIONAL. Exclusão: só ADMIN.
   */
  {
    modulo:
      "ORTODONTIA",

    caminho:
      /^\/ortodontia(?:\/.*)?$/,

    metodos: {
      GET:
        PERFIS_ORTODONTIA,

      POST:
        PERFIS_ORTODONTIA,

      PATCH:
        PERFIS_ORTODONTIA,

      DELETE: [
        "ADMIN",
      ],
    },
  },

  /*
   * Módulo Laboratório de Prótese (pedidos de trabalhos protéticos,
   * prazos e histórico de status). Leitura e escrita: ADMIN, RECEPCAO
   * e PROFISSIONAL. Exclusão: só ADMIN.
   */
  {
    modulo:
      "LABORATORIO_PROTESE",

    caminho:
      /^\/laboratorio-protese(?:\/.*)?$/,

    metodos: {
      GET:
        PERFIS_LABORATORIO_PROTESE,

      POST:
        PERFIS_LABORATORIO_PROTESE,

      PATCH:
        PERFIS_LABORATORIO_PROTESE,

      DELETE: [
        "ADMIN",
      ],
    },
  },

  /*
   * WhatsApp da agenda.
   */
  {
    modulo:
      "WHATSAPP_AGENDAMENTO_ENVIADO",

    caminho:
      /^\/agendamentos\/[^/]+\/whatsapp\/enviado\/?$/,

    metodos: {
      PATCH:
        PERFIS_WHATSAPP,
    },
  },

  {
    modulo:
      "WHATSAPP_AGENDAMENTO",

    caminho:
      /^\/agendamentos\/[^/]+\/whatsapp\/?$/,

    metodos: {
      GET:
        PERFIS_WHATSAPP,
    },
  },

  /*
   * Status do agendamento.
   */
  {
    modulo:
      "STATUS_AGENDAMENTO",

    caminho:
      /^\/agendamentos\/[^/]+\/status\/?$/,

    metodos: {
      PATCH:
        PERFIS_ATENDIMENTO_STATUS,
    },
  },

  /*
   * Agendamentos vinculados ao paciente.
   */
  {
    modulo:
      "AGENDAMENTOS_PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/agendamentos\/?$/,

    metodos: {
      GET:
        PERFIS_AGENDA_LEITURA,
    },
  },

  /*
   * Agenda principal.
   */
  {
    modulo:
      "AGENDA_PROFISSIONAIS",

    caminho:
      /^\/agenda\/profissionais\/?$/,

    metodos: {
      GET:
        PERFIS_AGENDA_LEITURA,
    },
  },

  {
    modulo:
      "AGENDA",

    caminho:
      /^\/agenda\/minha\/?$/,

    metodos: {
      GET:
        PERFIS_AGENDA_LEITURA,
    },
  },

  {
    modulo:
      "AGENDA",

    caminho:
      /^\/agenda\/?$/,

    metodos: {
      GET:
        PERFIS_AGENDA_LEITURA,
    },
  },

  /*
   * Agendamentos.
   */
  {
    modulo:
      "AGENDAMENTOS",

    caminho:
      /^\/agendamentos\/?$/,

    metodos: {
      POST:
        PERFIS_AGENDA_GESTAO,
    },
  },

  {
    modulo:
      "AGENDAMENTO",

    caminho:
      /^\/agendamentos\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_AGENDA_LEITURA,

      PUT:
        PERFIS_AGENDA_GESTAO,

      DELETE:
        PERFIS_AGENDA_GESTAO,
    },
  },

  /*
   * Bloqueios da agenda.
   */
  {
    modulo:
      "BLOQUEIOS_AGENDA",

    caminho:
      /^\/bloqueios-agenda\/?$/,

    metodos: {
      POST:
        PERFIS_AGENDA_GESTAO,
    },
  },

  {
    modulo:
      "BLOQUEIO_AGENDA",

    caminho:
      /^\/bloqueios-agenda\/[^/]+\/?$/,

    metodos: {
      PUT:
        PERFIS_AGENDA_GESTAO,

      DELETE:
        PERFIS_AGENDA_GESTAO,
    },
  },

  /*
   * Cadastro básico de pacientes.
   *
   * A expressão aceita somente:
   * /pacientes
   * /pacientes/:id
   *
   * Ela não captura anamnese, financeiro, fotos ou outros
   * módulos aninhados.
   */
  {
    modulo:
      "PACIENTES",

    caminho:
      /^\/pacientes\/?$/,

    metodos: {
      GET:
        PERFIS_TODOS,

      POST:
        PERFIS_PACIENTE_EDICAO,
    },
  },

  {
    modulo:
      "PACIENTE",

    caminho:
      /^\/pacientes\/[^/]+\/?$/,

    metodos: {
      GET:
        PERFIS_TODOS,

      PUT:
        PERFIS_PACIENTE_EDICAO,

      DELETE: [
        "ADMIN",
      ],
    },
  },
];

function normalizarMetodo(
  metodo,
) {
  const metodoNormalizado =
    String(
      metodo || "",
    )
      .trim()
      .toUpperCase();

  if (
    metodoNormalizado ===
    "HEAD"
  ) {
    return "GET";
  }

  return metodoNormalizado;
}

function normalizarCaminho(
  caminho,
) {
  const caminhoNormalizado =
    String(
      caminho || "/",
    )
      .trim()
      .replace(
        /\/{2,}/g,
        "/",
      );

  if (
    !caminhoNormalizado.startsWith(
      "/",
    )
  ) {
    return `/${caminhoNormalizado}`;
  }

  return caminhoNormalizado;
}

function encontrarRegra(
  caminho,
) {
  return regrasPermissao.find(
    (
      regra,
    ) =>
      regra.caminho.test(
        caminho,
      ),
  );
}

function normalizarModulosUsuario(
  modulos,
) {
  if (
    !Array.isArray(
      modulos,
    )
  ) {
    return [];
  }

  return Array.from(
    new Set(
      modulos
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

function encontrarModuloIndividual(
  caminho,
) {
  /*
   * Primeiro verificamos regras diretas.
   *
   * Isso garante, por exemplo, que
   * /pacientes/dashboard/geral seja identificado
   * como DASHBOARD_PACIENTES antes de qualquer
   * regra generica de Pacientes.
   */
  const regraDireta =
    regrasModulosIndividuaisDiretas.find(
      (
        regra,
      ) =>
        regra.caminho.test(
          caminho,
        ),
    );

  if (
    regraDireta
  ) {
    return regraDireta.modulo;
  }

  /*
   * Depois reaproveitamos a classificacao
   * detalhada que o backend ja possuia.
   */
  const regraLegada =
    encontrarRegra(
      caminho,
    );

  if (
    !regraLegada
  ) {
    return null;
  }

  return (
    moduloPaiPorRegraLegada[
      regraLegada.modulo
    ] ||
    null
  );
}

function responderSemPermissao(
  response,
  {
    modulo,
    perfil,
  },
) {
  return response
    .status(403)
    .json({
      erro:
        "Você não possui permissão para realizar esta ação.",

      modulo,

      perfil,
    });
}

export function autorizarAcessoPorModulo(
  request,
  response,
  next,
) {
  try {
    if (
      request.method ===
      "OPTIONS"
    ) {
      return next();
    }

    if (
      !request.usuario
    ) {
      return response
        .status(401)
        .json({
          erro:
            "Usuário não autenticado.",
        });
    }

    /*
     * Administradores possuem acesso completo.
     *
     * Rotas inexistentes continuarão seguindo até o
     * middleware de rota não encontrada.
     */
    if (
      request.usuario
        .perfil ===
      PERFIL_ADMIN
    ) {
      return next();
    }

    const metodo =
      normalizarMetodo(
        request.method,
      );

    const caminho =
      normalizarCaminho(
        request.path,
      );

    /*
     * Marketing: autorização própria por subpermissão no router
     * (marketing.routes.js). Aqui só delega; a guarda da rota
     * responde 403 para quem não tem acesso.
     */
    if (
      caminho === "/marketing" ||
      caminho.startsWith("/marketing/")
    ) {
      return next();
    }

    /*
     * Recibos fazem parte do financeiro do paciente.
     *
     * Leitura:
     * ADMIN, RECEPCAO, PROFISSIONAL e FINANCEIRO.
     *
     * Escrita:
     * ADMIN, RECEPCAO e FINANCEIRO.
     *
     * PROFISSIONAL permanece somente leitura.
     */
    if (
      caminho === "/recibos" ||
      caminho.startsWith(
        "/recibos/",
      )
    ) {
      const perfisPermitidos =
        metodo === "GET"
          ? PERFIS_FINANCEIRO_PACIENTE_LEITURA
          : PERFIS_FINANCEIRO_PACIENTE;

      if (
        !perfisPermitidos.includes(
          request.usuario.perfil,
        )
      ) {
        return responderSemPermissao(
          response,
          {
            modulo:
              "RECIBOS",

            perfil:
              request.usuario
                .perfil,
          },
        );
      }

      return next();
    }

    /*
     * Essas rotas possuem autorização própria e são
     * montadas antes deste middleware.
     *
     * Caso uma rota não exista, ela seguirá para o 404.
     */
    if (
      caminho ===
        "/auth" ||
      caminho.startsWith(
        "/auth/",
      ) ||
      caminho ===
        "/usuarios" ||
      caminho.startsWith(
        "/usuarios/",
      )
    ) {
      return next();
    }

    const regra =
      encontrarRegra(
        caminho,
      );

    /*
     * Segurança por padrão:
     * qualquer nova rota da API deverá receber uma
     * regra explícita antes de ser utilizada por perfis
     * que não sejam administradores.
     */
    if (!regra) {
      return responderSemPermissao(
        response,
        {
          modulo:
            "ROTA_SEM_POLITICA_DE_ACESSO",

          perfil:
            request.usuario
              .perfil,
        },
      );
    }

    const perfisPermitidos =
      regra.metodos[
        metodo
      ];

    if (
      !Array.isArray(
        perfisPermitidos,
      ) ||
      !perfisPermitidos.includes(
        request.usuario
          .perfil,
      )
    ) {
      return responderSemPermissao(
        response,
        {
          modulo:
            regra.modulo,

          perfil:
            request.usuario
              .perfil,
        },
      );
    }

    return next();
  } catch (error) {
    console.error(
      "Erro ao validar permissões:",
      error,
    );

    return response
      .status(500)
      .json({
        erro:
          "Não foi possível validar as permissões do usuário.",
      });
  }
}
/*
 * Segunda camada de autorizacao.
 *
 * Regras:
 *
 * 1. ADMIN, RECEPCAO e FINANCEIRO continuam usando
 *    exclusivamente as regras atuais.
 *
 * 2. PROFISSIONAL precisa:
 *    - ser autorizado pelo perfil nas rotas existentes;
 *    - possuir o modulo na sua lista individual.
 *
 * Esta funcao nao concede nenhuma permissao nova.
 * Ela somente restringe.
 */
export function autorizarAcessoIndividualPorModulo(
  request,
  response,
  next,
) {
  try {
    if (
      request.method ===
      "OPTIONS"
    ) {
      return next();
    }

    if (
      !request.usuario
    ) {
      return response
        .status(401)
        .json({
          erro:
            "Usuário não autenticado.",
        });
    }

    if (
      request.usuario
        .perfil !==
      PERFIL_PROFISSIONAL
    ) {
      return next();
    }

    const caminho =
      normalizarCaminho(
        request.path,
      );

    /*
     * Marketing: subpermissões próprias no router; delega.
     */
    if (
      caminho === "/marketing" ||
      caminho.startsWith("/marketing/")
    ) {
      return next();
    }

    const modulo =
      encontrarModuloIndividual(
        caminho,
      );

    /*
     * Se esta camada nao reconhece a rota, ela nao
     * concede acesso automaticamente.
     *
     * A requisicao continua para as regras de perfil,
     * area e/ou autorizacao propria do router.
     */
    if (!modulo) {
      return next();
    }

    /*
     * Dashboard de Pacientes e gerencial e nao e
     * disponibilizado ao perfil PROFISSIONAL.
     */
    if (
      modulo ===
      "DASHBOARD_PACIENTES"
    ) {
      return responderSemPermissao(
        response,
        {
          modulo,
          perfil:
            request.usuario
              .perfil,
        },
      );
    }

    const informados =
      normalizarModulosUsuario(
        request.usuario
          .modulosPermitidos,
      );

    const modulosEfetivos =
      informados.length >
      0
        ? new Set(
            informados,
          )
        : MODULOS_PADRAO_PROFISSIONAL;

    if (
      !modulosEfetivos.has(
        modulo,
      )
    ) {
      return responderSemPermissao(
        response,
        {
          modulo,
          perfil:
            request.usuario
              .perfil,
        },
      );
    }

    return next();
  } catch (error) {
    console.error(
      "Erro ao validar permissões individuais:",
      error,
    );

    return response
      .status(500)
      .json({
        erro:
          "Não foi possível validar as permissões individuais do usuário.",
      });
  }
}
