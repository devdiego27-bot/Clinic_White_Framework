import axios from "axios";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  FiAlertTriangle,
  FiCheckCircle,
  FiChevronDown,
  FiChevronUp,
  FiLoader,
  FiPlus,
  FiSave,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import {
  buscarMedicamentosPrescritorOdontologico,
  atualizarRascunhoPrescricaoOdontologica,
  criarRascunhoPrescricaoOdontologica,
} from "../../../../../services/prescritor-odontologico";

import type {
  CriarPrescricaoOdontologicaInput,
  ItemPrescricaoOdontologicaInput,
  MedicamentoCatalogoPrescritor,
  PrescricaoOdontologica,
} from "../../../../../types/prescritor-odontologico";

import "./editor-receita-odontologica.css";

interface EditorReceitaOdontologicaProps {
  pacienteId:
    string;

  profissionalPrescritorId?: string;

  aoAlterar?: (dados: CriarPrescricaoOdontologicaInput) => void;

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

interface ItemEditorReceita {
  chave:
    string;

  medicamentoCatalogoId?:
    string | null;

  nome:
    string;

  nomeComercial:
    string;

  principioAtivo:
    string;

  apresentacao:
    string;

  concentracao:
    string;

  formaFarmaceutica:
    string;

  fabricante:
    string;

  viaAdministracao:
    string;

  posologia:
    string;

  frequencia:
    string;

  duracao:
    string;

  quantidade:
    string;

  unidade:
    string;

  instrucoes:
    string;

  observacoes:
    string;

