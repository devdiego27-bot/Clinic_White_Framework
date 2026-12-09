import {
  useEffect,
  useState,
} from "react";

import {
  obterConfiguracaoClinica,
} from "../services/storage";

interface BeforeInstallPromptEvent
  extends Event {
  prompt:
    () => Promise<void>;

  userChoice:
    Promise<{
      outcome:
        | "accepted"
        | "dismissed";

      platform:
        string;
    }>;
}

type Plataforma =
  | "android"
  | "ios"
  | null;

const CHAVE_SUCESSO =
  "@ClinicaFramework:instalacao-sucesso";

const CHAVE_DISPENSADO =
  "@ClinicaFramework:instalacao-dispensada";

function estaInstalado() {
  const standalone =
    window.matchMedia(
      "(display-mode: standalone)",
    ).matches;

  const navegadorIOS =
    navigator as Navigator & {
      standalone?: boolean;
    };

  return (
    standalone ||
    navegadorIOS.standalone ===
      true
  );
}

function detectarIOS() {
  const userAgent =
    navigator.userAgent;

  const iphoneOuIpad =
    /iPhone|iPad|iPod/i.test(
      userAgent,
    );

  const ipadModerno =
    navigator.platform ===
      "MacIntel" &&
    navigator.maxTouchPoints >
      1;

  return (
    iphoneOuIpad ||
    ipadModerno
  );
}

function detectarAndroid() {
  return /Android/i.test(
    navigator.userAgent,
  );
}

function podeMostrarNovamente() {
  try {
    const valor =
      localStorage.getItem(
        CHAVE_DISPENSADO,
      );

    if (!valor) {
      return true;
    }

    const ultimaVez =
      Number(valor);

    if (
      Number.isNaN(
        ultimaVez,
      )
    ) {
      return true;
    }

    const vinteQuatroHoras =
      24 * 60 * 60 * 1000;

    return (
      Date.now() -
        ultimaVez >
      vinteQuatroHoras
    );
  } catch {
    return true;
  }
}

function marcarDispensado() {
  try {
    localStorage.setItem(
      CHAVE_DISPENSADO,
      String(
        Date.now(),
      ),
    );
  } catch {
    // Navegador pode bloquear storage.
  }
}

function marcarInstalado() {
  try {
    localStorage.setItem(
      CHAVE_SUCESSO,
      "1",
    );

    localStorage.removeItem(
      CHAVE_DISPENSADO,
    );
  } catch {
    // Navegador pode bloquear storage.
  }
}

