import {
  useState,
} from "react";

import {
  FiChevronDown,
  FiGrid,
  FiMenu,
} from "react-icons/fi";

import {
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

import Sidebar from "../components/Sidebar";

import GuiaTela from "../components/GuiaTela";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../services/tenant-contexto";

import {
  obterRecursoPorRota,
} from "../utils/permissoes";

import {
  obterRotaInicialUsuario,
  usuarioPodeAcessarIndividual,
} from "../utils/permissoes-usuario";

import type {
  AreaSistema,
} from "../types/auth";

import "./app-layout.css";

const nomesArea:
  Record<
    AreaSistema,
    string
  > = {
    HARMONIZACAO:
      "Harmoniza\u00e7\u00e3o",

    ODONTOLOGIA:
      "Odontologia",
  };

// Rotas que existem nos dois ambientes mas não têm recurso no mapa
// de permissões (perfil já autorizado para estar nelas).
const rotasAmbosAmbientes = [
  "/orcamentos",
  "/configuracoes/aparencia",
];

function AppLayout() {
  const navigate =
    useNavigate();

  const location =
    useLocation();

  const {
    usuario,
    areaAtiva,
    definirAreaAtiva,
    contextoTenant,
  } =
    useAuth();

  const [
    menuAberto,
    setMenuAberto,
  ] =
    useState(false);

  const areaEfetiva:
    AreaSistema =
      areaAtiva ||
      usuario
        ?.areaInicialEfetiva ||
      "HARMONIZACAO";

  const areasDisponiveis:
    AreaSistema[] =
      usuario
        ?.areasAcesso ||
      [];

  const permiteTroca =
    areasDisponiveis.length >
    1;

  function trocarArea(
    novaArea:
      AreaSistema,
  ) {
    if (
      !usuario ||
      !usuario
        .areasAcesso
        .includes(
          novaArea,
        )
    ) {
      return;
    }

    definirAreaAtiva(
      novaArea,
    );

    // Regra da troca de ambiente (Odontologia <-> Harmonização):
    // - se o módulo atual existe e é acessível no outro ambiente,
    //   permanece nele (só o pathname; parâmetros da URL são
    //   descartados para não reabrir formulário pré-preenchido
    //   com dados da área anterior);
    // - detalhe de paciente (/pacientes/:id) volta para a lista
    //   de pacientes do novo ambiente, pois o registro é da
    //   área anterior;
    // - módulo exclusivo de um ambiente (ex.: Laboratório de
    //   Prótese e Ortodontia, só Odontologia) ou rota sem módulo
    //   conhecido vai para a rota inicial do novo ambiente
    //   (Dashboard ou equivalente do perfil).
    // O <Outlet key={areaEfetiva}> abaixo remonta a página na
    // troca, para recarregar os dados já no novo ambiente.
    const caminhoAtual =
      location.pathname;

    let destino:
      string | null =
      null;

    if (
      caminhoAtual.startsWith(
        "/pacientes/",
      )
    ) {
      destino =
        "/pacientes";
    } else if (
      rotasAmbosAmbientes.includes(
        caminhoAtual,
      )
    ) {
      destino =
        caminhoAtual;
    } else {
      const recurso =
        obterRecursoPorRota(
          caminhoAtual,
        );

      if (
        recurso &&
        usuarioPodeAcessarIndividual(
          usuario.perfil,
          recurso,
          novaArea,
          usuario.modulosPermitidos,
        )
      ) {
        destino =
          caminhoAtual;
      }
    }

    navigate(
      destino ||
        obterRotaInicialUsuario(
          usuario.perfil,
          novaArea,
          usuario.modulosPermitidos,
        ),
      {
        replace:
          true,
      },
    );

    setMenuAberto(
      false,
    );
  }

  return (
    <div className="app-layout">
      <Sidebar
        aberto={
          menuAberto
        }
        aoFechar={() =>
          setMenuAberto(
            false,
          )
        }
      />

      {menuAberto && (
        <button
          type="button"
          className="app-layout-overlay"
          aria-label="Fechar menu"
          onClick={() =>
            setMenuAberto(
              false,
            )
          }
        />
      )}

      <div className="app-layout-content">
        <header className="app-mobile-header">
          <button
            type="button"
            onClick={() =>
              setMenuAberto(
                true,
              )
            }
            aria-label="Abrir menu"
          >
            <FiMenu />
          </button>

          <div className="app-mobile-brand">
            <strong>
              {nomeClinicaExibicao(contextoTenant)}
            </strong>

            <span>
              {
                nomesArea[
                  areaEfetiva
                ]
              }
            </span>
          </div>

          {permiteTroca && (
            <label className="app-mobile-area-select">
              <select
                value={
                  areaEfetiva
                }
                aria-label="Selecionar ambiente"
                onChange={(
                  event,
                ) =>
                  trocarArea(
                    event
                      .target
                      .value as
                      AreaSistema,
                  )
                }
              >
                {areasDisponiveis.map(
                  (
                    area,
                  ) => (
                    <option
                      key={
                        area
                      }
                      value={
                        area
                      }
                    >
                      {
                        nomesArea[
                          area
                        ]
                      }
                    </option>
                  ),
                )}
              </select>

              <FiChevronDown />
            </label>
          )}
        </header>

        <header className="app-environment-header">
          <div className="app-environment-identification">
            <span className="app-environment-icon">
              <FiGrid />
            </span>

            <div>
              <small>
                Ambiente atual
              </small>

              <strong>
                {
                  nomesArea[
                    areaEfetiva
                  ]
                }
              </strong>
            </div>
          </div>

          {permiteTroca ? (
            <label className="app-environment-selector">
              <span>
                Trocar ambiente
              </span>

              <div>
                <select
                  value={
                    areaEfetiva
                  }
                  onChange={(
                    event,
                  ) =>
                    trocarArea(
                      event
                        .target
                        .value as
                        AreaSistema,
                    )
                  }
                >
                  {areasDisponiveis.map(
                    (
                      area,
                    ) => (
                      <option
                        key={
                          area
                        }
                        value={
                          area
                        }
                      >
                        {
                          nomesArea[
                            area
                          ]
                        }
                      </option>
                    ),
                  )}
                </select>

                <FiChevronDown />
              </div>
            </label>
          ) : (
            <span className="app-environment-single">
              Ambiente definido pelo acesso
            </span>
          )}
        </header>

        {/* Faixa do guia de tela: botão/cartão sempre no fluxo aqui,
            empurrando a página — nunca flutuante sobre o conteúdo
            (cobria ao rolar/com dados reais, varredura 7). */}
        <div
          id="guia-tela-slot"
          className="guia-tela-slot"
        />

        <Outlet
          key={
            areaEfetiva
          }
        />

        <GuiaTela />
      </div>
    </div>
  );
}

export default AppLayout;