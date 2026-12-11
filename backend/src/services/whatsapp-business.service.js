// Integração com a Cloud API oficial do WhatsApp Business (Meta).
//
// Uma conexão por clínica: cada clínica guarda o próprio Phone Number ID
// e o próprio token permanente na tabela WhatsAppConfiguracao (banco da
// clínica), com o token criptografado (AES-256-GCM, ver
// lib/criptografia-segredo.js — mesmo formato do Marketing).
//
// Regras da Meta respeitadas aqui:
// - fora da janela de 24h da última mensagem do paciente, só mensagem de
//   modelo (template) aprovado; texto livre só dentro da sessão. Quem
//   decide é o modelo: com templateMetaNome, envia template; sem ele,
//   envia texto livre — e se a Meta recusar (131047, fora da janela), o
//   erro vem com o motivo para o histórico, sem marcar como enviado.
// - nenhuma mensagem é marcada como ENVIADA sem a Meta aceitar (o id
//   externo wamid é a prova do envio); entrega/leitura chegam pelo
//   webhook e atualizam statusEntrega.
//
// Nada aqui usa credencial real: a base da API e a versão são
// configuráveis por ambiente (WHATSAPP_API_BASE_URL e
// WHATSAPP_API_VERSION) justamente para validar contra um mock local.

import crypto from "node:crypto";

import {
  criptografarSegredo,
  descriptografarSegredo,
  gerarVerifyToken,
} from "../lib/criptografia-segredo.js";

import {
  listarTenantsAtivos,
} from "../lib/registro.js";

import {
  obterClientePrisma,
} from "../lib/prisma-tenant.js";

export const WHATSAPP_API_VERSAO_PADRAO = "v21.0";

export function configuracaoApiWhatsApp() {
  return {
    baseUrl: String(
      process.env.WHATSAPP_API_BASE_URL ||
        "https://graph.facebook.com",
    ).replace(/\/+$/, ""),

    versao: String(
      process.env.WHATSAPP_API_VERSION ||
        WHATSAPP_API_VERSAO_PADRAO,
    ).trim(),

    // Segredo do app da Meta para verificar a assinatura do webhook.
    // Fallback quando a clínica não guardou o próprio app secret.
    appSecretAmbiente: String(
      process.env.WHATSAPP_APP_SECRET || "",
    ).trim(),
  };
}

