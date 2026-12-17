import {
  lazy,
  Suspense,
} from "react";

import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import AuthorizedRoute from "./components/AuthorizedRoute";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";

import AuthProvider, {
  useAuth,
} from "./contexts/AuthContext";

import AppLayout from "./layouts/AppLayout";

import {
  modulosPublicados,
} from "./modules/modulos-publicados";

import Agenda from "./pages/Agenda";
import Auditoria from "./pages/Auditoria";
import CentralConfirmacoes from "./pages/CentralConfirmacoes";
import ConstrutorIA from "./pages/ConstrutorIA";
import DashboardFinanceiro from "./pages/DashboardFinanceiro";
import GestaoFinanceira from "./pages/GestaoFinanceira";
import ProducaoRepasse from "./pages/ProducaoRepasse";
import Relatorios from "./pages/Relatorios";
import Marketing from "./pages/Marketing";
import MetaCallback from "./pages/Marketing/MetaCallback";
import Login from "./pages/Login";
import PacienteDetalhes from "./pages/PacienteDetalhes";
import Pacientes from "./pages/Pacientes";
import Orcamentos from "./pages/Orcamentos";
import PaginaOrtodontia from "./pages/Ortodontia";
import PaginaLaboratorioProtese from "./pages/LaboratorioProtese";
import PainelDono from "./pages/PainelDono";
import Usuarios from "./pages/Usuarios";
import Aparencia from "./pages/Aparencia";
import PaginaWhatsApp from "./pages/WhatsApp";

import {
  obterRotaInicialUsuario,
} from "./utils/permissoes-usuario";

const DashboardPacientes =
  lazy(
    () =>
      import(
        "./pages/DashboardPacientes"
      ),
  );
function RedirecionamentoInicial() {
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  if (!usuario) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  return (
    <Navigate
      to={obterRotaInicialUsuario(
        usuario.perfil,
        areaAtiva ||
          usuario
            .areaInicialEfetiva,
        usuario.modulosPermitidos,
      )}
      replace
    />
  );
}

/**
 * Envolve as telas internas: exceção de render em qualquer página
 * mostra mensagem com "Tentar novamente" (mantendo menu e topo),
 * em vez de página branca. Trocar de rota limpa o erro.
 */
function FronteiraDeErroDaRota() {
  const { pathname } = useLocation();

  return (
    <ErrorBoundary resetKey={pathname}>
      <Outlet />
    </ErrorBoundary>
  );
}

function AppRoutes() {
  const construtorIaHabilitado =
    import.meta.env
      .VITE_AI_BUILDER_ENABLED ===
    "true";

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <ErrorBoundary>
              <Login />
            </ErrorBoundary>
          }
        />

        {/* Painel do Diego (super-admin do framework): login próprio,
            fora do ProtectedRoute/AppLayout das clínicas. */}
        <Route
          path="/painel-dono"
          element={
            <ErrorBoundary>
              <PainelDono />
            </ErrorBoundary>
          }
        />

        <Route
          path="/painel-dono/tenants/:id"
          element={
            <ErrorBoundary>
              <PainelDono />
            </ErrorBoundary>
          }
        />

        <Route
          element={
            <ProtectedRoute />
          }
        >
          <Route
            element={
              <AppLayout />
            }
          >
          <Route
            element={
              <FronteiraDeErroDaRota />
            }
          >
            <Route
              path="/"
              element={
                <RedirecionamentoInicial />
              }
            />
            <Route
              path="/configuracoes/aparencia"
              element={<Aparencia />}
            />

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "RECEPCAO",
                    "FINANCEIRO",
                  ]}
                />
              }
            >
              <Route
                path="/dashboard-pacientes"
                element={
                  <Suspense
                    fallback={
                      <div>
                        Carregando dashboard...
                      </div>
                    }
                  >
                    <DashboardPacientes />
                  </Suspense>
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "FINANCEIRO",
                  ]}
                />
              }
            >
              <Route
                path="/dashboard"
                element={
                  <DashboardFinanceiro />
                }
              />

              <Route
                path="/financeiro"
                element={
                  <GestaoFinanceira />
                }
              />
              <Route
                path="/relatorios"
                element={
                  <Relatorios />
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "FINANCEIRO",
                    "PROFISSIONAL",
                  ]}
                />
              }
            >
              <Route
                path="/producao-repasse"
                element={
                  <ProducaoRepasse />
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "RECEPCAO",
                    "PROFISSIONAL",
                  ]}
                />
              }
            >
              <Route
                path="/agenda"
                element={
                  <Agenda />
                }
              />
            </Route>

            {/* A tela de Atendimento foi removida (decisão do Diego,
                2026-12-12): cada módulo segue seu processo natural e
                cada tela tem seu guia passo a passo. Links antigos
                caem no dashboard. */}
            <Route
              path="/atendimento"
              element={
                <Navigate
                  to="/dashboard"
                  replace
                />
              }
            />

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "RECEPCAO",
                    "PROFISSIONAL",
                  ]}
                />
              }
            >
              <Route
                path="/ortodontia"
                element={
                  <PaginaOrtodontia />
                }
              />

              <Route
                path="/laboratorio-protese"
                element={
                  <PaginaLaboratorioProtese />
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "RECEPCAO",
                  ]}
                />
              }
            >
              <Route
                path="/confirmacoes"
                element={
                  <CentralConfirmacoes />
                }
              />

              <Route
                path="/whatsapp"
                element={
                  <PaginaWhatsApp />
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "RECEPCAO",
                    "PROFISSIONAL",
                    "FINANCEIRO",
                  ]}
                />
              }
            >
              
              <Route
                path="/pacientes"
                element={
                  <Pacientes />
                }
              />

              <Route
                path="/pacientes/:id"
                element={
                  <PacienteDetalhes />
                }
              />

              <Route
                path="/orcamentos"
                element={
                  <Orcamentos />
                }
              />
            </Route>

            {modulosPublicados.map(
              (
                modulo,
              ) => {
                const Componente =
                  modulo.Componente;

                return (
                  <Route
                    key={
                      modulo.recurso
                    }
                    element={
                      <AuthorizedRoute
                        perfisPermitidos={[
                          ...modulo
                            .perfisVisualizar,
                        ]}
                      />
                    }
                  >
                    <Route
                      path={
                        modulo.rota
                      }
                      element={
                        <Suspense
                          fallback={
                            <div>
                              Carregando módulo...
                            </div>
                          }
                        >
                          <Componente />
                        </Suspense>
                      }
                    />
                  </Route>
                );
              },
            )}

            {/* Marketing: qualquer perfil com subpermissao
                explicita; AuthorizedRoute barra sem ela. */}
            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                    "PROFISSIONAL",
                    "RECEPCAO",
                    "FINANCEIRO",
                  ]}
                />
              }
            >
              <Route
                path="/marketing"
                element={
                  <Marketing />
                }
              />
            </Route>

            <Route
              element={
                <AuthorizedRoute
                  perfisPermitidos={[
                    "ADMIN",
                  ]}
                />
              }
            >
              <Route
                path="/marketing/meta/callback"
                element={
                  <MetaCallback />
                }
              />

              <Route
                path="/usuarios"
                element={
                  <Usuarios />
                }
              />

              <Route
                path="/auditoria"
                element={
                  <Auditoria />
                }
              />

              {construtorIaHabilitado && (
                <Route
                  path="/construtor-ia"
                  element={
                    <ConstrutorIA />
                  }
                />
              )}
            </Route>
          </Route>
          </Route>
        </Route>

        <Route
          path="*"
          element={
            <RedirecionamentoInicial />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
