import {
  createHash,
  randomUUID,
  X509Certificate,
} from "node:crypto";

import {
  spawn,
} from "node:child_process";

import {
  promises as fs,
} from "node:fs";

import os from "node:os";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import prisma from "../lib/prisma-multiarea.js";

import {
  baixarBufferStorage,
  ehReferenciaStorage,
  removerObjetoStorage,
  salvarBufferStorage,
  storageClinicoDisponivel,
} from "../lib/storage-clinico.js";

const PASTA_BACKEND =
  fileURLToPath(
    new URL(
      "../../",
      import.meta.url,
    ),
  );

const ARQUIVO_MOTOR =
  process.env.OPEN_PDF_SIGN_JAR
    ? path.resolve(
        process.env
          .OPEN_PDF_SIGN_JAR,
      )
    : path.join(
        PASTA_BACKEND,
        ".tools",
        "open-pdf-sign",
        "open-pdf-sign.jar",
      );

const PASTA_DOCUMENTOS_ASSINADOS =
  path.join(
    PASTA_BACKEND,
    "storage",
    "documentos-assinados",
  );

const TAMANHO_MAXIMO_CERTIFICADO =
  8 * 1024 * 1024;

const TEMPO_LIMITE_ASSINATURA =
  120_000;

const assinaturasEmAndamento =
  new Set();

let javaLocalizado =
  null;

const includeDocumento = {
  modelo: {
    select: {
      id: true,
      nome: true,
      versaoAtual: true,
    },
  },

  tipoDocumento: {
    select: {
      id: true,
      nome: true,
      categoriaDocumento: true,
    },
  },

  profissional: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
    },
  },
};

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ASSINATURA_DIGITAL",
) {
  const erro =
    new Error(mensagem);

  erro.status =
    status;

  erro.codigo =
    codigo;

  return erro;
}

function objetoSeguro(
  valor,
) {
  if (
    valor &&
    typeof valor === "object" &&
    !Array.isArray(valor)
  ) {
    return {
      ...valor,
    };
  }

  return {};
}

function nomeArquivoSeguro(
  valor,
) {
  return String(
    valor ?? "documento",
  )
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9_-]+/g,
      "-",
    )
    .replace(
      /-+/g,
      "-",
    )
    .replace(
      /^-+|-+$/g,
      "",
    )
    .slice(
      0,
      100,
    ) ||
    "documento";
}

function normalizarNome(
  valor,
) {
  return String(
    valor ?? "",
  )
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
    .replace(
      /[^a-z0-9]+/g,
      " ",
    )
    .trim();
}

function calcularHash(
  conteudo,
) {
  return createHash(
    "sha256",
  )
    .update(
      conteudo,
    )
    .digest(
      "hex",
    );
}

function executarProcesso(
  arquivo,
  argumentos,
  {
    entrada = "",
    ambiente = {},
    tempoLimite =
      TEMPO_LIMITE_ASSINATURA,
  } = {},
) {
  return new Promise(
    (
      resolve,
      reject,
    ) => {
      const processo =
        spawn(
          arquivo,
          argumentos,
          {
            windowsHide: true,

            env: {
              ...process.env,
              ...ambiente,
            },

            stdio: [
              "pipe",
              "pipe",
              "pipe",
            ],
          },
        );

      let saida = "";
      let erro = "";
      let finalizado = false;

      const temporizador =
        setTimeout(
          () => {
            if (finalizado) {
              return;
            }

            finalizado = true;

            processo.kill();

            reject(
              criarErro(
                "O motor de assinatura ultrapassou o tempo permitido.",
                504,
                "TEMPO_LIMITE_ASSINATURA",
              ),
            );
          },
          tempoLimite,
        );

      processo.stdout.on(
        "data",
        (dados) => {
          saida +=
            dados.toString(
              "utf8",
            );
        },
      );

      processo.stderr.on(
        "data",
        (dados) => {
          erro +=
            dados.toString(
              "utf8",
            );
        },
      );

      processo.stdin.on(
        "error",
        () => {},
      );

      processo.on(
        "error",
        (falha) => {
          if (finalizado) {
            return;
          }

          finalizado = true;

          clearTimeout(
            temporizador,
          );

          reject(
            falha,
          );
        },
      );

      processo.on(
        "close",
        (codigo) => {
          if (finalizado) {
            return;
          }

          finalizado = true;

          clearTimeout(
            temporizador,
          );

          resolve({
            codigo,
            saida,
            erro,

            texto:
              `${saida}\n${erro}`.trim(),
          });
        },
      );

      if (entrada) {
        processo.stdin.write(
          entrada,
          "utf8",
        );
      }

      processo.stdin.end();
    },
  );
}

