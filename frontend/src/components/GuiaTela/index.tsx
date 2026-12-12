import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useLocation,
} from "react-router-dom";

import {
  FiHelpCircle,
} from "react-icons/fi";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  obterGuiaDaRota,
} from "./guias";

import "./guia-tela.css";

// Guia passo a passo por tela (decisão do Diego, 2026-12-12): na primeira
// abertura de cada tela principal, um cartão explica os elementos dela em
// passos curtos, com Avançar/Pular/Voltar e progresso. Concluir ou pular
// registra por usuário+tela+ambiente no localStorage e não volta a abrir
// sozinho; o botão discreto "Ver guia" reabre quando a pessoa quiser.
// O guia nunca bloqueia a tela: o cartão fica no canto e a tela continua
// utilizável por trás dele.

const PREFIXO_CHAVE = "guia-tela-visto";

function chaveGuiaVisto(
  usuarioId: string,
  chaveTela: string,
  area: string,
) {
  return `${PREFIXO_CHAVE}:${usuarioId}:${chaveTela}:${area}`;
}

function guiaJaVisto(chave: string) {
  try {
    return (
      window.localStorage.getItem(chave) === "1"
    );
  } catch {
    return false;
  }
}

function marcarGuiaVisto(chave: string) {
  try {
    window.localStorage.setItem(chave, "1");
  } catch {
    // Armazenamento indisponível: o guia só não lembra que foi visto.
  }
}

