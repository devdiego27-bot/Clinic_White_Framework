import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

interface GerarPdfOrcamentoParametros {
  elemento: HTMLElement;
  nomeArquivo: string;
  onProgresso?: (etapa: string) => void;
}

// Causa raiz do PDF que ficava >60s sem baixar: as esperas por fontes
// e imagens (imagem anatômica externa do mapa, via Wikimedia) não
// tinham timeout — imagem quebrada/lenta travava a promessa para
// sempre, sem progresso nem erro. Agora toda espera tem limite, imagem
// externa não bloqueia (pontos do mapa são mantidos) e a captura tem
// timeout com erro explícito para tentar de novo.
function comTimeout<T>(promessa: Promise<T>, ms: number, rotulo: string): Promise<T> {
  return Promise.race([
    promessa,
    new Promise<T>((_resolve, reject) =>
      window.setTimeout(
        () => reject(new Error(`Tempo esgotado ao ${rotulo}. Tente novamente.`)),
        ms,
      ),
    ),
  ]);
}

function aguardarComLimite(promessa: Promise<unknown>, ms: number) {
  return Promise.race([
    promessa.catch(() => undefined),
    new Promise((resolve) => window.setTimeout(resolve, ms)),
  ]);
}

const LARGURA_DOCUMENTO_PX = 794;
const ALTURA_DOCUMENTO_PX = 1123;

const MARGEM_LATERAL_MM = 4;
const MARGEM_SUPERIOR_MM = 4;
const MARGEM_INFERIOR_MM = 4;

