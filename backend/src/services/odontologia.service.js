import prisma from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const TIPOS_DENTICAO =
  new Set([
    "PERMANENTE",
    "DECIDUA",
    "MISTA",
  ]);

const STATUS_PRONTUARIO =
  new Set([
    "ATIVO",
    "ARQUIVADO",
  ]);

const STATUS_ODONTOGRAMA =
  new Set([
    "RASCUNHO",
    "ATIVO",
    "FINALIZADO",
    "ARQUIVADO",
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

const nomesDentesPermanentes = {
  1:
    "Incisivo central",

  2:
    "Incisivo lateral",

  3:
    "Canino",

  4:
    "Primeiro pré-molar",

  5:
    "Segundo pré-molar",

  6:
    "Primeiro molar",

  7:
    "Segundo molar",

  8:
    "Terceiro molar",
};

const nomesDentesDeciduos = {
  1:
    "Incisivo central decíduo",

  2:
    "Incisivo lateral decíduo",

  3:
    "Canino decíduo",

  4:
    "Primeiro molar decíduo",

  5:
    "Segundo molar decíduo",
};

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ODONTOLOGIA",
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

  if (
    !resultado
  ) {
    throw criarErro(
      mensagem,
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

  if (
    !texto
  ) {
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
  const normalizado =
    normalizarCodigo(
      valor,
      padrao,
    );

  if (
    !permitidos.has(
      normalizado,
    )
  ) {
    throw criarErro(
      mensagem,
    );
  }

  return normalizado;
}

function normalizarBooleano(
  valor,
) {
  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const normalizado =
    String(
      valor ?? "",
    )
    .trim()
    .toLowerCase();

  if (
    [
      "true",
      "1",
      "sim",
      "yes",
    ].includes(
      normalizado,
    )
  ) {
    return true;
  }

  if (
    [
      "false",
      "0",
      "nao",
      "não",
      "no",
    ].includes(
      normalizado,
    )
  ) {
    return false;
  }

  return Boolean(
    valor,
  );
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
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "A data informada é inválida.",
    );
  }

  return data;
}

function garantirAreaOdontologia() {
  const areaAtiva =
    obterAreaAtivaContexto();

  if (
    areaAtiva !==
    AREA_ODONTOLOGIA
  ) {
    throw criarErro(
      "O prontuário odontológico somente pode ser acessado no ambiente de Odontologia.",
      403,
      "AREA_ODONTOLOGIA_OBRIGATORIA",
    );
  }
}

function descricaoLocalizacao({
  arcada,
  lado,
}) {
  const nomeArcada =
    arcada ===
    "SUPERIOR"
      ? "superior"
      : "inferior";

  const nomeLado =
    lado ===
    "DIREITO"
      ? "direito"
      : "esquerdo";

  return {
    nomeArcada,
    nomeLado,
  };
}

function montarDentesPermanentes() {
  const quadrantes = [
    {
      quadrante:
        1,

      arcada:
        "SUPERIOR",

      lado:
        "DIREITO",

      posicoes:
        [
          8, 7, 6, 5,
          4, 3, 2, 1,
        ],
    },

    {
      quadrante:
        2,

      arcada:
        "SUPERIOR",

      lado:
        "ESQUERDO",

      posicoes:
        [
          1, 2, 3, 4,
          5, 6, 7, 8,
        ],
    },

    {
      quadrante:
        3,

      arcada:
        "INFERIOR",

      lado:
        "ESQUERDO",

      posicoes:
        [
          8, 7, 6, 5,
          4, 3, 2, 1,
        ],
    },

    {
      quadrante:
        4,

      arcada:
        "INFERIOR",

      lado:
        "DIREITO",

      posicoes:
        [
          1, 2, 3, 4,
          5, 6, 7, 8,
        ],
    },
  ];

  const dentes = [];

  for (
    const quadrante of
    quadrantes
  ) {
    for (
      const posicao of
      quadrante.posicoes
    ) {
      const localizacao =
        descricaoLocalizacao(
          quadrante,
        );

      dentes.push({
        areaSistema:
          AREA_ODONTOLOGIA,

        numero:
          `${quadrante.quadrante}${posicao}`,

        tipoDente:
          "PERMANENTE",

        arcada:
          quadrante.arcada,

        lado:
          quadrante.lado,

        nome:
          [
            nomesDentesPermanentes[
              posicao
            ],
            localizacao.nomeArcada,
            localizacao.nomeLado,
          ].join(
            " ",
          ),

        condicaoGeral:
          "SAUDAVEL",

        ausente:
          false,

        statusTratamento:
          "NAO_INICIADO",
      });
    }
  }

  return dentes;
}

function montarDentesDeciduos() {
  const quadrantes = [
    {
      quadrante:
        5,

      arcada:
        "SUPERIOR",

      lado:
        "DIREITO",

      posicoes:
        [
          5, 4, 3, 2, 1,
        ],
    },

    {
      quadrante:
        6,

      arcada:
        "SUPERIOR",

      lado:
        "ESQUERDO",

      posicoes:
        [
          1, 2, 3, 4, 5,
        ],
    },

    {
      quadrante:
        7,

      arcada:
        "INFERIOR",

      lado:
        "ESQUERDO",

      posicoes:
        [
          5, 4, 3, 2, 1,
        ],
    },

    {
      quadrante:
        8,

      arcada:
        "INFERIOR",

      lado:
        "DIREITO",

      posicoes:
        [
          1, 2, 3, 4, 5,
        ],
    },
  ];

  const dentes = [];

  for (
    const quadrante of
    quadrantes
  ) {
    for (
      const posicao of
      quadrante.posicoes
    ) {
      const localizacao =
        descricaoLocalizacao(
          quadrante,
        );

      dentes.push({
        areaSistema:
          AREA_ODONTOLOGIA,

        numero:
          `${quadrante.quadrante}${posicao}`,

        tipoDente:
          "DECIDUO",

        arcada:
          quadrante.arcada,

        lado:
          quadrante.lado,

        nome:
          [
            nomesDentesDeciduos[
              posicao
            ],
            localizacao.nomeArcada,
            localizacao.nomeLado,
          ].join(
            " ",
          ),

        condicaoGeral:
          "SAUDAVEL",

        ausente:
          false,

        statusTratamento:
          "NAO_INICIADO",
      });
    }
  }

  return dentes;
}

function montarDentes(
  tipoDenticao,
) {
  if (
    tipoDenticao ===
    "PERMANENTE"
  ) {
    return montarDentesPermanentes();
  }

  if (
    tipoDenticao ===
    "DECIDUA"
  ) {
    return montarDentesDeciduos();
  }

  return [
    ...montarDentesPermanentes(),
    ...montarDentesDeciduos(),
  ];
}

function snapshotOdontograma(
  odontograma,
) {
  return {
    titulo:
      odontograma.titulo ??
      null,

    tipoDenticao:
      odontograma.tipoDenticao,

    status:
      odontograma.status,

    versao:
      odontograma.versao,

    dataAvaliacao:
      odontograma
        .dataAvaliacao
        ?.toISOString?.() ??
      odontograma.dataAvaliacao ??
      null,

    observacoes:
      odontograma.observacoes ??
      null,

    finalizadoEm:
      odontograma
        .finalizadoEm
        ?.toISOString?.() ??
      odontograma.finalizadoEm ??
      null,

    arquivadoEm:
      odontograma
        .arquivadoEm
        ?.toISOString?.() ??
      odontograma.arquivadoEm ??
      null,
  };
}

function snapshotDente(
  dente,
) {
  return {
    numero:
      dente.numero,

    nome:
      dente.nome ??
      null,

    tipoDente:
      dente.tipoDente,

    arcada:
      dente.arcada,

    lado:
      dente.lado,

    condicaoGeral:
      dente.condicaoGeral,

    ausente:
      Boolean(
        dente.ausente,
      ),

    diagnostico:
      dente.diagnostico ??
      null,

    tratamentoIndicado:
      dente.tratamentoIndicado ??
      null,

    tratamentoRealizado:
      dente.tratamentoRealizado ??
      null,

    statusTratamento:
      dente.statusTratamento,

    observacoes:
      dente.observacoes ??
      null,
  };
}

function snapshotFace(
  face,
) {
  return {
    face:
      face.face,

    condicao:
      face.condicao,

    diagnostico:
      face.diagnostico ??
      null,

    tratamentoIndicado:
      face.tratamentoIndicado ??
      null,

    tratamentoRealizado:
      face.tratamentoRealizado ??
      null,

    statusTratamento:
      face.statusTratamento,

    observacoes:
      face.observacoes ??
      null,
  };
}

const includeProntuario = {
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

      perfil:
        true,

      profissao:
        true,
    },
  },

  odontogramas: {
    orderBy: {
      versao:
        "desc",
    },

    select: {
      id:
        true,

      tipoDenticao:
        true,

      status:
        true,

      versao:
        true,

      titulo:
        true,

      dataAvaliacao:
        true,

      observacoes:
        true,

      finalizadoEm:
        true,

      arquivadoEm:
        true,

      createdAt:
        true,

      updatedAt:
        true,

      profissional: {
        select: {
          id:
            true,

          nome:
            true,

          profissao:
            true,
        },
      },

      _count: {
        select: {
          dentes:
            true,

          historicos:
            true,
        },
      },
    },
  },
};

