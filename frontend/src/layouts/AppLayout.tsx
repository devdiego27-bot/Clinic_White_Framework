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
  useNavigate,
} from "react-router-dom";

import Sidebar from "../components/Sidebar";

import AssistenteMarcellaERP from "../components/AssistenteMarcellaERP";
import {
  useAuth,
} from "../contexts/AuthContext";

import {
  obterRotaInicialUsuario,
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

function AppLayout() {
  const navigate =
    useNavigate();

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

    navigate(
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
              {contextoTenant?.tema.nomeExibicao?.trim() ||
                contextoTenant?.nomeSistema?.trim() ||
                "Marcella ERP"}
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

        <Outlet />
        <AssistenteMarcellaERP />
      </div>
    </div>
  );
}

export default AppLayout;