const ESTILOS_PDF = `
  .budget-document-pdf {
    width: 794px !important;
    min-width: 794px !important;
    max-width: 794px !important;

    height: 1123px !important;
    min-height: 1123px !important;
    max-height: 1123px !important;

    display: flex !important;
    flex-direction: column !important;

    margin: 0 !important;
    padding: 24px 30px 16px !important;

    overflow: hidden !important;

    background: #ffffff !important;
    color: #302b25 !important;

    box-sizing: border-box !important;

    font-family:
      Inter,
      Arial,
      sans-serif !important;

    font-size: 8px !important;
  }

  .budget-document-pdf *,
  .budget-document-pdf *::before,
  .budget-document-pdf *::after {
    box-sizing: border-box !important;
  }

  /* CABEÇALHO */

  .budget-document-pdf
    .budget-document-header {
    display: flex !important;
    align-items: flex-start !important;
    justify-content: space-between !important;

    gap: 18px !important;

    padding-bottom: 12px !important;

    border-bottom:
      2px solid #b28a47 !important;

    flex: 0 0 auto !important;
  }

  .budget-document-pdf
    .budget-brand {
    display: flex !important;
    align-items: center !important;

    gap: 11px !important;
  }

  .budget-document-pdf
    .budget-brand-symbol {
    width: 52px !important;
    height: 52px !important;

    display: flex !important;
    align-items: center !important;
    justify-content: center !important;

    flex-shrink: 0 !important;

    border-radius: 14px !important;

    font-size: 18px !important;
    font-weight: 900 !important;
  }

  .budget-document-pdf
    .budget-brand span,
  .budget-document-pdf
    .budget-document-title span,
  .budget-document-pdf
    .budget-document-number > span {
    font-size: 7.5px !important;
    font-weight: 900 !important;
    letter-spacing: 0.11em !important;
  }

  .budget-document-pdf
    .budget-brand h1 {
    margin: 2px 0 3px !important;

    font-size: 23px !important;
    line-height: 1.05 !important;
  }

  .budget-document-pdf
    .budget-brand p {
    max-width: 440px !important;

    margin: 0 !important;

    font-size: 7.5px !important;
    line-height: 1.35 !important;
  }

  .budget-document-pdf
    .budget-document-number {
    min-width: 120px !important;

    padding: 9px 11px !important;

    border-radius: 10px !important;
  }

  .budget-document-pdf
    .budget-document-number strong {
    display: block !important;

    margin: 4px 0 3px !important;

    font-size: 14px !important;
  }

  .budget-document-pdf
    .budget-document-number small {
    font-size: 7.5px !important;
  }

  /* TÍTULO */

  .budget-document-pdf
    .budget-document-title {
    display: flex !important;
    align-items: flex-end !important;
    justify-content: space-between !important;

    gap: 18px !important;

    padding: 11px 0 7px !important;

    flex: 0 0 auto !important;
  }

  .budget-document-pdf
    .budget-document-title h2 {
    margin: 3px 0 0 !important;

    font-size: 21px !important;
    line-height: 1.08 !important;
  }

  .budget-document-pdf
    .budget-document-title
    > div:last-child {
    min-width: 95px !important;

    text-align: right !important;
  }

  .budget-document-pdf
    .budget-document-title
    > div:last-child
    strong {
    display: block !important;

    margin-top: 3px !important;

    font-size: 9px !important;
  }

  /* TÍTULOS DAS SEÇÕES */

  .budget-document-pdf
    .budget-patient-section h3,
  .budget-document-pdf
    .budget-items-section h3,
  .budget-document-pdf
    .budget-observations h3 {
    margin: 0 0 5px !important;
    padding-bottom: 4px !important;

    border-bottom:
      1px solid #e8e0d5 !important;

    color: #4e4437 !important;

    font-size: 10.5px !important;
    font-weight: 800 !important;
  }

  /* DADOS DO PACIENTE */

  .budget-document-pdf
    .budget-patient-section {
    margin-top: 4px !important;

    flex: 0 0 auto !important;
  }

  .budget-document-pdf
    .budget-patient-grid {
    display: grid !important;

    grid-template-columns:
      repeat(
        3,
        minmax(0, 1fr)
      ) !important;

    gap: 4px !important;
  }

  .budget-document-pdf
    .budget-patient-grid > div {
    padding: 5px 7px !important;

    border-radius: 6px !important;
  }

  .budget-document-pdf
    .budget-patient-grid span {
    display: block !important;

    margin-bottom: 2px !important;

    font-size: 6px !important;
    font-weight: 900 !important;
  }

  .budget-document-pdf
    .budget-patient-grid strong {
    display: block !important;

    font-size: 8px !important;
    line-height: 1.25 !important;

    overflow-wrap: anywhere !important;
  }

  /* PROCEDIMENTOS E VALORES */

  .budget-document-pdf
    .budget-items-section {
    margin-top: 8px !important;

    flex: 0 0 auto !important;
  }

  .budget-document-pdf
    .budget-items-financial-layout {
    display: grid !important;

    grid-template-columns:
      minmax(0, 1fr)
      225px !important;

    gap: 10px !important;

    align-items: stretch !important;
  }

  .budget-document-pdf
    .budget-items-table-wrapper {
    min-width: 0 !important;
  }

  .budget-document-pdf table {
    width: 100% !important;
    max-width: 100% !important;

    table-layout: fixed !important;
    border-collapse: collapse !important;
  }

  .budget-document-pdf
    .budget-items-table th {
    padding: 5px 6px !important;

    font-size: 6.5px !important;
    font-weight: 900 !important;
  }

  .budget-document-pdf
    .budget-items-table td {
    padding: 5px 6px !important;

    font-size: 7.5px !important;
    line-height: 1.25 !important;

    vertical-align: top !important;

    overflow-wrap: anywhere !important;
    word-break: break-word !important;
  }

  .budget-document-pdf
    .budget-items-table td strong {
    font-size: 7.5px !important;
  }

  .budget-document-pdf
    .budget-items-table td small {
    display: block !important;

    margin-top: 2px !important;

    font-size: 6.3px !important;
    line-height: 1.2 !important;
  }

  .budget-document-pdf
    .budget-totals {
    width: 100% !important;
    height: 100% !important;

    display: flex !important;
    flex-direction: column !important;
    justify-content: center !important;

    margin: 0 !important;
    padding: 7px 9px !important;

    border-radius: 8px !important;
  }

  .budget-document-pdf
    .budget-totals > div {
    padding: 2px 0 !important;
  }

  .budget-document-pdf
    .budget-totals span {
    font-size: 6.5px !important;
  }

  .budget-document-pdf
    .budget-totals strong {
    font-size: 7.5px !important;
  }

  .budget-document-pdf
    .budget-total-highlight {
    margin: 3px -3px !important;
    padding: 6px !important;

    border-radius: 6px !important;
  }

  .budget-document-pdf
    .budget-total-highlight span {
    font-size: 7px !important;
    font-weight: 900 !important;
  }

  .budget-document-pdf
    .budget-total-highlight strong {
    font-size: 13px !important;
  }

  /* MAPA */

  .budget-document-pdf
    .budget-map-section-centered {
    display: flex !important;
    flex: 0 0 auto !important;
    flex-direction: column !important;

    width: 100% !important;
    min-height: 0 !important;

    justify-content: flex-start !important;

    margin-top: 9px !important;
    padding: 5px 0 0 !important;

    border-top:
      2px solid #b28a47 !important;
  }

  .budget-document-pdf
    .budget-map-centered {
    display: flex !important;
    flex: 0 0 auto !important;

    width: 100% !important;
    min-height: 0 !important;

    align-items: flex-start !important;
    justify-content: center !important;

    gap: 10px !important;

    margin: 0 !important;
    padding: 0 !important;
  }

  .budget-document-pdf
    .budget-map-view {
    display: flex !important;
    flex: 0 1 280px !important;
    flex-direction: column !important;

    align-items: center !important;
    justify-content: flex-start !important;

    width: 100% !important;
    max-width: 280px !important;

    margin: 0 auto !important;
    padding: 5px !important;

    border: 1px solid #dfd3c1 !important;
    border-radius: 10px !important;

    background: #fbf9f4 !important;
  }

  .budget-document-pdf
    .multiple-views
    .budget-map-view {
    flex-basis: 180px !important;
    max-width: 180px !important;
  }

  .budget-document-pdf
    .budget-map-view h4 {
    margin: 0 0 3px !important;

    font-size: 8px !important;
    font-weight: 800 !important;
  }

  .budget-document-pdf
    .budget-map-view
    .facial-map {
    width: 100% !important;
    max-width: 260px !important;

    margin: 0 auto !important;
  }

  .budget-document-pdf
    .multiple-views
    .budget-map-view
    .facial-map {
    max-width: 164px !important;
  }

  .budget-document-pdf
    .many-points
    .budget-map-view
    .facial-map {
    max-width: 238px !important;
  }

  .budget-document-pdf
    .very-many-points
    .budget-map-view
    .facial-map {
    max-width: 215px !important;
  }

  .budget-document-pdf
    .budget-map-view
    .facial-map svg {
    display: block !important;

    width: 100% !important;
    height: auto !important;

    max-height: 330px !important;

    margin: 0 auto !important;

    overflow: visible !important;
  }

  .budget-document-pdf
    .budget-map-view
    .facial-map-instruction {
    display: none !important;
  }

  /* LEGENDA */

  .budget-document-pdf
    .budget-point-legend {
    width: 100% !important;

    flex: 0 0 auto !important;

    margin: 5px 0 0 !important;
    padding: 0 !important;
  }

  .budget-document-pdf
    .budget-point-legend h4 {
    margin: 0 0 4px !important;

    color: #554737 !important;

    font-size: 9.5px !important;
    font-weight: 800 !important;
  }

  .budget-document-pdf
    .budget-point-legend th {
    padding: 4px 6px !important;

    font-size: 6.5px !important;
    font-weight: 900 !important;

    overflow-wrap: anywhere !important;
  }

  .budget-document-pdf
    .budget-point-legend td {
    padding: 4px 6px !important;

    font-size: 7.3px !important;
    line-height: 1.2 !important;

    vertical-align: middle !important;

    overflow-wrap: anywhere !important;
    word-break: break-word !important;
  }

  .budget-document-pdf
    .budget-point-legend td strong {
    font-size: 7.3px !important;
  }

  .budget-document-pdf
    .budget-point-legend td small {
    display: block !important;

    margin-top: 1px !important;

    font-size: 6.2px !important;
    line-height: 1.15 !important;
  }

  .budget-document-pdf
    .budget-point-number {
    display: inline-flex !important;

    width: 20px !important;
    height: 20px !important;

    align-items: center !important;
    justify-content: center !important;

    border: 2px solid #ffffff !important;
    border-radius: 50% !important;

    color: #ffffff !important;

    font-size: 7px !important;
    font-weight: 900 !important;
  }

  /* OBSERVAÇÕES */

  .budget-document-pdf
    .budget-observations {
    flex: 0 0 auto !important;

    width: 100% !important;

    margin: 5px 0 0 !important;
    padding: 0 !important;
  }

  .budget-document-pdf
    .budget-observations h3 {
    margin-bottom: 4px !important;

    font-size: 10.5px !important;
  }

  .budget-document-pdf
    .budget-observations p {
    margin: 0 !important;
    padding: 6px 8px !important;

    font-size: 7.5px !important;
    line-height: 1.3 !important;

    border-radius: 6px !important;
  }

  /*
   * ASSINATURAS
   *
   * A margem automática utiliza todo o espaço
   * restante da página e empurra o bloco para baixo.
   */

  .budget-document-pdf
    .budget-signatures {
    display: grid !important;

    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      ) !important;

    gap: 60px !important;

    margin-top: auto !important;
    padding-top: 12px !important;

    flex: 0 0 auto !important;
  }

  /*
   * Espaço em branco reservado para a assinatura
   * antes da linha.
   */

  .budget-document-pdf
    .budget-signatures > div {
    min-width: 0 !important;

    padding-top: 42px !important;

    text-align: center !important;
  }

  .budget-document-pdf
    .budget-signatures span {
    display: block !important;

    width: 100% !important;

    border-top:
      1px solid #756b5d !important;
  }

  .budget-document-pdf
    .budget-signatures strong {
    display: block !important;

    margin-top: 5px !important;

    font-size: 7.5px !important;
  }

  .budget-document-pdf
    .budget-signatures small {
    display: block !important;

    margin-top: 2px !important;

    font-size: 6.3px !important;
  }

  /*
   * RODAPÉ
   *
   * Permanece depois das assinaturas e próximo
   * à margem inferior da página.
   */

  .budget-document-pdf
    .budget-document-footer {
    width: 100% !important;

    margin-top: 8px !important;
    padding-top: 5px !important;

    flex: 0 0 auto !important;

    border-top:
      1px solid #ddd3c4 !important;
  }

  .budget-document-pdf
    .budget-document-footer p {
    margin: 0 auto 3px !important;

    font-size: 5.8px !important;
    line-height: 1.25 !important;
  }

  .budget-document-pdf
    .budget-document-footer strong {
    font-size: 6.5px !important;
  }
`;

