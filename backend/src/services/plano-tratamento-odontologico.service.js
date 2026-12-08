import prisma from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

import {
  registrarProducaoOdontologiaPlanoItem,
} from "./producao-profissional.service.js";

import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
} from "./consumo-procedimento.service.js";

import {
  garantirContaReceberPlanoOdontologico,
} from "./recebimento-producao.service.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const STATUS_PLANOS =
  new Set([
    "RASCUNHO",
    "EM_ANALISE",
    "APROVADO",
    "EM_EXECUCAO",
    "CONCLUIDO",
    "RECUSADO",
    "CANCELADO",
  ]);

const STATUS_ITENS =
  new Set([
    "PLANEJADO",
    "AUTORIZADO",
    "AGENDADO",
    "EM_ANDAMENTO",
    "CONCLUIDO",
    "CANCELADO",
  ]);

const PRIORIDADES =
  new Set([
    "BAIXA",
    "NORMAL",
    "ALTA",
    "URGENTE",
  ]);

const FACES_DENTARIAS =
  new Set([
    "VESTIBULAR",
    "LINGUAL",
    "PALATINA",
    "MESIAL",
    "DISTAL",
    "OCLUSAL",
    "INCISAL",
    "CERVICAL",
    "RAIZ",
  ]);

const STATUS_FINAIS_PLANO =
  new Set([
    "CONCLUIDO",
    "RECUSADO",
    "CANCELADO",
  ]);

const CAMPOS_PLANO_PERMITIDOS_APOS_ACEITE =
  new Set([
    "status",
  ]);

const CAMPOS_ITEM_PERMITIDOS_APOS_ACEITE =
  new Set([
    "status",
  ]);

const TRANSICOES_PLANO_APOS_ACEITE =
  new Map([
    [
      "APROVADO",
      new Set([
        "APROVADO",
        "EM_EXECUCAO",
        "CANCELADO",
      ]),
    ],

    [
      "EM_EXECUCAO",
      new Set([
        "EM_EXECUCAO",
        "CONCLUIDO",
        "CANCELADO",
      ]),
    ],

    [
      "CONCLUIDO",
      new Set([
        "CONCLUIDO",
      ]),
    ],

    [
      "CANCELADO",
      new Set([
        "CANCELADO",
      ]),
    ],
  ]);

const TRANSICOES_ITEM_APOS_ACEITE =
  new Map([
    [
      "PLANEJADO",
      new Set([
        "PLANEJADO",
        "AUTORIZADO",
        "CANCELADO",
      ]),
    ],

    [
      "AUTORIZADO",
      new Set([
        "AUTORIZADO",
        "AGENDADO",
        "CANCELADO",
      ]),
    ],

    [
      "AGENDADO",
      new Set([
        "AGENDADO",
        "EM_ANDAMENTO",
        "CANCELADO",
      ]),
    ],

    [
      "EM_ANDAMENTO",
      new Set([
        "EM_ANDAMENTO",
        "CONCLUIDO",
        "CANCELADO",
      ]),
    ],

    [
      "CONCLUIDO",
      new Set([
        "CONCLUIDO",
      ]),
    ],

    [
      "CANCELADO",
      new Set([
        "CANCELADO",
      ]),
    ],
  ]);

const INCLUSAO_ITEM = {
  procedimento: {
    select: {
      id:
        true,

      nome:
        true,

      categoria:
        true,

      valorPadrao:
        true,

      duracaoMinutos:
        true,

      ativo:
        true,
    },
  },

  odontograma: {
    select: {
      id:
        true,

      titulo:
        true,

      versao:
        true,

      tipoDenticao:
        true,

      status:
        true,
    },
  },

  dente: {
    select: {
      id:
        true,

      numero:
        true,

      nome:
        true,

      arcada:
        true,

      lado:
        true,
    },
  },

  face: {
    select: {
      id:
        true,

      face:
        true,

      condicao:
        true,
    },
  },
};

const INCLUSAO_PLANO = {
  prontuario: {
    select: {
      id:
        true,

      pacienteId:
        true,

      status:
        true,

      paciente: {
        select: {
          id:
            true,

          nome:
            true,

          cpf:
            true,

          telefone:
            true,

          whatsapp:
            true,
        },
      },
    },
  },

  profissionalResponsavel: {
    select: {
      id:
        true,

      nome:
        true,

      email:
        true,

      profissao:
        true,
    },
  },

  criadoPor: {
    select: {
      id:
        true,

      nome:
        true,

      email:
        true,
    },
  },

  itens: {
    orderBy: [
      {
        etapa:
          "asc",
      },

      {
        ordem:
          "asc",
      },

      {
        createdAt:
          "asc",
      },
    ],

    include:
      INCLUSAO_ITEM,
  },
};

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_PLANO_TRATAMENTO_ODONTOLOGICO",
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

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty
    .call(
      objeto || {},
      propriedade,
    );
}

function garantirCamposPermitidosAposAceite({
  dados,
  camposPermitidos,
  mensagem,
  codigo,
}) {
  const camposInformados =
    Object.keys(
      dados || {},
    );

  const camposBloqueados =
    camposInformados.filter(
      (campo) =>
        !camposPermitidos.has(
          campo,
        ),
    );

  if (
    camposBloqueados.length >
      0
  ) {
    throw criarErro(
      mensagem,
      409,
      codigo,
    );
  }
}

function garantirTransicaoAposAceite({
  atual,
  proximo,
  transicoes,
  mensagem,
  codigo,
}) {
  const permitidos =
    transicoes.get(
      atual,
    );

  if (
    !permitidos ||
    !permitidos.has(
      proximo,
    )
  ) {
    throw criarErro(
      mensagem,
      409,
      codigo,
    );
  }
}

function garantirEstruturaPlanoEditavel(
  plano,
) {
  if (
    plano.aceitePacienteEm
  ) {
    throw criarErro(
      "O plano já foi aceito pelo paciente e sua composição não pode mais ser alterada.",
      409,
      "PLANO_ACEITO_ESTRUTURA_IMUTAVEL",
    );
  }
}

function textoOpcional(
  valor,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null
  ) {
    return null;
  }

  const resultado =
    String(
      valor,
    ).trim();

  return resultado ||
    null;
}

function textoObrigatorio(
  valor,
  mensagem,
) {
  const resultado =
    textoOpcional(
      valor,
    );

  if (!resultado) {
    throw criarErro(
      mensagem,
      422,
      "CAMPO_OBRIGATORIO",
    );
  }

  return resultado;
}

