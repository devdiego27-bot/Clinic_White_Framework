import {
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  useAuth,
} from "../contexts/AuthContext";

interface BeforeInstallPromptEvent
  extends Event {
  prompt:
    () => Promise<void>;

  userChoice:
    Promise<{
      outcome:
        | "accepted"
        | "dismissed";
    }>;
}

export default function Perfil() {
  const {
    usuario,
    sair,
  } =
    useAuth();

  const navigate =
    useNavigate();

  const [
    installPrompt,
    setInstallPrompt,
  ] =
    useState<
      BeforeInstallPromptEvent | null
    >(null);

  useEffect(() => {
    const handler =
      (event: Event) => {
        event.preventDefault();

        setInstallPrompt(
          event as
            BeforeInstallPromptEvent,
        );
      };

    window.addEventListener(
      "beforeinstallprompt",
      handler,
    );

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handler,
      );
    };
  }, []);

  async function instalar() {
    if (!installPrompt) {
      return;
    }

    await installPrompt.prompt();

    await installPrompt
      .userChoice;

    setInstallPrompt(null);
  }

  function logout() {
    sair();

    navigate(
      "/login",
      {
        replace: true,
      },
    );
  }

  // Mesmo padrão do AvatarIniciais do sistema: primeira + última
  // palavra (app separado, sem import compartilhado).
  const palavrasIniciais = (usuario?.nome || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const iniciais =
    palavrasIniciais.length > 1
      ? `${palavrasIniciais[0].charAt(0)}${palavrasIniciais[palavrasIniciais.length - 1].charAt(0)}`.toUpperCase()
      : palavrasIniciais[0]?.slice(0, 2).toUpperCase() || "M";

  return (
    <div className="page">
      <header className="page-header compact">
        <div>
          <span className="eyebrow">
            MINHA CONTA
          </span>

          <h1>
            Perfil
          </h1>
        </div>
      </header>

      <section className="profile-card">
        <div className="avatar">
          {iniciais}
        </div>

        <strong>
          {usuario?.nome}
        </strong>

        <span>
          {usuario?.email}
        </span>

        {usuario
          ?.especialidadeProfissional && (
          <small>
            {
              usuario
                .especialidadeProfissional
            }
          </small>
        )}
      </section>

      <section className="settings-card">
        <div className="setting-row">
          <span>
            Perfil
          </span>

          <strong>
            {usuario?.perfil}
          </strong>
        </div>

        <div className="setting-row">
          <span>
            Minha agenda
          </span>

          <strong>
            Só os seus atendimentos
          </strong>
        </div>

        <div className="setting-row">
          <span>
            Áreas
          </span>

          <strong>
            {usuario
              ?.areasAcesso
              .map(
                (area) =>
                  area ===
                  "ODONTOLOGIA"
                    ? "Odonto"
                    : "Harmonização",
              )
              .join(" · ")}
          </strong>
        </div>
      </section>

      <section className="install-card">
        <span className="eyebrow">
          NO CELULAR
        </span>

        <h2>
          Instale a Minha agenda
        </h2>


        {installPrompt ? (
          <button
            className="secondary-button"
            type="button"
            onClick={() =>
              void instalar()
            }
          >
            Instalar aplicativo
          </button>
        ) : (
          <div className="install-hint">
            No iPhone: Compartilhar →
            Adicionar à Tela de Início.
          </div>
        )}
      </section>

      <button
        type="button"
        className="logout-button"
        onClick={logout}
      >
        Sair da conta
      </button>

      <div className="version">
        Minha agenda · v0.1
      </div>
    </div>
  );
}
