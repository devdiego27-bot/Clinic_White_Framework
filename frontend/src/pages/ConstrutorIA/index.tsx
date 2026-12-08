import AssistenteCriacaoIa from "./AssistenteCriacaoIa";
import HistoricoPublicacoes from "./HistoricoPublicacoes";
import RecuperacaoPublicacaoAutomatica from "./RecuperacaoPublicacaoAutomatica";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  consultarStatusConstrutorIa,
  gerarPreviewConstrutorIa,
  validarEspecificacaoConstrutorIa,
} from "../../services/construtor-ia";

import type {
  PreviewConstrutorIa,
  RespostaStatusConstrutorIa,
  RespostaValidacaoEspecificacao,
} from "../../services/construtor-ia";

import PreparacoesPendentes from "./PreparacoesPendentes";
import PlanoPublicacao from "./PlanoPublicacao";
import VisualizadorPreview from "./VisualizadorPreview";

import "./construtor-ia.css";

const especificacaoExemplo = {
  versao:
    "1.0",

  nome:
    "Convenios",

  titulo:
    "Convênios",

  descricao:
    "Cadastro de convênios odontológicos e condições comerciais de atendimento.",

  rota:
    "convenios",

  modelo: {
    nome:
      "Convenio",

    tabela:
      "convenios",

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome do convênio",

        tipo:
          "texto",

        obrigatorio:
          true,

        unico:
          true,

        exibirNaListagem:
          true,

        permitirFiltro:
          true,

        permitirPesquisa:
          true,

        placeholder:
          "Digite o nome do convênio",
      },

      {
        nome:
          "cnpj",

        rotulo:
          "CNPJ",

        tipo:
          "cnpj",

        obrigatorio:
          false,

        unico:
          true,

        exibirNaListagem:
          true,

        permitirFiltro:
          false,

        permitirPesquisa:
          true,

        placeholder:
          "00.000.000/0000-00",
      },

      {
        nome:
          "telefone",

        rotulo:
          "Telefone",

        tipo:
          "telefone",

        obrigatorio:
          false,

        unico:
          false,

        exibirNaListagem:
          true,

        permitirFiltro:
          false,

        permitirPesquisa:
          false,

        placeholder:
          "(00) 00000-0000",
      },

      {
        nome:
          "email",

        rotulo:
          "E-mail",

        tipo:
          "email",

        obrigatorio:
          false,

        unico:
          false,

        exibirNaListagem:
          true,

        permitirFiltro:
          false,

        permitirPesquisa:
          true,

        placeholder:
          "contato@convenio.com.br",
      },

      {
        nome:
          "percentualRepasse",

        rotulo:
          "Percentual de repasse",

        tipo:
          "decimal",

        obrigatorio:
          false,

        unico:
          false,

        exibirNaListagem:
          true,

        permitirFiltro:
          false,

        permitirPesquisa:
          false,

        placeholder:
          "0,00",
      },

      {
        nome:
          "ativo",

        rotulo:
          "Convênio ativo",

        tipo:
          "booleano",

        obrigatorio:
          true,

        unico:
          false,

        exibirNaListagem:
          true,

        permitirFiltro:
          true,

        permitirPesquisa:
          false,
      },
    ],
  },

  menu: {
    titulo:
      "Convênios",

    secao:
      "ADMINISTRACAO",

    ordem:
      30,

    icone:
      "FiBriefcase",
  },

  permissoes: {
    visualizar: [
      "ADMIN",
      "RECEPCAO",
    ],

    criar: [
      "ADMIN",
    ],

    editar: [
      "ADMIN",
    ],

    excluir: [
      "ADMIN",
    ],
  },

  recursos: {
    listagem:
      true,

    cadastro:
      true,

    edicao:
      true,

    exclusao:
      true,

    filtros:
      true,

    paginacao:
      true,

    auditoria:
      true,

    exclusaoLogica:
      true,
  },
};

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

function obterTexto(
  objeto:
    Record<string, unknown>,
  propriedade:
    string,
) {
  const valor =
    objeto[
      propriedade
    ];

  return typeof valor ===
    "string"
    ? valor
    : "";
}

