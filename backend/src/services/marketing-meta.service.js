import crypto from "crypto";

import prisma from "../lib/prisma.js";

function config() {
  return {
    appId:
      String(
        process.env.META_APP_ID ||
        "",
      ).trim(),

    appSecret:
      String(
        process.env.META_APP_SECRET ||
        "",
      ).trim(),

    loginConfigId:
      String(
        process.env.META_LOGIN_CONFIG_ID ||
        "",
      ).trim(),

    encryptionKey:
      String(
        process.env.META_TOKEN_ENCRYPTION_KEY ||
        "",
      ).trim(),

    stateSecret:
      String(
        process.env.META_OAUTH_STATE_SECRET ||
        "",
      ).trim(),

    version:
      String(
        process.env.META_GRAPH_API_VERSION ||
        "v26.0",
      ).trim(),

    redirectUri:
      String(
        process.env.META_OAUTH_REDIRECT_URI ||
        "",
      ).trim(),
  };
}

function configurado() {
  const c = config();

  return Boolean(
    c.appId &&
    c.appSecret &&
    c.loginConfigId &&
    c.encryptionKey &&
    c.stateSecret &&
    c.redirectUri
  );
}

// O que falta no servidor para o OAuth, em linguagem da clínica
// (nunca nomes de variáveis internas na tela): é isso que
// desabilitava o botão "Conectar Meta" sem explicação nenhuma.
function requisitosMeta() {
  const c = config();
  const faltantes = [];
  if (!c.appId) faltantes.push("identificação do aplicativo da Meta");
  if (!c.appSecret) faltantes.push("chave secreta do aplicativo da Meta");
  if (!c.loginConfigId) faltantes.push("configuração de login da Meta");
  if (!c.encryptionKey) faltantes.push("chave de proteção dos tokens");
  if (!c.stateSecret) faltantes.push("chave de segurança da conexão");
  if (!c.redirectUri) faltantes.push("endereço de retorno da conexão");
  return {
    oauthConfigurado: faltantes.length === 0,
    faltantes,
    // Conexão por token de usuário de sistema só precisa da chave de
    // criptografia: o token é colado na tela da clínica e guardado
    // criptografado no banco dela.
    tokenSistemaDisponivel: Boolean(c.encryptionKey),
  };
}

function baseGraph() {
  return String(process.env.META_GRAPH_BASE_URL || "https://graph.facebook.com")
    .trim()
    .replace(/\/$/, "");
}

function chaveCriptografia() {
  const segredo =
    config().encryptionKey;

  if (!segredo) {
    throw new Error(
      "A chave de proteção dos tokens não está configurada no servidor.",
    );
  }

  return crypto
    .createHash("sha256")
    .update(segredo)
    .digest();
}

function criptografarToken(token) {
  const iv =
    crypto.randomBytes(12);

  const cipher =
    crypto.createCipheriv(
      "aes-256-gcm",
      chaveCriptografia(),
      iv,
    );

  const criptografado =
    Buffer.concat([
      cipher.update(
        token,
        "utf8",
      ),
      cipher.final(),
    ]);

  const tag =
    cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    criptografado.toString("base64url"),
  ].join(".");
}

function descriptografarToken(valor) {
  if (!valor) {
    throw new Error(
      "A integração com a Meta ainda não tem token. Conecte a conta de anúncios.",
    );
  }

  const [
    versao,
    ivTexto,
    tagTexto,
    dadosTexto,
  ] = valor.split(".");

  if (
    versao !== "v1" ||
    !ivTexto ||
    !tagTexto ||
    !dadosTexto
  ) {
    throw new Error(
      "Formato do token Meta inválido.",
    );
  }

  const decipher =
    crypto.createDecipheriv(
      "aes-256-gcm",
      chaveCriptografia(),
      Buffer.from(
        ivTexto,
        "base64url",
      ),
    );

  decipher.setAuthTag(
    Buffer.from(
      tagTexto,
      "base64url",
    ),
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(
        dadosTexto,
        "base64url",
      ),
    ),
    decipher.final(),
  ]).toString("utf8");
}

function criarState(usuarioId) {
  const c = config();

  if (!c.stateSecret) {
    throw new Error(
      "META_OAUTH_STATE_SECRET não configurado no servidor.",
    );
  }

  const payload = {
    usuarioId,
    exp:
      Date.now() +
      10 * 60 * 1000,
    nonce:
      crypto
        .randomBytes(16)
        .toString("hex"),
  };

  const conteudo =
    Buffer
      .from(
        JSON.stringify(payload),
      )
      .toString("base64url");

  const assinatura =
    crypto
      .createHmac(
        "sha256",
        c.stateSecret,
      )
      .update(conteudo)
      .digest("base64url");

  return `${conteudo}.${assinatura}`;
}

