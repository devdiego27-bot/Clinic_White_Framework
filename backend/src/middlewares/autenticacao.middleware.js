import jwt from "jsonwebtoken";
import { NOME_SISTEMA_GENERICO } from "../utils/nome-sistema.js";

import authConfig from "../config/auth.js";
import prisma from "../lib/prisma.js";

import {
  executarComContextoArea,
} from "../lib/contexto-area-requisicao.js";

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

function responderNaoAutorizado(
  response,
  mensagem,
) {
  return response
    .status(401)
    .json({
      erro:
        mensagem,
    });
}

function responderProibido(
  response,
  mensagem,
) {
  return response
    .status(403)
    .json({
      erro:
        mensagem,
    });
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

  // Legado sem áreas gravadas = Ambas (varredura 8): não bloqueia o
  // login nem esconde o profissional dos seletores.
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

export async function autenticarUsuario(
  request,
  response,
  next,
) {
  try {
    const cabecalho =
      request.headers
        .authorization;

    if (!cabecalho) {
      return responderNaoAutorizado(
        response,
        "Token de autenticação não informado.",
      );
    }

    const [
      tipo,
      token,
    ] =
      cabecalho
        .trim()
        .split(/\s+/);

    if (
      tipo?.toLowerCase() !==
        "bearer" ||
      !token
    ) {
      return responderNaoAutorizado(
        response,
        "Token de autenticação inválido.",
      );
    }

    let payload;

    try {
      payload =
        jwt.verify(
          token,
          authConfig.jwtSecret,
          {
            issuer:
              "clinica-framework",

            audience:
              "clinica-framework-frontend",
          },
        );
    } catch {
      return responderNaoAutorizado(
        response,
        "Sua sessão expirou ou o token é inválido.",
      );
    }

    if (
      typeof payload !==
        "object" ||
      !payload.sub
    ) {
      return responderNaoAutorizado(
        response,
        "Token de autenticação inválido.",
      );
    }

    const [
      usuario,
      configuracaoClinicaEncontrada,
    ] =
      await Promise.all([
        prisma.usuario.findUnique({
          where: {
            id:
              String(
                payload.sub,
              ),
          },

          select: {
            id: true,
            nome: true,
            email: true,
            perfil: true,
            profissao: true,
            areaInicial: true,
            areasPermitidas: true,
            modulosPermitidos: true,
            ativo: true,
            acessoSistema: true,
            exigirTrocaSenha: true,
          },
        }),

        prisma
          .configuracaoClinica
          .findUnique({
            where: {
              id:
                "principal",
            },
          }),
      ]);

    if (
      !usuario ||
      !usuario.ativo ||
      usuario.acessoSistema === false
    ) {
      return responderNaoAutorizado(
        response,
        "Usuário não encontrado ou desativado.",
      );
    }

    const configuracaoClinica =
      configuracaoClinicaEncontrada ||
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
      return responderProibido(
        response,
        "Sua conta não possui nenhuma área permitida para acesso.",
      );
    }

    const areaInformada =
      String(
        request.headers[
          "x-clinica-area"
        ] ||
          "",
      )
        .trim()
        .toUpperCase();

    const areasSistema =
      new Set([
        "HARMONIZACAO",
        "ODONTOLOGIA",
      ]);

    if (
      areaInformada &&
      !areasSistema.has(
        areaInformada,
      )
    ) {
      return response
        .status(400)
        .json({
          erro:
            "A area informada na requisicao e inválida.",
        });
    }

    if (
      areaInformada &&
      !areasAcesso.includes(
        areaInformada,
      )
    ) {
      return responderProibido(
        response,
        "Voce não possui acesso ao ambiente informado.",
      );
    }

    const areaInicialEfetiva =
      areasAcesso.includes(
        usuario.areaInicial,
      )
        ? usuario.areaInicial
        : areasAcesso[0];

    const areaAtiva =
      areaInformada ||
      areaInicialEfetiva;

    request.areaAtiva =
      areaAtiva;
    request.usuario = {
      ...usuario,

      areasAcesso,

      areaAtiva,

      areaInicialEfetiva,
    };

    request.contextoClinica = {
      id:
        configuracaoClinica.id,

      nomeSistema:
        configuracaoClinica
          .nomeSistema,

      // Identidade real p/ documentos (varredura 8).
      nomeClinica:
        configuracaoClinica.nomeClinica || null,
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

      areaAtiva,
    };

    return executarComContextoArea(
      areaAtiva,
      next,
    );
  } catch (error) {
    console.error(
      "Erro na autenticação:",
      error,
    );

    return response
      .status(500)
      .json({
        erro:
          "Não foi possível validar a autenticação.",
      });
  }
}

export function autorizarPerfis(
  ...perfisPermitidos
) {
  return (
    request,
    response,
    next,
  ) => {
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
      !perfisPermitidos.includes(
        request.usuario
          .perfil,
      )
    ) {
      return response
        .status(403)
        .json({
          erro:
            "Você não possui permissão para realizar esta ação.",
        });
    }

    return next();
  };
}

export function autorizarAreas(
  ...areasPermitidas
) {
  return (
    request,
    response,
    next,
  ) => {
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

    const areasAcesso =
      Array.isArray(
        request.usuario
          .areasAcesso,
      )
        ? request.usuario
            .areasAcesso
        : [];

    const possuiAcesso =
      areasPermitidas.some(
        (
          area,
        ) =>
          areasAcesso.includes(
            area,
          ),
      );

    if (
      !possuiAcesso
    ) {
      return response
        .status(403)
        .json({
          erro:
            "Você não possui acesso a esta área do sistema.",
        });
    }

    return next();
  };
}
