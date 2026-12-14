import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  atualizarFormaPagamento,
  criarFormaPagamento,
  excluirFormaPagamento,
  listarFormasPagamento,
} from "../../services/formas-pagamento";

import type {
  FormaPagamento,
  FormaPagamentoFormData,
  PaginacaoFormasPagamento,
  TipoFormaPagamento,
} from "../../types/formas-pagamento";

import { confirmarInterno } from "../../utils/dialogo-interno";
import {
  escopoAreaRegistro,
  registroLegadoDaOutraArea,
  rotuloEscopoArea,
} from "../../services/area-e-forma-pagamento";
import "./formas-pagamento.css";

const opcoesTipo:
  readonly {
    valor:
      TipoFormaPagamento;

    rotulo:
      string;
  }[] = [
    {
      valor:
        "DINHEIRO",

      rotulo:
        "Dinheiro",
    },

    {
      valor:
        "PIX",

      rotulo:
        "PIX",
    },

    {
      valor:
        "CARTAO_CREDITO",

      rotulo:
        "Cartão de crédito",
    },

    {
      valor:
        "CARTAO_DEBITO",

      rotulo:
        "Cartão de débito",
    },

    {
      valor:
        "BOLETO",

      rotulo:
        "Boleto",
    },

    {
      valor:
        "TRANSFERENCIA",

      rotulo:
        "Transferência",
    },

    {
      valor:
        "CHEQUE",

      rotulo:
        "Cheque",
    },

    {
      valor:
        "MISTO",

      rotulo:
        "Pagamento misto",
    },

    {
      valor:
        "OUTRO",

      rotulo:
        "Outro",
    },
  ];

const formularioInicial:
  FormaPagamentoFormData = {
    nome:
      "",

    tipo:
      "",

    taxaPercentual:
      "",

    prazoRecebimentoDias:
      "",

    observacoes:
      "",

    ativo:
      true,

    areaSistema:
      "",
  };

const paginacaoInicial:
  PaginacaoFormasPagamento = {
    pagina:
      1,

    limite:
      10,

    total:
      0,

    totalPaginas:
      1,
  };

function formatarTipo(
  tipo:
    string,
) {
  return (
    opcoesTipo.find(
      (
        opcao,
      ) =>
        opcao.valor ===
        tipo,
    )
      ?.rotulo ??
    tipo
  );
}

function formatarPercentual(
  valor:
    FormaPagamento["taxaPercentual"],
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "Sem taxa";
  }

  const numero =
    Number(
      valor,
    );

  if (
    Number.isNaN(
      numero,
    )
  ) {
    return String(
      valor,
    );
  }

  return `${numero.toLocaleString(
    "pt-BR",
    {
      minimumFractionDigits:
        2,

      maximumFractionDigits:
        2,
    },
  )}%`;
}

function formatarPrazo(
  valor:
    number |
    null |
    undefined,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return "Não informado";
  }

  if (
    valor ===
    0
  ) {
    return "Imediato";
  }

  return valor ===
    1
    ? "1 dia"
    : `${valor} dias`;
}

function obterMensagemErro(
  error:
    unknown,
  mensagemPadrao:
    string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const mensagem =
      error.response
        ?.data
        ?.erro;

    if (
      typeof mensagem ===
        "string" &&
      mensagem.trim()
    ) {
      return mensagem;
    }

    if (
      error.response
        ?.status ===
      403
    ) {
      return "Você não possui permissão para realizar esta ação.";
    }
  }

  return mensagemPadrao;
}

