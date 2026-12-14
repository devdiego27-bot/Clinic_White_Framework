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

import {
  escolherPosicaoLivre,
  posicaoLivre,
  type AreaUtil,
  type Posicao,
  type Retangulo,
  type Tamanho,
} from "./colocacao";

import "./guia-tela.css";

// Guia passo a passo por tela (decisão do Diego, 2026-12-12; varredura 3):
// na primeira abertura de cada tela principal, um cartão explica os
// elementos dela em passos curtos, com Avançar/Pular/Voltar e progresso.
// - O alvo real do passo ganha realce visível e a tela rola até ele.
// - Passo cujo alvo não existe na tela (aba fechada, lista vazia, módulo
//   sem aquele botão) é pulado automaticamente: nem aparece no progresso.
// - O cartão e o botão "Ver guia" NUNCA cobrem botão/campo/link visível
//   (varredura 4, frente C): a posição sai de uma busca exata de vão
//   livre entre todos os elementos interativos da tela (colocacao.ts).
//   Sem vão para o tamanho cheio, o elemento recolhe (botão vira ícone,
//   depois aba lateral mínima; cartão estreita e o texto rola dentro
//   dele) e, se nem recolhido couber, some até abrir espaço — cobrir
//   uma ação real (Próxima, Salvar, Cancelar, Excluir…) não é opção.
// - A posição é reavaliada ao rolar, redimensionar e quando a tela muda
//   sem rolar (troca de passo de assistente, aba, lista que carrega).
// - Texto importante (custo, selo, total, saldo…) também é obstáculo.
// - Sem vão: botão e cartão entram NO FLUXO da página, numa faixa
//   logo abaixo do cabeçalho (slot no AppLayout), empurrando o
//   conteúdo para baixo. A faixa reservada lateral da varredura 5
//   (396px) comprimia tabelas a ~600px em janela de 1257px e a
//   gaveta tinha altura forçada de quase a tela (branco gigante,
//   varredura 6): no fluxo nada é coberto, cortado nem comprimido,
//   e a altura é só a do conteúdo, botões logo abaixo do texto.
//   Preço aceito: em tela densa o guia rola junto com a página.
// - Com modal aberto na tela, guia e botão somem (nunca por cima do modal).
// Concluir ou pular registra por usuário+tela+ambiente no localStorage.

const PREFIXO_CHAVE = "guia-tela-visto";

// Respiro entre o guia e qualquer elemento interativo.
const FOLGA = 8;

// Escada de recolhimento do botão "Ver guia": completo → só ícone →
// aba lateral mínima → oculto (até abrir um vão).
type ModoBotao = "completo" | "compacto" | "aba";
const MODOS_BOTAO: ModoBotao[] = ["completo", "compacto", "aba"];
const TAMANHO_BOTAO_RECOLHIDO: Record<
  Exclude<ModoBotao, "completo">,
  Tamanho
> = {
  compacto: { largura: 44, altura: 44 },
  aba: { largura: 36, altura: 108 },
};
// Antes da primeira medição real (fonte ainda carregando, botão
// oculto): estimativa conservadora, maior que o botão renderizado.
const TAMANHO_BOTAO_ESTIMADO: Tamanho = { largura: 140, altura: 46 };

type EstadoBotao =
  | { modo: ModoBotao; left: number; top: number; fluxo?: boolean }
  | { modo: "oculto" };

// Escada de recolhimento do cartão: cada nível estreita e limita a
// altura (o texto rola dentro do cartão, Avançar/Pular sempre
// visíveis). O nível 0 é o cartão cheio, altura natural medida.
const NIVEIS_CARTAO: Array<{
  largura: number;
  alturaMaxima: number | null;
}> = [
  { largura: 380, alturaMaxima: null },
  { largura: 340, alturaMaxima: 240 },
  { largura: 300, alturaMaxima: 200 },
  { largura: 264, alturaMaxima: 168 },
  { largura: 240, alturaMaxima: 132 },
];
// Altura presumida do cartão cheio quando ele ainda não foi medido
// nesse tamanho (primeira abertura, troca de passo vindo de nível
// recolhido): conservadora, para nunca presumir menor que o real.
const ALTURA_CARTAO_ESTIMADA = 320;

type EstadoCartao =
  | { oculto: false; nivel: number; left: number; top: number; fluxo?: boolean }
  | { oculto: true };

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

