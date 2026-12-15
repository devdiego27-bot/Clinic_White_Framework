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

// UMA entrada por ação (varredura 10, raiz): a reivindicação é
// síncrona, no início do registro — middleware geral/clínica/
// paciente/agenda e chamada manual do controller na MESMA
// requisição disputam a mesma vaga e só a primeira grava. Antes a
// marca só era posta DEPOIS do insert explícito e os middlewares
// específicos nem olhavam a marca: a duplicidade voltava a cada
// caminho novo (recibo, evolução, orçamento...). Se o insert
// falhar, a vaga é liberada e o middleware vira rede de segurança.
export function reivindicarAuditoria(request) {
  if (!request || typeof request !== "object") return true;
  if (request.auditoriaSuprimida) return false;
  if (request.__auditoriaReivindicada) return false;
  request.__auditoriaReivindicada = true;
  request.auditoriaExplicitaRegistrada = true;
  return true;
}

function liberarAuditoria(request) {
  if (request && typeof request === "object") {
    delete request.__auditoriaReivindicada;
    delete request.auditoriaExplicitaRegistrada;
  }
}

// Criar + emitir no mesmo clique (recibo) são UMA ação do usuário,
// mas duas requisições: a emissão consolida a entrada de criação
// recente do mesmo registro/usuário em vez de gerar a segunda
// ("CADASTRO DE RECIBO" + "EMISSÃO DE RECIBO" no mesmo segundo).
// Fora da janela, emissão de rascunho antigo audita normalmente.
export async function consolidarAuditoriaCriacaoRecente({
  request,
  cliente = prisma,
  modulo,
  entidade,
  entidadeId,
  acaoFinal,
  descricao,
  dadosNovos = null,
  janelaSegundos = 300,
}) {
  try {
    if (!entidadeId || !cliente?.auditoria?.findFirst) return null;
    const desde = new Date(Date.now() - janelaSegundos * 1000);
    const criacao = await cliente.auditoria.findFirst({
      where: {
        modulo: String(modulo).toUpperCase(),
        entidade,
        entidadeId: String(entidadeId),
        acao: "CRIAR",
        ...(request?.usuario?.id ? { usuarioId: request.usuario.id } : {}),
        createdAt: { gte: desde },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!criacao) return null;
    if (!reivindicarAuditoria(request)) return criacao;
    const atualizada = await cliente.auditoria.update({
      where: { id: criacao.id },
      data: {
        acao: String(acaoFinal).toUpperCase(),
        descricao: sanitizarDescricaoAuditoria(descricao, entidadeId),
        dadosNovos: serializarDadosSeguros({
          ...(criacao.dadosNovos && typeof criacao.dadosNovos === "object"
            ? criacao.dadosNovos
            : {}),
          ...(dadosNovos && typeof dadosNovos === "object" ? dadosNovos : {}),
          consolidadaDeCriacao: true,
        }),
      },
    });
    return atualizada;
  } catch (error) {
    liberarAuditoria(request);
    console.error("Erro ao consolidar auditoria de criação recente:", error);
    return null;
  }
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
  if (!reivindicarAuditoria(request)) return null;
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
    return registro;
  } catch (error) {
    /*
     * Uma falha na auditoria não deve desfazer uma operação
     * principal que já foi concluída.
     */
    liberarAuditoria(request);
    console.error(
      "Erro ao registrar auditoria:",
      error,
    );

    return null;
  }
}