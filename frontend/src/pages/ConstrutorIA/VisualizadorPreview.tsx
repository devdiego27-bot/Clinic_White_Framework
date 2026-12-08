import {
  useEffect,
  useState,
} from "react";

import {
  lerArquivoPreviewConstrutorIa,
} from "../../services/construtor-ia";

import type {
  ConteudoArquivoPreviewConstrutorIa,
  PreviewConstrutorIa,
} from "../../services/construtor-ia";

interface VisualizadorPreviewProps {
  preview:
    PreviewConstrutorIa;
}

function VisualizadorPreview({
  preview,
}: VisualizadorPreviewProps) {
  const [
    caminhoSelecionado,
    setCaminhoSelecionado,
  ] =
    useState(
      preview.arquivos[0]
        ?.caminho ??
      "",
    );

  const [
    arquivo,
    setArquivo,
  ] =
    useState<ConteudoArquivoPreviewConstrutorIa | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      false,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    copiado,
    setCopiado,
  ] =
    useState(
      false,
    );

  useEffect(
    () => {
      const primeiroArquivo =
        preview.arquivos[0]
          ?.caminho ??
        "";

      setCaminhoSelecionado(
        primeiroArquivo,
      );

      setArquivo(
        null,
      );

      setErro(
        "",
      );
    },
    [
      preview.id,
      preview.arquivos,
    ],
  );

  useEffect(
    () => {
      if (!caminhoSelecionado) {
        return;
      }

      const controller =
        new AbortController();

      async function carregarArquivo() {
        try {
          setCarregando(
            true,
          );

          setErro(
            "",
          );

          setArquivo(
            null,
          );

          setCopiado(
            false,
          );

          const resposta =
            await lerArquivoPreviewConstrutorIa(
              preview.id,
              caminhoSelecionado,
              controller.signal,
            );

          if (
            controller
              .signal
              .aborted
          ) {
            return;
          }

          if (
            !resposta.sucesso
          ) {
            setErro(
              resposta.erro
                .mensagem,
            );

            return;
          }

          setArquivo(
            resposta.arquivo,
          );
        } catch (error) {
          if (
            controller
              .signal
              .aborted
          ) {
            return;
          }

          console.error(
            "Erro ao abrir arquivo do preview:",
            error,
          );

          setErro(
            "Não foi possível abrir o arquivo selecionado.",
          );
        } finally {
          if (
            !controller
              .signal
              .aborted
          ) {
            setCarregando(
              false,
            );
          }
        }
      }

      void carregarArquivo();

      return () => {
        controller.abort();
      };
    },
    [
      preview.id,
      caminhoSelecionado,
    ],
  );

  async function copiarConteudo() {
    if (!arquivo) {
      return;
    }

    try {
      await navigator
        .clipboard
        .writeText(
          arquivo.conteudo,
        );

      setCopiado(
        true,
      );

      window.setTimeout(
        () => {
          setCopiado(
            false,
          );
        },
        2000,
      );
    } catch {
      setErro(
        "O navegador não permitiu copiar o conteúdo.",
      );
    }
  }

  return (
    <section className="construtor-ia__visualizador">
      <div className="construtor-ia__visualizador-cabecalho">
        <div>
          <span>
            Revisão dos arquivos
          </span>

          <h2>
            Visualizar código gerado
          </h2>
        </div>

        <small>
          Preview: {preview.id}
        </small>
      </div>

      <div className="construtor-ia__visualizador-grade">
        <aside className="construtor-ia__seletor-arquivos">
          <strong>
            Arquivos
          </strong>

          <div>
            {preview.arquivos.map(
              (
                item,
              ) => (
                <button
                  key={
                    item.caminho
                  }
                  type="button"
                  className={
                    item.caminho ===
                    caminhoSelecionado
                      ? "ativo"
                      : ""
                  }
                  onClick={() =>
                    setCaminhoSelecionado(
                      item.caminho,
                    )
                  }
                >
                  <span>
                    {item.caminho}
                  </span>

                  <small>
                    {item.tamanhoBytes} bytes
                  </small>
                </button>
              ),
            )}
          </div>
        </aside>

        <div className="construtor-ia__codigo">
          {carregando && (
            <div className="construtor-ia__codigo-status">
              Abrindo arquivo...
            </div>
          )}

          {erro && (
            <div
              className="construtor-ia__codigo-erro"
              role="alert"
            >
              {erro}
            </div>
          )}

          {arquivo &&
            !carregando && (
              <>
                <header className="construtor-ia__codigo-cabecalho">
                  <div>
                    <strong>
                      {arquivo.caminho}
                    </strong>

                    <span>
                      Linguagem: {arquivo.linguagem}
                    </span>

                    <span>
                      Destino:{" "}
                      {arquivo.destinoSugerido ??
                        "Somente temporário"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="botao-secundario"
                    onClick={() =>
                      void copiarConteudo()
                    }
                  >
                    {copiado
                      ? "Copiado"
                      : "Copiar código"}
                  </button>
                </header>

                <pre>
                  <code>
                    {arquivo.conteudo}
                  </code>
                </pre>
              </>
            )}
        </div>
      </div>
    </section>
  );
}

export default VisualizadorPreview;