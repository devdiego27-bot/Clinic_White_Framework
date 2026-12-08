import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import multer from "multer";

import prisma from "../lib/prisma-multiarea.js";

const PASTA_PDFS =
  path.join(
    process.cwd(),
    "storage",
    "planos-tratamento-odontologicos-assinados",
  );

const assinaturasEmAndamento =
  new Set();

const STATUS_PERMITIDOS =
  new Set([
    "APROVADO",
    "EM_EXECUCAO",
    "CONCLUIDO",
  ]);

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ASSINATURA_PLANO_ODONTOLOGICO",
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.status =
    status;

  erro.statusCode =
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
    "Erro na assinatura digital do plano odontológico:",
    {
      mensagem:
        erro?.message,

      codigo:
        erro?.codigo,

      status:
        erro?.status ||
        erro?.statusCode,
    },
  );

  return response
    .status(
      erro?.status ||
      erro?.statusCode ||
      500,
    )
    .json({
      erro:
        erro?.message ||
        "Não foi possível concluir a assinatura do plano odontológico.",

      codigo:
        erro?.codigo ||
        "ERRO_INTERNO_ASSINATURA_PLANO_ODONTOLOGICO",
    });
}

function texto(
  valor,
  padrao = "",
) {
  if (
    valor ===
      null ||
    valor ===
      undefined
  ) {
    return padrao;
  }

  const resultado =
    String(
      valor,
    ).trim();

  return resultado ||
    padrao;
}