function GuiaTela() {
  const location = useLocation();
  const { usuario, areaAtiva } = useAuth();

  const areaEfetiva =
    areaAtiva ||
    usuario?.areaInicialEfetiva ||
    "HARMONIZACAO";

  const guia = obterGuiaDaRota(location.pathname);

  const passos =
    guia &&
    areaEfetiva === "HARMONIZACAO" &&
    guia.passosHarmonizacao
      ? guia.passosHarmonizacao
      : guia?.passos ?? [];

  const chavePersistencia =
    guia && usuario
      ? chaveGuiaVisto(
          usuario.id,
          guia.chave,
          areaEfetiva,
        )
      : null;

  const [aberto, setAberto] = useState(false);
  const [passoAtual, setPassoAtual] = useState(0);
  // Quadrante do cartão: sempre oposto ao alvo destacado, para nunca
  // cobrir o botão/campo que o passo está explicando.
  const [posicaoCartao, setPosicaoCartao] = useState(
    "guia-tela-cartao--baixo-direita",
  );
  const elementoDestacado =
    useRef<HTMLElement | null>(null);

  const limparDestaque = useCallback(() => {
    if (elementoDestacado.current) {
      elementoDestacado.current.classList.remove(
        "guia-tela-destaque",
      );
      elementoDestacado.current = null;
    }
  }, []);

  // Primeira abertura da tela (por usuário e ambiente): abre sozinho.
  // Trocar de tela/ambiente fecha qualquer guia aberto e reavalia.
  useEffect(() => {
    setAberto(false);
    setPassoAtual(0);
    limparDestaque();

    if (!guia || !chavePersistencia) {
      return;
    }

    if (guiaJaVisto(chavePersistencia)) {
      return;
    }

    // Pequena espera para a tela montar e o destaque achar o elemento.
    const temporizador = window.setTimeout(() => {
      setPassoAtual(0);
      setAberto(true);
    }, 600);

    return () => window.clearTimeout(temporizador);
    // guia/chave mudam com rota e ambiente; passos é derivado deles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, areaEfetiva, usuario?.id]);

  // Realce do elemento explicado, quando ele existe na tela.
  useEffect(() => {
    limparDestaque();

    if (!aberto) {
      return;
    }

    const seletor = passos[passoAtual]?.seletor;

    if (!seletor) {
      return;
    }

    // Primeiro alvo VISÍVEL da lista de seletores (passo sem alvo
    // visível não destaca título nem elemento escondido), com nova
    // tentativa curta para telas que ainda estão carregando.
    let cancelado = false;
    let tentativas = 0;

    const destacar = () => {
      if (cancelado) return;
      const candidatos =
        document.querySelectorAll<HTMLElement>(seletor);
      const elemento = Array.from(candidatos).find((item) => {
        const caixa = item.getBoundingClientRect();
        return caixa.width > 0 && caixa.height > 0;
      });
      if (!elemento) {
        if (tentativas < 5) {
          tentativas += 1;
          window.setTimeout(destacar, 300);
        }
        return;
      }
      elemento.classList.add("guia-tela-destaque");
      elementoDestacado.current = elemento;
      elemento.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
      // Depois da rolagem, posiciona o cartão no quadrante oposto ao
      // alvo (alvo embaixo -> cartão em cima; alvo à direita -> cartão
      // à esquerda, depois da barra lateral).
      window.setTimeout(() => {
        if (cancelado) return;
        const caixa = elemento.getBoundingClientRect();
        const vertical =
          caixa.top + caixa.height / 2 > window.innerHeight / 2
            ? "cima"
            : "baixo";
        const horizontal =
          caixa.left + caixa.width / 2 > window.innerWidth / 2
            ? "esquerda"
            : "direita";
        setPosicaoCartao(
          `guia-tela-cartao--${vertical}-${horizontal}`,
        );
      }, 380);
    };

    destacar();

    return () => {
      cancelado = true;
      limparDestaque();
    };
  }, [aberto, passoAtual, passos, limparDestaque]);

  if (!guia || !usuario || passos.length === 0) {
    return null;
  }

  const ultimoPasso = passoAtual >= passos.length - 1;
  const passo = passos[passoAtual];

  function dispensar() {
    if (chavePersistencia) {
      marcarGuiaVisto(chavePersistencia);
    }
    setAberto(false);
    limparDestaque();
  }

  function avancar() {
    if (ultimoPasso) {
      dispensar();
      return;
    }
    setPassoAtual((atual) => atual + 1);
  }

  function voltar() {
    setPassoAtual((atual) => Math.max(0, atual - 1));
  }

  function reabrir() {
    setPassoAtual(0);
    setAberto(true);
  }

  return (
    <>
      {!aberto && (
        <button
          type="button"
          className="guia-tela-botao-ver"
          onClick={reabrir}
          title={`Ver o guia da tela ${guia.titulo}`}
        >
          <FiHelpCircle />
          Ver guia
        </button>
      )}

      {aberto && passo && (
        <section
          className={`guia-tela-cartao ${posicaoCartao}`}
          role="dialog"
          aria-label={`Guia da tela ${guia.titulo}`}
        >
          <header className="guia-tela-cabecalho">
            <span className="guia-tela-tela">
              {guia.titulo}
            </span>
            <span className="guia-tela-progresso">
              Passo {passoAtual + 1} de {passos.length}
            </span>
          </header>

          <div
            className="guia-tela-barra"
            aria-hidden="true"
          >
            <span
              style={{
                width: `${((passoAtual + 1) / passos.length) * 100}%`,
              }}
            />
          </div>

          <h2 className="guia-tela-titulo">
            {passo.titulo}
          </h2>
          <p className="guia-tela-texto">{passo.texto}</p>

          <footer className="guia-tela-acoes">
            <button
              type="button"
              className="guia-tela-pular"
              onClick={dispensar}
            >
              Pular
            </button>

            <div className="guia-tela-navegacao">
              {passoAtual > 0 && (
                <button
                  type="button"
                  className="guia-tela-voltar"
                  onClick={voltar}
                >
                  Voltar
                </button>
              )}
              <button
                type="button"
                className="guia-tela-avancar"
                onClick={avancar}
              >
                {ultimoPasso ? "Concluir" : "Avançar"}
              </button>
            </div>
          </footer>
        </section>
      )}
    </>
  );
}

export default GuiaTela;