function normalizarCodigo(
  valor,
  padrao = null,
) {
  const texto =
    textoOpcional(
      valor,
    );

  if (!texto) {
    return padrao;
  }

  return texto
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9]+/g,
      "_",
    )
    .replace(
      /^_+|_+$/g,
      "",
    )
    .toUpperCase();
}

function normalizarEnum({
  valor,
  permitidos,
  padrao,
  mensagem,
}) {
  const resultado =
    normalizarCodigo(
      valor,
      padrao,
    );

  if (
    !resultado ||
    !permitidos.has(
      resultado,
    )
  ) {
    throw criarErro(
      mensagem,
      422,
      "VALOR_ENUM_INVALIDO",
    );
  }

  return resultado;
}

function normalizarData(
  valor,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
  ) {
    return null;
  }

  const data =
    valor instanceof Date
      ? valor
      : new Date(
          valor,
        );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "A data informada é inválida.",
      422,
      "DATA_INVALIDA",
    );
  }

  return data;
}

function converterNumero(
  valor,
) {
  if (
    typeof valor ===
    "number"
  ) {
    return valor;
  }

  let texto =
    String(
      valor ??
      "",
    )
      .trim()
      .replace(
        /\s+/g,
        "",
      )
      .replace(
        /^R\$/i,
        "",
      );

  if (
    texto.includes(
      ",",
    )
  ) {
    texto =
      texto
        .replace(
          /\./g,
          "",
        )
        .replace(
          ",",
          ".",
        );
  }

  return Number(
    texto,
  );
}

function normalizarValor({
  valor,
  padrao = 0,
  campo,
  permitirZero = true,
}) {
  const numero =
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
      ? converterNumero(
          padrao,
        )
      : converterNumero(
          valor,
        );

  if (
    !Number.isFinite(
      numero,
    ) ||
    numero <
      0 ||
    (
      !permitirZero &&
      numero ===
        0
    )
  ) {
    throw criarErro(
      `O campo ${campo} possui um valor inválido.`,
      422,
      "VALOR_MONETARIO_INVALIDO",
    );
  }

  return Math.round(
    (
      numero +
      Number.EPSILON
    ) *
    100,
  ) /
    100;
}

function normalizarQuantidade(
  valor,
  padrao = 1,
) {
  const quantidade =
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
      ? converterNumero(
          padrao,
        )
      : converterNumero(
          valor,
        );

  if (
    !Number.isFinite(
      quantidade,
    ) ||
    quantidade <=
      0
  ) {
    throw criarErro(
      "A quantidade deve ser maior que zero.",
      422,
      "QUANTIDADE_INVALIDA",
    );
  }

  return Math.round(
    (
      quantidade +
      Number.EPSILON
    ) *
    100,
  ) /
    100;
}

function normalizarInteiro({
  valor,
  padrao,
  minimo,
  campo,
}) {
  const numero =
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
      ? Number(
          padrao,
        )
      : Number(
          valor,
        );

  if (
    !Number.isInteger(
      numero,
    ) ||
    numero <
      minimo
  ) {
    throw criarErro(
      `O campo ${campo} deve ser um número inteiro maior ou igual a ${minimo}.`,
      422,
      "NUMERO_INTEIRO_INVALIDO",
    );
  }

  return numero;
}

function calcularValorItem({
  quantidade,
  valorUnitario,
  desconto,
  acrescimo,
}) {
  const valor =
    quantidade *
      valorUnitario -
    desconto +
    acrescimo;

  return Math.max(
    0,
    Math.round(
      (
        valor +
        Number.EPSILON
      ) *
      100,
    ) /
      100,
  );
}

function garantirAreaOdontologia() {
  const areaAtiva =
    obterAreaAtivaContexto();

  if (
    areaAtiva !==
    AREA_ODONTOLOGIA
  ) {
    throw criarErro(
      "O plano de tratamento somente pode ser acessado no ambiente de Odontologia.",
      403,
      "AREA_ODONTOLOGIA_OBRIGATORIA",
    );
  }
}

async function buscarProntuarioPaciente({
  cliente,
  pacienteId,
}) {
  const prontuario =
    await cliente
      .prontuarioOdontologico
      .findFirst({
        where: {
          pacienteId:
            textoObrigatorio(
              pacienteId,
              "O paciente não foi informado.",
            ),

          areaSistema:
            AREA_ODONTOLOGIA,
        },

        select: {
          id:
            true,

          pacienteId:
            true,

          status:
            true,
        },
      });

  if (!prontuario) {
    throw criarErro(
      "O paciente ainda não possui prontuário odontológico.",
      404,
      "PRONTUARIO_ODONTOLOGICO_NAO_ENCONTRADO",
    );
  }

  return prontuario;
}

async function buscarPlanoInterno({
  cliente,
  pacienteId,
  planoId,
  detalhado = true,
}) {
  const plano =
    await cliente
      .planoTratamentoOdontologico
      .findFirst({
        where: {
          id:
            textoObrigatorio(
              planoId,
              "O plano de tratamento não foi informado.",
            ),

          areaSistema:
            AREA_ODONTOLOGIA,

          prontuario: {
            pacienteId:
              textoObrigatorio(
                pacienteId,
                "O paciente não foi informado.",
              ),

            areaSistema:
              AREA_ODONTOLOGIA,
          },
        },

        include:
          detalhado
            ? INCLUSAO_PLANO
            : undefined,
      });

  if (!plano) {
    throw criarErro(
      "Plano de tratamento odontológico não encontrado.",
      404,
      "PLANO_TRATAMENTO_NAO_ENCONTRADO",
    );
  }

  return plano;
}

async function buscarItemInterno({
  cliente,
  pacienteId,
  planoId,
  itemId,
}) {
  const item =
    await cliente
      .planoTratamentoOdontologicoItem
      .findFirst({
        where: {
          id:
            textoObrigatorio(
              itemId,
              "O item não foi informado.",
            ),

          planoId:
            textoObrigatorio(
              planoId,
              "O plano não foi informado.",
            ),

          areaSistema:
            AREA_ODONTOLOGIA,

          plano: {
            areaSistema:
              AREA_ODONTOLOGIA,

            prontuario: {
              pacienteId:
                textoObrigatorio(
                  pacienteId,
                  "O paciente não foi informado.",
                ),

              areaSistema:
                AREA_ODONTOLOGIA,
            },
          },
        },

        include:
          INCLUSAO_ITEM,
      });

  if (!item) {
    throw criarErro(
      "Item do plano de tratamento não encontrado.",
      404,
      "ITEM_PLANO_TRATAMENTO_NAO_ENCONTRADO",
    );
  }

  return item;
}