async function listarCandidatosJava() {
  const candidatos = [];

  const executavelJava =
    process.platform ===
      "win32"
      ? "java.exe"
      : "java";

  if (
    process.env.JAVA_BIN
  ) {
    candidatos.push(
      process.env.JAVA_BIN,
    );
  }

  if (
    process.env.JAVA_HOME
  ) {
    candidatos.push(
      path.join(
        process.env.JAVA_HOME,
        "bin",
        executavelJava,
      ),
    );
  }

  if (
    process.platform ===
      "win32"
  ) {
    const programFiles =
      process.env.ProgramFiles ||
      "C:\\Program Files";

    const raizes = [
      path.join(
        programFiles,
        "Eclipse Adoptium",
      ),

      path.join(
        programFiles,
        "Java",
      ),
    ];

    for (
      const raiz of raizes
    ) {
      try {
        const itens =
          await fs.readdir(
            raiz,
            {
              withFileTypes:
                true,
            },
          );

        for (
          const item of itens
        ) {
          if (
            !item.isDirectory()
          ) {
            continue;
          }

          candidatos.push(
            path.join(
              raiz,
              item.name,
              "bin",
              executavelJava,
            ),
          );
        }
      }
      catch {
        // A pasta pode nao existir.
      }
    }
  }

  candidatos.push(
    executavelJava,
  );

  return [
    ...new Set(
      candidatos,
    ),
  ];
}

async function localizarJava() {
  if (javaLocalizado) {
    return javaLocalizado;
  }

  const candidatos =
    await listarCandidatosJava();

  for (
    const candidato of candidatos
  ) {
    try {
      if (
        path.isAbsolute(
          candidato,
        )
      ) {
        await fs.access(
          candidato,
        );
      }

      const resultado =
        await executarProcesso(
          candidato,
          [
            "-version",
          ],
          {
            tempoLimite:
              15_000,
          },
        );

      const versaoEncontrada =
        resultado.texto.match(
          /version\s+"(?<versao>\d+)/i,
        );

      const versao =
        Number(
          versaoEncontrada
            ?.groups
            ?.versao,
        );

      if (
        resultado.codigo === 0 &&
        Number.isFinite(
          versao,
        ) &&
        versao >= 11
      ) {
        const executavelKeytool =
          process.platform ===
            "win32"
            ? "keytool.exe"
            : "keytool";

        const keytool =
          process.env.KEYTOOL_BIN ||
          (
            path.isAbsolute(
              candidato,
            )
              ? path.join(
                  path.dirname(
                    candidato,
                  ),
                  executavelKeytool,
                )
              : executavelKeytool
          );

        javaLocalizado = {
          java:
            candidato,

          keytool,
          versao,
        };

        return javaLocalizado;
      }
    }
    catch {
      // Testa o próximo Java.
    }
  }

  throw criarErro(
    "O Java 11 ou superior não foi localizado.",
    503,
    "JAVA_NAO_LOCALIZADO",
  );
}

function obterCampoCertificado(
  texto,
  campo,
) {
  const resultado =
    String(
      texto ?? "",
    ).match(
      new RegExp(
        `(?:^|\\n|,)\\s*${campo}\\s*=\\s*([^\\n,]+)`,
        "i",
      ),
    );

  return resultado
    ?.[1]
    ?.trim() ||
    null;
}

function extrairNomeTitular(
  certificado,
) {
  const nome =
    obterCampoCertificado(
      certificado.subject,
      "CN",
    );

  if (!nome) {
    return null;
  }

  return nome
    .replace(
      /:\s*\d{11,14}\s*$/,
      "",
    )
    .trim();
}

