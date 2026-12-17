import crypto from "crypto";

import prisma from "../lib/prisma.js";

import {
  ATRIBUICAO_DIAS,
  ERROS_MARKETING,
  ErroMarketing,
  normalizarErroMarketing,
  permissoesMarketingUsuario,
} from "./marketing-comum.service.js";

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
    throw ERROS_MARKETING.chaveCriptografiaAusente();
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
    throw ERROS_MARKETING.naoConectado();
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
    throw ERROS_MARKETING.tokenIlegivel();
  }

  try {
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
  } catch (error) {
    if (error instanceof ErroMarketing) throw error;
    // Chave trocada, token corrompido ou formato antigo: a clínica só
    // precisa saber que o token salvo não lê e que reconectar resolve.
    throw ERROS_MARKETING.tokenIlegivel();
  }
}

// O token salvo lê? Só descriptografa localmente, sem chamar a Meta:
// é o que permite mostrar ERRO_DESCRIPTOGRAFIA no status/configuração
// sem precisar sincronizar (e sem apagar nada).
function tokenSalvoLegivel(integracao) {
  if (!integracao?.tokenCriptografado) return false;
  try {
    descriptografarToken(integracao.tokenCriptografado);
    return true;
  } catch {
    return false;
  }
}

// Estado da conexão para a tela, derivado do que está salvo:
// - sem token ou sem conta: DESCONECTADO
// - token salvo que não descriptografa: ERRO_DESCRIPTOGRAFIA
// - token recusado pela Meta na última sincronização: ERRO_TOKEN
// - resto com token legível e conta: CONECTADO
export function estadoConexaoMeta(integracao) {
  if (!integracao?.tokenCriptografado || !integracao?.adAccountId) {
    return "DESCONECTADO";
  }
  if (!tokenSalvoLegivel(integracao)) {
    return "ERRO_DESCRIPTOGRAFIA";
  }
  if (integracao.status === "ERRO_TOKEN") {
    return "ERRO_TOKEN";
  }
  return "CONECTADO";
}

// ultimoErro é guardado como JSON {codigo,mensagem,acao,quando} na
// coluna de texto existente (sem migration). Registro antigo em texto
// cru (inclusive inglês da Meta) nunca volta para a tela: vira aviso
// genérico pt-BR.
function serializarUltimoErro(erro, quando = new Date()) {
  return JSON.stringify(normalizarErroMarketing(erro).paraRegistro(quando));
}

function interpretarUltimoErro(integracao, estado) {
  if (estado === "ERRO_DESCRIPTOGRAFIA") {
    return ERROS_MARKETING.tokenIlegivel().paraRegistro(
      integracao?.updatedAt || new Date(),
    );
  }

  const bruto = integracao?.ultimoErro;
  if (!bruto) return null;

  try {
    const dados = JSON.parse(bruto);
    if (dados?.codigo && dados?.mensagem && dados?.acao) {
      return {
        codigo: String(dados.codigo),
        mensagem: String(dados.mensagem),
        acao: String(dados.acao),
        quando: dados.quando || null,
      };
    }
  } catch {
    // texto legado: cai no aviso genérico abaixo
  }

  return {
    codigo: "ERRO_ANTERIOR",
    mensagem: "A última sincronização com a Meta falhou.",
    acao: "Sincronize de novo; se repetir, reconecte a conta de anúncios.",
    quando: integracao?.updatedAt
      ? new Date(integracao.updatedAt).toISOString()
      : null,
  };
}

