import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import prisma from "../lib/prisma-multiarea.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const pastaAtual =
  path.dirname(
    arquivoAtual,
  );

const PASTA_BACKEND =
  path.resolve(
    pastaAtual,
    "../..",
  );

const PASTA_PDFS =
  path.join(
    PASTA_BACKEND,
    "storage",
    "anamneses-odontologicas-assinadas",
  );

const assinaturasEmAndamento =
  new Set();

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ASSINATURA_ANAMNESE_ODONTOLOGICA",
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
    "Erro na assinatura digital da anamnese odontológica:",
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
        "Não foi possível concluir a assinatura da anamnese odontológica.",

      codigo:
        erro?.codigo ||
        "ERRO_INTERNO_ASSINATURA_ANAMNESE_ODONTOLOGICA",
    });
}

function texto(
  valor,
  padrao = "",
) {
  if (
    valor === null ||
    valor === undefined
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

function nomeArquivoSeguro(
  valor,
) {
  return texto(
    valor,
    "anamnese-odontologica",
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
      120,
    )
    .toLowerCase() ||
    "anamnese-odontologica";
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
      /[^A-Z\s]/g,
      " ",
    )
    .replace(
      /\s+/g,
      " ",
    )
    .trim();
}

function obterPartesNome(
  valor,
) {
  const ignoradas =
    new Set([
      "DR",
      "DRA",
      "DE",
      "DA",
      "DAS",
      "DO",
      "DOS",
      "E",
    ]);

  return normalizarNome(
    valor,
  )
    .split(
      " ",
    )
    .filter(
      (
        parte,
      ) =>
        parte.length >=
          3 &&
        !ignoradas.has(
          parte,
        ),
    );
}

function nomesCompativeis(
  nomeUsuario,
  titularCertificado,
) {
  const partesUsuario =
    obterPartesNome(
      nomeUsuario,
    );

  const partesCertificado =
    obterPartesNome(
      titularCertificado,
    );

  if (
    partesUsuario.length ===
      0 ||
    partesCertificado.length ===
      0
  ) {
    return false;
  }

  const conjuntoCertificado =
    new Set(
      partesCertificado,
    );

  const partesComuns =
    partesUsuario.filter(
      (
        parte,
      ) =>
        conjuntoCertificado.has(
          parte,
        ),
    );

  if (
    partesUsuario.length ===
      1
  ) {
    return partesComuns.length ===
      1;
  }

  return partesComuns.length >=
    Math.min(
      2,
      partesUsuario.length,
    );
}

function obterArquivo(
  request,
  nomeCampo,
) {
  const arquivos =
    request.files;

  if (
    !arquivos ||
    Array.isArray(
      arquivos,
    )
  ) {
    return null;
  }

  const lista =
    arquivos[
      nomeCampo
    ];

  if (
    !Array.isArray(
      lista,
    )
  ) {
    return null;
  }

  return lista[0] ||
    null;
}

function validarPdf(
  arquivo,
  nomeAmigavel,
) {
  if (
    !arquivo ||
    !Buffer.isBuffer(
      arquivo.buffer,
    )
  ) {
    throw criarErro(
      `${nomeAmigavel} não foi recebido.`,
      400,
      "PDF_NAO_RECEBIDO",
    );
  }

  if (
    arquivo.buffer.length <
      5
  ) {
    throw criarErro(
      `${nomeAmigavel} é inválido.`,
      400,
      "PDF_INVALIDO",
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
      `${nomeAmigavel} não possui um formato PDF válido.`,
      400,
      "FORMATO_PDF_INVALIDO",
    );
  }
}

function interpretarCertificado(
  valor,
) {
  try {
    const certificado =
      JSON.parse(
        texto(
          valor,
          "{}",
        ),
      );

    if (
      !certificado ||
      typeof certificado !==
        "object" ||
      Array.isArray(
        certificado,
      )
    ) {
      throw new Error(
        "Estrutura inválida.",
      );
    }

    return certificado;
  }
  catch {
    throw criarErro(
      "Os dados públicos do certificado são inválidos.",
      400,
      "CERTIFICADO_INVALIDO",
    );
  }
}

function gerarHash(
  buffer,
) {
  return crypto
    .createHash(
      "sha256",
    )
    .update(
      buffer,
    )
    .digest(
      "hex",
    );
}

export async function registrarAssinaturaLocalAnamneseOdontologica(
  request,
  response,
) {
  const pacienteId =
    texto(
      request.params.pacienteId,
    );

  const anamneseId =
    texto(
      request.params.id,
    );

  const chaveAssinatura =
    `${pacienteId}:${anamneseId}`;

  let caminhoCriado =
    null;

  let registroConcluido =
    false;

  try {
    if (
      !pacienteId ||
      !anamneseId
    ) {
      throw criarErro(
        "Paciente e anamnese odontológica são obrigatórios.",
        400,
        "IDENTIFICADORES_INVALIDOS",
      );
    }

    if (
      assinaturasEmAndamento.has(
        chaveAssinatura,
      )
    ) {
      throw criarErro(
        "Já existe uma assinatura em andamento para esta anamnese odontológica.",
        409,
        "ASSINATURA_EM_ANDAMENTO",
      );
    }

    assinaturasEmAndamento.add(
      chaveAssinatura,
    );

    const pdfOriginal =
      obterArquivo(
        request,
        "pdfOriginal",
      );

    const pdfAssinado =
      obterArquivo(
        request,
        "pdfAssinado",
      );

    validarPdf(
      pdfOriginal,
      "O PDF original",
    );

    validarPdf(
      pdfAssinado,
      "O PDF assinado",
    );

    const certificado =
      interpretarCertificado(
        request.body
          ?.certificadoJson,
      );

    const metodo =
      texto(
        request.body
          ?.metodo,
        "A1_INSTALADO",
      );

    const titular =
      texto(
        certificado.titular,
      );

    const emissor =
      texto(
        certificado.emissor,
      );

    const thumbprint =
      texto(
        certificado.thumbprint,
      );

    const padrao =
      texto(
        certificado.padrao,
        "PADES_BASELINE_B",
      );

    const provedor =
      texto(
        certificado.provedor,
        "WINDOWS_MSCAPI",
      );

    if (
      !titular ||
      !emissor ||
      !thumbprint
    ) {
      throw criarErro(
        "O certificado não retornou titular, emissor ou impressão digital.",
        400,
        "CERTIFICADO_INCOMPLETO",
      );
    }

    const usuarioId =
      request.usuario
        ?.id;

    if (!usuarioId) {
      throw criarErro(
        "Não foi possível identificar o usuário autenticado.",
        401,
        "USUARIO_NAO_IDENTIFICADO",
      );
    }

    const [
      anamnese,
      usuario,
    ] =
      await Promise.all([
        prisma
          .anamneseOdontologica
          .findFirst({
            where: {
              id:
                anamneseId,

              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },

            include: {
              paciente: {
                select: {
                  id:
                    true,

                  nome:
                    true,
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

    if (!anamnese) {
      throw criarErro(
        "Anamnese odontológica não encontrada para este paciente.",
        404,
        "ANAMNESE_ODONTOLOGICA_NAO_ENCONTRADA",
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
        "Seu perfil não possui permissão para assinar anamneses odontológicas.",
        403,
        "PERFIL_SEM_PERMISSAO",
      );
    }

    if (
      anamnese.status ===
      "ASSINADA"
    ) {
      throw criarErro(
        "Esta anamnese odontológica já está assinada.",
        409,
        "ANAMNESE_JA_ASSINADA",
      );
    }

    if (
      anamnese.status ===
      "CANCELADA"
    ) {
      throw criarErro(
        "Uma anamnese odontológica cancelada não pode ser assinada.",
        409,
        "ANAMNESE_CANCELADA",
      );
    }

    if (
      anamnese.status !==
      "FINALIZADA"
    ) {
      throw criarErro(
        "A anamnese odontológica precisa estar finalizada antes da assinatura.",
        409,
        "ANAMNESE_NAO_FINALIZADA",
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
        anamnese.id,
        Date.now(),
        crypto.randomUUID(),
      ].join(
        "-",
      ) +
      ".pdf";

    const nomeDownload =
      nomeArquivoSeguro(
        [
          "anamnese-odontologica",
          anamnese.paciente
            ?.nome ||
            "paciente",
          "versao",
          anamnese.versao,
          "assinada",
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
      {
        flag:
          "wx",
      },
    );

    const snapshot =
      objetoSeguro(
        anamnese.dadosSnapshot,
      );

    const rotaPdf =
      `/api/pacientes/${pacienteId}/odontologia/anamneses/${anamnese.id}/pdf-assinado-local`;

    const assinaturaDigital = {
      metodo,

      origem:
        "ASSINADOR_LOCAL_MARCELLAERP",

      tipoDocumento:
        "ANAMNESE_ODONTOLOGICA",

      versao:
        anamnese.versao,

      assinadoEm:
        agora.toISOString(),

      padrao,
      provedor,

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
        titular,
        emissor,
        thumbprint,

        fingerprintSha256:
          texto(
            certificado.fingerprintSha256,
          ),

        validoDe:
          texto(
            certificado.validoDe,
          ),

        validoAte:
          texto(
            certificado.validoAte,
          ),

        algoritmo:
          texto(
            certificado.algoritmo,
          ),
      },

      arquivo: {
        nomeArquivoInterno:
          nomeInterno,

        nomeArquivoDownload:
          nomeDownload,

        tamanhoOriginal:
          pdfOriginal.buffer.length,

        tamanhoAssinado:
          pdfAssinado.buffer.length,

        hashConteudoFinalizado:
          anamnese.hashDocumento,

        hashPdfOriginal,
        hashPdfAssinado,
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

    const anamneseAtualizada =
      await prisma
        .anamneseOdontologica
        .update({
          where: {
            id:
              anamnese.id,
          },

          data: {
            status:
              "ASSINADA",

            assinadoProfissionalEm:
              agora,

            pdfUrl:
              rotaPdf,

            nomeArquivo:
              nomeDownload,

            hashDocumento:
              hashPdfAssinado,

            certificadoTitular:
              titular,

            certificadoEmissor:
              emissor,

            certificadoThumbprint:
              thumbprint,

            assinaturaPadrao:
              padrao,

            assinaturaProfissionalUrl:
              rotaPdf,

            dadosSnapshot: {
              ...snapshot,
              assinaturaDigital,
            },
          },

          include: {
            paciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                cpf:
                  true,

                dataNascimento:
                  true,

                telefone:
                  true,

                whatsapp:
                  true,
              },
            },

            versoes: {
              orderBy: {
                numero:
                  "desc",
              },
            },
          },
        });

    registroConcluido =
      true;

    return response.json({
      mensagem:
        "Anamnese odontológica assinada e registrada com sucesso.",

      nomeArquivo:
        nomeDownload,

      anamnese:
        anamneseAtualizada,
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
      chaveAssinatura,
    );
  }
}

export async function baixarPdfAssinadoAnamneseOdontologica(
  request,
  response,
) {
  try {
    const pacienteId =
      texto(
        request.params.pacienteId,
      );

    const anamneseId =
      texto(
        request.params.id,
      );

    if (
      !pacienteId ||
      !anamneseId
    ) {
      throw criarErro(
        "Paciente e anamnese odontológica são obrigatórios.",
        400,
        "IDENTIFICADORES_INVALIDOS",
      );
    }

    const anamnese =
      await prisma
        .anamneseOdontologica
        .findFirst({
          where: {
            id:
              anamneseId,

            pacienteId,

            areaSistema:
              AREA_ODONTOLOGIA,
          },

          select: {
            id:
              true,

            status:
              true,

            nomeArquivo:
              true,

            dadosSnapshot:
              true,
          },
        });

    if (!anamnese) {
      throw criarErro(
        "Anamnese odontológica não encontrada para este paciente.",
        404,
        "ANAMNESE_ODONTOLOGICA_NAO_ENCONTRADA",
      );
    }

    if (
      anamnese.status !==
      "ASSINADA"
    ) {
      throw criarErro(
        "Esta anamnese odontológica ainda não possui um PDF assinado.",
        409,
        "ANAMNESE_NAO_ASSINADA",
      );
    }

    const snapshot =
      objetoSeguro(
        anamnese.dadosSnapshot,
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
        "O arquivo assinado não foi localizado no registro da anamnese odontológica.",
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
      anamnese.nomeArquivo ||
        "anamnese-odontologica-assinada.pdf",
    );
  }
  catch (erro) {
    if (
      erro?.code ===
      "ENOENT"
    ) {
      return responderErro(
        criarErro(
          "O PDF assinado da anamnese odontológica não foi encontrado no armazenamento.",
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