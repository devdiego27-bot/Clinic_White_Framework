import {
  createHash,
  randomUUID,
} from "node:crypto";

import {
  promises as fs,
} from "node:fs";

import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import prisma from "../lib/prisma-multiarea.js";

import {
  gravarArquivoClinicaAtual,
  resolverArquivoClinicaAtual,
} from "../lib/arquivos-clinica.js";

const PASTA_BACKEND =
  fileURLToPath(
    new URL(
      "../../",
      import.meta.url,
    ),
  );

const ARQUIVO_PORTA =
  path.join(
    PASTA_BACKEND,
    ".tools",
    "assinador-local-porta.txt",
  );

const ARQUIVO_TOKEN =
  path.join(
    PASTA_BACKEND,
    ".tools",
    "assinador-local",
    "config",
    "token.txt",
  );

// Arquivos em storage/<slug-da-clinica>/documentos-assinados/ (lib/arquivos-clinica.js).
const SUBPASTA_PDFS = "documentos-assinados";

const assinaturasEmAndamento =
  new Set();

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ASSINATURA_LOCAL",
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.status =
    status;

  erro.codigo =
    codigo;

  return erro;
}

function responderErro(
  erro,
  response,
) {
  console.error(
    "Erro na assinatura digital local:",
    {
      mensagem:
        erro?.message,

      codigo:
        erro?.codigo,

      status:
        erro?.status,
    },
  );

  return response
    .status(
      erro?.status ||
      500,
    )
    .json({
      erro:
        erro?.message ||
        "Não foi possível concluir a assinatura digital.",

      codigo:
        erro?.codigo ||
        "ERRO_ASSINATURA_LOCAL",
    });
}

