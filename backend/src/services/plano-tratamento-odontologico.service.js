import prisma from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

import {
  cancelarFinanceiroEProducaoItemPlano,
  registrarProducaoOdontologiaPlanoItem,
} from "./producao-profissional.service.js";
import { avaliarRecebimentoConta } from "./cobranca-unica.service.js";

import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
  itensEstoqueComNome,
  resumirBaixaEstoqueConsumo,
} from "./consumo-procedimento.service.js";

import {
  garantirContaReceberPlanoOdontologico,
} from "./recebimento-producao.service.js";

import { converterDataCalendario } from "../utils/data-calendario.js";
import { listarProfissionaisClinica } from "./orcamento-unificado.service.js";
import { profissionalAtendeArea } from "../lib/profissionais-area.js";
import {
  deCentavos,
  multiplicarCentavos,
  paraCentavos,
} from "../utils/dinheiro.js";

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

  try {
    return converterDataCalendario(valor);
  } catch {
    throw criarErro(
      "A data informada é inválida.",
      422,
      "DATA_INVALIDA",
    );
  }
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

  // Centavos exatos (varredura 10): Decimal da forma textual, sem
  // float — desconto de R$ 50,00 grava 50,00, nunca 49,93.
  return deCentavos(paraCentavos(numero));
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

