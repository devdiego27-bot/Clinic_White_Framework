import {
  atualizarRascunhoPrescricaoOdontologica,
  buscarMedicamentosPrescritor,
  criarRascunhoPrescricaoOdontologica,
  excluirRascunhoPrescricaoOdontologica,
  listarPrescricoesOdontologicas,
  obterContextoPrescritorOdontologico,
  obterPrescricaoOdontologica,
} from "../services/prescritor-odontologico.service.js";

import {
  emitirPrescricaoOdontologica,
} from "../services/emissao-prescricao-odontologica.service.js";
import { identidadeClinicaDeContexto } from "../utils/nome-sistema.js";
function obterStatusErro(
  erro,
) {
  const status =
    Number(
      erro?.statusCode ||
      erro?.status,
    );

  if (
    Number.isInteger(
      status,
    ) &&
    status >= 400 &&
    status <= 599
  ) {
    return status;
  }

  return 500;
}

function obterCodigoErro(
  erro,
) {
  const codigo =
    String(
      erro?.codigo ||
      "",
    ).trim();

  if (obterStatusErro(erro) >= 500 && /^P\d{4}$/.test(codigo)) {
    return "ERRO_INTERNO_PRESCRITOR_ODONTOLOGICO";
  }
  return codigo ||
    "ERRO_INTERNO_PRESCRITOR_ODONTOLOGICO";
}

function obterMensagemErro(
  erro,
) {
  const status = obterStatusErro(erro);
  // Erro técnico (Prisma/SQL/runtime) nunca chega à clínica: só
  // mensagem de negócio (4xx conhecida) é exibida.
  if (status >= 500) {
    return "Não foi possível concluir a operação do Prescritor Odontológico. Tente novamente; se continuar, avise o suporte.";
  }
  const mensagem =
    String(
      erro?.message ||
      "",
    ).trim();

  return mensagem ||
    "Não foi possível concluir a operação do Prescritor Odontológico.";
}

function responderErro(
  erro,
  response,
  operacao,
) {
  const status =
    obterStatusErro(
      erro,
    );

  const codigo =
    obterCodigoErro(
      erro,
    );

  const mensagem =
    obterMensagemErro(
      erro,
    );

  console.error(
    `Erro no Prescritor Odontológico — ${operacao}:`,
    {
      mensagem,
      codigo,
      status,

      detalhes:
        erro?.detalhes,
    },
  );

  return response
    .status(
      status,
    )
    .json({
      erro:
        mensagem,

      codigo,

      ...(status < 500 && erro?.detalhes !==
      undefined
        ? {
            detalhes:
              erro.detalhes,
          }
        : {}),
    });
}

// Decisão (varredura 10): rascunho pode nascer sem prescritor
// (quem lança nem sempre é quem assina), mas fica MARCADO como tal
// em toda resposta; a emissão continua exigindo prescritor válido.
export function anotarRascunhoSemPrescritor(prescricao) {
  if (!prescricao || typeof prescricao !== "object") return prescricao;
  // Rótulo fiel (varredura 13): prescritor gravado na relação conta
  // mesmo se profissionalId vier ausente na resposta.
  const semPrescritor = !prescricao.profissionalId && !prescricao.profissional?.id;
  // Histórico sem "Modelo removido" (varredura 12): nome do modelo da
  // relação ou do snapshot da emissão.
  const documento = prescricao.documentoEmitido;
  const snapshotDoc =
    documento?.dadosSnapshot && typeof documento.dadosSnapshot === "object"
      ? documento.dadosSnapshot
      : {};
  const modeloNome = documento
    ? documento.modelo?.nome ||
      snapshotDoc.modeloNome ||
      snapshotDoc.modelo?.nome ||
      snapshotDoc.emissaoPrescricaoOdontologica?.documento?.modeloNome ||
      null
    : null;
  return {
    ...prescricao,
    ...(documento
      ? {
          documentoEmitido: {
            ...documento,
            modeloNome,
            modelo: documento.modelo
              ? documento.modelo
              : modeloNome
                ? { id: documento.modeloId || null, nome: modeloNome }
                : null,
          },
        }
      : {}),
    semPrescritor,
    rascunhoSemPrescritor: semPrescritor && prescricao.status === "RASCUNHO",
    avisoPrescritor: semPrescritor
      ? "Rascunho sem profissional prescritor: selecione o prescritor antes de emitir."
      : null,
  };
}

