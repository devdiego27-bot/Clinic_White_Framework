const REFERENCIA_PREFIXO =
  "storage://";

const BUCKET_PADRAO =
  "marcellaerp-clinico";

const TAMANHO_MAXIMO_BUCKET =
  25 * 1024 * 1024;

const MIME_TYPES_BUCKET = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
];

function criarErroStorage(
  mensagem,
  {
    statusCode = 503,
    codigo = "STORAGE_CLINICO_ERRO",
    causa,
  } = {},
) {
  const erro =
    new Error(mensagem);

  erro.statusCode =
    statusCode;

  erro.status =
    statusCode;

  erro.codigo =
    codigo;

  if (causa) {
    erro.cause =
      causa;
  }

  return erro;
}

function normalizarTexto(
  valor,
) {
  return String(
    valor ?? "",
  ).trim();
}

function ambienteAtual() {
  return normalizarTexto(
    process.env.APP_ENV ||
      "development",
  ).toLowerCase();
}

function normalizarBucket(
  valor,
) {
  const bucket =
    normalizarTexto(
      valor ||
        BUCKET_PADRAO,
    );

  if (
    !/^[a-z0-9][a-z0-9._-]{1,98}[a-z0-9]$/i.test(
      bucket,
    )
  ) {
    throw criarErroStorage(
      "Nome do bucket clinico invalido.",
      {
        codigo:
          "STORAGE_BUCKET_INVALIDO",
      },
    );
  }

  return bucket;
}

function normalizarBaseUrl(
  valor,
) {
  const texto =
    normalizarTexto(
      valor,
    ).replace(
      /\/+$/,
      "",
    );

  if (!texto) {
    return "";
  }

  let url;

  try {
    url =
      new URL(
        texto,
      );
  }
  catch {
    throw criarErroStorage(
      "SUPABASE_URL invalida.",
      {
        codigo:
          "STORAGE_URL_INVALIDA",
      },
    );
  }

  if (
    ![
      "https:",
      "http:",
    ].includes(
      url.protocol,
    )
  ) {
    throw criarErroStorage(
      "SUPABASE_URL deve usar HTTP ou HTTPS.",
      {
        codigo:
          "STORAGE_URL_INVALIDA",
      },
    );
  }

  if (
    ambienteAtual() ===
      "production" &&
    url.protocol !==
      "https:"
  ) {
    throw criarErroStorage(
      "SUPABASE_URL de producao deve usar HTTPS.",
      {
        codigo:
          "STORAGE_URL_INSEGURA",
      },
    );
  }

  return url
    .toString()
    .replace(
      /\/+$/,
      "",
    );
}

function obterChaveServidor() {
  return (
    normalizarTexto(
      process.env
        .SUPABASE_SECRET_KEY,
    ) ||
    normalizarTexto(
      process.env
        .SUPABASE_SERVICE_ROLE_KEY,
    )
  );
}

function obterConfiguracao({
  obrigatoria = false,
} = {}) {
  const supabaseUrl =
    normalizarBaseUrl(
      process.env
        .SUPABASE_URL,
    );

  const chave =
    obterChaveServidor();

  const bucket =
    normalizarBucket(
      process.env
        .SUPABASE_STORAGE_BUCKET_CLINICO,
    );

  const completa =
    Boolean(
      supabaseUrl &&
      chave,
    );

  if (
    !completa &&
    (
      obrigatoria ||
      ambienteAtual() ===
        "production"
    )
  ) {
    throw criarErroStorage(
      "Storage clinico nao foi configurado. Defina SUPABASE_URL e SUPABASE_SECRET_KEY apenas no backend.",
      {
        codigo:
          "STORAGE_NAO_CONFIGURADO",
      },
    );
  }

  if (!completa) {
    return null;
  }

  return {
    supabaseUrl,
    chave,
    bucket,
  };
}

function cabecalhosAutenticados(
  chave,
  extras = {},
) {
  return {
    apikey:
      chave,

    Authorization:
      `Bearer ${chave}`,

    ...extras,
  };
}

function normalizarCaminhoObjeto(
  valor,
) {
  const caminho =
    normalizarTexto(
      valor,
    )
      .replace(
        /\\/g,
        "/",
      )
      .replace(
        /^\/+|\/+$/g,
        "",
      )
      .replace(
        /\/+/g,
        "/",
      );

  if (!caminho) {
    throw criarErroStorage(
      "Caminho do objeto no Storage e obrigatorio.",
      {
        codigo:
          "STORAGE_CAMINHO_INVALIDO",
      },
    );
  }

  const partes =
    caminho.split(
      "/",
    );

  if (
    partes.some(
      (parte) =>
        !parte ||
        parte === "." ||
        parte === "..",
    )
  ) {
    throw criarErroStorage(
      "Caminho do objeto no Storage e invalido.",
      {
        codigo:
          "STORAGE_CAMINHO_INVALIDO",
      },
    );
  }

  return partes.join(
    "/",
  );
}

