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
  atualizarConvenio,
  criarConvenio,
  excluirConvenio,
  listarConvenios,
} from "../../services/convenios";

import type {
  Convenio,
  ConvenioFormData,
  PaginacaoConvenios,
} from "../../types/convenios";

import "./convenios.css";

const formularioInicial: ConvenioFormData = {
  nome:
    "",

  cnpj:
    "",

  telefone:
    "",

  email:
    "",

  percentualRepasse:
    "",

  ativo:
    true,
};

const paginacaoInicial: PaginacaoConvenios = {
  pagina:
    1,

  limite:
    10,

  total:
    0,

  totalPaginas:
    1,
};

function somenteDigitos(
  valor: string,
) {
  return valor.replace(
    /\D/g,
    "",
  );
}

function formatarCnpj(
  valor:
    string |
    null |
    undefined,
) {
  const digitos =
    somenteDigitos(
      String(
        valor || "",
      ),
    )
      .slice(
        0,
        14,
      );

  return digitos
    .replace(
      /^(\d{2})(\d)/,
      "$1.$2",
    )
    .replace(
      /^(\d{2})\.(\d{3})(\d)/,
      "$1.$2.$3",
    )
    .replace(
      /\.(\d{3})(\d)/,
      ".$1/$2",
    )
    .replace(
      /(\d{4})(\d)/,
      "$1-$2",
    );
}

function formatarTelefone(
  valor:
    string |
    null |
    undefined,
) {
  const digitos =
    somenteDigitos(
      String(
        valor || "",
      ),
    )
      .slice(
        0,
        11,
      );

  if (
    digitos.length <=
    10
  ) {
    return digitos
      .replace(
        /^(\d{2})(\d)/,
        "($1) $2",
      )
      .replace(
        /(\d{4})(\d)/,
        "$1-$2",
      );
  }

  return digitos
    .replace(
      /^(\d{2})(\d)/,
      "($1) $2",
    )
    .replace(
      /(\d{5})(\d)/,
      "$1-$2",
    );
}