export default function InstallExperience() {
  const nomeClinica =
    obterConfiguracaoClinica()?.nomeSistema?.toUpperCase() ||
    "AGENDA";

  const [
    plataforma,
    setPlataforma,
  ] =
    useState<Plataforma>(
      null,
    );

  const [
    aberto,
    setAberto,
  ] =
    useState(false);

  const [
    promptInstalacao,
    setPromptInstalacao,
  ] =
    useState<
      BeforeInstallPromptEvent | null
    >(null);

  const [
    instalando,
    setInstalando,
  ] =
    useState(false);

  const [
    sucesso,
    setSucesso,
  ] =
    useState(false);

  useEffect(() => {
    /*
     * Se o usuario abriu pelo icone,
     * o aplicativo ja esta instalado.
     *
     * No iOS nao existe evento confiavel
     * equivalente ao appinstalled.
     * Por isso mostramos o sucesso no
     * primeiro lançamento standalone.
     */
    if (estaInstalado()) {
      let jaMostrou =
        false;

      try {
        jaMostrou =
          localStorage.getItem(
            CHAVE_SUCESSO,
          ) === "1";
      } catch {
        // continua normalmente
      }

      if (!jaMostrou) {
        marcarInstalado();

        setSucesso(
          true,
        );

        window.setTimeout(
          () => {
            setSucesso(
              false,
            );
          },
          4500,
        );
      }

      return;
    }

    const ios =
      detectarIOS();

    const android =
      detectarAndroid();

    /*
     * iPhone/iPad:
     * Safari nao oferece
     * beforeinstallprompt.
     *
     * Abrimos nossa orientação
     * automaticamente.
     */
    let timerIOS:
      number | undefined;

    if (
      ios &&
      podeMostrarNovamente()
    ) {
      setPlataforma(
        "ios",
      );

      timerIOS =
        window.setTimeout(
          () => {
            setAberto(
              true,
            );
          },
          650,
        );
    }

    /*
     * Android:
     * Guardamos o prompt oficial
     * fornecido pelo navegador.
     */
    const onBeforeInstall =
      (
        event: Event,
      ) => {
        event.preventDefault();

        if (
          !podeMostrarNovamente()
        ) {
          return;
        }

        const prompt =
          event as
            BeforeInstallPromptEvent;

        setPromptInstalacao(
          prompt,
        );

        setPlataforma(
          "android",
        );

        window.setTimeout(
          () => {
            setAberto(
              true,
            );
          },
          400,
        );
      };

    const onInstalled =
      () => {
        marcarInstalado();

        setAberto(
          false,
        );

        setPromptInstalacao(
          null,
        );

        setSucesso(
          true,
        );

        window.setTimeout(
          () => {
            setSucesso(
              false,
            );
          },
          4500,
        );
      };

    if (android) {
      window.addEventListener(
        "beforeinstallprompt",
        onBeforeInstall,
      );
    }

    window.addEventListener(
      "appinstalled",
      onInstalled,
    );

    return () => {
      if (timerIOS) {
        window.clearTimeout(
          timerIOS,
        );
      }

      window.removeEventListener(
        "beforeinstallprompt",
        onBeforeInstall,
      );

      window.removeEventListener(
        "appinstalled",
        onInstalled,
      );
    };
  }, []);

  async function instalarAndroid() {
    if (
      !promptInstalacao
    ) {
      return;
    }

    try {
      setInstalando(
        true,
      );

      await promptInstalacao
        .prompt();

      const escolha =
        await promptInstalacao
          .userChoice;

      if (
        escolha.outcome ===
        "accepted"
      ) {
        setAberto(
          false,
        );
      } else {
        marcarDispensado();

        setAberto(
          false,
        );
      }

      setPromptInstalacao(
        null,
      );
    } finally {
      setInstalando(
        false,
      );
    }
  }

  function fechar() {
    marcarDispensado();

    setAberto(
      false,
    );
  }

  if (sucesso) {
    return (
      <div
        className="install-success-toast"
        role="status"
      >
        <div className="install-success-icon">
          ✓
        </div>

        <div>
          <strong>
            Agenda adicionada
          </strong>

          <span>
            O aplicativo está
            disponível na sua
            tela inicial.
          </span>
        </div>
      </div>
    );
  }

  if (
    !aberto ||
    !plataforma
  ) {
    return null;
  }

  return (
    <div className="install-overlay">
      <section className="install-sheet">
        <button
          type="button"
          className="install-sheet-close"
          aria-label="Fechar"
          onClick={fechar}
        >
          ×
        </button>

        <div className="install-sheet-logo">
          M
        </div>

        <span className="install-sheet-eyebrow">
          {nomeClinica}
        </span>

        <h2>
          Tenha sua agenda
          sempre com você.
        </h2>

        <p className="install-sheet-description">
          Adicione a Agenda à
          tela inicial do celular
          e acesse como um
          aplicativo.
        </p>

        {plataforma ===
          "android" && (
          <>
            <button
              type="button"
              className="install-main-button"
              disabled={
                instalando
              }
              onClick={() =>
                void instalarAndroid()
              }
            >
              {instalando
                ? "Abrindo instalação..."
                : "Adicionar aplicativo"}
            </button>

            <span className="install-sheet-note">
              O Android solicitará
              apenas a confirmação
              da instalação.
            </span>
          </>
        )}

        {plataforma ===
          "ios" && (
          <>
            <div className="ios-install-steps">
              <div className="ios-install-step">
                <span className="ios-step-number">
                  1
                </span>

                <div>
                  <strong>
                    Toque em Compartilhar
                  </strong>

                  <span>
                    Use o botão
                    <b className="share-symbol">
                      ↑
                    </b>
                    na barra do Safari.
                  </span>
                </div>
              </div>

              <div className="ios-install-step">
                <span className="ios-step-number">
                  2
                </span>

                <div>
                  <strong>
                    Adicionar à Tela
                    de Início
                  </strong>

                  <span>
                    Role as opções
                    até encontrar
                    essa ação.
                  </span>
                </div>
              </div>

              <div className="ios-install-step">
                <span className="ios-step-number">
                  3
                </span>

                <div>
                  <strong>
                    Toque em Adicionar
                  </strong>

                  <span>
                    O ícone da Agenda
                    aparecerá na sua
                    tela inicial.
                  </span>
                </div>
              </div>
            </div>

            <div className="ios-install-tip">
              Depois, abra a Agenda
              pelo novo ícone.
            </div>
          </>
        )}

        <button
          type="button"
          className="install-later-button"
          onClick={fechar}
        >
          Agora não
        </button>
      </section>
    </div>
  );
}
