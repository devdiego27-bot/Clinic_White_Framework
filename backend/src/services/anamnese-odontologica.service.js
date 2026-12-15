import crypto from "node:crypto";

import prisma from "../lib/prisma-multiarea.js";
import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";
import {
  anexarDivergenciasSaudeGeral,
  sincronizarSaudeGeralEntreAreas,
} from "./anamnese-saude-geral.service.js";

const AREA_ODONTOLOGIA = "ODONTOLOGIA";
const STATUS_RASCUNHO = "RASCUNHO";
const STATUS_FINALIZADA = "FINALIZADA";
const STATUS_ASSINADA = "ASSINADA";
const STATUS_CANCELADA = "CANCELADA";

const CAMPOS_BOOLEANOS = [
  "diabetes",
  "hipertensao",
  "cardiopatias",
  "gestante",
  "lactante",
  "epilepsia",
  "autoimunes",
  "hiv",
  "hepatite",
  "cancer",
  "tabagismo",
  "consumoAlcool",
  "usaAnticoagulante",
  "possuiAlergias",
  "sangramentoExcessivo",
  "reacaoAnestesia",
  "usaFioDental",
  "sangramentoGengival",
  "sensibilidadeDentaria",
  "dorDentaria",
  "mauHalito",
  "bocaSeca",
  "feridasBucais",
  "bruxismo",
  "apertamentoDentario",
  "usaProteseDentaria",
  "usaAparelhoOrtodontico",
  "respiracaoBucal",
  "estalosAtm",
  "dorAtm",
  "dificuldadeMastigacao",
  "dificuldadeAberturaBoca",
];

const INCLUSAO_ANAMNESE = {
  paciente: {
    select: {
      id: true,
      nome: true,
      cpf: true,
      dataNascimento: true,
      telefone: true,
      whatsapp: true,
    },
  },

  versoes: {
    orderBy: {
      numero: "desc",
    },
  },
};

const CAMPOS_TEXTO = [
  "queixaPrincipal",
  "historicoOdontologico",
  "tratamentosOdontologicosAnteriores",
  "medicamentosUso",
  "cirurgiasAnteriores",
  "alergiasDescricao",
  "reacaoAnestesiaDescricao",
  "observacoesSaude",
  "frequenciaEscovacao",
  "dorLocalizacao",
  "habitosBucais",
  "observacoes",
];

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_ANAMNESE_ODONTOLOGICA",
) {
  const erro = new Error(mensagem);

  erro.status = status;
  erro.statusCode = status;
  erro.codigo = codigo;

  return erro;
}

function garantirAreaOdontologia() {
  if (obterAreaAtivaContexto() !== AREA_ODONTOLOGIA) {
    throw criarErro(
      "A anamnese odontológica somente pode ser acessada no ambiente de Odontologia.",
      403,
      "AREA_ODONTOLOGIA_OBRIGATORIA",
    );
  }
}

function textoObrigatorio(valor, nomeCampo) {
  const resultado = String(valor ?? "").trim();

  if (!resultado) {
    throw criarErro(
      `Informe ${nomeCampo}.`,
      400,
      "CAMPO_OBRIGATORIO",
    );
  }

  return resultado;
}

function textoOpcional(valor) {
  if (valor === undefined || valor === null) {
    return null;
  }

  return String(valor).trim() || null;
}

function booleano(valor, nomeCampo) {
  if (typeof valor === "boolean") {
    return valor;
  }

  if (valor === 1 || valor === "1" || valor === "true") {
    return true;
  }

  if (valor === 0 || valor === "0" || valor === "false") {
    return false;
  }

  throw criarErro(
    `O campo ${nomeCampo} deve ser verdadeiro ou falso.`,
    400,
    "BOOLEANO_INVALIDO",
  );
}

function dataOpcional(valor, nomeCampo) {
  if (valor === undefined || valor === null || valor === "") {
    return null;
  }

  const resultado = new Date(valor);

  if (Number.isNaN(resultado.getTime())) {
    throw criarErro(
      `${nomeCampo} inválida.`,
      400,
      "DATA_INVALIDA",
    );
  }

  return resultado;
}

function intensidadeDor(valor) {
  if (valor === undefined || valor === null || valor === "") {
    return null;
  }

  const resultado = Number(valor);

  if (
    !Number.isInteger(resultado) ||
    resultado < 0 ||
    resultado > 10
  ) {
    throw criarErro(
      "A intensidade da dor deve ser um número inteiro entre 0 e 10.",
      400,
      "INTENSIDADE_DOR_INVALIDA",
    );
  }

  return resultado;
}