function FormasPagamento() {
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  const podeCriarEditar =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "FINANCEIRO";

  const podeExcluir =
    usuario?.perfil ===
    "ADMIN";

  const [
    itens,
    setItens,
  ] =
    useState<FormaPagamento[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormaPagamentoFormData>({
      ...formularioInicial,
    });

  const [
    itemEmEdicao,
    setItemEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    pesquisa,
    setPesquisa,
  ] =
    useState(
      "",
    );

  const [
    tipoFiltro,
    setTipoFiltro,
  ] =
    useState<
      TipoFormaPagamento |
      ""
    >(
      "",
    );

  const [
    ativoFiltro,
    setAtivoFiltro,
  ] =
    useState<
      "" |
      "true" |
      "false"
    >(
      "",
    );

  const [
    buscaAplicada,
    setBuscaAplicada,
  ] =
    useState(
      "",
    );

  const [
    tipoAplicado,
    setTipoAplicado,
  ] =
    useState<
      TipoFormaPagamento |
      ""
    >(
      "",
    );

  const [
    ativoAplicado,
    setAtivoAplicado,
  ] =
    useState<
      "" |
      "true" |
      "false"
    >(
      "",
    );

  const [escopoFiltro, setEscopoFiltro] = useState<"" | "PROPRIA" | "AMBAS">("");
  const itensExibidos = itens.filter(
    (item) =>
      !registroLegadoDaOutraArea(item, areaAtiva) &&
      (!escopoFiltro ||
        escopoAreaRegistro(item.areaSistema, areaAtiva) === escopoFiltro),
  );

  const [
    pagina,
    setPagina,
  ] =
    useState(
      1,
    );

  const [
    paginacao,
    setPaginacao,
  ] =
    useState<PaginacaoFormasPagamento>(
      paginacaoInicial,
    );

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
    excluindoId,
    setExcluindoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  async function carregarFormasPagamento(
    paginaSolicitada:
      number,
    buscaSolicitada:
      string,
    tipoSolicitado:
      TipoFormaPagamento |
      "",
    ativoSolicitado:
      "" |
      "true" |
      "false",
  ) {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await listarFormasPagamento({
          pagina:
            paginaSolicitada,

          limite:
            10,

          busca:
            buscaSolicitada ||
            undefined,

          tipo:
            tipoSolicitado ||
            undefined,

          ativo:
            ativoSolicitado ===
              ""
              ? undefined
              : ativoSolicitado ===
                "true",
        });

      setItens(
        resposta.itens,
      );

      setPaginacao(
        resposta.paginacao,
      );
    } catch (error) {
      console.error(
        "Erro ao carregar formas de pagamento:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível carregar as formas de pagamento.",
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
      void carregarFormasPagamento(
        pagina,
        buscaAplicada,
        tipoAplicado,
        ativoAplicado,
      );
    },
    [
      pagina,
      buscaAplicada,
      tipoAplicado,
      ativoAplicado,
    ],
  );

  function alterarCampo<
    Campo extends keyof FormaPagamentoFormData,
  >(
    campo:
      Campo,
    valor:
      FormaPagamentoFormData[Campo],
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function limparAvisos() {
    setMensagem(
      "",
    );

    setErro(
      "",
    );
  }

  function limparFormulario() {
    setFormulario({
      ...formularioInicial,
    });

    setItemEmEdicao(
      null,
    );
  }

  async function recarregarPrimeiraPagina() {
    if (
      pagina ===
      1
    ) {
      await carregarFormasPagamento(
        1,
        buscaAplicada,
        tipoAplicado,
        ativoAplicado,
      );

      return;
    }

    setPagina(
      1,
    );
  }

  async function salvarFormaPagamento(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !podeCriarEditar
    ) {
      setErro(
        "Você não possui permissão para alterar formas de pagamento.",
      );

      return;
    }

    if (
      !formulario.nome
        .trim()
    ) {
      setErro(
        "Informe o nome da forma de pagamento.",
      );

      return;
    }

    if (!formulario.tipo) {
      setErro("Selecione o tipo da forma de pagamento.");
      return;
    }

    const taxaTexto =
      formulario
        .taxaPercentual
        .trim()
        .replace(
          ",",
          ".",
        );

    if (
      taxaTexto
    ) {
      const taxa =
        Number(
          taxaTexto,
        );

      if (
        Number.isNaN(
          taxa,
        ) ||
        taxa < 0 ||
        taxa > 100
      ) {
        setErro(
          "A taxa percentual deve estar entre 0 e 100.",
        );

        return;
      }
    }

    const prazoTexto =
      formulario
        .prazoRecebimentoDias
        .trim();

    if (
      prazoTexto
    ) {
      const prazo =
        Number(
          prazoTexto,
        );

      if (
        !Number.isInteger(
          prazo,
        ) ||
        prazo < 0
      ) {
        setErro(
          "O prazo para recebimento deve ser um número inteiro igual ou maior que zero.",
        );

        return;
      }
    }

    if (!formulario.areaSistema) {
      setErro("Selecione a área da forma de pagamento (somente esta área ou Ambas).");
      return;
    }

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      const dadosFormulario = {
        ...formulario,
        areaSistema: formulario.areaSistema,
      };

      if (
        itemEmEdicao
      ) {
        await atualizarFormaPagamento(
          itemEmEdicao,
          dadosFormulario,
        );

        setMensagem(
          "Forma de pagamento atualizada com sucesso.",
        );
      } else {
        await criarFormaPagamento(
          dadosFormulario,
        );

        setMensagem(
          "Forma de pagamento cadastrada com sucesso.",
        );
      }

      limparFormulario();

      await recarregarPrimeiraPagina();
    } catch (error) {
      console.error(
        "Erro ao salvar forma de pagamento:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível salvar a forma de pagamento.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  function editarFormaPagamento(
    item:
      FormaPagamento,
  ) {
    if (
      !podeCriarEditar
    ) {
      return;
    }

    limparAvisos();

    setItemEmEdicao(
      item.id,
    );

    setFormulario({
      nome:
        item.nome,

      tipo:
        item.tipo,

      taxaPercentual:
        item.taxaPercentual ===
          null ||
        item.taxaPercentual ===
          undefined
          ? ""
          : String(
              item.taxaPercentual,
            ),

      prazoRecebimentoDias:
        item.prazoRecebimentoDias ===
          null ||
        item.prazoRecebimentoDias ===
          undefined
          ? ""
          : String(
              item.prazoRecebimentoDias,
            ),

      observacoes:
        item.observacoes ??
        "",

      ativo:
        item.ativo,

      areaSistema:
        item.areaSistema || "AMBAS",
    });

    window.setTimeout(
      () => {
        document
          .getElementById(
            "formulario-forma-pagamento",
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start",
          });
      },
      50,
    );
  }

  async function removerFormaPagamento(
    item:
      FormaPagamento,
  ) {
    if (
      !podeExcluir
    ) {
      setErro(
        "Somente administradores podem excluir formas de pagamento.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir esta forma de pagamento?",
      texto: `Tem certeza que deseja excluir a forma de pagamento “${item.nome}”?`,
      confirmar: "Excluir forma de pagamento",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setExcluindoId(
        item.id,
      );

      limparAvisos();

      await excluirFormaPagamento(
        item.id,
      );

      setMensagem(
        "Forma de pagamento excluída com sucesso.",
      );

      if (
        itemEmEdicao ===
        item.id
      ) {
        limparFormulario();
      }

      if (
        itens.length ===
          1 &&
        pagina >
          1
      ) {
        setPagina(
          (
            paginaAtual,
          ) =>
            Math.max(
              1,
              paginaAtual -
                1,
            ),
        );
      } else {
        await carregarFormasPagamento(
          pagina,
          buscaAplicada,
          tipoAplicado,
          ativoAplicado,
        );
      }
    } catch (error) {
      console.error(
        "Erro ao excluir forma de pagamento:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível excluir a forma de pagamento.",
        ),
      );
    } finally {
      setExcluindoId(
        null,
      );
    }
  }

  function aplicarFiltros(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const termo =
      pesquisa.trim();

    limparAvisos();

    if (
      pagina ===
        1 &&
      buscaAplicada ===
        termo &&
      tipoAplicado ===
        tipoFiltro &&
      ativoAplicado ===
        ativoFiltro
    ) {
      void carregarFormasPagamento(
        1,
        termo,
        tipoFiltro,
        ativoFiltro,
      );

      return;
    }

    setPagina(
      1,
    );

    setBuscaAplicada(
      termo,
    );

    setTipoAplicado(
      tipoFiltro,
    );

    setAtivoAplicado(
      ativoFiltro,
    );
  }

  function limparFiltros() {
    setPesquisa(
      "",
    );

    setTipoFiltro(
      "",
    );

    setAtivoFiltro(
      "",
    );

    limparAvisos();

    if (
      pagina ===
        1 &&
      buscaAplicada ===
        "" &&
      tipoAplicado ===
        "" &&
      ativoAplicado ===
        ""
    ) {
      void carregarFormasPagamento(
        1,
        "",
        "",
        "",
      );

      return;
    }

    setPagina(
      1,
    );

    setBuscaAplicada(
      "",
    );

    setTipoAplicado(
      "",
    );

    setAtivoAplicado(
      "",
    );
  }

  return (
    <main className="formas-pagamento-page">
      <header className="formas-pagamento-header">
        <div>
          <span className="formas-pagamento-eyebrow">
            Financeiro
          </span>

          <h1>
            Formas de Pagamento
          </h1>

          <p>
            Cadastre as opções de recebimento,
            taxas e prazos utilizados pela clínica.
          </p>
        </div>

        <div className="formas-pagamento-counter">
          <strong>
            {paginacao.total}
          </strong>

          <span>
            {paginacao.total ===
            1
              ? "forma encontrada"
              : "formas encontradas"}
          </span>
        </div>
      </header>

      {mensagem && (
        <div role="status" className="formas-pagamento-alert formas-pagamento-alert--success">
          {mensagem}
        </div>
      )}

      {erro && (
        <div
          className="formas-pagamento-alert formas-pagamento-alert--error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {podeCriarEditar && (
        <section
          id="formulario-forma-pagamento"
          className="formas-pagamento-card"
        >
          <div className="formas-pagamento-section-title">
            <div>
              <h2>
                {itemEmEdicao
                  ? "Editar forma de pagamento"
                  : "Nova forma de pagamento"}
              </h2>

              <p>
                Informe o nome, o tipo e a situação.
              </p>
            </div>

            {itemEmEdicao && (
              <button
                type="button"
                className="formas-pagamento-button formas-pagamento-button--secondary"
                onClick={() => {
                  limparFormulario();
                  limparAvisos();
                }}
              >
                Cancelar edição
              </button>
            )}
          </div>

          <form
            onSubmit={
              salvarFormaPagamento
            }
          >
            <div className="formas-pagamento-form-grid">
              <label className="formas-pagamento-field formas-pagamento-field--large">
                <span>
                  Nome *
                </span>

                <input
                  required
                  maxLength={
                    160
                  }
                  value={
                    formulario.nome
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "nome",
                      event.target
                        .value,
                    )
                  }
                  placeholder="Ex.: PIX à vista"
                />
              </label>

              <label className="formas-pagamento-field">
                <span>
                  Tipo *
                </span>

                <select
                  required
                  value={
                    formulario.tipo
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "tipo",
                      event.target
                        .value as
                        TipoFormaPagamento,
                    )
                  }
                >
                  <option value="">Selecione o tipo</option>
                  {opcoesTipo.map(
                    (
                      opcao,
                    ) => (
                      <option
                        key={
                          opcao.valor
                        }
                        value={
                          opcao.valor
                        }
                      >
                        {opcao.rotulo}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <label className="formas-pagamento-field">
                <span>
                  Área
                </span>

                <select
                  value={formulario.areaSistema}
                  required
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "areaSistema",
                      event.target
                        .value,
                    )
                  }
                >
                  <option value="">Selecione a área da forma</option>
                  {areaAtiva && (
                    <option value={areaAtiva}>
                      {areaAtiva === "ODONTOLOGIA"
                        ? "Somente Odontologia"
                        : "Somente Harmonização"}
                    </option>
                  )}
                  <option value="AMBAS">
                    Ambas (compartilhada)
                  </option>
                </select>
                <small>
                  Sem área presumida: “Ambas” só quando você escolher.
                  Forma só de uma área não aparece na outra.
                </small>
              </label>

              <label className="formas-pagamento-field">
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
                    event,
                  ) =>
                    alterarCampo(
                      "ativo",
                      event.target
                        .value ===
                        "true",
                    )
                  }
                >
                  <option value="true">
                    Ativa
                  </option>

                  <option value="false">
                    Inativa
                  </option>
                </select>
              </label>

              <label className="formas-pagamento-field">
                <span>
                  Taxa percentual
                </span>

                <div className="formas-pagamento-percentual">
                  <input
                    inputMode="decimal"
                    value={
                      formulario.taxaPercentual
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarCampo(
                        "taxaPercentual",
                        event.target
                          .value,
                      )
                    }
                    placeholder="0,00"
                  />

                  <span>
                    %
                  </span>
                </div>
              </label>

              <label className="formas-pagamento-field">
                <span>
                  Prazo para recebimento
                </span>

                <div className="formas-pagamento-prazo">
                  <input
                    type="number"
                    min={
                      0
                    }
                    step={
                      1
                    }
                    value={
                      formulario.prazoRecebimentoDias
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarCampo(
                        "prazoRecebimentoDias",
                        event.target
                          .value,
                      )
                    }
                    placeholder="0"
                  />

                  <span>
                    dias
                  </span>
                </div>
              </label>

              <label className="formas-pagamento-field formas-pagamento-field--full">
                <span>
                  Observações
                </span>

                <textarea
                  rows={
                    4
                  }
                  maxLength={
                    1000
                  }
                  value={
                    formulario.observacoes
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "observacoes",
                      event.target
                        .value,
                    )
                  }
                  placeholder="Informações adicionais sobre taxas, prazos ou regras desta forma de pagamento."
                />
              </label>
            </div>

            <div className="formas-pagamento-form-actions">
              <button
                type="button"
                className="formas-pagamento-button formas-pagamento-button--secondary"
                onClick={() => {
                  limparFormulario();
                  limparAvisos();
                }}
              >
                Limpar
              </button>

              <button
                type="submit"
                className="formas-pagamento-button formas-pagamento-button--primary"
                disabled={
                  salvando
                }
              >
                {salvando
                  ? "Salvando..."
                  : itemEmEdicao
                    ? "Atualizar forma"
                    : "Cadastrar forma"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="formas-pagamento-card">
        <div className="formas-pagamento-section-title">
          <div>
            <h2>
              Formas cadastradas
            </h2>

            <p>
              Pesquise por nome, tipo ou observações.
            </p>
          </div>

          {!podeCriarEditar && (
            <span className="formas-pagamento-readonly">
              Acesso somente para consulta
            </span>
          )}
        </div>

        <form
          className="formas-pagamento-search"
          onSubmit={
            aplicarFiltros
          }
        >
          <input
            value={
              pesquisa
            }
            onChange={(
              event,
            ) =>
              setPesquisa(
                event.target
                  .value,
              )
            }
            placeholder="Pesquisar formas de pagamento"
          />

          <select
            value={
              tipoFiltro
            }
            onChange={(
              event,
            ) =>
              setTipoFiltro(
                event.target
                  .value as
                  TipoFormaPagamento |
                  "",
              )
            }
          >
            <option value="">
              Todos os tipos
            </option>

            {opcoesTipo.map(
              (
                opcao,
              ) => (
                <option
                  key={
                    opcao.valor
                  }
                  value={
                    opcao.valor
                  }
                >
                  {opcao.rotulo}
                </option>
              ),
            )}
          </select>

          <select
            aria-label="Área da forma de pagamento"
            value={escopoFiltro}
            onChange={(event) =>
              setEscopoFiltro(event.target.value as "" | "PROPRIA" | "AMBAS")
            }
          >
            <option value="">Área: esta área + Ambas</option>
            <option value="PROPRIA">Somente esta área</option>
            <option value="AMBAS">Ambas as áreas (compartilhado/legado)</option>
          </select>

          <select
            value={
              ativoFiltro
            }
            onChange={(
              event,
            ) =>
              setAtivoFiltro(
                event.target
                  .value as
                  "" |
                  "true" |
                  "false",
              )
            }
          >
            <option value="">
              Situação: todas (ativas e inativas)
            </option>

            <option value="true">
              Ativas
            </option>

            <option value="false">
              Inativas
            </option>
          </select>

          <button
            type="submit"
            className="formas-pagamento-button formas-pagamento-button--primary"
          >
            Filtrar
          </button>

          <button
            type="button"
            className="formas-pagamento-button formas-pagamento-button--secondary"
            onClick={
              limparFiltros
            }
          >
            Limpar
          </button>
        </form>

        {carregando ? (
          <div className="formas-pagamento-empty">
            Carregando formas de pagamento...
          </div>
        ) : itensExibidos.length ===
          0 ? (
          <div className="formas-pagamento-empty">
            Nenhuma forma de pagamento encontrada.
          </div>
        ) : (
          <>
            <div className="formas-pagamento-table-wrapper">
              <table className="formas-pagamento-table">
                <thead>
                  <tr>
                    <th>
                      Forma de pagamento
                    </th>

                    <th>
                      Área
                    </th>

                    <th>
                      Tipo
                    </th>

                    <th>
                      Taxa
                    </th>

                    <th>
                      Recebimento
                    </th>

                    <th>
                      Situação
                    </th>

                    {podeCriarEditar && (
                      <th>
                        Ações
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {itensExibidos.map(
                    (
                      item,
                    ) => (
                      <tr
                        key={
                          item.id
                        }
                      >
                        <td>
                          <strong>
                            {item.nome}
                          </strong>

                          <small>
                            {item.observacoes ||
                              "Sem observações"}
                          </small>
                        </td>

                        <td>
                          <span
                            className={
                              escopoAreaRegistro(
                                item.areaSistema,
                                areaAtiva,
                              ) === "AMBAS"
                                ? "formas-pagamento-area-selo formas-pagamento-area-selo--ambas"
                                : "formas-pagamento-area-selo"
                            }
                          >
                            {escopoAreaRegistro(item.areaSistema, areaAtiva) ===
                            "AMBAS"
                              ? "Ambas as áreas (compartilhado/legado)"
                              : rotuloEscopoArea(item.areaSistema, areaAtiva)}
                          </span>
                        </td>

                        <td>
                          {formatarTipo(
                            item.tipo,
                          )}
                        </td>

                        <td>
                          {formatarPercentual(
                            item.taxaPercentual,
                          )}
                        </td>

                        <td>
                          {formatarPrazo(
                            item.prazoRecebimentoDias,
                          )}
                        </td>

                        <td>
                          <span
                            className={
                              item.ativo
                                ? "formas-pagamento-status formas-pagamento-status--ativo"
                                : "formas-pagamento-status formas-pagamento-status--inativo"
                            }
                          >
                            {item.ativo
                              ? "Ativa"
                              : "Inativa"}
                          </span>
                        </td>

                        {podeCriarEditar && (
                          <td>
                            <div className="formas-pagamento-actions">
                              <button
                                type="button"
                                className="formas-pagamento-action formas-pagamento-action--edit"
                                onClick={() =>
                                  editarFormaPagamento(
                                    item,
                                  )
                                }
                              >
                                Editar
                              </button>

                              {podeExcluir && (
                                <button
                                  type="button"
                                  className="formas-pagamento-action formas-pagamento-action--delete"
                                  disabled={
                                    excluindoId ===
                                    item.id
                                  }
                                  onClick={() =>
                                    void removerFormaPagamento(
                                      item,
                                    )
                                  }
                                >
                                  {excluindoId ===
                                  item.id
                                    ? "Excluindo..."
                                    : "Excluir"}
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            <footer className="formas-pagamento-pagination">
              <span>
                {`Página ${paginacao.pagina} de ${paginacao.totalPaginas}`}
              </span>

              <div>
                <button
                  type="button"
                  className="formas-pagamento-button formas-pagamento-button--secondary"
                  disabled={
                    pagina <=
                    1
                  }
                  onClick={() =>
                    setPagina(
                      (
                        paginaAtual,
                      ) =>
                        Math.max(
                          1,
                          paginaAtual -
                            1,
                        ),
                    )
                  }
                >
                  Anterior
                </button>

                <button
                  type="button"
                  className="formas-pagamento-button formas-pagamento-button--secondary"
                  disabled={
                    pagina >=
                    paginacao.totalPaginas
                  }
                  onClick={() =>
                    setPagina(
                      (
                        paginaAtual,
                      ) =>
                        Math.min(
                          paginacao.totalPaginas,
                          paginaAtual +
                            1,
                        ),
                    )
                  }
                >
                  Próxima
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    </main>
  );
}

export default FormasPagamento;