function codificarSegmentos(
  valor,
) {
  return normalizarCaminhoObjeto(
    valor,
  )
    .split(
      "/",
    )
    .map(
      (parte) =>
        encodeURIComponent(
          parte,
        ),
    )
    .join(
      "/",
    );
}

async function lerErroResposta(
  response,
) {
  const texto =
    await response
      .text()
      .catch(
        () => "",
      );

  if (!texto) {
    return `HTTP ${response.status}`;
  }

  try {
    const json =
      JSON.parse(
        texto,
      );

    return (
      json.message ||
      json.error ||
      json.code ||
      `HTTP ${response.status}`
    );
  }
  catch {
    return texto
      .replace(
        /[\r\n]+/g,
        " ",
      )
      .slice(
        0,
        500,
      );
  }
}

async function requisitar(
  url,
  opcoes,
  {
    codigo =
      "STORAGE_REQUISICAO_FALHOU",
    statusPadrao =
      502,
  } = {},
) {
  let response;

  try {
    response =
      await fetch(
        url,
        opcoes,
      );
  }
  catch (cause) {
    throw criarErroStorage(
      "Nao foi possivel comunicar com o Storage clinico.",
      {
        statusCode:
          503,
        codigo:
          "STORAGE_INDISPONIVEL",
        causa:
          cause,
      },
    );
  }

  if (!response.ok) {
    const detalhe =
      await lerErroResposta(
        response,
      );

    throw criarErroStorage(
      `Falha no Storage clinico: ${detalhe}`,
      {
        statusCode:
          response.status >= 400 &&
          response.status < 600
            ? response.status
            : statusPadrao,

        codigo,
      },
    );
  }

  return response;
}

export function storageClinicoDisponivel() {
  return Boolean(
    obterConfiguracao({
      obrigatoria:
        false,
    }),
  );
}

export function obterBucketStorageClinico() {
  return obterConfiguracao({
    obrigatoria:
      true,
  }).bucket;
}

export function montarReferenciaStorage(
  caminho,
  bucket,
) {
  const config =
    obterConfiguracao({
      obrigatoria:
        true,
    });

  const bucketEfetivo =
    normalizarBucket(
      bucket ||
        config.bucket,
    );

  return (
    REFERENCIA_PREFIXO +
    bucketEfetivo +
    "/" +
    normalizarCaminhoObjeto(
      caminho,
    )
  );
}

export function interpretarReferenciaStorage(
  referencia,
) {
  const texto =
    normalizarTexto(
      referencia,
    );

  if (
    !texto.startsWith(
      REFERENCIA_PREFIXO,
    )
  ) {
    return null;
  }

  const semPrefixo =
    texto.slice(
      REFERENCIA_PREFIXO.length,
    );

  const indice =
    semPrefixo.indexOf(
      "/",
    );

  if (
    indice <= 0 ||
    indice ===
      semPrefixo.length - 1
  ) {
    throw criarErroStorage(
      "Referencia de Storage invalida.",
      {
        codigo:
          "STORAGE_REFERENCIA_INVALIDA",
      },
    );
  }

  return {
    bucket:
      normalizarBucket(
        semPrefixo.slice(
          0,
          indice,
        ),
      ),

    caminho:
      normalizarCaminhoObjeto(
        semPrefixo.slice(
          indice + 1,
        ),
      ),
  };
}

export function ehReferenciaStorage(
  referencia,
) {
  return normalizarTexto(
    referencia,
  ).startsWith(
    REFERENCIA_PREFIXO,
  );
}