async function validarProfissional({
  cliente,
  profissionalId,
}) {
  if (!profissionalId) {
    return null;
  }

  const profissional =
    await cliente
      .usuario
      .findFirst({
        where: {
          id:
            profissionalId,

          perfil:
            "PROFISSIONAL",

          ativo:
            true,

          areasPermitidas: {
            has:
              AREA_ODONTOLOGIA,
          },
        },

        select: {
          id:
            true,
        },
      });

  if (!profissional) {
    throw criarErro(
      "O profissional responsável não possui acesso ativo à Odontologia.",
      422,
      "PROFISSIONAL_ODONTOLOGIA_INVALIDO",
    );
  }

  return profissional.id;
}

async function normalizarReferenciasItem({
  cliente,
  pacienteId,
  dados,
  atual = null,
}) {
  const procedimentoId =
    propriedadeExiste(
      dados,
      "procedimentoId",
    )
      ? textoOpcional(
          dados.procedimentoId,
        )
      : atual?.procedimentoId ??
        null;

  const odontogramaIdInformado =
    propriedadeExiste(
      dados,
      "odontogramaId",
    )
      ? textoOpcional(
          dados.odontogramaId,
        )
      : atual?.odontogramaId ??
        null;

  const denteIdInformado =
    propriedadeExiste(
      dados,
      "denteId",
    )
      ? textoOpcional(
          dados.denteId,
        )
      : atual?.denteId ??
        null;

  const faceIdInformado =
    propriedadeExiste(
      dados,
      "faceId",
    )
      ? textoOpcional(
          dados.faceId,
        )
      : atual?.faceId ??
        null;

  let procedimento =
    null;

  let odontograma =
    null;

  let dente =
    null;

  let face =
    null;

  if (procedimentoId) {
    procedimento =
      await cliente
        .procedimento
        .findFirst({
          where: {
            id:
              procedimentoId,

            areaSistema:
              AREA_ODONTOLOGIA,

            ativo:
              true,
          },

          select: {
            id:
              true,

            nome:
              true,

            valorPadrao:
              true,
          },
        });

    if (!procedimento) {
      throw criarErro(
        "O procedimento selecionado não está disponível na Odontologia.",
        422,
        "PROCEDIMENTO_ODONTOLOGICO_INVALIDO",
      );
    }
  }

  if (faceIdInformado) {
    face =
      await cliente
        .odontogramaFace
        .findFirst({
          where: {
            id:
              faceIdInformado,

            areaSistema:
              AREA_ODONTOLOGIA,

            dente: {
              areaSistema:
                AREA_ODONTOLOGIA,

              odontograma: {
                areaSistema:
                  AREA_ODONTOLOGIA,

                prontuario: {
                  pacienteId,

                  areaSistema:
                    AREA_ODONTOLOGIA,
                },
              },
            },
          },

          include: {
            dente: {
              include: {
                odontograma:
                  true,
              },
            },
          },
        });

    if (!face) {
      throw criarErro(
        "A face selecionada não pertence ao paciente.",
        422,
        "FACE_ODONTOGRAMA_INVALIDA",
      );
    }

    dente =
      face.dente;

    odontograma =
      face.dente
        .odontograma;
  }

  if (
    denteIdInformado &&
    !dente
  ) {
    dente =
      await cliente
        .odontogramaDente
        .findFirst({
          where: {
            id:
              denteIdInformado,

            areaSistema:
              AREA_ODONTOLOGIA,

            odontograma: {
              areaSistema:
                AREA_ODONTOLOGIA,

              prontuario: {
                pacienteId,

                areaSistema:
                  AREA_ODONTOLOGIA,
              },
            },
          },

          include: {
            odontograma:
              true,
          },
        });

    if (!dente) {
      throw criarErro(
        "O dente selecionado não pertence ao paciente.",
        422,
        "DENTE_ODONTOGRAMA_INVALIDO",
      );
    }

    odontograma =
      dente.odontograma;
  }

  if (
    odontogramaIdInformado &&
    !odontograma
  ) {
    odontograma =
      await cliente
        .odontograma
        .findFirst({
          where: {
            id:
              odontogramaIdInformado,

            areaSistema:
              AREA_ODONTOLOGIA,

            prontuario: {
              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },
          },
        });

    if (!odontograma) {
      throw criarErro(
        "O odontograma selecionado não pertence ao paciente.",
        422,
        "ODONTOGRAMA_PLANO_INVALIDO",
      );
    }
  }

  if (
    denteIdInformado &&
    dente &&
    dente.id !==
      denteIdInformado
  ) {
    throw criarErro(
      "A face selecionada não pertence ao dente informado.",
      422,
      "FACE_DENTE_INCOMPATIVEL",
    );
  }

  if (
    odontogramaIdInformado &&
    odontograma &&
    odontograma.id !==
      odontogramaIdInformado
  ) {
    throw criarErro(
      "O dente selecionado não pertence ao odontograma informado.",
      422,
      "DENTE_ODONTOGRAMA_INCOMPATIVEL",
    );
  }

  const faceDentariaInformada =
    propriedadeExiste(
      dados,
      "faceDentaria",
    )
      ? textoOpcional(
          dados.faceDentaria,
        )
      : atual?.faceDentaria ??
        null;

  let faceDentaria =
    face?.face ??
    (
      faceDentariaInformada
        ? normalizarEnum({
            valor:
              faceDentariaInformada,

            permitidos:
              FACES_DENTARIAS,

            padrao:
              null,

            mensagem:
              "A face dentária informada é inválida.",
          })
        : null
    );

  if (
    face &&
    faceDentariaInformada &&
    normalizarCodigo(
      faceDentariaInformada,
    ) !==
      face.face
  ) {
    throw criarErro(
      "A identificação da face não corresponde à face selecionada.",
      422,
      "FACE_DENTARIA_INCOMPATIVEL",
    );
  }

  return {
    procedimento,

    procedimentoId:
      procedimento?.id ??
      null,

    odontogramaId:
      odontograma?.id ??
      null,

    denteId:
      dente?.id ??
      null,

    denteNumero:
      dente?.numero ??
      (
        propriedadeExiste(
          dados,
          "denteNumero",
        )
          ? textoOpcional(
              dados.denteNumero,
            )
          : atual?.denteNumero ??
            null
      ),

    faceId:
      face?.id ??
      null,

    faceDentaria,
  };
}

