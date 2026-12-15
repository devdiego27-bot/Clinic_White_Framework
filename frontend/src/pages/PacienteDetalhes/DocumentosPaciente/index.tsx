import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  FiDownload,
  FiEye,
  FiFilePlus,
  FiFileText,
  FiLoader,
  FiRefreshCw,
  FiSlash,
} from "react-icons/fi";

import {
  FiCheckCircle as FiCheckCircleAssinatura,
  FiKey as FiKeyAssinatura,
  FiShield as FiShieldAssinatura,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  listarModelosDocumentos,
} from "../../../services/modelos-documentos";

import {
  identidadeClinicaExibicao,
  nomeClinicaExibicao,
} from "../../../services/tenant-contexto";

import {
  assinarPdfNoWindows,
  baixarPdfAssinadoWindows,
  cancelarDocumentoPaciente,
  emitirDocumentoPaciente,
  listarCertificadosWindows,
  listarDocumentosPaciente,
  obterConfiguracaoAssinadorWindows,
  registrarAssinaturaWindows,
  verificarAssinadorWindows,
} from "../../../services/documentos-pacientes";

/* FLUXO_ASSINATURA_EMISSAO_V5_IMPORTS */

/* FLUXO_ASSINATURA_POSICIONADA_V6_IMPORTS */
import type {
  CertificadoWindows,
} from "../../../services/documentos-pacientes";

import type {
  ModeloDocumento,
} from "../../../types/modelos-documentos";

import type {
  Paciente,
} from "../../../types/paciente";

import type {
  DocumentoEmitidoPaciente,
} from "../../../types/documentos-pacientes";

import {
  gerarPdfDocumento,
} from "./gerar-pdf-documento";


import "./documentos-paciente.css";
import { listarProfissionaisReais, type ProfissionalReal } from "../../../services/fluxo-modulos";
import AvisoSemProfissionais from "../../../components/AvisoSemProfissionais";
import {
  profissionalPodeSerPadrao,
  profissionalVisivelNaArea,
} from "../../../utils/profissional-padrao";
import {
  registroDaArea,
  registroLegadoDaOutraArea,
  rotuloFormaComArea,
} from "../../../services/area-e-forma-pagamento";
import {
  montarRegistroProfissional,
  subtituloAreaClinica,
} from "../../../utils/identidade-clinica";
import { useAlteracoesNaoSalvas } from "../../../utils/use-alteracoes-nao-salvas";

interface DocumentosPacienteProps {
  paciente: Paciente;
  // "receituario" = aba Receituário da Harmonização (equivalente ao
  // prescritor da Odonto) usando Modelos/Documentos + emissão.
  foco?: "documentos" | "receituario";
  area?: "ODONTOLOGIA" | "HARMONIZACAO";
}

const PADRAO_RECEITUARIO =
  /receita|prescri|atestado|exame|f[oó]rmula|medicament/i;

/* FLUXO_ASSINATURA_EMISSAO_V5_TIPOS */
interface AssinaturaPendenteEmissao {
  pdfAssinado:
    Blob;

  urlPreview:
    string;

  nomeArquivo:
    string;
}

// Identidade da clínica vem do contexto do tenant (nome real do
// painel do dono + endereço/telefone cadastrados). Sem cadastro, o
// documento omite contato/cidade — nunca presume cidade (varredura 8).

function obterMensagemErro(
  erro: unknown,
) {
  if (
    axios.isAxiosError(erro)
  ) {
    const dados =
      erro.response?.data as
        | {
            erro?: string;
            mensagem?: string;
          }
        | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function texto(
  valor: unknown,
  padrao = "Não informado",
) {
  const resultado = String(
    valor ?? "",
  ).trim();

  return resultado || padrao;
}

function escaparHtml(
  valor: string,
) {
  return valor
    .replace(
      /&/g,
      "&amp;",
    )
    .replace(
      /</g,
      "&lt;",
    )
    .replace(
      />/g,
      "&gt;",
    )
    .replace(
      /"/g,
      "&quot;",
    )
    .replace(
      /'/g,
      "&#039;",
    )
    .replace(
      /\r?\n/g,
      "<br>",
    );
}

function sanitizarHtml(
  html: string,
) {
  const parser =
    new DOMParser();

  const documento =
    parser.parseFromString(
      html,
      "text/html",
    );

  documento
    .querySelectorAll(
      "script, iframe, object, embed",
    )
    .forEach(
      (elemento) =>
        elemento.remove(),
    );

  documento
    .querySelectorAll("*")
    .forEach(
      (elemento) => {
        for (
          const atributo of
          Array.from(elemento.attributes)
        ) {
          const nome =
            atributo.name.toLowerCase();

          const valor =
            atributo.value
              .trim()
              .toLowerCase();

          if (
            nome.startsWith("on")
          ) {
            elemento.removeAttribute(
              atributo.name,
            );

            continue;
          }

          if (
            (
              nome === "href" ||
              nome === "src"
            ) &&
            valor.startsWith(
              "javascript:",
            )
          ) {
            elemento.removeAttribute(
              atributo.name,
            );
          }
        }
      },
    );

  return documento.body.innerHTML;
}

function formatarData(
  valor: string | Date,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    },
  ).format(
    new Date(valor),
  );
}

function formatarDataHora(
  valor: string | Date,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(
    new Date(valor),
  );
}

function formatarDataExtenso(
  data: Date,
  cidade?: string | null,
) {
  const dataFormatada =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        day: "numeric",
        month: "long",
        year: "numeric",
      },
    ).format(data);

  return cidade ? `${cidade}, ${dataFormatada}` : dataFormatada;
}

function calcularIdade(
  dataNascimento:
    string |
    null |
    undefined,
) {
  if (!dataNascimento) {
    return "Não informado";
  }

  const nascimento =
    new Date(dataNascimento);

  if (
    Number.isNaN(
      nascimento.getTime(),
    )
  ) {
    return "Não informado";
  }

  const hoje = new Date();

  let idade =
    hoje.getFullYear() -
    nascimento.getFullYear();

  const aniversarioPendente =
    hoje.getMonth() <
      nascimento.getMonth() ||
    (
      hoje.getMonth() ===
        nascimento.getMonth() &&
      hoje.getDate() <
        nascimento.getDate()
    );

  if (aniversarioPendente) {
    idade -= 1;
  }

  return idade >= 0 && idade <= 130 ? `${idade} anos` : "Não informado";
}

function primeiroNome(
  nome:
    string |
    null |
    undefined,
) {
  return texto(nome)
    .split(/\s+/)[0];
}

function montarEndereco(
  paciente: Paciente,
) {
  const ruaNumero = [
    paciente.rua,
    paciente.numero,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    ruaNumero,
    paciente.bairro,
    paciente.cidade,
    paciente.estado,
    paciente.cep,
    paciente.complemento,
  ]
    .filter(Boolean)
    .join(" - ") ||
    "Não informado";
}

function preencherConteudo(
  conteudo: string,
  valores:
    Record<string, string>,
) {
  return conteudo.replace(
    /\{\{([a-zA-Z0-9_.-]+)\}\}/g,
    (
      marcador,
      chave: string,
    ) => {
      if (
        !Object.prototype
          .hasOwnProperty
          .call(
            valores,
            chave,
          )
      ) {
        return marcador;
      }

      return escaparHtml(
        valores[chave],
      );
    },
  );
}

