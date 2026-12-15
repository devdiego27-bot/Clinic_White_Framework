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
  createPortal,
} from "react-dom";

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
// - O alvo real do passo ganha realce visível.
// - Passo cujo alvo não existe na tela (aba fechada, lista vazia, módulo
//   sem aquele botão) é pulado automaticamente: nem aparece no progresso.
// - Botão "Ver guia" e cartão vivem SEMPRE no fluxo da página, na faixa
//   logo abaixo do cabeçalho (slot #guia-tela-slot no AppLayout, via
//   portal), empurrando o conteúdo para baixo (varredura 7).
//
// Por que não flutuante (causa raiz da cobertura na Demo real, varredura 7):
// a colocação flutuante da varredura 6 provava vão livre apenas no instante
// da medição, com a página parada — e a prova local media topo/meio/fim já
// assentados. Na Demo real, com dados de verdade, o botão fixo cobria
// botões/cards/totais/cabeçalhos porque:
//   1. Rolagem: elemento `position: fixed` fica parado na janela enquanto
//      o conteúdo rola por baixo dele. O reposicionamento só acontecia no
//      próximo quadro após o evento de rolagem (requestAnimationFrame),
//      então durante a rolagem — e em qualquer captura no meio dela — o
//      conteúdo passava sob o botão. Cobertura zero durante TODA a rolagem
//      é impossível com elemento fixo sobre conteúdo que rola: ou ele pula
//      de vão em vão perseguindo a tela, ou cobre no caminho.
//   2. Vão "livre" era só entre os obstáculos conhecidos: contêineres
//      grandes (>30% da área), divs de layout sem texto direto, fundos de
//      card, gráficos e elementos fora do <main> não bloqueavam, então o
//      botão pousava sobre card/total/cabeçalho que a medição não via.
//   3. Conteúdo real muda depois da medição (dados que chegam, fontes,
//      gráficos que redimensionam, cabeçalhos sticky): a posição provada
//      para a tela vazia/carregando deixava de ser livre com a tela cheia.
// No fluxo, cobertura zero é por construção, em 1257px, 1920px ou qualquer
// largura, parado ou rolando: o guia ocupa o próprio espaço e nada fica
// embaixo dele. Altura do cartão é só a do conteúdo (sem branco gigante,
// varredura 6), botões logo abaixo do texto, inclusive passo único.
// Preço aceito: em tela densa o guia rola junto com a página e não há
// rolagem automática até o alvo (esconderia o Avançar/Pular); o realce
// aparece quando a pessoa rola até ele.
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
  if (typeof elemento.checkVisibility === "function") {
    return elemento.checkVisibility({
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  }
  const estilo = window.getComputedStyle(elemento);
  return (
    estilo.display !== "none" &&
    estilo.visibility !== "hidden" &&
    estilo.opacity !== "0"
  );
}

// Título e cabeçalho nunca são alvo do guia (padronização visual):
// o passo genérico antigo destacava o h1 e o título aparecia em
// caixa gigante. Botão de ação dentro do cabeçalho continua válido.
function ehTituloOuCabecalho(elemento: HTMLElement) {
  if (/^H[12]$/.test(elemento.tagName)) return true;
  if (elemento.tagName === "HEADER") return true;
  const classe = elemento.className || "";
  return /(eyebrow|etiqueta)/.test(classe);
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
          !ehTituloOuCabecalho(item) &&
          !item.closest(".guia-tela-cartao, .guia-tela-botao-ver"),
      );
      if (achado) return achado;
    } catch {
      // Seletor inválido não pode quebrar a tela: passo é pulado.
    }
  }
  return null;
}

function modalAbertoNaTela() {
  // Qualquer modal esconde o guia: backdrops/overlays nomeados,
  // fundos de fluxo/compra/assinatura, gavetas, cadastro rápido,
  // diálogos aria-modal e SweetAlert aberto.
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      [
        "[class*='modal-backdrop']",
        "[class*='modal-overlay']",
        ".fluxo-modal-fundo",
        ".compra-modal-fundo",
        ".assinatura-local__modal-fundo",
        ".plano-tratamento-conclusao-modal-fundo",
        ".cadastro-rapido-global__overlay",
        ".patient-form-backdrop",
        ".marketing-drawer-overlay",
        ".recibos-modal",
        ".photo-modal",
        ".budget-preview-modal",
        ".finance-close-overlay",
        "[aria-modal='true']",
        ".swal2-container.swal2-shown",
      ].join(", "),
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
  const [modalAberto, setModalAberto] = useState(false);

  const elementoDestacado = useRef<HTMLElement | null>(null);
  const geracaoAbertura = useRef(0);

  const limparDestaque = useCallback(() => {
    if (elementoDestacado.current) {
      elementoDestacado.current.classList.remove("guia-tela-destaque");
      elementoDestacado.current = null;
    }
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

  // Realce do alvo real do passo. Sem rolagem automática: o cartão fica
  // no fluxo no topo da página e rolar até o alvo esconderia o
  // Avançar/Pular (mesmo comportamento do fluxo da varredura 6).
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
    }

    return () => {
      limparDestaque();
    };
  }, [aberto, modalAberto, passoAtual, passos, limparDestaque]);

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

  // Faixa no fluxo (slot do AppLayout, abaixo do cabeçalho). Se o slot
  // não existir nesta tela, o guia renderiza no próprio lugar — também
  // no fluxo, nunca flutuante.
  const slot = document.getElementById("guia-tela-slot");

  const botaoVer = !aberto && (
    <button
      type="button"
      className="guia-tela-botao-ver guia-tela-botao-ver--fluxo"
      onClick={abrirGuia}
      title={`Ver o guia da tela ${guia.titulo}`}
      aria-label={`Ver o guia da tela ${guia.titulo}`}
    >
      <FiHelpCircle />
      <span className="guia-tela-botao-texto">Ver guia</span>
    </button>
  );

  const cartao = aberto && passo && (
    <section
      className="guia-tela-cartao guia-tela-cartao--fluxo"
      role="dialog"
      aria-label={`Guia da tela ${guia.titulo}`}
    >
      <header className="guia-tela-cabecalho">
        <span className="guia-tela-tela">{guia.titulo}</span>
        <span className="guia-tela-progresso">
          {`Passo ${passoAtual + 1} de ${passos.length}`}
        </span>
      </header>

      {/* Barra em linha própria, abaixo do cabeçalho "Passo X de
          Y" (varredura 10: cruzava o texto). Estrutura separada;
          o ajuste fino de margem/altura é da frente visual. */}
      <div
        className="guia-tela-barra"
        role="progressbar"
        aria-label={`Progresso do guia: passo ${passoAtual + 1} de ${passos.length}`}
        aria-valuemin={1}
        aria-valuemax={passos.length}
        aria-valuenow={passoAtual + 1}
      >
        <span
          className="guia-tela-barra-preenchimento"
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
  );

  return (
    <>
      {botaoVer && (slot ? createPortal(botaoVer, slot) : botaoVer)}
      {cartao && (slot ? createPortal(cartao, slot) : cartao)}
    </>
  );
}

export default GuiaTela;