function certificadoPertenceAoUsuario(
  titular,
  nomeUsuario,
) {
  const palavrasIgnoradas =
    new Set([
      "dra",
      "dr",
      "doutora",
      "doutor",
      "odontologa",
      "odontologo",
      "admin",
      "administrador",
      "de",
      "da",
      "do",
      "das",
      "dos",
    ]);

  const palavrasUsuario =
    normalizarNome(
      nomeUsuario,
    )
      .split(
        /\s+/,
      )
      .filter(
        (palavra) =>
          palavra.length >= 3 &&
          !palavrasIgnoradas.has(
            palavra,
          ),
      );

  const palavrasCertificado =
    new Set(
      normalizarNome(
        titular,
      )
        .split(
          /\s+/,
        )
        .filter(Boolean),
    );

  if (
    palavrasUsuario.length === 0
  ) {
    return false;
  }

  const correspondencias =
    palavrasUsuario.filter(
      (palavra) =>
        palavrasCertificado.has(
          palavra,
        ),
    );

  return (
    correspondencias.length >=
    Math.min(
      2,
      palavrasUsuario.length,
    )
  );
}

async function inspecionarCertificado({
  caminhoCertificado,
  senha,
  usuario,
}) {
  const java =
    await localizarJava();

  const resultado =
    await executarProcesso(
      java.keytool,
      [
        "-J-Duser.language=en",
        "-J-Duser.country=US",
        "-list",
        "-rfc",
        "-storetype",
        "PKCS12",
        "-keystore",
        caminhoCertificado,
        "-storepass:env",
        "MARCELLAERP_CERT_PASSWORD",
      ],
      {
        ambiente: {
          MARCELLAERP_CERT_PASSWORD:
            senha,
        },

        tempoLimite:
          30_000,
      },
    );

  if (
    resultado.codigo !== 0
  ) {
    throw criarErro(
      "Não foi possível abrir o certificado. Confira o arquivo e a senha.",
      422,
      "CERTIFICADO_OU_SENHA_INVALIDOS",
    );
  }

  const pem =
    resultado.texto.match(
      /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/,
    )?.[0];

  if (!pem) {
    throw criarErro(
      "Nenhum certificado válido foi encontrado no arquivo.",
      422,
      "CERTIFICADO_NAO_ENCONTRADO",
    );
  }

  let certificado;

  try {
    certificado =
      new X509Certificate(
        pem,
      );
  }
  catch {
    throw criarErro(
      "O certificado não pôde ser interpretado.",
      422,
      "CERTIFICADO_INVALIDO",
    );
  }

  const validoDe =
    new Date(
      certificado.validFrom,
    );

  const validoAte =
    new Date(
      certificado.validTo,
    );

  const agora =
    new Date();

  if (
    Number.isNaN(
      validoDe.getTime(),
    ) ||
    Number.isNaN(
      validoAte.getTime(),
    )
  ) {
    throw criarErro(
      "Não foi possível verificar a validade do certificado.",
      422,
      "VALIDADE_CERTIFICADO_INVALIDA",
    );
  }

  if (agora < validoDe) {
    throw criarErro(
      "O certificado ainda não está válido.",
      422,
      "CERTIFICADO_AINDA_NAO_VALIDO",
    );
  }

  if (agora > validoAte) {
    throw criarErro(
      "O certificado digital está vencido.",
      422,
      "CERTIFICADO_VENCIDO",
    );
  }

  const titular =
    extrairNomeTitular(
      certificado,
    );

  if (
    !titular ||
    !certificadoPertenceAoUsuario(
      titular,
      usuario.nome,
    )
  ) {
    throw criarErro(
      "O titular do certificado não corresponde ao usuário conectado.",
      403,
      "TITULAR_CERTIFICADO_DIVERGENTE",
    );
  }

  return {
    titular,

    subject:
      certificado.subject,

    issuer:
      certificado.issuer,

    serialNumber:
      certificado.serialNumber,

    fingerprint256:
      certificado.fingerprint256,

    validoDe:
      validoDe.toISOString(),

    validoAte:
      validoAte.toISOString(),
  };
}

