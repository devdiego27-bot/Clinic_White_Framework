import {
  gerarPdfDocumento,
} from "../../DocumentosPaciente/gerar-pdf-documento";
// Default genérico só sem clínica: quem chama passa o nome real
// (nomeClinicaExibicao/identidadeClinicaExibicao do tenant).
import { NOME_SISTEMA_GENERICO } from "../../../../utils/identidade-clinica";

interface AssinaturaVisualReceita {
  titular: string;
  dataAssinatura: Date;
}

interface DadosPdfReceitaOdontologica {
  conteudoHtml: string;
  titulo?: string | null;
  assinaturaVisual?: AssinaturaVisualReceita;
  nomeClinica?: string;
}

function nomeArquivoSeguro(
  valor:
    string,
) {
  const nome =
    valor
      .normalize(
        "NFD",
      )
      .replace(
        /[\u0300-\u036f]/g,
        "",
      )
      .replace(
        /[^a-zA-Z0-9]+/g,
        "-",
      )
      .replace(
        /^-+|-+$/g,
        "",
      )
      .slice(
        0,
        120,
      );

  return (
    nome ||
    "receita-odontologica"
  );
}

function limparTitularCertificado(
  valor: string,
) {
  let nome =
    String(
      valor ||
      "",
    )
      .replace(
        /^CN=/i,
        "",
      )
      .trim();

  const virgula =
    nome.indexOf(
      ",",
    );

  if (virgula > 0) {
    nome =
      nome
        .slice(
          0,
          virgula,
        )
        .trim();
  }

  const doisPontos =
    nome.lastIndexOf(
      ":",
    );

  if (
    doisPontos > 0 &&
    doisPontos <
      nome.length - 1
  ) {
    const sufixo =
      nome
        .slice(
          doisPontos + 1,
        )
        .replace(
          /\D/g,
          "",
        );

    if (sufixo.length >= 8) {
      nome =
        nome
          .slice(
            0,
            doisPontos,
          )
          .trim();
    }
  }

  return nome;
}

function normalizarNomeAssinatura(
  valor: string,
) {
  return limparTitularCertificado(
    valor,
  )
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9]/g,
      "",
    )
    .toUpperCase();
}

function formatarDataAssinatura(
  data: Date,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
  )
    .format(
      data,
    )
    .replace(
      ",",
      "",
    );
}

function inserirAssinaturaVisual(
  pagina: HTMLElement,
  assinatura:
    AssinaturaVisualReceita,
  nomeClinica:
    string = NOME_SISTEMA_GENERICO,
) {
  const titular =
    limparTitularCertificado(
      assinatura.titular,
    );

  const nomeNormalizado =
    normalizarNomeAssinatura(
      titular,
    );

  const fortes =
    Array.from(
      pagina.querySelectorAll<HTMLElement>(
        "strong",
      ),
    );

  const elementoNome =
    fortes.find(
      (
        elemento,
      ) => {
        const candidato =
          normalizarNomeAssinatura(
            elemento.textContent ||
            "",
          );

        return Boolean(
          candidato &&
          nomeNormalizado &&
          (
            candidato ===
              nomeNormalizado ||
            candidato.includes(
              nomeNormalizado,
            ) ||
            nomeNormalizado.includes(
              candidato,
            )
          ),
        );
      },
    );

  if (!elementoNome) {
    throw new Error(
      "Não foi possível localizar o nome do profissional para posicionar a assinatura digital.",
    );
  }

  const blocoProfissional =
    elementoNome.closest<HTMLElement>(
      "section",
    ) ||
    elementoNome.parentElement;

  if (!blocoProfissional) {
    throw new Error(
      "Não foi possível localizar o bloco profissional da receita.",
    );
  }

  const selo =
    document.createElement(
      "div",
    );

  selo.dataset.assinaturaDigital =
    "framework";

  selo.style.width =
    "290px";

  selo.style.maxWidth =
    "100%";

  selo.style.margin =
    "14px auto 0";

  selo.style.padding =
    "2px 0 2px 9px";

  selo.style.borderLeft =
    "2px solid #C6A96B";

  selo.style.boxSizing =
    "border-box";

  selo.style.textAlign =
    "left";

  selo.style.breakInside =
    "avoid";

  selo.style.pageBreakInside =
    "avoid";

  selo.style.fontFamily =
    "Arial, Helvetica, sans-serif";

  selo.style.lineHeight =
    "1.3";

  const titulo =
    document.createElement(
      "div",
    );

  titulo.textContent =
    "ASSINADO DIGITALMENTE";

  titulo.style.fontSize =
    "8px";

  titulo.style.fontWeight =
    "700";

  titulo.style.color =
    "#252925";

  const nome =
    document.createElement(
      "div",
    );

  nome.textContent =
    titular;

  nome.style.marginTop =
    "2px";

  nome.style.fontSize =
    "7px";

  nome.style.fontWeight =
    "600";

  nome.style.color =
    "#252925";

  const detalhes =
    document.createElement(
      "div",
    );

  detalhes.textContent =
    `${formatarDataAssinatura(
      assinatura.dataAssinatura,
    )} | PAdES Baseline-B | ${nomeClinica}`;

  detalhes.style.marginTop =
    "1px";

  detalhes.style.fontSize =
    "6.5px";

  detalhes.style.color =
    "#5f6368";

  selo.appendChild(
    titulo,
  );

  selo.appendChild(
    nome,
  );

  selo.appendChild(
    detalhes,
  );

  blocoProfissional.appendChild(
    selo,
  );
}


