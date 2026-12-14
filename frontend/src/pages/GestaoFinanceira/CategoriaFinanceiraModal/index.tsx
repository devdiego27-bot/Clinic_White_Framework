import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
  MouseEvent,
} from "react";

import {
  FiEdit2,
  FiFileText,
  FiFolder,
  FiLayers,
  FiLoader,
  FiSave,
  FiTag,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import { useAuth } from "../../../contexts/AuthContext";

import {
  atualizarCategoriaFinanceira,
  criarCategoriaFinanceira,
} from "../../../services/gestao-financeira";

import type {
  CategoriaFinanceira,
  DadosCategoriaFinanceira,
  NaturezaCategoriaFinanceira,
  TipoCategoriaFinanceira,
} from "../../../types/gestao-financeira";

import "./categoria-financeira-modal.css";

interface CategoriaFinanceiraModalProps {
  aberto: boolean;
  categoria: CategoriaFinanceira | null;
  categorias: CategoriaFinanceira[];
  aoFechar: () => void;

  aoSalva: (
    categoria: CategoriaFinanceira,
  ) => void | Promise<void>;
}

interface FormularioCategoria {
  nome: string;
  descricao: string;
  tipo: TipoCategoriaFinanceira;
  natureza: NaturezaCategoriaFinanceira;
  categoriaPaiId: string;
  areaSistema: string;
}

const formularioInicial: FormularioCategoria = {
  nome: "",
  descricao: "",
  tipo: "DESPESA",
  natureza: "VARIAVEL",
  categoriaPaiId: "",
  areaSistema: "",
};

const nomesNatureza: Record<
  NaturezaCategoriaFinanceira,
  string
> = {
  FIXA: "Despesa ou receita fixa",
  VARIAVEL: "Despesa ou receita variável",
  ESTOQUE: "Estoque e materiais",
  IMPOSTO: "Impostos e taxas",
  FOLHA: "Folha e pessoal",
  INVESTIMENTO: "Investimentos",
  OUTRA: "Outra natureza",
};

function obterMensagemErro(
  error: unknown,
) {
  const erroApi =
    error as {
      response?: {
        data?: {
          erro?: string;
        };
      };

      message?: string;
    };

  return (
    erroApi.response?.data?.erro ||
    erroApi.message ||
    "Não foi possível salvar a categoria."
  );
}

function obterIdsDescendentes(
  categoriaId: string,
  categorias: CategoriaFinanceira[],
) {
  const ids =
    new Set<string>();

  function percorrer(
    idPai: string,
  ) {
    categorias
      .filter(
        (categoria) =>
          categoria.categoriaPaiId === idPai,
      )
      .forEach(
        (categoria) => {
          if (ids.has(categoria.id)) {
            return;
          }

          ids.add(categoria.id);

          percorrer(categoria.id);
        },
      );
  }

  percorrer(categoriaId);

  return ids;
}

function CategoriaFinanceiraModal({
  aberto,
  categoria,
  categorias,
  aoFechar,
  aoSalva,
}: CategoriaFinanceiraModalProps) {
  const { areaAtiva } = useAuth();
  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioCategoria>(
      formularioInicial,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(false);

  const editando =
    Boolean(categoria);

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      if (categoria) {
        setFormulario({
          nome: categoria.nome,
          descricao: categoria.descricao ?? "",
          tipo: categoria.tipo,
          natureza: categoria.natureza,
          categoriaPaiId:
            categoria.categoriaPaiId ?? "",
          areaSistema: categoria.areaSistema || "AMBAS",
        });
      } else {
        setFormulario(
          formularioInicial,
        );
      }

      setSalvando(false);
    },
    [
      aberto,
      categoria,
    ],
  );

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      function fecharComEscape(
        event: KeyboardEvent,
      ) {
        if (
          event.key === "Escape" &&
          !salvando
        ) {
          aoFechar();
        }
      }

      window.addEventListener(
        "keydown",
        fecharComEscape,
      );

      return () => {
        window.removeEventListener(
          "keydown",
          fecharComEscape,
        );
      };
    },
    [
      aberto,
      salvando,
      aoFechar,
    ],
  );

  const categoriasPaiPermitidas =
    useMemo(
      () => {
        const idsBloqueados =
          categoria
            ? obterIdsDescendentes(
                categoria.id,
                categorias,
              )
            : new Set<string>();

        if (categoria) {
          idsBloqueados.add(
            categoria.id,
          );
        }

        return categorias
          .filter(
            (item) =>
              item.ativa &&
              item.tipo === formulario.tipo &&
              !idsBloqueados.has(item.id),
          )
          .sort(
            (categoriaA, categoriaB) =>
              categoriaA.nome.localeCompare(
                categoriaB.nome,
                "pt-BR",
              ),
          );
      },
      [
        categoria,
        categorias,
        formulario.tipo,
      ],
    );

  if (!aberto) {
    return null;
  }

  function alterarCampo(
    campo: keyof FormularioCategoria,
    valor: string,
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function alterarTipo(
    valor: string,
  ) {
    const tipo =
      valor as TipoCategoriaFinanceira;

    setFormulario(
      (estadoAtual) => {
        const categoriaPai =
          categorias.find(
            (item) =>
              item.id ===
              estadoAtual.categoriaPaiId,
          );

        return {
          ...estadoAtual,
          tipo,

          categoriaPaiId:
            categoriaPai &&
            categoriaPai.tipo === tipo
              ? estadoAtual.categoriaPaiId
              : "",
        };
      },
    );
  }

  function fecharPeloFundo(
    event: MouseEvent<HTMLDivElement>,
  ) {
    if (
      event.target === event.currentTarget &&
      !salvando
    ) {
      aoFechar();
    }
  }

  async function salvarCategoria(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const nome =
      formulario.nome.trim();

    if (nome.length < 2) {
      await Swal.fire({
        icon: "warning",
        title: "Informe o nome",
        text: "O nome da categoria precisa possuir pelo menos 2 caracteres.",
        confirmButtonColor: "#946d32",
      });

      return;
    }

    if (!formulario.areaSistema) {
      await Swal.fire({
        icon: "warning",
        title: "Selecione a área",
        text: "Escolha somente esta área ou Ambas (compartilhada). Nada é presumido.",
        confirmButtonColor: "#946d32",
      });
      return;
    }

    const dados:
      DadosCategoriaFinanceira =
      {
        nome,

        descricao:
          formulario.descricao.trim() ||
          null,

        tipo:
          formulario.tipo,

        natureza:
          formulario.natureza,

        categoriaPaiId:
          formulario.categoriaPaiId ||
          null,

        areaSistema: formulario.areaSistema,
      };

    try {
      setSalvando(true);

      const resposta =
        categoria
          ? await atualizarCategoriaFinanceira(
              categoria.id,
              dados,
            )
          : await criarCategoriaFinanceira(
              dados,
            );

      await aoSalva(
        resposta.categoria,
      );

      aoFechar();

      await Swal.fire({
        icon: "success",

        title:
          editando
            ? "Categoria atualizada"
            : "Categoria cadastrada",

        text: resposta.mensagem,
        confirmButtonColor: "#946d32",
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível salvar",
        text: obterMensagemErro(error),
        confirmButtonColor: "#946d32",
      });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="category-modal-backdrop"
      onMouseDown={
        fecharPeloFundo
      }
    >
      <section
        className="category-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-modal-title"
      >
        <header className="category-modal-header">
          <div className="category-modal-header-icon">
            {editando ? (
              <FiEdit2 />
            ) : (
              <FiLayers />
            )}
          </div>

          <div>
            <span>
              Gestão financeira
            </span>

            <h2 id="category-modal-title">
              {editando
                ? "Editar categoria"
                : "Nova categoria"}
            </h2>

            <p>
              Organize receitas e despesas por tipo,
              natureza e categoria principal.
            </p>
          </div>

          <button
            type="button"
            className="category-modal-close"
            onClick={
              aoFechar
            }
            disabled={
              salvando
            }
            aria-label="Fechar formulário"
          >
            <FiX />
          </button>
        </header>

        <form
          onSubmit={
            salvarCategoria
          }
        >
          <div className="category-modal-form">
            <label className="category-modal-field span-2">
              <span>
                Nome da categoria *
              </span>

              <div className="category-modal-icon-field">
                <FiTag />

                <input
                  type="text"
                  value={
                    formulario.nome
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "nome",
                      event.target.value,
                    )
                  }
                  maxLength={120}
                  placeholder="Ex.: Energia elétrica"
                  autoFocus
                />
              </div>
            </label>

            <label className="category-modal-field">
              <span>
                Tipo *
              </span>

              <select
                value={
                  formulario.tipo
                }
                onChange={(
                  event,
                ) =>
                  alterarTipo(
                    event.target.value,
                  )
                }
              >
                <option value="DESPESA">
                  Despesa
                </option>

                <option value="RECEITA">
                  Receita
                </option>
              </select>
            </label>

            <label className="category-modal-field">
              <span>
                Natureza *
              </span>

              <select
                value={
                  formulario.natureza
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "natureza",
                    event.target.value,
                  )
                }
              >
                {Object.entries(
                  nomesNatureza,
                ).map(
                  ([valor, nome]) => (
                    <option
                      key={valor}
                      value={valor}
                    >
                      {nome}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="category-modal-field">
              <span>
                Área
              </span>

              <select
                value={formulario.areaSistema}
                required
                onChange={(event) =>
                  alterarCampo("areaSistema", event.target.value)
                }
              >
                <option value="">Selecione a área da categoria</option>
                {areaAtiva && (
                  <option value={areaAtiva}>
                    {areaAtiva === "ODONTOLOGIA"
                      ? "Somente Odontologia"
                      : "Somente Harmonização"}
                  </option>
                )}
                <option value="AMBAS">Ambas (compartilhada)</option>
              </select>
              <small>Sem área presumida: “Ambas” só quando você escolher.</small>
            </label>

            <label className="category-modal-field span-2">
              <span>
                Categoria principal
              </span>

              <div className="category-modal-icon-field">
                <FiFolder />

                <select
                  value={
                    formulario.categoriaPaiId
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "categoriaPaiId",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Nenhuma — categoria principal
                  </option>

                  {categoriasPaiPermitidas.map(
                    (categoriaPai) => (
                      <option
                        key={categoriaPai.id}
                        value={categoriaPai.id}
                      >
                        {categoriaPai.nome}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <small>
                Use este campo para criar uma subcategoria.
              </small>
            </label>

            <label className="category-modal-field span-2">
              <span>
                Descrição
              </span>

              <div className="category-modal-textarea">
                <FiFileText />

                <textarea
                  rows={4}
                  value={
                    formulario.descricao
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "descricao",
                      event.target.value,
                    )
                  }
                  maxLength={1000}
                  placeholder="Explique quando esta categoria deve ser utilizada..."
                />
              </div>
            </label>
          </div>

          <footer className="category-modal-footer">
            <button
              type="button"
              className="category-modal-cancel"
              onClick={
                aoFechar
              }
              disabled={
                salvando
              }
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="category-modal-save"
              disabled={
                salvando
              }
            >
              {salvando ? (
                <FiLoader className="is-spinning" />
              ) : (
                <FiSave />
              )}

              {salvando
                ? "Salvando..."
                : editando
                  ? "Salvar alterações"
                  : "Cadastrar categoria"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default CategoriaFinanceiraModal;