  expandido:
    boolean;
}

function criarChaveItem() {
  return (
    Date.now().toString(36) +
    Math.random()
      .toString(36)
      .slice(2)
  );
}

function criarItemVazio():
  ItemEditorReceita {
  return {
    chave:
      criarChaveItem(),

    medicamentoCatalogoId:
      null,

    nome:
      "",

    nomeComercial:
      "",

    principioAtivo:
      "",

    apresentacao:
      "",

    concentracao:
      "",

    formaFarmaceutica:
      "",

    fabricante:
      "",

    viaAdministracao:
      "",

    posologia:
      "",

    frequencia:
      "",

    duracao:
      "",

    quantidade:
      "",

    unidade:
      "",

    instrucoes:
      "",

    observacoes:
      "",

    expandido:
      true,
  };
}

function textoOuNull(
  valor:
    string,
) {
  const texto =
    valor.trim();

  return texto ||
    null;
}

function converterItem(
  item:
    ItemEditorReceita,

  ordem:
    number,
):
  ItemPrescricaoOdontologicaInput {
  return {
    medicamentoCatalogoId:
      item.medicamentoCatalogoId ||
      null,

    tipo:
      "MEDICAMENTO",

    ordem,

    nome:
      textoOuNull(
        item.nome,
      ),

    nomeComercial:
      textoOuNull(
        item.nomeComercial,
      ),

    principioAtivo:
      textoOuNull(
        item.principioAtivo,
      ),

    apresentacao:
      textoOuNull(
        item.apresentacao,
      ),

    concentracao:
      textoOuNull(
        item.concentracao,
      ),

    formaFarmaceutica:
      textoOuNull(
        item.formaFarmaceutica,
      ),

    fabricante:
      textoOuNull(
        item.fabricante,
      ),

    viaAdministracao:
      textoOuNull(
        item.viaAdministracao,
      ),

    posologia:
      textoOuNull(
        item.posologia,
      ),

    frequencia:
      textoOuNull(
        item.frequencia,
      ),

    duracao:
      textoOuNull(
        item.duracao,
      ),

    quantidade:
      textoOuNull(
        item.quantidade,
      ),

    unidade:
      textoOuNull(
        item.unidade,
      ),

    instrucoes:
      textoOuNull(
        item.instrucoes,
      ),

    observacoes:
      textoOuNull(
        item.observacoes,
      ),
  };
}

function converterItemPersistido(
  item:
    PrescricaoOdontologica["itens"][number],
):
  ItemEditorReceita {
  return {
    chave:
      item.id ||
      criarChaveItem(),

    medicamentoCatalogoId:
      item.medicamentoCatalogoId ||
      null,

    nome:
      item.nome ||
      "",

    nomeComercial:
      item.nomeComercial ||
      "",

    principioAtivo:
      item.principioAtivo ||
      "",

    apresentacao:
      item.apresentacao ||
      "",

    concentracao:
      item.concentracao ||
      "",

    formaFarmaceutica:
      item.formaFarmaceutica ||
      "",

    fabricante:
      item.fabricante ||
      "",

    viaAdministracao:
      item.viaAdministracao ||
      "",

    posologia:
      item.posologia ||
      "",

    frequencia:
      item.frequencia ||
      "",

    duracao:
      item.duracao ||
      "",

    quantidade:
      item.quantidade ||
      "",

    unidade:
      item.unidade ||
      "",

    instrucoes:
      item.instrucoes ||
      "",

    observacoes:
      item.observacoes ||
      "",

    expandido:
      true,
  };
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
      erro.response?.data as
        | {
            erro?:
              string;

            mensagem?:
              string;
          }
        | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function EditorReceitaOdontologica({
  pacienteId,
  profissionalPrescritorId = "",
  prescricaoInicial,
  aoCancelarEdicao,
  aoAlterar,
  aoSalvar,
}: EditorReceitaOdontologicaProps) {
  const [
    titulo,
    setTitulo,
  ] =
    useState(
      "Receita odontológica",
    );

  const [
    observacoesGerais,
    setObservacoesGerais,
  ] =
    useState(
      "",
    );

  const [
    buscaMedicamento,
    setBuscaMedicamento,
  ] =
    useState(
      "",
    );

  const [
    resultados,
    setResultados,
  ] =
    useState<
      MedicamentoCatalogoPrescritor[]
    >(
      [],
    );

  const [
    itens,
    setItens,
  ] =
    useState<
      ItemEditorReceita[]
    >(
      [
        criarItemVazio(),
      ],
    );

  const [
    buscando,
    setBuscando,
  ] =
    useState(
      false,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );
  // Clique duplo ao salvar não cria dois rascunhos (varredura 14).
  const salvandoRef = useRef(false);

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

  const quantidadePreenchida =
    useMemo(
      () =>
        itens.filter(
          (
            item,
          ) =>
            Boolean(
              item.nome.trim() ||
              item
                .medicamentoCatalogoId,
            ),
        ).length,
      [
        itens,
      ],
    );

  useEffect(
    () => {
      if (
        !prescricaoInicial
      ) {
        // Sem rascunho em edição (trocar de modelo/cancelar): o
        // formulário limpa aqui, sem depender de remontar o editor
        // — salvar rascunho NÃO passa por aqui (varredura 14).
        limparFormulario();
        setErro("");
        setSucesso("");
        return;
      }

      const itensCarregados =
        [
          ...prescricaoInicial.itens,
        ]
          .sort(
            (
              itemA,
              itemB,
            ) =>
              itemA.ordem -
              itemB.ordem,
          )
          .map(
            converterItemPersistido,
          );

      setTitulo(
        prescricaoInicial.titulo ||
          "Receita odontológica",
      );

      setObservacoesGerais(
        prescricaoInicial.observacoes ||
          "",
      );

      setBuscaMedicamento(
        "",
      );

      setResultados(
        [],
      );

      setItens(
        itensCarregados.length >
        0
          ? itensCarregados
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

  useEffect(
    () => {
      const busca =
        buscaMedicamento.trim();

      if (
        busca.length <
        2
      ) {
        setResultados(
          [],
        );

        setBuscando(
          false,
        );

        setErro(
          "",
        );

        return;
      }

      const temporizador =
        window.setTimeout(
          () => {
            void carregarMedicamentos(
              busca,
              false,
            );
          },
          350,
        );

      return () => {
        window.clearTimeout(
          temporizador,
        );
      };
    },
    [
      buscaMedicamento,
      pacienteId,
    ],
  );

  function atualizarItem(
    chave:
      string,

    campo:
      keyof ItemEditorReceita,

    valor:
      string | boolean | null,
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

  function adicionarItemManual() {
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

    setSucesso(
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
        const restantes =
          itensAtuais.filter(
            (
              item,
            ) =>
              item.chave !==
              chave,
          );

        return restantes.length > 0
          ? restantes
          : [
              criarItemVazio(),
            ];
      },
    );
  }

  function selecionarMedicamento(
    medicamento:
      MedicamentoCatalogoPrescritor,
  ) {
    setItens(
      (
        itensAtuais,
      ) => {
        const indiceVazio =
          itensAtuais.findIndex(
            (
              item,
            ) =>
              !item.nome.trim() &&
              !item
                .medicamentoCatalogoId,
          );

        const novoItem:
          ItemEditorReceita = {
          chave:
            indiceVazio >= 0
              ? itensAtuais[
                  indiceVazio
                ].chave
              : criarChaveItem(),

          medicamentoCatalogoId:
            medicamento.id,

          nome:
            medicamento.nome,

          nomeComercial:
            medicamento.nomeComercial ||
            "",

          principioAtivo:
            medicamento.principioAtivo ||
            "",

          apresentacao:
            medicamento.apresentacao ||
            "",

          concentracao:
            medicamento.concentracao ||
            "",

          formaFarmaceutica:
            medicamento.formaFarmaceutica ||
            "",

          fabricante:
            medicamento.fabricante ||
            "",

          viaAdministracao:
            medicamento.viaAdministracaoPadrao ||
            "",

          posologia:
            "",

          frequencia:
            "",

          duracao:
            "",

          quantidade:
            "",

          unidade:
            "",

          instrucoes:
            "",

          observacoes:
            "",

          expandido:
            true,
        };

        if (
          indiceVazio >= 0
        ) {
          return itensAtuais.map(
            (
              item,
              indice,
            ) =>
              indice ===
              indiceVazio
                ? novoItem
                : item,
          );
        }

        return [
          ...itensAtuais,
          novoItem,
        ];
      },
    );

    setResultados(
      [],
    );

    setBuscaMedicamento(
      "",
    );

    setErro(
      "",
    );

    setSucesso(
      "",
    );
  }

  async function carregarMedicamentos(
    busca:
      string,

    limparMensagens =
      true,
  ) {
    try {
      setBuscando(
        true,
      );

      if (
        limparMensagens
      ) {
        setErro(
          "",
        );

        setSucesso(
          "",
        );
      }

      const resposta =
        await buscarMedicamentosPrescritorOdontologico(
          pacienteId,
          {
            busca:
              busca ||
              undefined,

            limite:
              50,
          },
        );

      setResultados(
        resposta.medicamentos,
      );

      if (
        resposta.medicamentos.length ===
        0
      ) {
        setErro(
          busca
            ? "Nenhum medicamento foi localizado. Use a inclusão manual."
            : "O catálogo de medicamentos está vazio.",
        );
      }
    }
    catch (
      erroPesquisa
    ) {
      console.error(
        erroPesquisa,
      );

      setResultados(
        [],
      );

      setErro(
        obterMensagemErro(
          erroPesquisa,
        ),
      );
    }
    finally {
      setBuscando(
        false,
      );
    }
  }

  async function pesquisarMedicamentos() {
    const busca =
      buscaMedicamento.trim();

    if (
      busca.length <
      2
    ) {
      setResultados(
        [],
      );

      setErro(
        busca.length > 0
          ? "Digite pelo menos dois caracteres para pesquisar."
          : "",
      );

      return;
    }

    await carregarMedicamentos(
      busca,
    );
  }
  function limparFormulario() {
    setTitulo(
      "Receita odontológica",
    );

    setObservacoesGerais(
      "",
    );

    setBuscaMedicamento(
      "",
    );

    setResultados(
      [],
    );

    setItens(
      [
        criarItemVazio(),
      ],
    );
  }

  function montarDados(): CriarPrescricaoOdontologicaInput {
    const itensValidos = itens.filter(
      (item) => Boolean(item.nome.trim() || item.medicamentoCatalogoId),
    );
    return {
      tipo: "RECEITA",
      profissionalId:
        profissionalPrescritorId || prescricaoInicial?.profissionalId || null,
      titulo: textoOuNull(titulo),
      observacoes: textoOuNull(observacoesGerais),
      itens: itensValidos.map((item, indice) =>
        converterItem(item, indice + 1),
      ),
    };
  }

  useEffect(() => {
    aoAlterar?.(montarDados());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titulo, observacoesGerais, itens, profissionalPrescritorId]);

  async function salvarRascunho() {
    const itensValidos =
      itens.filter(
        (
          item,
        ) =>
          Boolean(
            item.nome.trim() ||
            item
              .medicamentoCatalogoId,
          ),
      );

    if (
      itensValidos.length ===
      0
    ) {
      setErro(
        "Inclua pelo menos um medicamento na receita.",
      );

      return;
    }

    const itemSemNome =
      itensValidos.find(
        (
          item,
        ) =>
          !item.nome.trim(),
      );

    if (
      itemSemNome
    ) {
      setErro(
        "Todos os medicamentos precisam possuir um nome.",
      );

      return;
    }

    const itemSemPosologia =
      itensValidos.find(
        (
          item,
        ) =>
          !item.posologia.trim(),
      );

    if (
      itemSemPosologia
    ) {
      setErro(
        "Informe a posologia de todos os medicamentos.",
      );

      return;
    }

    if (salvandoRef.current) return;
    salvandoRef.current = true;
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

      const dados = montarDados();

      const resposta =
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
        "Rascunho da receita salvo com sucesso.",
      );

      // Formulário continua preenchido (varredura 14): salvar de
      // novo atualiza o mesmo rascunho pelo id que o pai guarda.

      aoSalvar?.(
        resposta.prescricao,
      );
    }
    catch (
      erroSalvamento
    ) {
      console.error(
        erroSalvamento,
      );

      setErro(
        obterMensagemErro(
          erroSalvamento,
        ),
      );
    }
    finally {
      salvandoRef.current = false;
      setSalvando(
        false,
      );
    }
  }

  return (
    <section className="editor-receita">
      <header className="editor-receita-cabecalho">
        <div>
          <span>
            Prescrição medicamentosa
          </span>

          <h3>
            Preparar nova receita
          </h3>

          <p>
            Inclua os medicamentos e registre as orientações
            que serão apresentadas ao paciente.
          </p>
        </div>

        <strong>
          {quantidadePreenchida} medicamento
          {quantidadePreenchida ===
          1
            ? ""
            : "s"}
        </strong>
      </header>

      {erro && (
        <div role="alert" className="editor-receita-mensagem editor-receita-mensagem--erro">
          <FiAlertTriangle />

          <span>
            {erro}
          </span>

          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() =>
              setErro(
                "",
              )
            }
          >
            <FiX />
          </button>
        </div>
      )}

      {sucesso && (
        <div role="status" className="editor-receita-mensagem editor-receita-mensagem--sucesso">
          <FiCheckCircle />

          <span>
            {sucesso}
          </span>

          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() =>
              setSucesso(
                "",
              )
            }
          >
            <FiX />
          </button>
        </div>
      )}

      <section className="editor-receita-identificacao">
        <label>
          <span>
            Título da receita
          </span>

          <input
            type="text"
            value={
              titulo
            }
            maxLength={
              160
            }
            onChange={(
              evento,
            ) =>
              setTitulo(
                evento.target
                  .value,
              )
            }
            placeholder="Receita odontológica"
          />
        </label>
      </section>

      <section className="editor-receita-pesquisa">
        <header>
          <div>
            <span>
              Catálogo de medicamentos
            </span>

            <strong>
              Pesquisar medicamento
            </strong>

            <p>
              Busque pelo nome, princípio ativo, apresentação
              ou nome comercial.
            </p>
          </div>

          <button
            type="button"
            className="editor-receita-botao-secundario"
            onClick={
              adicionarItemManual
            }
          >
            <FiPlus />
            Adicionar manualmente
          </button>
        </header>

        <div className="editor-receita-campo-pesquisa">
          <FiSearch />

          <input
            type="search"
            value={
              buscaMedicamento
            }
            onChange={(
              evento,
            ) =>
              setBuscaMedicamento(
                evento.target
                  .value,
              )
            }
            onKeyDown={(
              evento,
            ) => {
              if (
                evento.key ===
                "Enter"
              ) {
                evento.preventDefault();

                void pesquisarMedicamentos();
              }
            }}
            placeholder="Ex.: Amoxicilina, Dipirona, Ibuprofeno"
          />

          <button
            type="button"
            disabled={
              buscando
            }
            onClick={() =>
              void pesquisarMedicamentos()
            }
          >
            {buscando ? (
              <FiLoader className="editor-receita-girando" />
            ) : (
              <FiSearch />
            )}

            {buscando
              ? "Buscando"
              : "Pesquisar"}
          </button>
        </div>

        {resultados.length >
        0 && (
          <div className="editor-receita-resultados">
            {resultados.map(
              (
                medicamento,
              ) => (
                <button
                  key={
                    medicamento.id
                  }
                  type="button"
                  onClick={() =>
                    selecionarMedicamento(
                      medicamento,
                    )
                  }
                >
                  <div>
                    <strong>
                      {medicamento.nome}
                    </strong>

                    <span>
                      {[
                        medicamento
                          .concentracao,
                        medicamento
                          .formaFarmaceutica,
                        medicamento
                          .apresentacao,
                      ]
                        .filter(
                          Boolean,
                        )
                        .join(
                          " • ",
                        ) ||
                        "Apresentação não informada"}
                    </span>
                  </div>

                  <small>
                    {medicamento.principioAtivo ||
                      medicamento.nomeComercial ||
                      "Selecionar"}
                  </small>
                </button>
              ),
            )}
          </div>
        )}
      </section>

      <section className="editor-receita-itens">
        <header>
          <div>
            <span>
              Itens da receita
            </span>

            <strong>
              Medicamentos prescritos
            </strong>
          </div>

          <button
            type="button"
            className="editor-receita-botao-secundario"
            onClick={
              adicionarItemManual
            }
          >
            <FiPlus />
            Novo medicamento
          </button>
        </header>

        <div className="editor-receita-lista">
          {itens.map(
            (
              item,
              indice,
            ) => (
              <article
                key={
                  item.chave
                }
                className="editor-receita-item"
              >
                <header>
                  <div>
                    <span>
                      Medicamento {indice + 1}
                    </span>

                    <strong>
                      {item.nome ||
                        "Medicamento ainda não informado"}
                    </strong>

                    {item
                      .medicamentoCatalogoId && (
                      <small>
                        Selecionado do catálogo
                      </small>
                    )}
                  </div>

                  <div className="editor-receita-item-acoes">
                    <button
                      type="button"
                      aria-label={
                        item.expandido
                          ? "Recolher medicamento"
                          : "Expandir medicamento"
                      }
                      onClick={() =>
                        atualizarItem(
                          item.chave,
                          "expandido",
                          !item.expandido,
                        )
                      }
                    >
                      {item.expandido ? (
                        <FiChevronUp />
                      ) : (
                        <FiChevronDown />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Remover medicamento"
                      onClick={() =>
                        removerItem(
                          item.chave,
                        )
                      }
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </header>

                {item.expandido && (
                  <div className="editor-receita-item-corpo">
                    <div className="editor-receita-grade editor-receita-grade--medicamento">
                      <label>
                        <span>
                          Nome do medicamento *
                        </span>

                        <input
                          type="text"
                          value={
                            item.nome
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
                          placeholder="Nome do medicamento"
                        />
                      </label>

                      <label>
                        <span>
                          Nome comercial
                        </span>

                        <input
                          type="text"
                          value={
                            item.nomeComercial
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "nomeComercial",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Marca ou nome comercial"
                        />
                      </label>

                      <label>
                        <span>
                          Princípio ativo
                        </span>

                        <input
                          type="text"
                          value={
                            item.principioAtivo
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "principioAtivo",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Princípio ativo"
                        />
                      </label>

                      <label>
                        <span>
                          Concentração
                        </span>

                        <input
                          type="text"
                          value={
                            item.concentracao
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "concentracao",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: 500 mg"
                        />
                      </label>

                      <label>
                        <span>
                          Forma farmacêutica
                        </span>

                        <input
                          type="text"
                          value={
                            item.formaFarmaceutica
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "formaFarmaceutica",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: Comprimido"
                        />
                      </label>

                      <label>
                        <span>
                          Apresentação
                        </span>

                        <input
                          type="text"
                          value={
                            item.apresentacao
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "apresentacao",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: Caixa com 21 comprimidos"
                        />
                      </label>
                    </div>

                    <div className="editor-receita-divisor">
                      Orientações de uso
                    </div>

                    <div className="editor-receita-grade editor-receita-grade--uso">
                      <label>
                        <span>
                          Via de administração
                        </span>

                        <input
                          type="text"
                          value={
                            item.viaAdministracao
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "viaAdministracao",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: Via oral"
                        />
                      </label>

                      <label className="editor-receita-campo-amplo">
                        <span>
                          Posologia *
                        </span>

                        <input
                          type="text"
                          value={
                            item.posologia
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "posologia",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: Tomar 1 comprimido"
                        />
                      </label>

                      <label>
                        <span>
                          Frequência
                        </span>

                        <input
                          type="text"
                          value={
                            item.frequencia
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "frequencia",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: A cada 8 horas"
                        />
                      </label>

                      <label>
                        <span>
                          Duração
                        </span>

                        <input
                          type="text"
                          value={
                            item.duracao
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "duracao",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: Durante 7 dias"
                        />
                      </label>

                      <label>
                        <span>
                          Quantidade
                        </span>

                        <input
                          type="text"
                          value={
                            item.quantidade
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "quantidade",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: 21"
                        />
                      </label>

                      <label>
                        <span>
                          Unidade
                        </span>

                        <input
                          type="text"
                          value={
                            item.unidade
                          }
                          onChange={(
                            evento,
                          ) =>
                            atualizarItem(
                              item.chave,
                              "unidade",
                              evento.target
                                .value,
                            )
                          }
                          placeholder="Ex.: comprimidos"
                        />
                      </label>

                      <label className="editor-receita-campo-linha">
                        <span>
                          Instruções adicionais
                        </span>

                        <textarea
                          value={
                            item.instrucoes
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
                          placeholder="Ex.: Tomar após as refeições."
                        />
                      </label>

                      <label className="editor-receita-campo-linha">
                        <span>
                          Observações do medicamento
                        </span>

                        <textarea
                          value={
                            item.observacoes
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
                          placeholder="Informações complementares."
                        />
                      </label>
                    </div>
                  </div>
                )}
              </article>
            ),
          )}
        </div>
      </section>

      <section className="editor-receita-observacoes">
        <label>
          <span>
            Observações gerais da receita
          </span>

          <textarea
            value={
              observacoesGerais
            }
            onChange={(
              evento,
            ) =>
              setObservacoesGerais(
                evento.target
                  .value,
              )
            }
            placeholder="Orientações gerais ou observações clínicas."
          />
        </label>
      </section>

      <section
        className="editor-receita-observacoes"
        aria-label="Prévia da receita"
      >
        <strong>Prévia da prescrição (antes de salvar/emitir)</strong>
        {itens.filter((item) => item.nome.trim()).length === 0 ? (
          <p>
            Nenhum medicamento preenchido ainda — o texto da prescrição
            aparecerá aqui conforme você digitar.
          </p>
        ) : (
          <ol>
            {itens
              .filter((item) => item.nome.trim())
              .map((item) => (
                <li key={item.chave}>
                  <strong>
                    {[item.nome, item.concentracao, item.apresentacao]
                      .filter((parte) => parte.trim())
                      .join(" — ")}
                  </strong>
                  {item.quantidade.trim() && (
                    <> — {item.quantidade} {item.unidade}</>
                  )}
                  {item.posologia.trim() && <div>{item.posologia}</div>}
                  {[item.viaAdministracao, item.frequencia, item.duracao]
                    .filter((parte) => parte.trim())
                    .join(" · ") && (
                    <div>
                      {[item.viaAdministracao, item.frequencia, item.duracao]
                        .filter((parte) => parte.trim())
                        .join(" · ")}
                    </div>
                  )}
                  {item.instrucoes.trim() && <div>{item.instrucoes}</div>}
                  {item.observacoes.trim() && <div>{item.observacoes}</div>}
                </li>
              ))}
          </ol>
        )}
        {observacoesGerais.trim() && (
          <p>
            <strong>Observações gerais:</strong> {observacoesGerais}
          </p>
        )}
      </section>

      <footer className="editor-receita-rodape">
        <div>
          <strong>
            {prescricaoInicial
              ? "Atualizar rascunho"
              : "Salvar como rascunho"}
          </strong>

          <span>
            {prescricaoInicial
              ? "As alterações serão salvas neste mesmo rascunho."
              : "O documento ainda não será emitido nem assinado."}
          </span>
        </div>

        {prescricaoInicial &&
          aoCancelarEdicao && (
            <button
              type="button"
              className="editor-receita-cancelar-edicao"
              disabled={
                salvando
              }
              onClick={() => {
                limparFormulario();

                aoCancelarEdicao();
              }}
            >
              <FiX />
              Cancelar edição
            </button>
          )}

        <button
          type="button"
          disabled={
            salvando
          }
          onClick={() =>
            void salvarRascunho()
          }
        >
          {salvando ? (
            <FiLoader className="editor-receita-girando" />
          ) : (
            <FiSave />
          )}

          {salvando
            ? "Salvando"
            : prescricaoInicial
              ? "Atualizar rascunho"
              : "Salvar rascunho"}
        </button>
      </footer>
    </section>
  );
}

export default EditorReceitaOdontologica;