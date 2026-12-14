import {
  FiLoader,
  FiShield,
} from "react-icons/fi";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../services/tenant-contexto";

import "./protected-route.css";

function ProtectedRoute() {
  const location =
    useLocation();

  const {
    autenticado,
    carregandoSessao,
    usuario,
    contextoTenant,
  } =
    useAuth();

  if (
    carregandoSessao
  ) {
    return (
      <main className="protected-route-loading">
        <div className="protected-route-loading-card">
          <span className="protected-route-shield">
            <FiShield />
          </span>

          <FiLoader className="protected-route-spinner" />

          {/* Varredura 9: sem contexto ainda, não mostrar a caixa
              genérica "Sistema da clínica" — só o carregamento. */}
          {contextoTenant ? (
            <strong>
              {nomeClinicaExibicao(contextoTenant)}
            </strong>
          ) : null}

          <p>
            Validando sua sessão...
          </p>
        </div>
      </main>
    );
  }

  if (
    autenticado &&
    usuario?.exigirTrocaSenha &&
    location.pathname !== "/login"
  ) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (
    !autenticado
  ) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          origem:
            location.pathname,
        }}
      />
    );
  }

  return <Outlet />;
}

export default ProtectedRoute;