function validarState(
  state,
  usuarioId,
) {
  const c = config();

  const partes =
    String(
      state ||
      "",
    ).split(".");

  if (partes.length !== 2) {
    throw new Error(
      "State OAuth inválido.",
    );
  }

  const [
    conteudo,
    assinatura,
  ] = partes;

  const esperado =
    crypto
      .createHmac(
        "sha256",
        c.stateSecret,
      )
      .update(conteudo)
      .digest("base64url");

  const a =
    Buffer.from(
      assinatura,
      "utf8",
    );

  const b =
    Buffer.from(
      esperado,
      "utf8",
    );

  if (
    a.length !== b.length ||
    !crypto.timingSafeEqual(
      a,
      b,
    )
  ) {
    throw new Error(
      "Assinatura OAuth inválida.",
    );
  }

  const payload =
    JSON.parse(
      Buffer
        .from(
          conteudo,
          "base64url",
        )
        .toString("utf8"),
    );

  if (
    payload.usuarioId !==
    usuarioId
  ) {
    throw new Error(
      "Usuário OAuth divergente.",
    );
  }

  if (
    !payload.exp ||
    payload.exp <
      Date.now()
  ) {
    throw new Error(
      "Autorização da Meta expirada. Tente conectar de novo.",
    );
  }

  return payload;
}

async function respostaJson(response) {
  const texto =
    await response.text();

  let dados = null;

  try {
    dados =
      texto
        ? JSON.parse(texto)
        : {};
  } catch {
    dados = {
      raw: texto,
    };
  }

  if (!response.ok) {
    const mensagem =
      dados?.error?.message ||
      dados?.error_description ||
      "Erro na comunicação com a Meta.";
    const codigo = dados?.error?.code;

    if (codigo === 190) {
      throw new Error(
        "Token da Meta expirado ou inválido. Gere um novo token de usuário de sistema na Meta e reconecte a conta de anúncios.",
      );
    }
    if (codigo === 100 || codigo === 803 || codigo === 33) {
      throw new Error(
        "A Meta não encontrou essa conta de anúncios. Confira se o ID está certo (só números, sem o act_) e se é a conta da clínica.",
      );
    }
    if (codigo === 200 || codigo === 10 || codigo === 294) {
      throw new Error(
        "Sem permissão na conta de anúncios da Meta. Confira se o usuário de sistema tem acesso à conta e às permissões ads_read e leads_retrieval.",
      );
    }

    throw new Error(
      `A Meta recusou a conexão: ${mensagem}`,
    );
  }

  return dados;
}

async function graphGet(
  caminho,
  token,
  parametros = {},
) {
  const c = config();

  const url =
    new URL(
      `${baseGraph()}/${c.version}/${caminho}`,
    );

  for (
    const [chave, valor]
    of Object.entries(
      parametros,
    )
  ) {
    if (
      valor !== null &&
      valor !== undefined
    ) {
      url.searchParams.set(
        chave,
        String(valor),
      );
    }
  }

  const response =
    await fetch(
      url,
      {
        headers: {
          Authorization:
            `Bearer ${token}`,
        },
      },
    );

  return respostaJson(
    response,
  );
}

export async function obterStatusMeta() {
  const integracao =
    await prisma
      .marketingMetaIntegracao
      .findUnique({
        where: {
          id: "principal",
        },
        select: {
          id: true,
          businessId: true,
          adAccountId: true,
          pageId: true,
          instagramAccountId: true,
          nomeConta: true,
          moeda: true,
          timezone: true,
          status: true,
          apiVersion: true,
          scopes: true,
          tokenExpiraEm: true,
          ultimaSincronizacao: true,
          ultimoErro: true,
          createdAt: true,
          updatedAt: true,
          tokenCriptografado: true,
        },
      });

  return {
    configurado:
      configurado(),

    requisitos:
      requisitosMeta(),

    conectado:
      Boolean(
        integracao
          ?.tokenCriptografado &&
        integracao
          ?.adAccountId,
      ),

    autorizado:
      Boolean(
        integracao
          ?.tokenCriptografado,
      ),

    integracao:
      integracao
        ? {
            id:
              integracao.id,

            businessId:
              integracao.businessId,

            adAccountId:
              integracao.adAccountId,

            pageId:
              integracao.pageId,

            instagramAccountId:
              integracao.instagramAccountId,

            nomeConta:
              integracao.nomeConta,

            moeda:
              integracao.moeda,

            timezone:
              integracao.timezone,

            status:
              integracao.status,

            apiVersion:
              integracao.apiVersion,

            scopes:
              integracao.scopes,

            tokenExpiraEm:
              integracao.tokenExpiraEm,

            ultimaSincronizacao:
              integracao.ultimaSincronizacao,

            ultimoErro:
              integracao.ultimoErro,

            updatedAt:
              integracao.updatedAt,
          }
        : null,
  };
}

