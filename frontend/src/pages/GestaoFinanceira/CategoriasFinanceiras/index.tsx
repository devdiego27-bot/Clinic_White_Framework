import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  FiAlertCircle,
  FiCheckCircle,
  FiEdit2,
  FiFolder,
  FiLayers,
  FiLoader,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTag,
  FiTrash2,
  FiXCircle,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  alterarStatusCategoriaFinanceira,
  excluirCategoriaFinanceira,
  listarCategoriasFinanceiras,
} from "../../../services/gestao-financeira";

import type {
  CategoriaFinanceira,
  NaturezaCategoriaFinanceira,
  TipoCategoriaFinanceira,
} from "../../../types/gestao-financeira";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import CategoriaFinanceiraModal from "../CategoriaFinanceiraModal";

import "./categorias-financeiras.css";

interface CategoriasFinanceirasProps {
  aoAlterar?: () => void | Promise<void>;
}

interface FiltrosCategorias {
  busca: string;
  tipo: string;
  natureza: string;
  status: string;
  nivel: string;
}

const filtrosIniciais: FiltrosCategorias = {
  busca: "",
  tipo: "",
  natureza: "",
  status: "",
  nivel: "",
};

const nomesTipo: Record<
  TipoCategoriaFinanceira,
  string
> = {
  DESPESA: "Despesa",
  RECEITA: "Receita",
};

const nomesNatureza: Record<
  NaturezaCategoriaFinanceira,
  string
> = {
  FIXA: "Fixa",
  VARIAVEL: "Variável",
  ESTOQUE: "Estoque",
  IMPOSTO: "Imposto",
  FOLHA: "Folha",
  INVESTIMENTO: "Investimento",
  OUTRA: "Outra",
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
    "Não foi possível concluir a operação."
  );
}

function obterQuantidadeSubcategorias(
  categoria: CategoriaFinanceira,
) {
  return (
    categoria._count?.subcategorias ??
    categoria.quantidadeSubcategorias ??
    categoria.totalSubcategorias ??
    categoria.subcategorias?.length ??
    0
  );
}

function obterQuantidadeContas(
  categoria: CategoriaFinanceira,
) {
  return (
    categoria._count?.contasPagar ??
    categoria.quantidadeContasPagar ??
    categoria.totalContasPagar ??
    0
  );
}