function possuiCampo(objeto, campo) {
  return Object.prototype.hasOwnProperty.call(
    objeto ?? {},
    campo,
  );
}

function montarDados(entrada = {}) {
  const dados = {};

  for (const campo of CAMPOS_BOOLEANOS) {
    if (possuiCampo(entrada, campo)) {
      dados[campo] = booleano(entrada[campo], campo);
    }
  }

  for (const campo of CAMPOS_TEXTO) {
    if (possuiCampo(entrada, campo)) {
      dados[campo] = textoOpcional(entrada[campo]);
    }
  }

  if (possuiCampo(entrada, "ultimaConsultaOdontologica")) {
    dados.ultimaConsultaOdontologica = dataOpcional(
      entrada.ultimaConsultaOdontologica,
      "Última consulta odontológica",
    );
  }

  if (possuiCampo(entrada, "dorIntensidade")) {
    dados.dorIntensidade = intensidadeDor(
      entrada.dorIntensidade,
    );
  }

  return dados;
}

function dadosProfissional(usuario) {
  if (!usuario) {
    return {};
  }

  return {
    profissionalId: usuario.id ?? null,
    profissionalNome: textoOpcional(usuario.nome),
  };
}

function dadosReabertura(usuario) {
  return {
    reabertaPorId:
      usuario?.id ?? null,

    reabertaPorNome:
      textoOpcional(
        usuario?.nome,
      ),
  };
}

async function garantirPaciente(cliente, pacienteId) {
  const paciente = await cliente.paciente.findUnique({
    where: {
      id: pacienteId,
    },
    select: {
      id: true,
      nome: true,
    },
  });

  if (!paciente) {
    throw criarErro(
      "Paciente não encontrado.",
      404,
      "PACIENTE_NAO_ENCONTRADO",
    );
  }

  return paciente;
}

async function buscarRegistro(cliente, id) {
  const anamnese =
    await cliente.anamneseOdontologica.findFirst({
      where: {
        id,
        areaSistema: AREA_ODONTOLOGIA,
      },
      include: INCLUSAO_ANAMNESE,
    });

  if (!anamnese) {
    throw criarErro(
      "Anamnese odontológica não encontrada.",
      404,
      "ANAMNESE_ODONTOLOGICA_NAO_ENCONTRADA",
    );
  }

  return anamnese;
}

function garantirRascunho(anamnese) {
  if (anamnese.status !== STATUS_RASCUNHO) {
    throw criarErro(
      "Somente anamneses em rascunho podem ser alteradas.",
      409,
      "ANAMNESE_NAO_E_RASCUNHO",
    );
  }
}

function criarSnapshot(anamnese) {
  const snapshot = {};

  for (const campo of [
    "versao",
    "dataPreenchimento",
    "ultimaConsultaOdontologica",
    "dorIntensidade",
    ...CAMPOS_BOOLEANOS,
    ...CAMPOS_TEXTO,
  ]) {
    snapshot[campo] = anamnese[campo] ?? null;
  }

  return snapshot;
}

