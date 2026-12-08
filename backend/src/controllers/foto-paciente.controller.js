import {
  randomUUID,
} from "node:crypto";

import fs from "node:fs/promises";
import path from "node:path";

import prisma from "../lib/prisma-multiarea.js";

import {
  baixarBufferStorage,
  ehReferenciaStorage,
  removerObjetoStorage,
  salvarBufferStorage,
  storageClinicoDisponivel,
} from "../lib/storage-clinico.js";

const tiposPermitidos =
  new Set([
    "ANTES",
    "DEPOIS",
    "FRONTAL",
    "PERFIL",
    "ANGULO_45",
    "SORRISO",
    "INTRAORAL",
    "OUTRA",
  ]);

const mimeSeguroPorExtensao =
  new Map([
    [
      ".jpg",
      "image/jpeg",
    ],
    [
      ".jpeg",
      "image/jpeg",
    ],
    [
      ".png",
      "image/png",
    ],
    [
      ".webp",
      "image/webp",
    ],
    [
      ".heic",
      "image/heic",
    ],
    [
      ".heif",
      "image/heif",
    ],
  ]);

function obterMimeSeguro(
  arquivoNome,
) {
  const extensao =
    path
      .extname(
        String(
          arquivoNome ||
          "",
        ),
      )
      .toLowerCase();

  return (
    mimeSeguroPorExtensao.get(
      extensao,
    ) ||
    "application/octet-stream"
  );
}