function CategoriasFinanceiras({
  aoAlterar,
}: CategoriasFinanceirasProps) {
  const {
    usuario,
  } =
    useAuth();

  const [
    categorias,
    setCategorias,
  ] =
    useState<CategoriaFinanceira[]>([]);

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosCategorias>(
      filtrosIniciais,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    erro,
    setErro,
  ] =
    useState<string | null>(null);

  const [
    modalAberto,
    setModalAberto,
  ] =
    useState(false);

  const [
    categoriaEmEdicao,
    setCategoriaEmEdicao,
  ] =
    useState<CategoriaFinanceira | null>(
      null,
    );

  const [
    alterandoStatusId,
    setAlterandoStatusId,
  ] =
    useState<string | null>(null);

  const [
    excluindoId,
    setExcluindoId,
  ] =
    useState<string | null>(null);

  const carregarCategorias =
    useCallback(
      async () => {
        try {
          setCarregando(true);
          setErro(null);

          const resposta =
            await listarCategoriasFinanceiras();

          setCategorias(
            resposta.categorias,
          );
        } catch (error) {
          setErro(
            obterMensagemErro(error),
          );
        } finally {
          setCarregando(false);
        }
      },
      [],
    );

  useEffect(
    () => {
      void carregarCategorias();
    },
    [
      carregarCategorias,
    ],
  );

  const mapaCategorias =
    useMemo(
      () =>
        new Map(
          categorias.map(
            (categoria) => [
              categoria.id,
              categoria,
            ],
          ),
        ),
      [
        categorias,
      ],
    );

  const categoriasFiltradas =
    useMemo(
      () => {
        const busca =
          filtros.busca
            .trim()
            .toLocaleLowerCase(
              "pt-BR",
            );

        return categorias
          .filter(
            (categoria) => {
              const categoriaPai =
                categoria.categoriaPai ??
                (
                  categoria.categoriaPaiId
                    ? mapaCategorias.get(
                        categoria.categoriaPaiId,
                      )
                    : null
                );

              const correspondeBusca =
                !busca ||
                categoria.nome
                  .toLocaleLowerCase("pt-BR")
                  .includes(busca) ||
                (
                  categoria.descricao ?? ""
                )
                  .toLocaleLowerCase("pt-BR")
                  .includes(busca) ||
                (
                  categoriaPai?.nome ?? ""
                )
                  .toLocaleLowerCase("pt-BR")
                  .includes(busca);

              const correspondeTipo =
                !filtros.tipo ||
                categoria.tipo === filtros.tipo;

              const correspondeNatureza =
                !filtros.natureza ||
                categoria.natureza ===
                  filtros.natureza;

              const correspondeStatus =
                !filtros.status ||
                (
                  filtros.status === "ATIVA"
                    ? categoria.ativa
                    : !categoria.ativa
                );

              const correspondeNivel =
                !filtros.nivel ||
                (
                  filtros.nivel === "PRINCIPAL"
                    ? !categoria.categoriaPaiId
                    : Boolean(categoria.categoriaPaiId)
                );

              return (
                correspondeBusca &&
                correspondeTipo &&
                correspondeNatureza &&
                correspondeStatus &&
                correspondeNivel
              );
            },
          )
          .sort(
            (categoriaA, categoriaB) => {
              if (
                categoriaA.tipo !==
                categoriaB.tipo
              ) {
                return categoriaA.tipo.localeCompare(
                  categoriaB.tipo,
                );
              }

              return categoriaA.nome.localeCompare(
                categoriaB.nome,
                "pt-BR",
              );
            },
          );
      },
      [
        categorias,
        filtros,
        mapaCategorias,
      ],
    );

  const resumo =
    useMemo(
      () => ({
        total: categorias.length,

        ativas: categorias.filter(
          (categoria) => categoria.ativa,
        ).length,

        inativas: categorias.filter(
          (categoria) => !categoria.ativa,
        ).length,

        principais: categorias.filter(
          (categoria) => !categoria.categoriaPaiId,
        ).length,

        subcategorias: categorias.filter(
          (categoria) =>
            Boolean(categoria.categoriaPaiId),
        ).length,
      }),
      [
        categorias,
      ],
    );

  function alterarFiltro(
    campo: keyof FiltrosCategorias,
    valor: string,
  ) {
    setFiltros(
      (estadoAtual) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function abrirNovaCategoria() {
    setCategoriaEmEdicao(null);
    setModalAberto(true);
  }

  function abrirEdicao(
    categoria: CategoriaFinanceira,
  ) {
    setCategoriaEmEdicao(categoria);
    setModalAberto(true);
  }

  async function atualizarDepoisDeSalvar() {
    await carregarCategorias();

    if (aoAlterar) {
      await aoAlterar();
    }
  }

  async function alternarStatus(
    categoria: CategoriaFinanceira,
  ) {
    const novoStatus =
      !categoria.ativa;

    const confirmacao =
      await Swal.fire({
        icon: "question",

        title:
          novoStatus
            ? "Ativar categoria?"
            : "Inativar categoria?",

        text:
          novoStatus
            ? `A categoria “${categoria.nome}” voltará a aparecer nos cadastros.`
            : `A categoria “${categoria.nome}” deixará de aparecer em novos cadastros.`,

        showCancelButton: true,

        confirmButtonText:
          novoStatus
            ? "Ativar"
            : "Inativar",

        cancelButtonText: "Cancelar",

        confirmButtonColor:
          novoStatus
            ? "#397650"
            : "#a06d2c",

        cancelButtonColor: "#777067",

        reverseButtons: true,
      });

    if (!confirmacao.isConfirmed) {
      return;
    }

    try {
      setAlterandoStatusId(
        categoria.id,
      );

      const resposta =
        await alterarStatusCategoriaFinanceira(
          categoria.id,
          novoStatus,
        );

      setCategorias(
        (categoriasAtuais) =>
          categoriasAtuais.map(
            (item) =>
              item.id === categoria.id
                ? {
                    ...item,
                    ...resposta.categoria,
                    ativa: novoStatus,
                  }
                : item,
          ),
      );

      if (aoAlterar) {
        await aoAlterar();
      }

      await Swal.fire({
        icon: "success",
        title:
          novoStatus
            ? "Categoria ativada"
            : "Categoria inativada",
        text: resposta.mensagem,
        confirmButtonColor: "#946d32",
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível alterar",
        text: obterMensagemErro(error),
        confirmButtonColor: "#946d32",
      });
    } finally {
      setAlterandoStatusId(null);
    }
  }

  async function excluirCategoria(
    categoria: CategoriaFinanceira,
  ) {
    const quantidadeSubcategorias =
      obterQuantidadeSubcategorias(
        categoria,
      );

    const quantidadeContas =
      obterQuantidadeContas(
        categoria,
      );

    const confirmacao =
      await Swal.fire({
        icon: "warning",
        title: "Excluir categoria?",

        html: `
          <div style="line-height:1.6">
            A categoria
            <strong>${categoria.nome}</strong>
            será excluída permanentemente.
            <br><br>
            Contas vinculadas:
            <strong>${quantidadeContas}</strong>
            <br>
            Subcategorias:
            <strong>${quantidadeSubcategorias}</strong>
          </div>
        `,

        showCancelButton: true,
        confirmButtonText: "Excluir categoria",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#a13e3e",
        cancelButtonColor: "#777067",
        reverseButtons: true,
      });

    if (!confirmacao.isConfirmed) {
      return;
    }

    try {
      setExcluindoId(
        categoria.id,
      );

      await excluirCategoriaFinanceira(
        categoria.id,
      );

      setCategorias(
        (categoriasAtuais) =>
          categoriasAtuais.filter(
            (item) =>
              item.id !== categoria.id,
          ),
      );

      if (aoAlterar) {
        await aoAlterar();
      }

      await Swal.fire({
        icon: "success",
        title: "Categoria excluída",
        text: "A categoria foi excluída com sucesso.",
        confirmButtonColor: "#946d32",
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível excluir",
        text: obterMensagemErro(error),
        confirmButtonColor: "#946d32",
      });
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <>
      <section className="financial-content-card categories-card">
        <header className="financial-content-header">
          <div>
            <span className="financial-eyebrow">
              Organização financeira
            </span>

            <h2>
              Categorias financeiras
            </h2>

            <p>
              Cadastre, organize e controle as categorias
              utilizadas nas receitas e despesas.
            </p>
          </div>

          <div className="categories-header-actions">
            <button
              type="button"
              className="categories-refresh-button"
              onClick={() =>
                void carregarCategorias()
              }
              disabled={
                carregando
              }
            >
              <FiRefreshCw
                className={
                  carregando
                    ? "is-spinning"
                    : ""
                }
              />

              Atualizar
            </button>

            <button
              type="button"
              className="financial-primary-button"
              onClick={
                abrirNovaCategoria
              }
            >
              <FiPlus />

              Nova categoria
            </button>
          </div>
        </header>

        <section className="categories-summary-grid">
          <article>
            <FiLayers />

            <div>
              <span>
                Total
              </span>

              <strong>
                {resumo.total}
              </strong>
            </div>
          </article>

          <article className="active">
            <FiCheckCircle />

            <div>
              <span>
                Ativas
              </span>

              <strong>
                {resumo.ativas}
              </strong>
            </div>
          </article>

          <article className="inactive">
            <FiXCircle />

            <div>
              <span>
                Inativas
              </span>

              <strong>
                {resumo.inativas}
              </strong>
            </div>
          </article>

          <article>
            <FiFolder />

            <div>
              <span>
                Principais
              </span>

              <strong>
                {resumo.principais}
              </strong>
            </div>
          </article>

          <article>
            <FiTag />

            <div>
              <span>
                Subcategorias
              </span>

              <strong>
                {resumo.subcategorias}
              </strong>
            </div>
          </article>
        </section>

        <div className="categories-filters">
          <div className="categories-search">
            <FiSearch />

            <input
              type="text"
              value={
                filtros.busca
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "busca",
                  event.target.value,
                )
              }
              placeholder="Pesquisar nome, descrição ou categoria principal"
            />
          </div>

          <label>
            <span>
              Tipo
            </span>

            <select
              value={
                filtros.tipo
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "tipo",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              <option value="DESPESA">
                Despesa
              </option>

              <option value="RECEITA">
                Receita
              </option>
            </select>
          </label>

          <label>
            <span>
              Natureza
            </span>

            <select
              value={
                filtros.natureza
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "natureza",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todas
              </option>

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

          <label>
            <span>
              Status
            </span>

            <select
              value={
                filtros.status
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "status",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              <option value="ATIVA">
                Ativa
              </option>

              <option value="INATIVA">
                Inativa
              </option>
            </select>
          </label>

          <label>
            <span>
              Nível
            </span>

            <select
              value={
                filtros.nivel
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "nivel",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              <option value="PRINCIPAL">
                Principal
              </option>

              <option value="SUBCATEGORIA">
                Subcategoria
              </option>
            </select>
          </label>

          <button
            type="button"
            className="categories-clear-filters"
            onClick={() =>
              setFiltros(
                filtrosIniciais,
              )
            }
            disabled={
              Object.values(
                filtros,
              ).every(
                (valor) => !valor,
              )
            }
          >
            Limpar
          </button>
        </div>

        {erro && (
          <div className="categories-error">
            <FiAlertCircle />

            <span>
              {erro}
            </span>

            <button
              type="button"
              onClick={() =>
                void carregarCategorias()
              }
            >
              Tentar novamente
            </button>
          </div>
        )}

        {carregando &&
        categorias.length === 0 ? (
          <div className="categories-loading">
            <FiLoader />

            <span>
              Carregando categorias...
            </span>
          </div>
        ) : categoriasFiltradas.length === 0 ? (
          <div className="financial-empty-state">
            <div className="financial-empty-icon">
              <FiLayers />
            </div>

            <strong>
              Nenhuma categoria encontrada
            </strong>

            <p>
              Não existem categorias correspondentes
              aos filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="categories-table-wrapper">
            <table className="categories-table">
              <thead>
                <tr>
                  <th>
                    Categoria
                  </th>

                  <th>
                    Tipo
                  </th>

                  <th>
                    Natureza
                  </th>

                  <th>
                    Categoria principal
                  </th>

                  <th>
                    Vínculos
                  </th>

                  <th>
                    Status
                  </th>

                  <th>
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody>
                {categoriasFiltradas.map(
                  (categoria) => {
                    const categoriaPai =
                      categoria.categoriaPai ??
                      (
                        categoria.categoriaPaiId
                          ? mapaCategorias.get(
                              categoria.categoriaPaiId,
                            )
                          : null
                      );

                    const quantidadeSubcategorias =
                      obterQuantidadeSubcategorias(
                        categoria,
                      );

                    const quantidadeContas =
                      obterQuantidadeContas(
                        categoria,
                      );

                    return (
                      <tr key={categoria.id}>
                        <td>
                          <div className="categories-name-cell">
                            <div
                              className={
                                categoria.categoriaPaiId
                                  ? "categories-level-icon child"
                                  : "categories-level-icon"
                              }
                            >
                              {categoria.categoriaPaiId ? (
                                <FiTag />
                              ) : (
                                <FiFolder />
                              )}
                            </div>

                            <div>
                              <strong>
                                {categoria.nome}
                              </strong>

                              <span>
                                {categoria.descricao ||
                                  "Sem descrição"}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`categories-type ${categoria.tipo.toLowerCase()}`}
                          >
                            {
                              nomesTipo[
                                categoria.tipo
                              ]
                            }
                          </span>
                        </td>

                        <td>
                          <span className="categories-nature">
                            {
                              nomesNatureza[
                                categoria.natureza
                              ]
                            }
                          </span>
                        </td>

                        <td>
                          {categoriaPai ? (
                            <div className="categories-parent">
                              <FiFolder />

                              <span>
                                {categoriaPai.nome}
                              </span>
                            </div>
                          ) : (
                            <span className="categories-main-label">
                              Categoria principal
                            </span>
                          )}
                        </td>

                        <td>
                          <div className="categories-links">
                            <span>
                              <strong>
                                {quantidadeContas}
                              </strong>

                              contas
                            </span>

                            <span>
                              <strong>
                                {quantidadeSubcategorias}
                              </strong>

                              subcategorias
                            </span>
                          </div>
                        </td>

                        <td>
                          <span
                            className={
                              categoria.ativa
                                ? "categories-status active"
                                : "categories-status inactive"
                            }
                          >
                            {categoria.ativa
                              ? "Ativa"
                              : "Inativa"}
                          </span>
                        </td>

                        <td>
                          <div className="categories-actions">
                            <button
                              type="button"
                              className="edit"
                              onClick={() =>
                                abrirEdicao(
                                  categoria,
                                )
                              }
                              title="Editar categoria"
                            >
                              <FiEdit2 />
                            </button>

                            <button
                              type="button"
                              className={
                                categoria.ativa
                                  ? "deactivate"
                                  : "activate"
                              }
                              onClick={() =>
                                void alternarStatus(
                                  categoria,
                                )
                              }
                              disabled={
                                alterandoStatusId ===
                                categoria.id
                              }
                              title={
                                categoria.ativa
                                  ? "Inativar categoria"
                                  : "Ativar categoria"
                              }
                            >
                              {alterandoStatusId ===
                              categoria.id ? (
                                <FiLoader className="is-spinning" />
                              ) : categoria.ativa ? (
                                <FiXCircle />
                              ) : (
                                <FiCheckCircle />
                              )}
                            </button>

                            {usuario?.perfil === "ADMIN" && (
                              <button
                                type="button"
                                className="delete"
                                onClick={() =>
                                  void excluirCategoria(
                                    categoria,
                                  )
                                }
                                disabled={
                                  excluindoId ===
                                  categoria.id
                                }
                                title="Excluir categoria"
                              >
                                {excluindoId ===
                                categoria.id ? (
                                  <FiLoader className="is-spinning" />
                                ) : (
                                  <FiTrash2 />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  },
                )}
              </tbody>
            </table>
          </div>
        )}

        <footer className="categories-footer">
          <span>
            <strong>
              {categoriasFiltradas.length}
            </strong>

            {categoriasFiltradas.length === 1
              ? " categoria exibida"
              : " categorias exibidas"}
          </span>
        </footer>
      </section>

      <CategoriaFinanceiraModal
        aberto={
          modalAberto
        }
        categoria={
          categoriaEmEdicao
        }
        categorias={
          categorias
        }
        aoFechar={() => {
          setModalAberto(false);
          setCategoriaEmEdicao(null);
        }}
        aoSalva={
          atualizarDepoisDeSalvar
        }
      />
    </>
  );
}

export default CategoriasFinanceiras;