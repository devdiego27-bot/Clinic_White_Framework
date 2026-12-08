import api from "./api";

import type {
  OrigemProducaoProfissional,
  RespostaListaProducaoProfissional,
  RespostaOpcoesProducaoProfissional,
  StatusRepasseProfissional,
} from "../types/producao-profissional";

export interface FiltrosConsultaProducao {
  pagina?:
    number;

  limite?:
    number;

  profissionalId?:
    string;

  status?:
    StatusRepasseProfissional | "";

  origem?:
    OrigemProducaoProfissional | "";

  busca?:
    string;

  dataInicio?:
    string;

  dataFim?:
    string;
}

function montarParametros(
  filtros:
    FiltrosConsultaProducao,
) {
  const parametros:
    Record<
      string,
      string | number
    > = {};

  if (
    filtros.pagina
  ) {
    parametros.pagina =
      filtros.pagina;
  }

  if (
    filtros.limite
  ) {
    parametros.limite =
      filtros.limite;
  }

  if (
    filtros.profissionalId
  ) {
    parametros.profissionalId =
      filtros.profissionalId;
  }

  if (
    filtros.status
  ) {
    parametros.status =
      filtros.status;
  }

  if (
    filtros.origem
  ) {
    parametros.origem =
      filtros.origem;
  }

  if (
    filtros.busca?.trim()
  ) {
    parametros.busca =
      filtros.busca.trim();
  }

  if (
    filtros.dataInicio
  ) {
    parametros.dataInicio =
      filtros.dataInicio;
  }

  if (
    filtros.dataFim
  ) {
    parametros.dataFim =
      filtros.dataFim;
  }

  return parametros;
}

export async function listarProducoesProfissionais(
  filtros:
    FiltrosConsultaProducao,
) {
  const resposta =
    await api.get<RespostaListaProducaoProfissional>(
      "/producao-profissional",
      {
        params:
          montarParametros(
            filtros,
          ),
      },
    );

  return resposta.data;
}

export async function listarOpcoesProducoesProfissionais() {
  const resposta =
    await api.get<RespostaOpcoesProducaoProfissional>(
      "/producao-profissional/opcoes",
    );

  return resposta.data
    .opcoes;
}

/* LIBERACAO_REPASSE_FRONTEND */
export async function liberarProducaoProfissional(
  producaoId:
    string,
): Promise<void> {
  await api.patch(
    "/producao-profissional/" +
      encodeURIComponent(
        producaoId,
      ) +
      "/liberar",
  );
}
