import {
  Navigate,
} from "react-router-dom";

import type {
  ReactNode,
} from "react";

import {
  useAuth,
} from "../contexts/AuthContext";

export default function ProtectedRoute({
  children,
}: {
  children: ReactNode;
}) {
  const {
    usuario,
    carregando,
  } =
    useAuth();

  if (carregando) {
    return (
      <div className="splash">
        <div className="brand-mark">
          A
        </div>

        <span>
          Agenda da clínica
        </span>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (
    usuario.exigirTrocaSenha
  ) {
    return (
      <Navigate
        to="/primeiro-acesso"
        replace
      />
    );
  }

  return children;
}