function formatarData(
  valor:
    | string
    | undefined,
) {
  if (!valor) {
    return "";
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

function formatarTamanhoArquivo(
  tamanhoBytes:
    number,
) {
  if (
    tamanhoBytes <
    1024
  ) {
    return `${tamanhoBytes} bytes`;
  }

  const tamanhoKb =
    tamanhoBytes /
    1024;

  if (
    tamanhoKb <
    1024
  ) {
    return `${tamanhoKb.toFixed(
      1,
    )} KB`;
  }

  const tamanhoMb =
    tamanhoKb /
    1024;

  return `${tamanhoMb.toFixed(
    2,
  )} MB`;
}

function ConstrutorIA() {
  const habilitadoNoFrontend =
    import.meta.env
      .VITE_AI_BUILDER_ENABLED ===
    "true";

  const [
    status,
    setStatus,
  ] =
    useState<RespostaStatusConstrutorIa | null>(
      null,
    );

  const [
    textoEspecificacao,
    setTextoEspecificacao,
  ] =
    useState(
      JSON.stringify(
        especificacaoExemplo,
        null,
        2,
      ),
    );

  const [
    resultado,
    setResultado,
  ] =
    useState<RespostaValidacaoEspecificacao | null>(
      null,
    );

  const [
    preview,
    setPreview,
  ] =
    useState<PreviewConstrutorIa | null>(
      null,
    );

  const [
    carregandoStatus,
    setCarregandoStatus,
  ] =
    useState(
      true,
    );

  const [
    validando,
    setValidando,
  ] =
    useState(
      false,
    );

  const [
    gerandoPreview,
    setGerandoPreview,
  ] =
    useState(
      false,
    );

  const [
    erroGeral,
    setErroGeral,
  ] =
    useState(
      "",
    );

  useEffect(
    () => {
      let componenteAtivo =
        true;

      async function carregarStatus() {
        if (
          !habilitadoNoFrontend
        ) {
          setCarregandoStatus(
            false,
          );

          return;
        }

        try {
          setCarregandoStatus(
            true,
          );

          setErroGeral(
            "",
          );

          const resposta =
            await consultarStatusConstrutorIa();

          if (
            componenteAtivo
          ) {
            setStatus(
              resposta,
            );
          }
        } catch (error) {
          console.error(
            "Erro ao consultar o Construtor IA:",
            error,
          );

          if (
            componenteAtivo
          ) {
            setErroGeral(
              "Não foi possível consultar o status do Construtor IA.",
            );
          }
        } finally {
          if (
            componenteAtivo
          ) {
            setCarregandoStatus(
              false,
            );
          }
        }
      }

      void carregarStatus();

      return () => {
        componenteAtivo =
          false;
      };
    },
    [
      habilitadoNoFrontend,
    ],
  );

  const construtorAtivo =
    Boolean(
      habilitadoNoFrontend &&
      status
        ?.construtorIa
        .ativo,
    );

  const resumoEspecificacao =
    useMemo(
      () => {
        const especificacao =
          resultado
            ?.especificacao;

        if (
          !especificacao ||
          !ehObjeto(
            especificacao,
          )
        ) {
          return null;
        }

        const modelo =
          especificacao
            .modelo;

        if (
          !ehObjeto(
            modelo,
          )
        ) {
          return null;
        }

        const campos =
          Array.isArray(
            modelo.campos,
          )
            ? modelo.campos
            : [];

        return {
          nome:
            obterTexto(
              especificacao,
              "nome",
            ),

          titulo:
            obterTexto(
              especificacao,
              "titulo",
            ),

          rota:
            obterTexto(
              especificacao,
              "rota",
            ),

          modelo:
            obterTexto(
              modelo,
              "nome",
            ),

          tabela:
            obterTexto(
              modelo,
              "tabela",
            ),

          quantidadeCampos:
            campos.length,
        };
      },
      [
        resultado,
      ],
    );

  function reiniciarResultados() {
    setResultado(
      null,
    );

    setPreview(
      null,
    );

    setErroGeral(
      "",
    );
  }

  function carregarExemplo() {
    setTextoEspecificacao(
      JSON.stringify(
        especificacaoExemplo,
        null,
        2,
      ),
    );

    reiniciarResultados();
  }

  function limparEditor() {
    setTextoEspecificacao(
      "",
    );

    reiniciarResultados();
  }

  function lerEspecificacaoEditor() {
    const texto =
      textoEspecificacao
        .trim();

    if (!texto) {
      throw new Error(
        "Informe uma especificação JSON.",
      );
    }

    let especificacao:
      unknown;

    try {
      especificacao =
        JSON.parse(
          texto,
        );
    } catch (error) {
      const mensagem =
        error instanceof
          Error
          ? error.message
          : "JSON inválido.";

      throw new Error(
        `O texto informado não é um JSON válido: ${mensagem}`,
      );
    }

    if (
      !ehObjeto(
        especificacao,
      )
    ) {
      throw new Error(
        "A especificação deve ser um objeto JSON.",
      );
    }

    return especificacao;
  }

  async function validarEspecificacao() {
    setResultado(
      null,
    );

    setPreview(
      null,
    );

    setErroGeral(
      "",
    );

    if (
      !construtorAtivo
    ) {
      setErroGeral(
        "O Construtor IA está desativado.",
      );

      return;
    }

    let especificacao:
      Record<string, unknown>;

    try {
      especificacao =
        lerEspecificacaoEditor();
    } catch (error) {
      setErroGeral(
        error instanceof Error
          ? error.message
          : "Especificação inválida.",
      );

      return;
    }

    try {
      setValidando(
        true,
      );

      const resposta =
        await validarEspecificacaoConstrutorIa(
          especificacao,
        );

      setResultado(
        resposta,
      );

      if (
        resposta.valida &&
        resposta.especificacao
      ) {
        setTextoEspecificacao(
          JSON.stringify(
            resposta.especificacao,
            null,
            2,
          ),
        );
      }
    } catch (error) {
      console.error(
        "Erro ao validar a especificação:",
        error,
      );

      setErroGeral(
        "Não foi possível validar a especificação. Verifique sua sessão e o backend.",
      );
    } finally {
      setValidando(
        false,
      );
    }
  }

  async function gerarPreview() {
    setPreview(
      null,
    );

    setErroGeral(
      "",
    );

    if (
      !resultado?.valida ||
      !resultado.especificacao
    ) {
      setErroGeral(
        "Valide e aprove a especificação antes de gerar a pré-visualização.",
      );

      return;
    }

    try {
      setGerandoPreview(
        true,
      );

      const resposta =
        await gerarPreviewConstrutorIa(
          resultado.especificacao,
        );

      if (
        !resposta.sucesso
      ) {
        const detalhes =
          resposta.erro
            .detalhes
            ?.map(
              (
                detalhe,
              ) =>
                `${detalhe.caminho}: ${detalhe.mensagem}`,
            )
            .join(
              " | ",
            );

        setErroGeral(
          detalhes
            ? `${resposta.erro.mensagem} ${detalhes}`
            : resposta.erro.mensagem,
        );

        return;
      }

      setPreview(
        resposta.preview,
      );
    } catch (error) {
      console.error(
        "Erro ao gerar preview:",
        error,
      );

      setErroGeral(
        "Não foi possível gerar a pré-visualização dos arquivos.",
      );
    } finally {
      setGerandoPreview(
        false,
      );
    }
  }

  function aplicarEspecificacaoGerada(
    especificacao:
      Record<string, unknown>,

    validacao:
      RespostaValidacaoEspecificacao,
  ) {
    setTextoEspecificacao(
      JSON.stringify(
        especificacao,
        null,
        2,
      ),
    );

    setResultado(
      validacao,
    );

    setPreview(
      null,
    );

    setErroGeral(
      "",
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "especificacao-modulo",
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "center",
          });
      },
      100,
    );
  }
  return (
    <main className="construtor-ia">
      <RecuperacaoPublicacaoAutomatica />
      <HistoricoPublicacoes />
      <header className="construtor-ia__cabecalho">
        <div>
          <span className="construtor-ia__etiqueta">
            Ferramenta administrativa
          </span>

          <h1>
            Construtor IA
          </h1>

          <p>
            Valide o módulo e gere arquivos temporários
            antes de alterar o Marcella ERP.
          </p>
        </div>
      </header>

      {!habilitadoNoFrontend && (
        <section className="construtor-ia__aviso">
          O Construtor IA está desativado
          nas configurações do frontend.
        </section>
      )}

      {carregandoStatus && (
        <section className="construtor-ia__aviso">
          Consultando o backend...
        </section>
      )}

      {erroGeral && (
        <section
          className="construtor-ia__erro"
          role="alert"
        >
          {erroGeral}
        </section>
      )}

      {status && (
        <section className="construtor-ia__grade">
          <article className="construtor-ia__card">
            <span>
              Situação
            </span>

            <strong
              className={
                status.construtorIa.ativo
                  ? "texto-sucesso"
                  : "texto-erro"
              }
            >
              {status.construtorIa.ativo
                ? "Ativo"
                : "Desativado"}
            </strong>
          </article>

          <article className="construtor-ia__card">
            <span>
              Modo atual
            </span>

            <strong>
              {status.construtorIa.modo}
            </strong>
          </article>

          <article className="construtor-ia__card">
            <span>
              Limite de arquivos
            </span>

            <strong>
              {status.construtorIa.maximoArquivos}
            </strong>
          </article>

          <article className="construtor-ia__card">
            <span>
              Tentativas permitidas
            </span>

            <strong>
              {status.construtorIa.maximoTentativas}
            </strong>
          </article>
        </section>
      )}

      <AssistenteCriacaoIa
        construtorAtivo={
          construtorAtivo
        }
        onEspecificacaoGerada={
          aplicarEspecificacaoGerada
        }
      />
      <PreparacoesPendentes />

      <section className="construtor-ia__painel">
        <div className="construtor-ia__painel-cabecalho">
          <div>
            <h2>
              Especificação do módulo
            </h2>

            <p>
              Cole ou edite um ModuleSpec no formato JSON.
            </p>
          </div>

          <div className="construtor-ia__acoes-secundarias">
            <button
              type="button"
              className="botao-secundario"
              onClick={
                carregarExemplo
              }
              disabled={
                validando ||
                gerandoPreview
              }
            >
              Carregar exemplo
            </button>

            <button
              type="button"
              className="botao-secundario"
              onClick={
                limparEditor
              }
              disabled={
                validando ||
                gerandoPreview
              }
            >
              Limpar
            </button>
          </div>
        </div>

        <label
          className="construtor-ia__rotulo"
          htmlFor="especificacao-modulo"
        >
          JSON da especificação
        </label>

        <textarea
          id="especificacao-modulo"
          rows={24}
          value={
            textoEspecificacao
          }
          onChange={(
            event,
          ) => {
            setTextoEspecificacao(
              event.target.value,
            );

            reiniciarResultados();
          }}
          disabled={
            !construtorAtivo ||
            validando ||
            gerandoPreview
          }
          spellCheck={
            false
          }
          placeholder="Cole aqui a especificação JSON do módulo..."
        />

        <div className="construtor-ia__acoes">
          <button
            type="button"
            className="botao-principal"
            onClick={() =>
              void validarEspecificacao()
            }
            disabled={
              !construtorAtivo ||
              validando ||
              gerandoPreview ||
              !textoEspecificacao
                .trim()
            }
          >
            {validando
              ? "Validando..."
              : "Validar especificação"}
          </button>

          <span>
            Nenhum arquivo real será alterado.
          </span>
        </div>
      </section>

      {resultado && (
        <section
          className={`construtor-ia__resultado ${
            resultado.valida
              ? "resultado-sucesso"
              : "resultado-invalido"
          }`}
          aria-live="polite"
        >
          <div className="construtor-ia__resultado-cabecalho">
            <div>
              <span>
                Resultado da validação
              </span>

              <h2>
                {resultado.valida
                  ? "Especificação aprovada"
                  : "Especificação reprovada"}
              </h2>
            </div>

            {resultado.validadoEm && (
              <small>
                {formatarData(
                  resultado.validadoEm,
                )}
              </small>
            )}
          </div>

          {resultado.valida &&
            resumoEspecificacao && (
              <>
                <p className="construtor-ia__resultado-mensagem">
                  O módulo segue o padrão oficial
                  e pode gerar uma pré-visualização segura.
                </p>

                <div className="construtor-ia__resumo">
                  <div>
                    <span>
                      Título
                    </span>

                    <strong>
                      {resumoEspecificacao.titulo}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Nome técnico
                    </span>

                    <strong>
                      {resumoEspecificacao.nome}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Rota
                    </span>

                    <strong>
                      /{resumoEspecificacao.rota}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Modelo Prisma
                    </span>

                    <strong>
                      {resumoEspecificacao.modelo}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Tabela
                    </span>

                    <strong>
                      {resumoEspecificacao.tabela}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Campos
                    </span>

                    <strong>
                      {resumoEspecificacao.quantidadeCampos}
                    </strong>
                  </div>
                </div>

                {resultado.validadoPor && (
                  <p className="construtor-ia__validado-por">
                    Validado por{" "}
                    <strong>
                      {resultado.validadoPor.nome}
                    </strong>
                    {" — "}
                    {resultado.validadoPor.perfil}
                  </p>
                )}

                <div className="construtor-ia__acoes-preview">
                  <button
                    type="button"
                    className="botao-principal"
                    onClick={() =>
                      void gerarPreview()
                    }
                    disabled={
                      gerandoPreview
                    }
                  >
                    {gerandoPreview
                      ? "Gerando pré-visualização..."
                      : "Gerar pré-visualização"}
                  </button>

                  <span>
                    Os arquivos serão gravados somente
                    em `.ai-builder/previews`.
                  </span>
                </div>
              </>
            )}

          {!resultado.valida && (
            <div className="construtor-ia__lista-erros">
              {resultado.erros.length ===
              0 ? (
                <p>
                  A especificação foi recusada,
                  mas o backend não informou os detalhes.
                </p>
              ) : (
                resultado.erros.map(
                  (
                    erro,
                    indice,
                  ) => (
                    <article
                      key={`${erro.caminho}-${erro.codigo}-${indice}`}
                    >
                      <div>
                        <strong>
                          {erro.caminho}
                        </strong>

                        <code>
                          {erro.codigo}
                        </code>
                      </div>

                      <p>
                        {erro.mensagem}
                      </p>
                    </article>
                  ),
                )
              )}
            </div>
          )}
        </section>
      )}

      {preview && (
        <section className="construtor-ia__preview">
          <div className="construtor-ia__preview-cabecalho">
            <div>
              <span>
                Pré-visualização gerada
              </span>

              <h2>
                {preview.modulo.titulo}
              </h2>
            </div>

            <small>
              {formatarData(
                preview.criadoEm,
              )}
            </small>
          </div>

          <div className="construtor-ia__preview-dados">
            <div>
              <span>
                Identificador
              </span>

              <strong>
                {preview.id}
              </strong>
            </div>

            <div>
              <span>
                Pasta temporária
              </span>

              <strong>
                {preview.pasta}
              </strong>
            </div>

            <div>
              <span>
                Total de arquivos
              </span>

              <strong>
                {preview.totalArquivos}
              </strong>
            </div>
          </div>

          <div className="construtor-ia__arquivos">
            <div className="construtor-ia__arquivos-cabecalho">
              <h3>
                Arquivos gerados
              </h3>

              <span>
                Nenhum deles foi publicado.
              </span>
            </div>

            <div className="construtor-ia__arquivos-lista">
              {preview.arquivos.map(
                (
                  arquivo,
                ) => (
                  <article
                    key={
                      arquivo.caminho
                    }
                  >
                    <div>
                      <strong>
                        {arquivo.caminho}
                      </strong>

                      <span>
                        {formatarTamanhoArquivo(
                          arquivo.tamanhoBytes,
                        )}
                      </span>
                    </div>

                    <p>
                      Destino sugerido:{" "}
                      <code>
                        {arquivo.destinoSugerido ??
                          "Somente temporário"}
                      </code>
                    </p>
                  </article>
                ),
              )}
            </div>
          </div>

          <div className="construtor-ia__preview-alerta">
            Esta pré-visualização ainda não alterou
            o banco de dados, as rotas ou as telas do sistema.
          </div>
        </section>
      )}
      {preview && (
        <>
          <VisualizadorPreview
            preview={preview}
          />

          <PlanoPublicacao
            preview={preview}
          />
        </>
      )}
    </main>
  );
}

export default ConstrutorIA;