const includeOdontogramaDetalhado = {
  prontuario: {
    select: {
      id:
        true,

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

          dataNascimento:
            true,
        },
      },
    },
  },

  profissional: {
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

  dentes: {
    orderBy: {
      numero:
        "asc",
    },

    include: {
      faces: {
        orderBy: {
          face:
            "asc",
        },
      },
    },
  },

  historicos: {
    orderBy: {
      createdAt:
        "desc",
    },

    take:
      100,

    include: {
      usuario: {
        select: {
          id:
            true,

          nome:
            true,

          email:
            true,
        },
      },
    },
  },
};

async function garantirPaciente({
  cliente,
  pacienteId,
}) {
  const paciente =
    await cliente
      .paciente
      .findUnique({
        where: {
          id:
            pacienteId,
        },

        select: {
          id:
            true,

          nome:
            true,
        },
      });

  if (
    !paciente
  ) {
    throw criarErro(
      "Paciente não encontrado.",
      404,
      "PACIENTE_NAO_ENCONTRADO",
    );
  }

  return paciente;
}

async function buscarProntuarioInterno({
  cliente,
  pacienteId,
  incluir = true,
}) {
  return cliente
    .prontuarioOdontologico
    .findFirst({
      where: {
        pacienteId,
      },

      include:
        incluir
          ? includeProntuario
          : undefined,
    });
}

