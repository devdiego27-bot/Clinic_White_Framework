import { randomUUID } from "node:crypto";
import prisma from "../lib/prisma.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

import {
  criarHashSenha,
  validarForcaSenha,
} from "../utils/senha.js";

const perfisPermitidos =
  new Set([
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ]);

const profissoesPermitidas =
  new Set([
    "ADMINISTRADOR",
    "DENTISTA",
    "BIOMEDICO",
    "HARMONIZADOR",
    "RECEPCIONISTA",
    "FINANCEIRO",
    "OUTRO",
  ]);

const areasSistema =
  new Set([
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ]);

const selecaoUsuarioSeguro = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  profissao: true,
  conselhoProfissional: true,
  numeroRegistroProfissional: true,
  ufRegistroProfissional: true,
  especialidadeProfissional: true,
  areaInicial: true,
  areasPermitidas: true,
  modulosPermitidos: true,
  ativo: true,
  acessoSistema: true,
  exigirTrocaSenha: true,
  createdAt: true,
  updatedAt: true,
};

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty.call(
      objeto,
      propriedade,
    );
}

function normalizarTexto(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(
      valor,
    ).trim();

  return texto || null;
}

function normalizarEmail(
  valor,
) {
  return String(
    valor ||
      "",
  )
    .trim()
    .toLowerCase();
}

function validarEmail(
  email,
) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email,
  );
}

function normalizarPerfil(
  valor,
) {
  const perfil =
    String(
      valor ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    !perfisPermitidos.has(
      perfil,
    )
  ) {
    throw criarErro(
      "Perfil de usuário inválido.",
    );
  }

  return perfil;
}

function profissaoPadraoPerfil(
  perfil,
) {
  const padroes = {
    ADMIN:
      "ADMINISTRADOR",

    RECEPCAO:
      "RECEPCIONISTA",

    PROFISSIONAL:
      "HARMONIZADOR",

    FINANCEIRO:
      "FINANCEIRO",
  };

  return (
    padroes[
      perfil
    ] ||
    "OUTRO"
  );
}

function normalizarProfissao(
  valor,
  perfil,
) {
  const profissao =
    String(
      valor ||
        profissaoPadraoPerfil(
          perfil,
        ),
    )
      .trim()
      .toUpperCase();

  if (
    !profissoesPermitidas.has(
      profissao,
    )
  ) {
    throw criarErro(
      "Profissão do usuário inválida.",
    );
  }

  if (
    perfil ===
      "ADMIN" &&
    ![
      "ADMINISTRADOR",
      "DENTISTA",
      "BIOMEDICO",
      "HARMONIZADOR",
    ].includes(
      profissao,
    )
  ) {
    throw criarErro(
      "O perfil administrador deve utilizar uma profissão administrativa ou clínica válida.",
    );
  }

  if (
    perfil ===
      "RECEPCAO" &&
    profissao !==
      "RECEPCIONISTA"
  ) {
    throw criarErro(
      "O perfil Recepção deve utilizar a profissão Recepcionista.",
    );
  }

  if (
    perfil ===
      "FINANCEIRO" &&
    profissao !==
      "FINANCEIRO"
  ) {
    throw criarErro(
      "O perfil Financeiro deve utilizar a profissão Financeiro.",
    );
  }

  if (
    perfil ===
      "PROFISSIONAL" &&
    ![
      "DENTISTA",
      "BIOMEDICO",
      "HARMONIZADOR",
      "OUTRO",
    ].includes(
      profissao,
    )
  ) {
    throw criarErro(
      "Selecione uma profissão clínica válida para o profissional.",
    );
  }

  return profissao;
}

function normalizarCampoProfissional(
  valor,
  rotulo,
  limite,
  transformarMaiusculas = false,
) {
  const campo =
    normalizarTexto(
      valor,
    );

  if (!campo) {
    return null;
  }

  if (
    campo.length >
    limite
  ) {
    throw criarErro(
      rotulo +
        " deve ter no máximo " +
        limite +
        " caracteres.",
    );
  }

  return transformarMaiusculas
    ? campo.toUpperCase()
    : campo;
}

