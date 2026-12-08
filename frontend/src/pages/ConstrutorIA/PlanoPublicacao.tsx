import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  analisarPublicacaoPreview,
  concluirPublicacaoPreparadaConstrutorIa,
  desfazerPreparacaoConstrutorIa,
  prepararPublicacaoPreviewConstrutorIa,
} from "../../services/construtor-ia";

import type {
  OperacaoPlanoPublicacao,
  PlanoPublicacaoConstrutorIa,
  PreparacaoPublicacaoConstrutorIa,
  PreviewConstrutorIa,
  PublicacaoConstrutorIa,
  StatusOperacaoPublicacao,
} from "../../services/construtor-ia";

import "./plano-publicacao.css";

interface PlanoPublicacaoProps {
  preview:
    PreviewConstrutorIa;
}

interface FalhaConclusaoPublicacao {
  etapa: string;
  rollbackAutomaticoConcluido: boolean | null;
}

const nomesStatus: Record<
  StatusOperacaoPublicacao,
  string
> = {
  NOVO:
    "Novo",

  IDENTICO:
    "Idêntico",

  PENDENTE:
    "Integração pendente",

  JA_INTEGRADO:
    "Já integrado",

  CONFLITO:
    "Conflito",
};

function formatarTipoOperacao(
  tipo:
    string,
) {
  return tipo
    .toLowerCase()
    .split(
      "_",
    )
    .map(
      (
        palavra,
      ) =>
        palavra.charAt(
          0,
        ).toUpperCase() +
        palavra.slice(
          1,
        ),
    )
    .join(
      " ",
    );
}

function obterClasseStatus(
  status:
    StatusOperacaoPublicacao,
) {
  return `plano-publicacao__status plano-publicacao__status--${status.toLowerCase()}`;
}

