const CANAL =
  "MARCELLAERP_ASSINADOR_V1";

const ORIGEM_WEB =
  "MARCELLAERP_WEB";

const DESTINO_WEB =
  "MARCELLAERP_WEB";

interface RespostaPonte<T> {
  canal:
    string;

  id:
    string;

  destino:
    string;

  sucesso:
    boolean;

  dados?:
    T;

  erro?:
    string;
}

export interface StatusExtensaoMarcella {
  instalada:
    boolean;

  versao:
    string;
}

export interface StatusAssinadorMarcella {
  status:
    string;

  versao:
    string;

  certificados:
    number;

  assinatura:
    string;

  padrao:
    string;

  provedor:
    string;
}

export interface CertificadoAssinadorMarcella {
  titular:
    string;

  emissor:
    string;

  thumbprint:
    string;

  fingerprintSha256:
    string;

  validoDe:
    string;

  validoAte:
    string;

  algoritmo:
    string;

  possuiChavePrivada:
    boolean;

  permiteAssinatura:
    boolean;

  situacao:
    string;

  padrao?:
    string;

  provedor?:
    string;
}

function criarId() {
  if (
    typeof crypto !==
      "undefined" &&
    typeof crypto.randomUUID ===
      "function"
  ) {
    return crypto.randomUUID();
  }

  return [
    Date.now(),
    Math.random()
      .toString(16)
      .slice(2),
  ].join("-");
}

function enviarMensagem<T>(
  acao:
    string,

  payload:
    Record<string, unknown> = {},

  timeout =
    5000,
) {
  return new Promise<T>(
    (
      resolve,
      reject,
    ) => {
      const id =
        criarId();

      const temporizador =
        window.setTimeout(
          () => {
            window.removeEventListener(
              "message",
              aoReceber,
            );

            reject(
              new Error(
                "Marcella ERP Assinador não respondeu.",
              ),
            );
          },
          timeout,
        );

      function aoReceber(
        evento:
          MessageEvent,
      ) {
        if (
          evento.source !==
            window ||
          evento.origin !==
            window.location.origin
        ) {
          return;
        }

        const resposta =
          evento.data as
            | RespostaPonte<T>
            | undefined;

        if (
          !resposta ||
          resposta.canal !==
            CANAL ||
          resposta.destino !==
            DESTINO_WEB ||
          resposta.id !==
            id
        ) {
          return;
        }

        window.clearTimeout(
          temporizador,
        );

        window.removeEventListener(
          "message",
          aoReceber,
        );

        if (
          !resposta.sucesso
        ) {
          reject(
            new Error(
              resposta.erro ||
                "O Marcella ERP Assinador retornou um erro.",
            ),
          );

          return;
        }

        resolve(
          resposta.dados as T,
        );
      }

      window.addEventListener(
        "message",
        aoReceber,
      );

      window.postMessage(
        {
          canal:
            CANAL,

          origem:
            ORIGEM_WEB,

          id,
          acao,
          payload,
        },
        window.location.origin,
      );
    },
  );
}

function blobParaBase64(
  blob:
    Blob,
) {
  return new Promise<string>(
    (
      resolve,
      reject,
    ) => {
      const leitor =
        new FileReader();

      leitor.onload =
        () => {
          const resultado =
            String(
              leitor.result ||
                "",
            );

          const indice =
            resultado.indexOf(
              ",",
            );

          resolve(
            indice >= 0
              ? resultado.slice(
                  indice + 1,
                )
              : resultado,
          );
        };

      leitor.onerror =
        () =>
          reject(
            new Error(
              "Não foi possível preparar o PDF para assinatura.",
            ),
          );

      leitor.readAsDataURL(
        blob,
      );
    },
  );
}

function base64ParaBlob(
  conteudo:
    string,

  tipo =
    "application/pdf",
) {
  const binario =
    window.atob(
      conteudo,
    );

  const bytes =
    new Uint8Array(
      binario.length,
    );

  for (
    let indice = 0;
    indice <
    binario.length;
    indice++
  ) {
    bytes[indice] =
      binario.charCodeAt(
        indice,
      );
  }

  return new Blob(
    [
      bytes,
    ],
    {
      type:
        tipo,
    },
  );
}

export async function detectarExtensaoMarcella() {
  try {
    const resposta =
      await enviarMensagem<StatusExtensaoMarcella>(
        "EXTENSION_STATUS",
        {},
        1200,
      );

    return {
      instalada:
        resposta.instalada ===
        true,

      versao:
        resposta.versao ||
        "",
    };
  }
  catch {
    return {
      instalada:
        false,

      versao:
        "",
    };
  }
}

export async function verificarAssinadorMarcella() {
  return enviarMensagem<StatusAssinadorMarcella>(
    "HEALTH",
    {},
    5000,
  );
}

export async function listarCertificadosMarcella() {
  const resposta =
    await enviarMensagem<{
      certificados:
        CertificadoAssinadorMarcella[];
    }>(
      "CERTIFICATES",
      {},
      10000,
    );

  return (
    resposta.certificados ||
    []
  );
}

export async function assinarPdfMarcella(
  pdf:
    Blob,

  thumbprint:
    string,

  motivo:
    string,
) {
  const pdfBase64 =
    await blobParaBase64(
      pdf,
    );

  const resposta =
    await enviarMensagem<{
      pdfBase64:
        string;

      certificado: {
        thumbprint:
          string;

        fingerprintSha256:
          string;

        titular:
          string;

        emissor:
          string;

        validoAte:
          string;

        padrao:
          string;

        provedor:
          string;
      };
    }>(
      "SIGN",
      {
        pdfBase64,
        thumbprint,
        motivo,
      },
      90000,
    );

  if (
    !resposta.pdfBase64
  ) {
    throw new Error(
      "O Marcella ERP Assinador não retornou o PDF assinado.",
    );
  }

  return {
    pdf:
      base64ParaBlob(
        resposta.pdfBase64,
      ),

    certificado:
      resposta.certificado,
  };
}