function criarState(usuarioId) {
  const c = config();

  if (!c.stateSecret) {
    throw ERROS_MARKETING.oauthNaoConfigurado();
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
    throw ERROS_MARKETING.oauthInvalido();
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
    throw ERROS_MARKETING.oauthInvalido();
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
    throw ERROS_MARKETING.oauthInvalido();
  }

  if (
    !payload.exp ||
    payload.exp <
      Date.now()
  ) {
    throw ERROS_MARKETING.oauthInvalido();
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
    dados = {};
  }

  if (!response.ok) {
    // Só o código numérico da Meta é usado, para traduzir o erro.
    // A mensagem crua (em inglês) nunca vai para a tela nem para o log.
    const codigo = Number(dados?.error?.code || 0);

    if (codigo === 190) {
      throw ERROS_MARKETING.tokenInvalido();
    }
    if (codigo === 100 || codigo === 803 || codigo === 33) {
      throw ERROS_MARKETING.contaNaoEncontrada();
    }
    if (codigo === 200 || codigo === 10 || codigo === 294) {
      throw ERROS_MARKETING.semPermissaoMeta();
    }
    if ([4, 17, 32, 613].includes(codigo)) {
      throw ERROS_MARKETING.limiteMeta();
    }

    throw ERROS_MARKETING.metaRecusou();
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

  let response;
  try {
    response =
      await fetch(
        url,
        {
          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        },
      );
  } catch {
    throw ERROS_MARKETING.redeMeta();
  }

  return respostaJson(
    response,
  );
}

const SELECAO_INTEGRACAO = {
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
  // Lido só para testar a descriptografia no servidor; nunca devolvido.
  tokenCriptografado: true,
};

async function buscarIntegracao() {
  return prisma.marketingMetaIntegracao.findUnique({
    where: { id: "principal" },
    select: SELECAO_INTEGRACAO,
  });
}

export async function obterStatusMeta() {
  const integracao = await buscarIntegracao();
  const estado = estadoConexaoMeta(integracao);

  return {
    configurado: configurado(),
    requisitos: requisitosMeta(),
    estado,
    conectado: estado === "CONECTADO",
    autorizado: Boolean(integracao?.tokenCriptografado),
    integracao: integracao
      ? {
          id: integracao.id,
          businessId: integracao.businessId,
          adAccountId: integracao.adAccountId,
          pageId: integracao.pageId,
          instagramAccountId: integracao.instagramAccountId,
          nomeConta: integracao.nomeConta,
          moeda: integracao.moeda,
          timezone: integracao.timezone,
          status: integracao.status,
          estado,
          apiVersion: integracao.apiVersion,
          scopes: integracao.scopes,
          tokenExpiraEm: integracao.tokenExpiraEm,
          ultimaSincronizacao: integracao.ultimaSincronizacao,
          ultimoErro: interpretarUltimoErro(integracao, estado),
          updatedAt: integracao.updatedAt,
        }
      : null,
  };
}

// Painel de configuração do Marketing (contrato da primeira entrega).
// Não chama a Meta: o estado sai do que está salvo, inclusive
// ERRO_DESCRIPTOGRAFIA, detectável sem sincronizar.
export async function obterConfiguracaoMarketing(usuario) {
  const [integracao, sincronizacoes] = await Promise.all([
    buscarIntegracao(),
    prisma.marketingSincronizacao.findMany({
      where: { integracaoId: "principal" },
      orderBy: { iniciadoEm: "desc" },
      take: 10,
      select: {
        id: true,
        iniciadoEm: true,
        finalizadoEm: true,
        status: true,
        registrosGravados: true,
        erro: true,
      },
    }),
  ]);

  const estado = estadoConexaoMeta(integracao);

  return {
    conexao: {
      estado,
      conectado: estado === "CONECTADO",
      contaAnunciosId: integracao?.adAccountId || null,
      nomeConta: integracao?.nomeConta || null,
      moeda: integracao?.moeda || null,
      fuso: integracao?.timezone || null,
      paginaId: integracao?.pageId || null,
      instagramId: integracao?.instagramAccountId || null,
      ultimaSincronizacao: integracao?.ultimaSincronizacao || null,
      ultimoErro: interpretarUltimoErro(integracao, estado),
    },
    sincronizacoes: sincronizacoes.map((item) => ({
      id: item.id,
      inicio: item.iniciadoEm,
      fim: item.finalizadoEm,
      status: item.status,
      mensagem: mensagemSincronizacao(item),
      registros: item.registrosGravados,
    })),
    permissoesUsuario: permissoesMarketingUsuario(usuario),
    atribuicaoDias: ATRIBUICAO_DIAS,
  };
}

// Mensagem do histórico em pt-BR: sucesso e andamento são texto fixo;
// erro guardado em JSON entrega a mensagem traduzida; erro legado em
// texto cru nunca volta para a tela.
function mensagemSincronizacao(item) {
  if (item.status === "SUCESSO") return "Sincronização concluída.";
  if (item.status === "EXECUTANDO") return "Sincronização em andamento.";
  try {
    const dados = JSON.parse(item.erro || "");
    if (dados?.mensagem) return String(dados.mensagem);
  } catch {
    // registro antigo em texto cru: aviso genérico abaixo
  }
  return "A sincronização falhou.";
}

export function criarUrlAutorizacaoMeta(
  usuarioId,
) {
  if (!configurado()) {
    throw ERROS_MARKETING.oauthNaoConfigurado();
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
    throw ERROS_MARKETING.oauthNaoConfigurado();
  }

  validarState(
    state,
    usuarioId,
  );

  if (!code) {
    throw ERROS_MARKETING.oauthInvalido();
  }

  const curto =
    await trocarCodigoPorToken(
      code,
    );

  if (!curto.access_token) {
    throw ERROS_MARKETING.oauthInvalido();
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
    throw ERROS_MARKETING.naoConectado();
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
    throw ERROS_MARKETING.contaNaoEncontrada();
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
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "Informe o ID da conta de anúncios da Meta.",
      "Cole o ID numérico da conta de anúncios da clínica.",
    );
  }
  if (!/^\d+$/.test(contaId)) {
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "O ID da conta de anúncios deve ter só números (ex.: 123456789012345).",
      "Não cole o nome da conta nem o ID do Gerenciador de Negócios.",
    );
  }
  if (contaId.length < 5 || contaId.length > 20) {
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "Esse ID não parece ser de uma conta de anúncios da Meta.",
      "Confira se copiou o número completo, sem faltar dígito.",
    );
  }
  if (!tokenLimpo) {
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "Cole o token de usuário de sistema gerado na Meta.",
      "Gere o token no Gerenciador de Negócios, em Usuários do sistema.",
    );
  }
  if (/\s/.test(tokenLimpo)) {
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "O token colado tem espaços no meio.",
      "Copie de novo, inteiro, sem quebrar a linha.",
    );
  }
  if (tokenLimpo.length < 20) {
    throw ERROS_MARKETING.dadosConexaoInvalidos(
      "Esse token está curto demais para ser da Meta.",
      "Gere um novo token de usuário de sistema e cole inteiro.",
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
  const conta = await graphGet(`act_${contaId}`, tokenLimpo, {
    fields: "id,name,currency,timezone_name,account_status",
  });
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

// Conectar, reconectar e rotacionar são o mesmo caminho: valida na
// Meta e substitui o token criptografado. Histórico de sincronização,
// campanhas, insights e leads já gravados são preservados; página e
// Instagram salvos também. Se a validação falhar, o token anterior
// continua como estava (nada é substituído pela metade).
export async function conectarMetaComToken({ adAccountId, token } = {}) {
  const requisitos = requisitosMeta();
  if (!requisitos.tokenSistemaDisponivel) {
    throw ERROS_MARKETING.chaveCriptografiaAusente();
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

  return { sucesso: true, estado: "CONECTADO", conectado: true, integracao };
}

export async function desconectarMeta() {
  const integracao = await prisma.marketingMetaIntegracao.findUnique({
    where: { id: "principal" },
    select: { id: true },
  });

  if (!integracao) {
    return { sucesso: true, estado: "DESCONECTADO" };
  }

  await prisma.marketingMetaIntegracao.update({
    where: { id: "principal" },
    data: {
      status: "DESCONECTADO",
      scopes: [],
      tokenCriptografado: null,
      tokenExpiraEm: null,
      ultimoErro: null,
    },
  });

  return { sucesso: true, estado: "DESCONECTADO" };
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
    let proxima;
    try {
      proxima =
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
    } catch {
      throw ERROS_MARKETING.redeMeta();
    }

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
  const existente =
    await prisma.marketingMetaIntegracao.findUnique({
      where: { id: "principal" },
      select: { id: true },
    });

  if (!existente) {
    throw ERROS_MARKETING.naoConectado();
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
    const {
      integracao,
      token,
    } =
      await obterTokenSalvo();

    if (!integracao?.adAccountId) {
      throw ERROS_MARKETING.contaNaoSelecionada();
    }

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

          // Catálogo atual (fase 2): snapshot dos IDs que a Meta
          // devolveu nesta sincronização. O que está no banco e
          // fora daqui é histórico e não soma no filtro "atual".
          campanhasAtuaisMetaIds:
            campanhasMeta
              .map((item) => item.id)
              .filter(Boolean)
              .map(String),

          conjuntosAtuaisMetaIds:
            conjuntosMeta
              .map((item) => item.id)
              .filter(Boolean)
              .map(String),

          anunciosAtuaisMetaIds:
            anunciosMeta
              .map((item) => item.id)
              .filter(Boolean)
              .map(String),

          snapshotCatalogoMetaEm:
            finalizadoEm,
        },
      });

    return {
      sucesso:
        true,

      sincronizacaoId:
        sincronizacao.id,

      registros:
        totalLidos,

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
    // Histórico e último erro sempre em pt-BR estruturado; o estado
    // reflete token ilegível/expirado para a tela oferecer reconexão.
    // Nada é apagado: dados e histórico anteriores ficam como estão.
    const erro = normalizarErroMarketing(error);
    const finalizadoEm = new Date();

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

          finalizadoEm,

          erro:
            serializarUltimoErro(erro, finalizadoEm),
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
            serializarUltimoErro(erro, finalizadoEm),

          ...(erro.codigo === "TOKEN_ILEGIVEL"
            ? { status: "ERRO_DESCRIPTOGRAFIA" }
            : erro.codigo === "TOKEN_INVALIDO"
              ? { status: "ERRO_TOKEN" }
              : {}),
        },
      })
      .catch(
        () => {},
      );

    throw erro;
  }
}
