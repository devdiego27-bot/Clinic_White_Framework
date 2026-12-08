import api from "./api";

import type {
  AgendaResposta,
  AgendamentoApp,
  BloqueioApp,
  StatusAgendamento,
} from "../types/agenda";

import type {
  AreaSistema,
  Usuario,
} from "../types/auth";

export interface AgendaConsolidada {
  agendamentos:
    AgendamentoApp[];

  bloqueios:
    BloqueioApp[];
}

export async function buscarMinhaAgenda(
  usuario: Usuario,
  inicio: Date,
  fim: Date,
): Promise<AgendaConsolidada> {
  const areas:
    AreaSistema[] =
      usuario.areasAcesso?.length
        ? usuario.areasAcesso
        : [
            usuario
              .areaInicialEfetiva,
          ];

  const respostas =
    await Promise.all(
      areas.map(
        async (area) => {
          const response =
            await api.get<AgendaResposta>(
              "/agenda/minha",
              {
                params: {
                  inicio:
                    inicio
                      .toISOString(),

                  fim:
                    fim
                      .toISOString(),

                  status:
                    "TODOS",
                },

                headers: {
                  "X-MarcellaERP-Area":
                    area,
                },
              },
            );

          return {
            area,
            dados:
              response.data,
          };
        },
      ),
    );

  return {
    agendamentos:
      respostas
        .flatMap(
          ({ area, dados }) =>
            dados.agendamentos.map(
              (item) => ({
                ...item,
                area,
              }),
            ),
        )
        .sort(
          (a, b) =>
            new Date(
              a.inicio,
            ).getTime() -
            new Date(
              b.inicio,
            ).getTime(),
        ),

    bloqueios:
      respostas
        .flatMap(
          ({ area, dados }) =>
            dados.bloqueios.map(
              (item) => ({
                ...item,
                area,
              }),
            ),
        )
        .sort(
          (a, b) =>
            new Date(
              a.inicio,
            ).getTime() -
            new Date(
              b.inicio,
            ).getTime(),
        ),
  };
}

export async function atualizarMeuStatus(
  id: string,
  status: StatusAgendamento,
  area: AreaSistema,
) {
  await api.patch(
    `/agendamentos/${id}/status`,
    {
      status,
    },
    {
      headers: {
        "X-MarcellaERP-Area":
          area,
      },
    },
  );
}
