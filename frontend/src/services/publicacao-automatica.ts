import axios from "axios";

import api from "./api";

import type {
  PublicacaoConstrutorIa,
  RespostaFinalizacaoPublicacao,
} from "./construtor-ia";

interface ErroPublicacaoAutomatica {
  codigo: string;
  mensagem: string;
  detalhes: unknown[];
}

export type EstadoExecucaoPublicacao =
  | "AGUARDANDO_ENCERRAMENTO_BACKEND"
  | "EXECUTANDO_PUBLICACAO"
  | "REINICIANDO_BACKEND"
  | "REINICIANDO_BACKEND_APOS_FALHA"
  | "PUBLICADO"
  | "PUBLICADO_REINICIO_FALHOU"
  | "FALHA"
  | "FALHA_REINICIO_BACKEND"
  | "INTERROMPIDA";

export interface ExecucaoPublicacaoAutomatica {
  execucaoId: string;
  preparacaoId: string;
  estado: EstadoExecucaoPublicacao;
  sucesso: boolean | null;
  iniciadoEm: string;
  atualizadoEm: string;
  finalizadoEm: string | null;
  publicacao: PublicacaoConstrutorIa | null;
  erro: ErroPublicacaoAutomatica | null;
}

interface RespostaInicioPublicacao {
  sucesso: true;
  execucao: ExecucaoPublicacaoAutomatica;
  mensagem: string;
}

interface RespostaConsultaPublicacao {
  sucesso: true;
  execucao: ExecucaoPublicacaoAutomatica;
}

const chaveExecucaoPendente =
  "marcellaerp:publicacao-automatica-pendente";

const estadosPublicados =
  new Set<EstadoExecucaoPublicacao>([
    "PUBLICADO",
    "PUBLICADO_REINICIO_FALHOU",
  ]);

const estadosComFalha =
  new Set<EstadoExecucaoPublicacao>([
    "FALHA",
    "FALHA_REINICIO_BACKEND",
    "INTERROMPIDA",
  ]);

function aguardar(
  milissegundos: number,
) {
  return new Promise<void>(
    (
      resolver,
    ) => {
      window.setTimeout(
        resolver,
        milissegundos,
      );
    },
  );
}

function ehObjeto(
  valor: unknown,
): valor is Record<string, unknown> {
  return (
    typeof valor ===
      "object" &&
    valor !==
      null &&
    !Array.isArray(
      valor,
    )
  );
}

function normalizarErro(
  valor: unknown,
  mensagemPadrao: string,
): ErroPublicacaoAutomatica {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return {
      codigo:
        "erro_publicacao_automatica",

      mensagem:
        mensagemPadrao,

      detalhes:
        [],
    };
  }

  return {
    codigo:
      typeof valor.codigo ===
      "string"
        ? valor.codigo
        : "erro_publicacao_automatica",

    mensagem:
      typeof valor.mensagem ===
      "string"
        ? valor.mensagem
        : mensagemPadrao,

    detalhes:
      Array.isArray(
        valor.detalhes,
      )
        ? valor.detalhes
        : [],
  };
}

function criarRespostaErro(
  erro: ErroPublicacaoAutomatica,
): RespostaFinalizacaoPublicacao {
  return {
    sucesso:
      false,

    publicacao:
      null,

    erro,
  };
}

function salvarExecucaoPendente(
  execucaoId: string,
  preparacaoId: string,
) {
  try {
    localStorage.setItem(
      chaveExecucaoPendente,
      JSON.stringify({
        execucaoId,
        preparacaoId,

        salvoEm:
          new Date()
            .toISOString(),
      }),
    );
  } catch {
    // O armazenamento local pode estar indisponível.
  }
}

function removerExecucaoPendente() {
  try {
    localStorage.removeItem(
      chaveExecucaoPendente,
    );
  } catch {
    // O armazenamento local pode estar indisponível.
  }
}

function erroTemporarioDeConexao(
  error: unknown,
) {
  if (
    !axios.isAxiosError(
      error,
    )
  ) {
    return false;
  }

  if (
    !error.response
  ) {
    return true;
  }

  return [
    502,
    503,
    504,
  ].includes(
    Number(
      error.response.status,
    ),
  );
}

function obterErroApi(
  error: unknown,
) {
  if (
    !axios.isAxiosError(
      error,
    )
  ) {
    return null;
  }

  const dados =
    error.response
      ?.data;

  if (
    !ehObjeto(
      dados,
    ) ||
    dados.sucesso !==
      false
  ) {
    return null;
  }

  return normalizarErro(
    dados.erro,
    "A publicação automática não pôde ser executada.",
  );
}