function normalizarUfRegistroProfissional(
  valor,
) {
  const uf =
    normalizarCampoProfissional(
      valor,
      "A UF do registro profissional",
      2,
      true,
    );

  if (!uf) {
    return null;
  }

  if (!/^[A-Z]{2}$/.test(uf)) {
    throw criarErro(
      "Informe uma UF válida para o registro profissional.",
    );
  }

  return uf;
}

function areasPadrao(
  perfil,
  profissao,
) {
  if (
    perfil ===
    "ADMIN"
  ) {
    return [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ];
  }

  if (
    profissao ===
    "DENTISTA"
  ) {
    return [
      "ODONTOLOGIA",
    ];
  }

  return [
    "HARMONIZACAO",
  ];
}

function normalizarListaAreas(
  valor,
  perfil,
  profissao,
) {
  let valores;

  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    valores =
      areasPadrao(
        perfil,
        profissao,
      );
  }
  else if (
    Array.isArray(
      valor,
    )
  ) {
    valores =
      valor;
  }
  else {
    valores =
      String(
        valor,
      ).split(
        ",",
      );
  }

  const areas =
    Array.from(
      new Set(
        valores
          .map(
            (
              item,
            ) =>
              String(
                item ||
                  "",
              )
                .trim()
                .toUpperCase(),
          )
          .filter(
            Boolean,
          ),
      ),
    );

  if (
    areas.length ===
    0
  ) {
    throw criarErro(
      "Selecione pelo menos uma área permitida.",
    );
  }

  for (
    const area of
    areas
  ) {
    if (
      !areasSistema.has(
        area,
      )
    ) {
      throw criarErro(
        "Uma das áreas informadas é inválida.",
      );
    }
  }

  if (
    perfil ===
    "ADMIN"
  ) {
    return [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ];
  }

  // Varredura 8: a área da profissão clínica SEMPRE entra (dentista
  // aparece na Odontologia, biomédico/harmonizador na Harmonização),
  // sem apagar a outra área explicitamente selecionada — forçar só
  // HARMONIZACAO escondia o profissional da área escolhida no form.
  const areaProfissao =
    profissao === "DENTISTA"
      ? "ODONTOLOGIA"
      : ["BIOMEDICO", "HARMONIZADOR"].includes(profissao)
        ? "HARMONIZACAO"
        : null;

  if (areaProfissao && !areas.includes(areaProfissao)) {
    return [...areas, areaProfissao];
  }

  return areas;
}

function normalizarListaModulos(
  valor,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return [];
  }

  const valores =
    Array.isArray(
      valor,
    )
      ? valor
      : String(
          valor,
        ).split(
          ",",
        );

  const modulos =
    Array.from(
      new Set(
        valores
          .map(
            (
              item,
            ) =>
              String(
                item ||
                  "",
              )
                .trim()
                .toUpperCase(),
          )
          .filter(
            Boolean,
          ),
      ),
    );

  for (
    const modulo of
    modulos
  ) {
    if (
      !/^[A-Z][A-Z0-9_]*$/.test(
        modulo,
      )
    ) {
      throw criarErro(
        "Um dos módulos informados possui identificador inválido.",
      );
    }
  }

  return modulos;
}

function normalizarAreaInicial(
  valor,
  areasPermitidas,
  profissao,
) {
  const areaPadrao =
    profissao ===
      "DENTISTA" &&
    areasPermitidas.includes(
      "ODONTOLOGIA",
    )
      ? "ODONTOLOGIA"
      : areasPermitidas[0];

  const area =
    String(
      valor ||
        areaPadrao,
    )
      .trim()
      .toUpperCase();

  if (
    !areasSistema.has(
      area,
    )
  ) {
    throw criarErro(
      "Área inicial inválida.",
    );
  }

  if (
    !areasPermitidas.includes(
      area,
    )
  ) {
    throw criarErro(
      "A área inicial deve fazer parte das áreas permitidas.",
    );
  }

  return area;
}