function parametroTexto(
  valor,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null
  ) {
    return undefined;
  }

  const texto =
    String(
      valor,
    ).trim();

  return texto ||
    undefined;
}

function parametroLimite(
  valor,
  padrao = 20,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
  ) {
    return padrao;
  }

  const numero =
    Number(
      valor,
    );

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    return padrao;
  }

  return Math.trunc(
    numero,
  );
}

export async function obterContexto(
  request,
  response,
) {
  try {
    const contexto =
      await obterContextoPrescritorOdontologico({
        pacienteId:
          request.params
            .pacienteId,

        usuario:
          request.usuario,
      });

    return response.json({
      contexto,
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "obter contexto clínico",
    );
  }
}

export async function buscarMedicamentos(
  request,
  response,
) {
  try {
    const medicamentos =
      await buscarMedicamentosPrescritor({
        busca:
          parametroTexto(
            request.query
              ?.busca,
          ),

        limite:
          parametroLimite(
            request.query
              ?.limite,
            20,
          ),
      });

    return response.json({
      medicamentos,

      total:
        medicamentos.length,
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "buscar medicamentos",
    );
  }
}

export async function listar(
  request,
  response,
) {
  try {
    const prescricoes =
      await listarPrescricoesOdontologicas({
        pacienteId:
          request.params
            .pacienteId,

        tipo:
          parametroTexto(
            request.query
              ?.tipo,
          ),

        status:
          parametroTexto(
            request.query
              ?.status,
          ),
      });

    return response.json({
      prescricoes: prescricoes.map(anotarRascunhoSemPrescritor),

      total:
        prescricoes.length,
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "listar prescrições",
    );
  }
}

export async function obterPorId(
  request,
  response,
) {
  try {
    const prescricao =
      await obterPrescricaoOdontologica({
        pacienteId:
          request.params
            .pacienteId,

        prescricaoId:
          request.params
            .id,
      });

    return response.json({
      prescricao: anotarRascunhoSemPrescritor(prescricao),
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "consultar prescrição",
    );
  }
}

export async function criarRascunho(
  request,
  response,
) {
  try {
    const prescricao =
      await criarRascunhoPrescricaoOdontologica({
        pacienteId:
          request.params
            .pacienteId,

        dados:
          request.body,

        usuario:
          request.usuario,
      });

    return response
      .status(201)
      .json({
        mensagem:
          "Rascunho da prescrição criado com sucesso.",

        prescricao: anotarRascunhoSemPrescritor(prescricao),
      });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "criar rascunho",
    );
  }
}

export async function atualizarRascunho(
  request,
  response,
) {
  try {
    const prescricao =
      await atualizarRascunhoPrescricaoOdontologica({
        pacienteId:
          request.params
            .pacienteId,

        prescricaoId:
          request.params
            .id,

        dados:
          request.body,

        usuario:
          request.usuario,
      });

    return response.json({
      mensagem:
        "Rascunho da prescrição atualizado com sucesso.",

      prescricao: anotarRascunhoSemPrescritor(prescricao),
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "atualizar rascunho",
    );
  }
}

export async function emitirPrescricao(
  request,
  response,
) {
  try {
    const prescricao =
      await emitirPrescricaoOdontologica({
        pacienteId:
          request.params
            .pacienteId,

        prescricaoId:
          request.params
            .id,

        usuario:
          request.usuario,

        profissionalId:
          request.body?.profissionalId || null,

        modeloId:
          request.body?.modeloId || null,

        camposAdicionais:
          request.body?.camposAdicionais || null,

        titulo:
          request.body?.titulo || null,

        nomeClinica:
          identidadeClinicaDeContexto(request, "ODONTOLOGIA").nome,

        identidadeClinica:
          identidadeClinicaDeContexto(request, "ODONTOLOGIA"),
      });

    return response.json({
      mensagem:
        "Documento odontológico emitido com sucesso.",

      prescricao: anotarRascunhoSemPrescritor(prescricao),
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "emitir documento odontológico",
    );
  }
}
export async function excluirRascunho(
  request,
  response,
) {
  try {
    const resultado =
      await excluirRascunhoPrescricaoOdontologica({
        pacienteId:
          request.params
            .pacienteId,

        prescricaoId:
          request.params
            .id,
      });

    return response.json({
      mensagem:
        "Rascunho da prescrição excluído com sucesso.",

      resultado,
    });
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
      "excluir rascunho",
    );
  }
}