export function criarUrlAutorizacaoMeta(
  usuarioId,
) {
  if (!configurado()) {
    throw new Error(
      "A integração com a Meta ainda não foi configurada no servidor.",
    );
  }

  const c =
    config();

  const state =
    criarState(
      usuarioId,
    );

  const url =
    new URL(
      `https://www.facebook.com/${c.version}/dialog/oauth`,
    );

  url.searchParams.set(
    "client_id",
    c.appId,
  );

  url.searchParams.set(
    "redirect_uri",
    c.redirectUri,
  );

  url.searchParams.set(
    "state",
    state,
  );

  url.searchParams.set(
    "response_type",
    "code",
  );

  url.searchParams.set(
    "config_id",
    c.loginConfigId,
  );

  url.searchParams.set(
    "override_default_response_type",
    "true",
  );

  return {
    url:
      url.toString(),

    expiresInSeconds:
      600,
  };
}

async function trocarCodigoPorToken(
  code,
) {
  const c =
    config();

  const url =
    new URL(
      `https://graph.facebook.com/${c.version}/oauth/access_token`,
    );

  url.searchParams.set(
    "client_id",
    c.appId,
  );

  url.searchParams.set(
    "client_secret",
    c.appSecret,
  );

  url.searchParams.set(
    "redirect_uri",
    c.redirectUri,
  );

  url.searchParams.set(
    "code",
    code,
  );

  const response =
    await fetch(url);

  return respostaJson(
    response,
  );
}

async function trocarPorTokenLongo(
  tokenCurto,
) {
  const c =
    config();

  const url =
    new URL(
      `https://graph.facebook.com/${c.version}/oauth/access_token`,
    );

  url.searchParams.set(
    "grant_type",
    "fb_exchange_token",
  );

  url.searchParams.set(
    "client_id",
    c.appId,
  );

  url.searchParams.set(
    "client_secret",
    c.appSecret,
  );

  url.searchParams.set(
    "fb_exchange_token",
    tokenCurto,
  );

  const response =
    await fetch(url);

  return respostaJson(
    response,
  );
}

async function listarContasComToken(
  token,
) {
  const resposta =
    await graphGet(
      "me/adaccounts",
      token,
      {
        fields:
          "id,account_id,name,currency,timezone_name,account_status",
        limit:
          100,
      },
    );

  return Array.isArray(
    resposta.data,
  )
    ? resposta.data
    : [];
}

export async function concluirOAuthMeta({
  code,
  state,
  usuarioId,
}) {
  if (!configurado()) {
    throw new Error(
      "A integração com a Meta ainda não foi configurada.",
    );
  }

  validarState(
    state,
    usuarioId,
  );

  if (!code) {
    throw new Error(
      "Código OAuth não informado.",
    );
  }

  const curto =
    await trocarCodigoPorToken(
      code,
    );

  if (!curto.access_token) {
    throw new Error(
      "A Meta não retornou o token de acesso.",
    );
  }

  const longo =
    await trocarPorTokenLongo(
      curto.access_token,
    );

  const token =
    longo.access_token ||
    curto.access_token;

  const me =
    await graphGet(
      "me",
      token,
      {
        fields:
          "id,name",
      },
    );

  const permissoesResposta =
    await graphGet(
      "me/permissions",
      token,
    );

  const scopes =
    Array.isArray(
      permissoesResposta.data,
    )
      ? permissoesResposta.data
          .filter(
            (item) =>
              item.status ===
              "granted",
          )
          .map(
            (item) =>
              item.permission,
          )
      : [];

  const contas =
    await listarContasComToken(
      token,
    );

  const contaUnica =
    contas.length === 1
      ? contas[0]
      : null;

  const expiraEm =
    longo.expires_in
      ? new Date(
          Date.now() +
          Number(
            longo.expires_in,
          ) *
            1000,
        )
      : null;

  await prisma
    .marketingMetaIntegracao
    .upsert({
      where: {
        id: "principal",
      },

      create: {
        id:
          "principal",

        metaUserId:
          me.id ||
          null,

        businessId:
          null,

        adAccountId:
          contaUnica
            ?.id ||
          null,

        nomeConta:
          contaUnica
            ?.name ||
          null,

        moeda:
          contaUnica
            ?.currency ||
          null,

        timezone:
          contaUnica
            ?.timezone_name ||
          null,

        status:
          contaUnica
            ? "CONECTADO"
            : contas.length > 0
              ? "AUTORIZADO"
              : "SEM_CONTA",

        apiVersion:
          config().version,

        scopes,

        tokenCriptografado:
          criptografarToken(
            token,
          ),

        tokenExpiraEm:
          expiraEm,

        ultimoErro:
          null,
      },

      update: {
        metaUserId:
          me.id ||
          null,

        businessId:
          null,

        adAccountId:
          contaUnica
            ?.id ||
          null,

        nomeConta:
          contaUnica
            ?.name ||
          null,

        moeda:
          contaUnica
            ?.currency ||
          null,

        timezone:
          contaUnica
            ?.timezone_name ||
          null,

        status:
          contaUnica
            ? "CONECTADO"
            : contas.length > 0
              ? "AUTORIZADO"
              : "SEM_CONTA",

        apiVersion:
          config().version,

        scopes,

        tokenCriptografado:
          criptografarToken(
            token,
          ),

        tokenExpiraEm:
          expiraEm,

        ultimoErro:
          null,
      },
    });

  return {
    usuarioMeta: {
      id:
        me.id,
      nome:
        me.name,
    },

    contas:
      contas.map(
        (conta) => ({
          id:
            conta.id,

          accountId:
            conta.account_id,

          nome:
            conta.name,

          moeda:
            conta.currency,

          timezone:
            conta.timezone_name,

          status:
            conta.account_status,

          business:
            conta.business ||
            null,
        }),
      ),

    selecionadaAutomaticamente:
      Boolean(
        contaUnica,
      ),
  };
}

