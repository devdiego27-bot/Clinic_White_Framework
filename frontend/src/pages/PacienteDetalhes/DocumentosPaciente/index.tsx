import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  FiDownload,
  FiEye,
  FiFilePlus,
  FiFileText,
  FiLoader,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiSend,
  FiSlash,
  FiTrash2,
  FiAlertTriangle,
  FiEdit3,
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
  listarTodosModelosDocumentos,
} from "../../../services/modelos-documentos";
import {
  atualizarRascunhoPrescricaoOdontologica,
  criarRascunhoPrescricaoOdontologica,
  emitirPrescricaoOdontologica,
  excluirRascunhoPrescricaoOdontologica,
  listarPrescricoesOdontologicas,
  obterContextoPrescritorOdontologico,
} from "../../../services/prescritor-odontologico";
import { listarAnamnesesPaciente } from "../../../services/anamneses";
import type {
  ContextoPrescritorOdontologico,
  CriarPrescricaoOdontologicaInput,
  PrescricaoOdontologica,
} from "../../../types/prescritor-odontologico";
import EditorReceitaOdontologica from "../OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica";
import EditorFormulaOdontologica from "../OdontologiaPaciente/PrescritorOdontologico/EditorFormulaOdontologica";
import EditorExamesCirurgiasOdontologicos from "../OdontologiaPaciente/PrescritorOdontologico/EditorExamesCirurgiasOdontologicos";
import EditorAtestadoOdontologico from "../OdontologiaPaciente/PrescritorOdontologico/EditorAtestadoOdontologico";
import "../OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica/editor-receita-odontologica.css";
import "../OdontologiaPaciente/PrescritorOdontologico/EditorFormulaOdontologica/editor-formula-odontologica.css";
import "../OdontologiaPaciente/PrescritorOdontologico/EditorExamesCirurgiasOdontologicos/editor-exames-cirurgias-odontologicos.css";
import "../OdontologiaPaciente/PrescritorOdontologico/EditorAtestadoOdontologico/editor-atestado-odontologico.css";
import {
  ROTULOS_TIPO_CLINICO,
  classeStatusDocumento,
  comporCamposEstruturados,
  comporTextoExames,
  comporTextoReceita,
  erroModeloClinicoSemCampo,
  itensExameDoTextoComposto,
  itensReceitaDoTextoComposto,
  ehModeloClinicoPadrao,
  contadoresHistorico,
  erroEhDocumentoJaEmitido,
  filtrarHistoricoDocumentos,
  impressaoDigitalEmissao,
  inserirOuAtualizarPorId,
  resolverChaveEmissao,
  respostaEhMaisRecente,
  type EstadoChaveEmissao,
  nomeModeloHistorico,
  nomeProfissionalHistorico,
  prescritorComRegistroCompleto,
  rotuloModeloComArea,
  rotuloStatusDocumento,
  rotuloVariavelDocumento,
  seloAreaModelo,
  tipoClinicoDoModelo,
  variaveisNaoResolvidasDocumento,
  type ItemExameEstruturado,
  type ItemReceitaEstruturado,
  type TipoClinicoDocumento,
} from "./documentos-unificados";

import {
  identidadeClinicaExibicao,
  nomeClinicaExibicao,
} from "../../../services/tenant-contexto";