export async function executarPublicacaoAutomatica(
  preparacaoId: string,
  confirmacao: string,
): Promise<RespostaFinalizacaoPublicacao> {
  let execucaoId =
    "";

  try {
    const respostaInicio =
      await api.post<RespostaInicioPublicacao>(
        `/construtor-ia/preparacoes/${encodeURIComponent(
          preparacaoId,
        )}/concluir-assincrono`,
        {
          confirmacao,
        },
        {
          timeout:
            30_000,
        },
      );

    execucaoId =
      respostaInicio
        .data
        .execucao
        .execucaoId;

    salvarExecucaoPendente(
      execucaoId,
      preparacaoId,
    );
  } catch (
    error
  ) {
    const erroApi =
      obterErroApi(
        error,
      );

    return criarRespostaErro(
      erroApi ?? {
        codigo:
          "falha_iniciar_publicacao_automatica",

        mensagem:
          "Não foi possível iniciar a publicação automática.",

        detalhes:
          [],
      },
    );
  }

  const limiteExecucao =
    Date.now() +
    20 * 60 * 1000;

  while (
    Date.now() <
    limiteExecucao
  ) {
    try {
      const resposta =
        await api.get<RespostaConsultaPublicacao>(
          `/construtor-ia/publicacoes/execucoes/${encodeURIComponent(
            execucaoId,
          )}`,
          {
            timeout:
              10_000,
          },
        );

      const execucao =
        resposta
          .data
          .execucao;

      if (
        estadosPublicados.has(
          execucao.estado,
        )
      ) {
        removerExecucaoPendente();

        if (
          execucao.publicacao
        ) {
          return {
            sucesso:
              true,

            publicacao:
              execucao.publicacao,
          };
        }

        return criarRespostaErro({
          codigo:
            "publicacao_sem_registro",

          mensagem:
            "O módulo foi publicado, mas o registro da publicação não foi retornado.",

          detalhes: [
            {
              execucaoId,

              estado:
                execucao.estado,
            },
          ],
        });
      }

      if (
        estadosComFalha.has(
          execucao.estado,
        )
      ) {
        removerExecucaoPendente();

        return criarRespostaErro(
          execucao.erro ?? {
            codigo:
              "falha_publicacao_automatica",

            mensagem:
              "A publicação automática não foi concluída.",

            detalhes: [
              {
                execucaoId,

                estado:
                  execucao.estado,
              },
            ],
          },
        );
      }

      await aguardar(
        2_000,
      );
    } catch (
      error
    ) {
      /*
       * A conexão ficará indisponível enquanto
       * o worker reinicia o backend.
       */
      if (
        erroTemporarioDeConexao(
          error,
        )
      ) {
        await aguardar(
          2_000,
        );

        continue;
      }

      const erroApi =
        obterErroApi(
          error,
        );

      if (
        erroApi
      ) {
        removerExecucaoPendente();

        return criarRespostaErro(
          erroApi,
        );
      }

      await aguardar(
        2_000,
      );
    }
  }

  return criarRespostaErro({
    codigo:
      "timeout_publicacao_automatica",

    mensagem:
      "A publicação ultrapassou o tempo máximo de acompanhamento. Consulte o registro antes de tentar novamente.",

    detalhes: [
      {
        execucaoId,

        preparacaoId,
      },
    ],
  });
}

export interface RegistroExecucaoPendentePublicacao {
  execucaoId: string;
  preparacaoId: string;
  salvoEm: string | null;
}

export function obterExecucaoPendentePublicacaoAutomatica():
  RegistroExecucaoPendentePublicacao | null {
  try {
    const conteudo =
      localStorage.getItem(
        chaveExecucaoPendente,
      );

    if (
      !conteudo
    ) {
      return null;
    }

    const dados =
      JSON.parse(
        conteudo,
      ) as unknown;

    if (
      !ehObjeto(
        dados,
      ) ||
      typeof dados.execucaoId !==
        "string" ||
      typeof dados.preparacaoId !==
        "string"
    ) {
      localStorage.removeItem(
        chaveExecucaoPendente,
      );

      return null;
    }

    return {
      execucaoId:
        dados.execucaoId,

      preparacaoId:
        dados.preparacaoId,

      salvoEm:
        typeof dados.salvoEm ===
        "string"
          ? dados.salvoEm
          : null,
    };
  } catch {
    return null;
  }
}

export function limparExecucaoPendentePublicacaoAutomatica() {
  removerExecucaoPendente();
}

export async function consultarExecucaoPublicacaoAutomatica(
  execucaoId: string,
): Promise<ExecucaoPublicacaoAutomatica> {
  const resposta =
    await api.get<RespostaConsultaPublicacao>(
      `/construtor-ia/publicacoes/execucoes/${encodeURIComponent(
        execucaoId,
      )}`,
      {
        timeout:
          10_000,
      },
    );

  return resposta
    .data
    .execucao;
}

export interface ItemHistoricoPublicacao {
  execucaoId: string;
  preparacaoId: string | null;
  estado: string;
  sucesso: boolean | null;

  modulo: {
    nome: string | null;
    titulo: string;
  };

  publicacaoId: string | null;
  migration: string | null;
  responsavel: string;
  iniciadoEm: string | null;
  atualizadoEm: string | null;
  finalizadoEm: string | null;

  erro: {
    codigo: string | null;
    mensagem: string | null;
  } | null;
}

export interface RespostaHistoricoPublicacoes {
  sucesso: boolean;
  itens: ItemHistoricoPublicacao[];
  total: number;
  geradoEm: string;
}

export async function listarHistoricoPublicacoes():
  Promise<RespostaHistoricoPublicacoes> {
  const resposta =
    await api.get<RespostaHistoricoPublicacoes>(
      "/construtor-ia/publicacoes/historico",
    );

  return resposta.data;
}

