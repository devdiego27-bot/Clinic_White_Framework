import axios from "axios";

import {
  useEffect,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  FiChevronLeft,
  FiChevronRight,
  FiEdit2,
  FiPackage,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import { useAuth } from "../../contexts/AuthContext";

import {
  listarCategoriasProdutos,
} from "../../services/categorias-produtos";

import {
  listarFornecedores,
} from "../../services/fornecedores";

import {
  listarMarcasProdutos,
} from "../../services/marcas-produtos";

import {
  atualizarProduto,
  criarProduto,
  excluirProduto,
  listarProdutos,
} from "../../services/produtos";

import {
  listarUnidadesMedida,
} from "../../services/unidades-medida";

import type {
  DadosProduto,
  FiltrosProdutos,
  Produto,
} from "../../types/produtos";

import { exemplosPorArea, rotuloAreaSistema } from "../../utils/area-sistema";
import {
  escopoAreaRegistro,
  filtrarPorAreaSistema,
  rotuloEscopoArea,
} from "../../services/area-e-forma-pagamento";
import "./produtos.css";
import { confirmarInterno } from "../../utils/dialogo-interno";
import { erroDataAbsurda, formatarDataPura, validadeVencida } from "../../utils/busca-e-datas";

interface OpcaoCadastro {
  id: string;
  nome: string;
  complemento?: string;
  controlaValidade?: boolean;
  areaSistema?: string | null;
}

function rotuloOpcao(opcao: OpcaoCadastro) {
  const selo = "areaSistema" in opcao
    ? rotuloAreaSistema(opcao.areaSistema)
    : null;
  const complemento = opcao.complemento
    ? ` (${opcao.complemento})`
    : "";
  return `${opcao.nome}${complemento}${selo ? ` · ${selo}` : ""}`;
}

function semDuplicar<T extends { id: string; nome: string }>(itens: T[]): T[] {
  const vistos = new Set<string>();
  return itens
    .filter((item) => {
      if (vistos.has(item.id)) return false;
      vistos.add(item.id);
      return true;
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

interface FormularioProduto {
  nome: string;
  codigoInterno: string;

  categoriaId: string;
  marcaId: string;
  fornecedorId: string;
  unidadeMedidaId: string;

  lote: string;
  dataValidade: string;

  custoUnitario: string;
  estoqueAtual: string;
  estoqueMinimo: string;

  localizacao: string;
  controlaValidade: boolean;
  ativo: boolean;
  observacoes: string;
  areaSistema: string;
}

const formularioInicial:
  FormularioProduto = {
    nome:
      "",

    codigoInterno:
      "",

    categoriaId:
      "",

    marcaId:
      "",

    fornecedorId:
      "",

    unidadeMedidaId:
      "",

    lote:
      "",

    dataValidade:
      "",

    custoUnitario:
      "0,00",

    estoqueAtual:
      "0",

    estoqueMinimo:
      "0",

    localizacao:
      "",

    controlaValidade:
      false,

    ativo:
      true,

    observacoes:
      "",

    areaSistema:
      "",
  };

function textoOuNull(
  valor:
    string,
) {
  const texto =
    valor.trim();

  return texto ||
    null;
}

function converterNumero(
  valor:
    string,
) {
  let texto =
    valor
      .trim()
      .replace(
        /R\$/gi,
        "",
      )
      .replace(
        /\s/g,
        "",
      );

  if (
    texto.includes(
      ",",
    )
  ) {
    texto =
      texto
        .replace(
          /\./g,
          "",
        )
        .replace(
          ",",
          ".",
        );
  }

  return Number(
    texto,
  );
}

function formatarNumeroFormulario(
  valor:
    number,
  casas:
    number,
) {
  return valor.toLocaleString(
    "pt-BR",
    {
      minimumFractionDigits:
        casas,

      maximumFractionDigits:
        casas,
    },
  );
}

function formatarMoeda(
  valor:
    number,
) {
  return valor.toLocaleString(
    "pt-BR",
    {
      style:
        "currency",

      currency:
        "BRL",
    },
  );
}

function formatarQuantidade(
  valor:
    number,
) {
  return valor.toLocaleString(
    "pt-BR",
    {
      maximumFractionDigits:
        3,
    },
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
      erro.message
    );
  }

  if (
    erro instanceof
    Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function Produtos() {
  const { areaAtiva } = useAuth();
  const rotuloAreaAtiva =
    areaAtiva === "ODONTOLOGIA"
      ? "Odontologia"
      : areaAtiva === "HARMONIZACAO"
        ? "Harmonização"
        : "área ativa";
  const [
    produtos,
    setProdutos,
  ] =
    useState<Produto[]>(
      [],
    );

  const [
    categorias,
    setCategorias,
  ] =
    useState<OpcaoCadastro[]>(
      [],
    );

  const [
    marcas,
    setMarcas,
  ] =
    useState<OpcaoCadastro[]>(
      [],
    );

  const [
    fornecedores,
    setFornecedores,
  ] =
    useState<OpcaoCadastro[]>(
      [],
    );

  const [
    unidades,
    setUnidades,
  ] =
    useState<OpcaoCadastro[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioProduto>(
      formularioInicial,
    );

  const [
    produtoEmEdicao,
    setProdutoEmEdicao,
  ] =
    useState<Produto | null>(
      null,
    );

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosProdutos>({
      pagina:
        1,

      limite:
        20,

      busca:
        "",

      categoriaId:
        "",

      marcaId:
        "",

      fornecedorId:
        "",

      unidadeMedidaId:
        "",

      ativo:
        "",
    });

  const [
    filtrosAplicados,
    setFiltrosAplicados,
  ] =
    useState<FiltrosProdutos>({
      pagina:
        1,

      limite:
        20,
    });

  const [
    total,
    setTotal,
  ] =
    useState(
      0,
    );

  const [
    totalPaginas,
    setTotalPaginas,
  ] =
    useState(
      1,
    );

  // Filtro de escopo (varredura 8): distingue item só desta área de
  // compartilhado "Ambas" (ex.: anestésico na Harmonização).
  const [escopoArea, setEscopoArea] = useState<
    "TODOS" | "PROPRIA" | "AMBAS"
  >("TODOS");

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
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

  async function carregarOpcoes() {
    const [
      respostaCategorias,
      respostaMarcas,
      respostaFornecedores,
      respostaUnidades,
    ] =
      await Promise.all([
        listarCategoriasProdutos({
          limite:
            100,
          ativo:
            true,
        }),

        listarMarcasProdutos({
          limite:
            100,
          ativo:
            true,
        }),

        listarFornecedores({
          ativo:
            "true",
        }),

        listarUnidadesMedida({
          limite:
            100,
          ativo:
            true,
        }),
      ]);

    setCategorias(semDuplicar(
      respostaCategorias
        .itens
        .filter(
          (
            categoria,
          ) =>
            categoria.ativo,
        )
        .map(
          (
            categoria,
          ) => ({
            id:
              categoria.id,

            nome:
              categoria.nome,

            complemento:
              categoria.grupo,

            controlaValidade:
              categoria.controlaValidade,

            areaSistema:
              categoria.areaSistema,
          }),
        ),
    ));

    setMarcas(semDuplicar(
      respostaMarcas
        .itens
        .filter(
          (
            marca,
          ) =>
            marca.ativo,
        )
        .map(
          (
            marca,
          ) => ({
            id:
              marca.id,

            nome:
              marca.nome,

            complemento:
              marca.fabricante ||
              undefined,

            areaSistema:
              marca.areaSistema,
          }),
        ),
    ));

    setFornecedores(semDuplicar(
      respostaFornecedores
        .fornecedores
        .filter(
          (
            fornecedor,
          ) =>
            fornecedor.ativo,
        )
        .map(
          (
            fornecedor,
          ) => ({
            id:
              fornecedor.id,

            nome:
              fornecedor.nomeFantasia,

            complemento:
              fornecedor.razaoSocial ||
              undefined,

            areaSistema:
              fornecedor.areaSistema,
          }),
        ),
    ));

    setUnidades(semDuplicar(
      respostaUnidades
        .itens
        .filter(
          (
            unidade,
          ) =>
            unidade.ativo,
        )
        .map(
          (
            unidade,
          ) => ({
            id:
              unidade.id,

            nome:
              unidade.nome,

            complemento:
              unidade.sigla,

            areaSistema:
              unidade.areaSistema,
          }),
        ),
    ));
  }

  async function carregarProdutos(
    parametros:
      FiltrosProdutos =
        filtrosAplicados,
  ) {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await listarProdutos(
          parametros,
        );

      // Defesa na tela: produto só da outra área (ácido hialurônico
      // na Odonto, anestésico na Harmonização) nunca aparece aqui,
      // mesmo se a API devolver tudo. Ambas aparece com selo.
      setProdutos(filtrarPorAreaSistema(resposta.itens, areaAtiva));

      setTotal(
        resposta
          .paginacao
          .total,
      );

      setTotalPaginas(
        resposta
          .paginacao
          .totalPaginas,
      );
    } catch (
      erroCarregamento
    ) {
      console.error(
        erroCarregamento,
      );

      setErro(
        obterMensagemErro(
          erroCarregamento,
        ),
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void Promise.all([
        carregarOpcoes(),
        carregarProdutos(
          filtrosAplicados,
        ),
      ]).catch(
        (
          erroInicial,
        ) => {
          console.error(
            erroInicial,
          );

          setErro(
            obterMensagemErro(
              erroInicial,
            ),
          );
        },
      );
    },
    // Trocar de ambiente recarrega: o saldo exibido é o da área ativa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [areaAtiva],
  );

  // Unidade escolhida trava: se a unidade atual do produto não está
  // na lista de ativas (inativada ou fora da primeira página), ela
  // continua como opção selecionada — sem isso o select mostrava a
  // primeira unidade da lista (ex.: "tst") como se fosse a escolhida.
  const unidadesFormulario =
    formulario.unidadeMedidaId &&
    !unidades.some((unidade) => unidade.id === formulario.unidadeMedidaId)
      ? [
          {
            id: formulario.unidadeMedidaId,
            nome:
              produtoEmEdicao?.unidadeCadastro?.nome ||
              produtoEmEdicao?.unidadeMedida ||
              "Unidade atual",
            complemento:
              produtoEmEdicao?.unidadeCadastro?.sigla || "atual",
            areaSistema: produtoEmEdicao?.unidadeCadastro?.areaSistema ?? null,
          },
          ...filtrarPorAreaSistema(unidades, areaAtiva),
        ]
      : filtrarPorAreaSistema(unidades, areaAtiva);
  // Marca/fornecedor atuais sempre presentes no select, mesmo
  // inativos ou fora da primeira página: sem isso o campo parecia
  // limpo ao editar e o vínculo "sumia" ao salvar.
  const marcasFormulario =
    formulario.marcaId &&
    !marcas.some((marca) => marca.id === formulario.marcaId)
      ? [
          {
            id: formulario.marcaId,
            nome:
              produtoEmEdicao?.marcaCadastro?.nome ||
              produtoEmEdicao?.fabricante ||
              "Marca atual",
            complemento: "atual",
            areaSistema: produtoEmEdicao?.marcaCadastro?.areaSistema ?? null,
          },
          ...filtrarPorAreaSistema(marcas, areaAtiva),
        ]
      : filtrarPorAreaSistema(marcas, areaAtiva);
  const fornecedoresFormulario =
    formulario.fornecedorId &&
    !fornecedores.some((fornecedor) => fornecedor.id === formulario.fornecedorId)
      ? [
          {
            id: formulario.fornecedorId,
            nome:
              produtoEmEdicao?.fornecedorCadastro?.nomeFantasia ||
              produtoEmEdicao?.fornecedor ||
              "Fornecedor atual",
            complemento: "atual",
            areaSistema: produtoEmEdicao?.fornecedorCadastro?.areaSistema ?? null,
          },
          ...filtrarPorAreaSistema(fornecedores, areaAtiva),
        ]
      : filtrarPorAreaSistema(fornecedores, areaAtiva);
  const categoriasFormulario =
    formulario.categoriaId &&
    !categorias.some((categoria) => categoria.id === formulario.categoriaId)
      ? [
          {
            id: formulario.categoriaId,
            nome:
              produtoEmEdicao?.categoriaCadastro?.nome ||
              produtoEmEdicao?.categoria ||
              "Categoria atual",
            complemento: "atual",
            areaSistema: produtoEmEdicao?.categoriaCadastro?.areaSistema ?? null,
          },
          ...filtrarPorAreaSistema(categorias, areaAtiva),
        ]
      : filtrarPorAreaSistema(categorias, areaAtiva);

  function atualizarCampo<
    Campo extends
      keyof FormularioProduto,
  >(
    campo:
      Campo,

    valor:
      FormularioProduto[Campo],
  ) {
    setFormulario(
      (
        atual,
      ) => ({
        ...atual,

        [campo]:
          valor,
      }),
    );
  }

  function selecionarCategoria(
    categoriaId:
      string,
  ) {
    const categoria =
      categorias.find(
        (
          item,
        ) =>
          item.id ===
          categoriaId,
      );

    setFormulario(
      (
        atual,
      ) => ({
        ...atual,

        categoriaId,

        controlaValidade:
          categoria
            ?.controlaValidade ??
          atual.controlaValidade,

        dataValidade:
          categoria
            ?.controlaValidade
            ? atual.dataValidade
            : "",
      }),
    );
  }

  function limparFormulario() {
    setFormulario(
      formularioInicial,
    );

    setProdutoEmEdicao(
      null,
    );

    setErro(
      "",
    );
  }

  function iniciarEdicao(
    produto:
      Produto,
  ) {
    setProdutoEmEdicao(
      produto,
    );

    setFormulario({
      nome:
        produto.nome,

      codigoInterno:
        produto.codigoInterno ||
        "",

      categoriaId:
        produto.categoriaId ||
        "",

      marcaId:
        produto.marcaId ||
        "",

      fornecedorId:
        produto.fornecedorId ||
        "",

      unidadeMedidaId:
        produto.unidadeMedidaId ||
        "",

      lote:
        produto.lote ||
        "",

      dataValidade:
        produto.dataValidade
          ?.slice(
            0,
            10,
          ) ||
        "",

      custoUnitario:
        formatarNumeroFormulario(
          produto.custoUnitario,
          2,
        ),

      estoqueAtual:
        formatarNumeroFormulario(
          produto.estoqueAtual,
          3,
        ),

      estoqueMinimo:
        formatarNumeroFormulario(
          produto.estoqueMinimo,
          3,
        ),

      localizacao:
        produto.localizacao ||
        "",

      controlaValidade:
        produto.controlaValidade,

      ativo:
        produto.ativo,

      observacoes:
        produto.observacoes ||
        "",

      areaSistema:
        produto.areaSistema || "AMBAS",
    });

    window.scrollTo({
      top:
        0,

      behavior:
        "smooth",
    });
  }

  async function salvarProduto(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      !formulario.nome.trim()
    ) {
      setErro(
        "Informe o nome do produto.",
      );

      return;
    }

    if (!formulario.areaSistema) {
      setErro(
        "Selecione a área do produto (somente esta área ou Ambas).",
      );
      return;
    }

    if (
      !formulario.categoriaId
    ) {
      setErro(
        "Selecione a categoria.",
      );

      return;
    }

    if (
      !formulario.unidadeMedidaId
    ) {
      setErro(
        "Selecione a unidade de medida.",
      );

      return;
    }

    const custo =
      converterNumero(
        formulario.custoUnitario,
      );

    // Produto novo nasce sem saldo: estoque inicial não se digita
    // no cadastro (entrada/inventário com lote é o caminho).
    const estoqueAtual = produtoEmEdicao
      ? converterNumero(formulario.estoqueAtual)
      : 0;

    const estoqueMinimo =
      converterNumero(
        formulario.estoqueMinimo,
      );

    if (
      !Number.isFinite(
        custo,
      ) ||
      !Number.isFinite(
        estoqueAtual,
      ) ||
      !Number.isFinite(
        estoqueMinimo,
      )
    ) {
      setErro(
        "Confira os valores de custo e estoque, por exemplo R$ 500,00.",
      );

      return;
    }

    if (custo < 0 || estoqueMinimo < 0) {
      setErro("Custo e estoque mínimo não podem ser negativos.");
      return;
    }

    if (formulario.controlaValidade && formulario.dataValidade) {
      const erroValidade = erroDataAbsurda(
        formulario.dataValidade,
        "A data de validade",
      );
      if (erroValidade) {
        setErro(erroValidade);
        return;
      }
      if (validadeVencida(formulario.dataValidade)) {
        const confirmou = await confirmarInterno({
          titulo: "Validade já vencida",
          texto:
            `A data de validade (${formatarDataPura(formulario.dataValidade)}) já passou. ` +
            "Confira o lote antes de salvar. Deseja salvar mesmo assim?",
          confirmar: "Salvar mesmo assim",
          cancelar: "Voltar e conferir",
          perigo: true,
        });
        if (!confirmou) return;
      }
    }

    const dados:
      DadosProduto = {
        nome:
          formulario.nome
            .trim(),

        codigoInterno:
          textoOuNull(
            formulario.codigoInterno,
          ),

        categoriaId:
          formulario.categoriaId,

        marcaId:
          textoOuNull(
            formulario.marcaId,
          ),

        fornecedorId:
          textoOuNull(
            formulario.fornecedorId,
          ),

        unidadeMedidaId:
          formulario.unidadeMedidaId,

        lote:
          textoOuNull(
            formulario.lote,
          ),

        dataValidade:
          formulario.controlaValidade
            ? textoOuNull(
                formulario.dataValidade,
              )
            : null,

        custoUnitario:
          custo,

        estoqueAtual,

        estoqueMinimo,

        localizacao:
          textoOuNull(
            formulario.localizacao,
          ),

        controlaValidade:
          formulario.controlaValidade,

        ativo:
          formulario.ativo,

        observacoes:
          textoOuNull(
            formulario.observacoes,
          ),

        areaSistema: formulario.areaSistema,
      };

    try {
      setSalvando(
        true,
      );

      setErro(
        "",
      );

      if (
        produtoEmEdicao
      ) {
        await atualizarProduto(
          produtoEmEdicao.id,
          dados,
        );
      }
      else {
        await criarProduto(
          dados,
        );
      }

      await Swal.fire({
        icon:
          "success",

        title:
          produtoEmEdicao
            ? "Produto atualizado"
            : "Produto cadastrado",

        text:
          produtoEmEdicao
            ? "As alterações foram salvas."
            : "O produto foi cadastrado com sucesso.",
      });

      limparFormulario();

      await carregarProdutos(
        filtrosAplicados,
      );
    } catch (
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
    } finally {
      setSalvando(
        false,
      );
    }
  }

  async function removerProduto(
    produto:
      Produto,
  ) {
    const confirmacao =
      await Swal.fire({
        icon:
          "warning",

        title:
          "Excluir produto?",

        text:
          "O registro será removido da listagem, mas permanecerá preservado para auditoria.",

        showCancelButton:
          true,

        confirmButtonText:
          "Excluir",

        cancelButtonText:
          "Cancelar",

        confirmButtonColor:
          "#b84242",
      });

    if (
      !confirmacao.isConfirmed
    ) {
      return;
    }

    try {
      await excluirProduto(
        produto.id,
      );

      await carregarProdutos(
        filtrosAplicados,
      );
    } catch (
      erroExclusao
    ) {
      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível excluir",

        text:
          obterMensagemErro(
            erroExclusao,
          ),
      });
    }
  }

  function aplicarFiltros() {
    const novosFiltros = {
      ...filtros,

      pagina:
        1,

      limite:
        20,
    };

    setFiltrosAplicados(
      novosFiltros,
    );

    void carregarProdutos(
      novosFiltros,
    );
  }

  function limparFiltros() {
    const filtrosVazios:
      FiltrosProdutos = {
        pagina:
          1,

        limite:
          20,

        busca:
          "",

        categoriaId:
          "",

        marcaId:
          "",

        fornecedorId:
          "",

        unidadeMedidaId:
          "",

        ativo:
          "",
      };

    setFiltros(
      filtrosVazios,
    );

    setFiltrosAplicados(
      filtrosVazios,
    );

    setEscopoArea("TODOS");

    void carregarProdutos(
      filtrosVazios,
    );
  }

  function mudarPagina(
    pagina:
      number,
  ) {
    const paginaValida =
      Math.min(
        Math.max(
          pagina,
          1,
        ),
        totalPaginas,
      );

    const novosFiltros = {
      ...filtrosAplicados,

      pagina:
        paginaValida,
    };

    setFiltrosAplicados(
      novosFiltros,
    );

    void carregarProdutos(
      novosFiltros,
    );
  }

  const produtosVisiveis = produtos.filter(
    (produto) =>
      escopoArea === "TODOS" ||
      escopoAreaRegistro(produto.areaSistema, areaAtiva) === escopoArea,
  );
  const categoriasFiltro = filtrarPorAreaSistema(categorias, areaAtiva);
  const marcasFiltro = filtrarPorAreaSistema(marcas, areaAtiva);

  return (
    <main className="produtos-relacionados">
      <header className="produtos-relacionados__cabecalho">
        <div>
          <span>
            Estoque e cadastros integrados
          </span>

          <h1>
            Produtos e materiais
          </h1>

          <p>
            Cadastre produtos relacionados às categorias, marcas,
            fornecedores e unidades de medida da clínica.
          </p>
        </div>

        <button
          type="button"
          onClick={
            () =>
              void Promise.all([
                carregarOpcoes(),
                carregarProdutos(
                  filtrosAplicados,
                ),
              ])
          }
          disabled={
            carregando
          }
        >
          <FiRefreshCw />

          Atualizar
        </button>
      </header>

      {erro && (
        <div
          className="produtos-relacionados__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      <form
        className="produtos-relacionados__formulario"
        onSubmit={
          salvarProduto
        }
      >
        <div className="produtos-relacionados__titulo-secao">
          <div>
            <FiPackage />

            <div>
              <h2>
                {produtoEmEdicao
                  ? "Editar produto"
                  : "Cadastrar produto"}
              </h2>

              <p>
                Categoria e unidade de medida são obrigatórias.
              </p>
            </div>
          </div>

          {produtoEmEdicao && (
            <button
              type="button"
              className="secundario"
              onClick={
                limparFormulario
              }
            >
              <FiX />

              Cancelar edição
            </button>
          )}
        </div>

        <div className="produtos-relacionados__grade">
          <label className="campo-duplo">
            <span>
              Nome do produto *
            </span>

            <input
              value={
                formulario.nome
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "nome",
                  evento.target.value,
                )
              }
              required
              placeholder={exemplosPorArea.produto(areaAtiva)}
            />
          </label>

          <label>
            <span>
              Código interno
            </span>

            <input
              value={
                formulario.codigoInterno
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "codigoInterno",
                  evento.target.value,
                )
              }
              placeholder="Ex.: PROD-001"
            />
          </label>

          <label>
            <span>
              Situação
            </span>

            <select
              value={
                formulario.ativo
                  ? "true"
                  : "false"
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "ativo",
                  evento.target.value ===
                    "true",
                )
              }
            >
              <option value="true">
                Ativo
              </option>

              <option value="false">
                Inativo
              </option>
            </select>
          </label>

          <label>
            <span>
              Área do produto
            </span>

            <select
              value={formulario.areaSistema}
              onChange={(evento) =>
                atualizarCampo("areaSistema", evento.target.value)
              }
            >
{/* Sem área presumida: escolha explícita (atual ou Ambas). */}
              <option value="">Selecione a área do produto</option>
              {areaAtiva && (
                <option value={areaAtiva}>
                  {areaAtiva === "ODONTOLOGIA"
                    ? "Somente Odontologia"
                    : "Somente Harmonização"}
                </option>
              )}
              <option value="AMBAS">Ambas (compartilhado)</option>
            </select>
            <small>
              Produto de uma área só não aparece na outra. O saldo é
              sempre separado por área.
            </small>
          </label>

          <label>
            <span>
              Categoria *
            </span>

            <select
              value={
                formulario.categoriaId
              }
              onChange={(
                evento,
              ) =>
                selecionarCategoria(
                  evento.target.value,
                )
              }
              required
            >
              <option value="">
                Selecione
              </option>

              {categoriasFormulario.map(
                (
                  categoria,
                ) => (
                  <option
                    key={
                      categoria.id
                    }
                    value={
                      categoria.id
                    }
                  >
                    {rotuloOpcao(categoria)}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Marca
            </span>

            <select
              value={
                formulario.marcaId
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "marcaId",
                  evento.target.value,
                )
              }
            >
              <option value="">
                Sem marca
              </option>

              {marcasFormulario.map(
                (
                  marca,
                ) => (
                  <option
                    key={
                      marca.id
                    }
                    value={
                      marca.id
                    }
                  >
                    {rotuloOpcao(marca)}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Fornecedor principal
            </span>

            <select
              value={
                formulario.fornecedorId
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "fornecedorId",
                  evento.target.value,
                )
              }
            >
              <option value="">
                Sem fornecedor
              </option>

              {fornecedoresFormulario.map(
                (
                  fornecedor,
                ) => (
                  <option
                    key={
                      fornecedor.id
                    }
                    value={
                      fornecedor.id
                    }
                  >
                    {rotuloOpcao(fornecedor)}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Unidade de medida *
            </span>

            <select
              value={
                formulario.unidadeMedidaId
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "unidadeMedidaId",
                  evento.target.value,
                )
              }
              required
              disabled={Boolean(
                produtoEmEdicao?.temMovimentacaoEstoque,
              )}
            >
              <option value="">
                Selecione
              </option>

              {unidadesFormulario.map(
                (
                  unidade,
                ) => (
                  <option
                    key={
                      unidade.id
                    }
                    value={
                      unidade.id
                    }
                  >
                    {rotuloOpcao(unidade)}
                  </option>
                ),
              )}
            </select>
          </label>

          {produtoEmEdicao?.temMovimentacaoEstoque && (
            <p>
              Unidade travada: este produto já tem movimentações de
              estoque, então a unidade não pode ser trocada.
            </p>
          )}

          <label>
            <span>
              Custo unitário
            </span>

            <input
              value={
                formulario.custoUnitario
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "custoUnitario",
                  evento.target.value,
                )
              }
              inputMode="decimal"
              placeholder="R$ 0,00"
              onBlur={(evento) => {
                const numero = converterNumero(evento.target.value);
                if (Number.isFinite(numero)) {
                  atualizarCampo(
                    "custoUnitario",
                    formatarMoeda(numero),
                  );
                }
              }}
            />
          </label>

          <label>
            <span>
              {produtoEmEdicao
                ? `Estoque atual (${rotuloAreaAtiva})`
                : `Estoque inicial (${rotuloAreaAtiva})`}
            </span>

            <input
              value={
                formulario.estoqueAtual
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "estoqueAtual",
                  evento.target.value,
                )
              }
              inputMode="decimal"
              placeholder="0"
              readOnly
            />
            <small>
              {produtoEmEdicao
                ? "O saldo não se edita aqui: use Movimentações de Estoque (entrada, saída ou ajuste de inventário) para o histórico ficar correto."
                : "Produto novo nasce com saldo zero. Depois de cadastrar, registre a entrada ou o ajuste de inventário em Movimentações de Estoque, com lote e validade."}
            </small>
          </label>

          <label>
            <span>
              Estoque mínimo
            </span>

            <input
              value={
                formulario.estoqueMinimo
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "estoqueMinimo",
                  evento.target.value,
                )
              }
              inputMode="decimal"
              placeholder="0"
            />
            <small>
              Fonte única do mínimo: vale para as áreas do produto e
              alimenta o alerta de estoque baixo. Em Estoque por Área
              ele só é exibido, não editado.
            </small>
          </label>

          <label>
            <span>
              Localização
            </span>

            <input
              value={
                formulario.localizacao
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "localizacao",
                  evento.target.value,
                )
              }
              placeholder="Armário ou prateleira"
            />
          </label>

          <label>
            <span>
              Lote atual
            </span>

            <input
              value={
                formulario.lote
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "lote",
                  evento.target.value,
                )
              }
              placeholder="Número do lote"
            />
          </label>

          <label>
            <span>
              Controle de validade
            </span>

            <select
              value={
                formulario.controlaValidade
                  ? "true"
                  : "false"
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "controlaValidade",
                  evento.target.value ===
                    "true",
                )
              }
            >
              <option value="false">
                Não
              </option>

              <option value="true">
                Sim
              </option>
            </select>
          </label>

          <label>
            <span>
              Data de validade
            </span>

            <input
              type="date"
              value={
                formulario.dataValidade
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "dataValidade",
                  evento.target.value,
                )
              }
              disabled={
                !formulario.controlaValidade
              }
            />
          </label>

          <label className="campo-completo">
            <span>
              Observações
            </span>

            <textarea
              rows={4}
              value={
                formulario.observacoes
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "observacoes",
                  evento.target.value,
                )
              }
              placeholder="Informações adicionais"
            />
          </label>
        </div>

        <footer className="produtos-relacionados__acoes">
          <button
            type="button"
            className="secundario"
            onClick={
              limparFormulario
            }
            disabled={
              salvando
            }
          >
            Limpar
          </button>

          <button
            type="submit"
            disabled={
              salvando
            }
          >
            <FiPlus />

            {salvando
              ? "Salvando..."
              : produtoEmEdicao
                ? "Salvar alterações"
                : "Cadastrar produto"}
          </button>
        </footer>
      </form>

      <section className="produtos-relacionados__listagem">
        <div className="produtos-relacionados__titulo-secao">
          <div>
            <FiSearch />

            <div>
              <h2>
                Produtos cadastrados
              </h2>

              <p>
                {`${produtosVisiveis.length} ${produtosVisiveis.length === 1 ? "produto exibido" : "produtos exibidos"} nesta página, de ${total} ${total === 1 ? "registro encontrado" : "registros encontrados"} na busca. Item “Ambas” é compartilhado entre Odontologia e Harmonização.`}
              </p>
            </div>
          </div>
        </div>

        <div className="produtos-relacionados__filtros">
          <input
            value={
              filtros.busca ||
              ""
            }
            onChange={(
              evento,
            ) =>
              setFiltros(
                (
                  atual,
                ) => ({
                  ...atual,

                  busca:
                    evento.target.value,
                }),
              )
            }
            placeholder="Pesquisar produto"
          />

          <select
            value={
              filtros.categoriaId ||
              ""
            }
            onChange={(
              evento,
            ) =>
              setFiltros(
                (
                  atual,
                ) => ({
                  ...atual,

                  categoriaId:
                    evento.target.value,
                }),
              )
            }
          >
            <option value="">
              Todas as categorias
            </option>

            {categoriasFiltro.map(
              (
                categoria,
              ) => (
                <option
                  key={
                    categoria.id
                  }
                  value={
                    categoria.id
                  }
                >
                  {rotuloOpcao(categoria)}
                </option>
              ),
            )}
          </select>

          <select
            value={
              filtros.marcaId ||
              ""
            }
            onChange={(
              evento,
            ) =>
              setFiltros(
                (
                  atual,
                ) => ({
                  ...atual,

                  marcaId:
                    evento.target.value,
                }),
              )
            }
          >
            <option value="">
              Todas as marcas
            </option>

            {marcasFiltro.map(
              (
                marca,
              ) => (
                <option
                  key={
                    marca.id
                  }
                  value={
                    marca.id
                  }
                >
                  {rotuloOpcao(marca)}
                </option>
              ),
            )}
          </select>

          <select
            value={
              filtros.ativo ||
              ""
            }
            onChange={(
              evento,
            ) =>
              setFiltros(
                (
                  atual,
                ) => ({
                  ...atual,

                  ativo:
                    evento.target.value as
                      | ""
                      | "true"
                      | "false",
                }),
              )
            }
          >
            <option value="">
              Situação: todas (ativos e inativos)
            </option>

            <option value="true">
              Ativos
            </option>

            <option value="false">
              Inativos
            </option>
          </select>

          <select
            aria-label="Escopo de área dos produtos"
            value={escopoArea}
            onChange={(evento) =>
              setEscopoArea(
                evento.target.value as "TODOS" | "PROPRIA" | "AMBAS",
              )
            }
          >
            <option value="TODOS">
              {`Área: ${rotuloAreaAtiva} + compartilhados`}
            </option>
            <option value="PROPRIA">
              {`Somente ${rotuloAreaAtiva}`}
            </option>
            <option value="AMBAS">
              Somente compartilhados (Ambas)
            </option>
          </select>

          <button
            type="button"
            onClick={
              aplicarFiltros
            }
          >
            <FiSearch />

            Filtrar
          </button>

          <button
            type="button"
            className="secundario"
            onClick={
              limparFiltros
            }
          >
            Limpar
          </button>
        </div>

        {carregando ? (
          <div className="produtos-relacionados__vazio">
            Carregando produtos...
          </div>
        ) : produtosVisiveis.length ===
          0 ? (
          <div className="produtos-relacionados__vazio">
            {escopoArea === "AMBAS"
              ? "Nenhum produto compartilhado (Ambas) nesta página."
              : escopoArea === "PROPRIA"
                ? `Nenhum produto somente de ${rotuloAreaAtiva} nesta página.`
                : "Nenhum produto encontrado."}
          </div>
        ) : (
          <div className="produtos-relacionados__tabela">
            <table>
              <thead>
                <tr>
                  <th>
                    Produto
                  </th>

                  <th>
                    Área
                  </th>

                  <th>
                    Categoria
                  </th>

                  <th>
                    Marca
                  </th>

                  <th>
                    Unidade
                  </th>

                  <th>
                    Estoque ({rotuloAreaAtiva})
                  </th>

                  <th>
                    Custo
                  </th>

                  <th>
                    Situação
                  </th>

                  <th>
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody>
                {produtosVisiveis.map(
                  (
                    produto,
                  ) => (
                    <tr
                      key={
                        produto.id
                      }
                    >
                      <td>
                        <strong>
                          {produto.nome}
                        </strong>

                        <small>
                          {produto.codigoInterno || "Sem código"}
                        </small>
                      </td>

                      <td>
                        <span
                          className={
                            escopoAreaRegistro(
                              produto.areaSistema,
                              areaAtiva,
                            ) === "AMBAS"
                              ? "produtos-area-selo produtos-area-selo--ambas"
                              : "produtos-area-selo"
                          }
                        >
                          {rotuloEscopoArea(
                            produto.areaSistema,
                            areaAtiva,
                          )}
                        </span>
                      </td>

                      <td>
                        {produto.categoriaCadastro
                          ?.nome ||
                          produto.categoria}
                      </td>

                      <td>
                        {produto.marcaCadastro
                          ?.nome ||
                          produto.fabricante ||
                          "Sem marca"}
                      </td>

                      <td>
                        {produto.unidadeCadastro
                          ? `${produto.unidadeCadastro.nome} (${produto.unidadeCadastro.sigla})`
                          : produto.unidadeMedida}
                      </td>

                      <td>
                        <strong>
                          {formatarQuantidade(
                            produto.estoqueAtual,
                          )}
                        </strong>

                        <small>
                          {`Mínimo: ${formatarQuantidade(produto.estoqueMinimo)}`}
                        </small>
                      </td>

                      <td>
                        {formatarMoeda(
                          produto.custoUnitario,
                        )}
                      </td>

                      <td>
                        <span
                          className={
                            produto.ativo
                              ? "status ativo"
                              : "status inativo"
                          }
                        >
                          {produto.status === "INATIVO" || !produto.ativo
                            ? "Inativo"
                            : "Ativo"}
                        </span>
                      </td>

                      <td>
                        <div className="produtos-relacionados__acoes-tabela">
                          <button
                            type="button"
                            className="editar"
                            onClick={
                              () =>
                                iniciarEdicao(
                                  produto,
                                )
                            }
                          >
                            <FiEdit2 />

                            Editar
                          </button>

                          <button
                            type="button"
                            className="excluir"
                            onClick={
                              () =>
                                void removerProduto(
                                  produto,
                                )
                            }
                          >
                            <FiTrash2 />

                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}

        <footer className="produtos-relacionados__paginacao">
          <button
            type="button"
            className="secundario"
            onClick={
              () =>
                mudarPagina(
                  Number(
                    filtrosAplicados.pagina ||
                    1,
                  ) -
                  1,
                )
            }
            disabled={
              Number(
                filtrosAplicados.pagina ||
                1,
              ) <=
              1
            }
          >
            <FiChevronLeft />

            Anterior
          </button>

          <span>
            {`Página ${filtrosAplicados.pagina || 1} de ${totalPaginas}`}
          </span>

          <button
            type="button"
            className="secundario"
            onClick={
              () =>
                mudarPagina(
                  Number(
                    filtrosAplicados.pagina ||
                    1,
                  ) +
                  1,
                )
            }
            disabled={
              Number(
                filtrosAplicados.pagina ||
                1,
              ) >=
              totalPaginas
            }
          >
            Próxima

            <FiChevronRight />
          </button>
        </footer>
      </section>
    </main>
  );
}

export default Produtos;