function converterBooleano(
  valor,
) {
  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const texto =
    String(
      valor ||
        "",
    )
      .trim()
      .toLowerCase();

  if (
    texto ===
      "true" ||
    texto ===
      "1" ||
    texto ===
      "sim"
  ) {
    return true;
  }

  if (
    texto ===
      "false" ||
    texto ===
      "0" ||
    texto ===
      "nao" ||
    texto ===
      "não"
  ) {
    return false;
  }

  throw criarErro(
    "O status informado é inválido.",
  );
}


// Acesso ao sistema (varredura 17) — fonte única criar/editar:
// aceita `acessoSistema` (boolean ou "true"/"false") e o legado
// inverso `semAcesso`. Os dois juntos precisam concordar; divergir
// é erro claro, nunca login criado/removido em silêncio por
// checkbox invertido. Sem nenhum dos dois: null (criar = com
// acesso, como hoje; editar = mantém o atual).
export function resolverAcessoSistema(body = {}) {
  const temAcesso = propriedadeExiste(body, "acessoSistema")
    && body.acessoSistema !== null && body.acessoSistema !== undefined
    && body.acessoSistema !== "";
  const temSemAcesso = propriedadeExiste(body, "semAcesso")
    && body.semAcesso !== null && body.semAcesso !== undefined
    && body.semAcesso !== "";
  if (!temAcesso && !temSemAcesso) return null;
  let acesso = null;
  if (temAcesso) {
    try { acesso = converterBooleano(body.acessoSistema); } catch {
      throw criarErro("Informe se o profissional tem acesso ao sistema (sim ou não).");
    }
  }
  if (temSemAcesso) {
    let semAcesso;
    try { semAcesso = converterBooleano(body.semAcesso); } catch {
      throw criarErro("Informe se o profissional tem acesso ao sistema (sim ou não).");
    }
    if (acesso !== null && acesso === semAcesso) {
      throw criarErro(
        "Acesso ao sistema informado de forma contraditória. Confira a opção de acesso e tente de novo.",
      );
    }
    acesso = !semAcesso;
  }
  return acesso;
}

export function emailInternoSemLogin(email) {
  return /@interno\.local$/i.test(String(email || "").trim());
}

function gerarEmailInternoSemLogin() {
  return `sem-acesso-${randomUUID()}@interno.local`;
}

function gerarSenhaDesconhecida() {
  return `SemAcesso!${randomUUID()}#9a`;
}

async function validarAlteracaoAdministrador({
  usuarioAtual,
  novoPerfil,
  novoStatus,
  novoAcessoSistema = null,
  usuarioAutenticadoId,
}) {
  const deixaraDeSerAdministrador =
    usuarioAtual.perfil ===
      "ADMIN" &&
    usuarioAtual.ativo &&
    usuarioAtual.acessoSistema !== false &&
    (
      novoPerfil !==
        "ADMIN" ||
      novoStatus ===
        false ||
      novoAcessoSistema === false
    );

  if (
    !deixaraDeSerAdministrador
  ) {
    return;
  }

  if (
    usuarioAtual.id ===
    usuarioAutenticadoId
  ) {
    throw criarErro(
      "Você não pode remover seu próprio acesso de administrador ou desativar sua própria conta.",
    );
  }

  const outrosAdministradores =
    await prisma.usuario.count({
      where: {
        id: {
          not:
            usuarioAtual.id,
        },

        perfil:
          "ADMIN",

        ativo:
          true,

        // Administrador sem login não administra (varredura 17).
        acessoSistema: {
          not: false,
        },
      },
    });

  if (
    outrosAdministradores ===
    0
  ) {
    throw criarErro(
      "O sistema deve possuir pelo menos um administrador ativo.",
    );
  }
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
      });
  }

  if (
    error.code ===
    "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um usuário cadastrado com este e-mail.",
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Usuário não encontrado.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível concluir a operação com o usuário.",
    });
}