function objetoSeguro(
  valor,
) {
  if (
    valor &&
    typeof valor === "object" &&
    !Array.isArray(
      valor,
    )
  ) {
    return {
      ...valor,
    };
  }

  return {};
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

function normalizarNome(
  valor,
) {
  return String(
    valor ||
    "",
  )
    .normalize(
      "NFD",
    )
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

function certificadoPertenceAoUsuario(
  titular,
  usuario,
) {
  const ignoradas =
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
      usuario,
    )
      .split(
        /\s+/,
      )
      .filter(
        (palavra) =>
          palavra.length >= 3 &&
          !ignoradas.has(
            palavra,
          ),
      );

  if (
    palavrasUsuario.length ===
    0
  ) {
    return false;
  }

  const palavrasTitular =
    new Set(
      normalizarNome(
        titular,
      )
        .split(
          /\s+/,
        )
        .filter(
          Boolean,
        ),
    );

  const correspondencias =
    palavrasUsuario.filter(
      (palavra) =>
        palavrasTitular.has(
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

function nomeArquivoSeguro(
  valor,
) {
  return String(
    valor ||
    "documento",
  )
    .normalize(
      "NFD",
    )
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

function validarPdf(
  arquivo,
  descricao,
) {
  if (
    !arquivo ||
    !arquivo.buffer
  ) {
    throw criarErro(
      `${descricao} não foi recebido.`,
      422,
      "PDF_NAO_RECEBIDO",
    );
  }

  const assinatura =
    arquivo.buffer
      .subarray(
        0,
        5,
      )
      .toString(
        "ascii",
      );

  if (
    assinatura !==
    "%PDF-"
  ) {
    throw criarErro(
      `${descricao} não é um PDF válido.`,
      422,
      "PDF_INVALIDO",
    );
  }
}

function interpretarCertificado(
  texto,
) {
  let dados;

  try {
    dados =
      JSON.parse(
        String(
          texto ||
          "",
        ),
      );
  }
  catch {
    throw criarErro(
      "Os dados do certificado são inválidos.",
      422,
      "CERTIFICADO_INVALIDO",
    );
  }

  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(
      dados,
    )
  ) {
    throw criarErro(
      "Os dados do certificado são inválidos.",
      422,
      "CERTIFICADO_INVALIDO",
    );
  }

  const titular =
    String(
      dados.titular ||
      "",
    ).trim();

  const emissor =
    String(
      dados.emissor ||
      "",
    ).trim();

  const thumbprint =
    String(
      dados.thumbprint ||
      "",
    )
      .replace(
        /[^0-9A-Fa-f]/g,
        "",
      )
      .toUpperCase();

  const fingerprintSha256 =
    String(
      dados.fingerprintSha256 ||
      "",
    )
      .replace(
        /[^0-9A-Fa-f]/g,
        "",
      )
      .toUpperCase();

  const validoAte =
    String(
      dados.validoAte ||
      "",
    ).trim();

  if (
    !titular ||
    !emissor ||
    thumbprint.length !== 40 ||
    !validoAte
  ) {
    throw criarErro(
      "Os dados públicos do certificado estão incompletos.",
      422,
      "CERTIFICADO_INCOMPLETO",
    );
  }

  const validade =
    new Date(
      validoAte,
    );

  if (
    Number.isNaN(
      validade.getTime(),
    )
  ) {
    throw criarErro(
      "A data de validade do certificado é inválida.",
      422,
      "VALIDADE_INVALIDA",
    );
  }

  if (
    validade.getTime() <
    Date.now()
  ) {
    throw criarErro(
      "O certificado digital está vencido.",
      422,
      "CERTIFICADO_VENCIDO",
    );
  }

  return {
    titular,
    emissor,
    thumbprint,
    fingerprintSha256,

    validoAte:
      validade.toISOString(),

    padrao:
      String(
        dados.padrao ||
        "PAdES_BASELINE_B",
      ),

    provedor:
      String(
        dados.provedor ||
        "WINDOWS_MSCAPI",
      ),
  };
}

export async function obterConfiguracaoAssinadorLocal(
  request,
  response,
) {
  try {
    const perfil =
      request.usuario?.perfil;

    if (
      perfil !== "ADMIN" &&
      perfil !== "PROFISSIONAL"
    ) {
      throw criarErro(
        "Somente profissionais podem acessar o Assinador Local.",
        403,
        "PERMISSAO_NEGADA",
      );
    }

    const [
      portaTexto,
      tokenTexto,
    ] = await Promise.all([
      fs.readFile(
        ARQUIVO_PORTA,
        "utf8",
      ),

      fs.readFile(
        ARQUIVO_TOKEN,
        "utf8",
      ),
    ]);

    const porta =
      Number(
        portaTexto.trim(),
      );

    const token =
      tokenTexto.trim();

    if (
      !Number.isInteger(
        porta,
      ) ||
      porta < 1024 ||
      porta > 65535 ||
      !token
    ) {
      throw criarErro(
        "A configuração do Assinador Local é inválida.",
        503,
        "CONFIGURACAO_INVALIDA",
      );
    }

    response.setHeader(
      "Cache-Control",
      "no-store",
    );

    return response.json({
      disponivel:
        true,

      porta,

      urlBase:
        `http://127.0.0.1:${porta}`,

      token,
    });
  }
  catch (erro) {
    if (
      erro?.code === "ENOENT"
    ) {
      response.setHeader(
        "Cache-Control",
        "no-store",
      );

      return response
        .status(503)
        .json({
          erro:
            "O Assinador Local não está configurado neste ambiente.",
          codigo:
            "ASSINADOR_LOCAL_NAO_CONFIGURADO",
          disponivel:
            false,
        });
    }

    return responderErro(
      erro,
      response,
    );
  }
}

export async function registrarAssinaturaLocal(
  request,
  response,
) {
  const documentoId =
    String(
      request.params.id ||
      "",
    );

  let caminhoCriado =
    null;

  let registroConcluido =
    false;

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
        "Somente um profissional autenticado pode assinar.",
        403,
        "PERMISSAO_NEGADA",
      );
    }

    const metodo =
      String(
        request.body?.metodo ||
        "",
      );

    if (
      metodo !== "A1_INSTALADO" &&
      metodo !== "A3"
    ) {
      throw criarErro(
        "O método de assinatura é inválido.",
        422,
        "METODO_INVALIDO",
      );
    }

    const pdfOriginal =
      request.files
        ?.pdfOriginal
        ?.[0];

    const pdfAssinado =
      request.files
        ?.pdfAssinado
        ?.[0];

    validarPdf(
      pdfOriginal,
      "O PDF original",
    );

    validarPdf(
      pdfAssinado,
      "O PDF assinado",
    );

    if (
      pdfAssinado.size <=
      pdfOriginal.size
    ) {
      throw criarErro(
        "O arquivo assinado não possui o tamanho esperado.",
        422,
        "PDF_ASSINADO_INCONSISTENTE",
      );
    }

    const certificado =
      interpretarCertificado(
        request.body
          ?.certificadoJson,
      );

    const [
      documento,
      usuario,
    ] = await Promise.all([
      prisma.documentoEmitido.findUnique({
        where: {
          id:
            documentoId,
        },

        select: {
          id: true,
          titulo: true,
          status: true,
          profissionalId: true,
          assinadoProfissionalEm: true,
          pdfUrl: true,
          dadosSnapshot: true,

          reciboPagamento: {
            select: {
              id: true,
              numero: true,
              status: true,
            },
          },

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
        "Usuário profissional não encontrado.",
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
      documento.reciboPagamento?.status ===
      "CANCELADO"
    ) {
      throw criarErro(
        "Um recibo cancelado não pode ser assinado.",
        422,
        "RECIBO_CANCELADO",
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
        "Este documento já foi assinado.",
        409,
        "DOCUMENTO_JA_ASSINADO",
      );
    }

    if (
      documento.profissionalId &&
      documento.profissionalId !==
        usuario.id
    ) {
      throw criarErro(
        "O documento está vinculado a outro profissional.",
        403,
        "PROFISSIONAL_DIVERGENTE",
      );
    }

    if (
      !certificadoPertenceAoUsuario(
        certificado.titular,
        usuario.nome,
      )
    ) {
      throw criarErro(
        "O titular do certificado não corresponde ao profissional conectado.",
        403,
        "TITULAR_DIVERGENTE",
      );
    }

    const agora =
      new Date();

    const hashOriginal =
      calcularHash(
        pdfOriginal.buffer,
      );

    const hashAssinado =
      calcularHash(
        pdfAssinado.buffer,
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

    caminhoCriado =
      await gravarArquivoClinicaAtual(
        SUBPASTA_PDFS,
        nomeInterno,
        pdfAssinado.buffer,
      );

    const snapshot =
      objetoSeguro(
        documento.dadosSnapshot,
      );

    const assinaturaDigital = {
      metodo,

      origem:
        "ASSINADOR_LOCAL_MARCELLAERP",

      assinadoEm:
        agora.toISOString(),

      padrao:
        certificado.padrao,

      provedor:
        certificado.provedor,

      conformidadeIcpBrasil:
        "PENDENTE_VALIDACAO_OFICIAL",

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
        titular:
          certificado.titular,

        emissor:
          certificado.emissor,

        thumbprint:
          certificado.thumbprint,

        fingerprintSha256:
          certificado.fingerprintSha256,

        validoAte:
          certificado.validoAte,
      },

      arquivo: {
        interno:
          nomeInterno,

        download:
          nomeDownload,

        tamanhoBytes:
          pdfAssinado.size,
      },

      nomeArquivoInterno:
        nomeInterno,

      hashes: {
        pdfOriginal:
          hashOriginal,

        pdfAssinado:
          hashAssinado,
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

    await prisma.$transaction(
      async (
        transaction,
      ) => {
      await transaction.documentoEmitido.update({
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
            `/api/documentos-pacientes/${documento.id}/pdf-assinado-local`,
  
          nomeArquivo:
            nomeDownload,
  
          hashDocumento:
            hashAssinado,
  
          dadosSnapshot: {
            ...snapshot,
            assinaturaDigital,
          },
        },
      });

        await transaction
          .reciboPagamento
          .updateMany({
            where: {
              documentoEmitidoId:
                documento.id,

              status:
                "EMITIDO",
            },

            data: {
              status:
                "ASSINADO",

              assinadoEm:
                agora,
            },
          });

        await transaction
          .prescricaoOdontologica
          .updateMany({
            where: {
              areaSistema:
                "ODONTOLOGIA",

              documentoEmitidoId:
                documento.id,

              status:
                "EMITIDA",
            },

            data: {
              status:
                "ASSINADA",

              assinadaEm:
                agora,
            },
          });
      },
    );

    registroConcluido =
      true;

    return response.json({
      mensagem:
        "Documento assinado e registrado com sucesso.",

      nomeArquivo:
        nomeDownload,
    });
  }
  catch (erro) {
    if (
      caminhoCriado &&
      !registroConcluido
    ) {
      await fs.rm(
        caminhoCriado,
        {
          force:
            true,
        },
      ).catch(
        () => {},
      );
    }

    return responderErro(
      erro,
      response,
    );
  }
  finally {
    assinaturasEmAndamento.delete(
      documentoId,
    );
  }
}

export async function baixarPdfAssinadoLocal(
  request,
  response,
) {
  try {
    const documento =
      await prisma.documentoEmitido.findUnique({
        where: {
          id:
            String(
              request.params.id ||
              "",
            ),
        },

        select: {
          id: true,
          status: true,
          nomeArquivo: true,
          dadosSnapshot: true,
        },
      });

    if (!documento) {
      throw criarErro(
        "Documento não encontrado.",
        404,
        "DOCUMENTO_NAO_ENCONTRADO",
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
          assinatura.nomeArquivoInterno ||
          "",
        ),
      );

    if (!nomeInterno) {
      throw criarErro(
        "O arquivo assinado não foi localizado no documento.",
        404,
        "ARQUIVO_NAO_REGISTRADO",
      );
    }

    const caminho =
      await resolverArquivoClinicaAtual(
        SUBPASTA_PDFS,
        path.basename(
          nomeInterno,
        ),
      );

    if (!caminho) {
      const erroArquivo =
        new Error(
          "Arquivo assinado nao encontrado.",
        );
      erroArquivo.code =
        "ENOENT";
      throw erroArquivo;
    }

    response.setHeader(
      "Cache-Control",
      "no-store",
    );

    return response.download(
      caminho,
      documento.nomeArquivo ||
        "documento-assinado.pdf",
    );
  }
  catch (erro) {
    if (
      erro?.code ===
      "ENOENT"
    ) {
      return responderErro(
        criarErro(
          "O PDF assinado não foi encontrado no armazenamento.",
          404,
          "ARQUIVO_NAO_ENCONTRADO",
        ),
        response,
      );
    }

    return responderErro(
      erro,
      response,
    );
  }
}