async function executarAssinatura({
  pdfEntrada,
  pdfSaida,
  certificado,
  senha,
}) {
  const java =
    await localizarJava();

  try {
    await fs.access(
      ARQUIVO_MOTOR,
    );
  }
  catch {
    throw criarErro(
      "O motor de assinatura não foi encontrado.",
      503,
      "MOTOR_NAO_ENCONTRADO",
    );
  }

  const resultado =
    await executarProcesso(
      java.java,
      [
        "-jar",
        ARQUIVO_MOTOR,

        "--input",
        pdfEntrada,

        "--output",
        pdfSaida,

        "--key",
        certificado,

        "--certification",
        "certified-no-change-permitted",

        "--signature-reason",
        "Documento clínico assinado digitalmente",

        "--signature-location",
        "Formosa - GO",

        "--timezone",
        "America/Sao_Paulo",
      ],
      {
        entrada:
          `${senha}${os.EOL}`,
      },
    );

  if (
    resultado.codigo !== 0
  ) {
    console.error(
      "Falha do motor open-pdf-sign:",
      resultado.texto
        .replace(
          /passphrase/gi,
          "[DADO PROTEGIDO]",
        )
        .slice(
          -2500,
        ),
    );

    throw criarErro(
      "Não foi possível assinar o PDF. Confira o certificado e a senha.",
      422,
      "FALHA_MOTOR_ASSINATURA",
    );
  }

  try {
    const arquivo =
      await fs.stat(
        pdfSaida,
      );

    if (arquivo.size < 100) {
      throw new Error(
        "PDF vazio.",
      );
    }
  }
  catch {
    throw criarErro(
      "O motor não produziu o PDF assinado.",
      500,
      "PDF_ASSINADO_NAO_GERADO",
    );
  }
}

function responderErro(
  error,
  response,
) {
  console.error(
    "Erro de assinatura digital:",
    {
      codigo:
        error?.codigo,

      mensagem:
        error?.message,

      status:
        error?.status,
    },
  );

  return response
    .status(
      error?.status ||
      500,
    )
    .json({
      erro:
        error?.message ||
        "Não foi possível concluir a assinatura digital.",

      codigo:
        error?.codigo ||
        "ERRO_ASSINATURA_DIGITAL",
    });
}

export async function obterStatusAssinadorA3(
  request,
  response,
) {
  return response.json({
    metodo:
      "A3",

    disponivel:
      false,

    status:
      "AGUARDANDO_ASSINADOR_LOCAL",

    mensagem:
      "O Assinador Local MarcellaERP ainda não está instalado.",
  });
}