export async function garantirBucketClinico({
  criarSeAusente = false,
} = {}) {
  const config =
    obterConfiguracao({
      obrigatoria:
        true,
    });

  const bucketCodificado =
    encodeURIComponent(
      config.bucket,
    );

  const baseStorage =
    `${config.supabaseUrl}/storage/v1`;

  const response =
    await fetch(
      `${baseStorage}/bucket/${bucketCodificado}`,
      {
        method:
          "GET",

        headers:
          cabecalhosAutenticados(
            config.chave,
          ),
      },
    ).catch(
      (cause) => {
        throw criarErroStorage(
          "Nao foi possivel consultar o bucket clinico.",
          {
            codigo:
              "STORAGE_INDISPONIVEL",
            causa:
              cause,
          },
        );
      },
    );

  if (response.ok) {
    const bucket =
      await response.json();

    if (
      bucket?.public ===
      true
    ) {
      throw criarErroStorage(
        "O bucket clinico existe, mas esta PUBLICO. Altere-o para privado antes de continuar.",
        {
          codigo:
            "STORAGE_BUCKET_PUBLICO",
        },
      );
    }

    return {
      criado:
        false,
      bucket:
        config.bucket,
      privado:
        true,
    };
  }

  const detalhe =
    await lerErroResposta(
      response,
    );

  const bucketAusente =
    response.status === 404 ||
    (
      response.status === 400 &&
      /(?:bucket\s+not\s+found|nosuchbucket)/i.test(
        detalhe,
      )
    );

  if (
    !bucketAusente ||
    !criarSeAusente
  ) {
    throw criarErroStorage(
      `Nao foi possivel validar o bucket clinico: ${detalhe}`,
      {
        statusCode:
          response.status,
        codigo:
          "STORAGE_BUCKET_INVALIDO",
      },
    );
  }

  const criado =
    await requisitar(
      `${baseStorage}/bucket`,
      {
        method:
          "POST",

        headers:
          cabecalhosAutenticados(
            config.chave,
            {
              "Content-Type":
                "application/json",
            },
          ),

        body:
          JSON.stringify({
            id:
              config.bucket,

            name:
              config.bucket,

            public:
              false,

            file_size_limit:
              TAMANHO_MAXIMO_BUCKET,

            allowed_mime_types:
              MIME_TYPES_BUCKET,
          }),
      },
      {
        codigo:
          "STORAGE_BUCKET_CRIACAO_FALHOU",
      },
    );

  await criado
    .arrayBuffer()
    .catch(
      () => {},
    );

  return {
    criado:
      true,
    bucket:
      config.bucket,
    privado:
      true,
  };
}

export async function salvarBufferStorage({
  caminho,
  conteudo,
  mimeType =
    "application/octet-stream",
  upsert =
    false,
}) {
  const config =
    obterConfiguracao({
      obrigatoria:
        true,
    });

  const caminhoNormalizado =
    normalizarCaminhoObjeto(
      caminho,
    );

  const url =
    `${config.supabaseUrl}/storage/v1/object/` +
    `${encodeURIComponent(config.bucket)}/` +
    codificarSegmentos(
      caminhoNormalizado,
    );

  const response =
    await requisitar(
      url,
      {
        method:
          "POST",

        headers:
          cabecalhosAutenticados(
            config.chave,
            {
              "Content-Type":
                mimeType,

              "Cache-Control":
                "no-store",

              "x-upsert":
                String(
                  Boolean(
                    upsert,
                  ),
                ),
            },
          ),

        body:
          conteudo,
      },
      {
        codigo:
          "STORAGE_UPLOAD_FALHOU",
      },
    );

  await response
    .arrayBuffer()
    .catch(
      () => {},
    );

  return montarReferenciaStorage(
    caminhoNormalizado,
    config.bucket,
  );
}

export async function baixarBufferStorage(
  referencia,
) {
  const config =
    obterConfiguracao({
      obrigatoria:
        true,
    });

  const objeto =
    interpretarReferenciaStorage(
      referencia,
    );

  if (!objeto) {
    throw criarErroStorage(
      "Referencia de Storage esperada.",
      {
        codigo:
          "STORAGE_REFERENCIA_INVALIDA",
      },
    );
  }

  const url =
    `${config.supabaseUrl}/storage/v1/object/` +
    `${encodeURIComponent(objeto.bucket)}/` +
    codificarSegmentos(
      objeto.caminho,
    );

  const response =
    await requisitar(
      url,
      {
        method:
          "GET",

        headers:
          cabecalhosAutenticados(
            config.chave,
          ),
      },
      {
        codigo:
          "STORAGE_DOWNLOAD_FALHOU",
      },
    );

  return Buffer.from(
    await response.arrayBuffer(),
  );
}

export async function removerObjetoStorage(
  referencia,
) {
  if (
    !ehReferenciaStorage(
      referencia,
    )
  ) {
    return false;
  }

  const config =
    obterConfiguracao({
      obrigatoria:
        true,
    });

  const objeto =
    interpretarReferenciaStorage(
      referencia,
    );

  const response =
    await requisitar(
      `${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(objeto.bucket)}`,
      {
        method:
          "DELETE",

        headers:
          cabecalhosAutenticados(
            config.chave,
            {
              "Content-Type":
                "application/json",
            },
          ),

        body:
          JSON.stringify({
            prefixes: [
              objeto.caminho,
            ],
          }),
      },
      {
        codigo:
          "STORAGE_REMOCAO_FALHOU",
      },
    );

  await response
    .arrayBuffer()
    .catch(
      () => {},
    );

  return true;
}
