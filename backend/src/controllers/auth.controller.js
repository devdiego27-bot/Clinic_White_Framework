import jwt from "jsonwebtoken";
import {
  NOME_SISTEMA_GENERICO,
  nomeRealClinica,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";

import authConfig from "../config/auth.js";
import prisma from "../lib/prisma.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

import {
  compararSenha,
  criarHashSenha,
  validarForcaSenha,
} from "../utils/senha.js";

const configuracaoClinicaPadrao = {
  id:
    "principal",

  nomeSistema:
    NOME_SISTEMA_GENERICO,

  modoClinica: "AMBOS",

  areasHabilitadas: [
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ],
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

export function normalizarCorPrincipal(valor) {
  const cor = String(valor || "").trim().toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(cor)) {
    throw criarErro("Informe uma cor valida no formato #RRGGBB.");
  }
  return cor;
}

function selecionarUsuarioBase(
  usuario,
) {
  return {
    id:
      usuario.id,

    nome:
      usuario.nome,

    email:
      usuario.email,

    perfil:
      usuario.perfil,

    profissao:
      usuario.profissao,

    conselhoProfissional:
      usuario.conselhoProfissional,

    numeroRegistroProfissional:
      usuario.numeroRegistroProfissional,

    ufRegistroProfissional:
      usuario.ufRegistroProfissional,

    especialidadeProfissional:
      usuario.especialidadeProfissional,

    areaInicial:
      usuario.areaInicial,

    areasPermitidas:
      Array.isArray(
        usuario.areasPermitidas,
      )
        ? usuario.areasPermitidas
        : [],

    modulosPermitidos:
      Array.isArray(
        usuario.modulosPermitidos,
      )
        ? usuario.modulosPermitidos
        : [],

    corPrincipal:
      usuario.corPrincipal ||
      "#C6A96B",

    ativo:
      usuario.ativo,

    createdAt:
      usuario.createdAt,

    updatedAt:
      usuario.updatedAt,
  };
}

function calcularAreasAcesso(
  usuario,
  configuracaoClinica,
) {
  const areasSistema =
    new Set([
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ]);

  const permitidasUsuario =
    Array.isArray(
      usuario.areasPermitidas,
    )
      ? usuario.areasPermitidas
      : [];

  const habilitadasConfiguradas =
    Array.isArray(
      configuracaoClinica
        ?.areasHabilitadas,
    )
      ? configuracaoClinica
          .areasHabilitadas
      : [];

  const habilitadasClinica =
    habilitadasConfiguradas
      .filter(
        (area) =>
          areasSistema.has(
            area,
          ),
      );

  const permitidasValidas =
    permitidasUsuario.filter(
      (area) =>
        areasSistema.has(
          area,
        ),
    );

  if (permitidasValidas.length === 0) {
    return habilitadasClinica;
  }

  return permitidasValidas.filter(
    (area) =>
      habilitadasClinica.includes(
        area,
      ),
  );
}

async function criarContextoAutenticacao(
  usuario,
  tenant = null,
) {
  const configuracaoClinica =
    (
      await prisma
        .configuracaoClinica
        .findUnique({
          where: {
            id:
              "principal",
          },
        })
    ) ||
    configuracaoClinicaPadrao;

  const areasAcesso =
    calcularAreasAcesso(
      usuario,
      configuracaoClinica,
    );

  if (
    areasAcesso.length ===
    0
  ) {
    throw criarErro(
      "Sua conta não possui nenhuma área permitida para acesso.",
      403,
    );
  }

  const areaInicialEfetiva =
    areasAcesso.includes(
      usuario.areaInicial,
    )
      ? usuario.areaInicial
      : areasAcesso[0];

  return {
    usuario: {
      ...selecionarUsuarioBase(
        usuario,
      ),

      areasAcesso,
      areaInicialEfetiva,
    },

    configuracaoClinica: {
      id:
        configuracaoClinica.id,

      // Nome resolvido da mesma fonte dos documentos (varredura
      // 16): tenant/painel do dono vence; sem isso a prévia da
      // declaração montada na tela ficava sem o nome da clínica
      // que o PDF emitido tinha.
      nomeSistema:
        resolverIdentidadeClinica({
          tenant,
          configuracaoClinica,
        }).nome,

      nomeClinica:
        nomeRealClinica(
          resolverIdentidadeClinica({
            tenant,
            configuracaoClinica,
          }).nome,
        ),
      endereco:
        configuracaoClinica.endereco || null,
      telefone:
        configuracaoClinica.telefone || null,
      cnpj:
        configuracaoClinica.cnpj || null,
      cidade:
        configuracaoClinica.cidade || null,
      estado:
        configuracaoClinica.estado || null,

      modoClinica:
        configuracaoClinica
          .modoClinica,

      areasHabilitadas:
        configuracaoClinica
          .areasHabilitadas,

      createdAt:
        configuracaoClinica
          .createdAt,

      updatedAt:
        configuracaoClinica
          .updatedAt,
    },
  };
}

function gerarToken(
  usuario,
) {
  return jwt.sign(
    {
      nome:
        usuario.nome,

      email:
        usuario.email,

      perfil:
        usuario.perfil,

      profissao:
        usuario.profissao,

      areaInicial:
        usuario.areaInicial,

      areasPermitidas:
        usuario.areasPermitidas,
    },

    authConfig.jwtSecret,

    {
      subject:
        usuario.id,

      expiresIn:
        authConfig.jwtExpiresIn,

      issuer:
        "clinica-framework",

      audience:
        "clinica-framework-frontend",
    },
  );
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
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Usuário não encontrado.",
      });
  }

  // P1003: o banco da clínica não existe (ex.: clínica provisionada com
  // falha ou banco removido fora do painel). Não é erro interno do
  // servidor: a clínica não está disponível neste endereço.
  if (
    error.code ===
    "P1003"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Clínica não encontrada neste endereço.",
        codigo:
          "tenant_nao_encontrado",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        "Erro interno do servidor.",
    });
}

