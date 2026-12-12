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
  type PassoGuia,
} from "./guias";

import "./guia-tela.css";

// Guia passo a passo por tela (decisão do Diego, 2026-12-12; varredura 3):
// na primeira abertura de cada tela principal, um cartão explica os
// elementos dela em passos curtos, com Avançar/Pular/Voltar e progresso.
// - O alvo real do passo ganha realce visível e a tela rola até ele.
// - Passo cujo alvo não existe na tela (aba fechada, lista vazia, módulo
//   sem aquele botão) é pulado automaticamente: nem aparece no progresso.
// - O cartão escolhe o canto que menos cobre o alvo e os botões de ação
//   visíveis; o botão "Ver guia" faz o mesmo fora da área de ação.
// - Com modal aberto na tela, guia e botão somem (nunca por cima do modal).
// Concluir ou pular registra por usuário+tela+ambiente no localStorage.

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
    return window.localStorage.getItem(chave) === "1";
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

function elementoVisivel(elemento: HTMLElement) {
  const caixa = elemento.getBoundingClientRect();
  if (caixa.width <= 0 || caixa.height <= 0) return false;
  const estilo = window.getComputedStyle(elemento);
  return estilo.display !== "none" && estilo.visibility !== "hidden";
}

// Resolve o alvo respeitando a ORDEM dos seletores: o primeiro seletor da
// lista que tiver elemento visível vence (querySelectorAll devolveria a
// ordem do DOM e destacaria, por exemplo, o cabeçalho em vez do controle).
function resolverAlvo(seletor?: string): HTMLElement | null {
  if (!seletor) return null;
  for (const parte of seletor.split(",")) {
    const limpo = parte.trim();
    if (!limpo) continue;
    try {
      const candidatos =
        document.querySelectorAll<HTMLElement>(limpo);
      const achado = Array.from(candidatos).find(
        (item) =>
          elementoVisivel(item) &&
          !item.closest(".guia-tela-cartao, .guia-tela-botao-ver"),
      );
      if (achado) return achado;
    } catch {
      // Seletor inválido não pode quebrar a tela: passo é pulado.
    }
  }
  return null;
}

interface Retangulo {
  left: number;
  top: number;
  width: number;
  height: number;
}

function areaSobreposta(a: Retangulo, b: Retangulo) {
  const largura =
    Math.min(a.left + a.width, b.left + b.width) -
    Math.max(a.left, b.left);
  const altura =
    Math.min(a.top + a.height, b.top + b.height) -
    Math.max(a.top, b.top);
  return largura > 0 && altura > 0 ? largura * altura : 0;
}

// Botões/links de ação visíveis na área de conteúdo (fora da barra
// lateral e do próprio guia): o cartão e o "Ver guia" evitam cobri-los.
function retangulosDeAcao(): Retangulo[] {
  const limiteEsquerda = window.innerWidth > 900 ? 260 : 0;
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      "main button, main a[href], main [role='button']",
    ),
  )
    .filter(
      (item) =>
        elementoVisivel(item) &&
        !item.closest(".guia-tela-cartao, .guia-tela-botao-ver"),
    )
    .map((item) => item.getBoundingClientRect())
    .filter(
      (caixa) =>
        caixa.left >= limiteEsquerda &&
        caixa.bottom > 0 &&
        caixa.top < window.innerHeight &&
        caixa.right > 0 &&
        caixa.left < window.innerWidth,
    )
    .map((caixa) => ({
      left: caixa.left,
      top: caixa.top,
      width: caixa.width,
      height: caixa.height,
    }));
}

// Canto (abaixo do cabeçalho fixo, depois da barra lateral) com a menor
// sobreposição ao alvo (peso alto) e aos botões de ação visíveis.
function melhorCanto(
  largura: number,
  altura: number,
  alvo: Retangulo | null,
): { left: number; top: number } {
  const margem = 18;
  const esquerda =
    window.innerWidth > 900 ? 260 + margem : margem;
  const direita = Math.max(
    margem,
    window.innerWidth - largura - margem,
  );
  const cima = 86;
  const baixo = Math.max(
    cima,
    window.innerHeight - altura - margem,
  );
  const candidatos = [
    { left: direita, top: baixo },
    { left: esquerda, top: baixo },
    { left: direita, top: cima },
    { left: esquerda, top: cima },
  ];
  const acoes = retangulosDeAcao();
  let melhor = candidatos[0];
  let menorCusto = Number.POSITIVE_INFINITY;
  for (const candidato of candidatos) {
    const retangulo = { ...candidato, width: largura, height: altura };
    let custo = alvo ? areaSobreposta(retangulo, alvo) * 10 : 0;
    for (const acao of acoes) {
      custo += areaSobreposta(retangulo, acao);
    }
    if (custo < menorCusto) {
      menorCusto = custo;
      melhor = candidato;
    }
  }
  return melhor;
}

