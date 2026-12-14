import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";

const camposSensiveis =
  new Set([
    "senha",
    "senhaatual",
    "novasenha",
    "confirmarsenha",
    "confirmacaosenha",
    "password",
    "token",
    "accesstoken",
    "refreshtoken",
    "authorization",
    "jwt",
    "jwtsecret",
    "secret",
    "hash",
    "hashdocumento",
    "hashconteudo",
    "codigoverificacao",
    "tokencriptografado",
    "appsecretcriptografado",
    "verifytoken",
  ]);

const tamanhoMaximoJson =
  100000;

function normalizarNomeCampo(
  valor,
) {
  return String(
    valor || "",
  )
    .toLowerCase()
    .replace(
      /[^a-z0-9]/g,
      "",
    );
}

function serializarDadosSeguros(
  dados,
) {
  if (
    dados === undefined ||
    dados === null
  ) {
    return null;
  }

  try {
    const texto =
      JSON.stringify(
        dados,
        (
          chave,
          valor,
        ) => {
          const chaveNormalizada =
            normalizarNomeCampo(
              chave,
            );

          if (
            camposSensiveis.has(
              chaveNormalizada,
            )
          ) {
            return "[PROTEGIDO]";
          }

          if (
            typeof valor ===
            "bigint"
          ) {
            return valor.toString();
          }

          return valor;
        },
      );

    if (!texto) {
      return null;
    }

    if (
      texto.length >
      tamanhoMaximoJson
    ) {
      return {
        conteudoOmitido:
          true,

        motivo:
          "Conteúdo excedeu o tamanho máximo permitido para auditoria.",

        tamanhoOriginal:
          texto.length,
      };
    }

    return JSON.parse(
      texto,
    );
  } catch (error) {
    console.error(
      "Não foi possível serializar os dados da auditoria:",
      error,
    );

    return {
      conteudoOmitido:
        true,

      motivo:
        "Os dados não puderam ser serializados.",
    };
  }
}

function obterPrimeiroValorCabecalho(
  valor,
) {
  if (
    Array.isArray(
      valor,
    )
  ) {
    return valor[0] || null;
  }

  if (!valor) {
    return null;
  }

  return String(
    valor,
  )
    .split(",")[0]
    .trim();
}

function obterIpRequisicao(
  request,
) {
  return (
    obterPrimeiroValorCabecalho(
      request?.headers?.[
        "x-forwarded-for"
      ],
    ) ||
    request?.ip ||
    request?.socket
      ?.remoteAddress ||
    null
  );
}

function obterRotaRequisicao(
  request,
) {
  return (
    request?.originalUrl ||
    request?.url ||
    null
  );
}

// Descrição visível sem ID interno/hash completo (varredura 5):
// remove cuid/uuid, hex longo (hash), "id: xxx" e o entidadeId.
export function sanitizarDescricaoAuditoria(descricao, entidadeId = null) {
  let texto = String(descricao ?? "");
  if (entidadeId) {
    texto = texto.split(String(entidadeId)).join("registro");
  }
  texto = texto
    .replace(/\b[0-9a-f]{32,}\b/gi, "[hash protegido]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "registro")
    .replace(/\bc[a-z0-9]{24,}\b/gi, "registro")
    .replace(/\b(id|entidadeId|registroId)\s*[:=]\s*\S+/gi, "registro")
    .replace(/\s{2,}/g, " ")
    .trim();
  return texto;
}

export async function registrarAuditoria({
  request,
  usuario = null,
  acao,
  modulo,
  entidade = null,
  entidadeId = null,
  descricao,
  dadosAnteriores = null,
  dadosNovos = null,
}) {
  try {
    const usuarioResponsavel =
      request?.usuario ||
      usuario ||
      null;

    const registro = await prisma.auditoria.create({
      data: {
        usuarioId:
          usuarioResponsavel?.id ||
          null,

        usuarioNome:
          usuarioResponsavel?.nomeCompleto ||
          usuarioResponsavel?.nome ||
          null,

        usuarioEmail:
          usuarioResponsavel?.email ||
          null,

        usuarioPerfil:
          usuarioResponsavel?.perfil ||
          null,

        acao:
          String(
            acao,
          )
            .trim()
            .toUpperCase(),

        modulo:
          String(
            modulo,
          )
            .trim()
            .toUpperCase(),

        entidade:
          entidade
            ? String(
                entidade,
              ).trim()
            : null,

        entidadeId:
          entidadeId
            ? String(
                entidadeId,
              ).trim()
            : null,

        areaSistema:
          dadosNovos && typeof dadosNovos === "object" && !Array.isArray(dadosNovos) &&
          ["ODONTOLOGIA", "HARMONIZACAO"].includes(dadosNovos.areaSistema)
            ? dadosNovos.areaSistema
            : obterAreaAtivaContexto(),

        descricao: sanitizarDescricaoAuditoria(descricao, entidadeId),

        dadosAnteriores:
          serializarDadosSeguros(
            dadosAnteriores,
          ),

        dadosNovos: serializarDadosSeguros(
          dadosNovos && typeof dadosNovos === "object" && !Array.isArray(dadosNovos)
            ? { ...dadosNovos, areaSistema: dadosNovos.areaSistema ?? obterAreaAtivaContexto() }
            : dadosNovos,
        ),

        metodoHttp:
          request?.method ||
          null,

        rota:
          obterRotaRequisicao(
            request,
          ),

        ip:
          obterIpRequisicao(
            request,
          ),

        userAgent:
          request?.headers?.[
            "user-agent"
          ]
            ? String(
                request.headers[
                  "user-agent"
                ],
              ).slice(
                0,
                1000,
              )
            : null,
      },
    });
    // Auditoria uma entrada por ação (varredura 8): quem registrou
    // explicitamente (ex.: controller de recibos, com descrição e
    // dados próprios) marca a requisição para o middleware geral
    // não gravar a segunda entrada da mesma operação. Se o registro
    // explícito falhar (catch abaixo), a marca não é posta e o
    // middleware continua como rede de segurança.
    if (request && typeof request === "object") {
      request.auditoriaExplicitaRegistrada = true;
    }
    return registro;
  } catch (error) {
    /*
     * Uma falha na auditoria não deve desfazer uma operação
     * principal que já foi concluída.
     */
    console.error(
      "Erro ao registrar auditoria:",
      error,
    );

    return null;
  }
}