export async function listarAnamnesesOdontologicas({
  pacienteId,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const pacienteIdSeguro = textoObrigatorio(
    pacienteId,
    "o paciente",
  );

  await garantirPaciente(cliente, pacienteIdSeguro);

  const registros = await cliente.anamneseOdontologica.findMany({
    where: {
      pacienteId: pacienteIdSeguro,
      areaSistema: AREA_ODONTOLOGIA,
    },
    include: INCLUSAO_ANAMNESE,
    orderBy: [
      {
        dataPreenchimento: "desc",
      },
      {
        createdAt: "desc",
      },
    ],
  });
  return anexarDivergenciasSaudeGeral(registros, {
    cliente,
    pacienteId: pacienteIdSeguro,
    areaAtual: AREA_ODONTOLOGIA,
  });
}

export async function obterAnamneseOdontologica({
  id,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  return buscarRegistro(
    cliente,
    textoObrigatorio(id, "a anamnese"),
  );
}

export async function criarAnamneseOdontologica({
  pacienteId,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const pacienteIdSeguro = textoObrigatorio(
    pacienteId,
    "o paciente",
  );

  await garantirPaciente(cliente, pacienteIdSeguro);

  const rascunho =
    await cliente.anamneseOdontologica.findFirst({
      where: {
        pacienteId: pacienteIdSeguro,
        areaSistema: AREA_ODONTOLOGIA,
        status: STATUS_RASCUNHO,
      },
      select: {
        id: true,
      },
    });

  if (rascunho) {
    throw criarErro(
      "Este paciente já possui uma anamnese odontológica em rascunho.",
      409,
      "RASCUNHO_JA_EXISTE",
    );
  }

  const criada = await cliente.anamneseOdontologica.create({
    data: {
      pacienteId: pacienteIdSeguro,
      areaSistema: AREA_ODONTOLOGIA,
      status: STATUS_RASCUNHO,
      ...montarDados(dados),
      ...dadosProfissional(usuario),
    },
    include: INCLUSAO_ANAMNESE,
  });
  const saudeGeral = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: pacienteIdSeguro,
    areaOrigem: AREA_ODONTOLOGIA,
    registroAnterior: null,
    registroAtual: criada,
  });
  return { ...criada, saudeGeral };
}

export async function atualizarAnamneseOdontologica({
  id,
  dados = {},
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const anamnese = await buscarRegistro(
    cliente,
    textoObrigatorio(id, "a anamnese"),
  );

  garantirRascunho(anamnese);

  const dadosNormalizados = montarDados(dados);

  if (Object.keys(dadosNormalizados).length === 0) {
    throw criarErro(
      "Nenhum dado válido foi informado.",
      400,
      "NENHUM_DADO_VALIDO",
    );
  }

  const atualizada = await cliente.anamneseOdontologica.update({
    where: {
      id: anamnese.id,
    },
    data: {
      ...dadosNormalizados,
      ...dadosProfissional(usuario),
    },
    include: INCLUSAO_ANAMNESE,
  });
  const saudeGeral = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: anamnese.pacienteId,
    areaOrigem: AREA_ODONTOLOGIA,
    registroAnterior: anamnese,
    registroAtual: atualizada,
  });
  return { ...atualizada, saudeGeral };
}

export async function finalizarAnamneseOdontologica({
  id,
  dados = null,
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  let anamnese = await buscarRegistro(
    cliente,
    textoObrigatorio(id, "a anamnese"),
  );

  // Idempotente: finalizar de novo devolve o registro já finalizado,
  // sem erro nem novo hash (clique duplo / retry da tela).
  if (anamnese.status === STATUS_FINALIZADA) {
    return anamnese;
  }

  garantirRascunho(anamnese);
  const registroAnterior = anamnese;

  // Salvar + finalizar numa chamada só: os campos atuais da tela são
  // gravados antes de fechar, para não finalizar uma versão antiga do
  // rascunho nem perder o que foi digitado e ainda não salvo.
  if (dados && typeof dados === "object" && Object.keys(dados).length) {
    const dadosNormalizados = montarDados(dados);
    if (Object.keys(dadosNormalizados).length) {
      anamnese = await cliente.anamneseOdontologica.update({
        where: { id: anamnese.id },
        data: { ...dadosNormalizados, ...dadosProfissional(usuario) },
        include: INCLUSAO_ANAMNESE,
      });
    }
  }

  const faltantes = [];
  if (!String(anamnese.queixaPrincipal ?? "").trim()) {
    faltantes.push("queixa principal");
  }
  if (faltantes.length) {
    const erro = criarErro(
      `Não foi possível finalizar a anamnese: falta preencher ${faltantes.join(", ")}.`,
      422,
      "ANAMNESE_INCOMPLETA",
    );
    erro.detalhes = { faltantes };
    throw erro;
  }

  const snapshot = criarSnapshot(anamnese);
  const hashDocumento = crypto
    .createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");

  const finalizada = await cliente.anamneseOdontologica.update({
    where: {
      id: anamnese.id,
    },
    data: {
      status: STATUS_FINALIZADA,
      finalizadaEm: new Date(),
      dadosSnapshot: snapshot,
      hashDocumento,
      ...dadosProfissional(usuario),
    },
    include: INCLUSAO_ANAMNESE,
  });
  const saudeGeral = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: registroAnterior.pacienteId,
    areaOrigem: AREA_ODONTOLOGIA,
    registroAnterior,
    registroAtual: finalizada,
  });
  return { ...finalizada, saudeGeral };
}