function aguardarRenderizacao() {
  return new Promise<void>((resolve) => {
    let resolvido = false;
    const finalizar = () => {
      if (!resolvido) {
        resolvido = true;
        resolve();
      }
    };
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(finalizar);
    });
    // requestAnimationFrame não dispara em aba oculta/minimizada.
    window.setTimeout(finalizar, 500);
  });
}

async function aguardarFontes() {
  if (document.fonts?.ready) {
    await aguardarComLimite(document.fonts.ready, 2000);
  }
}

async function aguardarImagensHtml(
  elemento: HTMLElement,
) {
  const imagens = Array.from(
    elemento.querySelectorAll<HTMLImageElement>(
      "img",
    ),
  );

  await Promise.all(
    imagens.map(
      (imagem) =>
        new Promise<void>((resolve) => {
          if (imagem.complete) {
            // Completa mesmo quebrada (naturalWidth 0): o evento de
            // erro já passou e esperar por ele travava o PDF.
            resolve();
            return;
          }
          window.setTimeout(resolve, 3000);

          const finalizar = () => {
            imagem.removeEventListener(
              "load",
              finalizar,
            );

            imagem.removeEventListener(
              "error",
              finalizar,
            );

            resolve();
          };

          imagem.addEventListener(
            "load",
            finalizar,
          );

          imagem.addEventListener(
            "error",
            finalizar,
          );
        }),
    ),
  );
}