// Área onde o guia pode pousar: depois da barra lateral (medida pelo
// conteúdo principal, não por número fixo) e abaixo do cabeçalho fixo,
// com margem das bordas da janela.
function areaUtil(): AreaUtil {
  const margem = 14;
  const principal = document.querySelector("main");
  // clientWidth/Height excluem a barra de rolagem clássica:
  // innerWidth a inclui e o cartão encostado na direita nascia
  // cortado (Convênios, Avançar fora da tela, varredura 6).
  const larguraJanela = document.documentElement.clientWidth;
  const alturaJanela = document.documentElement.clientHeight;
  const esquerdaConteudo = principal
    ? principal.getBoundingClientRect().left
    : larguraJanela > 900
      ? 260
      : 0;

  let topo = margem;
  for (const seletor of [
    ".app-environment-header",
    ".app-mobile-header",
  ]) {
    const cabecalho =
      document.querySelector<HTMLElement>(seletor);
    if (cabecalho && elementoVisivel(cabecalho)) {
      topo = Math.max(
        topo,
        cabecalho.getBoundingClientRect().bottom + 10,
      );
    }
  }
  if (topo === margem) topo = larguraJanela > 900 ? 86 : 80;

  return {
    left: Math.max(margem, esquerdaConteudo + margem),
    top: topo,
    right: larguraJanela - margem,
    bottom: alturaJanela - margem,
  };
}

// Tudo que a pessoa pode clicar ou preencher e está visível na janela:
// botões, links, campos, selects, abas, interruptores… dentro ou fora
// do conteúdo principal (rodapé fixo de assistente, gaveta, menu
// aberto). É contra esses retângulos que o guia prova que não cobre
// nada — a versão anterior só olhava botões/links do <main> e só nos
// 4 cantos, e cobria campo e botão de rodapé.
const SELETOR_INTERATIVO = [
  "button",
  "a[href]",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "iframe",
  "[role='button']",
  "[role='tab']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "[role='menuitem']",
  "[role='option']",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]",
].join(", ");

function obstaculosInterativos(
  area: AreaUtil,
  alvo: HTMLElement | null,
): Retangulo[] {
  const obstaculos: Retangulo[] = [];

  for (const item of document.querySelectorAll<HTMLElement>(
    SELETOR_INTERATIVO,
  )) {
    if (item.closest(".guia-tela-cartao, .guia-tela-botao-ver")) {
      continue;
    }
    if (item.closest("[aria-hidden='true']")) continue;
    const tabindex = item.getAttribute("tabindex");
    if (tabindex !== null && Number(tabindex) < 0) continue;

    const caixa = item.getBoundingClientRect();
    if (caixa.width <= 0 || caixa.height <= 0) continue;
    // Fora da área útil não bloqueia posição nenhuma dentro dela.
    if (
      caixa.right <= area.left ||
      caixa.left >= area.right ||
      caixa.bottom <= area.top ||
      caixa.top >= area.bottom
    ) {
      continue;
    }
    if (!elementoVisivel(item)) continue;

    obstaculos.push({
      left: caixa.left,
      top: caixa.top,
      width: caixa.width,
      height: caixa.height,
    });
  }

  // O alvo destacado também não pode ficar sob o cartão (com respiro
  // extra para o contorno do realce). Alvo que é um contêiner grande
  // (grade, tabela) não entra inteiro: os interativos dentro dele já
  // são obstáculos, e bloquear o contêiner todo esconderia o cartão
  // sem necessidade.
  if (alvo) {
    const caixa = alvo.getBoundingClientRect();
    const areaAlvo = caixa.width * caixa.height;
    const areaJanela =
      (area.right - area.left) * (area.bottom - area.top);
    if (caixa.width > 0 && areaAlvo <= areaJanela * 0.3) {
      const respiro = 6;
      obstaculos.push({
        left: caixa.left - respiro,
        top: caixa.top - respiro,
        width: caixa.width + respiro * 2,
        height: caixa.height + respiro * 2,
      });
    }
  }

  return obstaculos;
}


