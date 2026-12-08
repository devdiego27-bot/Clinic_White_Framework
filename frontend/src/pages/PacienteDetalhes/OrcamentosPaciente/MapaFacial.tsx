import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type {
  MouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import type {
  OrcamentoPontoFormData,
  VistaMapaAplicacao,
} from "../../../types/orcamento";

interface MapaFacialProps {
  vista: VistaMapaAplicacao;

  pontos: OrcamentoPontoFormData[];

  pontoSelecionadoId?: string | null;

  somenteLeitura?: boolean;

  onAdicionarPonto?: (
    posicaoX: number,
    posicaoY: number,
  ) => void;

  onSelecionarPonto?: (
    pontoId: string,
  ) => void;

  onMoverPonto?: (
    pontoId: string,
    posicaoX: number,
    posicaoY: number,
  ) => void;
}

interface PosicaoPercentual {
  posicaoX: number;
  posicaoY: number;
}

interface ImagemAnatomicaProps {
  vista: VistaMapaAplicacao;
  clipId: string;
  imagemFrontal: string;
  imagemPerfil: string;
}

const URL_IMAGEM_FRONTAL =
  "https://upload.wikimedia.org/wikipedia/commons/b/b4/Head_ap_anatomy.jpg";

const URL_IMAGEM_PERFIL =
  "https://upload.wikimedia.org/wikipedia/commons/1/10/Lateral_head_anatomy.jpg";

/*
 * Armazena as imagens já convertidas em memória.
 *
 * Isso evita baixar e converter a mesma imagem
 * várias vezes quando o mapa aparece no formulário,
 * na visualização e no documento do PDF.
 */
const cacheImagens =
  new Map<string, Promise<string>>();

function limitar(
  valor: number,
  minimo: number,
  maximo: number,
) {
  return Math.min(
    maximo,
    Math.max(minimo, valor),
  );
}

function blobParaDataUrl(
  blob: Blob,
) {
  return new Promise<string>(
    (resolve, reject) => {
      const leitor =
        new FileReader();

      leitor.onloadend = () => {
        if (
          typeof leitor.result ===
          "string"
        ) {
          resolve(leitor.result);

          return;
        }

        reject(
          new Error(
            "Não foi possível converter a imagem anatômica.",
          ),
        );
      };

      leitor.onerror = () => {
        reject(
          new Error(
            "Não foi possível ler a imagem anatômica.",
          ),
        );
      };

      leitor.readAsDataURL(blob);
    },
  );
}

function carregarImagemComoDataUrl(
  url: string,
) {
  const imagemEmCache =
    cacheImagens.get(url);

  if (imagemEmCache) {
    return imagemEmCache;
  }

  const carregamento =
    fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "force-cache",
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Erro ao carregar imagem: ${response.status}`,
          );
        }

        return response.blob();
      })
      .then(blobParaDataUrl);

  cacheImagens.set(
    url,
    carregamento,
  );

  return carregamento;
}

function useImagemDataUrl(
  url: string,
) {
  const [
    imagem,
    setImagem,
  ] = useState(url);

  useEffect(() => {
    let componenteAtivo =
      true;

    async function carregar() {
      try {
        const dataUrl =
          await carregarImagemComoDataUrl(
            url,
          );

        if (componenteAtivo) {
          setImagem(dataUrl);
        }
      } catch (error) {
        /*
         * Mantém a URL original como alternativa
         * quando a conversão não puder ser feita.
         */
        console.error(
          "Erro ao preparar imagem anatômica:",
          error,
        );
      }
    }

    void carregar();

    return () => {
      componenteAtivo =
        false;
    };
  }, [url]);

  return imagem;
}

function ImagemAnatomica({
  vista,
  clipId,
  imagemFrontal,
  imagemPerfil,
}: ImagemAnatomicaProps) {
  if (vista === "FRONTAL") {
    return (
      <g
        clipPath={`url(#${clipId})`}
        pointerEvents="none"
      >
        <rect
          x="2"
          y="2"
          width="596"
          height="756"
          fill="#ffffff"
        />

        <image
          href={imagemFrontal}
          x="40"
          y="8"
          width="520"
          height="744"
          preserveAspectRatio="xMidYMid meet"
          pointerEvents="none"
        />
      </g>
    );
  }

  const imagemDePerfil = (
    <g
      clipPath={`url(#${clipId})`}
      pointerEvents="none"
    >
      <rect
        x="2"
        y="2"
        width="596"
        height="756"
        fill="#ffffff"
      />

      <image
        href={imagemPerfil}
        x="10"
        y="28"
        width="580"
        height="704"
        preserveAspectRatio="xMidYMid meet"
        pointerEvents="none"
      />
    </g>
  );

  if (
    vista === "PERFIL_DIREITO"
  ) {
    return (
      <g
        transform="translate(600 0) scale(-1 1)"
        pointerEvents="none"
      >
        {imagemDePerfil}
      </g>
    );
  }

  return imagemDePerfil;
}

