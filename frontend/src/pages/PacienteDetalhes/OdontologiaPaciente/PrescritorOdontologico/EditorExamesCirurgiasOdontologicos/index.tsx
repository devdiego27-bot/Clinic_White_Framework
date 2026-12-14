import axios from "axios";

import {
  useEffect,
  useState,
} from "react";

import {
  FiActivity,
  FiCheckCircle,
  FiEdit3,
  FiPlus,
  FiSave,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import {
  atualizarRascunhoPrescricaoOdontologica,
  criarRascunhoPrescricaoOdontologica,
} from "../../../../../services/prescritor-odontologico";

import type {
  CriarPrescricaoOdontologicaInput,
  PrescricaoOdontologica,
} from "../../../../../types/prescritor-odontologico";

import "./editor-exames-cirurgias-odontologicos.css";

type TipoSolicitacaoItem =
  | "EXAME"
  | "CIRURGIA";

interface ItemSolicitacaoFormulario {
  chave:
    string;

  tipo:
    TipoSolicitacaoItem;

  nome:
    string;

  instrucoes:
    string;

  observacoes:
    string;
}

interface EditorExamesCirurgiasOdontologicosProps {
  pacienteId:
    string;

  prescricaoInicial?:
    PrescricaoOdontologica |
    null;

  aoCancelarEdicao?:
    () => void;

  aoSalvar?:
    (
      prescricao:
        PrescricaoOdontologica,
    ) => void;
}

function criarChaveLocal() {
  return [
    Date.now(),
    Math.random()
      .toString(
        16,
      )
      .slice(
        2,
      ),
  ].join(
    "-",
  );
}

function criarItemVazio(
  tipo:
    TipoSolicitacaoItem =
      "EXAME",
): ItemSolicitacaoFormulario {
  return {
    chave:
      criarChaveLocal(),

    tipo,

    nome:
      "",

    instrucoes:
      "",

    observacoes:
      "",
  };
}

function textoInicial(
  valor:
    string |
    null |
    undefined,
) {
  return String(
    valor ??
    "",
  );
}

function obterMensagemErro(
  erro:
    unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const dados =
      erro.response
        ?.data as
      | {
          erro?: string;
          mensagem?: string;
        }
      | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message ||
      "Não foi possível salvar a solicitação clínica."
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível salvar a solicitação clínica.";
}

export default function EditorExamesCirurgiasOdontologicos({
  pacienteId,
  prescricaoInicial =
    null,
  aoCancelarEdicao,
  aoSalvar,
}: EditorExamesCirurgiasOdontologicosProps) {
  const [
    titulo,
    setTitulo,
  ] =
    useState(
      "",
    );

  const [
    orientacoesGerais,
    setOrientacoesGerais,
  ] =
    useState(
      "",
    );

  const [
    observacoesGerais,
    setObservacoesGerais,
  ] =
    useState(
      "",
    );

  const [
    itens,
    setItens,
  ] =
    useState<
      ItemSolicitacaoFormulario[]
    >(
      [
        criarItemVazio(),
      ],
    );

  const [
    salvando,
    setSalvando,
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
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );

  const editando =
    prescricaoInicial
      ?.status ===
        "RASCUNHO" &&
    prescricaoInicial
      ?.tipo ===
        "EXAME_CIRURGIA";

  useEffect(
    () => {
      const itensIniciais =
        prescricaoInicial
          ?.itens
          ?.filter(
            (
              item,
            ) =>
              item.tipo ===
                "EXAME" ||
              item.tipo ===
                "CIRURGIA",
          )
          .map(
            (
              item,
            ): ItemSolicitacaoFormulario => ({
              chave:
                item.id ||
                criarChaveLocal(),

              tipo:
                item.tipo ===
                  "CIRURGIA"
                  ? "CIRURGIA"
                  : "EXAME",

              nome:
                textoInicial(
                  item.nome,
                ),

              instrucoes:
                textoInicial(
                  item.instrucoes,
                ),

              observacoes:
                textoInicial(
                  item.observacoes,
                ),
            }),
          ) ??
        [];

      setTitulo(
        textoInicial(
          prescricaoInicial
            ?.titulo,
        ),
      );

      setOrientacoesGerais(
        textoInicial(
          prescricaoInicial
            ?.conteudoLivre,
        ),
      );

      setObservacoesGerais(
        textoInicial(
          prescricaoInicial
            ?.observacoes,
        ),
      );

      setItens(
        itensIniciais.length >
          0
          ? itensIniciais
          : [
              criarItemVazio(),
            ],
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );
    },
    [
      prescricaoInicial,
    ],
  );

  function adicionarItem() {
    setItens(
      (
        itensAtuais,
      ) => [
        ...itensAtuais,
        criarItemVazio(),
      ],
    );

    setErro(
      "",
    );
  }

  function removerItem(
    chave:
      string,
  ) {
    setItens(
      (
        itensAtuais,
      ) => {
        if (
          itensAtuais.length ===
          1
        ) {
          return itensAtuais;
        }

        return itensAtuais.filter(
          (
            item,
          ) =>
            item.chave !==
            chave,
        );
      },
    );
  }

  function atualizarItem<
    Campo extends
      keyof Omit<
        ItemSolicitacaoFormulario,
        "chave"
      >,
  >(
    chave:
      string,
    campo:
      Campo,
    valor:
      ItemSolicitacaoFormulario[Campo],
  ) {
    setItens(
      (
        itensAtuais,
      ) =>
        itensAtuais.map(
          (
            item,
          ) =>
            item.chave ===
              chave
              ? {
                  ...item,
                  [campo]:
                    valor,
                }
              : item,
        ),
    );
  }

  async function salvarSolicitacao() {
    if (
      itens.length ===
      0
    ) {
      setErro(
        "Adicione pelo menos um exame ou procedimento cirúrgico.",
      );

      return;
    }

    const itemSemNome =
      itens.findIndex(
        (
          item,
        ) =>
          !item.nome
            .trim(),
      );

    if (
      itemSemNome >=
      0
    ) {
      setErro(
        `Informe o nome do item ${
          itemSemNome +
          1
        }.`,
      );

      return;
    }

    const possuiExame =
      itens.some(
        (
          item,
        ) =>
          item.tipo ===
          "EXAME",
      );

    const possuiCirurgia =
      itens.some(
        (
          item,
        ) =>
          item.tipo ===
          "CIRURGIA",
      );

    const tituloPadrao =
      possuiExame &&
      possuiCirurgia
        ? "Solicitação de exames e cirurgias"
        : possuiCirurgia
          ? "Solicitação de procedimento cirúrgico"
          : "Solicitação de exames";

    const dados:
      CriarPrescricaoOdontologicaInput =
      {
        tipo:
          "EXAME_CIRURGIA",

        titulo:
          titulo.trim() ||
          tituloPadrao,

        conteudoLivre:
          orientacoesGerais
            .trim() ||
          null,

        observacoes:
          observacoesGerais
            .trim() ||
          null,

        itens:
          itens.map(
            (
              item,
              indice,
            ) => ({
              tipo:
                item.tipo,

              ordem:
                indice,

              nome:
                item.nome
                  .trim(),

              instrucoes:
                item.instrucoes
                  .trim() ||
                null,

              observacoes:
                item.observacoes
                  .trim() ||
                null,
            }),
          ),
      };

    try {
      setSalvando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resposta =
        editando &&
        prescricaoInicial
          ? await atualizarRascunhoPrescricaoOdontologica(
              pacienteId,
              prescricaoInicial.id,
              dados,
            )
          : await criarRascunhoPrescricaoOdontologica(
              pacienteId,
              dados,
            );

      setSucesso(
        resposta.mensagem ||
        (
          editando
            ? "Solicitação clínica atualizada com sucesso."
            : "Solicitação salva como rascunho com sucesso."
        ),
      );

      aoSalvar?.(
        resposta.prescricao,
      );
    }
    catch (
      erroSalvar
    ) {
      console.error(
        erroSalvar,
      );

      setErro(
        obterMensagemErro(
          erroSalvar,
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  return (
    <section className="editor-exames-cirurgias-odontologicos">
      <header className="editor-exames-cirurgias-cabecalho">
        <div className="editor-exames-cirurgias-icone">
          {editando ? (
            <FiEdit3 />
          ) : (
            <FiActivity />
          )}
        </div>

        <div>
          <span>
            Solicitação clínica
          </span>

          <h3>
            {editando
              ? "Editar Exames e Cirurgias"
              : "Cadastrar Exames e Cirurgias"}
          </h3>

          <p>
            Registre exames complementares, procedimentos cirúrgicos, indicações e orientações.
          </p>
        </div>
      </header>

      {erro && (
        <div role="alert" className="editor-exames-cirurgias-mensagem editor-exames-cirurgias-mensagem--erro">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="editor-exames-cirurgias-mensagem editor-exames-cirurgias-mensagem--sucesso">
          <FiCheckCircle />

          {sucesso}
        </div>
      )}

      <div className="editor-exames-cirurgias-grid">
        <label className="editor-exames-cirurgias-campo editor-exames-cirurgias-campo--amplo">
          <span>
            Título do documento
          </span>

          <input
            type="text"
            value={
              titulo
            }
            maxLength={
              200
            }
            placeholder="Ex.: Solicitação de exames pré-operatórios"
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setTitulo(
                evento.target
                  .value,
              )
            }
          />
        </label>
      </div>

      <section className="editor-exames-cirurgias-itens">
        <header className="editor-exames-cirurgias-itens-cabecalho">
          <div>
            <span>
              Itens da solicitação
            </span>

            <strong>
              Exames e procedimentos
            </strong>

            <p>
              Adicione todos os itens que deverão constar no documento.
            </p>
          </div>

          <button
            type="button"
            className="editor-exames-cirurgias-adicionar"
            disabled={
              salvando
            }
            onClick={
              adicionarItem
            }
          >
            <FiPlus />

            Adicionar item
          </button>
        </header>

        <div className="editor-exames-cirurgias-lista">
          {itens.map(
            (
              item,
              indice,
            ) => (
              <article
                key={
                  item.chave
                }
                className="editor-exames-cirurgias-item"
              >
                <header className="editor-exames-cirurgias-item-cabecalho">
                  <div>
                    <span>
                      Item{" "}
                      {indice +
                        1}
                    </span>

                    <strong>
                      {item.tipo ===
                      "CIRURGIA"
                        ? "Procedimento cirúrgico"
                        : "Exame"}
                    </strong>
                  </div>

                  <button
                    type="button"
                    title="Remover item"
                    aria-label={`Remover item ${
                      indice +
                      1
                    }`}
                    disabled={
                      salvando ||
                      itens.length ===
                        1
                    }
                    onClick={() =>
                      removerItem(
                        item.chave,
                      )
                    }
                  >
                    <FiTrash2 />
                  </button>
                </header>

                <div className="editor-exames-cirurgias-item-grid">
                  <label className="editor-exames-cirurgias-campo">
                    <span>
                      Tipo *
                    </span>

                    <select
                      value={
                        item.tipo
                      }
                      disabled={
                        salvando
                      }
                      onChange={(
                        evento,
                      ) =>
                        atualizarItem(
                          item.chave,
                          "tipo",
                          evento.target
                            .value as
                            TipoSolicitacaoItem,
                        )
                      }
                    >
                      <option value="EXAME">
                        Exame
                      </option>

                      <option value="CIRURGIA">
                        Procedimento cirúrgico
                      </option>
                    </select>
                  </label>

                  <label className="editor-exames-cirurgias-campo">
                    <span>
                      Nome do exame ou procedimento *
                    </span>

                    <input
                      type="text"
                      value={
                        item.nome
                      }
                      maxLength={
                        500
                      }
                      placeholder={
                        item.tipo ===
                        "CIRURGIA"
                          ? "Ex.: Exodontia do elemento 38"
                          : "Ex.: Radiografia panorâmica"
                      }
                      disabled={
                        salvando
                      }
                      onChange={(
                        evento,
                      ) =>
                        atualizarItem(
                          item.chave,
                          "nome",
                          evento.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="editor-exames-cirurgias-campo editor-exames-cirurgias-campo--amplo">
                    <span>
                      Indicação clínica ou instruções
                    </span>

                    <textarea
                      value={
                        item.instrucoes
                      }
                      rows={
                        3
                      }
                      placeholder="Descreva a finalidade, região de interesse ou instruções específicas."
                      disabled={
                        salvando
                      }
                      onChange={(
                        evento,
                      ) =>
                        atualizarItem(
                          item.chave,
                          "instrucoes",
                          evento.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="editor-exames-cirurgias-campo editor-exames-cirurgias-campo--amplo">
                    <span>
                      Observações do item
                    </span>

                    <textarea
                      value={
                        item.observacoes
                      }
                      rows={
                        2
                      }
                      placeholder="Inclua cuidados, prioridade ou informações complementares."
                      disabled={
                        salvando
                      }
                      onChange={(
                        evento,
                      ) =>
                        atualizarItem(
                          item.chave,
                          "observacoes",
                          evento.target
                            .value,
                        )
                      }
                    />
                  </label>
                </div>
              </article>
            ),
          )}
        </div>
      </section>

      <div className="editor-exames-cirurgias-grid">
        <label className="editor-exames-cirurgias-campo editor-exames-cirurgias-campo--amplo">
          <span>
            Orientações gerais e preparo
          </span>

          <textarea
            value={
              orientacoesGerais
            }
            rows={
              4
            }
            placeholder="Ex.: Comparecer em jejum, levar exames anteriores ou seguir preparo específico."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setOrientacoesGerais(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-exames-cirurgias-campo editor-exames-cirurgias-campo--amplo">
          <span>
            Observações clínicas gerais
          </span>

          <textarea
            value={
              observacoesGerais
            }
            rows={
              3
            }
            placeholder="Inclua informações clínicas relevantes para a solicitação."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setObservacoesGerais(
                evento.target
                  .value,
              )
            }
          />
        </label>
      </div>

      <footer className="editor-exames-cirurgias-acoes">
        {editando && (
          <button
            type="button"
            className="editor-exames-cirurgias-cancelar"
            disabled={
              salvando
            }
            onClick={
              aoCancelarEdicao
            }
          >
            <FiX />

            Cancelar edição
          </button>
        )}

        <button
          type="button"
          className="editor-exames-cirurgias-salvar"
          disabled={
            salvando
          }
          onClick={() =>
            void salvarSolicitacao()
          }
        >
          <FiSave />

          {salvando
            ? "Salvando..."
            : editando
              ? "Atualizar rascunho"
              : "Salvar como rascunho"}
        </button>
      </footer>
    </section>
  );
}