async function obterTokenSalvo() {
  const integracao =
    await prisma
      .marketingMetaIntegracao
      .findUnique({
        where: {
          id:
            "principal",
        },
      });

  if (
    !integracao
      ?.tokenCriptografado
  ) {
    throw new Error(
      "A Meta ainda não foi autorizada.",
    );
  }

  return {
    integracao,
    token:
      descriptografarToken(
        integracao
          .tokenCriptografado,
      ),
  };
}

export async function listarContasMeta() {
  const {
    token,
  } =
    await obterTokenSalvo();

  return listarContasComToken(
    token,
  );
}

export async function selecionarContaMeta(
  adAccountId,
) {
  const {
    token,
  } =
    await obterTokenSalvo();

  const contas =
    await listarContasComToken(
      token,
    );

  const normalizado =
    String(
      adAccountId ||
      "",
    ).startsWith("act_")
      ? String(
          adAccountId,
        )
      : `act_${String(
          adAccountId ||
          "",
        )}`;

  const conta =
    contas.find(
      (item) =>
        item.id ===
        normalizado,
    );

  if (!conta) {
    throw new Error(
      "Conta de anúncios não encontrada ou sem permissão. Confira o ID e o acesso do usuário de sistema.",
    );
  }

  const atualizada =
    await prisma
      .marketingMetaIntegracao
      .update({
        where: {
          id:
            "principal",
        },

        data: {
          adAccountId:
            conta.id,

          businessId:
            null,

          nomeConta:
            conta.name ||
            null,

          moeda:
            conta.currency ||
            null,

          timezone:
            conta.timezone_name ||
            null,

          status:
            "CONECTADO",

          ultimoErro:
            null,
        },

        select: {
          adAccountId:
            true,
          businessId:
            true,
          nomeConta:
            true,
          moeda:
            true,
          timezone:
            true,
          status:
            true,
        },
      });

  return atualizada;
}

// Conexão por token de usuário de sistema (caminho sem OAuth/review):
// a clínica cola na tela o ID da conta de anúncios e o token gerado no
// Gerenciador de Negócios da Meta. Validamos na Graph API, guardamos o
// token CRIPTOGRAFADO (AES-256-GCM, mesma chave do WhatsApp) no banco
// da clínica e nunca devolvemos o token em resposta/log.
// Validação de formato ANTES de salvar (e antes de chamar a Meta):
// ID da conta só números (aceita colar com act_), token sem espaços e
// com tamanho plausível. Erro aqui é de preenchimento, com a correção
// na própria mensagem.
export function validarFormatoConexaoMeta({ adAccountId, token } = {}) {
  const contaId = String(adAccountId || "").trim().replace(/^act_/, "");
  const tokenLimpo = String(token || "").trim();
  if (!contaId) {
    throw new Error("Informe o ID da conta de anúncios da Meta.");
  }
  if (!/^\d+$/.test(contaId)) {
    throw new Error(
      "O ID da conta de anúncios deve ter só números (ex.: 123456789012345). Não cole o nome da conta nem o ID do Gerenciador de Negócios.",
    );
  }
  if (contaId.length < 5 || contaId.length > 20) {
    throw new Error(
      "Esse ID não parece ser de uma conta de anúncios da Meta: confira se copiou o número completo, sem faltar dígito.",
    );
  }
  if (!tokenLimpo) {
    throw new Error("Cole o token de usuário de sistema gerado na Meta.");
  }
  if (/\s/.test(tokenLimpo)) {
    throw new Error(
      "O token colado tem espaços no meio: copie de novo, inteiro, sem quebrar a linha.",
    );
  }
  if (tokenLimpo.length < 20) {
    throw new Error(
      "Esse token está curto demais para ser da Meta: gere um novo token de usuário de sistema e cole inteiro.",
    );
  }
  return { contaId, tokenLimpo };
}

