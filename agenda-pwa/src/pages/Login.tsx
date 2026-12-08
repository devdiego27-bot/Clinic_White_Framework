import {
  FormEvent,
  useState,
} from "react";

import {
  Navigate,
  useNavigate,
} from "react-router-dom";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  mensagemErro,
} from "../utils/erro";

export default function Login() {
  const {
    usuario,
    carregando,
    entrar,
  } =
    useAuth();

  const navigate =
    useNavigate();

  const [
    email,
    setEmail,
  ] =
    useState("");

  const [
    senha,
    setSenha,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");

  const [
    enviando,
    setEnviando,
  ] =
    useState(false);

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

  if (
    usuario &&
    !usuario.exigirTrocaSenha
  ) {
    return (
      <Navigate
        to="/"
        replace
      />
    );
  }

  if (
    usuario?.exigirTrocaSenha
  ) {
    return (
      <Navigate
        to="/primeiro-acesso"
        replace
      />
    );
  }

  async function submit(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErro("");

    if (
      !email.trim() ||
      !senha
    ) {
      setErro(
        "Informe o e-mail e a senha.",
      );

      return;
    }

    try {
      setEnviando(true);

      const autenticado =
        await entrar(
          email,
          senha,
        );

      navigate(
        autenticado
          .exigirTrocaSenha
          ? "/primeiro-acesso"
          : "/",
        {
          replace: true,
        },
      );
    } catch (error) {
      setErro(
        mensagemErro(
          error,
          "E-mail ou senha incorretos.",
        ),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-brand">
        <div className="brand-mark brand-mark-large">
          A
        </div>

        <div>
          <span className="brand-name">
            Agenda da clínica
          </span>

          <span className="brand-subtitle">
            Agenda profissional
          </span>
        </div>
      </section>

      <section className="login-content">
        <div className="login-intro">
          <span className="eyebrow">
            BEM-VINDO
          </span>

          <h1>
            Sua agenda,
            <br />
            sempre com você.
          </h1>

          <p>
            Consulte seus próximos
            atendimentos de forma
            rápida e segura.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="login-form"
        >
          {erro && (
            <div className="alert">
              {erro}
            </div>
          )}

          <label>
            <span>
              E-mail
            </span>

            <input
              type="email"
              value={email}
              autoComplete="username"
              placeholder="seu@email.com"
              onChange={(event) =>
                setEmail(
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>
              Senha
            </span>

            <input
              type="password"
              value={senha}
              autoComplete="current-password"
              placeholder="Sua senha"
              onChange={(event) =>
                setSenha(
                  event.target.value,
                )
              }
            />
          </label>

          <button
            className="primary-button"
            disabled={enviando}
            type="submit"
          >
            {enviando
              ? "Entrando..."
              : "Entrar"}
          </button>
        </form>
      </section>

      <footer className="login-footer">
        Sistema da clínica
      </footer>
    </main>
  );
}
