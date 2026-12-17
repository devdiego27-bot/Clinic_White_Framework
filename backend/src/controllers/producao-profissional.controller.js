import {
  desfazerFechamentoRepasseProfissional,
  fecharRepasseProfissional,
  simularFechamentoRepasseProfissional,
} from "../services/fechamento-repasse-profissional.service.js";

import {
  listarFechamentosRepasseProfissional,
} from "../services/consulta-fechamentos-repasse-profissional.service.js";

import {
  liberarProducaoProfissional,
} from "../services/gestao-repasse-profissional.service.js";
import {
  listarOpcoesProducoesProfissionais,
  listarProducoesProfissionais,
} from "../services/consulta-producao-profissional.service.js";

function responderErro(
  error,
  response,
) {
  console.error(
    error,
  );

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

        codigo:
          error.codigo ||
          undefined,
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Nao foi possivel consultar a producao profissional.",
    });
}

/*
 * FECHAMENTO_REPASSE_PROFISSIONAL_API
 */
/*
 * HISTORICO_FECHAMENTO_REPASSE_CONTROLLER
 */
export async function listarFechamentosRepasse(
  request,
  response,
) {
  try {
    const resultado =
      await listarFechamentosRepasseProfissional({
        usuario:
          request.usuario,

        filtros: {
          ...(request.query || {}),
          areaSistema:
            request.query?.areaSistema || request.areaAtiva || null,
        },
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function simularFechamentoRepasse(
  request,
  response,
) {
  try {
    const resultado =
      await simularFechamentoRepasseProfissional({
        profissionalId:
          request.query
            .profissionalId,

        dataInicio:
          request.query
            .dataInicio,

        dataFim:
          request.query
            .dataFim,

        areaSistema:
          request.query.areaSistema || request.areaAtiva || null,

        usuario:
          request.usuario,
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function fecharRepasse(
  request,
  response,
) {
  try {
    const resultado =
      await fecharRepasseProfissional({
        profissionalId:
          request.body
            ?.profissionalId,

        dataInicio:
          request.body
            ?.dataInicio,

        dataFim:
          request.body
            ?.dataFim,

        areaSistema:
          request.body?.areaSistema || request.areaAtiva || null,

        vencimento:
          request.body
            ?.vencimento,

        observacoes:
          request.body
            ?.observacoes,

        usuario:
          request.usuario,
      });

    return response
      .status(201)
      .json(
        resultado,
      );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

// Desfazer fechamento de repasse (varredura 16): saída completa do
// fechamento aguardando pagamento/compensado. A auditoria é a
// entrada única do middleware geral (módulo Produção repasse,
// valores e motivo nomeados a partir desta resposta).
export async function desfazerFechamentoRepasse(
  request,
  response,
) {
  try {
    const resultado =
      await desfazerFechamentoRepasseProfissional({
        fechamentoId:
          request.params.id,

        motivo:
          request.body?.motivo
          ?? request.body?.motivoCancelamento
          ?? request.body?.justificativa
          ?? null,

        usuario:
          request.usuario,
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function liberarProducao(
  request,
  response,
) {
  try {
    const resultado =
      await liberarProducaoProfissional({
        producaoId:
          request.params.id,

        usuario:
          request.usuario,
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}
export async function listarProducoes(
  request,
  response,
) {
  try {
    const resultado =
      await listarProducoesProfissionais({
        usuario:
          request.usuario,

        areaAtiva:
          request.areaAtiva,

        filtros:
          request.query ||
          {},
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function listarOpcoes(
  request,
  response,
) {
  try {
    const opcoes =
      await listarOpcoesProducoesProfissionais({
        usuario:
          request.usuario,

        areaAtiva:
          request.areaAtiva,
      });

    return response.json({
      opcoes,
    });
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}