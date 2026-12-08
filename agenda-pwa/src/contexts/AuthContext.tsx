import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  ReactNode,
} from "react";

import api from "../services/api";

import {
  limparSessao,
  obterToken,
  obterUsuario,
  salvarSessao,
  salvarUsuario,
} from "../services/storage";

import type {
  RespostaLogin,
  RespostaUsuario,
  Usuario,
} from "../types/auth";

interface AuthContextType {
  usuario:
    Usuario | null;

  carregando: boolean;

  entrar: (
    email: string,
    senha: string,
  ) => Promise<Usuario>;

  atualizarUsuario:
    (
      usuario: Usuario,
    ) => void;

  sair:
    () => void;
}

const AuthContext =
  createContext<
    AuthContextType | undefined
  >(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [
    usuario,
    setUsuario,
  ] =
    useState<Usuario | null>(
      obterUsuario(),
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  function sair() {
    limparSessao();
    setUsuario(null);
  }

  function atualizarUsuario(
    novoUsuario: Usuario,
  ) {
    salvarUsuario(
      novoUsuario,
    );

    setUsuario(
      novoUsuario,
    );
  }

  async function entrar(
    email: string,
    senha: string,
  ) {
    const response =
      await api.post<RespostaLogin>(
        "/auth/login",
        {
          email:
            email
              .trim()
              .toLowerCase(),

          senha,
        },
      );

    salvarSessao(
      response.data.token,
      response.data.usuario,
      response.data
        .configuracaoClinica,
    );

    setUsuario(
      response.data.usuario,
    );

    return response.data.usuario;
  }

  useEffect(() => {
    async function validar() {
      const token =
        obterToken();

      if (!token) {
        setCarregando(false);
        return;
      }

      try {
        const response =
          await api.get<RespostaUsuario>(
            "/auth/me",
          );

        atualizarUsuario(
          response.data.usuario,
        );
      } catch {
        sair();
      } finally {
        setCarregando(false);
      }
    }

    void validar();

    const expirada = () => {
      setUsuario(null);
      setCarregando(false);
    };

    window.addEventListener(
      "marcella:session-expired",
      expirada,
    );

    return () => {
      window.removeEventListener(
        "marcella:session-expired",
        expirada,
      );
    };
  }, []);

  const value =
    useMemo(
      () => ({
        usuario,
        carregando,
        entrar,
        atualizarUsuario,
        sair,
      }),
      [
        usuario,
        carregando,
      ],
    );

  return (
    <AuthContext.Provider
      value={value}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const contexto =
    useContext(AuthContext);

  if (!contexto) {
    throw new Error(
      "useAuth deve ser usado dentro de AuthProvider.",
    );
  }

  return contexto;
}