function obterDatasStatusPlano(
  status,
  atual = {},
) {
  const agora =
    new Date();

  return {
    aprovadoEm:
      status ===
      "APROVADO"
        ? atual.aprovadoEm ??
          agora
        : atual.aprovadoEm ??
          null,

    iniciadoEm:
      status ===
      "EM_EXECUCAO"
        ? atual.iniciadoEm ??
          agora
        : atual.iniciadoEm ??
          null,

    concluidoEm:
      status ===
      "CONCLUIDO"
        ? atual.concluidoEm ??
          agora
        : atual.concluidoEm ??
          null,

    canceladoEm:
      status ===
      "CANCELADO"
        ? atual.canceladoEm ??
          agora
        : atual.canceladoEm ??
          null,
  };
}

function obterDatasStatusItem(
  status,
  atual = {},
) {
  const agora =
    new Date();

  /* DATAS_STATUS_ITEM_SEM_REUSO_FINAL_ANTIGO */
  const statusAnterior =
    atual?.status ??
    null;

  return {
    iniciadoEm:
      status ===
      "EM_ANDAMENTO"
        ? atual.iniciadoEm ??
          agora
        : atual.iniciadoEm ??
          null,

    concluidoEm:
      status ===
      "CONCLUIDO"
        ? statusAnterior ===
          "CONCLUIDO"
          ? atual.concluidoEm ??
            agora
          : agora
        : null,

    canceladoEm:
      status ===
      "CANCELADO"
        ? statusAnterior ===
          "CANCELADO"
          ? atual.canceladoEm ??
            agora
          : agora
        : null,
  };
}

async function montarDadosItem({
  cliente,
  pacienteId,
  dados,
  atual = null,
  profissionalPadraoId = null,
}) {
  const referencias =
    await normalizarReferenciasItem({
      cliente,
      pacienteId,
      dados,
      atual,
    });

  const procedimentoNome =
    propriedadeExiste(
      dados,
      "procedimentoNome",
    )
      ? textoObrigatorio(
          dados.procedimentoNome,
          "Informe o nome do procedimento.",
        )
      : referencias
          .procedimento
          ?.nome ??
        atual
          ?.procedimentoNome ??
        textoObrigatorio(
          null,
          "Informe o procedimento do item.",
        );

  const quantidade =
    normalizarQuantidade(
      propriedadeExiste(
        dados,
        "quantidade",
      )
        ? dados.quantidade
        : atual?.quantidade ??
          1,
    );

  const valorPadraoProcedimento =
    referencias
      .procedimento
      ?.valorPadrao ??
    atual
      ?.valorUnitario ??
    0;

  const valorUnitario =
    normalizarValor({
      valor:
        propriedadeExiste(
          dados,
          "valorUnitario",
        )
          ? dados.valorUnitario
          : valorPadraoProcedimento,

      campo:
        "valor unitário",
    });

  const desconto =
    normalizarValor({
      valor:
        propriedadeExiste(
          dados,
          "desconto",
        )
          ? dados.desconto
          : atual?.desconto ??
            0,

      campo:
        "desconto",
    });

  const acrescimo =
    normalizarValor({
      valor:
        propriedadeExiste(
          dados,
          "acrescimo",
        )
          ? dados.acrescimo
          : atual?.acrescimo ??
            0,

      campo:
        "acréscimo",
    });

  const profissionalInformadoId =
    propriedadeExiste(
      dados,
      "profissionalResponsavelId",
    )
      ? textoOpcional(
          dados.profissionalResponsavelId,
        )
      : atual
          ?.profissionalResponsavelId ??
        textoOpcional(
          profissionalPadraoId,
        );

  const profissionalResponsavelId =
    await validarProfissional({
      cliente,

      profissionalId:
        profissionalInformadoId,
    });

  let profissionalResponsavelNome =
    null;

  if (profissionalResponsavelId) {
    const profissionalResponsavel =
      await cliente
        .usuario
        .findUnique({
          where: {
            id:
              profissionalResponsavelId,
          },

          select: {
            nome:
              true,
          },
        });

    profissionalResponsavelNome =
      profissionalResponsavel
        ?.nome ??
      null;
  }
  const status =
    normalizarEnum({
      valor:
        propriedadeExiste(
          dados,
          "status",
        )
          ? dados.status
          : atual?.status,

      permitidos:
        STATUS_ITENS,

      padrao:
        "PLANEJADO",

      mensagem:
        "O status do item é inválido.",
    });

  const prioridade =
    normalizarEnum({
      valor:
        propriedadeExiste(
          dados,
          "prioridade",
        )
          ? dados.prioridade
          : atual?.prioridade,

      permitidos:
        PRIORIDADES,

      padrao:
        "NORMAL",

      mensagem:
        "A prioridade do item é inválida.",
    });

  return {
    areaSistema:
      AREA_ODONTOLOGIA,

    procedimentoId:
      referencias
        .procedimentoId,

    profissionalResponsavelId,

    profissionalResponsavelNome,

    odontogramaId:
      referencias
        .odontogramaId,

    denteId:
      referencias
        .denteId,

    faceId:
      referencias
        .faceId,

    ordem:
      normalizarInteiro({
        valor:
          propriedadeExiste(
            dados,
            "ordem",
          )
            ? dados.ordem
            : atual?.ordem ??
              0,

        padrao:
          0,

        minimo:
          0,

        campo:
          "ordem",
      }),

    etapa:
      normalizarInteiro({
        valor:
          propriedadeExiste(
            dados,
            "etapa",
          )
            ? dados.etapa
            : atual?.etapa ??
              1,

        padrao:
          1,

        minimo:
          1,

        campo:
          "etapa",
      }),

    procedimentoNome,

    descricao:
      propriedadeExiste(
        dados,
        "descricao",
      )
        ? textoOpcional(
            dados.descricao,
          )
        : atual?.descricao ??
          null,

    denteNumero:
      referencias
        .denteNumero,

    faceDentaria:
      referencias
        .faceDentaria,

    quantidade,

    valorUnitario,

    desconto,

    acrescimo,

    valorTotal:
      calcularValorItem({
        quantidade,
        valorUnitario,
        desconto,
        acrescimo,
      }),

    prioridade,

    status,

    dataPrevista:
      propriedadeExiste(
        dados,
        "dataPrevista",
      )
        ? normalizarData(
            dados.dataPrevista,
          )
        : atual?.dataPrevista ??
          null,

    ...obterDatasStatusItem(
      status,
      atual ||
      {},
    ),

    observacoes:
      propriedadeExiste(
        dados,
        "observacoes",
      )
        ? textoOpcional(
            dados.observacoes,
          )
        : atual?.observacoes ??
          null,
  };
}

