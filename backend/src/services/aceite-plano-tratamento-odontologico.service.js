import crypto from "node:crypto";

import prisma from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

import {
  buscarPlanoTratamentoOdontologico,
} from "./plano-tratamento-odontologico.service.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const STATUS_PERMITIDOS_ACEITE =
  new Set([
    "RASCUNHO",
    "EM_ANALISE",
    "APROVADO",
  ]);

const METODOS_ACEITE =
  new Set([
    "CONFIRMACAO_PRESENCIAL",
    "ASSINATURA_MANUAL",
    "ACEITE_DIGITAL",
  ]);

const DECLARACAO_PADRAO =
  [
    "Declaro que recebi as informações sobre o plano de tratamento odontológico,",
    "incluindo os procedimentos, valores, etapas, benefícios, limitações e alternativas,",
    "e que estou de acordo com sua realização.",
  ].join(" ");

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ACEITE_PLANO_TRATAMENTO",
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

function garantirAreaOdontologia() {
  if (
    obterAreaAtivaContexto() !==
      AREA_ODONTOLOGIA
  ) {
    throw criarErro(
      "O aceite do plano somente pode ser registrado no ambiente de Odontologia.",
      403,
      "AREA_ODONTOLOGIA_OBRIGATORIA",
    );
  }
}

function textoOpcional(
  valor,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  return String(
    valor,
  ).trim() ||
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
      "CAMPO_ACEITE_OBRIGATORIO",
    );
  }

  return resultado;
}

function normalizarMetodo(
  valor,
) {
  const metodo =
    String(
      valor ||
      "CONFIRMACAO_PRESENCIAL",
    )
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toUpperCase();

  if (
    !METODOS_ACEITE.has(
      metodo,
    )
  ) {
    throw criarErro(
      "O método de aceite informado é inválido.",
      422,
      "METODO_ACEITE_INVALIDO",
    );
  }

  return metodo;
}

function normalizarSnapshot(
  valor,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  if (
    valor instanceof Date
  ) {
    return valor.toISOString();
  }

  if (
    Array.isArray(
      valor,
    )
  ) {
    return valor.map(
      normalizarSnapshot,
    );
  }

  if (
    typeof valor ===
      "object"
  ) {
    if (
      typeof valor.toJSON ===
        "function" &&
      valor.constructor?.name !==
        "Object"
    ) {
      return normalizarSnapshot(
        valor.toJSON(),
      );
    }

    const resultado = {};

    for (
      const chave of
      Object.keys(valor).sort()
    ) {
      resultado[chave] =
        normalizarSnapshot(
          valor[chave],
        );
    }

    return resultado;
  }

  return valor;
}

function criarSnapshot({
  plano,
  aceite,
  usuario,
}) {
  const paciente =
    plano.prontuario
      ?.paciente ||
    null;

  return normalizarSnapshot({
    tipoDocumento:
      "PLANO_TRATAMENTO_ODONTOLOGICO",

    versaoDocumento:
      1,

    plano: {
      id:
        plano.id,

      titulo:
        plano.titulo,

      descricao:
        plano.descricao,

      objetivoClinico:
        plano.objetivoClinico,

      dataPlano:
        plano.dataPlano,

      validadeAte:
        plano.validadeAte,

      desconto:
        plano.desconto,

      acrescimo:
        plano.acrescimo,

      valorTotal:
        plano.valorTotal,

      observacoes:
        plano.observacoes,
    },

    paciente: paciente
      ? {
          id:
            paciente.id,

          nome:
            paciente.nome,

          cpf:
            paciente.cpf,

          telefone:
            paciente.telefone,

          whatsapp:
            paciente.whatsapp,
        }
      : null,

    profissionalResponsavel:
      plano.profissionalResponsavel
        ? {
            id:
              plano.profissionalResponsavel.id,

            nome:
              plano.profissionalResponsavel.nome,

            email:
              plano.profissionalResponsavel.email,

            profissao:
              plano.profissionalResponsavel.profissao,
          }
        : null,

    itens:
      plano.itens.map(
        (item) => ({
          id:
            item.id,

          ordem:
            item.ordem,

          etapa:
            item.etapa,

          procedimentoId:
            item.procedimentoId,

          procedimentoNome:
            item.procedimentoNome,

          descricao:
            item.descricao,

          odontogramaId:
            item.odontogramaId,

          denteId:
            item.denteId,

          denteNumero:
            item.denteNumero,

          faceId:
            item.faceId,

          faceDentaria:
            item.faceDentaria,

          quantidade:
            item.quantidade,

          valorUnitario:
            item.valorUnitario,

          desconto:
            item.desconto,

          acrescimo:
            item.acrescimo,

          valorTotal:
            item.valorTotal,

          prioridade:
            item.prioridade,

          status:
            item.status,

          dataPrevista:
            item.dataPrevista,

          observacoes:
            item.observacoes,
        }),
      ),

    aceite,

    registradoPor: usuario
      ? {
          id:
            usuario.id ||
            null,

          nome:
            usuario.nome ||
            null,

          email:
            usuario.email ||
            null,

          perfil:
            usuario.perfil ||
            null,
        }
      : null,
  });
}

