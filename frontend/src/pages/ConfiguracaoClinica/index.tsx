import {
  useEffect,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";
import Swal from "sweetalert2";

import {
  FiAlertTriangle,
  FiCheck,
  FiGrid,
  FiLayers,
  FiRefreshCw,
  FiSave,
  FiSettings,
  FiShield,
} from "react-icons/fi";

import {
  atualizarConfiguracaoClinica,
  buscarConfiguracaoClinica,
} from "../../services/configuracao-clinica";

import type {
  ConfiguracaoClinicaAdministrativa,
  ModoClinica,
} from "../../types/configuracao-clinica";

import "./configuracao-clinica.css";

interface ErroApi {
  erro?: string;
}

interface OpcaoModo {
  valor:
    ModoClinica;

  titulo:
    string;

  subtitulo:
    string;

  descricao:
    string;

  itens:
    string[];
}

const opcoesModo:
  OpcaoModo[] = [
    {
      valor:
        "HARMONIZACAO",

      titulo:
        "Harmonização",

      subtitulo:
        "Ambiente atual",

      descricao:
        "Mantém o sistema direcionado exclusivamente aos atendimentos de harmonização facial e estética.",

      itens: [
        "Módulos atuais preservados",
        "Usuários de harmonização mantêm acesso",
        "Seletor de ambiente permanece oculto",
      ],
    },
    {
      valor:
        "ODONTOLOGIA",

      titulo:
        "Odontologia",

      subtitulo:
        "Operação separada",

      descricao:
        "Configura a clínica para utilizar somente o ambiente odontológico.",

      itens: [
        "Somente usuários com permissão odontológica",
        "Harmonização deixa de ser o ambiente ativo",
        "Módulos odontológicos ainda serão construídos",
      ],
    },
    {
      valor:
        "AMBOS",

      titulo:
        "Harmonização e Odontologia",

      subtitulo:
        "Clínica integrada",

      descricao:
        "Habilita os dois ambientes no mesmo Marcella ERP, respeitando as permissões individuais de cada usuário.",

      itens: [
        "Seletor de ambiente habilitado",
        "Pacientes e gestão compartilhados",
        "Registros clínicos separados por área",
      ],
    },
  ];

function obterMensagemErro(
  error:
    unknown,
) {
  if (
    axios.isAxiosError<ErroApi>(
      error,
    )
  ) {
    return (
      error.response
        ?.data
        ?.erro ||
      "Não foi possível concluir a operação."
    );
  }

  return "Não foi possível concluir a operação.";
}

function ConfiguracaoClinica() {
  const [
    configuracao,
    setConfiguracao,
  ] =
    useState<ConfiguracaoClinicaAdministrativa | null>(
      null,
    );

  const [
    nomeSistema,
    setNomeSistema,
  ] =
    useState(
      "",
    );

  const [
    modoSelecionado,
    setModoSelecionado,
  ] =
    useState<ModoClinica>(
      "HARMONIZACAO",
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
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  async function carregar() {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const dados =
        await buscarConfiguracaoClinica();

      setConfiguracao(
        dados,
      );

      setNomeSistema(
        dados.nomeSistema,
      );

      setModoSelecionado(
        dados.modoClinica,
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(() => {
    void carregar();
  }, []);

  async function salvar(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const nome =
      nomeSistema.trim();

    if (
      nome.length <
      2
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Nome inválido",

        text:
          "Informe um nome com pelo menos 2 caracteres.",
      });

      return;
    }

    const opcao =
      opcoesModo.find(
        (
          item,
        ) =>
          item.valor ===
          modoSelecionado,
      );

    const confirmacao =
      await Swal.fire({
        icon:
          modoSelecionado ===
          "HARMONIZACAO"
            ? "question"
            : "warning",

        title:
          "Confirmar configuração?",

        html:
          `A clínica será configurada como <strong>${opcao?.titulo || modoSelecionado}</strong>.<br><br>A sessão será atualizada automaticamente.`,

        showCancelButton:
          true,

        confirmButtonText:
          "Confirmar alteração",

        cancelButtonText:
          "Cancelar",

        confirmButtonColor:
          "#c6a96b",
      });

    if (
      !confirmacao
        .isConfirmed
    ) {
      return;
    }

    try {
      setSalvando(
        true,
      );

      const resposta =
        await atualizarConfiguracaoClinica({
          nomeSistema:
            nome,

          modoClinica:
            modoSelecionado,
        });

      await Swal.fire({
        icon:
          "success",

        title:
          "Configuração atualizada",

        text:
          resposta.mensagem,

        timer:
          2200,

        showConfirmButton:
          false,
      });

      window.location.assign(
        "/",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      await Swal.fire({
        icon:
          "error",

        title:
          "Alteração não concluída",

        text:
          obterMensagemErro(
            error,
          ),
      });
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  const existemAlteracoes =
    Boolean(
      configuracao &&
      (
        configuracao.nomeSistema !==
          nomeSistema.trim() ||
        configuracao.modoClinica !==
          modoSelecionado
      ),
    );

  if (
    carregando
  ) {
    return (
      <main className="clinic-config-page">
        <div className="clinic-config-loading">
          <FiRefreshCw />

          <strong>
            Carregando configuração...
          </strong>
        </div>
      </main>
    );
  }

  return (
    <main className="clinic-config-page">
      <header className="clinic-config-header">
        <div>
          <span className="clinic-config-eyebrow">
            Administração
          </span>

          <h1>
            Configuração da clínica
          </h1>

          <p>
            Defina quais ambientes estarão oficialmente habilitados no Marcella ERP.
          </p>
        </div>

        <span className="clinic-config-header-icon">
          <FiSettings />
        </span>
      </header>

      {erro && (
        <section className="clinic-config-error">
          <FiAlertTriangle />

          <div>
            <strong>
              Não foi possível carregar
            </strong>

            <p>
              {erro}
            </p>

            <button
              type="button"
              onClick={() =>
                void carregar()
              }
            >
              Tentar novamente
            </button>
          </div>
        </section>
      )}

      {!erro && configuracao && (
        <form
          onSubmit={
            salvar
          }
        >
          <section className="clinic-config-current">
            <div className="clinic-config-current-icon">
              <FiShield />
            </div>

            <div>
              <span>
                Configuração atual
              </span>

              <strong>
                {
                  opcoesModo.find(
                    (
                      item,
                    ) =>
                      item.valor ===
                      configuracao
                        .modoClinica,
                  )?.titulo
                }
              </strong>

              <small>
                Áreas habilitadas:{" "}
                {configuracao
                  .areasHabilitadas
                  .map(
                    (
                      area,
                    ) =>
                      area ===
                      "HARMONIZACAO"
                        ? "Harmonização"
                        : "Odontologia",
                  )
                  .join(" e ")}
              </small>
            </div>
          </section>

          <section className="clinic-config-name-card">
            <div>
              <FiGrid />

              <div>
                <strong>
                  Identificação do sistema
                </strong>

                <p>
                  Nome exibido na configuração administrativa.
                </p>
              </div>
            </div>

            <label>
              <span>
                Nome do sistema
              </span>

              <input
                type="text"
                maxLength={
                  80
                }
                value={
                  nomeSistema
                }
                onChange={(
                  event,
                ) =>
                  setNomeSistema(
                    event
                      .target
                      .value,
                  )
                }
              />
            </label>
          </section>

          <section className="clinic-config-section">
            <div className="clinic-config-section-title">
              <div>
                <span>
                  Modelo de funcionamento
                </span>

                <h2>
                  Escolha os ambientes da clínica
                </h2>
              </div>

              <FiLayers />
            </div>

            <div className="clinic-config-options">
              {opcoesModo.map(
                (
                  opcao,
                ) => {
                  const selecionada =
                    modoSelecionado ===
                    opcao.valor;

                  return (
                    <button
                      key={
                        opcao.valor
                      }
                      type="button"
                      className={`clinic-config-option ${
                        selecionada
                          ? "clinic-config-option-selected"
                          : ""
                      }`}
                      onClick={() =>
                        setModoSelecionado(
                          opcao.valor,
                        )
                      }
                    >
                      <div className="clinic-config-option-top">
                        <span className="clinic-config-radio">
                          {selecionada && (
                            <FiCheck />
                          )}
                        </span>

                        <span className="clinic-config-option-status">
                          {opcao.subtitulo}
                        </span>
                      </div>

                      <h3>
                        {opcao.titulo}
                      </h3>

                      <p>
                        {opcao.descricao}
                      </p>

                      <ul>
                        {opcao.itens.map(
                          (
                            item,
                          ) => (
                            <li
                              key={
                                item
                              }
                            >
                              <FiCheck />

                              <span>
                                {item}
                              </span>
                            </li>
                          ),
                        )}
                      </ul>
                    </button>
                  );
                },
              )}
            </div>
          </section>

          {modoSelecionado !==
            "HARMONIZACAO" && (
            <section className="clinic-config-warning">
              <FiAlertTriangle />

              <div>
                <strong>
                  Atenção antes de habilitar
                </strong>

                <p>
                  Os módulos odontológicos específicos ainda serão construídos. Usuários sem permissão para Odontologia poderão perder o acesso efetivo quando a clínica funcionar somente nesse ambiente.
                </p>
              </div>
            </section>
          )}

          <footer className="clinic-config-actions">
            <div>
              {existemAlteracoes ? (
                <>
                  <span className="clinic-config-unsaved" />

                  Existem alterações não salvas
                </>
              ) : (
                <>
                  <FiCheck />

                  Configuração sincronizada
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={
                salvando ||
                !existemAlteracoes
              }
            >
              {salvando ? (
                <FiRefreshCw />
              ) : (
                <FiSave />
              )}

              {salvando
                ? "Salvando..."
                : "Salvar configuração"}
            </button>
          </footer>
        </form>
      )}
    </main>
  );
}

export default ConfiguracaoClinica;