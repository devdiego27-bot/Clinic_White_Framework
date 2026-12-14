import {
  useEffect,
  useState,
} from "react";

import api from "../../services/api";

import {
  desfazerPreparacaoConstrutorIa,
} from "../../services/construtor-ia";

import "./preparacoes-pendentes.css";

interface PreparacaoPendente {
  preparacaoId: string;
  previewId: string;

  criadoEm:
    | string
    | null;

  preparadoEm:
    | string
    | null;

  modulo: {
    nome: string;
    titulo: string;
    rota: string;
    modelo: string;
    tabela: string;
  };

  totalAlteracoes: number;
  proximaEtapa: string;
  estadoPublicacao: string;
  bancoMigrado: boolean;
  moduloAtivado: boolean;
  podeDesfazer: boolean;

  ultimaFalhaConclusao:
    | Record<string, unknown>
    | null;
}

interface RespostaPreparacoesPendentes {
  sucesso: true;
  total: number;
  itens: PreparacaoPendente[];
}

function formatarData(
  valor:
    | string
    | null,
) {
  if (
    !valor
  ) {
    return "Data não informada";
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

function PreparacoesPendentes() {
  const [
    itens,
    setItens,
  ] =
    useState<PreparacaoPendente[]>(
      [],
    );

  const [
    confirmacoes,
    setConfirmacoes,
  ] =
    useState<
      Record<
        string,
        string
      >
    >(
      {},
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    processandoId,
    setProcessandoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  async function carregar() {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await api.get<RespostaPreparacoesPendentes>(
          "/construtor-ia/preparacoes/pendentes",
        );

      setItens(
        resposta.data.itens,
      );
    } catch (error) {
      console.error(
        "Erro ao consultar preparações pendentes:",
        error,
      );

      setErro(
        "Não foi possível consultar as preparações pendentes.",
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void carregar();
    },
    [],
  );

  async function desfazer(
    item:
      PreparacaoPendente,
  ) {
    const confirmacaoEsperada =
      `DESFAZER ${item.preparacaoId}`;

    const confirmacao =
      confirmacoes[
        item.preparacaoId
      ] ??
      "";

    if (
      confirmacao !==
      confirmacaoEsperada
    ) {
      setErro(
        `Digite exatamente: ${confirmacaoEsperada}`,
      );

      return;
    }

    try {
      setProcessandoId(
        item.preparacaoId,
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      const resposta =
        await desfazerPreparacaoConstrutorIa(
          item.preparacaoId,
          confirmacao,
        );

      if (
        !resposta.sucesso
      ) {
        setErro(
          resposta.erro.mensagem,
        );

        return;
      }

      setItens(
        (
          estadoAtual,
        ) =>
          estadoAtual.filter(
            (
              preparacao,
            ) =>
              preparacao.preparacaoId !==
              item.preparacaoId,
          ),
      );

      setMensagem(
        resposta.mensagem,
      );
    } catch (error) {
      console.error(
        "Erro ao desfazer preparação:",
        error,
      );

      setErro(
        "Não foi possível desfazer a preparação.",
      );
    } finally {
      setProcessandoId(
        null,
      );
    }
  }

  if (
    carregando
  ) {
    return null;
  }

  if (
    itens.length ===
      0 &&
    !erro &&
    !mensagem
  ) {
    return null;
  }

  return (
    <section className="preparacoes-pendentes">
      <header className="preparacoes-pendentes__cabecalho">
        <div>
          <span>
            Recuperação automática
          </span>

          <h2>
            Preparações pendentes
          </h2>

          <p>
            Estas alterações foram preparadas,
            mas ainda não tiveram a publicação concluída.
          </p>
        </div>

        <strong>
          {itens.length}
        </strong>
      </header>

      {erro && (
        <div
          className="preparacoes-pendentes__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      {mensagem && (
        <div role="status" className="preparacoes-pendentes__sucesso">
          {mensagem}
        </div>
      )}

      <div className="preparacoes-pendentes__lista">
        {itens.map(
          (
            item,
          ) => {
            const confirmacaoEsperada =
              `DESFAZER ${item.preparacaoId}`;

            const processando =
              processandoId ===
              item.preparacaoId;

            return (
              <article
                key={
                  item.preparacaoId
                }
                className="preparacoes-pendentes__item"
              >
                <div className="preparacoes-pendentes__dados">
                  <div>
                    <span>
                      Módulo
                    </span>

                    <strong>
                      {item.modulo.titulo}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Preparação
                    </span>

                    <code>
                      {item.preparacaoId}
                    </code>
                  </div>

                  <div>
                    <span>
                      Preview
                    </span>

                    <code>
                      {item.previewId}
                    </code>
                  </div>

                  <div>
                    <span>
                      Preparado em
                    </span>

                    <strong>
                      {formatarData(
                        item.preparadoEm,
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Alterações
                    </span>

                    <strong>
                      {item.totalAlteracoes}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Estado
                    </span>

                    <strong>
                      {item.estadoPublicacao}
                    </strong>
                  </div>
                </div>

                {item.podeDesfazer ? (
                  <div className="preparacoes-pendentes__acao">
                    <span>
                      Digite exatamente:
                    </span>

                    <code>
                      {confirmacaoEsperada}
                    </code>

                    <input
                      type="text"
                      value={
                        confirmacoes[
                          item.preparacaoId
                        ] ??
                        ""
                      }
                      onChange={(
                        event,
                      ) =>
                        setConfirmacoes(
                          (
                            estadoAtual,
                          ) => ({
                            ...estadoAtual,

                            [item.preparacaoId]:
                              event.target.value,
                          }),
                        )
                      }
                      disabled={
                        processando
                      }
                      autoComplete="off"
                      spellCheck={
                        false
                      }
                      placeholder={
                        confirmacaoEsperada
                      }
                    />

                    <button
                      type="button"
                      className="botao-secundario"
                      disabled={
                        processando ||
                        confirmacoes[
                          item.preparacaoId
                        ] !==
                          confirmacaoEsperada
                      }
                      onClick={() =>
                        void desfazer(
                          item,
                        )
                      }
                    >
                      {processando
                        ? "Restaurando..."
                        : "Desfazer preparação"}
                    </button>
                  </div>
                ) : (
                  <div className="preparacoes-pendentes__bloqueio">
                    O banco de dados pode ter sido alterado.
                    O desfazer automático foi bloqueado.
                  </div>
                )}
              </article>
            );
          },
        )}
      </div>
    </section>
  );
}

export default PreparacoesPendentes;