async function buscarOdontogramaInterno({
  cliente,
  pacienteId,
  odontogramaId,
  detalhado = true,
}) {
  const odontograma =
    await cliente
      .odontograma
      .findFirst({
        where: {
          id:
            odontogramaId,

          prontuario: {
            pacienteId,
          },
        },

        include:
          detalhado
            ? includeOdontogramaDetalhado
            : undefined,
      });

  if (
    !odontograma
  ) {
    throw criarErro(
      "Odontograma não encontrado.",
      404,
      "ODONTOGRAMA_NAO_ENCONTRADO",
    );
  }

  return odontograma;
}

async function buscarDenteInterno({
  cliente,
  pacienteId,
  odontogramaId,
  denteId,
}) {
  const dente =
    await cliente
      .odontogramaDente
      .findFirst({
        where: {
          id:
            denteId,

          odontogramaId,

          odontograma: {
            prontuario: {
              pacienteId,
            },
          },
        },

        include: {
          faces: {
            orderBy: {
              face:
                "asc",
            },
          },
        },
      });

  if (
    !dente
  ) {
    throw criarErro(
      "Dente não encontrado no odontograma informado.",
      404,
      "DENTE_NAO_ENCONTRADO",
    );
  }

  return dente;
}

function dadosUsuario(
  usuario,
) {
  return {
    usuarioId:
      usuario?.id ??
      null,

    usuarioNome:
      textoOpcional(
        usuario?.nome,
      ),
  };
}

