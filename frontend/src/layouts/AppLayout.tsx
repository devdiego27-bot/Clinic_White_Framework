import {
  useEffect,
  useRef,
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

import {
  confirmarDescartarAlteracoes,
  temAlteracoesNaoSalvas,
} from "../utils/use-alteracoes-nao-salvas";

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

  // Navegação (varredura 10): página nova começa no topo (título
  // cortado ao navegar com a página rolada) e o menu mobile fecha
  // em qualquer navegação, não só no clique do item do menu.
  // Voltar/avançar do navegador mantém a rolagem restaurada pelo
  // próprio navegador apenas fora deste efeito de troca de rota
  // interna; âncoras (#...) não são resetadas.
  const primeiraRotaRef = useRef(true);
  useEffect(() => {
    setMenuAberto(false);
    if (primeiraRotaRef.current) {
      primeiraRotaRef.current = false;
      return;
    }
    if (location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document
      .querySelector(".app-layout-content")
      ?.scrollTo({ top: 0, left: 0 });
  }, [location.pathname, location.hash]);

  // Alterações não salvas: clique em link interno com formulário
  // sujo pede confirmação interna antes de descartar (o hook
  // useAlteracoesNaoSalvas registra os formulários principais).
  useEffect(() => {
    async function interceptar(evento: MouseEvent) {
      if (!temAlteracoesNaoSalvas()) return;
      const alvo = (evento.target as HTMLElement | null)?.closest?.(
        'a[href^="/"]',
      ) as HTMLAnchorElement | null;
      if (!alvo || alvo.target === "_blank") return;
      const destino = new URL(alvo.href, window.location.origin);
      if (destino.pathname === location.pathname) return;
      evento.preventDefault();
      evento.stopPropagation();
      const descartar = await confirmarDescartarAlteracoes(
        "sair desta tela",
      );
      if (descartar) {
        navigate(`${destino.pathname}${destino.search}${destino.hash}`);
      }
    }
    document.addEventListener("click", interceptar, true);
    return () => document.removeEventListener("click", interceptar, true);
  }, [location.pathname, navigate]);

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

  async function trocarArea(
    novaArea:
      AreaSistema,
  ) {
    if (
      !usuario ||
      !usuario
        .areasAcesso
        .includes(
          novaArea,
        ) ||
      novaArea === areaEfetiva
    ) {
      return;
    }

    // Trocar de área no meio de um formulário (varredura 10):
    // orientação clara em vez de bloqueio mudo/perda silenciosa —
    // a tela remonta no novo ambiente e o que não foi salvo some.
    if (temAlteracoesNaoSalvas()) {
      const descartar = await confirmarDescartarAlteracoes(
        `trocar para ${nomesArea[novaArea]}`,
      );
      if (!descartar) {
        // O select volta sozinho ao valor controlado (área atual).
        return;
      }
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
                  void trocarArea(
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
                    void trocarArea(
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

        {/* Varredura 11: o conteúdo da tela vive num <main> único.
            Sem ele, telas cuja raiz é <div> (ficha do paciente,
            Marketing) escapavam das regras `main ...` do design
            system (campo, tabela, cartão, sticky) e despadronizavam
            das vizinhas. */}
        <main className="app-layout-main">
          <Outlet
            key={
              areaEfetiva
            }
          />
        </main>

        <GuiaTela />
      </div>
    </div>
  );
}

export default AppLayout;