function nomeArquivoSeguro(
  original,
) {
  const extensao =
    path
      .extname(
        String(
          original ||
          "",
        ),
      )
      .toLowerCase();

  const nomeSemExtensao =
    path.basename(
      String(
        original ||
        "foto",
      ),
      extensao,
    );

  const base =
    nomeSemExtensao
      .normalize(
        "NFD",
      )
      .replace(
        /[\u0300-\u036f]/g,
        "",
      )
      .replace(
        /[^a-zA-Z0-9._-]/g,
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
      .toLowerCase()
      .slice(
        0,
        80,
      ) ||
    "foto";

  return (
    `${Date.now()}-` +
    `${randomUUID()}-` +
    `${base}${extensao}`
  );
}

function normalizarArea(
  valor,
) {
  const area =
    String(
      valor ||
      "",
    )
      .trim()
      .toUpperCase();

  if (
    ![
      "ODONTOLOGIA",
      "HARMONIZACAO",
    ].includes(
      area,
    )
  ) {
    const erro =
      new Error(
        "Area clinica invalida para armazenamento da foto.",
      );

    erro.statusCode =
      400;

    erro.codigo =
      "AREA_STORAGE_INVALIDA";

    throw erro;
  }

  return area;
}

function montarUrlApiFoto(
  id,
) {
  return `/api/fotos/${id}/arquivo`;
}

function serializarFoto(
  foto,
) {
  if (!foto) {
    return foto;
  }

  return {
    ...foto,

    arquivoUrl:
      montarUrlApiFoto(
        foto.id,
      ),
  };
}

function montarCaminhoSeguroFotoLocal(
  foto,
) {
  const pacienteId =
    String(
      foto?.pacienteId ||
      "",
    );

  const arquivoNome =
    String(
      foto?.arquivoNome ||
      "",
    );

  const nomeBase =
    path.basename(
      arquivoNome,
    );

  if (
    !pacienteId ||
    !arquivoNome ||
    nomeBase !==
      arquivoNome
  ) {
    const erro =
      new Error(
        "Referencia de arquivo invalida.",
      );

    erro.code =
      "ARQUIVO_FOTO_INVALIDO";

    throw erro;
  }

  const pastaPaciente =
    path.resolve(
      "uploads",
      "pacientes",
      pacienteId,
    );

  const caminho =
    path.resolve(
      pastaPaciente,
      nomeBase,
    );

  const prefixo =
    pastaPaciente.endsWith(
      path.sep,
    )
      ? pastaPaciente
      : pastaPaciente +
        path.sep;

  if (
    caminho !==
      pastaPaciente &&
    !caminho.startsWith(
      prefixo,
    )
  ) {
    const erro =
      new Error(
        "Referencia de arquivo invalida.",
      );

    erro.code =
      "ARQUIVO_FOTO_INVALIDO";

    throw erro;
  }

  return caminho;
}

function textoOuNull(
  valor,
) {
  if (
    typeof valor !==
      "string"
  ) {
    return valor ??
      null;
  }

  const texto =
    valor.trim();

  return texto ||
    null;
}

function normalizarTipo(
  valor,
) {
  const tipo =
    String(
      valor ||
      "OUTRA",
    )
      .trim()
      .toUpperCase();

  if (
    !tiposPermitidos.has(
      tipo,
    )
  ) {
    throw new Error(
      "Tipo de foto inválido.",
    );
  }

  return tipo;
}

function converterData(
  valor,
) {
  if (!valor) {
    return new Date();
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw new Error(
      "Data da foto inválida.",
    );
  }

  return data;
}

function montarUrlArquivoLocal(
  pacienteId,
  arquivoNome,
) {
  return (
    `/uploads/pacientes/` +
    `${pacienteId}/` +
    `${arquivoNome}`
  );
}

function montarCaminhoFisicoLocal(
  arquivoUrl,
) {
  const caminhoRelativo =
    String(
      arquivoUrl ||
      "",
    )
      .replace(
        /^\/+/,
        "",
      )
      .split(
        "/",
      )
      .join(
        path.sep,
      );

  return path.resolve(
    caminhoRelativo,
  );
}

async function persistirFoto({
  request,
  arquivo,
  pacienteId,
  arquivoNome,
}) {
  if (
    storageClinicoDisponivel()
  ) {
    const area =
      normalizarArea(
        request.areaAtiva ||
        request.usuario
          ?.areaAtiva,
      );

    const caminhoStorage =
      [
        area.toLowerCase(),
        "pacientes",
        pacienteId,
        "fotos",
        arquivoNome,
      ].join(
        "/",
      );

    return {
      referencia:
        await salvarBufferStorage({
          caminho:
            caminhoStorage,

          conteudo:
            arquivo.buffer,

          mimeType:
            arquivo.mimetype,

          upsert:
            false,
        }),

      local:
        false,
    };
  }

  const pasta =
    path.resolve(
      "uploads",
      "pacientes",
      pacienteId,
    );

  await fs.mkdir(
    pasta,
    {
      recursive:
        true,
    },
  );

  const caminho =
    path.join(
      pasta,
      arquivoNome,
    );

  await fs.writeFile(
    caminho,
    arquivo.buffer,
    {
      flag:
        "wx",
    },
  );

  return {
    referencia:
      montarUrlArquivoLocal(
        pacienteId,
        arquivoNome,
      ),

    local:
      true,
  };
}

async function apagarArquivoSilenciosamente(
  referencia,
) {
  if (!referencia) {
    return;
  }

  try {
    if (
      ehReferenciaStorage(
        referencia,
      )
    ) {
      await removerObjetoStorage(
        referencia,
      );

      return;
    }

    await fs.unlink(
      montarCaminhoFisicoLocal(
        referencia,
      ),
    );
  }
  catch (error) {
    if (
      error?.code !==
        "ENOENT"
    ) {
      console.error(
        "Nao foi possivel apagar o arquivo clinico:",
        {
          codigo:
            error?.codigo ||
            error?.code,

          mensagem:
            error?.message,
        },
      );
    }
  }
}

function tratarErro(
  error,
  response,
) {
  console.error(
    "Erro em foto de paciente:",
    {
      codigo:
        error?.codigo ||
        error?.code,

      mensagem:
        error?.message,

      status:
        error?.statusCode ||
        error?.status,
    },
  );

  if (
    error.code ===
      "P2025"
  ) {
    return response
      .status(
        404,
      )
      .json({
        erro:
          "Foto não encontrada.",
      });
  }

  if (
    error.code ===
      "P2003"
  ) {
    return response
      .status(
        400,
      )
      .json({
        erro:
          "Paciente inválido ou inexistente.",
      });
  }

  if (
    error.code ===
      "LIMIT_FILE_SIZE"
  ) {
    return response
      .status(
        400,
      )
      .json({
        erro:
          "A imagem deve possuir no máximo 10 MB.",
      });
  }

  if (
    String(
      error?.codigo ||
      "",
    ).startsWith(
      "STORAGE_",
    )
  ) {
    return response
      .status(
        Number(
          error?.statusCode ||
          error?.status ||
          503,
        ),
      )
      .json({
        erro:
          "O armazenamento clínico está temporariamente indisponível.",

        codigo:
          error.codigo,
      });
  }

  return response
    .status(
      Number(
        error?.statusCode ||
        error?.status ||
        500,
      ),
    )
    .json({
      erro:
        error?.statusCode &&
        error.statusCode < 500
          ? error.message
          : "Nao foi possivel processar a foto.",
    });
}

export async function listarFotosPaciente(
  request,
  response,
) {
  try {
    const fotos =
      await prisma
        .fotoPaciente
        .findMany({
          where: {
            pacienteId:
              request.params
                .pacienteId,
          },

          orderBy: [
            {
              dataFoto:
                "desc",
            },
            {
              createdAt:
                "desc",
            },
          ],
        });

    return response.json(
      fotos.map(
        serializarFoto,
      ),
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarFotoPaciente(
  request,
  response,
) {
  try {
    const foto =
      await prisma
        .fotoPaciente
        .findUnique({
          where: {
            id:
              request.params.id,
          },
        });

    if (!foto) {
      return response
        .status(
          404,
        )
        .json({
          erro:
            "Foto não encontrada.",
        });
    }

    return response.json(
      serializarFoto(
        foto,
      ),
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function baixarArquivoFotoPaciente(
  request,
  response,
) {
  try {
    const foto =
      await prisma
        .fotoPaciente
        .findUnique({
          where: {
            id:
              request.params.id,
          },

          select: {
            id:
              true,

            pacienteId:
              true,

            arquivoNome:
              true,

            arquivoUrl:
              true,

            mimeType:
              true,
          },
        });

    if (!foto) {
      return response
        .status(
          404,
        )
        .json({
          erro:
            "Foto nao encontrada.",
        });
    }

    let conteudo;

    if (
      ehReferenciaStorage(
        foto.arquivoUrl,
      )
    ) {
      try {
        conteudo =
          await baixarBufferStorage(
            foto.arquivoUrl,
          );
      }
      catch (error) {
        if (
          error?.statusCode ===
            404
        ) {
          return response
            .status(
              404,
            )
            .json({
              erro:
                "Arquivo da foto nao encontrado.",
            });
        }

        throw error;
      }
    }
    else {
      const caminho =
        montarCaminhoSeguroFotoLocal(
          foto,
        );

      try {
        conteudo =
          await fs.readFile(
            caminho,
          );
      }
      catch (error) {
        if (
          error?.code ===
            "ENOENT"
        ) {
          return response
            .status(
              404,
            )
            .json({
              erro:
                "Arquivo da foto nao encontrado.",
            });
        }

        throw error;
      }
    }

    response.setHeader(
      "Cache-Control",
      "private, no-store",
    );

    response.setHeader(
      "Pragma",
      "no-cache",
    );

    response.setHeader(
      "Content-Type",
      foto.mimeType ||
      obterMimeSeguro(
        foto.arquivoNome,
      ),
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

    return response
      .status(
        200,
      )
      .send(
        conteudo,
      );
  }
  catch (error) {
    if (
      error?.code ===
        "ARQUIVO_FOTO_INVALIDO"
    ) {
      return response
        .status(
          404,
        )
        .json({
          erro:
            "Arquivo da foto nao encontrado.",
        });
    }

    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarFotoPaciente(
  request,
  response,
) {
  const arquivoRecebido =
    request.file;

  let referenciaPersistida =
    null;

  try {
    const pacienteId =
      request.params
        .pacienteId;

    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id:
              pacienteId,
          },

          select: {
            id:
              true,
          },
        });

    if (!paciente) {
      return response
        .status(
          404,
        )
        .json({
          erro:
            "Paciente não encontrado.",
        });
    }

    if (
      !arquivoRecebido ||
      !arquivoRecebido.buffer
    ) {
      return response
        .status(
          400,
        )
        .json({
          erro:
            "Selecione uma imagem para enviar.",
        });
    }

    const fotoId =
      randomUUID();

    const arquivoNome =
      nomeArquivoSeguro(
        arquivoRecebido
          .originalname,
      );

    const persistencia =
      await persistirFoto({
        request,
        arquivo:
          arquivoRecebido,
        pacienteId,
        arquivoNome,
      });

    referenciaPersistida =
      persistencia.referencia;

    const foto =
      await prisma
        .fotoPaciente
        .create({
          data: {
            id:
              fotoId,

            pacienteId,

            tipo:
              normalizarTipo(
                request.body.tipo,
              ),

            titulo:
              textoOuNull(
                request.body.titulo,
              ),

            descricao:
              textoOuNull(
                request.body.descricao,
              ),

            dataFoto:
              converterData(
                request.body.dataFoto,
              ),

            arquivoNome,

            arquivoOriginal:
              arquivoRecebido
                .originalname,

            arquivoUrl:
              referenciaPersistida,

            mimeType:
              arquivoRecebido
                .mimetype,

            tamanhoBytes:
              arquivoRecebido
                .size,
          },
        });

    referenciaPersistida =
      null;

    return response
      .status(
        201,
      )
      .json(
        serializarFoto(
          foto,
        ),
      );
  }
  catch (error) {
    if (
      referenciaPersistida
    ) {
      await apagarArquivoSilenciosamente(
        referenciaPersistida,
      );
    }

    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarFotoPaciente(
  request,
  response,
) {
  try {
    const dados = {};

    if (
      Object.prototype
        .hasOwnProperty
        .call(
          request.body,
          "tipo",
        )
    ) {
      dados.tipo =
        normalizarTipo(
          request.body.tipo,
        );
    }

    if (
      Object.prototype
        .hasOwnProperty
        .call(
          request.body,
          "titulo",
        )
    ) {
      dados.titulo =
        textoOuNull(
          request.body.titulo,
        );
    }

    if (
      Object.prototype
        .hasOwnProperty
        .call(
          request.body,
          "descricao",
        )
    ) {
      dados.descricao =
        textoOuNull(
          request.body
            .descricao,
        );
    }

    if (
      Object.prototype
        .hasOwnProperty
        .call(
          request.body,
          "dataFoto",
        )
    ) {
      dados.dataFoto =
        converterData(
          request.body
            .dataFoto,
        );
    }

    const foto =
      await prisma
        .fotoPaciente
        .update({
          where: {
            id:
              request.params.id,
          },

          data:
            dados,
        });

    return response.json(
      serializarFoto(
        foto,
      ),
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirFotoPaciente(
  request,
  response,
) {
  try {
    const foto =
      await prisma
        .fotoPaciente
        .findUnique({
          where: {
            id:
              request.params.id,
          },
        });

    if (!foto) {
      return response
        .status(
          404,
        )
        .json({
          erro:
            "Foto não encontrada.",
        });
    }

    await prisma
      .fotoPaciente
      .delete({
        where: {
          id:
            foto.id,
        },
      });

    await apagarArquivoSilenciosamente(
      foto.arquivoUrl,
    );

    return response
      .status(
        204,
      )
      .send();
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