// Teste de conexão: valida formato e pergunta à Meta quem é a conta,
// SEM salvar nada (o token não é guardado nem registrado). É o passo
// "testar" do checklist antes do "conectar".
export async function testarConexaoMeta({ adAccountId, token } = {}) {
  const { contaId, tokenLimpo } = validarFormatoConexaoMeta({
    adAccountId,
    token,
  });
  let conta;
  try {
    conta = await graphGet(`act_${contaId}`, tokenLimpo, {
      fields: "id,name,currency,timezone_name,account_status",
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        "Não foi possível falar com a Meta agora (rede). Tente de novo em alguns minutos; nada foi salvo.",
      );
    }
    throw error;
  }
  return {
    ok: true,
    conta: {
      adAccountId: conta.id || `act_${contaId}`,
      nomeConta: conta.name || null,
      moeda: conta.currency || null,
      timezone: conta.timezone_name || null,
    },
  };
}

export async function conectarMetaComToken({ adAccountId, token } = {}) {
  const requisitos = requisitosMeta();
  if (!requisitos.tokenSistemaDisponivel) {
    throw new Error(
      "META_TOKEN_ENCRYPTION_KEY não configurada no servidor: sem ela o token da Meta não pode ser guardado com segurança.",
    );
  }
  const { contaId, tokenLimpo } = validarFormatoConexaoMeta({
    adAccountId,
    token,
  });

  const conta = await graphGet(`act_${contaId}`, tokenLimpo, {
    fields: "id,name,currency,timezone_name,account_status",
  });

  const dados = {
    adAccountId: conta.id || `act_${contaId}`,
    nomeConta: conta.name || null,
    moeda: conta.currency || null,
    timezone: conta.timezone_name || null,
    status: "CONECTADO",
    scopes: ["ads_read", "leads_retrieval"],
    tokenCriptografado: criptografarToken(tokenLimpo),
    tokenExpiraEm: null,
    ultimoErro: null,
  };

  const integracao = await prisma.marketingMetaIntegracao.upsert({
    where: { id: "principal" },
    update: dados,
    create: { id: "principal", ...dados },
    select: {
      adAccountId: true,
      nomeConta: true,
      moeda: true,
      timezone: true,
      status: true,
      scopes: true,
    },
  });

  return { integracao };
}

export async function desconectarMeta() {
  return prisma
    .marketingMetaIntegracao
    .update({
      where: {
        id:
          "principal",
      },

      data: {
        metaUserId:
          null,

        businessId:
          null,

        adAccountId:
          null,

        pageId:
          null,

        instagramAccountId:
          null,

        nomeConta:
          null,

        moeda:
          null,

        timezone:
          null,

        status:
          "DESCONECTADO",

        scopes:
          [],

        tokenCriptografado:
          null,

        tokenExpiraEm:
          null,

        ultimaSincronizacao:
          null,

        ultimoErro:
          null,
      },
    });
}


// ============================================================
// SINCRONIZACAO META ADS
// ============================================================

function dataMeta(valor) {
  if (!valor) {
    return null;
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return null;
  }

  return data;
}

function dataMetaDia(valor) {
  if (!valor) {
    return null;
  }

  const data =
    new Date(
      `${valor}T00:00:00.000Z`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return null;
  }

  return data;
}

function numeroMeta(valor) {
  const numero =
    Number(
      valor ??
      0,
    );

  return Number.isFinite(
    numero,
  )
    ? numero
    : 0;
}

function inteiroMeta(valor) {
  return Math.round(
    numeroMeta(
      valor,
    ),
  );
}

function valorAcao(
  acoes,
  filtro,
) {
  if (
    !Array.isArray(
      acoes,
    )
  ) {
    return 0;
  }

  return acoes.reduce(
    (
      total,
      item,
    ) => {
      const tipo =
        String(
          item?.action_type ||
          "",
        );

      if (
        !filtro(
          tipo,
        )
      ) {
        return total;
      }

      return (
        total +
        numeroMeta(
          item?.value,
        )
      );
    },
    0,
  );
}