export async function listarVersoesAnamneseOdontologica({
  id,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const anamnese =
    await buscarRegistro(
      cliente,
      textoObrigatorio(
        id,
        "a anamnese",
      ),
    );

  return cliente
    .anamneseOdontologicaVersao
    .findMany({
      where: {
        anamneseId:
          anamnese.id,

        areaSistema:
          AREA_ODONTOLOGIA,
      },

      orderBy: [
        {
          numero:
            "desc",
        },
        {
          createdAt:
            "desc",
        },
      ],
    });
}

export async function reabrirAnamneseOdontologica({
  id,
  motivo,
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const idSeguro =
    textoObrigatorio(
      id,
      "a anamnese",
    );

  const motivoSeguro =
    textoObrigatorio(
      motivo,
      "o motivo da reabertura",
    );

  const executar =
    async (
      transacao,
    ) => {
      const anamnese =
        await buscarRegistro(
          transacao,
          idSeguro,
        );

      if (
        anamnese.status !==
        STATUS_FINALIZADA
      ) {
        throw criarErro(
          "Somente anamneses finalizadas podem ser reabertas para corre??o.",
          409,
          "STATUS_NAO_PERMITE_REABERTURA",
        );
      }

      const outroRascunho =
        await transacao
          .anamneseOdontologica
          .findFirst({
            where: {
              pacienteId:
                anamnese.pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,

              status:
                STATUS_RASCUNHO,

              id: {
                not:
                  anamnese.id,
              },
            },

            select: {
              id: true,
            },
          });

      if (
        outroRascunho
      ) {
        throw criarErro(
          "O paciente j? possui outra anamnese odontol?gica em rascunho.",
          409,
          "RASCUNHO_JA_EXISTE",
        );
      }

      const snapshot =
        anamnese
          .dadosSnapshot ??
        criarSnapshot(
          anamnese,
        );

      const hashDocumento =
        anamnese
          .hashDocumento ??
        crypto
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

      const reabertura =
        dadosReabertura(
          usuario,
        );

      await transacao
        .anamneseOdontologicaVersao
        .create({
          data: {
            anamneseId:
              anamnese.id,

            areaSistema:
              AREA_ODONTOLOGIA,

            numero:
              anamnese.versao,

            statusOriginal:
              anamnese.status,

            motivoReabertura:
              motivoSeguro,

            dadosSnapshot:
              snapshot,

            hashDocumento,

            finalizadaEm:
              anamnese.finalizadaEm,

            profissionalId:
              anamnese.profissionalId,

            profissionalNome:
              anamnese.profissionalNome,

            ...reabertura,
          },
        });

      return transacao
        .anamneseOdontologica
        .update({
          where: {
            id:
              anamnese.id,
          },

          data: {
            status:
              STATUS_RASCUNHO,

            versao: {
              increment: 1,
            },

            finalizadaEm:
              null,

            dadosSnapshot:
              null,

            hashDocumento:
              null,

            reabertaEm:
              new Date(),

            motivoReabertura:
              motivoSeguro,

            ...reabertura,
            ...dadosProfissional(
              usuario,
            ),
          },

          include:
            INCLUSAO_ANAMNESE,
        });
    };

  if (
    typeof cliente
      .$transaction ===
    "function"
  ) {
    return cliente
      .$transaction(
        executar,
      );
  }

  return executar(
    cliente,
  );
}

export async function cancelarAnamneseOdontologica({
  id,
  motivo,
  usuario = null,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const anamnese = await buscarRegistro(
    cliente,
    textoObrigatorio(id, "a anamnese"),
  );

  if (
    anamnese.status === STATUS_ASSINADA ||
    anamnese.status === STATUS_CANCELADA
  ) {
    throw criarErro(
      "A anamnese não pode ser cancelada no status atual.",
      409,
      "STATUS_NAO_PERMITE_CANCELAMENTO",
    );
  }

  return cliente.anamneseOdontologica.update({
    where: {
      id: anamnese.id,
    },
    data: {
      status: STATUS_CANCELADA,
      canceladaEm: new Date(),
      motivoCancelamento: textoObrigatorio(
        motivo,
        "o motivo do cancelamento",
      ),
      ...dadosProfissional(usuario),
    },
    include: INCLUSAO_ANAMNESE,
  });
}

export async function excluirAnamneseOdontologica({
  id,
  cliente = prisma,
}) {
  garantirAreaOdontologia();

  const anamnese = await buscarRegistro(
    cliente,
    textoObrigatorio(id, "a anamnese"),
  );

  garantirRascunho(anamnese);

  await cliente.anamneseOdontologica.delete({
    where: {
      id: anamnese.id,
    },
  });
}