function gerarHash(
  snapshot,
) {
  return crypto
    .createHash(
      "sha256",
    )
    .update(
      JSON.stringify(
        snapshot,
      ),
    )
    .digest(
      "hex",
    );
}

export async function registrarAceitePlanoTratamentoOdontologico({
  pacienteId,
  planoId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  if (
    dados.confirmado !==
      true
  ) {
    throw criarErro(
      "A confirmação expressa do paciente é obrigatória.",
      422,
      "CONFIRMACAO_ACEITE_OBRIGATORIA",
    );
  }

  const plano =
    await buscarPlanoTratamentoOdontologico({
      pacienteId,
      planoId,
      cliente,
    });

  if (
    plano.aceitePacienteEm
  ) {
    throw criarErro(
      "O aceite deste plano já foi registrado.",
      409,
      "ACEITE_PLANO_JA_REGISTRADO",
    );
  }

  if (
    !STATUS_PERMITIDOS_ACEITE.has(
      plano.status,
    )
  ) {
    throw criarErro(
      "O status atual do plano não permite registrar o aceite.",
      409,
      "STATUS_NAO_PERMITE_ACEITE",
    );
  }

  if (
    plano.itens.length ===
      0
  ) {
    throw criarErro(
      "Adicione pelo menos um procedimento antes de registrar o aceite.",
      409,
      "PLANO_SEM_PROCEDIMENTOS",
    );
  }

  const paciente =
    plano.prontuario
      ?.paciente ||
    null;

  const nomePaciente =
    textoObrigatorio(
      dados.nome ||
      paciente?.nome,
      "Informe o nome do paciente responsável pelo aceite.",
    );

  const documentoPaciente =
    textoOpcional(
      dados.documento ||
      paciente?.cpf,
    );

  const metodo =
    normalizarMetodo(
      dados.metodo,
    );

  const declaracao =
    textoOpcional(
      dados.declaracao,
    ) ||
    DECLARACAO_PADRAO;

  const agora =
    new Date();

  const aceite = {
    nome:
      nomePaciente,

    documento:
      documentoPaciente,

    metodo,

    declaracao,

    aceitoEm:
      agora.toISOString(),
  };

  const snapshot =
    criarSnapshot({
      plano,
      aceite,
      usuario,
    });

  const hashDocumento =
    gerarHash(
      snapshot,
    );

  await cliente
    .planoTratamentoOdontologico
    .update({
      where: {
        id:
          plano.id,
      },

      data: {
        status:
          "APROVADO",

        aprovadoEm:
          agora,

        dadosSnapshot:
          snapshot,

        hashDocumento,

        aceitePacienteEm:
          agora,

        aceitePacienteNome:
          nomePaciente,

        aceitePacienteDocumento:
          documentoPaciente,

        aceitePacienteMetodo:
          metodo,

        aceitePacienteDeclaracao:
          declaracao,
      },
    });

  return buscarPlanoTratamentoOdontologico({
    pacienteId,
    planoId:
      plano.id,
    cliente,
  });
}