function metricasAcoes(
  acoes,
) {
  const leadsDiretos =
    valorAcao(
      acoes,
      (tipo) =>
        tipo === "lead" ||
        tipo ===
          "onsite_conversion.lead_grouped" ||
        tipo.endsWith(
          "_lead",
        ) ||
        tipo.includes(
          ".lead",
        ),
    );

  const mensagens =
    valorAcao(
      acoes,
      (tipo) =>
        tipo.includes(
          "messaging_conversation_started",
        ),
    );

  const visualizacoesPagina =
    valorAcao(
      acoes,
      (tipo) =>
        tipo ===
          "landing_page_view",
    );

  return {
    leads:
      Math.round(
        leadsDiretos > 0
          ? leadsDiretos
          : mensagens,
      ),

    mensagens:
      Math.round(
        mensagens,
      ),

    visualizacoesPagina:
      Math.round(
        visualizacoesPagina,
      ),
  };
}

async function listarTudoMeta(
  caminho,
  token,
  parametros = {},
) {
  let resposta =
    await graphGet(
      caminho,
      token,
      parametros,
    );

  const dados = [
    ...(
      Array.isArray(
        resposta?.data,
      )
        ? resposta.data
        : []
    ),
  ];

  while (
    resposta
      ?.paging
      ?.next
  ) {
    const proxima =
      await fetch(
        resposta
          .paging
          .next,
        {
          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        },
      );

    resposta =
      await respostaJson(
        proxima,
      );

    if (
      Array.isArray(
        resposta?.data,
      )
    ) {
      dados.push(
        ...resposta.data,
      );
    }
  }

  return dados;
}