// Texto importante também é obstáculo (varredura 5): antes só
// interativos contavam e o "Ver guia" pousava sobre custo/status de
// Produtos, selo de Convênios, total do orçamento, saldo/parcela da
// ficha, referente de Recibos e selos/cabeçalho de Contas. Entram
// títulos, parágrafos, rótulos, células e selos visíveis com texto,
// fora da barra lateral/cabeçalho (a área útil já os exclui).
// Contêiner grande (card, grade) não entra inteiro: os textos e
// interativos dentro dele já bloqueiam onde importa.
// Além das tags de texto, entram: qualquer elemento com texto
// direto (span/div/strong/small com valor, total, selo — era o que
// faltava e o guia pousava sobre cards/badges/totais/cabeçalhos),
// cartões e imagens/gráficos. Contêiner grande (>30% da área) não
// entra inteiro: os textos e interativos dentro dele já bloqueiam.
const SELETOR_TEXTO =
  "h1, h2, h3, h4, h5, h6, p, label, td, th, li, dt, dd, caption, " +
  "span, strong, small, em, b, i, img, canvas, " +
  "[class*='badge'], [class*='selo'], [class*='status'], " +
  "[class*='total'], [class*='saldo'], [class*='counter'], " +
  "[class*='contador'], [class*='card'], [class*='cartao']";

function temTextoDireto(elemento: HTMLElement) {
  for (const no of elemento.childNodes) {
    if (no.nodeType === 3 && no.textContent?.trim()) return true;
  }
  return false;
}

function obstaculosTexto(area: AreaUtil): Retangulo[] {
  const candidatos: Array<{ elemento: HTMLElement; caixa: DOMRect }> = [];
  const principal = document.querySelector("main");
  if (!principal) return [];
  const areaJanela = (area.right - area.left) * (area.bottom - area.top);
  for (const item of principal.querySelectorAll<HTMLElement>(SELETOR_TEXTO)) {
    if (item.closest(".guia-tela-cartao, .guia-tela-botao-ver, .guia-tela-slot")) continue;
    if (item.closest("[aria-hidden='true']")) continue;
    const ehMidia = item.tagName === "IMG" || item.tagName === "CANVAS";
    if (!ehMidia && !item.textContent?.trim()) continue;
    // span/div de layout sem texto próprio não é obstáculo; o texto
    // dele está nos filhos, que entram por conta própria.
    if (!ehMidia && item.children.length > 0 && !temTextoDireto(item)
        && !/^(TD|TH|LI|LABEL|H[1-6]|P)$/.test(item.tagName)) continue;
    const caixa = item.getBoundingClientRect();
    if (caixa.width <= 0 || caixa.height <= 0) continue;
    if (
      caixa.right <= area.left || caixa.left >= area.right ||
      caixa.bottom <= area.top || caixa.top >= area.bottom
    ) continue;
    if (caixa.width * caixa.height > areaJanela * 0.3) continue;
    if (!elementoVisivel(item)) continue;
    candidatos.push({ elemento: item, caixa });
  }
  // Mantém o maior contêiner de cada ramo (td vence o selo dentro
  // dele); descendente de já mantido é redundante.
  candidatos.sort(
    (a, b) => b.caixa.width * b.caixa.height - a.caixa.width * a.caixa.height,
  );
  const mantidos: HTMLElement[] = [];
  const obstaculos: Retangulo[] = [];
  for (const { elemento, caixa } of candidatos) {
    if (obstaculos.length >= 900) break;
    if (mantidos.some((pai) => pai.contains(elemento))) continue;
    mantidos.push(elemento);
    obstaculos.push({
      left: caixa.left, top: caixa.top,
      width: caixa.width, height: caixa.height,
    });
  }
  return obstaculos;
}

function todosObstaculos(area: AreaUtil, alvo: HTMLElement | null) {
  return [
    ...obstaculosInterativos(area, alvo),
    ...obstaculosTexto(area),
  ];
}

function modalAbertoNaTela() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      "[class*='modal-backdrop'], [class*='modal-overlay']",
    ),
  ).some(elementoVisivel);
}