async function recalcularTotalPlano({
  cliente,
  planoId,
}) {
  const plano =
    await cliente
      .planoTratamentoOdontologico
      .findFirst({
        where: {
          id:
            planoId,

          areaSistema:
            AREA_ODONTOLOGIA,
        },

        select: {
          id:
            true,

          desconto:
            true,

          acrescimo:
            true,

          itens: {
            where: {
              areaSistema:
                AREA_ODONTOLOGIA,
            },

            select: {
              valorTotal:
                true,
            },
          },
        },
      });

  if (!plano) {
    throw criarErro(
      "Plano de tratamento não encontrado durante o cálculo.",
      404,
      "PLANO_TRATAMENTO_NAO_ENCONTRADO",
    );
  }

  const subtotal =
    plano.itens.reduce(
      (
        acumulado,
        item,
      ) =>
        acumulado +
        Number(
          item.valorTotal,
        ),
      0,
    );

  const valorTotal =
    Math.max(
      0,
      Math.round(
        (
          subtotal -
          Number(
            plano.desconto,
          ) +
          Number(
            plano.acrescimo,
          ) +
          Number.EPSILON
        ) *
        100,
      ) /
        100,
    );

  await cliente
    .planoTratamentoOdontologico
    .update({
      where: {
        id:
          plano.id,
      },

      data: {
        valorTotal,
      },
    });

  return valorTotal;
}

/*
 * PROTECAO_CONCLUSAO_FINANCEIRO
 *
 * Procedimento clinico somente pode ser concluido quando
 * seu fechamento financeiro estiver FECHADO.
 *
 * A validacao acontece antes da alteracao de status,
 * impedindo producao sem definicao financeira.
 */
async function garantirFechamentoFinanceiroParaConclusao({
  cliente,
  planoId,
  itemIds = [],
}) {
  const ids =
    [
      ...new Set(
        itemIds.filter(
          Boolean,
        ),
      ),
    ];

  if (
    ids.length ===
    0
  ) {
    return;
  }

  const itens =
    await cliente
      .planoTratamentoOdontologicoItem
      .findMany({
        where: {
          id: {
            in:
              ids,
          },

          planoId,

          areaSistema:
            AREA_ODONTOLOGIA,
        },

        select: {
          id:
            true,

          procedimentoNome:
            true,

          denteNumero:
            true,

          status:
            true,

          statusFechamentoFinanceiro:
            true,
        },
      });

  if (
    itens.length !==
    ids.length
  ) {
    throw criarErro(
      "Nao foi possivel validar todos os procedimentos antes da conclusao.",
      409,
      "VALIDACAO_FINANCEIRA_CONCLUSAO_INCOMPLETA",
    );
  }

  const semFechamento =
    itens.filter(
      (
        item,
      ) =>
        item.status !==
          "CANCELADO" &&
        item.status !==
          "CONCLUIDO" &&
        item
          .statusFechamentoFinanceiro !==
          "FECHADO",
    );

  if (
    semFechamento.length ===
    0
  ) {
    return;
  }

  const nomes =
    semFechamento.map(
      (
        item,
      ) => {
        const dente =
          item.denteNumero
            ? ` - dente ${item.denteNumero}`
            : "";

        return `${item.procedimentoNome}${dente}`;
      },
    );

  const descricao =
    nomes.join(
      ", ",
    );

  throw criarErro(
    semFechamento.length ===
      1
      ? `Feche financeiramente o procedimento ${descricao} antes de conclui-lo.`
      : `Feche financeiramente os procedimentos antes de concluir o plano: ${descricao}.`,
    409,
    "FECHAMENTO_FINANCEIRO_OBRIGATORIO_PARA_CONCLUSAO",
  );
}
async function criarItemInterno({
  cliente,
  pacienteId,
  plano,
  dados,
}) {
  garantirEstruturaPlanoEditavel(
    plano,
  );

  if (
    STATUS_FINAIS_PLANO.has(
      plano.status,
    )
  ) {
    throw criarErro(
      "Não é possível adicionar itens a um plano finalizado.",
      409,
      "PLANO_TRATAMENTO_FINALIZADO",
    );
  }

  const dadosItem =
    await montarDadosItem({
      cliente,
      pacienteId,

      profissionalPadraoId:
        plano.profissionalResponsavelId ??
        null,
      dados,
    });

  /*
   * PROTECAO_ITEM_NOVO_CONCLUIDO
   *
   * Um item novo ainda nao possui fechamento financeiro.
   */
  if (
    dadosItem.status ===
    "CONCLUIDO"
  ) {
    throw criarErro(
      "Crie o procedimento, realize o fechamento financeiro e somente depois marque-o como concluido.",
      409,
      "FECHAMENTO_FINANCEIRO_OBRIGATORIO_PARA_CONCLUSAO",
    );
  }
  const item =
    await cliente
      .planoTratamentoOdontologicoItem
      .create({
        data: {
          ...dadosItem,

          planoId:
            plano.id,
        },

        include:
          INCLUSAO_ITEM,
      });

  if (
    item.status ===
    "CONCLUIDO"
  ) {
    await registrarProducaoOdontologiaPlanoItem({
      cliente,

      pacienteId,

      planoId:
        plano.id,

      itemId:
        item.id,
    });
  }

  return item;
}

export async function listarPlanosTratamentoOdontologico({
  pacienteId,
  status = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioPaciente({
      cliente,
      pacienteId,
    });

  const statusNormalizado =
    status
      ? normalizarEnum({
          valor:
            status,

          permitidos:
            STATUS_PLANOS,

          padrao:
            null,

          mensagem:
            "O status utilizado no filtro é inválido.",
        })
      : null;

  return cliente
    .planoTratamentoOdontologico
    .findMany({
      where: {
        prontuarioId:
          prontuario.id,

        areaSistema:
          AREA_ODONTOLOGIA,

        ...(
          statusNormalizado
            ? {
                status:
                  statusNormalizado,
              }
            : {}
        ),
      },

      orderBy: [
        {
          dataPlano:
            "desc",
        },

        {
          createdAt:
            "desc",
        },
      ],

      include:
        INCLUSAO_PLANO,
    });
}

export async function buscarPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  return buscarPlanoInterno({
    cliente,
    pacienteId,
    planoId,
  });
}