export async function assinarDocumentoA1(
  request,
  response,
) {
  let pastaOperacao =
    null;

  let arquivoDefinitivo =
    null;

  let arquivoPersistido =
    false;

  let arquivoDefinitivoEmStorage =
    false;

  let senha =
    "";

  const documentoId =
    String(
      request.params.id ||
      "",
    );

  try {
    if (
      assinaturasEmAndamento.has(
        documentoId,
      )
    ) {
      throw criarErro(
        "Já existe uma assinatura em andamento para este documento.",
        409,
        "ASSINATURA_EM_ANDAMENTO",
      );
    }

    assinaturasEmAndamento.add(
      documentoId,
    );

    const usuarioId =
      request.usuario?.id;

    const perfil =
      request.usuario?.perfil;

    if (
      !usuarioId ||
      (
        perfil !== "ADMIN" &&
        perfil !== "PROFISSIONAL"
      )
    ) {
      throw criarErro(
        "Somente um profissional autenticado pode assinar documentos.",
        403,
        "PERMISSAO_NEGADA",
      );
    }

    senha =
      String(
        request.body?.senha ??
        "",
      );

    if (
      request.body &&
      Object.prototype
        .hasOwnProperty
        .call(
          request.body,
          "senha",
        )
    ) {
      delete request.body.senha;
    }

    if (!senha) {
      throw criarErro(
        "Informe a senha do certificado.",
        422,
        "SENHA_OBRIGATORIA",
      );
    }

    if (
      senha.length > 512 ||
      /[\r\n]/.test(
        senha,
      )
    ) {
      throw criarErro(
        "A senha informada possui formato inválido.",
        422,
        "SENHA_INVALIDA",
      );
    }

    const arquivos =
      request.files ||
      {};

    const arquivoPdf =
      arquivos.pdf?.[0];

    const arquivoCertificado =
      arquivos.certificado?.[0];

    if (!arquivoPdf) {
      throw criarErro(
        "O PDF não foi recebido.",
        422,
        "PDF_NAO_RECEBIDO",
      );
    }

    if (!arquivoCertificado) {
      throw criarErro(
        "Selecione o certificado PFX ou P12.",
        422,
        "CERTIFICADO_NAO_RECEBIDO",
      );
    }

    if (
      arquivoCertificado.size >
      TAMANHO_MAXIMO_CERTIFICADO
    ) {
      throw criarErro(
        "O certificado ultrapassou 8 MB.",
        413,
        "CERTIFICADO_MUITO_GRANDE",
      );
    }

    if (
      !arquivoPdf.buffer
        .subarray(
          0,
          5,
        )
        .toString(
          "ascii",
        )
        .startsWith(
          "%PDF-",
        )
    ) {
      throw criarErro(
        "O arquivo recebido não é um PDF válido.",
        422,
        "PDF_INVALIDO",
      );
    }

    const [
      documento,
      usuario,
    ] = await Promise.all([
      prisma.documentoEmitido.findUnique({
        where: {
          id:
            documentoId,
        },

        include: {
          ...includeDocumento,

          paciente: {
            select: {
              id: true,
              nome: true,
            },
          },
        },
      }),

      prisma.usuario.findUnique({
        where: {
          id:
            usuarioId,
        },

        select: {
          id: true,
          nome: true,
          email: true,
          perfil: true,
        },
      }),
    ]);

    if (!documento) {
      throw criarErro(
        "Documento não encontrado.",
        404,
        "DOCUMENTO_NAO_ENCONTRADO",
      );
    }

    if (!usuario) {
      throw criarErro(
        "Usuário não encontrado.",
        404,
        "USUARIO_NAO_ENCONTRADO",
      );
    }

    if (
      documento.status ===
      "CANCELADO"
    ) {
      throw criarErro(
        "Um documento cancelado não pode ser assinado.",
        422,
        "DOCUMENTO_CANCELADO",
      );
    }

    if (
      documento.status ===
        "ASSINADO" ||
      documento
        .assinadoProfissionalEm ||
      documento.pdfUrl
    ) {
      throw criarErro(
        "Este documento já foi assinado digitalmente.",
        409,
        "DOCUMENTO_JA_ASSINADO",
      );
    }

    const profissionalVinculado =
      documento.profissional;

    const vinculoProfissionalValido =
      profissionalVinculado &&
      (
        profissionalVinculado.perfil ===
          "PROFISSIONAL" ||
        profissionalVinculado.perfil ===
          "ADMIN"
      );

    if (
      vinculoProfissionalValido &&
      profissionalVinculado.id !==
        usuario.id
    ) {
      throw criarErro(
        "O documento está vinculado a outro profissional.",
        403,
        "PROFISSIONAL_DIVERGENTE",
      );
    }

    pastaOperacao =
      await fs.mkdtemp(
        path.join(
          os.tmpdir(),
          "marcellaerp-assinatura-",
        ),
      );

    const caminhoPdfEntrada =
      path.join(
        pastaOperacao,
        "documento-original.pdf",
      );

    const caminhoCertificado =
      path.join(
        pastaOperacao,
        "certificado.pfx",
      );

    const caminhoPdfSaida =
      path.join(
        pastaOperacao,
        "documento-assinado.pdf",
      );

    await Promise.all([
      fs.writeFile(
        caminhoPdfEntrada,
        arquivoPdf.buffer,
      ),

      fs.writeFile(
        caminhoCertificado,
        arquivoCertificado.buffer,
      ),
    ]);

    const dadosCertificado =
      await inspecionarCertificado({
        caminhoCertificado,
        senha,
        usuario,
      });

    await executarAssinatura({
      pdfEntrada:
        caminhoPdfEntrada,

      pdfSaida:
        caminhoPdfSaida,

      certificado:
        caminhoCertificado,

      senha,
    });

    const pdfAssinado =
      await fs.readFile(
        caminhoPdfSaida,
      );

    if (
      !pdfAssinado
        .subarray(
          0,
          5,
        )
        .toString(
          "ascii",
        )
        .startsWith(
          "%PDF-",
        )
    ) {
      throw criarErro(
        "O PDF produzido pelo assinador é inválido.",
        500,
        "PDF_ASSINADO_INVALIDO",
      );
    }

    const agora =
      new Date();

    const hashOriginal =
      calcularHash(
        arquivoPdf.buffer,
      );

    const hashAssinado =
      calcularHash(
        pdfAssinado,
      );

    const nomeInterno =
      [
        documento.id,
        agora.getTime(),
        randomUUID(),
      ].join("-") +
      ".pdf";

    const nomeDownload =
      nomeArquivoSeguro(
        [
          documento.titulo,
          documento.paciente?.nome ||
            "paciente",
          "assinado",
        ].join("-"),
      ) +
      ".pdf";

    if (
      storageClinicoDisponivel()
    ) {
      const area =
        String(
          request.areaAtiva ||
          request.usuario
            ?.areaAtiva ||
          documento.areaSistema ||
          "",
        )
          .trim()
          .toLowerCase();

      if (
        ![
          "odontologia",
          "harmonizacao",
        ].includes(
          area,
        )
      ) {
        throw criarErro(
          "Area clinica invalida para armazenamento do PDF assinado.",
          400,
          "AREA_STORAGE_INVALIDA",
        );
      }

      const caminhoStorage =
        [
          area,
          "documentos-assinados",
          documento.id,
          nomeInterno,
        ].join(
          "/",
        );

      arquivoDefinitivo =
        await salvarBufferStorage({
          caminho:
            caminhoStorage,

          conteudo:
            pdfAssinado,

          mimeType:
            "application/pdf",

          upsert:
            false,
        });

      arquivoDefinitivoEmStorage =
        true;
    }
    else {
      await fs.mkdir(
        PASTA_DOCUMENTOS_ASSINADOS,
        {
          recursive:
            true,
        },
      );

      arquivoDefinitivo =
        path.join(
          PASTA_DOCUMENTOS_ASSINADOS,
          nomeInterno,
        );

      await fs.writeFile(
        arquivoDefinitivo,
        pdfAssinado,
        {
          flag:
            "wx",
        },
      );
    }

    const snapshotAtual =
      objetoSeguro(
        documento.dadosSnapshot,
      );

    const assinaturaDigital = {
      metodo:
        "A1",

      padrao:
        "PAdES_BASELINE_B",

      conformidadeIcpBrasil:
        "PENDENTE_VALIDACAO_OFICIAL",

      certificacaoPdf:
        "CERTIFIED_NO_CHANGE_PERMITTED",

      assinadoEm:
        agora.toISOString(),

      profissional: {
        id:
          usuario.id,

        nome:
          usuario.nome,

        email:
          usuario.email,

        perfil:
          usuario.perfil,
      },

      certificado: {
        ...dadosCertificado,

        nomeArquivoOriginal:
          path.basename(
            arquivoCertificado.originalname,
          ),

        tamanhoBytes:
          arquivoCertificado.size,
      },

      arquivo: {
        interno:
          nomeInterno,

        referencia:
          arquivoDefinitivoEmStorage
            ? arquivoDefinitivo
            : null,

        download:
          nomeDownload,

        tamanhoBytes:
          pdfAssinado.length,
      },

      hashes: {
        pdfOriginal:
          hashOriginal,

        pdfAssinado:
          hashAssinado,

        conteudoAnterior:
          documento.hashDocumento ||
          null,
      },

      motor: {
        nome:
          "open-pdf-sign",

        versao:
          process.env
            .OPEN_PDF_SIGN_VERSION ||
          "nao-informada",
      },

      auditoria: {
        enderecoIp:
          request.ip ||
          null,

        userAgent:
          request.get(
            "user-agent",
          ) ||
          null,
      },
    };

    const documentoAtualizado =
      await prisma.documentoEmitido.update({
        where: {
          id:
            documento.id,
        },

        data: {
          status:
            "ASSINADO",

          profissionalId:
            usuario.id,

          assinadoProfissionalEm:
            agora,

          pdfUrl:
            `/api/documentos-pacientes/${documento.id}/pdf-assinado`,

          nomeArquivo:
            nomeDownload,

          hashDocumento:
            hashAssinado,

          dadosSnapshot: {
            ...snapshotAtual,
            assinaturaDigital,
          },
        },

        include:
          includeDocumento,
      });

    arquivoPersistido =
      true;

    return response.json({
      mensagem:
        "Documento assinado digitalmente com certificado A1.",

      documento:
        documentoAtualizado,

      certificado: {
        titular:
          dadosCertificado.titular,

        issuer:
          dadosCertificado.issuer,

        serialNumber:
          dadosCertificado.serialNumber,

        validoAte:
          dadosCertificado.validoAte,
      },
    });
  }
  catch (error) {
    if (
      arquivoDefinitivo &&
      !arquivoPersistido
    ) {
      if (
        arquivoDefinitivoEmStorage &&
        ehReferenciaStorage(
          arquivoDefinitivo,
        )
      ) {
        await removerObjetoStorage(
          arquivoDefinitivo,
        ).catch(
          () => {},
        );
      }
      else {
        await fs.rm(
          arquivoDefinitivo,
          {
            force:
              true,
          },
        ).catch(
          () => {},
        );
      }
    }

    return responderErro(
      error,
      response,
    );
  }
  finally {
    senha = "";

    assinaturasEmAndamento.delete(
      documentoId,
    );

    if (pastaOperacao) {
      await fs.rm(
        pastaOperacao,
        {
          recursive: true,
          force: true,
        },
      ).catch(
        () => {},
      );
    }
  }
}