export async function listarUsuarios(
  request,
  response,
) {
  try {
    const busca =
      normalizarTexto(
        request.query.busca,
      );

    const perfilInformado =
      normalizarTexto(
        request.query.perfil,
      );

    const profissaoInformada =
      normalizarTexto(
        request.query.profissao,
      );

    const areaInformada =
      normalizarTexto(
        request.query.area,
      );

    const ativoInformado =
      propriedadeExiste(
        request.query,
        "ativo",
      )
        ? request.query.ativo
        : null;

    const where = {};

    // Busca sem acento dos dois lados (varredura 10): o contains
    // do Postgres é sensível a acento ("jose" não achava "José");
    // filtra em memória sobre os demais filtros, como Pedidos.

    if (
      perfilInformado &&
      perfilInformado !==
        "TODOS"
    ) {
      where.perfil =
        normalizarPerfil(
          perfilInformado,
        );
    }

    if (
      profissaoInformada &&
      profissaoInformada !==
        "TODOS" &&
      profissaoInformada !==
        "TODAS"
    ) {
      const profissaoFiltro =
        String(
          profissaoInformada,
        )
          .trim()
          .toUpperCase();

      if (
        !profissoesPermitidas.has(
          profissaoFiltro,
        )
      ) {
        throw criarErro(
          "Profissão de filtro inválida.",
        );
      }

      where.profissao =
        profissaoFiltro;
    }

    if (
      areaInformada &&
      areaInformada !==
        "TODAS"
    ) {
      const area =
        String(
          areaInformada,
        )
          .trim()
          .toUpperCase();

      if (
        !areasSistema.has(
          area,
        )
      ) {
        throw criarErro(
          "Área de filtro inválida.",
        );
      }

      where.areasPermitidas = {
        has:
          area,
      };
    }

    if (
      ativoInformado !==
        null &&
      ativoInformado !==
        undefined &&
      ativoInformado !==
        "" &&
      ativoInformado !==
        "TODOS"
    ) {
      where.ativo =
        converterBooleano(
          ativoInformado,
        );
    }

    const [
      usuarios,
      total,
      ativos,
      administradores,
      recepcao,
      profissionais,
      financeiro,
      dentistas,
      biomedicos,
      harmonizadores,
      acessoHarmonizacao,
      acessoOdontologia,
    ] =
      await Promise.all([
        prisma.usuario.findMany({
          where,

          select:
            selecaoUsuarioSeguro,

          orderBy: [
            {
              ativo:
                "desc",
            },

            {
              nome:
                "asc",
            },
          ],
        }),

        prisma.usuario.count(),

        prisma.usuario.count({
          where: {
            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            perfil:
              "ADMIN",

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            perfil:
              "RECEPCAO",

            ativo:
              true,
          },
        }),

        // Profissional é quem atende: perfil PROFISSIONAL ou
        // profissão clínica (dentista/biomédico/harmonizador),
        // mesmo com perfil ADMIN/RECEPCAO. Contar só o perfil
        // subcontava quem é profissional e administrador.
        prisma.usuario.count({
          where: {
            ativo:
              true,

            OR: [
              {
                perfil:
                  "PROFISSIONAL",
              },
              {
                profissao: {
                  in: [
                    "DENTISTA",
                    "BIOMEDICO",
                    "HARMONIZADOR",
                  ],
                },
              },
            ],
          },
        }),

        prisma.usuario.count({
          where: {
            perfil:
              "FINANCEIRO",

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            profissao:
              "DENTISTA",

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            profissao:
              "BIOMEDICO",

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            profissao:
              "HARMONIZADOR",

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            areasPermitidas: {
              has:
                "HARMONIZACAO",
            },

            ativo:
              true,
          },
        }),

        prisma.usuario.count({
          where: {
            areasPermitidas: {
              has:
                "ODONTOLOGIA",
            },

            ativo:
              true,
          },
        }),
      ]);

    return response.json({
      usuarios: filtrarPorBuscaSemAcento(usuarios, busca, ["nome", "email"]),

      resumo: {
        total,
        ativos,

        inativos:
          total -
          ativos,

        administradores,
        recepcao,
        profissionais,
        financeiro,
        dentistas,
        biomedicos,
        harmonizadores,
        acessoHarmonizacao,
        acessoOdontologia,
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarUsuario(
  request,
  response,
) {
  try {
    const usuario =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.params.id,
        },

        select:
          selecaoUsuarioSeguro,
      });

    if (!usuario) {
      throw criarErro(
        "Usuário não encontrado.",
        404,
      );
    }

    return response.json(
      usuario,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarUsuario(
  request,
  response,
) {
  try {
    const nome =
      normalizarTexto(
        request.body.nome,
      );

    const emailInformado =
      normalizarEmail(
        request.body.email,
      );

    // Sem acesso (varredura 17): só dados profissionais. E-mail e
    // senha NÃO são exigidos nem validados — e-mail em branco vira
    // interno gerado, senha informada é descartada por uma
    // desconhecida (login recusado por acessoSistema=false).
    // Com acesso: e-mail/senha exigidos e validados como hoje.
    const acessoSistema = resolverAcessoSistema(request.body) ?? true;
    const semAcesso = !acessoSistema;

    const email = semAcesso && !emailInformado
      ? gerarEmailInternoSemLogin()
      : emailInformado;

    const senhaInformada =
      String(
        request.body.senha ||
          "",
      );

    const senha = semAcesso
      ? gerarSenhaDesconhecida()
      : senhaInformada;

    const perfil =
      normalizarPerfil(
        request.body.perfil,
      );

    const profissao =
      normalizarProfissao(
        request.body.profissao,
        perfil,
      );

    const conselhoProfissional =
      normalizarCampoProfissional(
        request.body
          .conselhoProfissional,
        "O conselho profissional",
        30,
        true,
      );

    const numeroRegistroProfissional =
      normalizarCampoProfissional(
        request.body
          .numeroRegistroProfissional,
        "O número do registro profissional",
        50,
        true,
      );

    const ufRegistroProfissional =
      normalizarUfRegistroProfissional(
        request.body
          .ufRegistroProfissional,
      );

    const especialidadeProfissional =
      normalizarCampoProfissional(
        request.body
          .especialidadeProfissional,
        "A especialidade profissional",
        120,
      );

    const areasPermitidas =
      normalizarListaAreas(
        request.body
          .areasPermitidas,
        perfil,
        profissao,
      );

    const areaInicial =
      normalizarAreaInicial(
        request.body
          .areaInicial,
        areasPermitidas,
        profissao,
      );

    // Sem login não há permissão de módulo para conceder.
    const modulosPermitidos = semAcesso
      ? []
      : normalizarListaModulos(
        request.body
          .modulosPermitidos,
      );

    if (!nome) {
      throw criarErro(
        "Informe o nome do usuário.",
      );
    }

    if (semAcesso && perfil === "ADMIN") {
      throw criarErro(
        "Administrador precisa de acesso ao sistema. Para profissional sem login, use o perfil Profissional.",
      );
    }

    if (
      !semAcesso &&
      (!email ||
      !validarEmail(
        email,
      ))
    ) {
      throw criarErro(
        "Informe um e-mail válido.",
      );
    }

    if (
      semAcesso &&
      emailInformado &&
      !validarEmail(emailInformado)
    ) {
      throw criarErro(
        "Informe um e-mail válido ou deixe o e-mail em branco para profissional sem acesso.",
      );
    }

    if (!semAcesso && !senha) {
      throw criarErro(
        "Informe a senha inicial do usuário.",
      );
    }

    const validacaoSenha = semAcesso
      ? { valida: true }
      : validarForcaSenha(
        senha,
      );

    if (
      !validacaoSenha.valida
    ) {
      throw criarErro(
        validacaoSenha.mensagem,
      );
    }

    const usuarioExistente =
      await prisma.usuario.findUnique({
        where: {
          email,
        },

        select: {
          id: true,
        },
      });

    if (
      usuarioExistente
    ) {
      throw criarErro(
        "Já existe um usuário cadastrado com este e-mail.",
        409,
      );
    }

    const senhaHash =
      await criarHashSenha(
        senha,
      );

    const usuario =
      await prisma.usuario.create({
        data: {
          nome,
          email,

          senha:
            senhaHash,

          perfil,
          profissao,
          conselhoProfissional,
          numeroRegistroProfissional,
          ufRegistroProfissional,
          especialidadeProfissional,
          areaInicial,
          areasPermitidas,
          modulosPermitidos,

          ativo:
            propriedadeExiste(
              request.body,
              "ativo",
            )
              ? converterBooleano(
                  request.body.ativo,
                )
              : true,

          acessoSistema: !semAcesso,

          exigirTrocaSenha: !semAcesso,
        },

        select:
          selecaoUsuarioSeguro,
      });

    await registrarAuditoria({
      request,

      acao:
        "CRIAR",

      modulo:
        "USUARIOS",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        `${request.usuario.nome} cadastrou o usuário ${usuario.nome}.`,

      dadosNovos:
        usuario,
    });

    return response
      .status(201)
      .json(
        usuario,
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarUsuario(
  request,
  response,
) {
  try {
    const usuarioAtual =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.params.id,
        },

        select:
          selecaoUsuarioSeguro,
      });

    if (!usuarioAtual) {
      throw criarErro(
        "Usuário não encontrado.",
        404,
      );
    }

    const nome =
      propriedadeExiste(
        request.body,
        "nome",
      )
        ? normalizarTexto(
            request.body.nome,
          )
        : usuarioAtual.nome;

    // Acesso na edição (varredura 17): antes acessoSistema/
    // semAcesso eram ignorados — não dava para tirar nem dar login
    // editando, e e-mail em branco de profissional sem acesso
    // barrava a edição. Sem flag no corpo, mantém o atual.
    const acessoPedido = resolverAcessoSistema(request.body);
    const acessoSistema = acessoPedido ?? (usuarioAtual.acessoSistema !== false);
    const semAcesso = !acessoSistema;
    const ligandoAcesso = acessoPedido === true
      && usuarioAtual.acessoSistema === false;
    const desligandoAcesso = acessoPedido === false
      && usuarioAtual.acessoSistema !== false;

    const emailInformadoEdicao =
      propriedadeExiste(
        request.body,
        "email",
      )
        ? normalizarEmail(
            request.body.email,
          )
        : usuarioAtual.email;
    const email = semAcesso && !emailInformadoEdicao
      ? (emailInternoSemLogin(usuarioAtual.email)
        ? usuarioAtual.email
        : gerarEmailInternoSemLogin())
      : emailInformadoEdicao;

    const perfil =
      propriedadeExiste(
        request.body,
        "perfil",
      )
        ? normalizarPerfil(
            request.body.perfil,
          )
        : usuarioAtual.perfil;

    const perfilAlterado =
      perfil !==
      usuarioAtual.perfil;

    const profissao =
      propriedadeExiste(
        request.body,
        "profissao",
      )
        ? normalizarProfissao(
            request.body
              .profissao,
            perfil,
          )
        : perfilAlterado
          ? normalizarProfissao(
              null,
              perfil,
            )
          : normalizarProfissao(
              usuarioAtual
                .profissao,
              perfil,
            );

    const profissaoAlterada =
      profissao !==
      usuarioAtual.profissao;

    const conselhoProfissional =
      propriedadeExiste(
        request.body,
        "conselhoProfissional",
      )
        ? normalizarCampoProfissional(
            request.body
              .conselhoProfissional,
            "O conselho profissional",
            30,
            true,
          )
        : usuarioAtual
            .conselhoProfissional;

    const numeroRegistroProfissional =
      propriedadeExiste(
        request.body,
        "numeroRegistroProfissional",
      )
        ? normalizarCampoProfissional(
            request.body
              .numeroRegistroProfissional,
            "O número do registro profissional",
            50,
            true,
          )
        : usuarioAtual
            .numeroRegistroProfissional;

    const ufRegistroProfissional =
      propriedadeExiste(
        request.body,
        "ufRegistroProfissional",
      )
        ? normalizarUfRegistroProfissional(
            request.body
              .ufRegistroProfissional,
          )
        : usuarioAtual
            .ufRegistroProfissional;

    const especialidadeProfissional =
      propriedadeExiste(
        request.body,
        "especialidadeProfissional",
      )
        ? normalizarCampoProfissional(
            request.body
              .especialidadeProfissional,
            "A especialidade profissional",
            120,
          )
        : usuarioAtual
            .especialidadeProfissional;

    const areasPermitidas =
      propriedadeExiste(
        request.body,
        "areasPermitidas",
      )
        ? normalizarListaAreas(
            request.body
              .areasPermitidas,
            perfil,
            profissao,
          )
        : (
            perfilAlterado ||
            profissaoAlterada
          )
          ? normalizarListaAreas(
              null,
              perfil,
              profissao,
            )
          : normalizarListaAreas(
              usuarioAtual
                .areasPermitidas,
              perfil,
              profissao,
            );

    const areaInicial =
      propriedadeExiste(
        request.body,
        "areaInicial",
      )
        ? normalizarAreaInicial(
            request.body
              .areaInicial,
            areasPermitidas,
            profissao,
          )
        : areasPermitidas.includes(
            usuarioAtual
              .areaInicial,
          )
          ? usuarioAtual
              .areaInicial
          : normalizarAreaInicial(
              null,
              areasPermitidas,
              profissao,
            );

    const modulosPermitidos = semAcesso
      ? []
      : propriedadeExiste(
        request.body,
        "modulosPermitidos",
      )
        ? normalizarListaModulos(
            request.body
              .modulosPermitidos,
          )
        : normalizarListaModulos(
            usuarioAtual
              .modulosPermitidos,
          );

    const ativo =
      propriedadeExiste(
        request.body,
        "ativo",
      )
        ? converterBooleano(
            request.body.ativo,
          )
        : usuarioAtual.ativo;

    if (!nome) {
      throw criarErro(
        "Informe o nome do usuário.",
      );
    }

    if (semAcesso && perfil === "ADMIN") {
      throw criarErro(
        "Administrador precisa de acesso ao sistema. Para profissional sem login, use o perfil Profissional.",
      );
    }

    if (desligandoAcesso && usuarioAtual.id === request.usuario.id) {
      throw criarErro(
        "Você não pode remover seu próprio acesso ao sistema.",
      );
    }

    if (
      !semAcesso &&
      (!email ||
      !validarEmail(
        email,
      ) ||
      emailInternoSemLogin(email))
    ) {
      throw criarErro(
        ligandoAcesso
          ? "Para dar acesso ao sistema, informe um e-mail válido de login."
          : "Informe um e-mail válido.",
      );
    }

    if (
      semAcesso &&
      emailInformadoEdicao &&
      !validarEmail(emailInformadoEdicao)
    ) {
      throw criarErro(
        "Informe um e-mail válido ou deixe o e-mail em branco para profissional sem acesso.",
      );
    }

    // Ligar acesso exige senha inicial nova (a antiga era
    // desconhecida/descartada); desligar descarta a senha
    // conhecida para ela não voltar a valer ao religar.
    const senhaNovaAcesso = ligandoAcesso
      ? String(request.body.senha || request.body.novaSenha || "")
      : "";
    if (ligandoAcesso) {
      if (!senhaNovaAcesso) {
        throw criarErro(
          "Para dar acesso ao sistema, informe a senha inicial do usuário.",
        );
      }
      const validacao = validarForcaSenha(senhaNovaAcesso);
      if (!validacao.valida) {
        throw criarErro(validacao.mensagem);
      }
    }

    if (email !== usuarioAtual.email) {
      const existente = await prisma.usuario.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existente && existente.id !== usuarioAtual.id) {
        throw criarErro(
          "Já existe um usuário cadastrado com este e-mail.",
          409,
        );
      }
    }

    await validarAlteracaoAdministrador({
      usuarioAtual,

      novoPerfil:
        perfil,

      novoStatus:
        ativo,

      novoAcessoSistema:
        acessoSistema,

      usuarioAutenticadoId:
        request.usuario.id,
    });

    const senhaHashAtualizacao = ligandoAcesso
      ? await criarHashSenha(senhaNovaAcesso)
      : desligandoAcesso
        ? await criarHashSenha(gerarSenhaDesconhecida())
        : null;

    const usuario =
      await prisma.usuario.update({
        where: {
          id:
            usuarioAtual.id,
        },

        data: {
          nome,
          email,
          perfil,
          profissao,
          conselhoProfissional,
          numeroRegistroProfissional,
          ufRegistroProfissional,
          especialidadeProfissional,
          areaInicial,
          areasPermitidas,
          modulosPermitidos,
          ativo,
          acessoSistema,
          ...(ligandoAcesso
            ? { senha: senhaHashAtualizacao, exigirTrocaSenha: true }
            : desligandoAcesso
              ? { senha: senhaHashAtualizacao, exigirTrocaSenha: false }
              : {}),
        },

        select:
          selecaoUsuarioSeguro,
      });

    await registrarAuditoria({
      request,

      acao:
        "EDITAR",

      modulo:
        "USUARIOS",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        `${request.usuario.nome} alterou o usuário ${usuario.nome}.`,

      dadosAnteriores:
        usuarioAtual,

      dadosNovos:
        usuario,
    });

    return response.json(
      usuario,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function alterarStatusUsuario(
  request,
  response,
) {
  try {
    if (
      !propriedadeExiste(
        request.body,
        "ativo",
      )
    ) {
      throw criarErro(
        "Informe se o usuário deve ficar ativo ou inativo.",
      );
    }

    const usuarioAtual =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.params.id,
        },

        select:
          selecaoUsuarioSeguro,
      });

    if (!usuarioAtual) {
      throw criarErro(
        "Usuário não encontrado.",
        404,
      );
    }

    const ativo =
      converterBooleano(
        request.body.ativo,
      );

    if (
      usuarioAtual.id ===
        request.usuario.id &&
      ativo ===
        false
    ) {
      throw criarErro(
        "Você não pode desativar sua própria conta.",
      );
    }

    await validarAlteracaoAdministrador({
      usuarioAtual,

      novoPerfil:
        usuarioAtual.perfil,

      novoStatus:
        ativo,

      usuarioAutenticadoId:
        request.usuario.id,
    });

    const usuario =
      await prisma.usuario.update({
        where: {
          id:
            usuarioAtual.id,
        },

        data: {
          ativo,
        },

        select:
          selecaoUsuarioSeguro,
      });

    await registrarAuditoria({
      request,

      acao:
        ativo
          ? "ATIVAR"
          : "DESATIVAR",

      modulo:
        "USUARIOS",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        ativo
          ? `${request.usuario.nome} ativou o usuário ${usuario.nome}.`
          : `${request.usuario.nome} desativou o usuário ${usuario.nome}.`,

      dadosAnteriores: {
        ativo:
          usuarioAtual.ativo,
      },

      dadosNovos: {
        ativo:
          usuario.ativo,
      },
    });

    return response.json({
      mensagem:
        ativo
          ? "Usuário ativado com sucesso."
          : "Usuário desativado com sucesso.",

      usuario,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function redefinirSenhaUsuario(
  request,
  response,
) {
  try {
    const novaSenha =
      String(
        request.body
          .novaSenha ||
          "",
      );

    if (!novaSenha) {
      throw criarErro(
        "Informe a nova senha do usuário.",
      );
    }

    const validacao =
      validarForcaSenha(
        novaSenha,
      );

    if (
      !validacao.valida
    ) {
      throw criarErro(
        validacao.mensagem,
      );
    }

    const usuario =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.params.id,
        },

        select:
          selecaoUsuarioSeguro,
      });

    if (!usuario) {
      throw criarErro(
        "Usuário não encontrado.",
        404,
      );
    }

    if (usuario.acessoSistema === false) {
      throw criarErro(
        "Este profissional não tem acesso ao sistema. Para dar login, edite o cadastro marcando o acesso e informe e-mail e senha inicial.",
      );
    }

    const senhaHash =
      await criarHashSenha(
        novaSenha,
      );

    await prisma.usuario.update({
      where: {
        id:
          usuario.id,
      },

      data: {
        senha:
          senhaHash,
          exigirTrocaSenha: true,
      },
    });

    await registrarAuditoria({
      request,

      acao:
        "REDEFINIR_SENHA",

      modulo:
        "USUARIOS",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        `${request.usuario.nome} redefiniu a senha de ${usuario.nome}.`,

      dadosNovos: {
        senhaRedefinida:
          true,
      },
    });

    return response.json({
      mensagem:
        `A senha de ${usuario.nome} foi redefinida com sucesso.`,

      usuario: {
        id:
          usuario.id,

        nome:
          usuario.nome,

        email:
          usuario.email,
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}