export async function realizarLogin(
  request,
  response,
) {
  try {
    const email =
      normalizarEmail(
        request.body.email,
      );

    const senha =
      String(
        request.body.senha ||
          "",
      );

    if (
      !email ||
      !senha
    ) {
      throw criarErro(
        "Informe o e-mail e a senha.",
      );
    }

    const usuario =
      await prisma.usuario.findUnique({
        where: {
          email,
        },
      });

    if (
      !usuario ||
      !usuario.ativo ||
      usuario.acessoSistema === false
    ) {
      throw criarErro(
        "E-mail ou senha incorretos.",
        401,
      );
    }

    const senhaCorreta =
      await compararSenha(
        senha,
        usuario.senha,
      );

    if (
      !senhaCorreta
    ) {
      throw criarErro(
        "E-mail ou senha incorretos.",
        401,
      );
    }

    const contexto =
      await criarContextoAutenticacao(
        usuario,
        request.tenant || null,
      );

    const token =
      gerarToken(
        usuario,
      );

    await registrarAuditoria({
      request,

      usuario:
        contexto.usuario,

      acao:
        "LOGIN",

      modulo:
        "AUTENTICACAO",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        `${usuario.nome} entrou no sistema.`,

      dadosNovos: {
        loginRealizado:
          true,

        perfil:
          usuario.perfil,

        profissao:
          usuario.profissao,

        areaInicial:
          contexto.usuario
            .areaInicialEfetiva,

        areasAcesso:
          contexto.usuario
            .areasAcesso,
      },
    });

    return response.json({
      token,

      tipoToken:
        "Bearer",

      expiresIn:
        authConfig.jwtExpiresIn,

      // LOGIN_EXIGIR_TROCA_SENHA
      usuario: {
        ...contexto.usuario,
        exigirTrocaSenha:
          Boolean(usuario.exigirTrocaSenha),
      },

      configuracaoClinica:
        contexto
          .configuracaoClinica,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function obterUsuarioAutenticado(
  request,
  response,
) {
  try {
    const usuario =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.usuario.id,
        },
      });

    if (
      !usuario ||
      !usuario.ativo
    ) {
      throw criarErro(
        "Usuário não encontrado ou desativado.",
        401,
      );
    }

    const contexto =
      await criarContextoAutenticacao(
        usuario,
        request.tenant || null,
      );

    return response.json(
      contexto,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarTemaUsuarioAutenticado(request, response) {
  try {
    const corPrincipal = normalizarCorPrincipal(request.body.corPrincipal);
    const usuario = await prisma.usuario.update({
      where: { id: request.usuario.id },
      data: { corPrincipal },
    });
    const contexto = await criarContextoAutenticacao(usuario, request.tenant || null);
    return response.json({
      mensagem: "Preferencia de aparencia atualizada com sucesso.",
      usuario: contexto.usuario,
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

export async function alterarSenhaUsuario(
  request,
  response,
) {
  try {
    const senhaAtual =
      String(
        request.body
          .senhaAtual ||
          "",
      );

    const novaSenha =
      String(
        request.body
          .novaSenha ||
          "",
      );

    if (
      !senhaAtual ||
      !novaSenha
    ) {
      throw criarErro(
        "Informe a senha atual e a nova senha.",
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

    if (
      senhaAtual ===
      novaSenha
    ) {
      throw criarErro(
        "A nova senha deve ser diferente da senha atual.",
      );
    }

    const usuario =
      await prisma.usuario.findUnique({
        where: {
          id:
            request.usuario.id,
        },
      });

    if (
      !usuario ||
      !usuario.ativo
    ) {
      throw criarErro(
        "Usuário não encontrado ou desativado.",
        404,
      );
    }

    const senhaAtualCorreta =
      await compararSenha(
        senhaAtual,
        usuario.senha,
      );

    if (
      !senhaAtualCorreta
    ) {
      throw criarErro(
        "A senha atual está incorreta.",
        401,
      );
    }

    const novaSenhaHash =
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
          novaSenhaHash,
          exigirTrocaSenha: false,
      },
    });

    await registrarAuditoria({
      request,

      acao:
        "ALTERAR_SENHA",

      modulo:
        "AUTENTICACAO",

      entidade:
        "Usuario",

      entidadeId:
        usuario.id,

      descricao:
        `${usuario.nome} alterou a própria senha.`,

      dadosNovos: {
        senhaAlterada:
          true,
      },
    });

    return response.json({
      mensagem:
        "Senha alterada com sucesso.",
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
