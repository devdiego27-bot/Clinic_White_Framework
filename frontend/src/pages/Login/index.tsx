import {
  useEffect,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";

import {
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiEye,
  FiEyeOff,
  FiLock,
  FiMail,
  FiShield,
} from "react-icons/fi";

import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import {
  useAuth,
} from "../../contexts/AuthContext";

import api from "../../services/api";
import {
  obterContextoTenant,
} from "../../services/tenant-contexto";
import type { RespostaUsuarioAutenticado } from "../../types/auth";

import "./login.css";

interface EstadoNavegacao {
  origem?: string;
}

const chaveEmailLembrado =
  "@MarcellaERP:email-login";

// Nome da clínica exibido na tela de login: nome de exibição do tema
// (multi-tenant) ou nome do sistema; "Marcella ERP" em single-tenant ou
// se o contexto do tenant falhar.
const NOME_PADRAO_LOGIN = "Marcella ERP";

function iniciaisDoNome(nome: string): string {
  const palavras = nome.split(/\s+/).filter(Boolean);

  return palavras
    .slice(0, 2)
    .map((palavra) => palavra[0]?.toUpperCase() || "")
    .join("");
}

function extrairErroLogin(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    return (
      error.response?.data
        ?.erro ||
      "Não foi possível entrar no sistema."
    );
  }

  return "Não foi possível entrar no sistema.";
}