export async function listarOpcoesPlanoTratamentoOdontologico({
  pacienteId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioPaciente({
      cliente,
      pacienteId,
    });

  const [
    procedimentos,
    odontogramas,
    profissionais,
  ] =
    await Promise.all([
      cliente
        .procedimento
        .findMany({
          where: {
            areaSistema:
              AREA_ODONTOLOGIA,

            ativo:
              true,
          },

          orderBy: [
            {
              categoria:
                "asc",
            },

            {
              nome:
                "asc",
            },
          ],

          select: {
            id:
              true,

            nome:
              true,

            categoria:
              true,

            descricao:
              true,

            valorPadrao:
              true,

            duracaoMinutos:
              true,
          },
        }),

      cliente
        .odontograma
        .findMany({
          where: {
            prontuarioId:
              prontuario.id,

            areaSistema:
              AREA_ODONTOLOGIA,
          },

          orderBy: {
            dataAvaliacao:
              "desc",
          },

          select: {
            id:
              true,

            titulo:
              true,

            versao:
              true,

            tipoDenticao:
              true,

            status:
              true,

            dataAvaliacao:
              true,

            dentes: {
              orderBy: {
                numero:
                  "asc",
              },

              select: {
                id:
                  true,

                numero:
                  true,

                nome:
                  true,

                arcada:
                  true,

                lado:
                  true,

                faces: {
                  orderBy: {
                    face:
                      "asc",
                  },

                  select: {
                    id:
                      true,

                    face:
                      true,

                    condicao:
                      true,
                  },
                },
              },
            },
          },
        }),

      cliente
        .usuario
        .findMany({
          where: {
            perfil:
              "PROFISSIONAL",

            ativo:
              true,

            areasPermitidas: {
              has:
                AREA_ODONTOLOGIA,
            },
          },

          orderBy: {
            nome:
              "asc",
          },

          select: {
            id:
              true,

            nome:
              true,

            email:
              true,

            profissao:
              true,
          },
        }),
    ]);

  return {
    procedimentos,

    odontogramas,

    profissionais,

    statusPlanos:
      [
        ...STATUS_PLANOS,
      ],

    statusItens:
      [
        ...STATUS_ITENS,
      ],

    prioridades:
      [
        ...PRIORIDADES,
      ],

    facesDentarias:
      [
        ...FACES_DENTARIAS,
      ],
  };
}

export async function criarPlanoTratamentoOdontologico({
  pacienteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioPaciente({
      cliente,
      pacienteId,
    });

  const status =
    normalizarEnum({
      valor:
        dados.status,

      permitidos:
        STATUS_PLANOS,

      padrao:
        "RASCUNHO",

      mensagem:
        "O status do plano é inválido.",
    });

  const profissionalResponsavelId =
    await validarProfissional({
      cliente,

      profissionalId:
        textoOpcional(
          dados.profissionalResponsavelId,
        ) ??
        (
          usuario?.perfil ===
            "PROFISSIONAL"
            ? usuario.id
            : null
        ),
    });

  const desconto =
    normalizarValor({
      valor:
        dados.desconto,

      padrao:
        0,

      campo:
        "desconto do plano",
    });

  const acrescimo =
    normalizarValor({
      valor:
        dados.acrescimo,

      padrao:
        0,

      campo:
        "acréscimo do plano",
    });

  const plano =
    await cliente
      .planoTratamentoOdontologico
      .create({
        data: {
          areaSistema:
            AREA_ODONTOLOGIA,

          prontuarioId:
            prontuario.id,

          profissionalResponsavelId,

          criadoPorId:
            usuario?.id ??
            null,

          status,

          titulo:
            textoOpcional(
              dados.titulo,
            ) ??
            "Plano de tratamento odontológico",

          descricao:
            textoOpcional(
              dados.descricao,
            ),

          objetivoClinico:
            textoOpcional(
              dados.objetivoClinico,
            ),

          dataPlano:
            normalizarData(
              dados.dataPlano,
            ) ??
            new Date(),

          validadeAte:
            normalizarData(
              dados.validadeAte,
            ),

          desconto,

          acrescimo,

          valorTotal:
            0,

          observacoes:
            textoOpcional(
              dados.observacoes,
            ),

          ...obterDatasStatusPlano(
            status,
          ),
        },
      });

  const itens =
    Array.isArray(
      dados.itens,
    )
      ? dados.itens
      : [];

  for (
    const item of
    itens
  ) {
    await criarItemInterno({
      cliente,
      pacienteId,
      plano,
      dados:
        item,
    });
  }

  await recalcularTotalPlano({
    cliente,
    planoId:
      plano.id,
  });

  return buscarPlanoInterno({
    cliente,
    pacienteId,
    planoId:
      plano.id,
  });
}

export async function atualizarPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const atual =
    await buscarPlanoInterno({
      cliente,
      pacienteId,
      planoId,
    });

  if (
    atual.aceitePacienteEm
  ) {
    garantirCamposPermitidosAposAceite({
      dados,

      camposPermitidos:
        CAMPOS_PLANO_PERMITIDOS_APOS_ACEITE,

      mensagem:
        "Depois do aceite, somente o status operacional do plano pode ser alterado.",

      codigo:
        "PLANO_ACEITO_DADOS_IMUTAVEIS",
    });
  }

  const atualizacao = {};

  if (
    propriedadeExiste(
      dados,
      "titulo",
    )
  ) {
    atualizacao.titulo =
      textoOpcional(
        dados.titulo,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "descricao",
    )
  ) {
    atualizacao.descricao =
      textoOpcional(
        dados.descricao,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "objetivoClinico",
    )
  ) {
    atualizacao.objetivoClinico =
      textoOpcional(
        dados.objetivoClinico,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "dataPlano",
    )
  ) {
    atualizacao.dataPlano =
      normalizarData(
        dados.dataPlano,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "validadeAte",
    )
  ) {
    atualizacao.validadeAte =
      normalizarData(
        dados.validadeAte,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "observacoes",
    )
  ) {
    atualizacao.observacoes =
      textoOpcional(
        dados.observacoes,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "desconto",
    )
  ) {
    atualizacao.desconto =
      normalizarValor({
        valor:
          dados.desconto,

        campo:
          "desconto do plano",
      });
  }

  if (
    propriedadeExiste(
      dados,
      "acrescimo",
    )
  ) {
    atualizacao.acrescimo =
      normalizarValor({
        valor:
          dados.acrescimo,

        campo:
          "acréscimo do plano",
      });
  }

  if (
    propriedadeExiste(
      dados,
      "profissionalResponsavelId",
    )
  ) {
    atualizacao.profissionalResponsavelId =
      await validarProfissional({
        cliente,

        profissionalId:
          textoOpcional(
            dados.profissionalResponsavelId,
          ),
      });
  }

  if (
    propriedadeExiste(
      dados,
      "assumirResponsabilidade",
    ) &&
    dados.assumirResponsabilidade ===
      true
  ) {
    atualizacao.profissionalResponsavelId =
      await validarProfissional({
        cliente,

        profissionalId:
          usuario?.id ??
          null,
      });
  }

  if (
    propriedadeExiste(
      dados,
      "status",
    )
  ) {
    const status =
      normalizarEnum({
        valor:
          dados.status,

        permitidos:
          STATUS_PLANOS,

        padrao:
          atual.status,

        mensagem:
          "O status do plano é inválido.",
      });

    if (
      atual.aceitePacienteEm
    ) {
      garantirTransicaoAposAceite({
        atual:
          atual.status,

        proximo:
          status,

        transicoes:
          TRANSICOES_PLANO_APOS_ACEITE,

        mensagem:
          "A mudança de status informada não respeita o fluxo do plano aceito.",

        codigo:
          "TRANSICAO_PLANO_ACEITO_INVALIDA",
      });
    }

    if (
      status ===
        "CONCLUIDO" &&
      atual.itens.some(
        (
          item,
        ) =>
          ![
            "CONCLUIDO",
            "CANCELADO",
          ].includes(
            item.status,
          ),
      )
    ) {
      throw criarErro(
        "Conclua ou cancele todos os itens antes de concluir o plano.",
        409,
        "ITENS_PLANO_PENDENTES",
      );
    }

    atualizacao.status =
      status;

    Object.assign(
      atualizacao,
      obterDatasStatusPlano(
        status,
        atual,
      ),
    );
  }

  if (
    Object.keys(
      atualizacao,
    ).length >
    0
  ) {
    await cliente
      .planoTratamentoOdontologico
      .update({
        where: {
          id:
            atual.id,
        },

        data:
          atualizacao,
      });
  }

  await recalcularTotalPlano({
    cliente,
    planoId:
      atual.id,
  });

  return buscarPlanoInterno({
    cliente,
    pacienteId,
    planoId:
      atual.id,
  });
}

export async function adicionarItemPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  dados = {},
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const plano =
    await buscarPlanoInterno({
      cliente,
      pacienteId,
      planoId,
      detalhado:
        false,
    });

  const item =
    await criarItemInterno({
      cliente,
      pacienteId,
      plano,
      dados,
    });

  await recalcularTotalPlano({
    cliente,
    planoId:
      plano.id,
  });

  return {
    item,

    plano:
      await buscarPlanoInterno({
        cliente,
        pacienteId,
        planoId:
          plano.id,
      }),
  };
}

