import html2canvas from "html2canvas";

import {
  jsPDF,
} from "jspdf";

const LARGURA_A4_MM = 210;
const ALTURA_A4_MM = 297;
const MARGEM_DOCUMENTO_MM = 20;
const TOLERANCIA_ALTURA_PX = 3;

function aguardarRenderizacao() {
  return new Promise<void>(
    async (resolver) => {
      if (
        "fonts" in document
      ) {
        await document.fonts.ready;
      }

      requestAnimationFrame(
        () => {
          requestAnimationFrame(
            () => {
              resolver();
            },
          );
        },
      );
    },
  );
}

function possuiConteudo(
  pagina: HTMLElement,
) {
  return pagina.children.length > 0;
}

function cabeNaPagina(
  pagina: HTMLElement,
) {
  return (
    pagina.scrollHeight <=
    pagina.clientHeight +
      TOLERANCIA_ALTURA_PX
  );
}

function criarAreaTrabalho() {
  const area =
    document.createElement(
      "div",
    );

  area.style.position =
    "fixed";

  area.style.left =
    "-100000px";

  area.style.top =
    "0";

  area.style.width =
    `${LARGURA_A4_MM}mm`;

  area.style.background =
    "#ffffff";

  area.style.pointerEvents =
    "none";

  area.style.zIndex =
    "-10000";

  document.body.appendChild(
    area,
  );

  return area;
}

function criarPagina(
  area:
    HTMLElement,

  elementoOriginal:
    HTMLElement,
) {
  const estiloOriginal =
    window.getComputedStyle(
      elementoOriginal,
    );

  const pagina =
    document.createElement(
      "article",
    );

  pagina.style.width =
    `${LARGURA_A4_MM}mm`;

  pagina.style.height =
    `${ALTURA_A4_MM}mm`;

  pagina.style.boxSizing =
    "border-box";

  pagina.style.padding =
    `${MARGEM_DOCUMENTO_MM}mm`;

  pagina.style.overflow =
    "hidden";

  pagina.style.background =
    "#ffffff";

  pagina.style.color =
    estiloOriginal.color ||
    "#252925";

  pagina.style.fontFamily =
    estiloOriginal.fontFamily ||
    "Arial, Helvetica, sans-serif";

  pagina.style.fontSize =
    estiloOriginal.fontSize ||
    "12pt";

  pagina.style.fontWeight =
    estiloOriginal.fontWeight;

  pagina.style.lineHeight =
    estiloOriginal.lineHeight ===
    "normal"
      ? "1.6"
      : estiloOriginal.lineHeight;

  pagina.style.letterSpacing =
    estiloOriginal.letterSpacing;

  pagina.style.textAlign =
    estiloOriginal.textAlign;

  pagina.style.position =
    "relative";

  area.appendChild(
    pagina,
  );

  return pagina;
}

function configurarElementosInternos(
  elemento:
    HTMLElement,
) {
  elemento.style.maxWidth =
    "100%";

  elemento.style.boxSizing =
    "border-box";

  elemento.style.breakInside =
    "avoid";

  elemento.style.pageBreakInside =
    "avoid";

  elemento
    .querySelectorAll<HTMLElement>(
      "*",
    )
    .forEach(
      (
        filho,
      ) => {
        filho.style.maxWidth =
          "100%";

        filho.style.boxSizing =
          "border-box";
      },
    );

  elemento
    .querySelectorAll<HTMLImageElement>(
      "img",
    )
    .forEach(
      (
        imagem,
      ) => {
        imagem.style.maxWidth =
          "100%";

        imagem.style.height =
          "auto";
      },
    );

  elemento
    .querySelectorAll<HTMLTableElement>(
      "table",
    )
    .forEach(
      (
        tabela,
      ) => {
        tabela.style.width =
          "100%";

        tabela.style.borderCollapse =
          "collapse";
      },
    );

  return elemento;
}

function clonarBloco(
  no:
    Node,
) {
  if (
    no.nodeType ===
    Node.TEXT_NODE
  ) {
    const paragrafo =
      document.createElement(
        "p",
      );

    paragrafo.textContent =
      no.textContent ||
      "";

    return configurarElementosInternos(
      paragrafo,
    );
  }

  const clone =
    no.cloneNode(
      true,
    ) as HTMLElement;

  return configurarElementosInternos(
    clone,
  );
}

function noPossuiConteudo(
  no:
    Node,
) {
  if (
    no.nodeType ===
    Node.TEXT_NODE
  ) {
    return Boolean(
      no.textContent?.trim(),
    );
  }

  return true;
}

