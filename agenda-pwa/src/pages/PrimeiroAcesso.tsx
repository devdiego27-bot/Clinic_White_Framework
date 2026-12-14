import { CalendarIcon } from "../components/Icons";
import {
  FormEvent,
  useState,
} from "react";

import {
  Navigate,
  useNavigate,
} from "react-router-dom";

import api
  from "../services/api";

import {
  useAuth,
} from "../contexts/AuthContext";

import type {
  RespostaUsuario,
} from "../types/auth";

import {
  mensagemErro,
} from "../utils/erro";

export default function PrimeiroAcesso() {
  const {
    usuario,
    atualizarUsuario,
  } =
    useAuth();

  const navigate =
    useNavigate();

  const [
    senhaAtual,
    setSenhaAtual,
  ] =
    useState("");

  const [
    novaSenha,
    setNovaSenha,
  ] =
    useState("");

  const [
    confirmar,
    setConfirmar,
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

  if (!usuario) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (
    !usuario.exigirTrocaSenha
  ) {
    return (
      <Navigate
        to="/"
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
      novaSenha.length < 8
    ) {
      setErro(
        "A nova senha deve possuir pelo menos 8 caracteres.",
      );

      return;
    }

    if (
      !/[A-Z]/.test(
        novaSenha,
      )
    ) {
      setErro(
        "Inclua pelo menos uma letra maiúscula.",
      );

      return;
    }

    if (
      !/[a-z]/.test(
        novaSenha,
      )
    ) {
      setErro(
        "Inclua pelo menos uma letra minúscula.",
      );

      return;
    }

    if (
      !/[0-9]/.test(
        novaSenha,
      )
    ) {
      setErro(
        "Inclua pelo menos um número.",
      );

      return;
    }

    if (
      novaSenha !== confirmar
    ) {
      setErro(
        "As senhas não são iguais.",
      );

      return;
    }

    try {
      setEnviando(true);

      await api.patch(
        "/auth/alterar-senha",
        {
          senhaAtual,
          novaSenha,
        },
      );

      const response =
        await api.get<RespostaUsuario>(
          "/auth/me",
        );

      atualizarUsuario(
        response.data.usuario,
      );

      navigate(
        "/",
        {
          replace: true,
        },
      );
    } catch (error) {
      setErro(
        mensagemErro(error),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="simple-screen">
      <div className="simple-header">
        <div className="brand-mark" aria-hidden="true">
          <CalendarIcon size={24} />
        </div>

        <div>
          <strong>
            Primeiro acesso
          </strong>

          <span>
            Defina sua senha
          </span>
        </div>
      </div>

      <section className="password-card">
        <h1>
          Crie uma nova senha
        </h1>

        <p>
          Por segurança, troque a
          senha temporária antes de
          acessar sua agenda.
        </p>

        <form
          onSubmit={submit}
          className="login-form"
        >
          {erro && (
            <div role="alert" className="alert">
              {erro}
            </div>
          )}

          <label>
            <span>
              Senha atual
            </span>

            <input
              type="password"
              value={senhaAtual}
              onChange={(e) =>
                setSenhaAtual(
                  e.target.value,
                )
              }
            />
          </label>

          <label>
            <span>
              Nova senha
            </span>

            <input
              type="password"
              value={novaSenha}
              onChange={(e) =>
                setNovaSenha(
                  e.target.value,
                )
              }
            />
          </label>

          <label>
            <span>
              Confirmar nova senha
            </span>

            <input
              type="password"
              value={confirmar}
              onChange={(e) =>
                setConfirmar(
                  e.target.value,
                )
              }
            />
          </label>

          <button
            type="submit"
            className="primary-button"
            disabled={enviando}
          >
            {enviando
              ? "Salvando..."
              : "Salvar nova senha"}
          </button>
        </form>
      </section>
    </main>
  );
}