function rotuloParametro(
  chave: string,
) {
  const rotulos:
    Record<string, string> = {
      "procedimento.nome":
        "Nome do procedimento",

      "procedimento.descricao":
        "Descrição do procedimento",

      "procedimento.valor":
        "Valor do procedimento",

      "orcamento.titulo":
        "Título do orçamento",

      "orcamento.valor_total":
        "Valor total do orçamento",

      "orcamento.entrada":
        "Valor de entrada",

      "orcamento.parcelas":
        "Número de parcelas",

      "orcamento.forma_pagamento":
        "Forma de pagamento",

      "campo.regiao_tratada":
        "Região tratada",

      "campo.produto_utilizado":
        "Produto utilizado",

      "campo.lote":
        "Lote do produto",

      "campo.quantidade_sessoes":
        "Quantidade de sessões",
    };

  if (rotulos[chave]) {
    return rotulos[chave];
  }

  return chave
    .replace(/\./g, " — ")
    .replace(/_/g, " ")
    .replace(
      /\b\w/g,
      (letra) =>
        letra.toUpperCase(),
    );
}

function nomeArquivoSeguro(
  valor: string,
) {
  return valor
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9_-]+/g,
      "-",
    )
    .replace(
      /-+/g,
      "-",
    )
    .replace(
      /^-+|-+$/g,
      "",
    )
    .slice(0, 100) ||
    "documento";
}

function baixarBlob(
  blob: Blob,
  nomeArquivo: string,
) {
  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = url;
  link.download = nomeArquivo;

  document.body.appendChild(link);

  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}


/* FLUXO_ASSINATURA_POSICIONADA_V6_HELPERS */
function normalizarTextoAssinatura(
  valor:
    string |
    null |
    undefined,
) {
  return String(
    valor ||
      "",
  )
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toUpperCase()
    .replace(
      /[^A-Z0-9]+/g,
      " ",
    )
    .trim();
}

function formatarDataAssinatura(
  data:
    Date,
) {
  const dataHora =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        day:
          "2-digit",

        month:
          "2-digit",

        year:
          "numeric",

        hour:
          "2-digit",

        minute:
          "2-digit",

        second:
          "2-digit",

        hour12:
          false,
      },
    ).format(
      data,
    );

  const minutos =
    -data.getTimezoneOffset();

  const sinal =
    minutos >= 0
      ? "+"
      : "-";

  const absoluto =
    Math.abs(
      minutos,
    );

  const horas =
    String(
      Math.floor(
        absoluto /
          60,
      ),
    ).padStart(
      2,
      "0",
    );

  const minutosRestantes =
    String(
      absoluto %
        60,
    ).padStart(
      2,
      "0",
    );

  return `${dataHora} ${sinal}${horas}:${minutosRestantes}`;
}

function aplicarEstiloComprovanteDigital(
  raiz:
    HTMLElement,
) {
  raiz
    .querySelectorAll<HTMLElement>(
      ".clinica-comprovante-digital",
    )
    .forEach(
      (
        comprovante,
      ) => {
        comprovante.style.display =
          "inline-block";

        comprovante.style.width =
          "78mm";

        comprovante.style.maxWidth =
          "100%";

        comprovante.style.margin =
          "3.5mm 0 4mm";

        comprovante.style.padding =
          "0";

        comprovante.style.border =
          "0";

        comprovante.style.background =
          "transparent";

        comprovante.style.boxShadow =
          "none";

        comprovante.style.color =
          "#111111";

        comprovante.style.fontFamily =
          "Arial, Helvetica, sans-serif";

        comprovante.style.fontSize =
          "7.2pt";

        comprovante.style.fontWeight =
          "400";

        comprovante.style.lineHeight =
          "1.2";

        comprovante.style.textAlign =
          "left";

        comprovante.style.breakInside =
          "avoid";

        comprovante.style.pageBreakInside =
          "avoid";

        comprovante.style.overflowWrap =
          "anywhere";

        comprovante
          .querySelectorAll<HTMLElement>(
            "span",
          )
          .forEach(
            (
              linha,
            ) => {
              linha.style.display =
                "block";

              linha.style.margin =
                "0";

              linha.style.padding =
                "0";

              linha.style.color =
                "#111111";

              linha.style.fontSize =
                "7.2pt";

              linha.style.lineHeight =
                "1.2";

              linha.style.textAlign =
                "left";
            },
          );

        const titular =
          comprovante.querySelector<HTMLElement>(
            ".clinica-comprovante-digital__titular",
          );

        if (
          titular
        ) {
          titular.style.fontWeight =
            "600";

          titular.style.textTransform =
            "uppercase";
        }
      },
    );
}