async function aguardarImagensSvg(
  elemento: HTMLElement,
) {
  const imagensSvg = Array.from(
    elemento.querySelectorAll<SVGImageElement>(
      "svg image",
    ),
  );

  await Promise.all(
    imagensSvg.map(
      (imagemSvg) =>
        new Promise<void>((resolve) => {
          const origem =
            imagemSvg.getAttribute(
              "href",
            ) ||
            imagemSvg.getAttributeNS(
              "http://www.w3.org/1999/xlink",
              "href",
            );

          if (!origem) {
            resolve();
            return;
          }

          if (origem.startsWith("data:")) {
            resolve();
            return;
          }

          const imagem = new Image();

          imagem.crossOrigin =
            "anonymous";

          imagem.onload = () => {
            resolve();
          };

          imagem.onerror = () => {
            resolve();
          };

          window.setTimeout(() => resolve(), 3000);
          imagem.src = origem;
        }),
    ),
  );
}

function corrigirIdsSvg(
  elemento: HTMLElement,
  prefixo: string,
) {
  const mapaIds =
    new Map<string, string>();

  elemento
    .querySelectorAll<Element>(
      "[id]",
    )
    .forEach((item) => {
      const idAntigo =
        item.getAttribute("id");

      if (!idAntigo) {
        return;
      }

      const idNovo =
        `${prefixo}-${idAntigo}`;

      mapaIds.set(
        idAntigo,
        idNovo,
      );

      item.setAttribute(
        "id",
        idNovo,
      );
    });

  const atributos = [
    "clip-path",
    "filter",
    "fill",
    "stroke",
    "mask",
    "href",
    "xlink:href",
  ];

  elemento
    .querySelectorAll<Element>("*")
    .forEach((item) => {
      atributos.forEach((atributo) => {
        const valor =
          item.getAttribute(atributo);

        if (!valor) {
          return;
        }

        let novoValor = valor;

        mapaIds.forEach(
          (
            idNovo,
            idAntigo,
          ) => {
            novoValor = novoValor
              .replaceAll(
                `url(#${idAntigo})`,
                `url(#${idNovo})`,
              )
              .replaceAll(
                `#${idAntigo}`,
                `#${idNovo}`,
              );
          },
        );

        item.setAttribute(
          atributo,
          novoValor,
        );
      });
    });
}