import {
  assinarPdfNoWindows,
  baixarPdfAssinadoWindows,
  buscarMedicamentosDocumentos,
  type MedicamentoCatalogoDocumento,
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
import MensagemAcao from "../../../components/MensagemAcao";
import {
  profissionalPodeSerPadrao,
  profissionalVisivelNaArea,
} from "../../../utils/profissional-padrao";
import {
  montarRegistroProfissional,
  subtituloAreaClinica,
} from "../../../utils/identidade-clinica";
import { useAlteracoesNaoSalvas } from "../../../utils/use-alteracoes-nao-salvas";

interface DocumentosPacienteProps {
  paciente: Paciente;
  area?: "ODONTOLOGIA" | "HARMONIZACAO";
}

// Rascunho da emissão por modelo (Harmonização e modelos
// customizados): persistido neste aparelho até emitir/excluir.
// Rascunho clínico da Odontologia persiste no servidor (prescrição).
interface RascunhoLocalDocumento {
  id: string;
  modeloId: string;
  modeloNome: string;
  titulo: string;
  profissionalId: string;
  camposAdicionais: Record<string, string>;
  // Campos estruturados restaurados ao reabrir (varredura 13:
  // antes só o texto composto voltava e os itens abriam vazios).
  itensReceita?: ItemReceitaEstruturado[];
  itensExame?: ItemExameEstruturado[];
  atualizadoEm: string;
}

const FINALIDADES_ATESTADO = [
  "Comparecimento ao atendimento",
  "Afastamento de atividades",
  "Acompanhamento de paciente",
  "Atendimento e procedimento realizado",
  "Outra finalidade",
];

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
        // Período do atestado opcional vazio some, igual ao PDF.
        return chave === "atestado.periodo" ? "" : marcador;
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
  area,
}: DocumentosPacienteProps) {
  const {
    usuario,
    contextoTenant,
    areaAtiva,
  } = useAuth();
  const areaTela = area ?? areaAtiva;
  const identidadeClinica = identidadeClinicaExibicao(contextoTenant);
  const ehOdontologia = areaTela === "ODONTOLOGIA";
  const [profissionais, setProfissionais] = useState<ProfissionalReal[]>([]);
  const [profissionalId, setProfissionalId] = useState("");
  // Confirmação do rascunho salvo, junto à ação (varredura 14):
  // fica na tela até trocar de modelo/abrir outro rascunho/emitir.
  const [mensagemSucessoDocumentos, setMensagemSucessoDocumentos] = useState("");
  // Guardas de sequência/emissão em andamento (varredura 14).
  const sequenciaProfissionaisRef = useRef(0);
  const sequenciaCargaRef = useRef(0);
  const emissaoEmAndamentoRef = useRef(false);
  const rascunhosProcessandoRef = useRef(new Set<string>());
  const chaveEmissaoRef = useRef<EstadoChaveEmissao | null>(null);
  // Profissional recém-criado aparece sem recarregar a página e sem
  // clicar em Atualizar (varreduras 13/14): a lista recarrega ao
  // abrir a tela, trocar de área, voltar o foco para a janela e ao
  // abrir o seletor de profissional. Resposta antiga que chega
  // depois da nova é descartada, nunca apaga o recém-criado.
  async function carregarProfissionais() {
    const sequencia = ++sequenciaProfissionaisRef.current;
    try {
      const { itens } = await listarProfissionaisReais();
      if (!respostaEhMaisRecente(sequencia, sequenciaProfissionaisRef.current)) {
        return;
      }
      // Quem o backend devolveu e é da área aparece (inclusive
      // TESTE/demo/OUTRO, varredura 8); só o profissional de
      // outra área fica fora.
      setProfissionais(
        itens.filter((profissional) =>
          profissionalVisivelNaArea(profissional, areaTela),
        ),
      );
    } catch {
      // Falha ao recarregar mantém a lista atual em vez de esvaziar.
    }
  }
  useEffect(() => {
    void carregarProfissionais();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Camada clínica absorvida do Prescritor (unificação 2026-12-15).
  const [contextoClinico, setContextoClinico] =
    useState<ContextoPrescritorOdontologico | null>(null);
  const [prescricoes, setPrescricoes] = useState<PrescricaoOdontologica[]>([]);
  const [rascunhoEmEdicao, setRascunhoEmEdicao] =
    useState<PrescricaoOdontologica | null>(null);
  const [alertasHarmonizacao, setAlertasHarmonizacao] = useState<string[]>([]);
  const [buscaHistorico, setBuscaHistorico] = useState("");
  const [filtroTipoHistorico, setFiltroTipoHistorico] = useState("");
  const [filtroStatusHistorico, setFiltroStatusHistorico] = useState("");
  const [processandoRascunhoId, setProcessandoRascunhoId] =
    useState<string | null>(null);
  const [tipoClinicoFallback, setTipoClinicoFallback] =
    useState<TipoClinicoDocumento | null>(null);
  const [itensReceita, setItensReceita] = useState<ItemReceitaEstruturado[]>([
    { nome: "", posologia: "", quantidade: "" },
  ]);
  const [itensExame, setItensExame] = useState<ItemExameEstruturado[]>([
    { nome: "", instrucoes: "" },
  ]);
  // Payload vivo do editor estruturado da Odontologia: alimenta a
  // prévia com o conteúdo real e a emissão direta (varredura 13).
  const [dadosEditorEstruturado, setDadosEditorEstruturado] =
    useState<CriarPrescricaoOdontologicaInput | null>(null);
  const [rascunhoLocalEmEdicaoId, setRascunhoLocalEmEdicaoId] =
    useState<string | null>(null);
  const [chaveEditorEstruturado, setChaveEditorEstruturado] = useState(0);
  const [buscaMedicamentoHarmonizacao, setBuscaMedicamentoHarmonizacao] =
    useState("");
  const [medicamentosHarmonizacao, setMedicamentosHarmonizacao] = useState<
    MedicamentoCatalogoDocumento[]
  >([]);
  const [buscandoMedicamentoHarmonizacao, setBuscandoMedicamentoHarmonizacao] =
    useState(false);
  const chaveRascunhosLocais = `dm-documentos-rascunhos:${paciente.id}:${areaTela}`;
  const [rascunhosLocais, setRascunhosLocais] = useState<RascunhoLocalDocumento[]>(
    () => {
      try {
        const bruto = window.localStorage.getItem(
          `dm-documentos-rascunhos:${paciente.id}:${areaTela}`,
        );
        return bruto ? (JSON.parse(bruto) as RascunhoLocalDocumento[]) : [];
      } catch {
        return [];
      }
    },
  );
  // Espelho síncrono da lista local: salvar/excluir em sequência
  // rápida nunca parte de lista velha (perder/duplicar rascunho).
  const rascunhosLocaisRef = useRef(rascunhosLocais);
  const ultimoRascunhoLocalSalvoRef = useRef<EstadoChaveEmissao | null>(null);
  // Trocar de paciente/área sem remontar recarrega os rascunhos
  // daquela chave — nunca mistura rascunho da outra área.
  useEffect(() => {
    try {
      const bruto = window.localStorage.getItem(chaveRascunhosLocais);
      const lista = bruto ? (JSON.parse(bruto) as RascunhoLocalDocumento[]) : [];
      rascunhosLocaisRef.current = lista;
      setRascunhosLocais(lista);
    } catch {
      rascunhosLocaisRef.current = [];
      setRascunhosLocais([]);
    }
    ultimoRascunhoLocalSalvoRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveRascunhosLocais]);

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

  const tipoClinicoSelecionado =
    tipoClinicoDoModelo(modeloSelecionado) ??
    (ehOdontologia && !modeloSelecionado ? tipoClinicoFallback : null);
  const semModeloClinico =
    ehOdontologia &&
    !carregando &&
    modelos.length > 0 &&
    !modelos.some((modelo) => tipoClinicoDoModelo(modelo));
  // Editor estruturado do motor de prescrição: só Odontologia (rota
  // exige a área), para modelo padrão E customizado clínico — o
  // modelo selecionado é renderizado na emissão (varredura 13).
  // Na Harmonização os campos estruturados compõem o parâmetro do
  // modelo selecionado, no mesmo fluxo único.
  const usaEditorEstruturadoServidor =
    ehOdontologia &&
    Boolean(tipoClinicoSelecionado) &&
    (Boolean(modeloSelecionado) || Boolean(tipoClinicoFallback));
  const erroModeloClinico = erroModeloClinicoSemCampo(modeloSelecionado);
  const camposEditorEstruturado = useMemo(
    () =>
      usaEditorEstruturadoServidor &&
      dadosEditorEstruturado?.tipo === tipoClinicoSelecionado
        ? comporCamposEstruturados(dadosEditorEstruturado)
        : {},
    [usaEditorEstruturadoServidor, dadosEditorEstruturado, tipoClinicoSelecionado],
  );
  const profissionalSelecionado = profissionais.find(
    (item) => item.id === profissionalId,
  );
  const prescritorValido = prescritorComRegistroCompleto(
    profissionalSelecionado,
  );
  const alertasClinicos =
    contextoClinico?.alertasClinicos.alertas.map(
      (alerta) =>
        alerta.descricao ? `${alerta.titulo} — ${alerta.descricao}` : alerta.titulo,
    ) ?? alertasHarmonizacao;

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

        const parametrosDoEditorEstruturado = new Set([
          "receituario.prescricao",
          "formula.composicao",
          "solicitacao.itens",
          "atestado.finalidade",
          "atestado.periodo",
          "atestado.texto",
        ]);
        return modeloSelecionado
          .parametros
          .filter(
            (chave) =>
              !Object.prototype
                .hasOwnProperty
                .call(
                  valoresAutomaticos,
                  chave,
                ) &&
              // Editor estruturado (servidor na Odonto, campos
              // estruturados na Harmonização) preenche estes
              // parâmetros: sem textarea duplicado do mesmo campo.
              !(tipoClinicoSelecionado && parametrosDoEditorEstruturado.has(chave)),
          );
      },
      [
        modeloSelecionado,
        valoresAutomaticos,
        tipoClinicoSelecionado,
      ],
    );

  // Campos que entram no modelo: adicionais da tela + estruturados
  // do editor. Automática sempre vence (rascunho antigo com
  // "clinica.nome" vazio apagava a clínica da declaração).
  const camposParaModelo = useMemo(() => {
    const automaticas = new Set(Object.keys(valoresAutomaticos));
    const adicionais = Object.fromEntries(
      Object.entries(camposAdicionais).filter(
        ([chave]) => !automaticas.has(chave),
      ),
    );
    return { ...adicionais, ...camposEditorEstruturado };
  }, [camposAdicionais, camposEditorEstruturado, valoresAutomaticos]);

  const variaveisFaltantes = useMemo(
    () =>
      modeloSelecionado
        ? variaveisNaoResolvidasDocumento({
            modelo: modeloSelecionado,
            valoresAutomaticos,
            camposAdicionais: camposParaModelo,
          })
        : [],
    [modeloSelecionado, valoresAutomaticos, camposParaModelo],
  );

  const conteudoPreview =
    useMemo(
      () => {
        if (!modeloSelecionado) {
          return "";
        }
        if (erroModeloClinico) {
          return sanitizarHtml(
            `<p><strong>Este modelo não pode emitir ${tipoClinicoSelecionado ? ROTULOS_TIPO_CLINICO[tipoClinicoSelecionado].toLowerCase() : "este documento"}.</strong> ${escaparHtml(erroModeloClinico)}</p>`,
          );
        }
        if (!modeloSelecionado.conteudoHtml?.trim()) {
          return sanitizarHtml(
            "<p><strong>Este modelo está sem conteúdo.</strong> Edite o modelo em Modelos de Documentos antes de emitir.</p>",
          );
        }
        // Prévia = conteúdo real do modelo selecionado com os
        // campos estruturados compostos: o mesmo texto do PDF
        // (varredura 13, sem placeholder).
        const preenchido = preencherConteudo(
          modeloSelecionado.conteudoHtml,
          {
            ...camposParaModelo,
            ...valoresAutomaticos,
          },
        );
        const naoExibidos = Object.entries(camposParaModelo).filter(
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
        camposParaModelo,
        erroModeloClinico,
        tipoClinicoSelecionado,
      ],
    );

  async function carregarDados(silencioso = false) {
    // Só a carga mais recente aplica resultado (varredura 14): uma
    // carga disparada antes de salvar o rascunho/criar o
    // profissional, resolvendo depois, não apaga o que já apareceu.
    const sequencia = ++sequenciaCargaRef.current;
    const ehMaisRecente = () =>
      respostaEhMaisRecente(sequencia, sequenciaCargaRef.current);
    try {
      if (!silencioso) setCarregando(true);
      setErro("");

      const [respostaModelos, respostaDocumentos] = await Promise.all([
        listarTodosModelosDocumentos({ ativo: "true" }),
        listarDocumentosPaciente(paciente.id),
        carregarProfissionais(),
      ]);
      if (!ehMaisRecente()) return;

      // Backend já filtra por área (null = Ambas): frontend exibe
      // tudo o que veio, sem refiltro por nome/área/regex e sem teto.
      setModelos(
        [...respostaModelos.itens].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR"),
        ),
      );
      setDocumentos(respostaDocumentos);

      // Camada clínica: falha aqui não derruba os documentos.
      if (ehOdontologia) {
        const [contexto, respostaPrescricoes] = await Promise.allSettled([
          obterContextoPrescritorOdontologico(paciente.id),
          listarPrescricoesOdontologicas(paciente.id),
        ]);
        if (!ehMaisRecente()) return;
        if (contexto.status === "fulfilled") setContextoClinico(contexto.value);
        if (respostaPrescricoes.status === "fulfilled") {
          setPrescricoes(respostaPrescricoes.value.prescricoes);
        }
      } else {
        try {
          const anamneses = await listarAnamnesesPaciente(paciente.id);
          const atual = [...anamneses]
            .filter((item) => item.status !== "CANCELADA")
            .sort(
              (a, b) =>
                new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
            )[0];
          const alertas: string[] = [];
          if (atual?.alergias) {
            alertas.push(
              atual.alergiasDescricao
                ? `Alergias — ${atual.alergiasDescricao}`
                : "Alergias registradas na anamnese",
            );
          }
          if (atual?.gestante) alertas.push("Gestante (anamnese)");
          if (atual?.lactante) alertas.push("Lactante (anamnese)");
          if (atual?.diabetes) alertas.push("Diabetes (anamnese)");
          if (atual?.hipertensao) alertas.push("Hipertensão (anamnese)");
          if (atual?.medicamentosUso?.trim()) {
            alertas.push(`Medicamentos em uso — ${atual.medicamentosUso.trim()}`);
          }
          if (ehMaisRecente()) setAlertasHarmonizacao(alertas);
        } catch {
          if (ehMaisRecente()) setAlertasHarmonizacao([]);
        }
      }
    } catch (erroCarregamento) {
      if (!ehMaisRecente()) return;
      console.error(erroCarregamento);
      setErro(obterMensagemErro(erroCarregamento));
    } finally {
      if (ehMaisRecente()) setCarregando(false);
    }
  }

  useEffect(() => {
    void carregarDados();
    // Modelo criado/editado em outra aba aparece ao voltar, sem
    // recarregar a página (unificação: modelos carregando).
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregarDados(true);
    };
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente.id, areaTela]);

  // Busca no catálogo de medicamentos também na Harmonização
  // (varredura 13): escolher preenche a identificação do item e
  // preserva quantidade/posologia já digitadas (texto livre segue).
  useEffect(() => {
    const busca = buscaMedicamentoHarmonizacao.trim();
    if (ehOdontologia || busca.length < 2) {
      setMedicamentosHarmonizacao([]);
      return;
    }
    let cancelado = false;
    const temporizador = window.setTimeout(() => {
      setBuscandoMedicamentoHarmonizacao(true);
      buscarMedicamentosDocumentos(paciente.id, busca)
        .then((medicamentos) => {
          if (!cancelado) setMedicamentosHarmonizacao(medicamentos);
        })
        .catch(() => {
          if (!cancelado) setMedicamentosHarmonizacao([]);
        })
        .finally(() => {
          if (!cancelado) setBuscandoMedicamentoHarmonizacao(false);
        });
    }, 350);
    return () => {
      cancelado = true;
      window.clearTimeout(temporizador);
    };
  }, [buscaMedicamentoHarmonizacao, ehOdontologia, paciente.id]);

  function aplicarMedicamentoHarmonizacao(
    medicamento: MedicamentoCatalogoDocumento,
  ) {
    const indiceVazio = itensReceita.findIndex((item) => !item.nome.trim());
    const indice = indiceVazio >= 0 ? indiceVazio : itensReceita.length;
    const base =
      indice < itensReceita.length
        ? itensReceita
        : [...itensReceita, { nome: "", posologia: "", quantidade: "" }];
    sincronizarItensReceita(
      base.map((item, i) =>
        i === indice
          ? {
              ...item,
              nome: medicamento.nome,
              medicamentoCatalogoId: medicamento.id,
              nomeComercial: medicamento.nomeComercial || "",
              principioAtivo: medicamento.principioAtivo || "",
              apresentacao: medicamento.apresentacao || "",
              concentracao: medicamento.concentracao || "",
              formaFarmaceutica: medicamento.formaFarmaceutica || "",
              fabricante: medicamento.fabricante || "",
              viaAdministracao: medicamento.viaAdministracaoPadrao || "",
            }
          : item,
      ),
    );
    setBuscaMedicamentoHarmonizacao("");
    setMedicamentosHarmonizacao([]);
  }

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
    setItensReceita([{ nome: "", posologia: "", quantidade: "" }]);
    setItensExame([{ nome: "", instrucoes: "" }]);
    setDadosEditorEstruturado(null);
    setRascunhoLocalEmEdicaoId(null);
    setRascunhoEmEdicao(null);
    setTipoClinicoFallback(null);
    setMensagemSucessoDocumentos("");
    limparAssinaturaPendente();
  }

  // Itens estruturados da Harmonização compõem o parâmetro do modelo.
  function sincronizarItensReceita(itens: ItemReceitaEstruturado[]) {
    setItensReceita(itens);
    setCamposAdicionais((atuais) => ({
      ...atuais,
      "receituario.prescricao": comporTextoReceita(itens),
    }));
  }
  function sincronizarItensExame(itens: ItemExameEstruturado[]) {
    setItensExame(itens);
    setCamposAdicionais((atuais) => ({
      ...atuais,
      "solicitacao.itens": comporTextoExames(itens),
    }));
  }

  /* FLUXO_ASSINATURA_EMISSAO_V5_FUNCOES */
  function validarDadosEmissao() {
    if (!modeloSelecionado && !usaEditorEstruturadoServidor) {
      setErro("Selecione um modelo.");
      return false;
    }
    if (erroModeloClinico) {
      setErro(erroModeloClinico);
      return false;
    }
    // Regra dura do prescritor em toda emissão clínica (receita,
    // fórmula, exames, atestado): seleção explícita + conselho e
    // número de registro completos. Nunca emite sem prescritor.
    if (tipoClinicoSelecionado) {
      if (!profissionalId) {
        setErro(
          `Selecione o profissional prescritor antes de emitir ${ROTULOS_TIPO_CLINICO[tipoClinicoSelecionado].toLowerCase()}.`,
        );
        return false;
      }
      if (!prescritorValido) {
        setErro(
          "O prescritor selecionado está sem conselho e/ou número de registro completos no cadastro. Complete o registro ou selecione outro profissional.",
        );
        return false;
      }
    } else if (modeloSelecionado?.exigeAssinaturaProfissional && !profissionalId) {
      setErro(
        "Selecione o profissional responsável pela assinatura antes de emitir.",
      );
      return false;
    }
    // Emissão direta do editor estruturado (varredura 13): valida o
    // payload vivo do editor, sem mandar salvar rascunho antes.
    if (usaEditorEstruturadoServidor) {
      const dados = dadosEditorEstruturado;
      const faltantes: string[] = [];
      if (!dados || dados.tipo !== tipoClinicoSelecionado) {
        faltantes.push("dados do editor estruturado");
      } else if (dados.tipo === "RECEITA") {
        const itens = dados.itens || [];
        if (!itens.length) faltantes.push("ao menos um medicamento");
        if (itens.some((item) => !String(item.nome || "").trim())) {
          faltantes.push("nome de todos os medicamentos");
        }
        if (itens.some((item) => !String(item.posologia || "").trim())) {
          faltantes.push("posologia de todos os medicamentos");
        }
      } else if (dados.tipo === "FORMULA") {
        if (!String(dados.itens?.[0]?.nome || "").trim()) {
          faltantes.push("nome da fórmula");
        }
        if (!String(dados.conteudoLivre || "").trim()) {
          faltantes.push("composição da fórmula");
        }
      } else if (dados.tipo === "EXAME_CIRURGIA") {
        const itens = dados.itens || [];
        if (!itens.length || itens.some((item) => !String(item.nome || "").trim())) {
          faltantes.push("ao menos um exame com nome");
        }
      } else if (dados.tipo === "ATESTADO") {
        if (!String(dados.itens?.[0]?.nome || "").trim()) {
          faltantes.push("finalidade do atestado");
        }
        if (!String(dados.conteudoLivre || "").trim()) {
          faltantes.push("texto do atestado");
        }
      }
      if (faltantes.length > 0) {
        setErro(`Preencha: ${faltantes.join(", ")}.`);
        return false;
      }
    }
    // Campos estruturados da Harmonização entram na validação.
    const faltantesEstruturados: string[] = [];
    if (!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "RECEITA") {
      if (!itensReceita.some((item) => item.nome.trim() && item.posologia.trim())) {
        faltantesEstruturados.push("ao menos um medicamento com nome e posologia");
      }
    }
    if (!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "EXAME_CIRURGIA") {
      if (!itensExame.some((item) => item.nome.trim())) {
        faltantesEstruturados.push("ao menos um exame solicitado");
      }
    }
    if (!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "ATESTADO") {
      if (!camposAdicionais["atestado.texto"]?.trim()) {
        faltantesEstruturados.push("texto do atestado");
      }
      if (!camposAdicionais["atestado.finalidade"]?.trim()) {
        faltantesEstruturados.push("finalidade do atestado");
      }
    }
    if (!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "FORMULA") {
      if (!camposAdicionais["formula.composicao"]?.trim()) {
        faltantesEstruturados.push("composição da fórmula");
      }
    }
    const camposFaltantes = parametrosPendentes.filter(
      (chave) => !camposAdicionais[chave]?.trim(),
    );
    const faltantes = [
      ...faltantesEstruturados,
      ...camposFaltantes.map(rotuloParametro),
    ];
    if (faltantes.length > 0) {
      setErro(`Preencha: ${faltantes.join(", ")}.`);
      return false;
    }
    // Variável essencial sem valor (clínica/profissional/registro):
    // avisa o que falta em vez de emitir com buraco no texto.
    if (variaveisFaltantes.length > 0) {
      setErro(
        `Não foi possível emitir: falta ${variaveisFaltantes
          .map(rotuloVariavelDocumento)
          .join(", ")}.`,
      );
      return false;
    }
    return true;
  }

  // Rascunho estruturado salvo no editor (varredura 14): entra na
  // seção Rascunhos NA HORA, a partir da resposta do salvamento —
  // sem depender do refetch nem do botão Atualizar — e continua em
  // edição com o formulário preenchido: salvar de novo atualiza o
  // MESMO rascunho (PATCH pelo id), nunca cria outro. O refetch
  // silencioso só reconcilia; se falhar, o rascunho segue visível.
  function aoSalvarRascunhoEstruturado(salva: PrescricaoOdontologica) {
    setPrescricoes((atuais) => inserirOuAtualizarPorId(atuais, salva));
    setRascunhoEmEdicao(salva);
    setErro("");
    setMensagemSucessoDocumentos(
      `Rascunho "${salva.titulo || ROTULOS_TIPO_CLINICO[salva.tipo]}" salvo às ${formatarDataHora(salva.updatedAt)} e já visível na seção Rascunhos abaixo. O formulário continua preenchido: salvar de novo atualiza o mesmo rascunho, sem duplicar.`,
    );
    void carregarDados(true);
  }

  // Chave de idempotência da emissão por modelo (Harmonização e
  // modelos customizados das duas áreas): retry do mesmo conteúdo
  // reusa a chave e o backend devolve o documento já emitido.
  function chaveEmissaoPara(payload: Record<string, unknown>): string {
    const estado = resolverChaveEmissao(
      chaveEmissaoRef.current,
      impressaoDigitalEmissao(payload),
      () =>
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `emissao-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    chaveEmissaoRef.current = estado;
    return estado.chave;
  }

  // Retry cuja primeira emissão já tinha acontecido (resposta se
  // perdeu): nada duplica — recarrega, limpa o formulário e aponta
  // o histórico, onde o documento emitido já está.
  async function tratarDocumentoJaEmitido() {
    await carregarDados(true).catch(() => {});
    limparFormularioAposEmissao();
    setErro("");
    setMensagemSucessoDocumentos(
      "Este documento já tinha sido emitido na tentativa anterior e está no histórico único abaixo — nada foi duplicado. Baixe ou assine por lá.",
    );
  }

  // Emissão direta estruturada: salva/atualiza o registro clínico
  // e emite na mesma ação, renderizando o modelo selecionado.
  // Se a emissão falhar depois de salvar, o rascunho fica em edição
  // e a nova tentativa atualiza o mesmo registro — sem duplicada.
  async function emitirEstruturadoDireto(): Promise<DocumentoEmitidoPaciente> {
    const dados = dadosEditorEstruturado;
    if (!dados) throw new Error("Preencha o editor estruturado antes de emitir.");
    const payload: CriarPrescricaoOdontologicaInput = {
      ...dados,
      profissionalId,
      modeloId: modeloSelecionado?.id || null,
      camposAdicionais: Object.fromEntries(
        Object.entries(camposAdicionais).filter(
          ([chave]) =>
            !chave.startsWith("receituario.") &&
            !chave.startsWith("formula.") &&
            !chave.startsWith("solicitacao.") &&
            !chave.startsWith("atestado."),
        ),
      ),
      titulo: titulo.trim() || dados.titulo || modeloSelecionado?.nome || null,
    };
    const salva = rascunhoEmEdicao
      ? await atualizarRascunhoPrescricaoOdontologica(
          paciente.id,
          rascunhoEmEdicao.id,
          payload,
        )
      : await criarRascunhoPrescricaoOdontologica(paciente.id, payload);
    setRascunhoEmEdicao(salva.prescricao);
    setPrescricoes((atuais) =>
      inserirOuAtualizarPorId(atuais, salva.prescricao),
    );
    const emitida = await emitirPrescricaoOdontologica(
      paciente.id,
      salva.prescricao.id,
      profissionalId,
      {
        modeloId: modeloSelecionado?.id || null,
        camposAdicionais: payload.camposAdicionais,
        titulo: payload.titulo,
      },
    );
    // Emitida sai da seção Rascunhos na hora, sem esperar refetch.
    setPrescricoes((atuais) =>
      inserirOuAtualizarPorId(atuais, emitida.prescricao),
    );
    const documento = emitida.prescricao.documentoEmitido;
    if (!documento) {
      throw new Error(
        "O documento foi emitido, mas o conteúdo não voltou para gerar o PDF. Baixe pelo histórico único.",
      );
    }
    return {
      id: documento.id,
      modeloId: modeloSelecionado?.id || null,
      modeloVersao: modeloSelecionado?.versaoAtual || null,
      tipoDocumentoId: modeloSelecionado?.tipoDocumentoId || "",
      pacienteId: paciente.id,
      profissionalId,
      titulo: documento.titulo || payload.titulo || "Documento",
      conteudoHtml: documento.conteudoHtml,
      dadosSnapshot: null,
      parametros: null,
      status: "EMITIDO",
      pdfUrl: documento.pdfUrl || null,
      nomeArquivo: documento.nomeArquivo || null,
      hashDocumento: documento.hashDocumento || null,
      exigeAssinaturaPaciente: false,
      exigeAssinaturaProfissional: true,
      assinadoPacienteEm: null,
      assinadoProfissionalEm: documento.assinadoProfissionalEm || null,
      emitidoEm: documento.emitidoEm || null,
      createdAt: documento.createdAt,
      updatedAt: documento.updatedAt,
      modelo: modeloSelecionado
        ? {
            id: modeloSelecionado.id,
            nome: modeloSelecionado.nome,
            versaoAtual: modeloSelecionado.versaoAtual,
          }
        : null,
      tipoDocumento: {
        id: modeloSelecionado?.tipoDocumentoId || "",
        nome:
          modeloSelecionado?.tipoDocumento?.nome ||
          (tipoClinicoSelecionado
            ? ROTULOS_TIPO_CLINICO[tipoClinicoSelecionado]
            : "Documento"),
        categoriaDocumento:
          modeloSelecionado?.tipoDocumento?.categoriaDocumento || "",
      },
      profissional: profissionalSelecionado
        ? {
            id: profissionalSelecionado.id,
            nome: profissionalSelecionado.nome,
            email: profissionalSelecionado.email || "",
          }
        : null,
    } satisfies DocumentoEmitidoPaciente;
  }

  // Depois de emitir, o formulário e o rascunho local em edição são
  // limpos: o mesmo rascunho não emite de novo (varredura 13).
  function limparFormularioAposEmissao() {
    if (rascunhoLocalEmEdicaoId) {
      persistirRascunhosLocais(
        rascunhosLocaisRef.current.filter((item) => item.id !== rascunhoLocalEmEdicaoId),
      );
    }
    setRascunhoLocalEmEdicaoId(null);
    setRascunhoEmEdicao(null);
    setDadosEditorEstruturado(null);
    setChaveEditorEstruturado((atual) => atual + 1);
    setModeloId("");
    setTitulo("");
    setCamposAdicionais({});
    setItensReceita([{ nome: "", posologia: "", quantidade: "" }]);
    setItensExame([{ nome: "", instrucoes: "" }]);
    setTipoClinicoFallback(null);
    setMensagemSucessoDocumentos("");
    // Emissão concluída: a próxima, mesmo com conteúdo idêntico
    // digitado de novo, é um documento novo (chave nova).
    chaveEmissaoRef.current = null;
  }

  async function assinarParaPrevisualizacao() {
    const modeloParaEmissao =
      modeloSelecionado;

    if (!modeloParaEmissao && !usaEditorEstruturadoServidor) {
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

    // Clique duplo/retry enquanto emite não emite de novo
    // (varredura 14): guarda síncrona, não só o botão desabilitado.
    if (emissaoEmAndamentoRef.current) return;
    emissaoEmAndamentoRef.current = true;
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

      const payloadEmissaoModelo = {
        modeloId: modeloParaEmissao?.id || "",
        titulo: titulo.trim() || modeloParaEmissao?.nome || "",
        camposAdicionais: camposParaModelo,
        profissionalId: profissionalId || null,
      };
      documentoCriado = usaEditorEstruturadoServidor
        ? await emitirEstruturadoDireto()
        : await emitirDocumentoPaciente(paciente.id, {
            ...payloadEmissaoModelo,
            chaveEmissao: chaveEmissaoPara({
              pacienteId: paciente.id,
              ...payloadEmissaoModelo,
            }),
          });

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
      // Retry de emissão estruturada já emitida: sem duplicar e
      // sem travar — documento está no histórico para assinar lá.
      if (erroEhDocumentoJaEmitido(erroAssinatura)) {
        await tratarDocumentoJaEmitido();
        return;
      }
      console.error(
        erroAssinatura,
      );

      if (
        documentoCriado &&
        !assinaturaRegistrada &&
        !usaEditorEstruturadoServidor
      ) {
        await cancelarDocumentoPaciente(
          documentoCriado.id,
        ).catch(
          () => {},
        );
      }
      if (
        documentoCriado &&
        !assinaturaRegistrada &&
        usaEditorEstruturadoServidor
      ) {
        // Documento estruturado já emitido fica no histórico para
        // assinar por lá; cancelar aqui cancelaria a prescrição.
        await carregarDados(true).catch(() => {});
      }

      setErro(
        obterMensagemErro(
          erroAssinatura,
        ),
      );
    }
    finally {
      emissaoEmAndamentoRef.current = false;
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
      !modeloParaEmissao &&
      !usaEditorEstruturadoServidor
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

    if (emissaoEmAndamentoRef.current) return;
    emissaoEmAndamentoRef.current = true;
    try {
      setEmitindoSemAssinatura(
        true,
      );

      setErro(
        "",
      );

      const payloadEmissaoModelo = {
        modeloId: modeloParaEmissao?.id || "",
        titulo: titulo.trim() || modeloParaEmissao?.nome || "",
        camposAdicionais: camposParaModelo,
        profissionalId: profissionalId || null,
      };
      const documento = usaEditorEstruturadoServidor
        ? await emitirEstruturadoDireto()
        : await emitirDocumentoPaciente(paciente.id, {
            ...payloadEmissaoModelo,
            chaveEmissao: chaveEmissaoPara({
              pacienteId: paciente.id,
              ...payloadEmissaoModelo,
            }),
          });

      await gerarEBaixarPdf(
        documento,
        paciente.nome ||
          "paciente",
      );

      await carregarDados();

      limparFormularioAposEmissao();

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
      if (erroEhDocumentoJaEmitido(erroEmissaoManual)) {
        await tratarDocumentoJaEmitido();
        return;
      }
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
      emissaoEmAndamentoRef.current = false;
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

      limparFormularioAposEmissao();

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

  // --- Rascunhos ---
  function persistirRascunhosLocais(lista: RascunhoLocalDocumento[]) {
    rascunhosLocaisRef.current = lista;
    setRascunhosLocais(lista);
    try {
      window.localStorage.setItem(chaveRascunhosLocais, JSON.stringify(lista));
    } catch {
      // Sem armazenamento local o rascunho fica só nesta sessão.
    }
  }
  function salvarRascunhoLocal() {
    if (!modeloSelecionado) {
      setErro("Selecione um modelo para salvar o rascunho.");
      return;
    }
    // Salvar de novo atualiza o MESMO rascunho (varredura 14):
    // em edição pelo id; clique duplo do mesmo conteúdo, pela
    // impressão do último salvamento. O formulário NÃO limpa e o
    // rascunho aparece na seção Rascunhos na hora, nas duas áreas.
    const conteudo = {
      modeloId: modeloSelecionado.id,
      modeloNome: modeloSelecionado.nome,
      titulo: titulo.trim() || modeloSelecionado.nome,
      profissionalId,
      camposAdicionais: { ...camposParaModelo },
      itensReceita: itensReceita.map((item) => ({ ...item })),
      itensExame: itensExame.map((item) => ({ ...item })),
    };
    const impressao = impressaoDigitalEmissao(conteudo);
    const ultimo = ultimoRascunhoLocalSalvoRef.current;
    const rascunho: RascunhoLocalDocumento = {
      id:
        rascunhoLocalEmEdicaoId ||
        (ultimo && ultimo.impressao === impressao
          ? ultimo.chave
          : `local-${Date.now()}`),
      ...conteudo,
      atualizadoEm: new Date().toISOString(),
    };
    ultimoRascunhoLocalSalvoRef.current = { impressao, chave: rascunho.id };
    persistirRascunhosLocais(
      inserirOuAtualizarPorId(rascunhosLocaisRef.current, rascunho),
    );
    setRascunhoLocalEmEdicaoId(rascunho.id);
    setErro("");
    setMensagemSucessoDocumentos(
      `Rascunho "${rascunho.titulo}" salvo neste aparelho às ${formatarDataHora(rascunho.atualizadoEm)} e já visível na seção Rascunhos abaixo. O formulário continua preenchido: salvar de novo atualiza o mesmo rascunho, sem duplicar.`,
    );
  }
  function reabrirRascunhoLocal(rascunho: RascunhoLocalDocumento) {
    const modelo = modelos.find((item) => item.id === rascunho.modeloId);
    if (!modelo) {
      setErro(
        "O modelo deste rascunho não está mais ativo/disponível nesta área. Reative ou recrie o modelo em Modelos de Documentos.",
      );
      return;
    }
    // Restaura TUDO (varredura 13): modelo, título, profissional,
    // campos e itens estruturados — rascunho antigo sem itens
    // reconstrói os itens do texto composto gravado.
    const automaticas = new Set(Object.keys(valoresAutomaticos));
    const campos = Object.fromEntries(
      Object.entries(rascunho.camposAdicionais || {}).filter(
        ([chave]) => !automaticas.has(chave),
      ),
    );
    setModeloId(modelo.id);
    setTitulo(rascunho.titulo);
    setProfissionalId(rascunho.profissionalId || "");
    setCamposAdicionais(campos);
    setItensReceita(
      rascunho.itensReceita?.length
        ? rascunho.itensReceita.map((item) => ({ ...item }))
        : itensReceitaDoTextoComposto(campos["receituario.prescricao"] || ""),
    );
    setItensExame(
      rascunho.itensExame?.length
        ? rascunho.itensExame.map((item) => ({ ...item }))
        : itensExameDoTextoComposto(campos["solicitacao.itens"] || ""),
    );
    setRascunhoLocalEmEdicaoId(rascunho.id);
    setRascunhoEmEdicao(null);
    setDadosEditorEstruturado(null);
    limparAssinaturaPendente();
    setMensagemSucessoDocumentos(
      `Rascunho "${rascunho.titulo}" aberto para edição: salvar de novo atualiza o mesmo rascunho.`,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function excluirRascunhoLocal(id: string) {
    persistirRascunhosLocais(rascunhosLocaisRef.current.filter((item) => item.id !== id));
    if (rascunhoLocalEmEdicaoId === id) setRascunhoLocalEmEdicaoId(null);
  }

  function abrirRascunhoPrescricao(prescricao: PrescricaoOdontologica) {
    const snapshot = (prescricao.dadosSnapshot || {}) as Record<string, unknown>;
    const modeloGravado = modelos.find(
      (item) => item.id === snapshot.modeloId,
    );
    const modeloPadrao = modelos.find(
      (item) =>
        tipoClinicoDoModelo(item) === prescricao.tipo &&
        ehModeloClinicoPadrao(item),
    );
    const modelo =
      modeloGravado ||
      modeloPadrao ||
      modelos.find((item) => tipoClinicoDoModelo(item) === prescricao.tipo);
    if (modelo) {
      setModeloId(modelo.id);
      setTitulo(prescricao.titulo || modelo.nome);
    }
    if (prescricao.profissionalId) setProfissionalId(prescricao.profissionalId);
    const camposGravados =
      snapshot.camposAdicionais &&
      typeof snapshot.camposAdicionais === "object" &&
      !Array.isArray(snapshot.camposAdicionais)
        ? (snapshot.camposAdicionais as Record<string, string>)
        : {};
    setCamposAdicionais({ ...camposGravados });
    setRascunhoLocalEmEdicaoId(null);
    setRascunhoEmEdicao(prescricao);
    setMensagemSucessoDocumentos(
      `Rascunho "${prescricao.titulo || ROTULOS_TIPO_CLINICO[prescricao.tipo]}" aberto para edição: salvar de novo atualiza o mesmo rascunho.`,
    );
    window.setTimeout(() => {
      document
        .querySelector(".documentos-paciente__editor-estruturado")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  async function emitirRascunhoPrescricao(prescricao: PrescricaoOdontologica) {
    const prescritorId = profissionalId || prescricao.profissionalId || "";
    if (!prescritorId) {
      setErro("Selecione o profissional prescritor antes de emitir o rascunho.");
      return;
    }
    const prescritor =
      profissionais.find((item) => item.id === prescritorId) ||
      prescricao.profissional;
    if (!prescritorComRegistroCompleto(prescritor)) {
      setErro(
        "O prescritor está sem conselho e/ou número de registro completos. Complete o cadastro ou selecione outro profissional.",
      );
      return;
    }
    const confirmacao = await Swal.fire({
      icon: "question",
      title: `Emitir ${ROTULOS_TIPO_CLINICO[prescricao.tipo].toLowerCase()}?`,
      text: "Após a emissão, o conteúdo não poderá mais ser editado ou excluído.",
      showCancelButton: true,
      confirmButtonText: "Emitir documento",
      cancelButtonText: "Voltar",
    });
    if (!confirmacao.isConfirmed) return;
    if (rascunhosProcessandoRef.current.has(prescricao.id)) return;
    rascunhosProcessandoRef.current.add(prescricao.id);
    try {
      setProcessandoRascunhoId(prescricao.id);
      setErro("");
      const snapshot = (prescricao.dadosSnapshot || {}) as Record<string, unknown>;
      const emitida = await emitirPrescricaoOdontologica(paciente.id, prescricao.id, prescritorId, {
        modeloId:
          (typeof snapshot.modeloId === "string" && snapshot.modeloId) ||
          (modeloSelecionado &&
          tipoClinicoDoModelo(modeloSelecionado) === prescricao.tipo
            ? modeloSelecionado.id
            : null),
        camposAdicionais:
          snapshot.camposAdicionais &&
          typeof snapshot.camposAdicionais === "object" &&
          !Array.isArray(snapshot.camposAdicionais)
            ? (snapshot.camposAdicionais as Record<string, string>)
            : undefined,
      });
      // Sai da seção Rascunhos na hora, sem esperar o refetch.
      setPrescricoes((atuais) =>
        inserirOuAtualizarPorId(atuais, emitida.prescricao),
      );
      if (rascunhoEmEdicao?.id === prescricao.id) {
        setRascunhoEmEdicao(null);
        setDadosEditorEstruturado(null);
        setChaveEditorEstruturado((atual) => atual + 1);
      }
      await carregarDados(true);
      await Swal.fire({
        icon: "success",
        title: "Documento emitido",
        text: "Ele já está no histórico único de documentos, para baixar, assinar ou cancelar.",
      });
    } catch (erroEmissao) {
      if (erroEhDocumentoJaEmitido(erroEmissao)) {
        await tratarDocumentoJaEmitido();
        return;
      }
      setErro(obterMensagemErro(erroEmissao));
    } finally {
      rascunhosProcessandoRef.current.delete(prescricao.id);
      setProcessandoRascunhoId(null);
    }
  }

  async function excluirRascunhoPrescricao(prescricao: PrescricaoOdontologica) {
    const confirmacao = await Swal.fire({
      icon: "warning",
      title: "Excluir definitivamente este rascunho?",
      text: "Esta operação não poderá ser desfeita. Rascunho nunca vira documento emitido sozinho.",
      showCancelButton: true,
      confirmButtonText: "Excluir rascunho",
      cancelButtonText: "Voltar",
      confirmButtonColor: "#b84242",
    });
    if (!confirmacao.isConfirmed) return;
    try {
      setProcessandoRascunhoId(prescricao.id);
      await excluirRascunhoPrescricaoOdontologica(paciente.id, prescricao.id);
      setPrescricoes((atuais) =>
        atuais.filter((item) => item.id !== prescricao.id),
      );
      if (rascunhoEmEdicao?.id === prescricao.id) {
        setRascunhoEmEdicao(null);
        setDadosEditorEstruturado(null);
        setChaveEditorEstruturado((atual) => atual + 1);
      }
      await carregarDados(true);
    } catch (erroExclusao) {
      setErro(obterMensagemErro(erroExclusao));
    } finally {
      setProcessandoRascunhoId(null);
    }
  }

  // Assinar documento já emitido, no mesmo lugar do histórico
  // (antes: assinar na emissão em Documentos × depois no Prescritor).
  async function assinarDocumentoHistorico(
    documento: DocumentoEmitidoPaciente,
  ) {
    try {
      setProcessandoId(documento.id);
      setErro("");
      const configuracao = await obterConfiguracaoAssinadorWindows();
      const statusAssinador = await verificarAssinadorWindows(configuracao);
      if (
        statusAssinador.status !== "ONLINE" ||
        statusAssinador.assinatura !== "DISPONIVEL"
      ) {
        throw new Error("O Assinador Local não está pronto para realizar a assinatura.");
      }
      const certificados = (await listarCertificadosWindows(configuracao)).filter(
        (certificado) =>
          certificado.situacao === "VALIDO" && certificado.permiteAssinatura,
      );
      if (!certificados.length) {
        throw new Error("Nenhum certificado digital válido foi encontrado no Windows.");
      }
      let certificado = certificados[0];
      if (certificados.length > 1) {
        const escolha = await Swal.fire({
          icon: "info",
          title: "Selecione o certificado",
          input: "select",
          inputOptions: Object.fromEntries(
            certificados.map((item) => [item.thumbprint, item.titular]),
          ),
          inputPlaceholder: "Selecione um certificado",
          showCancelButton: true,
          confirmButtonText: "Continuar",
          cancelButtonText: "Cancelar",
          inputValidator: (valor) =>
            valor ? undefined : "Selecione um certificado.",
        });
        if (!escolha.isConfirmed || !escolha.value) return;
        certificado =
          certificados.find((item) => item.thumbprint === String(escolha.value)) ||
          certificado;
      }
      const conteudoComComprovante = inserirComprovanteDigital(
        documento.conteudoHtml,
        certificado,
        new Date(),
        statusAssinador.padrao || "PAdES Baseline-B",
      );
      const pdfOriginal = await gerarPdfEmMemoria(conteudoComComprovante);
      const assinatura = await assinarPdfNoWindows(
        configuracao,
        pdfOriginal,
        certificado.thumbprint,
        "Documento clínico assinado digitalmente",
      );
      await registrarAssinaturaWindows(
        documento.id,
        pdfOriginal,
        assinatura.pdf,
        "A1_INSTALADO" as Parameters<typeof registrarAssinaturaWindows>[3],
        { ...certificado, ...assinatura.certificado },
      );
      await carregarDados(true);
      await Swal.fire({
        icon: "success",
        title: "Documento assinado",
        text: "O selo Assinado já aparece no histórico; baixe o PDF assinado pelo botão PDF.",
      });
    } catch (erroAssinatura) {
      setErro(obterMensagemErro(erroAssinatura));
    } finally {
      setProcessandoId(null);
    }
  }

  // Histórico único: documentos emitidos + emitidos antigos do
  // Prescritor que porventura não estejam na lista de documentos.
  const documentosHistorico = useMemo<DocumentoEmitidoPaciente[]>(() => {
    const ids = new Set(documentos.map((documento) => documento.id));
    const antigos = prescricoes
      .filter(
        (prescricao) =>
          prescricao.status !== "RASCUNHO" &&
          prescricao.documentoEmitido &&
          !ids.has(prescricao.documentoEmitido.id),
      )
      .map((prescricao) => {
        const emitido = prescricao.documentoEmitido!;
        return {
          id: emitido.id,
          modeloId: null,
          modeloVersao: null,
          tipoDocumentoId: "",
          pacienteId: paciente.id,
          profissionalId: prescricao.profissionalId || null,
          titulo:
            emitido.titulo ||
            prescricao.titulo ||
            ROTULOS_TIPO_CLINICO[prescricao.tipo],
          conteudoHtml: emitido.conteudoHtml,
          dadosSnapshot: null,
          parametros: null,
          status:
            prescricao.status === "ASSINADA"
              ? "ASSINADO"
              : prescricao.status === "CANCELADA"
                ? "CANCELADO"
                : "EMITIDO",
          pdfUrl: emitido.pdfUrl || null,
          nomeArquivo: emitido.nomeArquivo || null,
          hashDocumento: emitido.hashDocumento || null,
          exigeAssinaturaPaciente: false,
          exigeAssinaturaProfissional: true,
          assinadoPacienteEm: null,
          assinadoProfissionalEm: emitido.assinadoProfissionalEm || null,
          emitidoEm: emitido.emitidoEm || prescricao.emitidaEm || null,
          createdAt: emitido.createdAt,
          updatedAt: emitido.updatedAt,
          modelo: null,
          tipoDocumento: {
            id: "",
            nome: ROTULOS_TIPO_CLINICO[prescricao.tipo],
            categoriaDocumento: ROTULOS_TIPO_CLINICO[prescricao.tipo],
          },
          profissional: prescricao.profissional
            ? {
                id: prescricao.profissional.id,
                nome: prescricao.profissional.nome,
                email: prescricao.profissional.email || "",
              }
            : null,
        } satisfies DocumentoEmitidoPaciente;
      });
    return [...documentos, ...antigos].sort(
      (a, b) =>
        new Date(b.emitidoEm || b.createdAt).getTime() -
        new Date(a.emitidoEm || a.createdAt).getTime(),
    );
  }, [documentos, prescricoes, paciente.id]);

  const contadores = contadoresHistorico(documentosHistorico);
  const documentosFiltrados = filtrarHistoricoDocumentos(documentosHistorico, {
    busca: buscaHistorico,
    tipo: filtroTipoHistorico,
    status: filtroStatusHistorico,
  });
  const rascunhosPrescricao = prescricoes.filter(
    (prescricao) => prescricao.status === "RASCUNHO",
  );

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
          <span>Prontuário documental</span>

          <h2>Documentos do paciente</h2>

          <p>
            Única tela de emissão: receita, fórmula, exames, atestado,
            termos, contratos, declaração de comparecimento e
            consentimento, usando os dados de{" "}
            <strong>{paciente.nome || "Paciente sem nome"}</strong>.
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
              <h3>Emitir novo documento</h3>

              <p>
                Escolha o modelo: documento clínico abre o editor
                estruturado; os demais usam o texto do modelo. Os dados
                do paciente serão preenchidos automaticamente.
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
                      {rotuloModeloComArea(modelo.nome, modelo.areaSistema)}
                      {modelo.tipoDocumento?.nome
                        ? ` — ${modelo.tipoDocumento.nome}`
                        : ""}{" "}
                      (versão {modelo.versaoAtual})
                    </option>
                  ),
                )}
              </select>
              {modelos.length === 0 && !carregando && (
                <small>
                  Nenhum modelo ativo disponível nesta área. Crie ou
                  ative um modelo em Modelos de Documentos e clique em
                  Atualizar.
                </small>
              )}
              {modeloSelecionado && (
                <small>
                  Área do modelo: {seloAreaModelo(modeloSelecionado.areaSistema)}
                  {tipoClinicoSelecionado
                    ? ` · ${ROTULOS_TIPO_CLINICO[tipoClinicoSelecionado]} (editor estruturado)`
                    : ""}
                </small>
              )}
            </label>

            <label>
              <span>
                {tipoClinicoSelecionado
                  ? "Profissional prescritor *"
                  : "Profissional responsável"}
              </span>
              <select
                value={profissionalId}
                onChange={(evento) => setProfissionalId(evento.target.value)}
                onFocus={() => void carregarProfissionais()}
                onMouseDown={() => void carregarProfissionais()}
              >
                <option value="">
                  Selecione o profissional responsável
                </option>
                {profissionais.map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                    {profissional.semLogin ? " (sem login)" : ""}
                    {!prescritorComRegistroCompleto(profissional)
                      ? " — registro incompleto"
                      : ""}
                  </option>
                ))}
              </select>
              {tipoClinicoSelecionado && !profissionalId && (
                <small>
                  Obrigatório: selecione o prescritor com conselho e
                  número de registro completos.
                </small>
              )}
              {tipoClinicoSelecionado &&
                profissionalId &&
                !prescritorValido && (
                  <small>
                    Prescritor sem conselho e/ou número de registro
                    completos: complete o cadastro antes de emitir.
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

          {semModeloClinico && (
            <section className="documentos-paciente__alertas" role="alert">
              <header>
                <FiAlertTriangle />
                <strong>Modelos clínicos padrão não carregaram</strong>
              </header>
              <p>
                Receita, fórmula, exames e atestado continuam disponíveis
                pelo editor estruturado abaixo. Confira os modelos em
                Modelos de Documentos e clique em Atualizar.
              </p>
              <div className="documentos-paciente__contadores">
                {(Object.keys(ROTULOS_TIPO_CLINICO) as TipoClinicoDocumento[]).map(
                  (tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      className="documentos-paciente__secundario"
                      aria-pressed={tipoClinicoFallback === tipo}
                      onClick={() => {
                        setModeloId("");
                        setTipoClinicoFallback(tipo);
                        setRascunhoEmEdicao(null);
                        setMensagemSucessoDocumentos("");
                      }}
                    >
                      {ROTULOS_TIPO_CLINICO[tipo]}
                    </button>
                  ),
                )}
              </div>
            </section>
          )}

          {tipoClinicoSelecionado && alertasClinicos.length > 0 && (
            <section
              className="documentos-paciente__alertas"
              role="alert"
              aria-label="Alertas clínicos da anamnese"
            >
              <header>
                <FiAlertTriangle />
                <strong>Alertas da anamnese ({alertasClinicos.length})</strong>
              </header>
              <ul>
                {alertasClinicos.map((alerta) => (
                  <li key={alerta}>{alerta}</li>
                ))}
              </ul>
            </section>
          )}

          {usaEditorEstruturadoServidor && tipoClinicoSelecionado && (
            <section className="documentos-paciente__editor-estruturado">
              {/* Chave estável por tipo (varredura 14): salvar o
                  rascunho não remonta o editor nem limpa o
                  formulário; quem repovoa é prescricaoInicial. */}
              {tipoClinicoSelecionado === "RECEITA" ? (
                <EditorReceitaOdontologica
                  profissionalPrescritorId={profissionalId}
                  aoAlterar={setDadosEditorEstruturado}
                  key={chaveEditorEstruturado}
                  pacienteId={paciente.id}
                  prescricaoInicial={rascunhoEmEdicao}
                  aoCancelarEdicao={() => {
                    setRascunhoEmEdicao(null);
                    setMensagemSucessoDocumentos("");
                  }}
                  aoSalvar={aoSalvarRascunhoEstruturado}
                />
              ) : tipoClinicoSelecionado === "FORMULA" ? (
                <EditorFormulaOdontologica
                  profissionalPrescritorId={profissionalId}
                  aoAlterar={setDadosEditorEstruturado}
                  key={chaveEditorEstruturado}
                  pacienteId={paciente.id}
                  prescricaoInicial={rascunhoEmEdicao}
                  aoCancelarEdicao={() => {
                    setRascunhoEmEdicao(null);
                    setMensagemSucessoDocumentos("");
                  }}
                  aoSalvar={aoSalvarRascunhoEstruturado}
                />
              ) : tipoClinicoSelecionado === "EXAME_CIRURGIA" ? (
                <EditorExamesCirurgiasOdontologicos
                  profissionalPrescritorId={profissionalId}
                  aoAlterar={setDadosEditorEstruturado}
                  key={chaveEditorEstruturado}
                  pacienteId={paciente.id}
                  prescricaoInicial={rascunhoEmEdicao}
                  aoCancelarEdicao={() => {
                    setRascunhoEmEdicao(null);
                    setMensagemSucessoDocumentos("");
                  }}
                  aoSalvar={aoSalvarRascunhoEstruturado}
                />
              ) : (
                <EditorAtestadoOdontologico
                  aoAlterar={setDadosEditorEstruturado}
                  key={chaveEditorEstruturado}
                  pacienteId={paciente.id}
                  profissionalPrescritorId={profissionalId}
                  prescricaoInicial={rascunhoEmEdicao}
                  aoCancelarEdicao={() => {
                    setRascunhoEmEdicao(null);
                    setMensagemSucessoDocumentos("");
                  }}
                  aoSalvar={aoSalvarRascunhoEstruturado}
                />
              )}
              <MensagemAcao sucesso={mensagemSucessoDocumentos} />
              <p className="documentos-paciente__nota-estruturado">
                Confira a prévia abaixo: ela mostra o conteúdo real do
                modelo escolhido, igual ao PDF. Emita direto nos botões
                abaixo ou salve como rascunho no editor para emitir depois.
              </p>
            </section>
          )}

          {!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "RECEITA" && (
            <section className="documentos-paciente__adicionais documentos-paciente__estruturado">
              <header>
                <h4>Medicamentos da receita</h4>
                <p>
                  Busque no catálogo (dipirona, paracetamol, amoxicilina…)
                  ou digite em texto livre. Um item por medicamento, com
                  posologia.
                </p>
              </header>
              <label>
                <span>Buscar no catálogo de medicamentos</span>
                <input
                  type="search"
                  value={buscaMedicamentoHarmonizacao}
                  onChange={(evento) =>
                    setBuscaMedicamentoHarmonizacao(evento.target.value)
                  }
                  placeholder="Ex.: dipirona"
                />
              </label>
              {buscandoMedicamentoHarmonizacao && <p>Buscando no catálogo…</p>}
              {medicamentosHarmonizacao.length > 0 && (
                <div className="documentos-paciente__contadores">
                  {medicamentosHarmonizacao.map((medicamento) => (
                    <button
                      key={medicamento.id}
                      type="button"
                      className="documentos-paciente__secundario"
                      onClick={() =>
                        aplicarMedicamentoHarmonizacao(medicamento)
                      }
                    >
                      {medicamento.nome}
                      {medicamento.apresentacao
                        ? ` — ${medicamento.apresentacao}`
                        : ""}
                    </button>
                  ))}
                </div>
              )}
              {buscaMedicamentoHarmonizacao.trim().length >= 2 &&
                !buscandoMedicamentoHarmonizacao &&
                medicamentosHarmonizacao.length === 0 && (
                  <p>
                    Nenhum medicamento do catálogo para essa busca — digite
                    em texto livre no item abaixo.
                  </p>
                )}
              {itensReceita.map((item, indice) => (
                <div key={indice} className="documentos-paciente__item-estruturado">
                  <label>
                    <span>Medicamento *</span>
                    <input
                      value={item.nome}
                      onChange={(evento) =>
                        sincronizarItensReceita(
                          itensReceita.map((atual, i) =>
                            i === indice
                              ? { ...atual, nome: evento.target.value }
                              : atual,
                          ),
                        )
                      }
                      placeholder="Nome, apresentação e concentração"
                    />
                  </label>
                  <label>
                    <span>Quantidade</span>
                    <input
                      value={item.quantidade || ""}
                      onChange={(evento) =>
                        sincronizarItensReceita(
                          itensReceita.map((atual, i) =>
                            i === indice
                              ? { ...atual, quantidade: evento.target.value }
                              : atual,
                          ),
                        )
                      }
                      placeholder="Ex.: 1 caixa"
                    />
                  </label>
                  <label>
                    <span>Posologia *</span>
                    <input
                      value={item.posologia}
                      onChange={(evento) =>
                        sincronizarItensReceita(
                          itensReceita.map((atual, i) =>
                            i === indice
                              ? { ...atual, posologia: evento.target.value }
                              : atual,
                          ),
                        )
                      }
                      placeholder="Ex.: 1 comprimido de 8/8h por 5 dias"
                    />
                  </label>
                  {itensReceita.length > 1 && (
                    <button
                      type="button"
                      className="documentos-paciente__secundario"
                      onClick={() =>
                        sincronizarItensReceita(
                          itensReceita.filter((_, i) => i !== indice),
                        )
                      }
                    >
                      <FiTrash2 /> Remover item
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="documentos-paciente__secundario"
                onClick={() =>
                  sincronizarItensReceita([
                    ...itensReceita,
                    { nome: "", posologia: "", quantidade: "" },
                  ])
                }
              >
                <FiPlus /> Adicionar medicamento
              </button>
            </section>
          )}

          {!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "EXAME_CIRURGIA" && (
            <section className="documentos-paciente__adicionais documentos-paciente__estruturado">
              <header>
                <h4>Exames solicitados</h4>
                <p>Um item por exame, com instruções quando houver.</p>
              </header>
              {itensExame.map((item, indice) => (
                <div key={indice} className="documentos-paciente__item-estruturado">
                  <label>
                    <span>Exame *</span>
                    <input
                      value={item.nome}
                      onChange={(evento) =>
                        sincronizarItensExame(
                          itensExame.map((atual, i) =>
                            i === indice
                              ? { ...atual, nome: evento.target.value }
                              : atual,
                          ),
                        )
                      }
                      placeholder="Nome do exame"
                    />
                  </label>
                  <label>
                    <span>Instruções</span>
                    <input
                      value={item.instrucoes || ""}
                      onChange={(evento) =>
                        sincronizarItensExame(
                          itensExame.map((atual, i) =>
                            i === indice
                              ? { ...atual, instrucoes: evento.target.value }
                              : atual,
                          ),
                        )
                      }
                      placeholder="Jejum, preparo, urgência..."
                    />
                  </label>
                  {itensExame.length > 1 && (
                    <button
                      type="button"
                      className="documentos-paciente__secundario"
                      onClick={() =>
                        sincronizarItensExame(
                          itensExame.filter((_, i) => i !== indice),
                        )
                      }
                    >
                      <FiTrash2 /> Remover item
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="documentos-paciente__secundario"
                onClick={() =>
                  sincronizarItensExame([...itensExame, { nome: "", instrucoes: "" }])
                }
              >
                <FiPlus /> Adicionar exame
              </button>
            </section>
          )}

          {!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "ATESTADO" && (
            <section className="documentos-paciente__adicionais documentos-paciente__estruturado">
              <header>
                <h4>Dados do atestado</h4>
                <p>Finalidade, período e texto entram no modelo selecionado.</p>
              </header>
              <div>
                <label>
                  <span>Finalidade *</span>
                  <select
                    value={camposAdicionais["atestado.finalidade"] || ""}
                    onChange={(evento) =>
                      setCamposAdicionais((atuais) => ({
                        ...atuais,
                        "atestado.finalidade": evento.target.value,
                      }))
                    }
                  >
                    <option value="">Selecione a finalidade</option>
                    {FINALIDADES_ATESTADO.map((finalidade) => (
                      <option key={finalidade} value={finalidade}>
                        {finalidade}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Período/afastamento</span>
                  <input
                    value={camposAdicionais["atestado.periodo"] || ""}
                    onChange={(evento) =>
                      setCamposAdicionais((atuais) => ({
                        ...atuais,
                        "atestado.periodo": evento.target.value,
                      }))
                    }
                    placeholder="Ex.: 3 dias a partir de hoje (opcional)"
                  />
                </label>
                <label>
                  <span>Texto do atestado *</span>
                  <textarea
                    value={camposAdicionais["atestado.texto"] || ""}
                    onChange={(evento) =>
                      setCamposAdicionais((atuais) => ({
                        ...atuais,
                        "atestado.texto": evento.target.value,
                      }))
                    }
                    placeholder="Texto clínico do atestado"
                  />
                </label>
              </div>
            </section>
          )}

          {!usaEditorEstruturadoServidor && tipoClinicoSelecionado === "FORMULA" && (
            <section className="documentos-paciente__adicionais documentos-paciente__estruturado">
              <header>
                <h4>Composição da fórmula</h4>
                <p>Composição, modo de uso e observações no mesmo campo do modelo.</p>
              </header>
              <div>
                <label>
                  <span>Composição *</span>
                  <textarea
                    value={camposAdicionais["formula.composicao"] || ""}
                    onChange={(evento) =>
                      setCamposAdicionais((atuais) => ({
                        ...atuais,
                        "formula.composicao": evento.target.value,
                      }))
                    }
                    placeholder="Componentes, concentrações, modo de uso e observações"
                  />
                </label>
              </div>
            </section>
          )}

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
                      : "Confira o conteúdo: é o mesmo texto do PDF. Você pode emitir sem assinatura ou assinar com o certificado."}
                  </p>
                  {variaveisFaltantes.length > 0 && !assinaturaPendente && (
                    <p role="alert">
                      Falta para emitir:{" "}
                      {variaveisFaltantes
                        .map(rotuloVariavelDocumento)
                        .join(", ")}
                      .
                    </p>
                  )}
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

          {!usaEditorEstruturadoServidor && (
            <MensagemAcao sucesso={mensagemSucessoDocumentos} />
          )}
          <footer className="documentos-paciente__acoes-emissao-assinada">
            {!usaEditorEstruturadoServidor && (
              <button
                type="button"
                className="documentos-paciente__secundario"
                disabled={!modeloSelecionado || Boolean(assinaturaPendente)}
                onClick={salvarRascunhoLocal}
              >
                <FiSave />{" "}
                {rascunhoLocalEmEdicaoId ? "Atualizar rascunho" : "Salvar rascunho"}
              </button>
            )}
            <button
              type="button"
              className="documentos-paciente__emitir-sem-assinatura"
              disabled={
                emitindoSemAssinatura ||
                assinandoDocumento ||
                emitindo ||
                (!modeloSelecionado && !usaEditorEstruturadoServidor) ||
                Boolean(erroModeloClinico) ||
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
                (!modeloSelecionado && !usaEditorEstruturadoServidor) ||
                Boolean(erroModeloClinico) ||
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

      {(rascunhosPrescricao.length > 0 || rascunhosLocais.length > 0) && (
        <section className="documentos-paciente__historico documentos-paciente__rascunhos">
          <header>
            <FiEdit3 />
            <div>
              <h3>
                Rascunhos ({rascunhosPrescricao.length + rascunhosLocais.length})
              </h3>
              <p>
                Rascunho não é documento emitido: abra, edite, emita ou
                exclua. Rascunhos antigos continuam legíveis aqui até zerar.
              </p>
            </div>
          </header>
          <div className="documentos-paciente__lista">
            {rascunhosPrescricao.map((prescricao) => (
              <article key={prescricao.id}>
                <header>
                  <div>
                    <FiFileText />
                    <span className="documentos-paciente__status rascunho">
                      Rascunho
                      {!prescricao.profissionalId &&
                      !prescricao.profissional &&
                      !profissionalId
                        ? " incompleto — sem prescritor"
                        : ""}
                    </span>
                  </div>
                  <strong>{ROTULOS_TIPO_CLINICO[prescricao.tipo]}</strong>
                </header>
                <h4>
                  {prescricao.titulo || ROTULOS_TIPO_CLINICO[prescricao.tipo]}
                </h4>
                <dl>
                  <div>
                    <dt>Itens</dt>
                    <dd>{prescricao.itens.length}</dd>
                  </div>
                  <div>
                    <dt>Prescritor</dt>
                    <dd>
                      {prescricao.profissional?.nome ||
                        profissionais.find(
                          (item) => item.id === profissionalId,
                        )?.nome ||
                        "Não selecionado"}
                    </dd>
                  </div>
                  <div>
                    <dt>Atualizado</dt>
                    <dd>{formatarDataHora(prescricao.updatedAt)}</dd>
                  </div>
                </dl>
                <footer>
                  <button
                    type="button"
                    className="visualizar"
                    onClick={() => abrirRascunhoPrescricao(prescricao)}
                  >
                    <FiEdit3 /> Abrir e editar
                  </button>
                  <button
                    type="button"
                    className="baixar"
                    disabled={processandoRascunhoId === prescricao.id}
                    onClick={() => void emitirRascunhoPrescricao(prescricao)}
                  >
                    <FiSend />
                    {processandoRascunhoId === prescricao.id
                      ? "Emitindo..."
                      : "Emitir"}
                  </button>
                  <button
                    type="button"
                    className="cancelar"
                    disabled={processandoRascunhoId === prescricao.id}
                    onClick={() => void excluirRascunhoPrescricao(prescricao)}
                  >
                    <FiTrash2 /> Excluir
                  </button>
                </footer>
              </article>
            ))}
            {rascunhosLocais.map((rascunho) => (
              <article key={rascunho.id}>
                <header>
                  <div>
                    <FiFileText />
                    <span className="documentos-paciente__status rascunho">
                      Rascunho neste aparelho
                    </span>
                  </div>
                </header>
                <h4>{rascunho.titulo}</h4>
                <dl>
                  <div>
                    <dt>Modelo</dt>
                    <dd>{rascunho.modeloNome}</dd>
                  </div>
                  <div>
                    <dt>Atualizado</dt>
                    <dd>{formatarDataHora(rascunho.atualizadoEm)}</dd>
                  </div>
                </dl>
                <footer>
                  <button
                    type="button"
                    className="visualizar"
                    onClick={() => reabrirRascunhoLocal(rascunho)}
                  >
                    <FiEdit3 /> Reabrir e emitir
                  </button>
                  <button
                    type="button"
                    className="cancelar"
                    onClick={() => excluirRascunhoLocal(rascunho.id)}
                  >
                    <FiTrash2 /> Excluir
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="documentos-paciente__historico">
        <header>
          <FiFileText />
          <div>
            <h3>Histórico único de documentos</h3>
            <p>
              Emitidos e assinados de todos os tipos, inclusive os antigos
              do Prescritor. Cada emissão preserva conteúdo e versão.
            </p>
          </div>
        </header>

        <div className="documentos-paciente__contadores" aria-label="Contadores do histórico">
          <span>Total: {contadores.total}</span>
          <span>Emitidos: {contadores.porStatus.EMITIDO || 0}</span>
          <span>Assinados: {contadores.porStatus.ASSINADO || 0}</span>
          <span>Cancelados: {contadores.porStatus.CANCELADO || 0}</span>
          <span>
            Rascunhos: {rascunhosPrescricao.length + rascunhosLocais.length}
          </span>
        </div>

        <div className="documentos-paciente__filtros-historico">
          <label>
            <span>Buscar</span>
            <span className="documentos-paciente__busca">
              <FiSearch />
              <input
                type="search"
                value={buscaHistorico}
                onChange={(evento) => setBuscaHistorico(evento.target.value)}
                placeholder="Título, tipo, modelo ou profissional"
              />
            </span>
          </label>
          <label>
            <span>Tipo</span>
            <select
              value={filtroTipoHistorico}
              onChange={(evento) => setFiltroTipoHistorico(evento.target.value)}
            >
              <option value="">Todos os tipos</option>
              {Object.entries(contadores.porTipo)
                .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
                .map(([tipo, quantidade]) => (
                  <option key={tipo} value={tipo}>
                    {tipo} ({quantidade})
                  </option>
                ))}
            </select>
          </label>
          <label>
            <span>Status</span>
            <select
              value={filtroStatusHistorico}
              onChange={(evento) => setFiltroStatusHistorico(evento.target.value)}
            >
              <option value="">Todos os status</option>
              <option value="EMITIDO">Emitido</option>
              <option value="ASSINADO">Assinado</option>
              <option value="CANCELADO">Cancelado</option>
            </select>
          </label>
        </div>

        {carregando ? (
          <div className="documentos-paciente__vazio">
            <FiLoader className="documentos-paciente__girando" />
            Carregando documentos...
          </div>
        ) : documentosHistorico.length === 0 ? (
          <div className="documentos-paciente__vazio">
            Nenhum documento emitido para este paciente.
          </div>
        ) : documentosFiltrados.length === 0 ? (
          <div className="documentos-paciente__vazio">
            Nenhum documento encontrado para a busca/filtro atual.
          </div>
        ) : (
          <div className="documentos-paciente__lista">
            {documentosFiltrados.map((documento) => (
              <article
                key={documento.id}
                className={documento.status === "CANCELADO" ? "cancelado" : ""}
              >
                <header>
                  <div>
                    <FiFileText />
                    <span
                      className={`documentos-paciente__status ${classeStatusDocumento(documento.status)}`}
                    >
                      {rotuloStatusDocumento(documento.status)}
                    </span>
                  </div>
                  <strong>{`Versão ${documento.modeloVersao || 1}`}</strong>
                </header>

                <h4>{documento.titulo}</h4>

                <dl>
                  <div>
                    <dt>Tipo</dt>
                    <dd>{documento.tipoDocumento.nome}</dd>
                  </div>
                  <div>
                    <dt>Modelo</dt>
                    <dd>{nomeModeloHistorico(documento, modelos)}</dd>
                  </div>
                  <div>
                    <dt>Profissional</dt>
                    <dd>{nomeProfissionalHistorico(documento, prescricoes)}</dd>
                  </div>
                  <div>
                    <dt>Emissão</dt>
                    <dd>
                      {formatarDataHora(documento.emitidoEm || documento.createdAt)}
                    </dd>
                  </div>
                </dl>

                <footer>
                  <button
                    type="button"
                    className="visualizar"
                    onClick={() => {
                      try {
                        abrirVisualizacao(documento.titulo, documento.conteudoHtml);
                      } catch (erroVisualizacao) {
                        setErro(obterMensagemErro(erroVisualizacao));
                      }
                    }}
                  >
                    <FiEye /> Visualizar
                  </button>

                  <button
                    type="button"
                    className="baixar"
                    disabled={processandoId === documento.id}
                    onClick={() => void baixarDocumento(documento)}
                  >
                    <FiDownload /> PDF
                  </button>

                  {podeEmitir &&
                    documento.status !== "ASSINADO" &&
                    documento.status !== "CANCELADO" && (
                      <button
                        type="button"
                        className="visualizar"
                        disabled={processandoId === documento.id}
                        onClick={() => void assinarDocumentoHistorico(documento)}
                      >
                        <FiShieldAssinatura /> Assinar
                      </button>
                    )}

                  {podeCancelar && documento.status !== "CANCELADO" && (
                    <button
                      type="button"
                      className="cancelar"
                      disabled={processandoId === documento.id}
                      onClick={() => void cancelarDocumento(documento)}
                    >
                      <FiSlash /> Cancelar
                    </button>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>
</section>
  );
}

export default DocumentosPaciente;
