import axios from "axios";

import {
  useEffect,
  useState,
} from "react";

import {
  consultarExecucaoPublicacaoAutomatica,
  limparExecucaoPendentePublicacaoAutomatica,
  obterExecucaoPendentePublicacaoAutomatica,
} from "../../services/publicacao-automatica";

import type {
  EstadoExecucaoPublicacao,
  ExecucaoPublicacaoAutomatica,
  RegistroExecucaoPendentePublicacao,
} from "../../services/publicacao-automatica";

import "./recuperacao-publicacao-automatica.css";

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

const estadosFinais =
  new Set<EstadoExecucaoPublicacao>([
    ...estadosPublicados,
    ...estadosComFalha,
  ]);

function formatarData(
  valor:
    string | null | undefined,
) {
  if (
    !valor
  ) {
    return "Aguardando";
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
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
  );
}

function obterTituloEstado(
  estado:
    EstadoExecucaoPublicacao,
) {
  const titulos: Record<
    EstadoExecucaoPublicacao,
    string
  > = {
    AGUARDANDO_ENCERRAMENTO_BACKEND:
      "Preparando a publicação",

    EXECUTANDO_PUBLICACAO:
      "Publicação em andamento",

    REINICIANDO_BACKEND:
      "Reiniciando o sistema",

    REINICIANDO_BACKEND_APOS_FALHA:
      "Restaurando o acesso ao sistema",

    PUBLICADO:
      "Publicação concluída",

    PUBLICADO_REINICIO_FALHOU:
      "Módulo publicado com alerta",

    FALHA:
      "A publicação falhou",

    FALHA_REINICIO_BACKEND:
      "Falha ao reiniciar o backend",

    INTERROMPIDA:
      "Publicação interrompida",
  };

  return titulos[
    estado
  ];
}

function obterDescricaoEstado(
  estado:
    EstadoExecucaoPublicacao,
) {
  const descricoes: Record<
    EstadoExecucaoPublicacao,
    string
  > = {
    AGUARDANDO_ENCERRAMENTO_BACKEND:
      "O Construtor IA está aguardando o encerramento seguro do backend e do Prisma.",

    EXECUTANDO_PUBLICACAO:
      "Os arquivos, o Prisma, a migration, o backend e o frontend estão sendo validados.",

    REINICIANDO_BACKEND:
      "A publicação terminou e o backend está sendo iniciado novamente.",

    REINICIANDO_BACKEND_APOS_FALHA:
      "O worker está restaurando o acesso ao backend após uma falha.",

    PUBLICADO:
      "O módulo foi publicado, a migration foi aplicada e o backend voltou a ficar disponível.",

    PUBLICADO_REINICIO_FALHOU:
      "O módulo foi publicado, mas o reinício automático do backend precisa ser conferido.",

    FALHA:
      "O worker não conseguiu concluir todas as etapas da publicação.",

    FALHA_REINICIO_BACKEND:
      "A publicação falhou e o backend não respondeu após a tentativa de reinício.",

    INTERROMPIDA:
      "O processo responsável pela publicação terminou antes da conclusão.",
  };

  return descricoes[
    estado
  ];
}