/* FLUXO_ASSINATURA_POSICIONADA_V6_2 */
function inserirComprovanteDigital(
  conteudoHtml:
    string,

  certificado:
    CertificadoWindows,

  dataAssinatura:
    Date,

  padrao:
    string,
) {
  const hospedeiro =
    document.createElement(
      "div",
    );

  hospedeiro.innerHTML =
    sanitizarHtml(
      conteudoHtml,
    );

  hospedeiro
    .querySelectorAll(
      ".clinica-comprovante-digital",
    )
    .forEach(
      (
        comprovanteAnterior,
      ) => {
        comprovanteAnterior.remove();
      },
    );

  let raizConteudo:
    HTMLElement =
      hospedeiro;

  while (
    raizConteudo
      .children
      .length ===
      1
  ) {
    const filhoUnico =
      raizConteudo
        .firstElementChild;

    if (
      !(
        filhoUnico instanceof
          HTMLElement
      ) ||
      ![
        "ARTICLE",
        "SECTION",
        "DIV",
      ].includes(
        filhoUnico.tagName,
      )
    ) {
      break;
    }

    raizConteudo =
      filhoUnico;
  }

  const comprovante =
    document.createElement(
      "div",
    );

  comprovante.className =
    "clinica-comprovante-digital";

  comprovante.setAttribute(
    "data-posicao",
    "abaixo-assinatura-profissional",
  );

  function adicionarLinha(
    valor:
      string,

    classe =
      "",
  ) {
    const linha =
      document.createElement(
        "span",
      );

    linha.className =
      classe;

    linha.textContent =
      valor;

    comprovante.appendChild(
      linha,
    );
  }

  adicionarLinha(
    "Assinado de forma digital por",
  );

  adicionarLinha(
    texto(
      certificado.titular,
      "Profissional",
    ),
    "clinica-comprovante-digital__titular",
  );

  adicionarLinha(
    `Emissor: ${texto(
      certificado.emissor,
      "Não informado",
    )}`,
  );

  adicionarLinha(
    `Data: ${formatarDataAssinatura(
      dataAssinatura,
    )}`,
  );

  adicionarLinha(
    texto(
      padrao,
      "PAdES Baseline-B",
    )
      .replace(
        /_/g,
        " ",
      )
      .replace(
        /PADES BASELINE B/gi,
        "PAdES Baseline-B",
      ),
  );

  const titularNormalizado =
    normalizarTextoAssinatura(
      certificado.titular,
    );

  const partesTitular =
    titularNormalizado
      .split(
        /\s+/,
      )
      .filter(
        (
          parte,
        ) =>
          parte.length >=
            3,
      );

  const blocos =
    Array.from(
      raizConteudo.children,
    ).filter(
      (
        elemento,
      ): elemento is HTMLElement =>
        elemento instanceof
          HTMLElement,
    );

  function textoBloco(
    elemento:
      HTMLElement,
  ) {
    return normalizarTextoAssinatura(
      elemento.textContent,
    );
  }

  function quantidadePartesTitular(
    valor:
      string,
  ) {
    return partesTitular.filter(
      (
        parte,
      ) =>
        valor.includes(
          parte,
        ),
    ).length;
  }

  function ehMarcadorProfissional(
    valor:
      string,
  ) {
    return /\b(CONTRATAD[OA]|PROFISSIONAL|RESPONSAVEL TECNIC[OA]|CIRURGIAO DENTISTA|ODONTOLOG[OA]|DENTISTA)\b/.test(
      valor,
    );
  }

  function ehOutraParte(
    valor:
      string,
  ) {
    return /\b(PACIENTE|CONTRATANTE|CLIENTE|DECLARANTE|TESTEMUNHA|RESPONSAVEL LEGAL)\b/.test(
      valor,
    );
  }

  function ehLinhaAssinatura(
    elemento:
      HTMLElement,
  ) {
    if (
      elemento.tagName ===
      "HR"
    ) {
      return true;
    }

    if (
      elemento.querySelector(
        ":scope > hr",
      )
    ) {
      return true;
    }

    const textoOriginal =
      String(
        elemento.textContent ||
          "",
      ).trim();

    if (
      /^[_\-.–—|\s]{6,}$/.test(
        textoOriginal,
      )
    ) {
      return true;
    }

    const estiloInline =
      String(
        elemento.getAttribute(
          "style",
        ) ||
          "",
      ).toLowerCase();

    const possuiBorda =
      /border-(top|bottom)\s*:/.test(
        estiloInline,
      ) ||
      /border\s*:/.test(
        estiloInline,
      );

    return (
      possuiBorda &&
      textoOriginal.length <=
        80
    );
  }

  function pontuarLinhaAssinatura(
    indiceLinha:
      number,
  ) {
    let pontos =
      0;

    let encontrouProfissional =
      false;

    const limite =
      Math.min(
        blocos.length,
        indiceLinha +
          10,
      );

    for (
      let indice =
        indiceLinha +
        1;
      indice <
        limite;
      indice +=
        1
    ) {
      const bloco =
        blocos[
          indice
        ];

      const conteudo =
        textoBloco(
          bloco,
        );

      if (
        indice >
          indiceLinha +
            1 &&
        ehLinhaAssinatura(
          bloco,
        )
      ) {
        break;
      }

      if (
        ehOutraParte(
          conteudo,
        )
      ) {
        break;
      }

      if (
        ehMarcadorProfissional(
          conteudo,
        )
      ) {
        pontos +=
          120;

        encontrouProfissional =
          true;
      }

      if (
        /\bCRO\b/.test(
          conteudo,
        )
      ) {
        pontos +=
          40;

        encontrouProfissional =
          true;
      }

      if (
        /\bCPF\b/.test(
          conteudo,
        )
      ) {
        pontos +=
          15;
      }

      const coincidencias =
        quantidadePartesTitular(
          conteudo,
        );

      if (
        coincidencias >=
          2
      ) {
        pontos +=
          Math.min(
            coincidencias *
              8,
            40,
          );

        encontrouProfissional =
          true;
      }
    }

    return encontrouProfissional
      ? pontos
      : -1;
  }

  const linhasCandidatas =
    blocos
      .map(
        (
          elemento,
          indice,
        ) => ({
          elemento,
          indice,

          pontos:
            ehLinhaAssinatura(
              elemento,
            )
              ? pontuarLinhaAssinatura(
                  indice,
                )
              : -1,
        }),
      )
      .filter(
        (
          candidato,
        ) =>
          candidato.pontos >=
            0,
      )
      .sort(
        (
          primeiro,
          segundo,
        ) =>
          segundo.pontos -
            primeiro.pontos ||
          segundo.indice -
            primeiro.indice,
      );

  const melhorLinha =
    linhasCandidatas.at(
      0,
    ) ||
    null;

  let indiceReferencia =
    melhorLinha
      ?.indice ??
    -1;

  /*
   * Fallback: procura a última identificação
   * do profissional na parte final do documento.
   *
   * Nunca usa a identificação do cabeçalho como
   * primeira opção.
   */
  if (
    indiceReferencia <
      0
  ) {
    const inicioParteFinal =
      Math.floor(
        blocos.length *
          0.55,
      );

    for (
      let indice =
        blocos.length -
          1;
      indice >=
        inicioParteFinal;
      indice -=
        1
    ) {
      const conteudo =
        textoBloco(
          blocos[
            indice
          ],
        );

      const coincidencias =
        quantidadePartesTitular(
          conteudo,
        );

      if (
        ehMarcadorProfissional(
          conteudo,
        ) ||
        /\bCRO\b/.test(
          conteudo,
        ) ||
        coincidencias >=
          2
      ) {
        indiceReferencia =
          indice;

        break;
      }
    }
  }

  /*
   * Não encontrou uma assinatura profissional.
   * Nesse caso coloca no fim do documento,
   * jamais no cabeçalho.
   */
  if (
    indiceReferencia <
      0
  ) {
    raizConteudo.appendChild(
      comprovante,
    );

    aplicarEstiloComprovanteDigital(
      hospedeiro,
    );

    return hospedeiro.innerHTML;
  }

  let ancora:
    HTMLElement =
      blocos[
        indiceReferencia
      ];

  let encontrouDadosProfissional =
    !melhorLinha;

  const inicioLeitura =
    melhorLinha
      ? indiceReferencia +
          1
      : indiceReferencia;

  const limiteLeitura =
    Math.min(
      blocos.length,
      inicioLeitura +
        12,
    );

  for (
    let indice =
      inicioLeitura;
    indice <
      limiteLeitura;
    indice +=
      1
  ) {
    const bloco =
      blocos[
        indice
      ];

    const conteudo =
      textoBloco(
        bloco,
      );

    if (
      indice >
        inicioLeitura &&
      ehLinhaAssinatura(
        bloco,
      ) &&
      encontrouDadosProfissional
    ) {
      break;
    }

    if (
      ehOutraParte(
        conteudo,
      )
    ) {
      break;
    }

    const coincidencias =
      quantidadePartesTitular(
        conteudo,
      );

    const ehDadoProfissional =
      ehMarcadorProfissional(
        conteudo,
      ) ||
      /\b(CPF|CRO|CONSELHO|REGISTRO)\b/.test(
        conteudo,
      ) ||
      coincidencias >=
        2;

    const textoOriginal =
      String(
        bloco.textContent ||
          "",
      ).trim();

    const ehDecorativo =
      !conteudo ||
      /^[_\-.–—|\s]*$/.test(
        textoOriginal,
      ) ||
      [
        "BR",
        "HR",
      ].includes(
        bloco.tagName,
      );

    if (
      ehDadoProfissional
    ) {
      ancora =
        bloco;

      encontrouDadosProfissional =
        true;

      continue;
    }

    if (
      ehDecorativo &&
      !encontrouDadosProfissional
    ) {
      ancora =
        bloco;

      continue;
    }

    if (
      encontrouDadosProfissional
    ) {
      break;
    }
  }

  ancora.insertAdjacentElement(
    "afterend",
    comprovante,
  );

  aplicarEstiloComprovanteDigital(
    hospedeiro,
  );

  return hospedeiro.innerHTML;
}