function criarElementoPdf(
  conteudoHtml:
    string,

  assinaturaVisual?:
    AssinaturaVisualReceita,

  nomeClinica:
    string = NOME_SISTEMA_GENERICO,
) {
  const hospedeiro =
    document.createElement(
      "div",
    );

  hospedeiro.style.position =
    "fixed";

  hospedeiro.style.left =
    "-100000px";

  hospedeiro.style.top =
    "0";

  hospedeiro.style.width =
    "210mm";

  hospedeiro.style.background =
    "#ffffff";

  const pagina =
    document.createElement(
      "article",
    );

  pagina.style.width =
    "210mm";

  pagina.style.minHeight =
    "297mm";

  pagina.style.boxSizing =
    "border-box";

  pagina.style.padding =
    "20mm";

  pagina.style.background =
    "#ffffff";

  pagina.style.color =
    "#252925";

  pagina.style.fontFamily =
    "Arial, Helvetica, sans-serif";

  pagina.style.fontSize =
    "12px";

  pagina.style.lineHeight =
    "1.5";

  pagina.innerHTML =
    conteudoHtml;

  if (assinaturaVisual) {
    inserirAssinaturaVisual(
      pagina,
      assinaturaVisual,
      nomeClinica,
    );
  }

  hospedeiro.appendChild(
    pagina,
  );

  document.body.appendChild(
    hospedeiro,
  );

  return {
    hospedeiro,
    pagina,
  };
}

function baixarBlob(
  blob:
    Blob,

  nomeArquivo:
    string,
) {
  const url =
    URL.createObjectURL(
      blob,
    );

  const link =
    document.createElement(
      "a",
    );

  try {
    link.href =
      url;

    link.download =
      nomeArquivo;

    link.style.display =
      "none";

    document.body.appendChild(
      link,
    );

    link.click();
  }
  finally {
    link.remove();

    window.setTimeout(
      () => {
        URL.revokeObjectURL(
          url,
        );
      },
      1000,
    );
  }
}

export async function gerarPdfReceitaOdontologica({
  conteudoHtml,
  assinaturaVisual,
  nomeClinica = NOME_SISTEMA_GENERICO,
}: DadosPdfReceitaOdontologica) {
  const conteudo =
    conteudoHtml.trim();

  if (!conteudo) {
    throw new Error(
      "O documento emitido não possui conteúdo para gerar o PDF.",
    );
  }

  const {
    hospedeiro,
    pagina,
  } =
    criarElementoPdf(
      conteudo,
      assinaturaVisual,
      nomeClinica,
    );

  try {
    return await gerarPdfDocumento(
      pagina,
    );
  }
  finally {
    hospedeiro.remove();
  }
}

export async function baixarPdfReceitaOdontologica({
  conteudoHtml,
  titulo,
  nomeClinica = NOME_SISTEMA_GENERICO,
}: DadosPdfReceitaOdontologica) {
  const blob =
    await gerarPdfReceitaOdontologica({
      conteudoHtml,
      titulo,
      nomeClinica,
    });

  const nomeArquivo =
    `${nomeArquivoSeguro(
      titulo ||
        "Receita odontológica",
    )}.pdf`;

  baixarBlob(
    blob,
    nomeArquivo,
  );
}