export async function atualizarItemPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  itemId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const plano =
    await buscarPlanoInterno({
      cliente,
      pacienteId,
      planoId,
      detalhado:
        false,
    });

  if (
    STATUS_FINAIS_PLANO.has(
      plano.status,
    )
  ) {
    throw criarErro(
      "Não é possível modificar itens de um plano finalizado.",
      409,
      "PLANO_TRATAMENTO_FINALIZADO",
    );
  }

  const atual =
    await buscarItemInterno({
      cliente,
      pacienteId,
      planoId,
      itemId,
    });

  if (
    plano.aceitePacienteEm
  ) {
    garantirCamposPermitidosAposAceite({
      dados,

      camposPermitidos:
        CAMPOS_ITEM_PERMITIDOS_APOS_ACEITE,

      mensagem:
        "Depois do aceite, somente o status operacional do procedimento pode ser alterado.",

      codigo:
        "ITEM_PLANO_ACEITO_DADOS_IMUTAVEIS",
    });
  }

  const dadosItem =
    await montarDadosItem({
      cliente,
      pacienteId,

      profissionalPadraoId:
        plano.profissionalResponsavelId ??
        null,
      dados,
      atual,
    });

  if (
    plano.aceitePacienteEm
  ) {
    garantirTransicaoAposAceite({
      atual:
        atual.status,

      proximo:
        dadosItem.status,

      transicoes:
        TRANSICOES_ITEM_APOS_ACEITE,

      mensagem:
        "A mudança de status informada não respeita o fluxo do procedimento aceito.",

      codigo:
        "TRANSICAO_ITEM_PLANO_ACEITO_INVALIDA",
    });
  }

  /*
   * PROTECAO_CONCLUSAO_INDIVIDUAL
   */
  if (
    dadosItem.status ===
      "CONCLUIDO" &&
    atual.status !==
      "CONCLUIDO"
  ) {
    await garantirFechamentoFinanceiroParaConclusao({
      cliente,

      planoId:
        plano.id,

      itemIds: [
        atual.id,
      ],
    });

    if (dadosItem.procedimentoId) {
      await consumirEstoqueDoProcedimento({
        cliente,
        areaSistema: AREA_ODONTOLOGIA,
        usuario,
        procedimentoId: dadosItem.procedimentoId,
        quantidadeRealizada: dadosItem.quantidade,
        origemTipo: "ODONTOLOGIA_PLANO_ITEM",
        origemRegistroId: atual.id,
      });
    }
  }
  const item =
    await cliente
      .planoTratamentoOdontologicoItem
      .update({
        where: {
          id:
            atual.id,
        },

        data:
          dadosItem,

        include:
          INCLUSAO_ITEM,
      });

  if (
    item.status ===
    "CONCLUIDO"
  ) {
    await registrarProducaoOdontologiaPlanoItem({
      cliente,

      pacienteId,

      planoId:
        plano.id,

      itemId:
        item.id,
    });
  }

  await recalcularTotalPlano({
    cliente,
    planoId:
      plano.id,
  });

  return {
    item,

    plano:
      await buscarPlanoInterno({
        cliente,
        pacienteId,
        planoId:
          plano.id,
      }),
  };
}