export async function obterProntuarioOdontologico({
  pacienteId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  await garantirPaciente({
    cliente,
    pacienteId,
  });

  return buscarProntuarioInterno({
    cliente,
    pacienteId,
  });
}

export async function criarOuObterProntuarioOdontologico({
  pacienteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  await garantirPaciente({
    cliente,
    pacienteId,
  });

  const existente =
    await buscarProntuarioInterno({
      cliente,
      pacienteId,
    });

  if (
    existente
  ) {
    return existente;
  }

  try {
    return await cliente
      .prontuarioOdontologico
      .create({
        data: {
          pacienteId,

          profissionalResponsavelId:
            usuario?.id ??
            null,

          status:
            normalizarEnum({
              valor:
                dados.status,

              permitidos:
                STATUS_PRONTUARIO,

              padrao:
                "ATIVO",

              mensagem:
                "Status do prontuário odontológico inválido.",
            }),

          observacoesGerais:
            textoOpcional(
              dados.observacoesGerais,
            ),

          alertasClinicos:
            textoOpcional(
              dados.alertasClinicos,
            ),
        },

        include:
          includeProntuario,
      });
  }
  catch (
    error
  ) {
    if (
      error?.code ===
      "P2002"
    ) {
      const prontuario =
        await buscarProntuarioInterno({
          cliente,
          pacienteId,
        });

      if (
        prontuario
      ) {
        return prontuario;
      }
    }

    throw error;
  }
}

export async function atualizarProntuarioOdontologico({
  pacienteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioInterno({
      cliente,
      pacienteId,
      incluir:
        false,
    });

  if (
    !prontuario
  ) {
    throw criarErro(
      "Prontuário odontológico não encontrado.",
      404,
      "PRONTUARIO_ODONTOLOGICO_NAO_ENCONTRADO",
    );
  }

  const atualizacao = {};

  if (
    propriedadeExiste(
      dados,
      "status",
    )
  ) {
    atualizacao.status =
      normalizarEnum({
        valor:
          dados.status,

        permitidos:
          STATUS_PRONTUARIO,

        padrao:
          "ATIVO",

        mensagem:
          "Status do prontuário odontológico inválido.",
      });
  }

  if (
    propriedadeExiste(
      dados,
      "observacoesGerais",
    )
  ) {
    atualizacao.observacoesGerais =
      textoOpcional(
        dados.observacoesGerais,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "alertasClinicos",
    )
  ) {
    atualizacao.alertasClinicos =
      textoOpcional(
        dados.alertasClinicos,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "assumirResponsabilidade",
    ) &&
    normalizarBooleano(
      dados.assumirResponsabilidade,
    )
  ) {
    atualizacao.profissionalResponsavelId =
      usuario?.id ??
      null;
  }

  if (
    Object.keys(
      atualizacao,
    ).length ===
    0
  ) {
    throw criarErro(
      "Nenhum campo válido foi informado para atualização.",
    );
  }

  return cliente
    .prontuarioOdontologico
    .update({
      where: {
        id:
          prontuario.id,
      },

      data:
        atualizacao,

      include:
        includeProntuario,
    });
}

const STATUS_ODONTOGRAMA_EDITAVEIS =
  new Set([
    "RASCUNHO",
    "ATIVO",
  ]);

const TRANSICOES_STATUS_ODONTOGRAMA = {
  RASCUNHO:
    new Set([
      "ATIVO",
      "FINALIZADO",
    ]),

  ATIVO:
    new Set([
      "FINALIZADO",
    ]),

  FINALIZADO:
    new Set([
      "ARQUIVADO",
    ]),

  ARQUIVADO:
    new Set(),
};

function garantirOdontogramaEditavel(
  odontograma,
) {
  if (
    !STATUS_ODONTOGRAMA_EDITAVEIS
      .has(
        odontograma.status,
      )
  ) {
    throw criarErro(
      "O odontograma finalizado ou arquivado é somente para leitura. Crie uma nova versão para continuar o registro clínico.",
      409,
      "ODONTOGRAMA_SOMENTE_LEITURA",
    );
  }
}

function garantirTransicaoStatusOdontograma({
  statusAtual,
  statusNovo,
}) {
  const permitidos =
    TRANSICOES_STATUS_ODONTOGRAMA[
      statusAtual
    ] ??
    new Set();

  if (
    !permitidos.has(
      statusNovo,
    )
  ) {
    throw criarErro(
      `Não é permitido alterar o odontograma de ${statusAtual} para ${statusNovo}.`,
      409,
      "TRANSICAO_STATUS_ODONTOGRAMA_INVALIDA",
    );
  }
}

export async function listarOdontogramasPaciente({
  pacienteId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  await garantirPaciente({
    cliente,
    pacienteId,
  });

  const prontuario =
    await buscarProntuarioInterno({
      cliente,
      pacienteId,
      incluir:
        false,
    });

  if (
    !prontuario
  ) {
    return [];
  }

  return cliente
    .odontograma
    .findMany({
      where: {
        prontuarioId:
          prontuario.id,
      },

      orderBy: {
        versao:
          "desc",
      },

      include: {
        profissional: {
          select: {
            id:
              true,

            nome:
              true,

            profissao:
              true,
          },
        },

        _count: {
          select: {
            dentes:
              true,

            historicos:
              true,
          },
        },
      },
    });
}

export async function criarOdontogramaOdontologico({
  pacienteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const tipoDenticao =
    normalizarEnum({
      valor:
        dados.tipoDenticao,

      permitidos:
        TIPOS_DENTICAO,

      padrao:
        "PERMANENTE",

      mensagem:
        "O tipo de dentição deve ser PERMANENTE, DECIDUA ou MISTA.",
    });

  const prontuario =
    await criarOuObterProntuarioOdontologico({
      pacienteId,
      dados: {
        observacoesGerais:
          dados.observacoesProntuario,

        alertasClinicos:
          dados.alertasClinicos,
      },
      usuario,
      cliente,
    });

  const resultadoVersao =
    await cliente
      .odontograma
      .aggregate({
        where: {
          prontuarioId:
            prontuario.id,
        },

        _max: {
          versao:
            true,
        },
      });

  const versao =
    (
      resultadoVersao
        ?._max
        ?.versao ??
      0
    ) + 1;

  const dentes =
    montarDentes(
      tipoDenticao,
    );

  const odontograma =
    await cliente
      .odontograma
      .create({
        data: {
          prontuarioId:
            prontuario.id,

          profissionalId:
            usuario?.id ??
            null,

          tipoDenticao,

          status:
            "RASCUNHO",

          versao,

          titulo:
            textoOpcional(
              dados.titulo,
            ) ??
            `Odontograma ${versao}`,

          dataAvaliacao:
            normalizarData(
              dados.dataAvaliacao,
            ) ??
            new Date(),

          observacoes:
            textoOpcional(
              dados.observacoes,
            ),

          dentes: {
            create:
              dentes,
          },
        },

        include:
          includeOdontogramaDetalhado,
      });

  await cliente
    .odontogramaHistorico
    .create({
      data: {
        odontogramaId:
          odontograma.id,

        ...dadosUsuario(
          usuario,
        ),

        entidade:
          "ODONTOGRAMA",

        tipoAlteracao:
          "CRIACAO",

        valorNovo: {
          tipoDenticao,

          versao,

          quantidadeDentes:
            dentes.length,

          titulo:
            odontograma.titulo,
        },

        dadosSnapshot:
          snapshotOdontograma(
            odontograma,
          ),

        observacao:
          "Odontograma criado com a estrutura dentária automática.",
      },
    });

  return buscarOdontogramaInterno({
    cliente,
    pacienteId,
    odontogramaId:
      odontograma.id,
  });
}

export async function buscarOdontogramaOdontologico({
  pacienteId,
  odontogramaId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  return buscarOdontogramaInterno({
    cliente,
    pacienteId,
    odontogramaId,
  });
}

export async function atualizarOdontogramaOdontologico({
  pacienteId,
  odontogramaId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const atual =
    await buscarOdontogramaInterno({
      cliente,
      pacienteId,
      odontogramaId,
      detalhado:
        false,
    });

  const possuiAlteracaoClinicaOdontograma =
    [
      "titulo",
      "observacoes",
      "dataAvaliacao",
    ].some(
      (campo) =>
        propriedadeExiste(
          dados,
          campo,
        ),
    );

  if (
    possuiAlteracaoClinicaOdontograma
  ) {
    garantirOdontogramaEditavel(
      atual,
    );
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
      "dataAvaliacao",
    )
  ) {
    atualizacao.dataAvaliacao =
      normalizarData(
        dados.dataAvaliacao,
      );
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
          STATUS_ODONTOGRAMA,

        padrao:
          atual.status,

        mensagem:
          "Status do odontograma inválido.",
      });

    garantirTransicaoStatusOdontograma({
      statusAtual:
        atual.status,

      statusNovo:
        status,
    });

    atualizacao.status =
      status;

    if (
      status ===
      "FINALIZADO"
    ) {
      atualizacao.finalizadoEm =
        atual.finalizadoEm ??
        new Date();

      atualizacao.arquivadoEm =
        null;
    }
    else if (
      status ===
      "ARQUIVADO"
    ) {
      atualizacao.finalizadoEm =
        atual.finalizadoEm ??
        new Date();

      atualizacao.arquivadoEm =
        atual.arquivadoEm ??
        new Date();
    }
    else {
      atualizacao.finalizadoEm =
        null;

      atualizacao.arquivadoEm =
        null;
    }
  }
  if (
    Object.keys(
      atualizacao,
    ).length ===
    0
  ) {
    throw criarErro(
      "Nenhum campo válido foi informado para atualização.",
    );
  }

  const atualizado =
    await cliente
      .odontograma
      .update({
        where: {
          id:
            atual.id,
        },

        data:
          atualizacao,
      });

  await cliente
    .odontogramaHistorico
    .create({
      data: {
        odontogramaId:
          atual.id,

        ...dadosUsuario(
          usuario,
        ),

        entidade:
          "ODONTOGRAMA",

        tipoAlteracao:
          "ATUALIZACAO",

        valorAnterior:
          snapshotOdontograma(
            atual,
          ),

        valorNovo:
          snapshotOdontograma(
            atualizado,
          ),

        dadosSnapshot:
          snapshotOdontograma(
            atualizado,
          ),
      },
    });

  return buscarOdontogramaInterno({
    cliente,
    pacienteId,
    odontogramaId:
      atual.id,
  });
}

export async function atualizarDenteOdontograma({
  pacienteId,
  odontogramaId,
  denteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const odontogramaParaEdicao =
    await buscarOdontogramaInterno({
      cliente,
      pacienteId,
      odontogramaId,
      detalhado:
        false,
    });

  garantirOdontogramaEditavel(
    odontogramaParaEdicao,
  );

  const atual =
    await buscarDenteInterno({
      cliente,
      pacienteId,
      odontogramaId,
      denteId,
    });

  const atualizacao = {};

  if (
    propriedadeExiste(
      dados,
      "nome",
    )
  ) {
    atualizacao.nome =
      textoOpcional(
        dados.nome,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "condicaoGeral",
    )
  ) {
    atualizacao.condicaoGeral =
      normalizarCodigo(
        dados.condicaoGeral,
        "SAUDAVEL",
      );
  }

  if (
    propriedadeExiste(
      dados,
      "ausente",
    )
  ) {
    atualizacao.ausente =
      normalizarBooleano(
        dados.ausente,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "diagnostico",
    )
  ) {
    atualizacao.diagnostico =
      textoOpcional(
        dados.diagnostico,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "tratamentoIndicado",
    )
  ) {
    atualizacao.tratamentoIndicado =
      textoOpcional(
        dados.tratamentoIndicado,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "tratamentoRealizado",
    )
  ) {
    atualizacao.tratamentoRealizado =
      textoOpcional(
        dados.tratamentoRealizado,
      );
  }

  if (
    propriedadeExiste(
      dados,
      "statusTratamento",
    )
  ) {
    atualizacao.statusTratamento =
      normalizarCodigo(
        dados.statusTratamento,
        "NAO_INICIADO",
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
    Object.keys(
      atualizacao,
    ).length ===
    0
  ) {
    throw criarErro(
      "Nenhum campo válido do dente foi informado.",
    );
  }

  const atualizado =
    await cliente
      .odontogramaDente
      .update({
        where: {
          id:
            atual.id,
        },

        data:
          atualizacao,
      });

  await cliente
    .odontogramaHistorico
    .create({
      data: {
        odontogramaId:
          atual.odontogramaId,

        denteId:
          atual.id,

        ...dadosUsuario(
          usuario,
        ),

        entidade:
          "DENTE",

        tipoAlteracao:
          "ATUALIZACAO",

        valorAnterior:
          snapshotDente(
            atual,
          ),

        valorNovo:
          snapshotDente(
            atualizado,
          ),

        dadosSnapshot:
          snapshotDente(
            atualizado,
          ),

        observacao:
          textoOpcional(
            dados.observacaoHistorico,
          ),
      },
    });

  return buscarDenteInterno({
    cliente,
    pacienteId,
    odontogramaId,
    denteId:
      atual.id,
  });
}

export async function salvarFaceOdontograma({
  pacienteId,
  odontogramaId,
  denteId,
  face,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const odontogramaParaEdicao =
    await buscarOdontogramaInterno({
      cliente,
      pacienteId,
      odontogramaId,
      detalhado:
        false,
    });

  garantirOdontogramaEditavel(
    odontogramaParaEdicao,
  );

  const faceNormalizada =
    normalizarEnum({
      valor:
        face,

      permitidos:
        FACES_DENTARIAS,

      padrao:
        null,

      mensagem:
        "Face dentária inválida.",
    });

  const dente =
    await buscarDenteInterno({
      cliente,
      pacienteId,
      odontogramaId,
      denteId,
    });

  const existente =
    await cliente
      .odontogramaFace
      .findFirst({
        where: {
          denteId:
            dente.id,

          face:
            faceNormalizada,
        },
      });

  const dadosFace = {
    condicao:
      normalizarCodigo(
        dados.condicao,
        existente?.condicao ??
        "SAUDAVEL",
      ),

    diagnostico:
      propriedadeExiste(
        dados,
        "diagnostico",
      )
        ? textoOpcional(
            dados.diagnostico,
          )
        : existente?.diagnostico ??
          null,

    tratamentoIndicado:
      propriedadeExiste(
        dados,
        "tratamentoIndicado",
      )
        ? textoOpcional(
            dados.tratamentoIndicado,
          )
        : existente
            ?.tratamentoIndicado ??
          null,

    tratamentoRealizado:
      propriedadeExiste(
        dados,
        "tratamentoRealizado",
      )
        ? textoOpcional(
            dados.tratamentoRealizado,
          )
        : existente
            ?.tratamentoRealizado ??
          null,

    statusTratamento:
      normalizarCodigo(
        dados.statusTratamento,
        existente
          ?.statusTratamento ??
        "NAO_INICIADO",
      ),

    observacoes:
      propriedadeExiste(
        dados,
        "observacoes",
      )
        ? textoOpcional(
            dados.observacoes,
          )
        : existente?.observacoes ??
          null,
  };

  let salva;

  if (
    existente
  ) {
    salva =
      await cliente
        .odontogramaFace
        .update({
          where: {
            id:
              existente.id,
          },

          data:
            dadosFace,
        });
  }
  else {
    salva =
      await cliente
        .odontogramaFace
        .create({
          data: {
            denteId:
              dente.id,

            face:
              faceNormalizada,

            ...dadosFace,
          },
        });
  }

  await cliente
    .odontogramaHistorico
    .create({
      data: {
        odontogramaId:
          dente.odontogramaId,

        denteId:
          dente.id,

        faceId:
          salva.id,

        ...dadosUsuario(
          usuario,
        ),

        entidade:
          "FACE",

        tipoAlteracao:
          existente
            ? "ATUALIZACAO"
            : "CRIACAO",

        valorAnterior:
          existente
            ? snapshotFace(
                existente,
              )
            : null,

        valorNovo:
          snapshotFace(
            salva,
          ),

        dadosSnapshot:
          snapshotFace(
            salva,
          ),

        observacao:
          textoOpcional(
            dados.observacaoHistorico,
          ),
      },
    });

  return salva;
}

export async function listarHistoricoOdontograma({
  pacienteId,
  odontogramaId,
  limite = 200,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const odontograma =
    await buscarOdontogramaInterno({
      cliente,
      pacienteId,
      odontogramaId,
      detalhado:
        false,
    });

  const limiteNormalizado =
    Math.min(
      Math.max(
        Number(
          limite,
        ) ||
        200,
        1,
      ),
      500,
    );

  return cliente
    .odontogramaHistorico
    .findMany({
      where: {
        odontogramaId:
          odontograma.id,
      },

      orderBy: {
        createdAt:
          "desc",
      },

      take:
        limiteNormalizado,

      include: {
        usuario: {
          select: {
            id:
              true,

            nome:
              true,

            email:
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
          },
        },

        face: {
          select: {
            id:
              true,

            face:
              true,
          },
        },
      },
    });
}

export function obterResumoCatalogoDentario() {
  return {
    permanente:
      montarDentesPermanentes()
        .length,

    decidua:
      montarDentesDeciduos()
        .length,

    mista:
      montarDentes(
        "MISTA",
      ).length,
  };
}