async function prepararDocumento(
  elementoOriginal: HTMLElement,
) {
  const hospedeiro =
    document.createElement("div");

  hospedeiro.style.position =
    "fixed";

  hospedeiro.style.left =
    "-100000px";

  hospedeiro.style.top =
    "0";

  hospedeiro.style.width =
    `${LARGURA_DOCUMENTO_PX}px`;

  hospedeiro.style.height =
    `${ALTURA_DOCUMENTO_PX}px`;

  hospedeiro.style.margin =
    "0";

  hospedeiro.style.padding =
    "0";

  hospedeiro.style.overflow =
    "hidden";

  hospedeiro.style.backgroundColor =
    "#ffffff";

  hospedeiro.style.pointerEvents =
    "none";

  const estilos =
    document.createElement("style");

  estilos.textContent =
    ESTILOS_PDF;

  const documento =
    elementoOriginal.cloneNode(
      true,
    ) as HTMLElement;

  corrigirIdsSvg(
    documento,
    `pdf-${Date.now()}`,
  );

  // Imagem anatômica externa (Wikimedia) não pode travar nem quebrar
  // a captura (CORS/rede lenta): se ainda não virou data URL, remove
  // só a imagem de fundo e mantém os pontos do mapa.
  documento.querySelectorAll("svg image").forEach((imagem) => {
    const origem =
      imagem.getAttribute("href") ||
      imagem.getAttributeNS("http://www.w3.org/1999/xlink", "href") ||
      "";
    if (origem && !origem.startsWith("data:")) {
      imagem.remove();
    }
  });
  documento.querySelectorAll("img").forEach((imagem) => {
    const origem = imagem.getAttribute("src") || "";
    if (origem && !origem.startsWith("data:") && !origem.startsWith("blob:")) {
      imagem.removeAttribute("src");
    }
  });

  documento.classList.add(
    "budget-document-pdf",
  );

  hospedeiro.appendChild(estilos);
  hospedeiro.appendChild(documento);

  document.body.appendChild(
    hospedeiro,
  );

  await aguardarRenderizacao();
  await aguardarFontes();

  await Promise.all([
    aguardarImagensHtml(documento),
    aguardarImagensSvg(documento),
  ]);

  await aguardarRenderizacao();

  return {
    hospedeiro,
    documento,
  };
}