function criarErroServico(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

// ---------------------------------------------------------------------------
// Configuração da clínica (tabela WhatsAppConfiguracao, singleton).
// ---------------------------------------------------------------------------

export async function obterConfiguracaoWhatsApp(prisma) {
  return prisma.whatsAppConfiguracao.findUnique({
    where: { id: "principal" },
  });
}

// Configuração com o token descriptografado (uso interno do backend;
// NUNCA devolver o token numa resposta HTTP).
export async function obterConfiguracaoAtiva(prisma) {
  const configuracao = await obterConfiguracaoWhatsApp(prisma);

  if (!configuracao) {
    throw criarErroServico(
      "O WhatsApp Business não está conectado nesta clínica.",
      409,
    );
  }

  if (configuracao.status !== "CONECTADO") {
    throw criarErroServico(
      "O WhatsApp Business não está conectado nesta clínica.",
      409,
    );
  }

  let token;

  try {
    token = descriptografarSegredo(configuracao.tokenCriptografado);
  } catch {
    throw criarErroServico(
      "Não foi possível ler o token do WhatsApp guardado. Reconecte a conta.",
      500,
    );
  }

  return { configuracao, token };
}

// Token guardado, independente do status da conexão. Usado pelo teste
// de conexão: uma configuração recém-salva está DESCONECTADO até o
// primeiro teste passar, e é justamente o teste que a conecta.
export async function obterTokenGuardado(prisma) {
  const configuracao = await obterConfiguracaoWhatsApp(prisma);

  if (!configuracao) return null;

  try {
    return descriptografarSegredo(configuracao.tokenCriptografado);
  } catch {
    throw criarErroServico(
      "Não foi possível ler o token do WhatsApp guardado. Salve a conexão novamente.",
      500,
    );
  }
}

// Guarda (ou atualiza) a configuração da clínica. Gera o verify token
// quando o dono não informa um. Devolve a configuração SEM o token.
export async function salvarConfiguracaoWhatsApp(prisma, dados) {
  const phoneNumberId = String(dados.phoneNumberId || "").trim();

  if (!/^\d{5,25}$/.test(phoneNumberId)) {
    throw criarErroServico(
      "Informe o Phone Number ID do número no WhatsApp Business (só dígitos).",
    );
  }

  const token = String(dados.token || "").trim();

  if (token.length < 20) {
    throw criarErroServico(
      "Informe o token de acesso permanente da Meta.",
    );
  }

  const nomeExibicao = String(dados.nomeExibicao || "").trim() || null;

  const verifyToken =
    String(dados.verifyToken || "").trim() || gerarVerifyToken();

  const valores = {
    phoneNumberId,
    tokenCriptografado: criptografarSegredo(token),
    nomeExibicao,
    verifyToken,
    status: "DESCONECTADO",
    ultimoErro: null,
    ultimaVerificacao: null,
  };

  if (dados.appSecret !== undefined) {
    const appSecret = String(dados.appSecret || "").trim();

    valores.appSecretCriptografado = appSecret
      ? criptografarSegredo(appSecret)
      : null;
  }

  const configuracao = await prisma.whatsAppConfiguracao.upsert({
    where: { id: "principal" },
    update: valores,
    create: { id: "principal", ...valores },
  });

  return serializarConfiguracao(configuracao);
}

export function serializarConfiguracao(configuracao) {
  if (!configuracao) return null;

  return {
    conectado: configuracao.status === "CONECTADO",
    status: configuracao.status,
    phoneNumberId: configuracao.phoneNumberId,
    nomeExibicao: configuracao.nomeExibicao,
    temToken: Boolean(configuracao.tokenCriptografado),
    temAppSecret: Boolean(configuracao.appSecretCriptografado),
    verifyToken: configuracao.verifyToken,
    ultimoErro: configuracao.ultimoErro,
    ultimaVerificacao: configuracao.ultimaVerificacao,
    updatedAt: configuracao.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Chamadas à Cloud API.
// ---------------------------------------------------------------------------

async function respostaJsonCloudApi(response) {
  const texto = await response.text();

  let dados = null;

  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {
    dados = { raw: texto };
  }

  if (!response.ok) {
    const erro = dados?.error || {};
    const codigo = erro.code ? ` (código ${erro.code})` : "";

    throw new Error(
      `WHATSAPP_HTTP_${response.status}: ${erro.message || "Erro na comunicação com a Meta."}${codigo}`,
    );
  }

  return dados;
}

async function cloudApiRequisicao({
  metodo,
  caminho,
  token,
  corpo,
}) {
  const { baseUrl, versao } = configuracaoApiWhatsApp();

  const url = `${baseUrl}/${versao}/${caminho}`;

  const response = await fetch(url, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

  return respostaJsonCloudApi(response);
}

// Testa a conexão: consulta o próprio número na Meta. Devolve os dados do
// número; lança WHATSAPP_HTTP_* quando a Meta recusa (token inválido,
// número inexistente, etc.).
export async function testarConexaoWhatsApp({ phoneNumberId, token }) {
  const dados = await cloudApiRequisicao({
    metodo: "GET",
    caminho: `${encodeURIComponent(phoneNumberId)}?fields=id,verified_name,display_phone_number`,
    token,
  });

  return {
    phoneNumberId: String(dados.id || phoneNumberId),
    displayName: dados.verified_name || null,
    verifiedName: dados.verified_name || null,
    displayPhoneNumber: dados.display_phone_number || null,
  };
}

// Envia mensagem de modelo (template aprovado na Meta).
export async function enviarTemplateWhatsApp({
  phoneNumberId,
  token,
  telefone,
  templateNome,
  idioma,
  parametros,
}) {
  const dados = await cloudApiRequisicao({
    metodo: "POST",
    caminho: `${encodeURIComponent(phoneNumberId)}/messages`,
    token,
    corpo: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: telefone,
      type: "template",
      template: {
        name: templateNome,
        language: { code: idioma || "pt_BR" },
        ...(Array.isArray(parametros) && parametros.length > 0
          ? {
              components: [
                {
                  type: "body",
                  parameters: parametros.map((texto) => ({
                    type: "text",
                    text: String(texto ?? ""),
                  })),
                },
              ],
            }
          : {}),
      },
    },
  });

  return extrairIdMensagem(dados);
}

// Envia texto livre (só funciona dentro da janela de 24h da Meta).
export async function enviarTextoWhatsApp({
  phoneNumberId,
  token,
  telefone,
  texto,
}) {
  const dados = await cloudApiRequisicao({
    metodo: "POST",
    caminho: `${encodeURIComponent(phoneNumberId)}/messages`,
    token,
    corpo: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: telefone,
      type: "text",
      text: { preview_url: false, body: texto },
    },
  });

  return extrairIdMensagem(dados);
}

function extrairIdMensagem(dados) {
  const id = dados?.messages?.[0]?.id;

  if (!id) {
    throw new Error(
      "A Meta aceitou o envio mas não devolveu o id da mensagem.",
    );
  }

  return id;
}

// Parâmetros do template, na ordem: os valores das variáveis {{...}} do
// conteúdo do modelo, na ordem da primeira aparição, sem repetir. O
// template aprovado na Meta precisa ter os placeholders {{1}}, {{2}}...
// nessa mesma ordem e quantidade.
export function extrairParametrosTemplate(conteudo, variaveis) {
  const nomes = [];
  const vistos = new Set();

  for (const match of String(conteudo || "").matchAll(
    /\{\{\s*([a-z_]+)\s*\}\}/g,
  )) {
    const nome = match[1];

    if (!vistos.has(nome)) {
      vistos.add(nome);
      nomes.push(nome);
    }
  }

  return nomes.map((nome) => String(variaveis?.[nome] ?? ""));
}

// Traduz o erro da Meta para uma mensagem que a recepção entende.
export function mapearErroMeta(error) {
  const mensagem = String(error?.message || "");

  const codigoMeta = mensagem.match(/código (\d+)/)?.[1] || null;

  if (mensagem.includes("WHATSAPP_HTTP_401") || codigoMeta === "190") {
    return "Token do WhatsApp inválido ou expirado. Reconecte a conta no módulo WhatsApp.";
  }

  if (codigoMeta === "131047") {
    return "Fora da janela de 24h: a Meta só aceita mensagem de modelo (template) aprovado. Vincule um template ao modelo ou aguarde o paciente falar com a clínica.";
  }

  if (codigoMeta === "132001") {
    return "Template não encontrado ou não aprovado na Meta. Confira o nome do template e o idioma no modelo.";
  }

  if (codigoMeta === "132000") {
    return "O template da Meta espera outra quantidade de parâmetros. Confira os placeholders do template aprovado.";
  }

  if (codigoMeta === "131030") {
    return "Número de telefone não registrado no WhatsApp Business.";
  }

  if (codigoMeta === "131031") {
    return "Conta do WhatsApp Business indisponível na Meta.";
  }

  if (mensagem.startsWith("WHATSAPP_HTTP_")) {
    return `A Meta recusou o envio (${mensagem.split(":")[0].replace("WHATSAPP_HTTP_", "HTTP ")}). ${mensagem.split(": ").slice(1).join(": ")}`;
  }

  return mensagem || "Não foi possível enviar pela API do WhatsApp.";
}

// ---------------------------------------------------------------------------
// Webhook: resolução do tenant e verificação da assinatura.
// ---------------------------------------------------------------------------

// Lista as configurações de WhatsApp de todas as clínicas ativas no
// REGISTRO (para resolver o tenant pelo phone_number_id do callback ou
// pelo verify_token da verificação). Clínicas sem configuração são
// ignoradas. O volume de clínicas do framework é pequeno e o webhook é
// pouco frequente; sem cache — a leitura é sempre a atual.
export async function listarConfiguracoesWhatsApp() {
  const tenants = await listarTenantsAtivos();
  const encontradas = [];

  for (const tenant of tenants) {
    let cliente;

    try {
      cliente = obterClientePrisma(tenant);
    } catch {
      continue;
    }

    let configuracao;

    try {
      configuracao = await cliente.whatsAppConfiguracao.findUnique({
        where: { id: "principal" },
      });
    } catch {
      // Banco da clínica sem a tabela (migration ainda não aplicada):
      // não é a clínica do callback.
      continue;
    }

    if (configuracao) {
      encontradas.push({ tenant, prisma: cliente, configuracao });
    }
  }

  return encontradas;
}

export async function resolverTenantPorPhoneNumberId(phoneNumberId) {
  const alvo = String(phoneNumberId || "").trim();

  if (!alvo) return null;

  const configuracoes = await listarConfiguracoesWhatsApp();

  return (
    configuracoes.find(
      (item) => item.configuracao.phoneNumberId === alvo,
    ) || null
  );
}

// Verifica X-Hub-Signature-256: HMAC-SHA256 do corpo cru com o app secret
// da clínica (ou o do ambiente, quando a clínica não guardou o próprio).
// Devolve false quando não há segredo configurado — sem segredo, não há
// como provar que o callback veio da Meta.
export function verificarAssinaturaWebhook(corpoCru, assinatura, configuracao) {
  const cabecalho = String(assinatura || "").trim();

  if (!cabecalho.startsWith("sha256=")) return false;

  let segredo = configuracaoApiWhatsApp().appSecretAmbiente;

  if (configuracao?.appSecretCriptografado) {
    try {
      segredo = descriptografarSegredo(
        configuracao.appSecretCriptografado,
      );
    } catch {
      return false;
    }
  }

  if (!segredo) return false;

  const esperado =
    "sha256=" +
    crypto
      .createHmac("sha256", segredo)
      .update(corpoCru)
      .digest("hex");

  const a = Buffer.from(cabecalho, "utf8");
  const b = Buffer.from(esperado, "utf8");

  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}
