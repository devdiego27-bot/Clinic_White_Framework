import prisma from "../lib/prisma.js";
import { filtroNomePorTermos } from "../utils/normalizacao-texto.js";

const statusPermitidos = new Set([
  "ATIVO",
  "INATIVO",
  "PERDIDO",
]);

const classificacoesPermitidas = new Set([
  "PADRAO",
  "BRONZE",
  "PRATA",
  "OURO",
  "VIP",
]);

const preferenciasContatoPermitidas = new Set([
  "WHATSAPP",
  "TELEFONE",
  "EMAIL",
  "INSTAGRAM",
  "NAO_CONTATAR",
]);

/* PACIENTE_MULTIAREA_V11 */

const areasPacientePermitidas = new Set([
  "HARMONIZACAO",
  "ODONTOLOGIA",
]);

const camposTexto = [
  "nome",
  "cpf",
  "rg",
  "sexo",
  "telefone",
  "whatsapp",
  "email",
  "instagram",
  "profissao",
  "estadoCivil",
  "cep",
  "rua",
  "numero",
  "bairro",
  "cidade",
  "estado",
  "complemento",
  "origemPacienteId",
  "indicadorNome",
  "campanhaOrigem",
  "observacaoOrigem",
  "responsavelAtendimentoId",
  "motivoInatividade",
  "motivoPerda",
  "observacoes",
];

const camposData = [
  {
    nome: "dataNascimento",
    rotulo: "Data de nascimento",
  },
  {
    nome: "dataUltimoContato",
    rotulo: "Data do último contato",
  },
  {
    nome: "dataPrevistaRetorno",
    rotulo: "Data prevista para retorno",
  },
];

const relacionamentosPaciente = {
  areasAtendimento: {
    select: {
      areaSistema: true,
    },

    orderBy: {
      areaSistema: "asc",
    },
  },

  origemPaciente: {
    select: {
      id: true,
      nome: true,
      codigo: true,
      grupo: true,
      canal: true,
    },
  },

  responsavelAtendimento: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
    },
  },
};

function criarErroPaciente(
  mensagem,
  statusCode = 400,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  return erro;
}

function obterAreaPaciente(
  request,
) {
  const area =
    String(
      request.headers[
        "x-clinica-area"
      ] ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    !areasPacientePermitidas.has(
      area,
    )
  ) {
    throw criarErroPaciente(
      "Nao foi possivel identificar o ambiente ativo da requisicao.",
      400,
    );
  }

  return area;
}

function criarFiltroAreaPaciente(
  areaSistema,
) {
  return {
    areasAtendimento: {
      some: {
        areaSistema,
      },
    },
  };
}

function normalizarAreasPaciente(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    !Array.isArray(
      valor,
    )
  ) {
    throw criarErroPaciente(
      "As areas do paciente devem ser enviadas em uma lista.",
      400,
    );
  }

  const areas =
    [
      ...new Set(
        valor.map(
          (
            area,
          ) =>
            String(
              area,
            )
              .trim()
              .toUpperCase(),
        ),
      ),
    ];

  /*
   * Lista vazia equivale a ausencia: o cadastro usa o ambiente atual
   * (fallback em criarPaciente) e a atualizacao mantem as areas como
   * estao. Antes, o [] lancava 400 aqui e o fallback nunca era alcancado.
   */
  if (
    areas.length ===
    0
  ) {
    return undefined;
  }

  for (
    const area of
    areas
  ) {
    if (
      !areasPacientePermitidas.has(
        area,
      )
    ) {
      throw criarErroPaciente(
        "Area de atendimento invalida.",
        400,
      );
    }
  }

  return areas;
}

export {
  normalizarAreasPaciente,
};

/*
 * Resolve as areas do cadastro: areas explicitas quando informadas,
 * senao o ambiente atual da requisicao. Array vazio ja virou undefined
 * em normalizarAreasPaciente, entao o fallback sempre e alcancado.
 */
export function resolverAreasCriacaoPaciente(
  areasSolicitadas,
  areaSistema,
) {
  return areasSolicitadas &&
    areasSolicitadas.length > 0
    ? areasSolicitadas
    : [
        areaSistema,
      ];
}

function campoFoiEnviado(body, campo) {
  return Object.prototype.hasOwnProperty.call(
    body,
    campo,
  );
}

function normalizarTexto(valor) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  if (typeof valor !== "string") {
    return valor;
  }

  const texto = valor.trim();

  return texto || null;
}

function converterData(valor, rotulo) {
  if (!valor) {
    return null;
  }

  const texto = String(valor).trim();

  const data = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(`${texto}T12:00:00.000Z`)
    : new Date(texto);

  if (Number.isNaN(data.getTime())) {
    throw new Error(`${rotulo} inválida.`);
  }

  return data;
}