function ehErroTemporario(
  error:
    unknown,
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

function RecuperacaoPublicacaoAutomatica() {
  /*
   * O registro é lido diretamente na inicialização do estado.
   * Assim, o painel aparece já no primeiro render da página.
   */
  const [
    registro,
    setRegistro,
  ] =
    useState<RegistroExecucaoPendentePublicacao | null>(
      () =>
        obterExecucaoPendentePublicacaoAutomatica(),
    );

  const [
    execucao,
    setExecucao,
  ] =
    useState<ExecucaoPublicacaoAutomatica | null>(
      null,
    );

  const [
    reconectando,
    setReconectando,
  ] =
    useState(
      false,
    );

  const [
    erroConsulta,
    setErroConsulta,
  ] =
    useState(
      "",
    );

  const [
    visivel,
    setVisivel,
  ] =
    useState(
      true,
    );

  useEffect(
    () => {
      if (
        !registro ||
        !visivel
      ) {
        return;
      }

      const registroAtual =
        registro;

      let componenteAtivo =
        true;

      let temporizador:
        number | null =
        null;

      function agendarConsulta(
        intervalo:
          number = 2_000,
      ) {
        if (
          !componenteAtivo
        ) {
          return;
        }

        temporizador =
          window.setTimeout(
            () => {
              void consultar();
            },
            intervalo,
          );
      }

      async function consultar() {
        if (
          !componenteAtivo
        ) {
          return;
        }

        try {
          const resposta =
            await consultarExecucaoPublicacaoAutomatica(
              registroAtual.execucaoId,
            );

          if (
            !componenteAtivo
          ) {
            return;
          }

          setExecucao(
            resposta,
          );

          setReconectando(
            false,
          );

          setErroConsulta(
            "",
          );

          /*
           * Em uma execução finalizada, paramos a consulta,
           * mas não apagamos o localStorage.
           *
           * O registro será removido somente quando o usuário
           * clicar em "Fechar aviso".
           */
          if (
            estadosFinais.has(
              resposta.estado,
            )
          ) {
            return;
          }

          agendarConsulta();
        } catch (
          error
        ) {
          if (
            !componenteAtivo
          ) {
            return;
          }

          if (
            ehErroTemporario(
              error,
            )
          ) {
            setReconectando(
              true,
            );

            setErroConsulta(
              "",
            );

            agendarConsulta();

            return;
          }

          console.error(
            "Erro ao recuperar publicação automática:",
            error,
          );

          setReconectando(
            false,
          );

          setErroConsulta(
            "Não foi possível consultar o andamento da publicação.",
          );
        }
      }

      void consultar();

      return () => {
        componenteAtivo =
          false;

        if (
          temporizador !==
          null
        ) {
          window.clearTimeout(
            temporizador,
          );
        }
      };
    },
    [
      registro,
      visivel,
    ],
  );

  if (
    !visivel ||
    !registro
  ) {
    return null;
  }

  const estado =
    execucao
      ?.estado ??
    "AGUARDANDO_ENCERRAMENTO_BACKEND";

  const publicado =
    estadosPublicados.has(
      estado,
    );

  const falhou =
    estadosComFalha.has(
      estado,
    );

  const finalizado =
    publicado ||
    falhou;

  const classeSituacao =
    publicado
      ? "recuperacao-publicacao--sucesso"
      : falhou
        ? "recuperacao-publicacao--erro"
        : "recuperacao-publicacao--andamento";

  function fecharAviso() {
    limparExecucaoPendentePublicacaoAutomatica();

    setRegistro(
      null,
    );

    setVisivel(
      false,
    );
  }

  return (
    <section
      className={`recuperacao-publicacao ${classeSituacao}`}
      aria-live="polite"
    >
      <div className="recuperacao-publicacao__cabecalho">
        <div>
          <span className="recuperacao-publicacao__etiqueta">
            Publicação recuperada
          </span>

          <h2>
            {obterTituloEstado(
              estado,
            )}
          </h2>

          <p>
            {reconectando
              ? "O backend está temporariamente indisponível. A reconexão será feita automaticamente."
              : obterDescricaoEstado(
                  estado,
                )}
          </p>
        </div>

        <span
          className={`recuperacao-publicacao__indicador ${
            finalizado
              ? ""
              : "recuperacao-publicacao__indicador--animado"
          }`}
          aria-hidden="true"
        />
      </div>

      <div className="recuperacao-publicacao__dados">
        <div>
          <span>
            Execução
          </span>

          <code>
            {registro.execucaoId}
          </code>
        </div>

        <div>
          <span>
            Preparação
          </span>

          <code>
            {registro.preparacaoId}
          </code>
        </div>

        <div>
          <span>
            Iniciada
          </span>

          <strong>
            {formatarData(
              execucao?.iniciadoEm ??
              registro.salvoEm,
            )}
          </strong>
        </div>

        <div>
          <span>
            Última atualização
          </span>

          <strong>
            {formatarData(
              execucao?.atualizadoEm,
            )}
          </strong>
        </div>
      </div>

      {execucao?.publicacao && (
        <div className="recuperacao-publicacao__resultado">
          <div>
            <span>
              Publicação
            </span>

            <code>
              {execucao.publicacao.publicacaoId}
            </code>
          </div>

          <div>
            <span>
              Migration
            </span>

            <code>
              {execucao.publicacao.migration.nome}
            </code>
          </div>
        </div>
      )}

      {execucao?.erro && (
        <div
          className="recuperacao-publicacao__mensagem-erro"
          role="alert"
        >
          <strong>
            {execucao.erro.codigo}
          </strong>

          <span>
            {execucao.erro.mensagem}
          </span>
        </div>
      )}

      {erroConsulta && (
        <div
          className="recuperacao-publicacao__mensagem-erro"
          role="alert"
        >
          {erroConsulta}
        </div>
      )}

      <footer className="recuperacao-publicacao__rodape">
        {!finalizado && (
          <span>
            O acompanhamento continuará automaticamente.
          </span>
        )}

        {finalizado && (
          <button
            type="button"
            className="botao-secundario"
            onClick={
              fecharAviso
            }
          >
            Fechar aviso
          </button>
        )}

        {!finalizado &&
          erroConsulta && (
            <button
              type="button"
              className="botao-secundario"
              onClick={
                fecharAviso
              }
            >
              Remover registro local
            </button>
          )}
      </footer>
    </section>
  );
}

export default RecuperacaoPublicacaoAutomatica;