function obterBlocosFonte(
  elemento:
    HTMLElement,
): Node[] {
  const blocos =
    Array.from(
      elemento.childNodes,
    ).filter(
      noPossuiConteudo,
    );

  if (
    blocos.length === 1 &&
    blocos[0] instanceof
      HTMLElement &&
    [
      "ARTICLE",
      "SECTION",
      "DIV",
    ].includes(
      blocos[0].tagName,
    ) &&
    blocos[0].childNodes.length >
      1
  ) {
    return obterBlocosFonte(
      blocos[0],
    );
  }

  return blocos;
}

function ehTitulo(
  no:
    Node,
) {
  if (
    !(no instanceof HTMLElement)
  ) {
    return false;
  }

  if (
    /^H[1-6]$/.test(
      no.tagName,
    )
  ) {
    return true;
  }

  if (
    no.tagName !==
    "P"
  ) {
    return false;
  }

  const textoCompleto =
    no.textContent
      ?.trim() ||
    "";

  const destaque =
    no.querySelector(
      ":scope > strong, :scope > b",
    );

  const textoDestaque =
    destaque
      ?.textContent
      ?.trim() ||
    "";

  return Boolean(
    textoCompleto &&
    textoDestaque &&
    textoCompleto ===
      textoDestaque,
  );
}

function agruparBlocos(
  blocos:
    Node[],
) {
  const grupos:
    Node[][] = [];

  let indice =
    0;

  while (
    indice <
    blocos.length
  ) {
    const atual =
      blocos[indice];

    const seguinte =
      blocos[
        indice +
        1
      ];

    if (
      ehTitulo(
        atual,
      ) &&
      seguinte &&
      !ehTitulo(
        seguinte,
      )
    ) {
      grupos.push([
        atual,
        seguinte,
      ]);

      indice +=
        2;

      continue;
    }

    grupos.push([
      atual,
    ]);

    indice +=
      1;
  }

  return grupos;
}

function criarFragmentoTexto(
  noOriginal:
    Node,

  palavras:
    string[],
) {
  let fragmento:
    HTMLElement;

  if (
    noOriginal instanceof
      HTMLElement &&
    [
      "P",
      "DIV",
      "BLOCKQUOTE",
    ].includes(
      noOriginal.tagName,
    )
  ) {
    fragmento =
      noOriginal.cloneNode(
        false,
      ) as HTMLElement;
  }
  else {
    fragmento =
      document.createElement(
        "p",
      );
  }

  fragmento.textContent =
    palavras.join(
      " ",
    );

  return configurarElementosInternos(
    fragmento,
  );
}