function converterBooleano(valor) {
  if (typeof valor === "boolean") {
    return valor;
  }

  if (typeof valor === "string") {
    return ![
      "false",
      "0",
      "nao",
      "não",
      "off",
    ].includes(
      valor.trim().toLowerCase(),
    );
  }

  return Boolean(valor);
}

function validarEnum(
  valor,
  valoresPermitidos,
  rotulo,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return undefined;
  }

  const normalizado = String(valor)
    .trim()
    .toUpperCase();

  if (!valoresPermitidos.has(normalizado)) {
    throw new Error(`${rotulo} inválido.`);
  }

  return normalizado;
}

function prepararDadosPaciente(
  body,
  edicao = false,
) {
  const dados = {};

  for (const campo of camposTexto) {
    if (
      !edicao ||
      campoFoiEnviado(body, campo)
    ) {
      dados[campo] =
        normalizarTexto(body[campo]);
    }
  }

  for (const campoData of camposData) {
    if (
      !edicao ||
      campoFoiEnviado(
        body,
        campoData.nome,
      )
    ) {
      dados[campoData.nome] =
        converterData(
          body[campoData.nome],
          campoData.rotulo,
        );
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "statusPaciente",
    )
  ) {
    const status = validarEnum(
      body.statusPaciente,
      statusPermitidos,
      "Status do paciente",
    );

    if (status) {
      dados.statusPaciente = status;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "classificacaoPaciente",
    )
  ) {
    const classificacao =
      validarEnum(
        body.classificacaoPaciente,
        classificacoesPermitidas,
        "Classificação do paciente",
      );

    if (classificacao) {
      dados.classificacaoPaciente =
        classificacao;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "preferenciaContato",
    )
  ) {
    const preferencia =
      validarEnum(
        body.preferenciaContato,
        preferenciasContatoPermitidas,
        "Preferência de contato",
      );

    if (preferencia) {
      dados.preferenciaContato =
        preferencia;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "autorizaContato",
    )
  ) {
    dados.autorizaContato =
      body.autorizaContato === undefined
        ? true
        : converterBooleano(
            body.autorizaContato,
          );
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "nps",
    )
  ) {
    const valorNps = body.nps;

    if (
      valorNps === null ||
      valorNps === undefined ||
      valorNps === ""
    ) {
      dados.nps = null;
    } else {
      const nps = Number(valorNps);

      if (
        !Number.isInteger(nps) ||
        nps < 0 ||
        nps > 10
      ) {
        throw new Error(
          "O NPS deve ser um número inteiro entre 0 e 10.",
        );
      }

      dados.nps = nps;
    }
  }

  if (dados.autorizaContato === false) {
    dados.preferenciaContato =
      "NAO_CONTATAR";
  }

  if (
    dados.statusPaciente ===
    "ATIVO"
  ) {
    dados.motivoInatividade = null;
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "INATIVO"
  ) {
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "PERDIDO"
  ) {
    dados.motivoInatividade = null;
  }

  return dados;
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
      });
  }

  if (error.code === "P2002") {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um paciente cadastrado com esse CPF.",
      });
  }

  if (error.code === "P2003") {
    return response
      .status(400)
      .json({
        erro:
          "A origem ou o responsável selecionado não existe mais.",
      });
  }

  if (error.code === "P2025") {
    return response
      .status(404)
      .json({
        erro:
          "Paciente não encontrado.",
      });
  }

  if (
    error.message?.includes(
      "inválid",
    ) ||
    error.message?.includes(
      "NPS",
    )
  ) {
    return response
      .status(400)
      .json({
        erro: error.message,
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

export async function listarOpcoesPaciente(
  request,
  response,
) {
  try {
    const [
      origens,
      profissionais,
    ] =
      await Promise.all([
        prisma.origemPaciente.findMany({
          where: {
            deletedAt: null,
            ativo: true,
          },

          select: {
            id: true,
            nome: true,
            codigo: true,
            grupo: true,
            canal: true,
          },

          orderBy: {
            nome: "asc",
          },
        }),

        prisma.usuario.findMany({
          where: {
            ativo: true,
          },

          select: {
            id: true,
            nome: true,
            email: true,
            perfil: true,
          },

          orderBy: {
            nome: "asc",
          },
        }),
      ]);

    return response.json({
      origens,
      profissionais,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarPacientes(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const pesquisa = String(
      request.query.pesquisa ||
        "",
    ).trim();

    const status = validarEnum(
      request.query.status,
      statusPermitidos,
      "Status",
    );

    const classificacao =
      validarEnum(
        request.query.classificacao,
        classificacoesPermitidas,
        "Classificação",
      );

    const origemPacienteId =
      normalizarTexto(
        request.query.origemPacienteId,
      );

    const where = {
      ...criarFiltroAreaPaciente(
        areaSistema,
      ),
    };

    if (pesquisa) {
      // Nome completo: cada termo precisa estar no nome (AND de
      // contains), para "Mariana Costa Lima" encontrar a paciente mesmo
      // com espaços extras ou sobrenomes em outra ordem. Os demais
      // campos continuam casando a pesquisa inteira.
      where.OR = [
        filtroNomePorTermos(pesquisa),
        {
          cpf: {
            contains: pesquisa,
          },
        },
        {
          telefone: {
            contains: pesquisa,
          },
        },
        {
          whatsapp: {
            contains: pesquisa,
          },
        },
        {
          email: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
        {
          cidade: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
        {
          indicadorNome: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
      ];
    }

    if (status) {
      where.statusPaciente =
        status;
    }

    if (classificacao) {
      where.classificacaoPaciente =
        classificacao;
    }

    if (origemPacienteId) {
      where.origemPacienteId =
        origemPacienteId;
    }

    const pacientes =
      await prisma.paciente.findMany({
        where,

        include:
          relacionamentosPaciente,

        orderBy: {
          createdAt: "desc",
        },
      });

    return response.json(
      pacientes,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const paciente =
      await prisma.paciente.findFirst({
        where: {
          id:
            request.params.id,

          ...criarFiltroAreaPaciente(
            areaSistema,
          ),
        },

        include:
          relacionamentosPaciente,
      });

    if (!paciente) {
      return response
        .status(404)
        .json({
          erro:
            "Paciente nao encontrado neste ambiente.",
        });
    }

    return response.json(
      paciente,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const dados =
      prepararDadosPaciente(
        request.body,
      );

    const areasSolicitadas =
      normalizarAreasPaciente(
        request.body
          ?.areasAtendimento,
      );

    const areasAtendimento =
      resolverAreasCriacaoPaciente(
        areasSolicitadas,
        areaSistema,
      );

    const paciente =
      await prisma.paciente.create({
        data: {
          ...dados,

          areasAtendimento: {
            create:
              areasAtendimento.map(
                (
                  areaSistemaNova,
                ) => ({
                  areaSistema:
                    areaSistemaNova,
                }),
              ),
          },
        },

        include:
          relacionamentosPaciente,
      });

    return response
      .status(201)
      .json(
        paciente,
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const existente =
      await prisma.paciente.findFirst({
        where: {
          id:
            request.params.id,

          ...criarFiltroAreaPaciente(
            areaSistema,
          ),
        },

        select: {
          id: true,
        },
      });

    if (!existente) {
      throw criarErroPaciente(
        "Paciente nao encontrado neste ambiente.",
        404,
      );
    }

    const areasAtendimento =
      normalizarAreasPaciente(
        request.body
          .areasAtendimento,
      );

    const dados =
      prepararDadosPaciente(
        request.body,
        true,
      );

    const paciente =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          await transaction
            .paciente
            .update({
              where: {
                id:
                  request.params.id,
              },

              data:
                dados,
            });

          if (
            areasAtendimento
          ) {
            await transaction
              .pacienteArea
              .deleteMany({
                where: {
                  pacienteId:
                    request.params.id,
                },
              });

            await transaction
              .pacienteArea
              .createMany({
                data:
                  areasAtendimento
                    .map(
                      (
                        areaSistemaNova,
                      ) => ({
                        pacienteId:
                          request.params.id,

                        areaSistema:
                          areaSistemaNova,
                      }),
                    ),
              });
          }

          return transaction
            .paciente
            .findUnique({
              where: {
                id:
                  request.params.id,
              },

              include:
                relacionamentosPaciente,
            });
        },
      );

    return response.json(
      paciente,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirPaciente(
  request,
  response,
) {
  /*
   * PACIENTE_DELETE_MULTIAREA_V12
   *
   * Se o paciente pertence a mais de uma area,
   * excluir na area atual significa apenas remover
   * o vinculo PacienteArea.
   *
   * O cadastro mestre somente e excluido quando
   * aquela for a ultima area do paciente.
   */
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const resultado =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          const paciente =
            await transaction.paciente.findFirst({
              where: {
                id:
                  request.params.id,

                areasAtendimento: {
                  some: {
                    areaSistema,
                  },
                },
              },

              select: {
                id:
                  true,

                areasAtendimento: {
                  select: {
                    areaSistema:
                      true,
                  },
                },
              },
            });

          if (!paciente) {
            throw criarErroPaciente(
              "Paciente não encontrado.",
              404,
            );
          }

          if (
            paciente
              .areasAtendimento
              .length >
            1
          ) {
            await transaction.pacienteArea.delete({
              where: {
                pacienteId_areaSistema: {
                  pacienteId:
                    paciente.id,

                  areaSistema,
                },
              },
            });

            return "DESVINCULADO";
          }

          await transaction.paciente.delete({
            where: {
              id:
                paciente.id,
            },
          });

          return "EXCLUIDO";
        },
      );

    response.setHeader(
      "X-Clinica-Paciente-Delete",
      resultado,
    );

    return response
      .status(204)
      .send();
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