export function calcularValorItemPlano({
  quantidade,
  valorUnitario,
  desconto,
  acrescimo,
}) {
  // Centavos exatos (varredura 10) e desconto maior que o item é
  // erro claro, nunca clamp silencioso para zero.
  const brutoCentavos = multiplicarCentavos(quantidade, valorUnitario) ?? 0;
  const descontoCentavos = paraCentavos(desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(acrescimo) ?? 0;
  if (descontoCentavos > brutoCentavos + acrescimoCentavos) {
    throw criarErro(
      "O desconto do item é maior que o valor do item. Ajuste o desconto ou o valor unitário.",
      422,
      "DESCONTO_ITEM_MAIOR_QUE_VALOR",
    );
  }
  return deCentavos(brutoCentavos - descontoCentavos + acrescimoCentavos);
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

// Prontuário odontológico do paciente, criado na hora se ainda não
// existir (varredura 9): paciente cadastrado na Harmonização que
// abre o Plano de tratamento direto recebia 404 em planos/opções —
// a tela mostrava "nenhum profissional ativo" (opções não
// carregaram) e "Salvar alterações" não salvava nada, embora o
// profissional ativo aparecesse nas outras telas. Abrir o plano no
// ambiente de Odontologia é o ato que abre o prontuário, igual ao
// fluxo de criar/obter prontuário da tela clínica.
async function buscarProntuarioPaciente({
  cliente,
  pacienteId,
  usuario = null,
}) {
  const pacienteIdNormalizado =
    textoObrigatorio(
      pacienteId,
      "O paciente não foi informado.",
    );

  const selecao = {
    id:
      true,

    pacienteId:
      true,

    status:
      true,
  };

  const existente =
    await cliente
      .prontuarioOdontologico
      .findFirst({
        where: {
          pacienteId:
            pacienteIdNormalizado,

          areaSistema:
            AREA_ODONTOLOGIA,
        },

        select: selecao,
      });

  if (existente) {
    return existente;
  }

  const paciente =
    await cliente
      .paciente
      .findFirst({
        where: {
          id:
            pacienteIdNormalizado,
        },

        select: {
          id:
            true,
        },
      });

  if (!paciente) {
    throw criarErro(
      "Paciente não encontrado.",
      404,
      "PACIENTE_NAO_ENCONTRADO",
    );
  }

  try {
    return await cliente
      .prontuarioOdontologico
      .create({
        data: {
          areaSistema:
            AREA_ODONTOLOGIA,

          pacienteId:
            pacienteIdNormalizado,

          profissionalResponsavelId:
            usuario?.id ??
            null,

          status:
            "ATIVO",
        },

        select: selecao,
      });
  } catch (erro) {
    // Corrida: outra requisição abriu o prontuário primeiro
    // (unique paciente+área) — devolve o vencedor.
    if (erro?.code !== "P2002") {
      throw erro;
    }

    const vencedor =
      await cliente
        .prontuarioOdontologico
        .findFirst({
          where: {
            pacienteId:
              pacienteIdNormalizado,

            areaSistema:
              AREA_ODONTOLOGIA,
          },

          select: selecao,
        });

    if (!vencedor) {
      throw erro;
    }

    return vencedor;
  }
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

          ativo:
            true,
        },

        select: {
          id: true,
          perfil: true,
          profissao: true,
          ativo: true,
          acessoSistema: true,
          areasPermitidas: true,
        },
      });

  // Regra única: ADMIN sem Odontologia não é curinga; legado sem
  // áreas e profissional sem login atendem normalmente.
  if (
    !profissional ||
    !profissionalAtendeArea(profissional, AREA_ODONTOLOGIA)
  ) {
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
      calcularValorItemPlano({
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

  // Centavos exatos (varredura 10): subtotal 500,00 - desconto
  // 50,00 = 450,00 sempre; desconto maior que subtotal+acréscimo é
  // erro claro (antes o clamp para zero escondia o desconto errado
  // e o total saía divergente do desconto exibido).
  const subtotalCentavos = plano.itens.reduce(
    (acumulado, item) => acumulado + (paraCentavos(item.valorTotal) ?? 0),
    0,
  );
  const descontoCentavos = paraCentavos(plano.desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(plano.acrescimo) ?? 0;
  if (descontoCentavos > subtotalCentavos + acrescimoCentavos) {
    throw criarErro(
      "O desconto do plano é maior que o valor total dos itens. Ajuste o desconto do plano.",
      422,
      "DESCONTO_PLANO_MAIOR_QUE_TOTAL",
    );
  }
  const valorTotal = deCentavos(
    subtotalCentavos - descontoCentavos + acrescimoCentavos,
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
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioPaciente({
      cliente,
      pacienteId,
      usuario,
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
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const prontuario =
    await buscarProntuarioPaciente({
      cliente,
      pacienteId,
      usuario,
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

      listarProfissionaisClinica(cliente, {
        areaSistema: AREA_ODONTOLOGIA,
        usuarioLogado: usuario,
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
      usuario,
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
            "PROFISSIONAL" ||
          usuario?.perfil ===
            "ADMIN"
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
      ["CANCELADO", "RECUSADO"].includes(status)
      && !["CANCELADO", "RECUSADO"].includes(atual.status)
      && cliente.contaReceber?.findMany
    ) {
      const contasPlano = await cliente.contaReceber.findMany({
        where: {
          OR: [
            { planoTratamentoOdontologicoId: atual.id },
            {
              planoTratamentoOdontologicoItemId: {
                in: (atual.itens || []).map((item) => item.id),
              },
            },
          ],
          status: { not: "CANCELADA" },
        },
        include: { parcelas: true, pagamentos: true },
      }).catch(() => []);
      const comRecebimento = (contasPlano || []).filter(
        (conta) => avaliarRecebimentoConta(conta).temRecebimento,
      );
      if (comRecebimento.length) {
        const erro = criarErro(
          "Este plano já possui valor recebido e não pode ser cancelado/recusado. Estorne o pagamento no Financeiro antes.",
          409,
          "PLANO_COM_RECEBIMENTO_NAO_CANCELAVEL",
        );
        erro.contasComRecebimento = comRecebimento.map((conta) => ({
          id: conta.id,
          descricao: conta.descricao,
          valorTotal: Number(conta.valorTotal),
          recebido: avaliarRecebimentoConta(conta).recebido,
          status: conta.status,
        }));
        throw erro;
      }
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

  // Item concluído não é descancelado/cancelado por PATCH
  // (varredura 11): o caminho é cancelar-conclusao, que bloqueia
  // com recebimento e reverte estoque/produção/conta.
  if (atual.status === "CONCLUIDO" && dadosItem.status !== "CONCLUIDO") {
    throw criarErro(
      "Procedimento concluído só pode ser cancelado pela ação de cancelar a conclusão, com estorno de estoque e financeiro.",
      409,
      "ITEM_CONCLUIDO_USAR_CANCELAR_CONCLUSAO",
    );
  }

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

  let baixaEstoque = null;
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
      // Baixa nomeada na resposta (varredura 13): a auditoria do
      // concluir item registra produto+quantidade, nunca genérico.
      baixaEstoque = await resumirBaixaEstoqueConsumo(
        cliente,
        await consumirEstoqueDoProcedimento({
          cliente,
          areaSistema: AREA_ODONTOLOGIA,
          usuario,
          procedimentoId: dadosItem.procedimentoId,
          quantidadeRealizada: dadosItem.quantidade,
          origemTipo: "ODONTOLOGIA_PLANO_ITEM",
          origemRegistroId: atual.id,
          pacienteId,
        }),
      );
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

    // Só quando esta ação concluiu e baixou estoque; edição comum
    // não inventa baixa na auditoria.
    ...(baixaEstoque ? { baixaEstoque } : {}),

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
      "Somente planos aprovados ou em execução podem ser concluídos.",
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
      "Selecione o profissional responsável antes de concluir este plano.",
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
      "O plano não possui procedimentos para concluir.",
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
      "Todos os procedimentos deste plano estão cancelados.",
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

  const baixasEstoquePlano = [];
  for (
    const item of
    itensParaConcluir
  ) {
    if (
      item.status !==
      "CONCLUIDO"
    ) {
      if (item.procedimentoId) {
        baixasEstoquePlano.push(
          await resumirBaixaEstoqueConsumo(
            cliente,
            await consumirEstoqueDoProcedimento({
              cliente,
              areaSistema: AREA_ODONTOLOGIA,
              usuario,
              procedimentoId: item.procedimentoId,
              quantidadeRealizada: item.quantidade,
              origemTipo: "ODONTOLOGIA_PLANO_ITEM",
              origemRegistroId: item.id,
              pacienteId,
            }),
          ),
        );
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

  const planoConcluido = await buscarPlanoInterno({
    cliente,
    pacienteId,
    planoId:
      plano.id,
  });
  // Baixa nomeada na resposta (varredura 13) para a auditoria do
  // concluir plano: itens de todos os procedimentos concluídos.
  return {
    ...planoConcluido,
    baixaEstoque: {
      itens: baixasEstoquePlano.flatMap((baixa) => baixa.itens),
      pendencias: baixasEstoquePlano.flatMap((baixa) => baixa.pendencias),
      transferencias: baixasEstoquePlano.flatMap((baixa) => baixa.transferencias),
      idempotente: baixasEstoquePlano.every((baixa) => baixa.idempotente),
    },
  };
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
  const observacao = String(motivo || "").trim();
  if (observacao.length < 5) {
    throw criarErro("Informe o motivo do cancelamento com pelo menos 5 caracteres.", 422, "MOTIVO_CANCELAMENTO_INVALIDO");
  }
  if (item.status === "CANCELADO") {
    // Idempotente: cancelar de novo não estorna segunda vez.
    const atual = await buscarItemInterno({ cliente, pacienteId, planoId, itemId });
    return { ...atual, jaCancelado: true, idempotente: true };
  }
  if (item.status !== "CONCLUIDO") {
    throw criarErro("Somente procedimentos concluidos podem ser cancelados com estorno.", 409, "ITEM_NAO_CONCLUIDO");
  }

  // Financeiro primeiro (varredura 11): qualquer recebimento na
  // conta do item/plano bloqueia 409 orientando estornar; sem
  // recebimento cancela produção e conta do item (a conta do
  // plano aprovado é preservada). Antes só o estoque voltava e
  // produção/conta ficavam vivas com o item cancelado.
  const financeiro = await cancelarFinanceiroEProducaoItemPlano({
    cliente,
    itemId: item.id,
    planoId,
    motivo: observacao,
  });

  const estorno = await estornarEstoqueDoProcedimento({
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
  const atual = await buscarItemInterno({ cliente, pacienteId, planoId, itemId });
  return {
    ...atual,
    jaCancelado: false,
    idempotente: false,
    cancelamento: {
      estoqueEstornado: !estorno.idempotente,
      // Devolução nomeada (varredura 13): produto+quantidade que
      // voltou ao estoque, para a auditoria nunca ficar genérica.
      itensDevolvidos: await itensEstoqueComNome(cliente, estorno.estornos || []),
      pendenciasLimpas: estorno.pendenciasLimpas || 0,
      contasCanceladas: financeiro.contasCanceladas,
      contasPreservadas: financeiro.contasPreservadas,
      producaoCancelada: financeiro.producao?.statusRepasse === "CANCELADO",
    },
  };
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