export async function baixarPdfAssinado(
  request,
  response,
) {
  try {
    const documento =
      await prisma
        .documentoEmitido
        .findUnique({
          where: {
            id:
              request.params.id,
          },

          select: {
            id:
              true,

            status:
              true,

            pdfUrl:
              true,

            nomeArquivo:
              true,

            dadosSnapshot:
              true,
          },
        });

    if (!documento) {
      throw criarErro(
        "Documento não encontrado.",
        404,
        "DOCUMENTO_NAO_ENCONTRADO",
      );
    }

    if (
      documento.status !==
        "ASSINADO" ||
      !documento.pdfUrl
    ) {
      throw criarErro(
        "O documento ainda não possui PDF assinado.",
        404,
        "PDF_ASSINADO_NAO_ENCONTRADO",
      );
    }

    const snapshot =
      objetoSeguro(
        documento.dadosSnapshot,
      );

    const assinatura =
      objetoSeguro(
        snapshot.assinaturaDigital,
      );

    const arquivo =
      objetoSeguro(
        assinatura.arquivo,
      );

    const nomeInterno =
      path.basename(
        String(
          arquivo.interno ||
          "",
        ),
      );

    if (!nomeInterno) {
      throw criarErro(
        "A referência do PDF assinado não foi encontrada.",
        404,
        "REFERENCIA_PDF_NAO_ENCONTRADA",
      );
    }

    const nomeDownload =
      nomeArquivoSeguro(
        String(
          documento.nomeArquivo ||
          arquivo.download ||
          "documento-assinado.pdf",
        ).replace(
          /\.pdf$/i,
          "",
        ),
      ) +
      ".pdf";

    const referenciaStorage =
      String(
        arquivo.referencia ||
        "",
      );

    response.setHeader(
      "Cache-Control",
      "private, no-store",
    );

    response.setHeader(
      "Pragma",
      "no-cache",
    );

    if (
      ehReferenciaStorage(
        referenciaStorage,
      )
    ) {
      let conteudo;

      try {
        conteudo =
          await baixarBufferStorage(
            referenciaStorage,
          );
      }
      catch (error) {
        if (
          error?.statusCode ===
            404
        ) {
          throw criarErro(
            "O arquivo do PDF assinado não foi encontrado.",
            404,
            "ARQUIVO_PDF_NAO_ENCONTRADO",
          );
        }

        throw error;
      }

      response.setHeader(
        "Content-Type",
        "application/pdf",
      );

      response.setHeader(
        "X-Content-Type-Options",
        "nosniff",
      );

      response.setHeader(
        "Content-Length",
        String(
          conteudo.length,
        ),
      );

      response.setHeader(
        "Content-Disposition",
        `attachment; filename="${nomeDownload}"`,
      );

      return response
        .status(
          200,
        )
        .send(
          conteudo,
        );
    }

    /*
     * Compatibilidade com documentos assinados antes da migracao
     * para object storage. Novos documentos de producao nao dependem
     * desta pasta local.
     */
    const caminho =
      path.join(
        PASTA_DOCUMENTOS_ASSINADOS,
        nomeInterno,
      );

    try {
      await fs.access(
        caminho,
      );
    }
    catch {
      throw criarErro(
        "O arquivo do PDF assinado não foi encontrado.",
        404,
        "ARQUIVO_PDF_NAO_ENCONTRADO",
      );
    }

    return response.download(
      caminho,
      nomeDownload,
      (error) => {
        if (
          error &&
          !response.headersSent
        ) {
          responderErro(
            error,
            response,
          );
        }
      },
    );
  }
  catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}