function formatarData(
  valor:
    string,
) {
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

function ehObjeto(
  valor:
    unknown,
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

function extrairDetalheErro(
  detalhes:
    unknown[] |
    undefined,
) {
  if (
    !detalhes ||
    detalhes.length ===
      0
  ) {
    return "";
  }

  for (
    const detalhe of detalhes
  ) {
    if (
      !ehObjeto(
        detalhe,
      )
    ) {
      continue;
    }

    const partes:
      string[] = [];

    if (
      typeof detalhe.etapa ===
      "string"
    ) {
      partes.push(
        `Etapa: ${detalhe.etapa}.`,
      );
    }

    if (
      typeof detalhe.log ===
      "string"
    ) {
      partes.push(
        `Log: ${detalhe.log}.`,
      );
    }

    if (
      typeof detalhe.mensagem ===
      "string"
    ) {
      partes.push(
        detalhe.mensagem,
      );
    }

    if (
      partes.length >
      0
    ) {
      return partes.join(
        " ",
      );
    }
  }

  return "";
}

function extrairFalhaConclusao(
  detalhes: unknown[] | undefined,
): FalhaConclusaoPublicacao {
  let etapa = "DESCONHECIDA";
  let rollbackAutomaticoConcluido: boolean | null = null;

  for (const detalhe of detalhes ?? []) {
    if (!ehObjeto(detalhe)) continue;
    if (typeof detalhe.etapa === "string") etapa = detalhe.etapa;
    if (ehObjeto(detalhe.rollbackAutomatico) && typeof detalhe.rollbackAutomatico.concluido === "boolean") {
      rollbackAutomaticoConcluido = detalhe.rollbackAutomatico.concluido;
    }
  }

  return { etapa, rollbackAutomaticoConcluido };
}

function OperacaoPublicacao({
  operacao,
}: {
  operacao:
    OperacaoPlanoPublicacao;
}) {
  return (
    <article className="plano-publicacao__operacao">
      <div className="plano-publicacao__operacao-cabecalho">
        <div>
          <strong>
            {formatarTipoOperacao(
              operacao.tipo,
            )}
          </strong>

          <span
            className={obterClasseStatus(
              operacao.status,
            )}
          >
            {nomesStatus[
              operacao.status
            ]}
          </span>
        </div>

        <code>
          {operacao.destino}
        </code>
      </div>

      {operacao.origem && (
        <p>
          Origem temporária:{" "}
          <code>
            {operacao.origem}
          </code>
        </p>
      )}

      <p>
        {operacao.motivo}
      </p>
    </article>
  );
}

function PlanoPublicacao({
  preview,
}: PlanoPublicacaoProps) {
  const [
    plano,
    setPlano,
  ] =
    useState<PlanoPublicacaoConstrutorIa | null>(
      null,
    );

  const [
    preparacao,
    setPreparacao,
  ] =
    useState<PreparacaoPublicacaoConstrutorIa | null>(
      null,
    );

  const [
    publicacao,
    setPublicacao,
  ] =
    useState<PublicacaoConstrutorIa | null>(
      null,
    );

  const [
    confirmacaoPreparacao,
    setConfirmacaoPreparacao,
  ] =
    useState(
      "",
    );

  const [
    confirmacaoConclusao,
    setConfirmacaoConclusao,
  ] =
    useState(
      "",
    );

  const [
    confirmacaoDesfazer,
    setConfirmacaoDesfazer,
  ] =
    useState(
      "",
    );

  const [
    analisando,
    setAnalisando,
  ] =
    useState(
      false,
    );

  const [
    preparando,
    setPreparando,
  ] =
    useState(
      false,
    );

  const [
    concluindo,
    setConcluindo,
  ] =
    useState(
      false,
    );

  const [
    desfazendo,
    setDesfazendo,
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
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    falhaConclusao,
    setFalhaConclusao,
  ] = useState<FalhaConclusaoPublicacao | null>(null);

  useEffect(
    () => {
      setPlano(
        null,
      );

      setPreparacao(
        null,
      );

      setPublicacao(
        null,
      );

      setConfirmacaoPreparacao(
        "",
      );

      setConfirmacaoConclusao(
        "",
      );

      setConfirmacaoDesfazer(
        "",
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      setFalhaConclusao(null);

      setAnalisando(
        false,
      );

      setPreparando(
        false,
      );

      setConcluindo(
        false,
      );

      setDesfazendo(
        false,
      );
    },
    [
      preview.id,
    ],
  );

  const confirmacaoEsperadaPreparacao =
    useMemo(
      () =>
        `PREPARAR ${preview.id}`,
      [
        preview.id,
      ],
    );

  const confirmacaoEsperadaConclusao =
    useMemo(
      () =>
        preparacao
          ? `CONCLUIR ${preparacao.preparacaoId}`
          : "",
      [
        preparacao,
      ],
    );

  const confirmacaoEsperadaDesfazer =
    useMemo(
      () =>
        preparacao
          ? `DESFAZER ${preparacao.preparacaoId}`
          : "",
      [
        preparacao,
      ],
    );

  const operacaoEmAndamento =
    analisando ||
    preparando ||
    concluindo ||
    desfazendo;

  async function analisarPublicacao() {
    try {
      setAnalisando(
        true,
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      setFalhaConclusao(null);

      setPlano(
        null,
      );

      const resposta =
        await analisarPublicacaoPreview(
          preview.id,
        );

      if (
        !resposta.sucesso
      ) {
        setErro(
          resposta.erro
            .mensagem,
        );

        return;
      }

      setPlano(
        resposta.plano,
      );
    } catch (error) {
      console.error(
        "Erro ao analisar a publicação:",
        error,
      );

      setErro(
        "Não foi possível analisar a publicação do módulo.",
      );
    } finally {
      setAnalisando(
        false,
      );
    }
  }

  async function prepararPublicacao() {
    if (
      !plano?.podePublicar
    ) {
      setErro(
        "A publicação precisa possuir um plano aprovado.",
      );

      return;
    }

    if (
      confirmacaoPreparacao !==
      confirmacaoEsperadaPreparacao
    ) {
      setErro(
        `Digite exatamente: ${confirmacaoEsperadaPreparacao}`,
      );

      return;
    }

    try {
      setPreparando(
        true,
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      const resposta =
        await prepararPublicacaoPreviewConstrutorIa(
          preview.id,
          confirmacaoPreparacao,
        );

      if (
        !resposta.sucesso
      ) {
        const detalhe =
          extrairDetalheErro(
            resposta.erro
              .detalhes,
          );

        setErro(
          detalhe
            ? `${resposta.erro.mensagem} ${detalhe}`
            : resposta.erro.mensagem,
        );

        return;
      }

      setPreparacao(
        resposta,
      );

      setConfirmacaoPreparacao(
        "",
      );

      setMensagem(
        "Os arquivos foram preparados e o backup foi criado com sucesso.",
      );
    } catch (error) {
      console.error(
        "Erro ao preparar a publicação:",
        error,
      );

      setErro(
        "Não foi possível preparar os arquivos da publicação.",
      );
    } finally {
      setPreparando(
        false,
      );
    }
  }

  async function concluirPublicacao() {
    if (
      !preparacao
    ) {
      setErro(
        "Prepare os arquivos antes de concluir a publicação.",
      );

      return;
    }

    if (
      confirmacaoConclusao !==
      confirmacaoEsperadaConclusao
    ) {
      setErro(
        `Digite exatamente: ${confirmacaoEsperadaConclusao}`,
      );

      return;
    }

    try {
      setConcluindo(
        true,
      );

      setFalhaConclusao(null);

      setErro(
        "",
      );

      setMensagem(
        "Validando Prisma, compilando o frontend e aplicando a migration. Não feche esta página.",
      );

      const resposta =
        await concluirPublicacaoPreparadaConstrutorIa(
          preparacao.preparacaoId,
          confirmacaoConclusao,
        );

      if (
        !resposta.sucesso
      ) {
        const falha = extrairFalhaConclusao(resposta.erro.detalhes);

        setFalhaConclusao(falha);

        if (falha.rollbackAutomaticoConcluido) {
          setPreparacao(null);
          setPlano(null);
          setConfirmacaoConclusao("");
          setConfirmacaoDesfazer("");
        }

        const detalhe =
          extrairDetalheErro(
            resposta.erro
              .detalhes,
          );

        setErro(
          detalhe
            ? `${resposta.erro.mensagem} ${detalhe}`
            : resposta.erro.mensagem,
        );

        setMensagem(
          "",
        );

        return;
      }

      setPublicacao(
        resposta.publicacao,
      );

      setConfirmacaoConclusao(
        "",
      );

      setConfirmacaoDesfazer(
        "",
      );

      setMensagem(
        "Módulo publicado, migration aplicada e verificações concluídas.",
      );
    } catch (error) {
      console.error(
        "Erro ao concluir a publicação:",
        error,
      );

      setMensagem(
        "",
      );

      setErro(
        "A conclusão demorou demais ou a conexão com o backend foi interrompida. Verifique os logs antes de tentar novamente.",
      );
    } finally {
      setConcluindo(
        false,
      );
    }
  }

  async function desfazerPreparacao() {
    if (
      !preparacao
    ) {
      return;
    }

    if (
      confirmacaoDesfazer !==
      confirmacaoEsperadaDesfazer
    ) {
      setErro(
        `Digite exatamente: ${confirmacaoEsperadaDesfazer}`,
      );

      return;
    }

    try {
      setDesfazendo(
        true,
      );

      setErro(
        "",
      );

      setMensagem(
        "",
      );

      const resposta =
        await desfazerPreparacaoConstrutorIa(
          preparacao.preparacaoId,
          confirmacaoDesfazer,
        );

      if (
        !resposta.sucesso
      ) {
        const detalhe =
          extrairDetalheErro(
            resposta.erro
              .detalhes,
          );

        setErro(
          detalhe
            ? `${resposta.erro.mensagem} ${detalhe}`
            : resposta.erro.mensagem,
        );

        return;
      }

      setPreparacao(
        null,
      );

      setPlano(
        null,
      );

      setConfirmacaoConclusao(
        "",
      );

      setConfirmacaoDesfazer(
        "",
      );

      setMensagem(
        resposta.mensagem,
      );
    } catch (error) {
      console.error(
        "Erro ao desfazer a preparação:",
        error,
      );

      setErro(
        "Não foi possível restaurar os arquivos anteriores.",
      );
    } finally {
      setDesfazendo(
        false,
      );
    }
  }

  return (
    <section className="plano-publicacao">
      <header className="plano-publicacao__cabecalho">
        <div>
          <span>
            Etapa de segurança
          </span>

          <h2>
            Plano de publicação
          </h2>

          <p>
            Verifique arquivos, integrações e conflitos
            antes de permitir alterações no sistema.
          </p>
        </div>

        <button
          type="button"
          className="botao-principal"
          onClick={() =>
            void analisarPublicacao()
          }
          disabled={
            operacaoEmAndamento ||
            Boolean(
              preparacao,
            ) ||
            Boolean(
              publicacao,
            )
          }
        >
          {analisando
            ? "Analisando..."
            : plano
              ? "Analisar novamente"
              : "Analisar publicação"}
        </button>
      </header>

      {erro && (
        <div
          className="plano-publicacao__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      {falhaConclusao && (
        <div
          className="plano-publicacao__resultado plano-publicacao__resultado--bloqueado"
          role="status"
        >
          <div>
            <span>Conclusão</span>
            <strong>Publicação não concluída</strong>
          </div>

          <p>Etapa que falhou: <strong>{falhaConclusao.etapa}</strong>.</p>

          <p>
            {falhaConclusao.rollbackAutomaticoConcluido === true
              ? "Rollback automático concluído. Prepare novamente o módulo antes de uma nova tentativa."
              : falhaConclusao.rollbackAutomaticoConcluido === false
                ? "O rollback automático não foi concluído. Consulte o log antes de qualquer nova tentativa."
                : "O estado do rollback automático não foi informado. Consulte o log da execução."}
          </p>
        </div>
      )}

      {mensagem && (
        <div
          className="plano-publicacao__resultado plano-publicacao__resultado--aprovado"
          aria-live="polite"
        >
          <div>
            <span>
              Situação
            </span>

            <strong>
              {mensagem}
            </strong>
          </div>
        </div>
      )}

      {!plano &&
        !erro &&
        !preparacao &&
        !publicacao && (
          <div className="plano-publicacao__aguardando">
            Nenhum arquivo real será alterado durante esta análise.
          </div>
        )}

      {plano && !falhaConclusao && (
        <>
          <div
            className={`plano-publicacao__resultado ${
              plano.podePublicar
                ? "plano-publicacao__resultado--aprovado"
                : "plano-publicacao__resultado--bloqueado"
            }`}
          >
            <div>
              <span>
                Resultado
              </span>

              <strong>
                {plano.podePublicar
                  ? "Publicação tecnicamente permitida"
                  : "Publicação bloqueada"}
              </strong>
            </div>

            <p>
              {plano.podePublicar
                ? "Não foram encontrados conflitos. A preparação ainda exige confirmação administrativa."
                : "Existem conflitos que precisam ser corrigidos antes da publicação."}
            </p>
          </div>

          <div className="plano-publicacao__resumo">
            <article>
              <span>
                Operações
              </span>

              <strong>
                {plano.resumo.totalOperacoes}
              </strong>
            </article>

            <article>
              <span>
                Arquivos novos
              </span>

              <strong>
                {plano.resumo.novos}
              </strong>
            </article>

            <article>
              <span>
                Integrações pendentes
              </span>

              <strong>
                {plano.resumo.pendentesIntegracao}
              </strong>
            </article>

            <article>
              <span>
                Já integrados
              </span>

              <strong>
                {plano.resumo.jaIntegrados}
              </strong>
            </article>

            <article>
              <span>
                Idênticos
              </span>

              <strong>
                {plano.resumo.identicos}
              </strong>
            </article>

            <article
              className={
                plano.resumo.conflitos >
                0
                  ? "possui-conflito"
                  : ""
              }
            >
              <span>
                Conflitos
              </span>

              <strong>
                {plano.resumo.conflitos}
              </strong>
            </article>
          </div>

          <div className="plano-publicacao__operacoes">
            <div className="plano-publicacao__operacoes-titulo">
              <h3>
                Operações previstas
              </h3>

              <span>
                Preview: {plano.previewId}
              </span>
            </div>

            {plano.operacoes.map(
              (
                operacao,
                indice,
              ) => (
                <OperacaoPublicacao
                  key={`${operacao.tipo}-${operacao.destino}-${indice}`}
                  operacao={
                    operacao
                  }
                />
              ),
            )}
          </div>
        </>
      )}

      {plano?.podePublicar &&
        !preparacao &&
        !publicacao && (
          <footer className="plano-publicacao__rodape">
            <div>
              <strong>
                Preparar arquivos e criar backup
              </strong>

              <span>
                Digite exatamente:{" "}
                <code>
                  {confirmacaoEsperadaPreparacao}
                </code>
              </span>

              <input
                type="text"
                value={
                  confirmacaoPreparacao
                }
                onChange={(
                  event,
                ) =>
                  setConfirmacaoPreparacao(
                    event.target.value,
                  )
                }
                disabled={
                  operacaoEmAndamento
                }
                autoComplete="off"
                spellCheck={
                  false
                }
                placeholder={
                  confirmacaoEsperadaPreparacao
                }
                aria-label="Confirmação da preparação"
              />
            </div>

            <button
              type="button"
              className="botao-principal"
              onClick={() =>
                void prepararPublicacao()
              }
              disabled={
                operacaoEmAndamento ||
                confirmacaoPreparacao !==
                  confirmacaoEsperadaPreparacao
              }
            >
              {preparando
                ? "Preparando..."
                : "Preparar publicação"}
            </button>
          </footer>
        )}

      {preparacao &&
        !publicacao && (
          <>
            <div className="plano-publicacao__resultado plano-publicacao__resultado--aprovado">
              <div>
                <span>
                  Arquivos preparados
                </span>

                <strong>
                  {preparacao.modulo.titulo}
                </strong>
              </div>

              <p>
                Preparação:{" "}
                <code>
                  {preparacao.preparacaoId}
                </code>
              </p>

              <p>
                Alterações processadas:{" "}
                <strong>
                  {preparacao.totalAlteracoes}
                </strong>
              </p>

              <p>
                {preparacao.proximaEtapa}
              </p>
            </div>

            <footer className="plano-publicacao__rodape">
              <div>
                <strong>
                  Concluir publicação
                </strong>

                <span>
                  Esta ação validará o Prisma, compilará o frontend,
                  criará a migration e alterará o banco de dados.
                </span>

                <span>
                  Digite exatamente:{" "}
                  <code>
                    {confirmacaoEsperadaConclusao}
                  </code>
                </span>

                <input
                  type="text"
                  value={
                    confirmacaoConclusao
                  }
                  onChange={(
                    event,
                  ) =>
                    setConfirmacaoConclusao(
                      event.target.value,
                    )
                  }
                  disabled={
                    operacaoEmAndamento
                  }
                  autoComplete="off"
                  spellCheck={
                    false
                  }
                  placeholder={
                    confirmacaoEsperadaConclusao
                  }
                  aria-label="Confirmação da conclusão"
                />
              </div>

              <button
                type="button"
                className="botao-principal"
                onClick={() =>
                  void concluirPublicacao()
                }
                disabled={
                  operacaoEmAndamento ||
                  confirmacaoConclusao !==
                    confirmacaoEsperadaConclusao
                }
              >
                {concluindo
                  ? "Publicando..."
                  : "Concluir publicação"}
              </button>
            </footer>

            <footer className="plano-publicacao__rodape">
              <div>
                <strong>
                  Desfazer preparação
                </strong>

                <span>
                  Disponível somente antes da migration ser aplicada.
                </span>

                <span>
                  Digite exatamente:{" "}
                  <code>
                    {confirmacaoEsperadaDesfazer}
                  </code>
                </span>

                <input
                  type="text"
                  value={
                    confirmacaoDesfazer
                  }
                  onChange={(
                    event,
                  ) =>
                    setConfirmacaoDesfazer(
                      event.target.value,
                    )
                  }
                  disabled={
                    operacaoEmAndamento
                  }
                  autoComplete="off"
                  spellCheck={
                    false
                  }
                  placeholder={
                    confirmacaoEsperadaDesfazer
                  }
                  aria-label="Confirmação para desfazer"
                />
              </div>

              <button
                type="button"
                className="botao-secundario"
                onClick={() =>
                  void desfazerPreparacao()
                }
                disabled={
                  operacaoEmAndamento ||
                  confirmacaoDesfazer !==
                    confirmacaoEsperadaDesfazer
                }
              >
                {desfazendo
                  ? "Restaurando..."
                  : "Desfazer preparação"}
              </button>
            </footer>
          </>
        )}

      {publicacao && (
        <div className="plano-publicacao__resultado plano-publicacao__resultado--aprovado">
          <div>
            <span>
              Publicação concluída
            </span>

            <strong>
              {publicacao.modulo.titulo}
            </strong>
          </div>

          <p>
            Estado:{" "}
            <strong>
              {publicacao.estado}
            </strong>
          </p>

          <p>
            Publicação:{" "}
            <code>
              {publicacao.publicacaoId}
            </code>
          </p>

          <p>
            Migration:{" "}
            <code>
              {publicacao.migration.nome}
            </code>
          </p>

          <p>
            Data:{" "}
            {formatarData(
              publicacao.publicadoEm,
            )}
          </p>

          <p>
            Log:{" "}
            <code>
              {publicacao.log}
            </code>
          </p>

          <p>
            {publicacao.rollback.observacao}
          </p>
        </div>
      )}
    </section>
  );
}

export default PlanoPublicacao;