function modalAbertoNaTela() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      "[class*='modal-backdrop'], [class*='modal-overlay']",
    ),
  ).some(elementoVisivel);
}

function GuiaTela() {
  const location = useLocation();
  const { usuario, areaAtiva } = useAuth();

  const areaEfetiva =
    areaAtiva || usuario?.areaInicialEfetiva || "HARMONIZACAO";

  const guia = obterGuiaDaRota(location.pathname);

  const passosDaTela: PassoGuia[] =
    guia && areaEfetiva === "HARMONIZACAO" && guia.passosHarmonizacao
      ? guia.passosHarmonizacao
      : guia?.passos ?? [];

  const chavePersistencia =
    guia && usuario
      ? chaveGuiaVisto(usuario.id, guia.chave, areaEfetiva)
      : null;

  const [aberto, setAberto] = useState(false);
  // Só os passos que existem nesta abertura da tela (alvo presente ou
  // passo conceitual sem seletor); o progresso conta só esses.
  const [passos, setPassos] = useState<PassoGuia[]>([]);
  const [passoAtual, setPassoAtual] = useState(0);
  const [posicaoCartao, setPosicaoCartao] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [posicaoBotao, setPosicaoBotao] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [modalAberto, setModalAberto] = useState(false);

  const elementoDestacado = useRef<HTMLElement | null>(null);
  const cartaoRef = useRef<HTMLElement | null>(null);
  const botaoRef = useRef<HTMLButtonElement | null>(null);
  const geracaoAbertura = useRef(0);

  const limparDestaque = useCallback(() => {
    if (elementoDestacado.current) {
      elementoDestacado.current.classList.remove("guia-tela-destaque");
      elementoDestacado.current = null;
    }
  }, []);

  const posicionarCartao = useCallback((alvo: HTMLElement | null) => {
    const cartao = cartaoRef.current;
    const largura = cartao?.offsetWidth || Math.min(380, window.innerWidth - 36);
    const altura = cartao?.offsetHeight || 220;
    const caixaAlvo = alvo?.getBoundingClientRect();
    setPosicaoCartao(
      melhorCanto(
        largura,
        altura,
        caixaAlvo
          ? {
              left: caixaAlvo.left,
              top: caixaAlvo.top,
              width: caixaAlvo.width,
              height: caixaAlvo.height,
            }
          : null,
      ),
    );
  }, []);

  // Abre resolvendo os alvos: espera a tela carregar (até ~1,8s) e pula
  // os passos cujo alvo não existir. Sem nenhum passo válido, não abre.
  const abrirGuia = useCallback(() => {
    const geracao = ++geracaoAbertura.current;
    const todos = passosDaTela;
    let tentativas = 0;

    const tentar = () => {
      if (geracao !== geracaoAbertura.current) return;
      const validos = todos.filter(
        (passo) => !passo.seletor || resolverAlvo(passo.seletor),
      );
      const faltando = todos.some(
        (passo) => passo.seletor && !resolverAlvo(passo.seletor),
      );
      if (faltando && tentativas < 6) {
        tentativas += 1;
        window.setTimeout(tentar, 300);
        return;
      }
      if (validos.length === 0) return;
      setPassos(validos);
      setPassoAtual(0);
      setPosicaoCartao(null);
      setAberto(true);
    };

    tentar();
    // passosDaTela é derivado de rota+ambiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, areaEfetiva, usuario?.id]);

  // Primeira abertura da tela (por usuário e ambiente): abre sozinho.
  // Trocar de tela/ambiente fecha qualquer guia aberto e reavalia.
  useEffect(() => {
    geracaoAbertura.current += 1;
    setAberto(false);
    setPassos([]);
    setPassoAtual(0);
    limparDestaque();

    if (!guia || !chavePersistencia) return;
    if (guiaJaVisto(chavePersistencia)) return;

    const temporizador = window.setTimeout(abrirGuia, 600);
    return () => window.clearTimeout(temporizador);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, areaEfetiva, usuario?.id]);

  // Modal aberto na tela esconde guia e botão (nunca por cima do modal).
  useEffect(() => {
    const verificar = () => setModalAberto(modalAbertoNaTela());
    verificar();
    const observador = new MutationObserver(verificar);
    observador.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    return () => observador.disconnect();
  }, [location.pathname]);

  // Realce + rolagem até o alvo real; cartão reposicionado depois da
  // rolagem e a cada rolagem/redimensionamento (sem rolar de novo).
  useEffect(() => {
    limparDestaque();
    if (!aberto || modalAberto) return;

    const passo = passos[passoAtual];
    if (!passo) return;

    const alvo = resolverAlvo(passo.seletor);
    if (passo.seletor && !alvo) {
      // Alvo sumiu entre a abertura e este passo: pula automaticamente.
      if (passoAtual < passos.length - 1) {
        setPassoAtual((atual) => atual + 1);
      } else if (passoAtual > 0) {
        setPassoAtual((atual) => atual - 1);
      } else {
        setAberto(false);
      }
      return;
    }

    if (alvo) {
      alvo.classList.add("guia-tela-destaque");
      elementoDestacado.current = alvo;
      alvo.scrollIntoView({ block: "center", behavior: "smooth" });
    }

    let quadro = 0;
    const reposicionar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => posicionarCartao(alvo));
    };
    reposicionar();
    const depoisDaRolagem = window.setTimeout(reposicionar, 480);
    window.addEventListener("scroll", reposicionar, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", reposicionar);

    return () => {
      window.clearTimeout(depoisDaRolagem);
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", reposicionar, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("resize", reposicionar);
      limparDestaque();
    };
  }, [
    aberto,
    modalAberto,
    passoAtual,
    passos,
    limparDestaque,
    posicionarCartao,
  ]);

  // "Ver guia" fora da área de ação: canto com menos botões por baixo,
  // reavaliado ao rolar/redimensionar/trocar de tela.
  useEffect(() => {
    if (aberto || modalAberto || !guia || !usuario) return;
    let quadro = 0;
    const reposicionar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const botao = botaoRef.current;
        setPosicaoBotao(
          melhorCanto(botao?.offsetWidth || 120, botao?.offsetHeight || 38, null),
        );
      });
    };
    reposicionar();
    window.addEventListener("scroll", reposicionar, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", reposicionar);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", reposicionar, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("resize", reposicionar);
    };
  }, [aberto, modalAberto, guia, usuario, location.pathname]);

  if (!guia || !usuario || passosDaTela.length === 0 || modalAberto) {
    return null;
  }

  const ultimoPasso = passoAtual >= passos.length - 1;
  const passo = passos[passoAtual];

  function dispensar() {
    if (chavePersistencia) marcarGuiaVisto(chavePersistencia);
    geracaoAbertura.current += 1;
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

  return (
    <>
      {!aberto && (
        <button
          ref={botaoRef}
          type="button"
          className="guia-tela-botao-ver"
          style={
            posicaoBotao
              ? { left: posicaoBotao.left, top: posicaoBotao.top }
              : undefined
          }
          onClick={abrirGuia}
          title={`Ver o guia da tela ${guia.titulo}`}
        >
          <FiHelpCircle />
          Ver guia
        </button>
      )}

      {aberto && passo && (
        <section
          ref={cartaoRef}
          className="guia-tela-cartao"
          style={
            posicaoCartao
              ? { left: posicaoCartao.left, top: posicaoCartao.top }
              : undefined
          }
          role="dialog"
          aria-label={`Guia da tela ${guia.titulo}`}
        >
          <header className="guia-tela-cabecalho">
            <span className="guia-tela-tela">{guia.titulo}</span>
            <span className="guia-tela-progresso">
              Passo {passoAtual + 1} de {passos.length}
            </span>
          </header>

          <div className="guia-tela-barra" aria-hidden="true">
            <span
              style={{
                width: `${((passoAtual + 1) / passos.length) * 100}%`,
              }}
            />
          </div>

          <h2 className="guia-tela-titulo">{passo.titulo}</h2>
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