function criarElementoPdf(
  conteudoHtml: string,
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
    "210mm";

  hospedeiro.style.background =
    "#ffffff";

  const pagina =
    document.createElement("article");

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
    "12pt";

  pagina.style.lineHeight =
    "1.6";

  pagina.innerHTML =
    sanitizarHtml(
      conteudoHtml,
    );

  aplicarEstiloComprovanteDigital(
    pagina,
  );

  hospedeiro.appendChild(pagina);
  document.body.appendChild(hospedeiro);

  return {
    hospedeiro,
    pagina,
  };
}

async function gerarEBaixarPdf(
  documento:
    DocumentoEmitidoPaciente,

  nomePaciente:
    string,
) {
  const {
    hospedeiro,
    pagina,
  } = criarElementoPdf(
    documento.conteudoHtml,
  );

  try {
    const blob =
      await gerarPdfDocumento(
        pagina,
      );

    const nomeArquivo =
      `${nomeArquivoSeguro(
        `${documento.titulo}-${nomePaciente}`,
      )}.pdf`;

    baixarBlob(
      blob,
      nomeArquivo,
    );
  }
  finally {
    hospedeiro.remove();
  }
}

async function gerarPdfEmMemoria(
  conteudoHtml:
    string,
) {
  const {
    hospedeiro,
    pagina,
  } = criarElementoPdf(
    conteudoHtml,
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

function abrirVisualizacao(
  titulo: string,
  conteudoHtml: string,
) {
  const janela =
    window.open(
      "",
      "_blank",
      "width=950,height=900",
    );

  if (!janela) {
    throw new Error(
      "O navegador bloqueou a janela de visualização.",
    );
  }

  const conteudo =
    sanitizarHtml(
      conteudoHtml,
    );

  janela.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>${escaparHtml(titulo)}</title>

        <style>
          body {
            margin: 0;
            padding: 30px;
            background: #ece9e2;
            color: #252925;
            font-family: Arial, Helvetica, sans-serif;
          }

          article {
            width: 210mm;
            min-height: 297mm;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20mm;
            background: #fff;
            box-shadow:
              0 15px 45px
              rgba(0, 0, 0, .18);
            font-size: 12pt;
            line-height: 1.6;
          }

          @media print {
            body {
              padding: 0;
              background: #fff;
            }

            article {
              box-shadow: none;
            }
          }
        </style>
      </head>

      <body>
        <article>
          ${conteudo}
        </article>
      </body>
    </html>
  `);

  janela.document.close();
}

function DocumentosPaciente({
  paciente,
  foco = "documentos",
  area,
}: DocumentosPacienteProps) {
  const {
    usuario,
    contextoTenant,
    areaAtiva,
  } = useAuth();
  const areaTela = area ?? areaAtiva;
  const identidadeClinica = identidadeClinicaExibicao(contextoTenant);
  const ehReceituario = foco === "receituario";
  const [profissionais, setProfissionais] = useState<ProfissionalReal[]>([]);
  const [profissionalId, setProfissionalId] = useState("");
  useEffect(() => {
    let cancelado = false;
    listarProfissionaisReais()
      .then(({ itens }) => {
        if (cancelado) return;
        // Quem o backend devolveu e é da área aparece (inclusive
        // TESTE/demo/OUTRO, varredura 8); só o profissional de
        // outra área fica fora.
        setProfissionais(
          itens.filter((profissional) =>
            profissionalVisivelNaArea(profissional, areaTela),
          ),
        );
      })
      .catch(() => { if (!cancelado) setProfissionais([]); });
    return () => { cancelado = true; };
  }, [areaTela]);

  const [
    modelos,
    setModelos,
  ] = useState<ModeloDocumento[]>([]);

  const [
    documentos,
    setDocumentos,
  ] = useState<
    DocumentoEmitidoPaciente[]
  >([]);

  const [
    modeloId,
    setModeloId,
  ] = useState("");

  const [
    titulo,
    setTitulo,
  ] = useState("");

  const [
    camposAdicionais,
    setCamposAdicionais,
  ] = useState<
    Record<string, string>
  >({});

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    emitindo,
    setEmitindo,
  ] = useState(false);

  /* FLUXO_ASSINATURA_EMISSAO_V5_ESTADOS */

  /* FLUXO_ASSINATURA_POSICIONADA_V6_ESTADO */
  const [
    emitindoSemAssinatura,
    setEmitindoSemAssinatura,
  ] = useState(false);
  const [
    assinandoDocumento,
    setAssinandoDocumento,
  ] = useState(false);

  const [
    assinaturaPendente,
    setAssinaturaPendente,
  ] = useState<
    AssinaturaPendenteEmissao |
    null
  >(null);

  function limparAssinaturaPendente() {
    setAssinaturaPendente(
      (
        assinaturaAtual,
      ) => {
        if (
          assinaturaAtual
            ?.urlPreview
        ) {
          URL.revokeObjectURL(
            assinaturaAtual
              .urlPreview,
          );
        }

        return null;
      },
    );
  }

  const [
    processandoId,
    setProcessandoId,
  ] = useState<
    string |
    null
  >(null);

  const [
    erro,
    setErro,
  ] = useState("");

  useAlteracoesNaoSalvas(
    Boolean(
      modeloId ||
        titulo.trim() ||
        Object.values(camposAdicionais).some((valor) => valor.trim()),
    ) &&
      !emitindo &&
      !assinandoDocumento,
  );

  const modeloSelecionado =
    useMemo(
      () =>
        modelos.find(
          (modelo) =>
            modelo.id === modeloId,
        ) || null,
      [
        modelos,
        modeloId,
      ],
    );

  const valoresAutomaticos =
    useMemo(
      () => {
        const hoje = new Date();
        // Varredura 6: preview nunca usa o usuário logado como
        // profissional (demo—OUTRO). Só o responsável do paciente,
        // quando clínico; senão pede a escolha.
        const escolhido = profissionais.find((item) => item.id === profissionalId);
        const responsavel = escolhido
          ? {
              nome: escolhido.nome,
              email: escolhido.email,
              perfil: escolhido.perfil,
              profissao: escolhido.profissao,
              conselhoProfissional: escolhido.conselhoProfissional,
              numeroRegistroProfissional: escolhido.numeroRegistroProfissional,
              ufRegistroProfissional: escolhido.ufRegistroProfissional,
              especialidadeProfissional: escolhido.especialidadeProfissional,
            }
          : paciente.responsavelAtendimento;
        // Escolhido explicitamente vale mesmo TESTE/demo/OUTRO;
        // responsável do paciente sem escolha é padrão automático
        // e aí demo/OUTRO continua barrado (varredura 8).
        const responsavelValido = escolhido
          ? responsavel
          : responsavel &&
              profissionalPodeSerPadrao(
                { id: "responsavel-paciente", ...responsavel },
                areaTela,
              )
            ? responsavel
            : null;

        return {
          "paciente.nome":
            texto(paciente.nome),

          "paciente.primeiro_nome":
            primeiroNome(
              paciente.nome,
            ),

          "paciente.cpf":
            texto(paciente.cpf),

          "paciente.rg":
            texto(paciente.rg),

          "paciente.data_nascimento":
            paciente.dataNascimento
              ? formatarData(
                  paciente.dataNascimento,
                )
              : "Não informado",

          "paciente.idade":
            calcularIdade(
              paciente.dataNascimento,
            ),

          "paciente.telefone":
            texto(paciente.telefone),

          "paciente.whatsapp":
            texto(paciente.whatsapp),

          "paciente.email":
            texto(paciente.email),

          "paciente.endereco":
            montarEndereco(paciente),

          "paciente.cidade":
            texto(paciente.cidade),

          "paciente.estado":
            texto(paciente.estado),

          "profissional.nome":
            responsavelValido ? texto(responsavelValido.nome) : "Selecione o profissional responsável",

          "profissional.email":
            texto(responsavelValido?.email),

          // Registro do profissional escolhido/responsável (v9):
          // CRO/CRBM real no preview e na emissão; sem cadastro, vazio.
          "profissional.conselho":
            responsavelValido?.conselhoProfissional || "",
          "profissional.numero_registro":
            responsavelValido?.numeroRegistroProfissional || "",
          "profissional.uf_registro":
            responsavelValido?.ufRegistroProfissional || "",
          "profissional.especialidade":
            responsavelValido?.especialidadeProfissional || "",
          "profissional.registro": montarRegistroProfissional(responsavelValido),
          "profissional.cro": montarRegistroProfissional(responsavelValido),

          "clinica.nome":
            nomeClinicaExibicao(contextoTenant),

          "clinica.cnpj":
            identidadeClinica.cnpj || "",

          "clinica.endereco":
            identidadeClinica.endereco || "",

          "clinica.telefone":
            identidadeClinica.telefone || "",

          "clinica.cidade":
            identidadeClinica.cidade || "",

          "clinica.estado":
            identidadeClinica.estado || "",

          "clinica.subtitulo": subtituloAreaClinica(areaTela) || "",

          "clinica.linha_contato": identidadeClinica.linhaContato || "",

          "clinica.endereco_completo":
            identidadeClinica.enderecoCompleto || "",

          "documento.data":
            formatarData(hoje),

          "documento.data_extenso":
            formatarDataExtenso(hoje, identidadeClinica.cidade),

          "documento.codigo":
            "Gerado ao emitir",

          "assinatura.paciente":
            "________________________________________",

          "assinatura.profissional":
            "________________________________________",
        };
      },
      [paciente, profissionais, profissionalId, identidadeClinica, areaTela],
    );

  const parametrosPendentes =
    useMemo(
      () => {
        if (!modeloSelecionado) {
          return [];
        }

        return modeloSelecionado
          .parametros
          .filter(
            (chave) =>
              !Object.prototype
                .hasOwnProperty
                .call(
                  valoresAutomaticos,
                  chave,
                ),
          );
      },
      [
        modeloSelecionado,
        valoresAutomaticos,
      ],
    );

  const conteudoPreview =
    useMemo(
      () => {
        if (!modeloSelecionado) {
          return "";
        }

        const preenchido = preencherConteudo(
          modeloSelecionado.conteudoHtml,
          {
            ...valoresAutomaticos,
            ...camposAdicionais,
          },
        );
        // Texto digitado que o modelo não traz como marcador
        // (varredura 11: prescrição digitada não aparecia na
        // prévia) entra ao final, identificado — a prévia mostra
        // tudo o que será emitido, sem esconder campo preenchido.
        const naoExibidos = Object.entries(camposAdicionais).filter(
          ([chave, valor]) =>
            valor.trim() &&
            !modeloSelecionado.conteudoHtml.includes(`{{${chave}}}`),
        );
        const complemento = naoExibidos.length
          ? `<hr><p><strong>Texto informado:</strong></p>${naoExibidos
              .map(
                ([chave, valor]) =>
                  `<p><strong>${escaparHtml(rotuloParametro(chave))}:</strong> ${escaparHtml(valor)}</p>`,
              )
              .join("")}`
          : "";
        return sanitizarHtml(preenchido + complemento);
      },
      [
        modeloSelecionado,
        valoresAutomaticos,
        camposAdicionais,
      ],
    );

  async function carregarDados() {
    try {
      setCarregando(true);
      setErro("");

      const [
        respostaModelos,
        respostaDocumentos,
      ] = await Promise.all([
        listarModelosDocumentos({
          pagina: 1,
          limite: 100,
          ativo: "true",
        }),

        listarDocumentosPaciente(
          paciente.id,
        ),
      ]);

      setModelos(
        respostaModelos.itens
          .filter(
            (modelo) =>
              modelo.ativo &&
              registroDaArea(modelo.areaSistema, areaTela) &&
              registroDaArea(modelo.tipoDocumento?.areaSistema, areaTela) &&
              !registroLegadoDaOutraArea(modelo, areaTela) &&
              !(
                modelo.tipoDocumento &&
                registroLegadoDaOutraArea(modelo.tipoDocumento, areaTela)
              ) &&
              (!ehReceituario ||
                PADRAO_RECEITUARIO.test(
                  `${modelo.nome} ${modelo.tipoDocumento?.nome ?? ""} ${modelo.tipoDocumento?.categoriaDocumento ?? ""}`,
                )),
          )
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      );

      setDocumentos(
        ehReceituario
          ? respostaDocumentos.filter((documento) =>
              PADRAO_RECEITUARIO.test(documento.titulo || ""),
            )
          : respostaDocumentos,
      );
    }
    catch (erroCarregamento) {
      console.error(
        erroCarregamento,
      );

      setErro(
        obterMensagemErro(
          erroCarregamento,
        ),
      );
    }
    finally {
      setCarregando(false);
    }
  }

  useEffect(
    () => {
      void carregarDados();
    },
    [
      paciente.id,
    ],
  );

  function selecionarModelo(
    novoModeloId: string,
  ) {
    setModeloId(
      novoModeloId,
    );

    const modelo =
      modelos.find(
        (item) =>
          item.id ===
          novoModeloId,
      );

    setTitulo(
      modelo?.nome || "",
    );

    if (!modelo) {
      setCamposAdicionais({});
      return;
    }

    const novosCampos =
      Object.fromEntries(
        modelo.parametros
          .filter(
            (chave) =>
              !Object.prototype
                .hasOwnProperty
                .call(
                  valoresAutomaticos,
                  chave,
                ),
          )
          .map(
            (chave) => [
              chave,
              "",
            ],
          ),
      ) as Record<
        string,
        string
      >;

    setCamposAdicionais(
      novosCampos,
    );
  }

  /* FLUXO_ASSINATURA_EMISSAO_V5_FUNCOES */
  function validarDadosEmissao() {
    // Receita sem prescritor (varredura 10): no receituário (e em
    // modelo de receita/prescrição em qualquer aba) o profissional
    // responsável é obrigatório para emitir — nunca documento
    // clínico sem prescritor identificado.
    const exigePrescritor =
      ehReceituario ||
      (modeloSelecionado &&
        PADRAO_RECEITUARIO.test(
          `${modeloSelecionado.nome} ${modeloSelecionado.tipoDocumento?.nome ?? ""} ${modeloSelecionado.tipoDocumento?.categoriaDocumento ?? ""}`,
        ));
    if (exigePrescritor && !profissionalId) {
      setErro(
        "Selecione o profissional prescritor responsável antes de emitir a receita/documento.",
      );
      return false;
    }
    if (!modeloSelecionado) {
      setErro(
        "Selecione um modelo.",
      );

      return false;
    }

    const camposFaltantes =
      parametrosPendentes.filter(
        (chave) =>
          !camposAdicionais[
            chave
          ]?.trim(),
      );

    if (
      camposFaltantes.length >
      0
    ) {
      setErro(
        `Preencha: ${camposFaltantes
          .map(
            rotuloParametro,
          )
          .join(", ")}.`,
      );

      return false;
    }

    return true;
  }

  async function assinarParaPrevisualizacao() {
    const modeloParaEmissao =
      modeloSelecionado;

    if (!modeloParaEmissao) {
      setErro(
        "Selecione um modelo.",
      );

      return;
    }

    if (
      !validarDadosEmissao()
    ) {
      return;
    }

    if (
      assinaturaPendente
    ) {
      setErro(
        "O documento já está assinado e pronto para emissão.",
      );

      return;
    }

    let documentoCriado:
      DocumentoEmitidoPaciente |
      null =
        null;

    let assinaturaRegistrada =
      false;

    try {
      setAssinandoDocumento(
        true,
      );

      setErro(
        "",
      );

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      const statusAssinador =
        await verificarAssinadorWindows(
          configuracao,
        );

      if (
        statusAssinador.status !==
          "ONLINE" ||
        statusAssinador
          .assinatura !==
          "DISPONIVEL"
      ) {
        throw new Error(
          "O Assinador Local não está pronto para realizar a assinatura.",
        );
      }

      const certificados =
        await listarCertificadosWindows(
          configuracao,
        );

      const certificadosValidos =
        certificados.filter(
          (
            certificado,
          ) =>
            certificado.situacao ===
              "VALIDO" &&
            certificado
              .permiteAssinatura,
        );

      const certificadoInicial =
        certificadosValidos.at(
          0,
        );

      if (!certificadoInicial) {
        throw new Error(
          "Nenhum certificado digital válido foi encontrado no Windows.",
        );
      }

      let certificadoSelecionado =
        certificadoInicial;

      if (
        certificadosValidos.length >
        1
      ) {
        const opcoes =
          Object.fromEntries(
            certificadosValidos.map(
              (
                certificado,
              ) => [
                certificado
                  .thumbprint,

                `${certificado.titular} — validade: ${
                  certificado.validoAte
                    ? formatarData(
                        certificado
                          .validoAte,
                      )
                    : "não informada"
                }`,
              ],
            ),
          );

        const escolha =
          await Swal.fire({
            icon:
              "info",

            title:
              "Selecione o certificado",

            text:
              "Escolha o certificado que será utilizado na assinatura.",

            input:
              "select",

            inputOptions:
              opcoes,

            inputPlaceholder:
              "Selecione um certificado",

            showCancelButton:
              true,

            confirmButtonText:
              "Continuar",

            cancelButtonText:
              "Cancelar",

            inputValidator:
              (
                valor,
              ) =>
                valor
                  ? undefined
                  : "Selecione um certificado.",
          });

        if (
          !escolha.isConfirmed ||
          !escolha.value
        ) {
          return;
        }

        const certificadoEscolhido =
          certificadosValidos.find(
            (
              certificado,
            ) =>
              certificado
                .thumbprint ===
              String(
                escolha.value,
              ),
          );

        if (!certificadoEscolhido) {
          throw new Error(
            "O certificado selecionado não foi encontrado.",
          );
        }

        certificadoSelecionado =
          certificadoEscolhido;
      }

      documentoCriado =
        await emitirDocumentoPaciente(
          paciente.id,
          {
            modeloId:
              modeloParaEmissao.id,

            titulo:
              titulo.trim() ||
              modeloParaEmissao.nome,

            camposAdicionais,
            profissionalId: profissionalId || null,
          },
        );

      const dataAssinatura =
        new Date();

      const conteudoComComprovante =
        inserirComprovanteDigital(
          documentoCriado
            .conteudoHtml,
          certificadoSelecionado,
          dataAssinatura,
          statusAssinador.padrao ||
            "PAdES Baseline-B",
        );

      const pdfOriginal =
        await gerarPdfEmMemoria(
          conteudoComComprovante,
        );

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificadoSelecionado
            .thumbprint,
          "Documento clínico assinado digitalmente",
        );

      const registro =
        await registrarAssinaturaWindows(
          documentoCriado.id,
          pdfOriginal,
          assinatura.pdf,
          "A1_INSTALADO" as Parameters<
            typeof registrarAssinaturaWindows
          >[3],
          {
            ...certificadoSelecionado,
            ...assinatura
              .certificado,
          },
        );

      assinaturaRegistrada =
        true;

      const urlPreview =
        URL.createObjectURL(
          assinatura.pdf,
        );

      setAssinaturaPendente({
        pdfAssinado:
          assinatura.pdf,

        urlPreview,

        nomeArquivo:
          registro.nomeArquivo ||
          `${nomeArquivoSeguro(
            `${documentoCriado.titulo}-${paciente.nome ||
              "paciente"}-assinado`,
          )}.pdf`,
      });

      await carregarDados();

      await Swal.fire({
        icon:
          "success",

        title:
          "Documento assinado",

        text:
          "Confira o PDF assinado na pré-visualização. Depois clique em Emitir PDF assinado.",
      });
    }
    catch (
      erroAssinatura
    ) {
      console.error(
        erroAssinatura,
      );

      if (
        documentoCriado &&
        !assinaturaRegistrada
      ) {
        await cancelarDocumentoPaciente(
          documentoCriado.id,
        ).catch(
          () => {},
        );
      }

      setErro(
        obterMensagemErro(
          erroAssinatura,
        ),
      );
    }
    finally {
      setAssinandoDocumento(
        false,
      );
    }
  }


  /* FLUXO_ASSINATURA_POSICIONADA_V6_SEM_ASSINATURA */
  async function emitirSemAssinatura() {
    const modeloParaEmissao =
      modeloSelecionado;

    if (
      !modeloParaEmissao
    ) {
      setErro(
        "Selecione um modelo.",
      );

      return;
    }

    if (
      !validarDadosEmissao()
    ) {
      return;
    }

    if (
      assinaturaPendente
    ) {
      setErro(
        "O documento já foi assinado. Emita o PDF assinado ou selecione outro modelo.",
      );

      return;
    }

    try {
      setEmitindoSemAssinatura(
        true,
      );

      setErro(
        "",
      );

      const documento =
        await emitirDocumentoPaciente(
          paciente.id,
          {
            modeloId:
              modeloParaEmissao.id,

            titulo:
              titulo.trim() ||
              modeloParaEmissao.nome,

            camposAdicionais,
            profissionalId: profissionalId || null,
          },
        );

      await gerarEBaixarPdf(
        documento,
        paciente.nome ||
          "paciente",
      );

      await carregarDados();

      setModeloId(
        "",
      );

      setTitulo(
        "",
      );

      setCamposAdicionais(
        {},
      );

      await Swal.fire({
        icon:
          "success",

        title:
          "PDF sem assinatura emitido",

        text:
          "O documento foi salvo no histórico e baixado para assinatura manual.",
      });
    }
    catch (
      erroEmissaoManual
    ) {
      console.error(
        erroEmissaoManual,
      );

      setErro(
        obterMensagemErro(
          erroEmissaoManual,
        ),
      );
    }
    finally {
      setEmitindoSemAssinatura(
        false,
      );
    }
  }

  async function emitir(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      !assinaturaPendente
    ) {
      setErro(
        "Assine o documento com o certificado antes de emitir o PDF.",
      );

      return;
    }

    try {
      setEmitindo(
        true,
      );

      setErro(
        "",
      );

      baixarBlob(
        assinaturaPendente
          .pdfAssinado,
        assinaturaPendente
          .nomeArquivo,
      );

      limparAssinaturaPendente();

      setModeloId(
        "",
      );

      setTitulo(
        "",
      );

      setCamposAdicionais(
        {},
      );

      await Swal.fire({
        icon:
          "success",

        title:
          "PDF assinado emitido",

        text:
          "O mesmo PDF assinado exibido na pré-visualização foi baixado.",
      });
    }
    catch (
      erroEmissao
    ) {
      console.error(
        erroEmissao,
      );

      setErro(
        obterMensagemErro(
          erroEmissao,
        ),
      );
    }
    finally {
      setEmitindo(
        false,
      );
    }
  }

  async function baixarDocumento(
    documento:
      DocumentoEmitidoPaciente,
  ) {
    try {
      setProcessandoId(
        documento.id,
      );

      if (
        documento.status ===
          "ASSINADO" &&
        documento.pdfUrl
      ) {
        const pdfAssinado =
          await baixarPdfAssinadoWindows(
            documento.id,
          );

        baixarBlob(
          pdfAssinado,
          documento.nomeArquivo ||
            `${nomeArquivoSeguro(
              `${documento.titulo}-${paciente.nome || "paciente"}-assinado`,
            )}.pdf`,
        );
      }
      else {
        await gerarEBaixarPdf(
          documento,
          paciente.nome ||
            "paciente",
        );
      }
    }
    catch (erroPdf) {
      await Swal.fire({
        icon: "error",
        title:
          "Não foi possível gerar o PDF",

        text:
          obterMensagemErro(
            erroPdf,
          ),
      });
    }
    finally {
      setProcessandoId(null);
    }
  }

  async function cancelarDocumento(
    documento:
      DocumentoEmitidoPaciente,
  ) {
    const confirmacao =
      await Swal.fire({
        icon: "warning",
        title:
          "Cancelar documento?",

        text:
          "O documento continuará no histórico, identificado como cancelado.",

        showCancelButton: true,
        confirmButtonText:
          "Cancelar documento",

        cancelButtonText:
          "Voltar",

        confirmButtonColor:
          "#b84242",
      });

    if (
      !confirmacao.isConfirmed
    ) {
      return;
    }

    try {
      setProcessandoId(
        documento.id,
      );

      await cancelarDocumentoPaciente(
        documento.id,
      );

      await carregarDados();
    }
    catch (erroCancelamento) {
      await Swal.fire({
        icon: "error",
        title:
          "Não foi possível cancelar",

        text:
          obterMensagemErro(
            erroCancelamento,
          ),
      });
    }
    finally {
      setProcessandoId(null);
    }
  }

  const podeEmitir =
    usuario?.perfil === "ADMIN" ||
    usuario?.perfil === "RECEPCAO" ||
    usuario?.perfil ===
      "PROFISSIONAL";

  const podeCancelar =
    usuario?.perfil === "ADMIN" ||
    usuario?.perfil ===
      "PROFISSIONAL";

  return (
    <section className="documentos-paciente">
      <header className="documentos-paciente__cabecalho">
        <div>
          <span>
            {ehReceituario ? "Receituário" : "Prontuário documental"}
          </span>

          <h2>
            {ehReceituario
              ? "Receituário do paciente"
              : "Documentos do paciente"}
          </h2>

          <p>
            {ehReceituario
              ? "Emita receita, prescrição, atestado ou pedido de exames a partir dos modelos da área, usando os dados de "
              : "Emita documentos usando os dados de "}
            <strong>
              {paciente.nome ||
                "Paciente sem nome"}
            </strong>.
          </p>
        </div>

        <button
          type="button"
          className="documentos-paciente__secundario"
          onClick={
            () =>
              void carregarDados()
          }
          disabled={carregando}
        >
          <FiRefreshCw />
          Atualizar
        </button>
      </header>

      {erro && (
        <div
          className="documentos-paciente__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      {podeEmitir && (
        <form
          className="documentos-paciente__emissao"
          data-assinatura-pronta={
          assinaturaPendente
            ? "true"
            : "false"
        }
        onSubmit={emitir}
        >
          <header>
            <FiFilePlus />

            <div>
              <h3>
                {ehReceituario ? "Emitir receita/documento" : "Emitir novo documento"}
              </h3>

              <p>
                Os dados do paciente serão preenchidos automaticamente.
              </p>
            </div>
          </header>

          <div className="documentos-paciente__campos">
            <label>
              <span>
                Modelo *
              </span>

              <select
                value={modeloId}
                onChange={(evento) =>
                  selecionarModelo(
                    evento.target.value,
                  )
                }
                required
              >
                <option value="">
                  {modelos.length === 0
                    ? "Nenhum modelo ativo nesta área — crie em Modelos de Documentos"
                    : "Selecione um modelo"}
                </option>

                {modelos.map(
                  (modelo) => (
                    <option
                      key={modelo.id}
                      value={modelo.id}
                    >
                      {rotuloFormaComArea(
                        modelo.nome,
                        modelo.tipoDocumento?.areaSistema ?? modelo.areaSistema,
                      )}
                      {modelo.tipoDocumento?.nome
                        ? ` — ${modelo.tipoDocumento.nome}`
                        : ""}{" "}
                      (versão {modelo.versaoAtual})
                    </option>
                  ),
                )}
              </select>
              {ehReceituario && modelos.length === 0 && (
                <small>
                  Nenhum modelo de receita/prescrição ativo nesta área.
                  Crie um modelo do tipo Receita em Modelos de Documentos
                  para emitir por aqui.
                </small>
              )}
            </label>

            <label>
              <span>
                Profissional responsável{ehReceituario ? " *" : ""}
              </span>
              <select
                value={profissionalId}
                onChange={(evento) => setProfissionalId(evento.target.value)}
              >
                <option value="">
                  Selecione o profissional responsável
                </option>
                {profissionais.map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                    {profissional.semLogin ? " (sem login)" : ""}
                  </option>
                ))}
              </select>
              {ehReceituario && !profissionalId && (
                <small>
                  Obrigatório para emitir receita: selecione o prescritor.
                </small>
              )}
              {profissionais.length === 0 && <AvisoSemProfissionais />}
            </label>

            <label>
              <span>
                Título *
              </span>

              <input
                value={titulo}
                onChange={(evento) =>
                  setTitulo(
                    evento.target.value,
                  )
                }
                placeholder="Título que aparecerá no histórico"
                required
              />
            </label>
          </div>

          {parametrosPendentes.length >
            0 && (
            <section className="documentos-paciente__adicionais">
              <header>
                <h4>
                  Informações adicionais
                </h4>

                <p>
                  Preencha os dados que não estão no cadastro do paciente.
                </p>
              </header>

              <div>
                {parametrosPendentes.map(
                  (chave) => (
                    <label key={chave}>
                      <span>
                        {rotuloParametro(
                          chave,
                        )} *
                      </span>

                      <textarea
                        value={
                          camposAdicionais[
                            chave
                          ] || ""
                        }
                        onChange={(evento) =>
                          setCamposAdicionais(
                            (atuais) => ({
                              ...atuais,

                              [chave]:
                                evento
                                  .target
                                  .value,
                            }),
                          )
                        }
                        required
                      />
                    </label>
                  ),
                )}
              </div>
            </section>
          )}

          {modeloSelecionado && (
            <section className="documentos-paciente__preview">
              <header>
                <FiEye />

                <div>
                  <h4>
                    Pré-visualização
                  </h4>

                  <p>
                    {assinaturaPendente
                      ? "Confira abaixo o PDF já assinado antes de emitir."
                      : "Confira o conteúdo. Você pode emitir sem assinatura ou assinar com o certificado."}
                  </p>
                </div>
              </header>

              <div
                className={
                  assinaturaPendente
                    ? "documentos-paciente__preview-scroll pdf-assinado"
                    : "documentos-paciente__preview-scroll"
                }
              >
                {assinaturaPendente ? (
                  <iframe
                    className="documentos-paciente__preview-pdf-assinado"
                    src={
                      assinaturaPendente
                        .urlPreview
                    }
                    title="Pré-visualização do PDF assinado"
                  />
                ) : (
                  <article
                    dangerouslySetInnerHTML={{
                      __html:
                        conteudoPreview,
                    }}
                  />
                )}
              </div>
            </section>
          )}

          <footer className="documentos-paciente__acoes-emissao-assinada">
            <button
              type="button"
              className="documentos-paciente__emitir-sem-assinatura"
              disabled={
                emitindoSemAssinatura ||
                assinandoDocumento ||
                emitindo ||
                !modeloSelecionado ||
                Boolean(
                  assinaturaPendente,
                )
              }
              onClick={
                () =>
                  void emitirSemAssinatura()
              }
            >
              {emitindoSemAssinatura ? (
                <FiLoader className="documentos-paciente__girando" />
              ) : (
                <FiDownload />
              )}

              {emitindoSemAssinatura
                ? "Gerando..."
                : "Emitir PDF sem assinatura"}
            </button>

            <button
              type="button"
              className="documentos-paciente__assinar-certificado"
              disabled={
                assinandoDocumento ||
                emitindoSemAssinatura ||
                emitindo ||
                !modeloSelecionado ||
                Boolean(
                  assinaturaPendente,
                )
              }
              onClick={
                () =>
                  void assinarParaPrevisualizacao()
              }
            >
              {assinandoDocumento ? (
                <FiLoader className="documentos-paciente__girando" />
              ) : assinaturaPendente ? (
                <FiCheckCircleAssinatura />
              ) : (
                <FiKeyAssinatura />
              )}

              {assinandoDocumento
                ? "Assinando..."
                : assinaturaPendente
                  ? "Documento assinado"
                  : "Assinar com certificado"}
            </button>

            <button
              type="submit"
              className="documentos-paciente__emitir-pdf-assinado"
              disabled={
                emitindo ||
                emitindoSemAssinatura ||
                assinandoDocumento ||
                !assinaturaPendente
              }
            >
              {emitindo ? (
                <FiLoader className="documentos-paciente__girando" />
              ) : (
                <FiShieldAssinatura />
              )}

              {emitindo
                ? "Emitindo..."
                : "Emitir PDF assinado"}
            </button>

            {assinaturaPendente && (
              <span className="documentos-paciente__assinatura-pronta">
                <FiCheckCircleAssinatura />
                PDF assinado pronto para emissão
              </span>
            )}
          </footer>
        </form>
      )}

      <section className="documentos-paciente__historico">
        <header>
          <FiFileText />

          <div>
            <h3>
              {ehReceituario ? "Histórico do receituário" : "Histórico de documentos"}
            </h3>

            <p>
              Cada emissão preserva o conteúdo e a versão utilizados.
            </p>
          </div>
        </header>

        {carregando ? (
          <div className="documentos-paciente__vazio">
            <FiLoader className="documentos-paciente__girando" />
            Carregando documentos...
          </div>
        ) : documentos.length === 0 ? (
          <div className="documentos-paciente__vazio">
            {ehReceituario
              ? "Nenhuma receita/documento do receituário emitido para este paciente."
              : "Nenhum documento emitido para este paciente."}
          </div>
        ) : (
          <div className="documentos-paciente__lista">
            {documentos.map(
              (documento) => (
                <article
                  key={documento.id}
                  className={
                    documento.status ===
                    "CANCELADO"
                      ? "cancelado"
                      : ""
                  }
                >
                  <header>
                    <div>
                      <FiFileText />

                      <span
                        className={`documentos-paciente__status ${documento.status.toLowerCase()}`}
                      >
                        {documento.status ===
                        "CANCELADO"
                          ? "Cancelado"
                          : "Emitido"}
                      </span>
                    </div>

                    <strong>
                      {`Versão ${documento.modeloVersao || 1}`}
                    </strong>
                  </header>

                  <h4>
                    {documento.titulo}
                  </h4>

                  <dl>
                    <div>
                      <dt>Tipo</dt>

                      <dd>
                        {
                          documento
                            .tipoDocumento
                            .nome
                        }
                      </dd>
                    </div>

                    <div>
                      <dt>Modelo</dt>

                      <dd>
                        {documento
                          .modelo
                          ?.nome ||
                          "Modelo removido"}
                      </dd>
                    </div>

                    <div>
                      <dt>Profissional</dt>

                      <dd>
                        {documento
                          .profissional
                          ?.nome ||
                          "Não informado"}
                      </dd>
                    </div>

                    <div>
                      <dt>Emissão</dt>

                      <dd>
                        {formatarDataHora(
                          documento.emitidoEm ||
                            documento.createdAt,
                        )}
                      </dd>
                    </div>
                  </dl>

                  <footer>
                    <button
                      type="button"
                      className="visualizar"
                      onClick={() => {
                        try {
                          abrirVisualizacao(
                            documento.titulo,
                            documento.conteudoHtml,
                          );
                        }
                        catch (
                          erroVisualizacao
                        ) {
                          setErro(
                            obterMensagemErro(
                              erroVisualizacao,
                            ),
                          );
                        }
                      }}
                    >
                      <FiEye />
                      Visualizar
                    </button>

                    <button
                      type="button"
                      className="baixar"
                      disabled={
                        processandoId ===
                        documento.id
                      }
                      onClick={
                        () =>
                          void baixarDocumento(
                            documento,
                          )
                      }
                    >
                      <FiDownload />
                      PDF
                    </button>

                    {podeCancelar &&
                      documento.status !==
                        "CANCELADO" && (
                        <button
                          type="button"
                          className="cancelar"
                          disabled={
                            processandoId ===
                            documento.id
                          }
                          onClick={
                            () =>
                              void cancelarDocumento(
                                documento,
                              )
                          }
                        >
                          <FiSlash />
                          Cancelar
                        </button>
                      )}
                  </footer>
                </article>
              ),
            )}
          </div>
        )}
      </section>
</section>
  );
}

export default DocumentosPaciente;