export async function sincronizarMeta() {
  const {
    integracao,
    token,
  } =
    await obterTokenSalvo();

  if (
    !integracao
      ?.adAccountId
  ) {
    throw new Error(
      "Conta de anúncios da Meta ainda não selecionada.",
    );
  }

  const sincronizacao =
    await prisma
      .marketingSincronizacao
      .create({
        data: {
          integracaoId:
            "principal",

          tipo:
            "META_ADS_90_DIAS",

          status:
            "EXECUTANDO",
        },
      });

  try {
    const conta =
      integracao
        .adAccountId;

    // ========================================================
    // CAMPANHAS
    // ========================================================

    const campanhasMeta =
      await listarTudoMeta(
        `${conta}/campaigns`,
        token,
        {
          fields:
            "id,name,objective,status,effective_status,buying_type,start_time,stop_time,created_time,updated_time",

          limit:
            100,
        },
      );

    const campanhasPorMetaId =
      new Map();

    for (
      const item
      of campanhasMeta
    ) {
      const campanha =
        await prisma
          .marketingCampanha
          .upsert({
            where: {
              metaId:
                item.id,
            },

            create: {
              integracaoId:
                "principal",

              metaId:
                item.id,

              nome:
                item.name ||
                `Campanha ${item.id}`,

              objetivo:
                item.objective ||
                null,

              status:
                item.status ||
                null,

              statusEfetivo:
                item.effective_status ||
                null,

              tipoCompra:
                item.buying_type ||
                null,

              inicioMeta:
                dataMeta(
                  item.start_time,
                ),

              fimMeta:
                dataMeta(
                  item.stop_time,
                ),

              criadoMetaEm:
                dataMeta(
                  item.created_time,
                ),

              atualizadoMetaEm:
                dataMeta(
                  item.updated_time,
                ),
            },

            update: {
              nome:
                item.name ||
                `Campanha ${item.id}`,

              objetivo:
                item.objective ||
                null,

              status:
                item.status ||
                null,

              statusEfetivo:
                item.effective_status ||
                null,

              tipoCompra:
                item.buying_type ||
                null,

              inicioMeta:
                dataMeta(
                  item.start_time,
                ),

              fimMeta:
                dataMeta(
                  item.stop_time,
                ),

              criadoMetaEm:
                dataMeta(
                  item.created_time,
                ),

              atualizadoMetaEm:
                dataMeta(
                  item.updated_time,
                ),
            },
          });

      campanhasPorMetaId.set(
        item.id,
        campanha,
      );
    }

    // ========================================================
    // CONJUNTOS
    // ========================================================

    const conjuntosMeta =
      await listarTudoMeta(
        `${conta}/adsets`,
        token,
        {
          fields:
            "id,campaign_id,name,status,effective_status,optimization_goal,billing_event,bid_strategy,start_time,end_time,created_time,updated_time",

          limit:
            100,
        },
      );

    const conjuntosPorMetaId =
      new Map();

    for (
      const item
      of conjuntosMeta
    ) {
      const campanha =
        campanhasPorMetaId.get(
          item.campaign_id,
        ) ||
        await prisma
          .marketingCampanha
          .findUnique({
            where: {
              metaId:
                item.campaign_id,
            },
          });

      if (!campanha) {
        continue;
      }

      const conjunto =
        await prisma
          .marketingConjuntoAnuncio
          .upsert({
            where: {
              metaId:
                item.id,
            },

            create: {
              integracaoId:
                "principal",

              campanhaId:
                campanha.id,

              metaId:
                item.id,

              nome:
                item.name ||
                `Conjunto ${item.id}`,

              status:
                item.status ||
                null,

              statusEfetivo:
                item.effective_status ||
                null,

              objetivoOtimizacao:
                item.optimization_goal ||
                null,

              eventoCobranca:
                item.billing_event ||
                null,

              estrategiaLance:
                item.bid_strategy ||
                null,

              inicioMeta:
                dataMeta(
                  item.start_time,
                ),

              fimMeta:
                dataMeta(
                  item.end_time,
                ),

              criadoMetaEm:
                dataMeta(
                  item.created_time,
                ),

              atualizadoMetaEm:
                dataMeta(
                  item.updated_time,
                ),
            },

            update: {
              campanhaId:
                campanha.id,

              nome:
                item.name ||
                `Conjunto ${item.id}`,

              status:
                item.status ||
                null,

              statusEfetivo:
                item.effective_status ||
                null,

              objetivoOtimizacao:
                item.optimization_goal ||
                null,

              eventoCobranca:
                item.billing_event ||
                null,

              estrategiaLance:
                item.bid_strategy ||
                null,

              inicioMeta:
                dataMeta(
                  item.start_time,
                ),

              fimMeta:
                dataMeta(
                  item.end_time,
                ),

              criadoMetaEm:
                dataMeta(
                  item.created_time,
                ),

              atualizadoMetaEm:
                dataMeta(
                  item.updated_time,
                ),
            },
          });

      conjuntosPorMetaId.set(
        item.id,
        conjunto,
      );
    }

    // ========================================================
    // ANUNCIOS
    // ========================================================

    const anunciosMeta =
      await listarTudoMeta(
        `${conta}/ads`,
        token,
        {
          fields:
            "id,campaign_id,adset_id,name,status,effective_status,created_time,updated_time",

          limit:
            100,
        },
      );

    for (
      const item
      of anunciosMeta
    ) {
      const campanha =
        campanhasPorMetaId.get(
          item.campaign_id,
        ) ||
        await prisma
          .marketingCampanha
          .findUnique({
            where: {
              metaId:
                item.campaign_id,
            },
          });

      const conjunto =
        conjuntosPorMetaId.get(
          item.adset_id,
        ) ||
        await prisma
          .marketingConjuntoAnuncio
          .findUnique({
            where: {
              metaId:
                item.adset_id,
            },
          });

      if (
        !campanha ||
        !conjunto
      ) {
        continue;
      }

      await prisma
        .marketingAnuncio
        .upsert({
          where: {
            metaId:
              item.id,
          },

          create: {
            integracaoId:
              "principal",

            campanhaId:
              campanha.id,

            conjuntoId:
              conjunto.id,

            metaId:
              item.id,

            nome:
              item.name ||
              `Anuncio ${item.id}`,

            status:
              item.status ||
              null,

            statusEfetivo:
              item.effective_status ||
              null,

            criadoMetaEm:
              dataMeta(
                item.created_time,
              ),

            atualizadoMetaEm:
              dataMeta(
                item.updated_time,
              ),
          },

          update: {
            campanhaId:
              campanha.id,

            conjuntoId:
              conjunto.id,

            nome:
              item.name ||
              `Anuncio ${item.id}`,

            status:
              item.status ||
              null,

            statusEfetivo:
              item.effective_status ||
              null,

            criadoMetaEm:
              dataMeta(
                item.created_time,
              ),

            atualizadoMetaEm:
              dataMeta(
                item.updated_time,
              ),
          },
        });
    }

    // ========================================================
    // INSIGHTS - ULTIMOS 30 DIAS - NIVEL ANUNCIO
    // ========================================================

    const hoje =
      new Date();

    const inicio =
      new Date();

    inicio.setUTCDate(
      inicio.getUTCDate() -
      89,
    );

    const desde =
      inicio
        .toISOString()
        .slice(
          0,
          10,
        );

    const ate =
      hoje
        .toISOString()
        .slice(
          0,
          10,
        );

    const insightsMeta =
      await listarTudoMeta(
        `${conta}/insights`,
        token,
        {
          level:
            "ad",

          time_increment:
            1,

          time_range:
            JSON.stringify({
              since:
                desde,
              until:
                ate,
            }),

          fields:
            "ad_id,campaign_id,adset_id,date_start,date_stop,spend,impressions,reach,clicks,frequency,ctr,cpc,cpm,actions",

          limit:
            100,
        },
      );

    for (
      const item
      of insightsMeta
    ) {
      if (
        !item.ad_id ||
        !item.date_start
      ) {
        continue;
      }

      const metricas =
        metricasAcoes(
          item.actions,
        );

      const chaveUnica =
        [
          conta,
          "ad",
          item.ad_id,
          item.date_start,
        ].join(":");

      await prisma
        .marketingInsight
        .upsert({
          where: {
            chaveUnica,
          },

          create: {
            integracaoId:
              "principal",

            chaveUnica,

            nivel:
              "AD",

            objetoMetaId:
              item.ad_id,

            data:
              dataMetaDia(
                item.date_start,
              ),

            hora:
              null,

            investimento:
              numeroMeta(
                item.spend,
              ),

            impressoes:
              BigInt(
                inteiroMeta(
                  item.impressions,
                ),
              ),

            alcance:
              BigInt(
                inteiroMeta(
                  item.reach,
                ),
              ),

            cliques:
              BigInt(
                inteiroMeta(
                  item.clicks,
                ),
              ),

            frequencia:
              numeroMeta(
                item.frequency,
              ),

            ctr:
              numeroMeta(
                item.ctr,
              ),

            cpc:
              numeroMeta(
                item.cpc,
              ),

            cpm:
              numeroMeta(
                item.cpm,
              ),

            leads:
              metricas.leads,

            mensagens:
              metricas.mensagens,

            visualizacoesPagina:
              metricas
                .visualizacoesPagina,

            acoes:
              item.actions ||
              null,
          },

          update: {
            investimento:
              numeroMeta(
                item.spend,
              ),

            impressoes:
              BigInt(
                inteiroMeta(
                  item.impressions,
                ),
              ),

            alcance:
              BigInt(
                inteiroMeta(
                  item.reach,
                ),
              ),

            cliques:
              BigInt(
                inteiroMeta(
                  item.clicks,
                ),
              ),

            frequencia:
              numeroMeta(
                item.frequency,
              ),

            ctr:
              numeroMeta(
                item.ctr,
              ),

            cpc:
              numeroMeta(
                item.cpc,
              ),

            cpm:
              numeroMeta(
                item.cpm,
              ),

            leads:
              metricas.leads,

            mensagens:
              metricas.mensagens,

            visualizacoesPagina:
              metricas
                .visualizacoesPagina,

            acoes:
              item.actions ||
              null,
          },
        });
    }

    const finalizadoEm =
      new Date();

    const totalLidos =
      campanhasMeta.length +
      conjuntosMeta.length +
      anunciosMeta.length +
      insightsMeta.length;

    await prisma
      .marketingSincronizacao
      .update({
        where: {
          id:
            sincronizacao.id,
        },

        data: {
          status:
            "SUCESSO",

          finalizadoEm,

          registrosLidos:
            totalLidos,

          registrosGravados:
            totalLidos,

          detalhes: {
            campanhas:
              campanhasMeta.length,

            conjuntos:
              conjuntosMeta.length,

            anuncios:
              anunciosMeta.length,

            insights:
              insightsMeta.length,

            periodo: {
              desde,
              ate,
            },
          },
        },
      });

    await prisma
      .marketingMetaIntegracao
      .update({
        where: {
          id:
            "principal",
        },

        data: {
          status:
            "CONECTADO",

          ultimaSincronizacao:
            finalizadoEm,

          ultimoErro:
            null,
        },
      });

    return {
      sucesso:
        true,

      periodo: {
        desde,
        ate,
      },

      campanhas:
        campanhasMeta.length,

      conjuntos:
        conjuntosMeta.length,

      anuncios:
        anunciosMeta.length,

      insights:
        insightsMeta.length,
    };
  } catch (error) {
    const mensagem =
      error?.message ||
      String(error);

    await prisma
      .marketingSincronizacao
      .update({
        where: {
          id:
            sincronizacao.id,
        },

        data: {
          status:
            "ERRO",

          finalizadoEm:
            new Date(),

          erro:
            mensagem,
        },
      })
      .catch(
        () => {},
      );

    await prisma
      .marketingMetaIntegracao
      .update({
        where: {
          id:
            "principal",
        },

        data: {
          ultimoErro:
            mensagem,
        },
      })
      .catch(
        () => {},
      );

    throw error;
  }
}