async function capturarDocumento(
  documento: HTMLElement,
) {
  return html2canvas(documento, {
    scale: 2,

    useCORS: true,
    allowTaint: false,

    backgroundColor: "#ffffff",

    logging: false,

    width: LARGURA_DOCUMENTO_PX,
    height: ALTURA_DOCUMENTO_PX,

    windowWidth:
      LARGURA_DOCUMENTO_PX,

    windowHeight:
      ALTURA_DOCUMENTO_PX,

    scrollX: 0,
    scrollY: 0,
  });
}

function adicionarDocumentoAoPdf(
  pdf: jsPDF,
  canvas: HTMLCanvasElement,
) {
  const larguraPagina =
    pdf.internal.pageSize.getWidth();

  const alturaPagina =
    pdf.internal.pageSize.getHeight();

  const larguraUtil =
    larguraPagina -
    MARGEM_LATERAL_MM * 2;

  const alturaUtil =
    alturaPagina -
    MARGEM_SUPERIOR_MM -
    MARGEM_INFERIOR_MM;

  const escalaLargura =
    larguraUtil /
    canvas.width;

  const escalaAltura =
    alturaUtil /
    canvas.height;

  const escala = Math.min(
    escalaLargura,
    escalaAltura,
  );

  const larguraFinal =
    canvas.width * escala;

  const alturaFinal =
    canvas.height * escala;

  const posicaoX =
    MARGEM_LATERAL_MM +
    (larguraUtil -
      larguraFinal) /
      2;

  const posicaoY =
    MARGEM_SUPERIOR_MM;

  pdf.addImage(
    canvas.toDataURL("image/png"),
    "PNG",
    posicaoX,
    posicaoY,
    larguraFinal,
    alturaFinal,
    undefined,
    "FAST",
  );
}

export async function exportarOrcamentoParaPdf({
  elemento,
  nomeArquivo,
  onProgresso,
}: GerarPdfOrcamentoParametros) {
  onProgresso?.("Preparando o documento do orçamento...");
  const { hospedeiro, documento } = await comTimeout(
    prepararDocumento(elemento),
    15000,
    "preparar o documento do orçamento",
  );

  try {
    onProgresso?.("Gerando o PDF do orçamento...");
    const canvas = await comTimeout(
      capturarDocumento(documento),
      30000,
      "gerar o PDF do orçamento",
    );
    if (!canvas.width || !canvas.height) {
      throw new Error("A captura do documento ficou vazia. Tente novamente.");
    }

    onProgresso?.("Baixando o PDF do orçamento...");
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    adicionarDocumentoAoPdf(pdf, canvas);
    pdf.save(nomeArquivo);
    onProgresso?.("PDF do orçamento baixado com sucesso.");
  } finally {
    hospedeiro.remove();
  }
}