// Mudança na tela fora do próprio guia (passo de assistente, aba,
// lista que carregou): reposicionar. Mudança só dentro do guia é o
// nosso próprio reposicionamento — ignorar evita laço.
function mutacaoForaDoGuia(mutacoes: MutationRecord[]) {
  return mutacoes.some((mutacao) => {
    const alvo = mutacao.target as Element;
    return !alvo.closest?.(
      ".guia-tela-cartao, .guia-tela-botao-ver",
    );
  });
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
  // null = ainda não calculado (elemento renderizado invisível, só
  // para medir); "oculto" = não há vão livre nem recolhido.
  const [estadoCartao, setEstadoCartao] =
    useState<EstadoCartao | null>(null);
  const [estadoBotao, setEstadoBotao] =
    useState<EstadoBotao | null>(null);
  const [modalAberto, setModalAberto] = useState(false);

  const elementoDestacado = useRef<HTMLElement | null>(null);
  const cartaoRef = useRef<HTMLElement | null>(null);
  const botaoRef = useRef<HTMLButtonElement | null>(null);
  const geracaoAbertura = useRef(0);
  // Espelhos para o cálculo de posição ler o estado atual sem depender
  // de fechamento velho nos ouvintes de rolagem/mutação.
  const estadoBotaoRef = useRef<EstadoBotao | null>(null);
  const estadoCartaoRef = useRef<EstadoCartao | null>(null);
  const medidaBotaoCompleto = useRef<Tamanho>(
    TAMANHO_BOTAO_ESTIMADO,
  );
  // Nível de recolhimento do cartão neste passo: só encolhe enquanto o
  // passo está aberto (crescer de volta a cada rolagem faria o cartão
  // piscar de tamanho); volta ao cheio na troca de passo/abertura.
  const nivelCartaoRef = useRef(0);
  // Sem vão livre, botão/cartão vão para o fluxo da página (faixa
  // abaixo do cabeçalho). Latched: botão até trocar de tela, cartão
  // até fechar/reabrir — para não oscilar entre fluxo e flutuante
  // a cada rolagem ou mutação da tela.
  const fluxoBotaoRef = useRef(false);
  const fluxoCartaoRef = useRef(false);

  const aplicarEstadoBotao = useCallback(
    (novo: EstadoBotao) => {
      const atual = estadoBotaoRef.current;
      const igual =
        atual !== null &&
        atual.modo === novo.modo &&
        (novo.modo === "oculto" ||
          (atual.modo !== "oculto" &&
            Boolean(atual.fluxo) === Boolean(novo.fluxo) &&
            Math.abs(atual.left - novo.left) < 0.5 &&
            Math.abs(atual.top - novo.top) < 0.5));
      if (igual) return;
      estadoBotaoRef.current = novo;
      setEstadoBotao(novo);
    },
    [],
  );

  const aplicarEstadoCartao = useCallback(
    (novo: EstadoCartao) => {
      const atual = estadoCartaoRef.current;
      const igual =
        atual !== null &&
        atual.oculto === novo.oculto &&
        (novo.oculto ||
          (!atual.oculto &&
            atual.nivel === novo.nivel && Boolean(atual.fluxo) === Boolean(novo.fluxo) &&
            Math.abs(atual.left - novo.left) < 0.5 &&
            Math.abs(atual.top - novo.top) < 0.5));
      if (igual) return;
      estadoCartaoRef.current = novo;
      setEstadoCartao(novo);
    },
    [],
  );

  const limparDestaque = useCallback(() => {
    if (elementoDestacado.current) {
      elementoDestacado.current.classList.remove("guia-tela-destaque");
      elementoDestacado.current = null;
    }
  }, []);

  // Botão "Ver guia": maior modo que couber num vão livre, preferindo
  // o canto inferior direito (aba: borda direita, meio da altura).
  // Se a posição atual continua livre, fica nela — o botão não pula
  // de lugar a cada rolagem.
  const posicionarBotao = useCallback(() => {
    if (fluxoBotaoRef.current) {
      aplicarEstadoBotao({ modo: "completo", left: 0, top: 0, fluxo: true });
      return;
    }
    const botao = botaoRef.current;
    const atual = estadoBotaoRef.current;
    if (botao && (!atual || atual.modo === "completo")) {
      medidaBotaoCompleto.current = {
        largura: Math.max(
          botao.offsetWidth,
          TAMANHO_BOTAO_ESTIMADO.largura,
        ),
        altura: Math.max(
          botao.offsetHeight,
          TAMANHO_BOTAO_ESTIMADO.altura,
        ),
      };
    }

    const area = areaUtil();
    const obstaculos = todosObstaculos(area, null);

    for (const modo of MODOS_BOTAO) {
      const tamanho =
        modo === "completo"
          ? medidaBotaoCompleto.current
          : TAMANHO_BOTAO_RECOLHIDO[modo];

      if (
        atual &&
        atual.modo === modo &&
        posicaoLivre(atual, tamanho, area, obstaculos, FOLGA)
      ) {
        return;
      }

      const ancora: Posicao =
        modo === "aba"
          ? {
              left: area.right - tamanho.largura,
              top:
                (area.top + area.bottom) / 2 - tamanho.altura / 2,
            }
          : {
              left: area.right - tamanho.largura,
              top: area.bottom - tamanho.altura,
            };
      const posicao = escolherPosicaoLivre({
        tamanho,
        area,
        obstaculos,
        folga: FOLGA,
        ancora,
        pesoVertical: modo === "aba" ? 0.3 : 2,
      });
      if (posicao) {
        aplicarEstadoBotao({ modo, ...posicao });
        return;
      }
    }

    // Sem vão nem para a aba sobre o conteúdo: entra no fluxo da
    // página, abaixo do cabeçalho — presença consistente sem
    // cobrir nem comprimir nada.
    fluxoBotaoRef.current = true;
    aplicarEstadoBotao({ modo: "completo", left: 0, top: 0, fluxo: true });
  }, [aplicarEstadoBotao]);

  // Cartão do passo: mesmo princípio, descendo a escada de tamanhos
  // até caber sem cobrir interativo nem o alvo destacado.
  const posicionarCartao = useCallback(
    (alvo: HTMLElement | null) => {
      if (fluxoCartaoRef.current) {
        // No fluxo nesta abertura: fica na faixa abaixo do cabeçalho.
        aplicarEstadoCartao({
          oculto: false, nivel: 0, fluxo: true, left: 0, top: 0,
        });
        return;
      }
      const area = areaUtil();
      const obstaculos = todosObstaculos(area, alvo);
      const atual = estadoCartaoRef.current;
      const cartao = cartaoRef.current;

      for (
        let nivel = nivelCartaoRef.current;
        nivel < NIVEIS_CARTAO.length;
        nivel += 1
      ) {
        const definicao = NIVEIS_CARTAO[nivel];
        const largura = Math.min(
          definicao.largura,
          document.documentElement.clientWidth - 36,
        );
        // Altura presumida nunca menor que a real: nível recolhido
        // presume o teto dele; nível cheio usa a medição quando o
        // cartão já está renderizado cheio, senão a estimativa.
        const altura =
          definicao.alturaMaxima ??
          (atual && !atual.oculto && atual.nivel === 0 && cartao
            ? cartao.offsetHeight
            : ALTURA_CARTAO_ESTIMADA);
        const tamanho: Tamanho = { largura, altura };

        if (
          atual &&
          !atual.oculto &&
          atual.nivel === nivel &&
          posicaoLivre(atual, tamanho, area, obstaculos, FOLGA)
        ) {
          nivelCartaoRef.current = nivel;
          return;
        }

        const posicao = escolherPosicaoLivre({
          tamanho,
          area,
          obstaculos,
          folga: FOLGA,
        });
        if (posicao) {
          nivelCartaoRef.current = nivel;
          aplicarEstadoCartao({
            oculto: false,
            nivel,
            ...posicao,
          });
          return;
        }
      }

      // Nem o menor cartão cabe sem cobrir texto/botão: entra no
      // fluxo da página (empurra o conteúdo, altura só do texto)
      // em vez de sumir ou comprimir a tela.
      fluxoCartaoRef.current = true;
      aplicarEstadoCartao({
        oculto: false, nivel: 0, fluxo: true, left: 0, top: 0,
      });
    },
    [aplicarEstadoCartao],
  );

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
      nivelCartaoRef.current = 0;
      fluxoCartaoRef.current = false;
      setPassos(validos);
      setPassoAtual(0);
      setAberto(true);
    };

    tentar();
    // passosDaTela é derivado de rota+ambiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, areaEfetiva, usuario?.id]);

  // Primeira abertura da tela (por usuário e ambiente): abre sozinho.
  // Trocar de tela/ambiente fecha qualquer guia aberto e reavalia; a
  // posição da tela anterior não vale para a nova.
  useEffect(() => {
    geracaoAbertura.current += 1;
    setAberto(false);
    setPassos([]);
    setPassoAtual(0);
    nivelCartaoRef.current = 0;
    fluxoCartaoRef.current = false;
    fluxoBotaoRef.current = false;
    estadoBotaoRef.current = null;
    setEstadoBotao(null);
    estadoCartaoRef.current = null;
    setEstadoCartao(null);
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
  // rolagem, a cada rolagem/redimensionamento e quando a tela muda
  // sem rolar (sem rolar de novo).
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

    nivelCartaoRef.current = 0;
    if (alvo) {
      alvo.classList.add("guia-tela-destaque");
      elementoDestacado.current = alvo;
      // No fluxo, o cartão fica no topo da página: rolar até o alvo
      // esconderia o Avançar/Pular. O realce aparece quando a pessoa
      // rola; flutuante, a tela rola até o alvo como antes.
      if (!fluxoCartaoRef.current) {
        alvo.scrollIntoView({ block: "center", behavior: "smooth" });
      }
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
    const observador = new MutationObserver((mutacoes) => {
      if (mutacaoForaDoGuia(mutacoes)) reposicionar();
    });
    observador.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });

    return () => {
      window.clearTimeout(depoisDaRolagem);
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", reposicionar, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("resize", reposicionar);
      observador.disconnect();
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

  // "Ver guia" num vão livre, reavaliado ao rolar/redimensionar, ao
  // trocar de tela e quando a tela muda sem rolar.
  useEffect(() => {
    if (aberto || modalAberto || !guia || !usuario) return;
    let quadro = 0;
    const reposicionar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(posicionarBotao);
    };
    reposicionar();
    window.addEventListener("scroll", reposicionar, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", reposicionar);
    const observador = new MutationObserver((mutacoes) => {
      if (mutacaoForaDoGuia(mutacoes)) reposicionar();
    });
    observador.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", reposicionar, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("resize", reposicionar);
      observador.disconnect();
    };
  }, [
    aberto,
    modalAberto,
    guia,
    usuario,
    location.pathname,
    posicionarBotao,
  ]);

  if (!guia || !usuario || passosDaTela.length === 0 || modalAberto) {
    return null;
  }

  const ultimoPasso = passoAtual >= passos.length - 1;
  const passo = passos[passoAtual];

  function dispensar() {
    if (chavePersistencia) marcarGuiaVisto(chavePersistencia);
    geracaoAbertura.current += 1;
    fluxoCartaoRef.current = false;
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

  const botaoFluxo =
    estadoBotao && estadoBotao.modo !== "oculto" && estadoBotao.fluxo;
  const modoBotao =
    estadoBotao && estadoBotao.modo !== "oculto" && !botaoFluxo
      ? estadoBotao.modo
      : "completo";
  const nivelCartao =
    estadoCartao && !estadoCartao.oculto ? estadoCartao.nivel : 0;
  const definicaoCartao = NIVEIS_CARTAO[nivelCartao];
  const cartaoFluxo =
    estadoCartao && !estadoCartao.oculto && estadoCartao.fluxo;
  // Faixa no fluxo (slot do AppLayout, abaixo do cabeçalho). Só é
  // procurada depois do primeiro cálculo, quando o slot já existe.
  const slot =
    botaoFluxo || cartaoFluxo
      ? document.getElementById("guia-tela-slot")
      : null;

  const botaoVer = !aberto && estadoBotao?.modo !== "oculto" && (
    <button
      ref={botaoRef}
      type="button"
      className={`guia-tela-botao-ver guia-tela-botao-ver--${modoBotao}${botaoFluxo ? " guia-tela-botao-ver--fluxo" : ""}`}
      style={
        botaoFluxo
          ? undefined
          : estadoBotao && "left" in estadoBotao
            ? { left: estadoBotao.left, top: estadoBotao.top }
            : // Ainda sem posição provada livre: invisível, nunca
              // pousado sobre um botão/campo "provisoriamente".
              { visibility: "hidden" }
      }
      onClick={abrirGuia}
      title={`Ver o guia da tela ${guia.titulo}`}
      aria-label={`Ver o guia da tela ${guia.titulo}`}
    >
      <FiHelpCircle />
      <span className="guia-tela-botao-texto">Ver guia</span>
    </button>
  );

  const cartao = aberto && passo && !estadoCartao?.oculto && (
    <section
      ref={cartaoRef}
      className={`guia-tela-cartao${cartaoFluxo ? " guia-tela-cartao--fluxo" : ""}`}
      style={
        cartaoFluxo
          ? undefined
          : estadoCartao && !estadoCartao.oculto
            ? {
                left: estadoCartao.left,
                top: estadoCartao.top,
                width:
                  nivelCartao > 0 ? definicaoCartao.largura : undefined,
                maxHeight: definicaoCartao.alturaMaxima ?? undefined,
              }
            : { visibility: "hidden" }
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
  );

  return (
    <>
      {botaoVer &&
        (botaoFluxo && slot ? createPortal(botaoVer, slot) : botaoVer)}
      {cartao &&
        (cartaoFluxo && slot ? createPortal(cartao, slot) : cartao)}
    </>
  );
}

export default GuiaTela;