function objetoSeguro(
  valor,
) {
  if (
    valor &&
    typeof valor ===
      "object" &&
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

function lerJsonSeguro(
  valor,
) {
  if (
    valor &&
    typeof valor ===
      "object" &&
    !Array.isArray(
      valor,
    )
  ) {
    return objetoSeguro(
      valor,
    );
  }

  const conteudo =
    texto(
      valor,
    );

  if (!conteudo) {
    return {};
  }

  try {
    return objetoSeguro(
      JSON.parse(
        conteudo,
      ),
    );
  }
  catch {
    throw criarErro(
      "Os dados do certificado digital são inválidos.",
      400,
      "CERTIFICADO_JSON_INVALIDO",
    );
  }
}

function nomeArquivoSeguro(
  valor,
) {
  return texto(
    valor,
    "plano-tratamento-odontologico",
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
      /^[-_]+|[-_]+$/g,
      "",
    )
    .slice(
      0,
      140,
    )
    .toLowerCase() ||
    "plano-tratamento-odontologico";
}

function normalizarNome(
  valor,
) {
  return texto(
    valor,
  )
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toUpperCase()
    .replace(
      /[^A-Z0-9]+/g,
      " ",
    )
    .trim();
}

function obterPartesNome(
  valor,
) {
  const partesIgnoradas =
    new Set([
      "CN",
      "CPF",
      "CNPJ",
      "CERTIFICADO",
      "DIGITAL",
      "ICP",
      "BRASIL",
      "PF",
    ]);

  return normalizarNome(
    valor,
  )
    .split(
      " ",
    )
    .map(
      (
        parte,
      ) =>
        parte.trim(),
    )
    .filter(
      (
        parte,
      ) =>
        parte.length >=
          2 &&
        !partesIgnoradas.has(
          parte,
        ) &&
        !/^\d+$/.test(
          parte,
        ),
    );
}

function nomesCompativeis(
  nomeUsuario,
  titularCertificado,
) {
  const usuarioNormalizado =
    normalizarNome(
      nomeUsuario,
    );

  const titularNormalizado =
    normalizarNome(
      titularCertificado,
    );

  if (
    !usuarioNormalizado ||
    !titularNormalizado
  ) {
    return false;
  }

  if (
    usuarioNormalizado ===
      titularNormalizado ||
    titularNormalizado.includes(
      usuarioNormalizado,
    ) ||
    usuarioNormalizado.includes(
      titularNormalizado,
    )
  ) {
    return true;
  }

  const partesUsuario =
    obterPartesNome(
      nomeUsuario,
    );

  const partesTitular =
    new Set(
      obterPartesNome(
        titularCertificado,
      ),
    );

  if (
    partesUsuario.length ===
      0 ||
    partesTitular.size ===
      0
  ) {
    return false;
  }

  const coincidencias =
    partesUsuario.filter(
      (
        parte,
      ) =>
        partesTitular.has(
          parte,
        ),
    ).length;

  const minimo =
    Math.min(
      2,
      partesUsuario.length,
    );

  return coincidencias >=
    minimo;
}

function gerarHash(
  conteudo,
) {
  return crypto
    .createHash(
      "sha256",
    )
    .update(
      conteudo,
    )
    .digest(
      "hex",
    );
}

function validarArquivoPdf(
  arquivo,
  nomeCampo,
) {
  if (
    !arquivo ||
    !Buffer.isBuffer(
      arquivo.buffer,
    ) ||
    arquivo.buffer.length ===
      0
  ) {
    throw criarErro(
      "O arquivo " +
        nomeCampo +
        " não foi enviado.",
      400,
      "PDF_OBRIGATORIO",
    );
  }

  const cabecalho =
    arquivo.buffer
      .subarray(
        0,
        5,
      )
      .toString(
        "ascii",
      );

  if (
    cabecalho !==
      "%PDF-"
  ) {
    throw criarErro(
      "O arquivo " +
        nomeCampo +
        " não é um PDF válido.",
      400,
      "ARQUIVO_NAO_PDF",
    );
  }
}

const uploadAssinatura =
  multer({
    storage:
      multer.memoryStorage(),

    limits: {
      files:
        2,

      fields:
        6,

      fieldSize:
        128 * 1024,

      fileSize:
        25 * 1024 * 1024,
    },

    fileFilter(
      request,
      file,
      callback,
    ) {
      const campoValido =
        [
          "pdfOriginal",
          "pdfAssinado",
        ].includes(
          file.fieldname,
        );

      const nome =
        texto(
          file.originalname,
        ).toLowerCase();

      const tipoValido =
        file.mimetype ===
          "application/pdf" ||
        nome.endsWith(
          ".pdf",
        );

      if (
        !campoValido ||
        !tipoValido
      ) {
        callback(
          criarErro(
            "Envie somente os arquivos PDF original e assinado.",
            400,
            "UPLOAD_ASSINATURA_INVALIDO",
          ),
        );

        return;
      }

      callback(
        null,
        true,
      );
    },
  });

export const receberAssinaturaPlanoTratamentoOdontologico =
  uploadAssinatura.fields([
    {
      name:
        "pdfOriginal",

      maxCount:
        1,
    },
    {
      name:
        "pdfAssinado",

      maxCount:
        1,
    },
  ]);

export async function registrarAssinaturaLocalPlanoTratamentoOdontologico(
  request,
  response,
) {
  const pacienteId =
    texto(
      request.params
        .pacienteId,
    );

  const planoId =
    texto(
      request.params
        .planoId,
    );

  let caminhoCriado =
    null;

  let registroConcluido =
    false;

  if (
    !pacienteId ||
    !planoId
  ) {
    return responderErro(
      criarErro(
        "Paciente e plano de tratamento são obrigatórios.",
        400,
        "IDENTIFICADORES_INVALIDOS",
      ),
      response,
    );
  }

  if (
    assinaturasEmAndamento.has(
      planoId,
    )
  ) {
    return responderErro(
      criarErro(
        "Já existe uma assinatura em andamento para este plano.",
        409,
        "ASSINATURA_EM_ANDAMENTO",
      ),
      response,
    );
  }

  assinaturasEmAndamento.add(
    planoId,
  );

  try {
    const pdfOriginal =
      request.files
        ?.pdfOriginal
        ?.[0];

    const pdfAssinado =
      request.files
        ?.pdfAssinado
        ?.[0];

    validarArquivoPdf(
      pdfOriginal,
      "PDF original",
    );

    validarArquivoPdf(
      pdfAssinado,
      "PDF assinado",
    );

    const metodoRecebido =
      texto(
        request.body
          ?.metodo,
      ).toUpperCase();

    const metodo =
      metodoRecebido ===
        "A1_INSTALADO"
        ? "A1"
        : metodoRecebido;

    if (
      ![
        "A1",
        "A3",
      ].includes(
        metodo,
      )
    ) {
      throw criarErro(
        "O método de assinatura deve ser A1 ou A3.",
        400,
        "METODO_ASSINATURA_INVALIDO",
      );
    }

    const certificado =
      lerJsonSeguro(
        request.body
          ?.certificadoJson,
      );

    const titular =
      texto(
        certificado.titular ||
        certificado.subject ||
        certificado.nome,
      );

    const emissor =
      texto(
        certificado.emissor ||
        certificado.issuer,
      );

    const thumbprint =
      texto(
        certificado.thumbprint ||
        certificado.impressaoDigital ||
        certificado.serial,
      );

    const padrao =
      texto(
        certificado.padrao,
        "PAdES Baseline-B",
      );

    const provedor =
      texto(
        certificado.provedor,
      );

    if (!titular) {
      throw criarErro(
        "O titular do certificado digital não foi informado.",
        400,
        "CERTIFICADO_SEM_TITULAR",
      );
    }

    const usuarioId =
      texto(
        request.usuario
          ?.id ||
        request.user
          ?.id ||
        request.usuarioId ||
        request.auth
          ?.usuarioId,
      );

    if (!usuarioId) {
      throw criarErro(
        "Não foi possível identificar o usuário autenticado.",
        401,
        "USUARIO_NAO_IDENTIFICADO",
      );
    }

    const [
      plano,
      usuario,
    ] =
      await Promise.all([
        prisma
          .planoTratamentoOdontologico
          .findUnique({
            where: {
              id:
                planoId,
            },

            include: {
              prontuario: {
                select: {
                  pacienteId:
                    true,

                  paciente: {
                    select: {
                      id:
                        true,

                      nome:
                        true,

                      cpf:
                        true,
                    },
                  },
                },
              },
            },
          }),

        prisma
          .usuario
          .findUnique({
            where: {
              id:
                usuarioId,
            },

            select: {
              id:
                true,

              nome:
                true,

              email:
                true,

              perfil:
                true,

              ativo:
                true,
            },
          }),
      ]);

    if (
      !plano ||
      plano.prontuario
        ?.pacienteId !==
        pacienteId
    ) {
      throw criarErro(
        "Plano de tratamento odontológico não encontrado para este paciente.",
        404,
        "PLANO_ODONTOLOGICO_NAO_ENCONTRADO",
      );
    }

    if (
      !usuario ||
      !usuario.ativo
    ) {
      throw criarErro(
        "O usuário autenticado não está disponível para assinar.",
        403,
        "USUARIO_INATIVO",
      );
    }

    if (
      ![
        "ADMIN",
        "PROFISSIONAL",
      ].includes(
        usuario.perfil,
      )
    ) {
      throw criarErro(
        "Seu perfil não possui permissão para assinar planos odontológicos.",
        403,
        "PERFIL_SEM_PERMISSAO",
      );
    }

    if (
      plano.assinadoProfissionalEm
    ) {
      throw criarErro(
        "Este plano de tratamento já possui assinatura profissional.",
        409,
        "PLANO_JA_ASSINADO",
      );
    }

    if (
      !plano.aceitePacienteEm
    ) {
      throw criarErro(
        "O aceite do paciente precisa ser registrado antes da assinatura profissional.",
        409,
        "PLANO_SEM_ACEITE",
      );
    }

    if (
      !STATUS_PERMITIDOS.has(
        plano.status,
      )
    ) {
      throw criarErro(
        "O status atual do plano não permite assinatura profissional.",
        409,
        "STATUS_PLANO_NAO_PERMITE_ASSINATURA",
      );
    }

    if (
      !nomesCompativeis(
        usuario.nome,
        titular,
      )
    ) {
      throw criarErro(
        "O titular do certificado não corresponde ao profissional autenticado.",
        403,
        "CERTIFICADO_INCOMPATIVEL",
      );
    }

    const hashPdfOriginal =
      gerarHash(
        pdfOriginal.buffer,
      );

    const hashPdfAssinado =
      gerarHash(
        pdfAssinado.buffer,
      );

    if (
      hashPdfOriginal ===
        hashPdfAssinado
    ) {
      throw criarErro(
        "O arquivo retornado não contém uma assinatura digital diferente do PDF original.",
        400,
        "PDF_NAO_ASSINADO",
      );
    }

    const agora =
      new Date();

    const nomeInterno =
      [
        plano.id,
        Date.now(),
        crypto.randomUUID(),
      ].join(
        "-",
      ) +
      ".pdf";

    const nomePaciente =
      texto(
        plano.prontuario
          ?.paciente
          ?.nome,
        "paciente",
      );

    const dataDocumento =
      agora
        .toISOString()
        .slice(
          0,
          10,
        );

    const nomeDownload =
      nomeArquivoSeguro(
        [
          "plano-tratamento-odontologico",
          nomePaciente,
          dataDocumento,
          "assinado",
        ].join(
          "-",
        ),
      ) +
      ".pdf";

    await fs.mkdir(
      PASTA_PDFS,
      {
        recursive:
          true,
      },
    );

    caminhoCriado =
      path.join(
        PASTA_PDFS,
        nomeInterno,
      );

    await fs.writeFile(
      caminhoCriado,
      pdfAssinado.buffer,
    );

    const snapshot =
      objetoSeguro(
        plano.dadosSnapshot,
      );

    const urlDownload =
      "/api/pacientes/" +
      pacienteId +
      "/odontologia/planos-tratamento/" +
      planoId +
      "/pdf-assinado-local";

    const assinaturaDigital = {
      tipoDocumento:
        "PLANO_TRATAMENTO_ODONTOLOGICO",

      metodo,

      padrao,

      provedor,

      assinadoEm:
        agora.toISOString(),

      assinadoPor: {
        usuarioId:
          usuario.id,

        nome:
          usuario.nome,

        email:
          usuario.email,
      },

      certificado: {
        titular,
        emissor,
        thumbprint,
      },

      integridade: {
        hashPdfOriginal,
        hashPdfAssinado,
      },

      arquivo: {
        nomeArquivoInterno:
          nomeInterno,

        nomeArquivoDownload:
          nomeDownload,

        tamanho:
          pdfAssinado.buffer.length,

        mimeType:
          "application/pdf",
      },
    };

    const planoAtualizado =
      await prisma
        .planoTratamentoOdontologico
        .update({
          where: {
            id:
              plano.id,
          },

          data: {
            assinadoProfissionalEm:
              agora,

            pdfUrl:
              urlDownload,

            nomeArquivo:
              nomeDownload,

            certificadoTitular:
              titular,

            certificadoEmissor:
              emissor ||
              null,

            certificadoThumbprint:
              thumbprint ||
              null,

            assinaturaPadrao:
              padrao,

            assinaturaProfissionalUrl:
              urlDownload,

            dadosSnapshot: {
              ...snapshot,
              assinaturaDigital,
            },
          },
        });

    registroConcluido =
      true;

    return response.json({
      mensagem:
        "Plano de tratamento assinado e registrado com sucesso.",

      nomeArquivo:
        nomeDownload,

      plano:
        planoAtualizado,
    });
  }
  catch (erro) {
    if (
      caminhoCriado &&
      !registroConcluido
    ) {
      await fs
        .unlink(
          caminhoCriado,
        )
        .catch(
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
      planoId,
    );
  }
}

export async function baixarPdfAssinadoPlanoTratamentoOdontologico(
  request,
  response,
) {
  try {
    const pacienteId =
      texto(
        request.params
          .pacienteId,
      );

    const planoId =
      texto(
        request.params
          .planoId,
      );

    if (
      !pacienteId ||
      !planoId
    ) {
      throw criarErro(
        "Paciente e plano de tratamento são obrigatórios.",
        400,
        "IDENTIFICADORES_INVALIDOS",
      );
    }

    const plano =
      await prisma
        .planoTratamentoOdontologico
        .findUnique({
          where: {
            id:
              planoId,
          },

          select: {
            id:
              true,

            assinadoProfissionalEm:
              true,

            nomeArquivo:
              true,

            dadosSnapshot:
              true,

            prontuario: {
              select: {
                pacienteId:
                  true,
              },
            },
          },
        });

    if (
      !plano ||
      plano.prontuario
        ?.pacienteId !==
        pacienteId
    ) {
      throw criarErro(
        "Plano de tratamento odontológico não encontrado para este paciente.",
        404,
        "PLANO_ODONTOLOGICO_NAO_ENCONTRADO",
      );
    }

    if (
      !plano.assinadoProfissionalEm
    ) {
      throw criarErro(
        "Este plano ainda não possui um PDF assinado.",
        409,
        "PLANO_NAO_ASSINADO",
      );
    }

    const snapshot =
      objetoSeguro(
        plano.dadosSnapshot,
      );

    const assinaturaDigital =
      objetoSeguro(
        snapshot.assinaturaDigital,
      );

    const arquivo =
      objetoSeguro(
        assinaturaDigital.arquivo,
      );

    const nomeInterno =
      texto(
        arquivo.nomeArquivoInterno,
      );

    if (!nomeInterno) {
      throw criarErro(
        "O arquivo assinado não foi localizado no registro do plano.",
        404,
        "ARQUIVO_NAO_REGISTRADO",
      );
    }

    const caminho =
      path.join(
        PASTA_PDFS,
        path.basename(
          nomeInterno,
        ),
      );

    await fs.access(
      caminho,
    );

    response.setHeader(
      "Cache-Control",
      "no-store",
    );

    return response.download(
      caminho,
      plano.nomeArquivo ||
        "plano-tratamento-odontologico-assinado.pdf",
    );
  }
  catch (erro) {
    if (
      erro?.code ===
        "ENOENT"
    ) {
      return responderErro(
        criarErro(
          "O PDF assinado do plano não foi encontrado no armazenamento.",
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