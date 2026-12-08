import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  obterRecursoPorRota,
} from "../utils/permissoes";

import {
  obterRotaInicialUsuario,
  usuarioPodeAcessarIndividual,
} from "../utils/permissoes-usuario";

import type {
  PerfilUsuario,
} from "../types/auth";

interface AuthorizedRouteProps {
  perfisPermitidos:
    PerfilUsuario[];
}

function AuthorizedRoute({
  perfisPermitidos,
}: AuthorizedRouteProps) {
  const location =
    useLocation();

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

  const areaEfetiva =
    areaAtiva ||
    usuario
      .areaInicialEfetiva;

  const rotaInicial =
    obterRotaInicialUsuario(
      usuario.perfil,
      areaEfetiva,
      usuario.modulosPermitidos,
    );

  if (
    !perfisPermitidos.includes(
      usuario.perfil,
    )
  ) {
    return (
      <Navigate
        to={
          rotaInicial
        }
        replace
      />
    );
  }

  if (
    !usuario
      .areasAcesso
      .includes(
        areaEfetiva,
      )
  ) {
    return (
      <Navigate
        to={obterRotaInicialUsuario(
          usuario.perfil,
          usuario
            .areaInicialEfetiva,
          usuario.modulosPermitidos,
        )}
        replace
      />
    );
  }

  const recurso =
    obterRecursoPorRota(
      location.pathname,
    );

  if (
    recurso &&
    !usuarioPodeAcessarIndividual(
      usuario.perfil,
      recurso,
      areaEfetiva,
      usuario.modulosPermitidos,
    )
  ) {
    return (
      <Navigate
        to={
          rotaInicial
        }
        replace
      />
    );
  }

  return <Outlet />;
}

export default AuthorizedRoute;