function formatarPercentual(
  valor:
    Convenio["percentualRepasse"],
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "Não informado";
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

function Convenios() {
  const {
    usuario,
  } =
    useAuth();

  const podeGerenciar =
    usuario?.perfil ===
    "ADMIN";

  const [
    itens,
    setItens,
  ] =
    useState<Convenio[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<ConvenioFormData>(
      formularioInicial,
    );

  const [
    convenioEmEdicao,
    setConvenioEmEdicao,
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
    buscaAplicada,
    setBuscaAplicada,
  ] =
    useState(
      "",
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
    useState<PaginacaoConvenios>(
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

  async function carregarConvenios(
    paginaSolicitada:
      number,
    buscaSolicitada:
      string,
  ) {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await listarConvenios({
          pagina:
            paginaSolicitada,

          limite:
            10,

          busca:
            buscaSolicitada ||
            undefined,
        });

      setItens(
        resposta.itens,
      );

      setPaginacao(
        resposta.paginacao,
      );
    } catch (error) {
      console.error(
        "Erro ao carregar convênios:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível carregar os convênios.",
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
      void carregarConvenios(
        pagina,
        buscaAplicada,
      );
    },
    [
      pagina,
      buscaAplicada,
    ],
  );

  function alterarCampo<
    Campo extends keyof ConvenioFormData,
  >(
    campo:
      Campo,
    valor:
      ConvenioFormData[Campo],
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

  function limparFormulario() {
    setFormulario(
      formularioInicial,
    );

    setConvenioEmEdicao(
      null,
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

  async function recarregarPrimeiraPagina() {
    if (
      pagina ===
      1
    ) {
      await carregarConvenios(
        1,
        buscaAplicada,
      );

      return;
    }

    setPagina(
      1,
    );
  }

  async function salvarConvenio(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!podeGerenciar) {
      setErro(
        "Você não possui permissão para alterar convênios.",
      );

      return;
    }

    if (
      !formulario.nome
        .trim()
    ) {
      setErro(
        "Informe o nome do convênio.",
      );

      return;
    }

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      if (
        convenioEmEdicao
      ) {
        await atualizarConvenio(
          convenioEmEdicao,
          formulario,
        );

        setMensagem(
          "Convênio atualizado com sucesso.",
        );
      } else {
        await criarConvenio(
          formulario,
        );

        setMensagem(
          "Convênio cadastrado com sucesso.",
        );
      }

      limparFormulario();

      await recarregarPrimeiraPagina();
    } catch (error) {
      console.error(
        "Erro ao salvar convênio:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível salvar o convênio.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  function editarConvenio(
    convenio:
      Convenio,
  ) {
    if (!podeGerenciar) {
      return;
    }

    limparAvisos();

    setConvenioEmEdicao(
      convenio.id,
    );

    setFormulario({
      nome:
        convenio.nome ??
        "",

      cnpj:
        formatarCnpj(
          convenio.cnpj,
        ),

      telefone:
        formatarTelefone(
          convenio.telefone,
        ),

      email:
        convenio.email ??
        "",

      percentualRepasse:
        convenio.percentualRepasse ===
          null ||
        convenio.percentualRepasse ===
          undefined
          ? ""
          : String(
              convenio.percentualRepasse,
            ),

      ativo:
        convenio.ativo,
    });

    window.setTimeout(
      () => {
        document
          .getElementById(
            "formulario-convenio",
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

  async function removerConvenio(
    convenio:
      Convenio,
  ) {
    if (!podeGerenciar) {
      return;
    }

    const confirmou =
      window.confirm(
        `Tem certeza que deseja excluir o convênio “${convenio.nome}”?`,
      );

    if (!confirmou) {
      return;
    }

    try {
      setExcluindoId(
        convenio.id,
      );

      limparAvisos();

      await excluirConvenio(
        convenio.id,
      );

      setMensagem(
        "Convênio excluído com sucesso.",
      );

      if (
        convenioEmEdicao ===
        convenio.id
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
        await carregarConvenios(
          pagina,
          buscaAplicada,
        );
      }
    } catch (error) {
      console.error(
        "Erro ao excluir convênio:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível excluir o convênio.",
        ),
      );
    } finally {
      setExcluindoId(
        null,
      );
    }
  }

  function pesquisarConvenios(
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
        termo
    ) {
      void carregarConvenios(
        1,
        termo,
      );

      return;
    }

    setPagina(
      1,
    );

    setBuscaAplicada(
      termo,
    );
  }

  function limparPesquisa() {
    setPesquisa(
      "",
    );

    limparAvisos();

    if (
      pagina ===
        1 &&
      buscaAplicada ===
        ""
    ) {
      void carregarConvenios(
        1,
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
  }

  return (
    <main className="convenios-page">
      <header className="convenios-header">
        <div>
          <span className="convenios-eyebrow">
            Administração
          </span>

          <h1>
            Convênios
          </h1>

          <p>
            Cadastre e gerencie convênios odontológicos,
            contatos e condições de repasse.
          </p>
        </div>

        <div className="convenios-counter">
          <strong>
            {paginacao.total}
          </strong>

          <span>
            {paginacao.total ===
            1
              ? "convênio encontrado"
              : "convênios encontrados"}
          </span>
        </div>
      </header>

      {mensagem && (
        <div className="convenios-alert convenios-alert--success">
          {mensagem}
        </div>
      )}

      {erro && (
        <div
          className="convenios-alert convenios-alert--error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {podeGerenciar && (
        <section
          id="formulario-convenio"
          className="convenios-card"
        >
          <div className="convenios-section-title">
            <div>
              <h2>
                {convenioEmEdicao
                  ? "Editar convênio"
                  : "Novo convênio"}
              </h2>

              <p>
                Nome e situação são obrigatórios.
              </p>
            </div>

            {convenioEmEdicao && (
              <button
                type="button"
                className="convenios-button convenios-button--secondary"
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
              salvarConvenio
            }
          >
            <div className="convenios-form-grid">
              <label className="convenios-field convenios-field--large">
                <span>
                  Nome do convênio *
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
                  placeholder="Ex.: Unimed Odonto"
                />
              </label>

              <label className="convenios-field">
                <span>
                  CNPJ
                </span>

                <input
                  inputMode="numeric"
                  value={
                    formulario.cnpj
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "cnpj",
                      formatarCnpj(
                        event.target
                          .value,
                      ),
                    )
                  }
                  placeholder="00.000.000/0000-00"
                />
              </label>

              <label className="convenios-field">
                <span>
                  Telefone
                </span>

                <input
                  inputMode="tel"
                  value={
                    formulario.telefone
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "telefone",
                      formatarTelefone(
                        event.target
                          .value,
                      ),
                    )
                  }
                  placeholder="(00) 00000-0000"
                />
              </label>

              <label className="convenios-field convenios-field--large">
                <span>
                  E-mail
                </span>

                <input
                  type="email"
                  value={
                    formulario.email
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "email",
                      event.target
                        .value,
                    )
                  }
                  placeholder="contato@convenio.com.br"
                />
              </label>

              <label className="convenios-field">
                <span>
                  Percentual de repasse
                </span>

                <div className="convenios-percentual">
                  <input
                    type="number"
                    min={
                      0
                    }
                    max={
                      100
                    }
                    step="0.01"
                    value={
                      formulario.percentualRepasse
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarCampo(
                        "percentualRepasse",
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

              <label className="convenios-field">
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
                    Ativo
                  </option>

                  <option value="false">
                    Inativo
                  </option>
                </select>
              </label>
            </div>

            <div className="convenios-form-actions">
              <button
                type="button"
                className="convenios-button convenios-button--secondary"
                onClick={() => {
                  limparFormulario();
                  limparAvisos();
                }}
              >
                Limpar
              </button>

              <button
                type="submit"
                className="convenios-button convenios-button--primary"
                disabled={
                  salvando
                }
              >
                {salvando
                  ? "Salvando..."
                  : convenioEmEdicao
                    ? "Atualizar convênio"
                    : "Cadastrar convênio"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="convenios-card">
        <div className="convenios-section-title">
          <div>
            <h2>
              Convênios cadastrados
            </h2>

            <p>
              Pesquise por nome, CNPJ, telefone ou e-mail.
            </p>
          </div>

          {!podeGerenciar && (
            <span className="convenios-readonly">
              Acesso somente para consulta
            </span>
          )}
        </div>

        <form
          className="convenios-search"
          onSubmit={
            pesquisarConvenios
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
            placeholder="Pesquisar convênios"
          />

          <button
            type="submit"
            className="convenios-button convenios-button--primary"
          >
            Pesquisar
          </button>

          <button
            type="button"
            className="convenios-button convenios-button--secondary"
            onClick={
              limparPesquisa
            }
          >
            Limpar pesquisa
          </button>
        </form>

        {carregando ? (
          <div className="convenios-empty">
            Carregando convênios...
          </div>
        ) : itens.length ===
          0 ? (
          <div className="convenios-empty">
            Nenhum convênio encontrado.
          </div>
        ) : (
          <>
            <div className="convenios-table-wrapper">
              <table className="convenios-table">
                <thead>
                  <tr>
                    <th>
                      Convênio
                    </th>

                    <th>
                      Contato
                    </th>

                    <th>
                      CNPJ
                    </th>

                    <th>
                      Repasse
                    </th>

                    <th>
                      Situação
                    </th>

                    {podeGerenciar && (
                      <th>
                        Ações
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {itens.map(
                    (
                      convenio,
                    ) => (
                      <tr
                        key={
                          convenio.id
                        }
                      >
                        <td>
                          <strong>
                            {convenio.nome}
                          </strong>

                          <small>
                            {convenio.email ||
                              "E-mail não informado"}
                          </small>
                        </td>

                        <td>
                          {convenio.telefone
                            ? formatarTelefone(
                                convenio.telefone,
                              )
                            : "Não informado"}
                        </td>

                        <td>
                          {convenio.cnpj
                            ? formatarCnpj(
                                convenio.cnpj,
                              )
                            : "Não informado"}
                        </td>

                        <td>
                          {formatarPercentual(
                            convenio.percentualRepasse,
                          )}
                        </td>

                        <td>
                          <span
                            className={
                              convenio.ativo
                                ? "convenios-status convenios-status--ativo"
                                : "convenios-status convenios-status--inativo"
                            }
                          >
                            {convenio.ativo
                              ? "Ativo"
                              : "Inativo"}
                          </span>
                        </td>

                        {podeGerenciar && (
                          <td>
                            <div className="convenios-actions">
                              <button
                                type="button"
                                className="convenios-action convenios-action--edit"
                                onClick={() =>
                                  editarConvenio(
                                    convenio,
                                  )
                                }
                              >
                                Editar
                              </button>

                              <button
                                type="button"
                                className="convenios-action convenios-action--delete"
                                disabled={
                                  excluindoId ===
                                  convenio.id
                                }
                                onClick={() =>
                                  void removerConvenio(
                                    convenio,
                                  )
                                }
                              >
                                {excluindoId ===
                                convenio.id
                                  ? "Excluindo..."
                                  : "Excluir"}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            <footer className="convenios-pagination">
              <span>
                Página{" "}
                <strong>
                  {paginacao.pagina}
                </strong>{" "}
                de{" "}
                <strong>
                  {paginacao.totalPaginas}
                </strong>
              </span>

              <div>
                <button
                  type="button"
                  className="convenios-button convenios-button--secondary"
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
                  className="convenios-button convenios-button--secondary"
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

export default Convenios;