function MapaFacial({
  vista,
  pontos,
  pontoSelecionadoId = null,
  somenteLeitura = false,
  onAdicionarPonto,
  onSelecionarPonto,
  onMoverPonto,
}: MapaFacialProps) {
  const svgRef =
    useRef<SVGSVGElement | null>(
      null,
    );

  const pontoArrastandoIdRef =
    useRef<string | null>(
      null,
    );

  const movimentouRef =
    useRef(false);

  const identificadorReact =
    useId();

  const clipId =
    `mapa-anatomico-${identificadorReact.replace(
      /:/g,
      "",
    )}`;

  const imagemFrontal =
    useImagemDataUrl(
      URL_IMAGEM_FRONTAL,
    );

  const imagemPerfil =
    useImagemDataUrl(
      URL_IMAGEM_PERFIL,
    );

  const pontosDaVista =
    pontos.filter(
      (ponto) =>
        ponto.vista === vista,
    );

  function calcularPosicao(
    clientX: number,
    clientY: number,
  ): PosicaoPercentual | null {
    const svg = svgRef.current;

    if (!svg) {
      return null;
    }

    const retangulo =
      svg.getBoundingClientRect();

    if (
      retangulo.width <= 0 ||
      retangulo.height <= 0
    ) {
      return null;
    }

    const posicaoX =
      ((clientX -
        retangulo.left) /
        retangulo.width) *
      100;

    const posicaoY =
      ((clientY -
        retangulo.top) /
        retangulo.height) *
      100;

    return {
      posicaoX: limitar(
        Number(
          posicaoX.toFixed(2),
        ),
        2,
        98,
      ),

      posicaoY: limitar(
        Number(
          posicaoY.toFixed(2),
        ),
        2,
        98,
      ),
    };
  }

  function adicionarPonto(
    event:
      MouseEvent<SVGSVGElement>,
  ) {
    if (somenteLeitura) {
      return;
    }

    /*
     * Impede que o sistema crie um ponto
     * novo após terminar de arrastar um
     * marcador já existente.
     */
    if (movimentouRef.current) {
      movimentouRef.current =
        false;

      return;
    }

    const posicao =
      calcularPosicao(
        event.clientX,
        event.clientY,
      );

    if (!posicao) {
      return;
    }

    onAdicionarPonto?.(
      posicao.posicaoX,
      posicao.posicaoY,
    );
  }

  function iniciarArraste(
    event:
      ReactPointerEvent<SVGGElement>,
    pontoId: string,
  ) {
    event.preventDefault();
    event.stopPropagation();

    onSelecionarPonto?.(
      pontoId,
    );

    if (somenteLeitura) {
      return;
    }

    pontoArrastandoIdRef.current =
      pontoId;

    movimentouRef.current =
      false;

    svgRef.current?.setPointerCapture(
      event.pointerId,
    );
  }

  function moverPonteiro(
    event:
      ReactPointerEvent<SVGSVGElement>,
  ) {
    if (somenteLeitura) {
      return;
    }

    const pontoId =
      pontoArrastandoIdRef.current;

    if (pontoId === null) {
      return;
    }

    const posicao =
      calcularPosicao(
        event.clientX,
        event.clientY,
      );

    if (!posicao) {
      return;
    }

    movimentouRef.current =
      true;

    onMoverPonto?.(
      pontoId,
      posicao.posicaoX,
      posicao.posicaoY,
    );
  }

  function finalizarArraste(
    event:
      ReactPointerEvent<SVGSVGElement>,
  ) {
    if (
      pontoArrastandoIdRef.current ===
      null
    ) {
      return;
    }

    pontoArrastandoIdRef.current =
      null;

    if (
      svgRef.current?.hasPointerCapture(
        event.pointerId,
      )
    ) {
      svgRef.current.releasePointerCapture(
        event.pointerId,
      );
    }

    /*
     * O reset ocorre depois do evento de clique.
     * Assim o clique gerado pelo arraste não cria
     * um marcador novo.
     */
    window.setTimeout(() => {
      movimentouRef.current =
        false;
    }, 0);
  }

  function selecionarPonto(
    event:
      MouseEvent<SVGGElement>,
    pontoId: string,
  ) {
    event.stopPropagation();

    onSelecionarPonto?.(
      pontoId,
    );
  }

  return (
    <div
      className={[
        "facial-map",

        somenteLeitura
          ? "facial-map-readonly"
          : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 600 760"
        role="img"
        aria-label="Mapa anatômico facial para marcação dos pontos de aplicação"
        onClick={adicionarPonto}
        onPointerMove={
          moverPonteiro
        }
        onPointerUp={
          finalizarArraste
        }
        onPointerCancel={
          finalizarArraste
        }
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              x="2"
              y="2"
              width="596"
              height="756"
              rx="28"
            />
          </clipPath>

          <filter
            id={`${clipId}-sombra`}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
          >
            <feDropShadow
              dx="0"
              dy="4"
              stdDeviation="4"
              floodColor="#302820"
              floodOpacity="0.3"
            />
          </filter>
        </defs>

        <rect
          x="2"
          y="2"
          width="596"
          height="756"
          rx="28"
          fill="#ffffff"
          stroke="#d9c8a8"
          strokeWidth="3"
        />

        <ImagemAnatomica
          vista={vista}
          clipId={clipId}
          imagemFrontal={
            imagemFrontal
          }
          imagemPerfil={
            imagemPerfil
          }
        />

        <rect
          x="2"
          y="2"
          width="596"
          height="756"
          rx="28"
          fill="none"
          stroke="#d9c8a8"
          strokeWidth="3"
          pointerEvents="none"
        />

        {pontosDaVista.map(
          (ponto) => {
            const posicaoX =
              ponto.posicaoX * 6;

            const posicaoY =
              ponto.posicaoY * 7.6;

            const selecionado =
              ponto.localId ===
              pontoSelecionadoId;

            return (
              <g
                key={ponto.localId}
                transform={`translate(${posicaoX} ${posicaoY})`}
                className={[
                  "application-marker",

                  selecionado
                    ? "selected"
                    : "",

                  somenteLeitura
                    ? "readonly"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                filter={`url(#${clipId}-sombra)`}
                onPointerDown={(
                  event,
                ) =>
                  iniciarArraste(
                    event,
                    ponto.localId,
                  )
                }
                onClick={(event) =>
                  selecionarPonto(
                    event,
                    ponto.localId,
                  )
                }
              >
                <circle
                  r={
                    selecionado
                      ? 24
                      : 21
                  }
                  fill={ponto.cor}
                  stroke="#ffffff"
                  strokeWidth={
                    selecionado
                      ? 6
                      : 5
                  }
                />

                <circle
                  r={
                    selecionado
                      ? 17
                      : 15
                  }
                  fill="rgba(255,255,255,0.12)"
                  stroke="rgba(255,255,255,0.6)"
                  strokeWidth="1.5"
                />

                <text
                  x="0"
                  y="1"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#ffffff"
                  fontSize="17"
                  fontWeight="900"
                  pointerEvents="none"
                >
                  {ponto.numero}
                </text>
              </g>
            );
          },
        )}
      </svg>

      {!somenteLeitura && (
        <p className="facial-map-instruction">
          Clique sobre a anatomia
          facial para adicionar um
          ponto. Arraste o marcador
          para reposicioná-lo.
        </p>
      )}

      <p className="facial-map-instruction">
        Ilustração anatômica:
        Patrick J. Lynch e C. Carl
        Jaffe — CC BY 2.5.
      </p>
    </div>
  );
}

export default MapaFacial;