function montarPaginas(
  elemento:
    HTMLElement,

  area:
    HTMLElement,
) {
  const paginas:
    HTMLElement[] = [];

  let paginaAtual =
    criarPagina(
      area,
      elemento,
    );

  paginas.push(
    paginaAtual,
  );

  function criarNovaPagina() {
    paginaAtual =
      criarPagina(
        area,
        elemento,
      );

    paginas.push(
      paginaAtual,
    );
  }

  function encontrarQuantidadeQueCabe(
    noOriginal:
      Node,

    palavras:
      string[],

    inicio:
      number,
  ) {
    let minimo =
      1;

    let maximo =
      palavras.length -
      inicio;

    let melhorQuantidade =
      0;

    while (
      minimo <=
      maximo
    ) {
      const quantidade =
        Math.floor(
          (
            minimo +
            maximo
          ) /
          2,
        );

      const fragmentoTeste =
        criarFragmentoTexto(
          noOriginal,
          palavras.slice(
            inicio,
            inicio +
              quantidade,
          ),
        );

      paginaAtual.appendChild(
        fragmentoTeste,
      );

      const coube =
        cabeNaPagina(
          paginaAtual,
        );

      fragmentoTeste.remove();

      if (
        coube
      ) {
        melhorQuantidade =
          quantidade;

        minimo =
          quantidade +
          1;
      }
      else {
        maximo =
          quantidade -
          1;
      }
    }

    return melhorQuantidade;
  }

  function dividirBlocoLongo(
    noOriginal:
      Node,
  ) {
    const texto =
      (
        noOriginal instanceof
          HTMLElement
          ? noOriginal.innerText
          : noOriginal.textContent
      )
        ?.replace(
          /\s+/g,
          " ",
        )
        .trim() ||
      "";

    if (!texto) {
      return;
    }

    const palavras =
      texto.split(
        /\s+/,
      );

    let inicio =
      0;

    while (
      inicio <
      palavras.length
    ) {
      let quantidade =
        encontrarQuantidadeQueCabe(
          noOriginal,
          palavras,
          inicio,
        );

      if (
        quantidade === 0 &&
        possuiConteudo(
          paginaAtual,
        )
      ) {
        criarNovaPagina();

        continue;
      }

      if (
        quantidade === 0
      ) {
        quantidade =
          1;
      }

      const fragmento =
        criarFragmentoTexto(
          noOriginal,
          palavras.slice(
            inicio,
            inicio +
              quantidade,
          ),
        );

      paginaAtual.appendChild(
        fragmento,
      );

      inicio +=
        quantidade;

      if (
        inicio <
        palavras.length
      ) {
        criarNovaPagina();
      }
    }
  }

  function adicionarBlocoIndividual(
    noOriginal:
      Node,
  ) {
    const clone =
      clonarBloco(
        noOriginal,
      );

    paginaAtual.appendChild(
      clone,
    );

    if (
      cabeNaPagina(
        paginaAtual,
      )
    ) {
      return;
    }

    clone.remove();

    if (
      possuiConteudo(
        paginaAtual,
      )
    ) {
      criarNovaPagina();

      paginaAtual.appendChild(
        clone,
      );

      if (
        cabeNaPagina(
          paginaAtual,
        )
      ) {
        return;
      }

      clone.remove();
    }

    dividirBlocoLongo(
      noOriginal,
    );
  }

  function adicionarGrupo(
    grupo:
      Node[],
  ) {
    const clones =
      grupo.map(
        clonarBloco,
      );

    clones.forEach(
      (
        clone,
      ) => {
        paginaAtual.appendChild(
          clone,
        );
      },
    );

    if (
      cabeNaPagina(
        paginaAtual,
      )
    ) {
      return;
    }

    clones.forEach(
      (
        clone,
      ) => {
        clone.remove();
      },
    );

    if (
      possuiConteudo(
        paginaAtual,
      )
    ) {
      criarNovaPagina();

      clones.forEach(
        (
          clone,
        ) => {
          paginaAtual.appendChild(
            clone,
          );
        },
      );

      if (
        cabeNaPagina(
          paginaAtual,
        )
      ) {
        return;
      }

      clones.forEach(
        (
          clone,
        ) => {
          clone.remove();
        },
      );
    }

    grupo.forEach(
      adicionarBlocoIndividual,
    );
  }

  const blocos =
    obterBlocosFonte(
      elemento,
    );

  const grupos =
    agruparBlocos(
      blocos,
    );

  grupos.forEach(
    adicionarGrupo,
  );

  return paginas.filter(
    possuiConteudo,
  );
}

async function renderizarPagina(
  pagina:
    HTMLElement,
) {
  await aguardarRenderizacao();

  return html2canvas(
    pagina,
    {
      scale:
        2,

      useCORS:
        true,

      allowTaint:
        false,

      backgroundColor:
        "#ffffff",

      logging:
        false,

      width:
        pagina.offsetWidth,

      height:
        pagina.offsetHeight,

      windowWidth:
        pagina.offsetWidth,

      windowHeight:
        pagina.offsetHeight,

      scrollX:
        0,

      scrollY:
        0,
    },
  );
}

export async function gerarPdfDocumento(
  elemento:
    HTMLElement,
) {
  await aguardarRenderizacao();

  const area =
    criarAreaTrabalho();

  try {
    const paginas =
      montarPaginas(
        elemento,
        area,
      );

    if (
      paginas.length ===
      0
    ) {
      throw new Error(
        "O documento não possui conteúdo para gerar o PDF.",
      );
    }

    await aguardarRenderizacao();

    const pdf =
      new jsPDF({
        orientation:
          "portrait",

        unit:
          "mm",

        format:
          "a4",

        compress:
          true,
      });

    for (
      let indice = 0;
      indice <
      paginas.length;
      indice += 1
    ) {
      const canvas =
        await renderizarPagina(
          paginas[indice],
        );

      const imagem =
        canvas.toDataURL(
          "image/jpeg",
          0.97,
        );

      if (
        indice >
        0
      ) {
        pdf.addPage(
          "a4",
          "portrait",
        );
      }

      pdf.addImage(
        imagem,
        "JPEG",
        0,
        0,
        LARGURA_A4_MM,
        ALTURA_A4_MM,
        undefined,
        "FAST",
      );
    }

    return pdf.output(
      "blob",
    );
  }
  finally {
    area.remove();
  }
}