function Login() {
  const navigate =
    useNavigate();

  const location =
    useLocation();

  const [
    searchParams,
  ] =
    useSearchParams();

  const {
    entrar,
    autenticado,
    carregandoSessao,
    usuario,
    atualizarUsuario,
  } =
    useAuth();

  const estado =
    location.state as
      | EstadoNavegacao
      | null;

  const [
    email,
    setEmail,
  ] =
    useState(
      localStorage.getItem(
        chaveEmailLembrado,
      ) || "",
    );

  const [
    senha,
    setSenha,
  ] =
    useState("");

  const [
    mostrarSenha,
    setMostrarSenha,
  ] =
    useState(false);

  const [
    lembrarEmail,
    setLembrarEmail,
  ] =
    useState(
      Boolean(
        localStorage.getItem(
          chaveEmailLembrado,
        ),
      ),
    );

  const [
    enviando,
    setEnviando,
  ] =
    useState(false);

  const [
    erro,
    setErro,
  ] =
    useState("");

  const [
    avisoSessao,
    setAvisoSessao,
  ] =
    useState("");

  // PRIMEIRO_ACESSO_MARCELLAERP
  const [senhaTemporaria, setSenhaTemporaria] =
    useState("");
  const [novaSenha, setNovaSenha] =
    useState("");
  const [confirmarNovaSenha, setConfirmarNovaSenha] =
    useState("");
  const [alterandoSenha, setAlterandoSenha] =
    useState(false);
  const [erroPrimeiroAcesso, setErroPrimeiroAcesso] =
    useState("");

  const [
    nomeClinica,
    setNomeClinica,
  ] =
    useState(
      NOME_PADRAO_LOGIN,
    );

  useEffect(() => {
    let cancelado = false;

    obterContextoTenant()
      .then((contexto) => {
        if (cancelado) return;

        const nome =
          contexto.tema.nomeExibicao?.trim() ||
          contexto.nomeSistema?.trim() ||
          NOME_PADRAO_LOGIN;

        setNomeClinica(nome);
      })
      .catch(() => {
        // obterContextoTenant já devolve o padrão em caso de falha.
      });

    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (
      searchParams.get(
        "sessao",
      ) === "expirada"
    ) {
      setAvisoSessao(
        "Sua sessão expirou. Entre novamente para continuar.",
      );
    }
  }, [
    searchParams,
  ]);

  async function realizarLogin(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    try {
      setEnviando(
        true,
      );

      setErro("");
      setAvisoSessao("");

      const emailNormalizado =
        email
          .trim()
          .toLowerCase();

      if (
        !emailNormalizado ||
        !senha
      ) {
        setErro(
          "Informe o e-mail e a senha.",
        );

        return;
      }

      const usuarioAutenticado =
        await entrar(
          emailNormalizado,
          senha,
        );

      if (
        usuarioAutenticado.exigirTrocaSenha
      ) {
        setSenhaTemporaria(
          senha,
        );

        return;
      }

      if (
        lembrarEmail
      ) {
        localStorage.setItem(
          chaveEmailLembrado,
          emailNormalizado,
        );
      } else {
        localStorage.removeItem(
          chaveEmailLembrado,
        );
      }

      const destino =
        estado?.origem &&
        estado.origem !==
          "/login"
          ? estado.origem
          : "/dashboard";

      navigate(
        destino,
        {
          replace:
            true,
        },
      );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairErroLogin(
          error,
        ),
      );
    } finally {
      setEnviando(
        false,
      );
    }
  }

  if (
    !carregandoSessao &&
    autenticado &&
    !usuario?.exigirTrocaSenha
  ) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }

  async function concluirPrimeiroAcesso(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErroPrimeiroAcesso("");

    if (novaSenha.length < 8) {
      setErroPrimeiroAcesso(
        "A nova senha deve possuir pelo menos 8 caracteres.",
      );
      return;
    }

    if (!/[A-Z]/.test(novaSenha)) {
      setErroPrimeiroAcesso(
        "A nova senha deve possuir pelo menos uma letra maiúscula.",
      );
      return;
    }

    if (!/[a-z]/.test(novaSenha)) {
      setErroPrimeiroAcesso(
        "A nova senha deve possuir pelo menos uma letra minúscula.",
      );
      return;
    }

    if (!/[0-9]/.test(novaSenha)) {
      setErroPrimeiroAcesso(
        "A nova senha deve possuir pelo menos um número.",
      );
      return;
    }

    if (
      novaSenha !==
      confirmarNovaSenha
    ) {
      setErroPrimeiroAcesso(
        "As senhas não são iguais.",
      );
      return;
    }

    try {
      setAlterandoSenha(true);

      await api.patch(
        "/auth/alterar-senha",
        {
          senhaAtual:
            senhaTemporaria,
          novaSenha,
        },
      );

      const response =
        await api.get<RespostaUsuarioAutenticado>(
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
      setErroPrimeiroAcesso(
        extrairErroLogin(error),
      );
    } finally {
      setAlterandoSenha(false);
    }
  }

  if (
    !carregandoSessao &&
    autenticado &&
    usuario?.exigirTrocaSenha
  ) {
    return (
      <main className="login-page">
        <section className="login-form-panel">
          <div className="login-card">

            <header className="login-card-header">
              <span className="login-card-icon">
                <FiShield />
              </span>

              <div>
                <span>
                  PRIMEIRO ACESSO
                </span>

                <h2>
                  Crie sua nova senha
                </h2>

                <p>
                  A senha fornecida pelo administrador é temporária.
                  Crie uma senha pessoal para liberar o sistema.
                </p>
              </div>
            </header>

            {erroPrimeiroAcesso && (
              <div className="login-alert error">
                <FiAlertTriangle />
                <span>
                  {erroPrimeiroAcesso}
                </span>
              </div>
            )}

            <form
              onSubmit={
                concluirPrimeiroAcesso
              }
            >
              <label className="login-field">
                <span>
                  Nova senha
                </span>

                <div>
                  <FiLock />

                  <input
                    type="password"
                    value={
                      novaSenha
                    }
                    onChange={(event) =>
                      setNovaSenha(
                        event.target.value,
                      )
                    }
                    autoComplete="new-password"
                    disabled={
                      alterandoSenha
                    }
                    required
                  />
                </div>
              </label>

              <label className="login-field">
                <span>
                  Confirmar nova senha
                </span>

                <div>
                  <FiLock />

                  <input
                    type="password"
                    value={
                      confirmarNovaSenha
                    }
                    onChange={(event) =>
                      setConfirmarNovaSenha(
                        event.target.value,
                      )
                    }
                    autoComplete="new-password"
                    disabled={
                      alterandoSenha
                    }
                    required
                  />
                </div>
              </label>

              <p>
                A senha deve ter pelo menos 8 caracteres,
                uma letra maiúscula, uma minúscula e um número.
              </p>

              <button
                type="submit"
                className="login-submit-button"
                disabled={
                  alterandoSenha
                }
              >
                {alterandoSenha
                  ? "Salvando..."
                  : "Criar nova senha"}

                <FiArrowRight />
              </button>
            </form>

          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-content">
          <div className="login-brand-logo">
            {iniciaisDoNome(nomeClinica)}
          </div>

          <span className="login-brand-eyebrow">
            {nomeClinica.toUpperCase()}
          </span>

          <h1>
            Gestão completa para uma clínica extraordinária.
          </h1>

          <p>
            Pacientes, agenda, prontuário, orçamentos, financeiro e comunicação reunidos em um único sistema.
          </p>

          <div className="login-feature-list">
            <div>
              <FiCheckCircle />

              <span>
                Agenda clínica e confirmações
              </span>
            </div>

            <div>
              <FiCheckCircle />

              <span>
                Prontuário e documentação
              </span>
            </div>

            <div>
              <FiCheckCircle />

              <span>
                Gestão financeira integrada
              </span>
            </div>
          </div>
        </div>

        <footer className="login-brand-footer">
          <FiShield />

          <span>
            Ambiente protegido e acesso restrito
          </span>
        </footer>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <header className="login-card-header">
            <span className="login-card-icon">
              <FiLock />
            </span>

            <div>
              <span>
                ACESSO AO SISTEMA
              </span>

              <h2>
                {nomeClinica}
              </h2>

              <p>
                Entre com seu e-mail e senha para continuar.
              </p>
            </div>
          </header>

          {avisoSessao && (
            <div className="login-alert session">
              <FiAlertTriangle />

              <span>
                {avisoSessao}
              </span>
            </div>
          )}

          {erro && (
            <div className="login-alert error">
              <FiAlertTriangle />

              <span>
                {erro}
              </span>
            </div>
          )}

          <form
            onSubmit={
              realizarLogin
            }
          >
            <label className="login-field">
              <span>
                E-mail
              </span>

              <div>
                <FiMail />

                <input
                  type="email"
                  value={
                    email
                  }
                  onChange={(
                    event,
                  ) =>
                    setEmail(
                      event.target
                        .value,
                    )
                  }
                  autoComplete="email"
                  placeholder="seuemail@exemplo.com"
                  disabled={
                    enviando
                  }
                  required
                />
              </div>
            </label>

            <label className="login-field">
              <span>
                Senha
              </span>

              <div>
                <FiLock />

                <input
                  type={
                    mostrarSenha
                      ? "text"
                      : "password"
                  }
                  value={
                    senha
                  }
                  onChange={(
                    event,
                  ) =>
                    setSenha(
                      event.target
                        .value,
                    )
                  }
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  disabled={
                    enviando
                  }
                  required
                />

                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() =>
                    setMostrarSenha(
                      (
                        estadoAtual,
                      ) =>
                        !estadoAtual,
                    )
                  }
                  aria-label={
                    mostrarSenha
                      ? "Ocultar senha"
                      : "Mostrar senha"
                  }
                  disabled={
                    enviando
                  }
                >
                  {mostrarSenha ? (
                    <FiEyeOff />
                  ) : (
                    <FiEye />
                  )}
                </button>
              </div>
            </label>

            <label className="login-remember">
              <input
                type="checkbox"
                checked={
                  lembrarEmail
                }
                onChange={(
                  event,
                ) =>
                  setLembrarEmail(
                    event.target
                      .checked,
                  )
                }
                disabled={
                  enviando
                }
              />

              <span>
                Lembrar meu e-mail neste computador
              </span>
            </label>

            <button
              type="submit"
              className="login-submit-button"
              disabled={
                enviando
              }
            >
              {enviando ? (
                <>
                  <span className="login-button-spinner" />

                  Entrando...
                </>
              ) : (
                <>
                  Entrar no sistema

                  <FiArrowRight />
                </>
              )}
            </button>
          </form>

          <footer className="login-card-footer">
            <FiShield />

            <span>
              Suas credenciais são protegidas e não ficam visíveis no sistema.
            </span>
          </footer>
        </div>
      </section>
    </main>
  );
}

export default Login;