export async function concluirPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  profissionalResponsavelId = null,
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const plano =
    await buscarPlanoInterno({
      cliente,
      pacienteId,
      planoId,
    });

  if (
    ![
      "APROVADO",
      "EM_EXECUCAO",
      "CONCLUIDO",
    ].includes(
      plano.status,
    )
  ) {
    throw criarErro(
      "Somente planos aprovados ou em execuÃ§Ã£o podem ser concluÃ­dos.",
      409,
      "STATUS_PLANO_NAO_PERMITE_CONCLUSAO",
    );
  }

  const profissionalId =
    textoOpcional(
      profissionalResponsavelId,
    ) ??
    plano
      .profissionalResponsavelId ??
    null;

  if (!profissionalId) {
    throw criarErro(
      "Selecione o profissional responsÃ¡vel antes de concluir este plano.",
      422,
      "PROFISSIONAL_RESPONSAVEL_OBRIGATORIO",
    );
  }

  await validarProfissional({
    cliente,
    profissionalId,
  });

  if (
    !Array.isArray(
      plano.itens,
    ) ||
    plano.itens.length ===
      0
  ) {
    throw criarErro(
      "O plano nÃ£o possui procedimentos para concluir.",
      409,
      "PLANO_SEM_PROCEDIMENTOS",
    );
  }

  const itensParaConcluir =
    plano.itens.filter(
      (
        item,
      ) =>
        item.status !==
        "CANCELADO",
    );

  if (
    itensParaConcluir.length ===
    0
  ) {
    throw criarErro(
      "Todos os procedimentos deste plano estÃ£o cancelados.",
      409,
      "PLANO_SOMENTE_COM_ITENS_CANCELADOS",
    );
  }

  /*
   * PROTECAO_CONCLUSAO_PLANO
   *
   * Todos os procedimentos sao validados antes do primeiro
   * update. Se existir um financeiro aberto, nada e concluido.
   */
  const itensQueSeraoConcluidos =
    itensParaConcluir.filter(
      (
        item,
      ) =>
        item.status !==
        "CONCLUIDO",
    );

  await garantirFechamentoFinanceiroParaConclusao({
    cliente,

    planoId:
      plano.id,

    itemIds:
      itensQueSeraoConcluidos.map(
        (
          item,
        ) =>
          item.id,
      ),
  });
  const agora =
    new Date();

  if (
    plano
      .profissionalResponsavelId !==
    profissionalId
  ) {
    await cliente
      .planoTratamentoOdontologico
      .update({
        where: {
          id:
            plano.id,
        },

        data: {
          profissionalResponsavelId:
            profissionalId,
        },
      });
  }

  for (
    const item of
    itensParaConcluir
  ) {
    if (
      item.status !==
      "CONCLUIDO"
    ) {
      if (item.procedimentoId) {
        await consumirEstoqueDoProcedimento({
          cliente,
          areaSistema: AREA_ODONTOLOGIA,
          usuario,
          procedimentoId: item.procedimentoId,
          quantidadeRealizada: item.quantidade,
          origemTipo: "ODONTOLOGIA_PLANO_ITEM",
          origemRegistroId: item.id,
        });
      }

      await cliente
        .planoTratamentoOdontologicoItem
        .update({
          where: {
            id:
              item.id,
          },

          data: {
            status:
              "CONCLUIDO",

            iniciadoEm:
              item.iniciadoEm ??
              agora,

            concluidoEm:
              item.concluidoEm ??
              agora,

            canceladoEm:
              null,
          },
        });
    }

    await registrarProducaoOdontologiaPlanoItem({
      cliente,

      pacienteId,

      planoId:
        plano.id,

      itemId:
        item.id,
    });
  }

  await garantirContaReceberPlanoOdontologico({
    cliente,

    pacienteId,

    planoId:
      plano.id,

    dataCompetencia:
      agora,
  });

  await cliente
    .planoTratamentoOdontologico
    .update({
      where: {
        id:
          plano.id,
      },

      data: {
        profissionalResponsavelId:
          profissionalId,

        status:
          "CONCLUIDO",

        iniciadoEm:
          plano.iniciadoEm ??
          agora,

        concluidoEm:
          plano.concluidoEm ??
          agora,

        canceladoEm:
          null,
      },
    });

  return buscarPlanoInterno({
    cliente,
    pacienteId,
    planoId:
      plano.id,
  });
}

export async function cancelarConclusaoItemPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  itemId,
  motivo,
  usuario,
  cliente = prisma,
}) {
  garantirAreaOdontologia();
  const item = await buscarItemInterno({ cliente, pacienteId, planoId, itemId });
  if (item.status !== "CONCLUIDO") {
    throw criarErro("Somente procedimentos concluidos podem ser cancelados com estorno.", 409, "ITEM_NAO_CONCLUIDO");
  }
  const observacao = String(motivo || "").trim();
  if (observacao.length < 5) {
    throw criarErro("Informe o motivo do cancelamento com pelo menos 5 caracteres.", 422, "MOTIVO_CANCELAMENTO_INVALIDO");
  }

  await estornarEstoqueDoProcedimento({
    cliente,
    areaSistema: AREA_ODONTOLOGIA,
    usuario,
    origemTipo: "ODONTOLOGIA_PLANO_ITEM",
    origemRegistroId: item.id,
    observacao,
  });

  await cliente.planoTratamentoOdontologicoItem.update({
    where: { id: item.id },
    data: { status: "CANCELADO", canceladoEm: new Date(), observacoes: observacao },
  });
  return buscarItemInterno({ cliente, pacienteId, planoId, itemId });
}
export async function removerItemPlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  itemId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const plano =
    await buscarPlanoInterno({
      cliente,
      pacienteId,
      planoId,
      detalhado:
        false,
    });

  garantirEstruturaPlanoEditavel(
    plano,
  );

  if (
    ![
      "RASCUNHO",
      "EM_ANALISE",
    ].includes(
      plano.status,
    )
  ) {
    throw criarErro(
      "A exclusão de itens é permitida somente enquanto o plano estiver em rascunho ou análise.",
      409,
      "EXCLUSAO_ITEM_NAO_PERMITIDA",
    );
  }

  const item =
    await buscarItemInterno({
      cliente,
      pacienteId,
      planoId,
      itemId,
    });

  await cliente
    .planoTratamentoOdontologicoItem
    .delete({
      where: {
        id:
          item.id,
      },
    });

  await recalcularTotalPlano({
    cliente,
    planoId:
      plano.id,
  });

  return {
    removidoId:
      item.id,

    plano:
      await buscarPlanoInterno({
        cliente,
        pacienteId,
        planoId:
          plano.id,
      }),
  };
}
