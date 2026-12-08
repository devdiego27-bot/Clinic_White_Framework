import type {
  PlanoTratamentoOdontologico,
  ValorMonetario,
} from "../../../types/plano-tratamento-odontologico";

import {
  gerarPdfDocumento,
} from "../DocumentosPaciente/gerar-pdf-documento";

interface GerarPdfPlanoTratamentoOdontologicoParametros {
  plano:
    PlanoTratamentoOdontologico;

  nomeClinica?:
    string;

  subtituloClinica?:
    string;
}

const nomesStatusPlano:
  Record<
    PlanoTratamentoOdontologico["status"],
    string
  > = {
    RASCUNHO:
      "Rascunho",

    EM_ANALISE:
      "Em análise",

    APROVADO:
      "Aprovado",

    EM_EXECUCAO:
      "Em execução",

    CONCLUIDO:
      "Concluído",

    RECUSADO:
      "Recusado",

    CANCELADO:
      "Cancelado",
  };

const nomesStatusItem:
  Record<
    PlanoTratamentoOdontologico["itens"][number]["status"],
    string
  > = {
    PLANEJADO:
      "Planejado",

    AUTORIZADO:
      "Autorizado",

    AGENDADO:
      "Agendado",

    EM_ANDAMENTO:
      "Em andamento",

    CONCLUIDO:
      "Concluído",

    CANCELADO:
      "Cancelado",
  };

const nomesPrioridade:
  Record<
    PlanoTratamentoOdontologico["itens"][number]["prioridade"],
    string
  > = {
    BAIXA:
      "Baixa",

    NORMAL:
      "Normal",

    ALTA:
      "Alta",

    URGENTE:
      "Urgente",
  };

const nomesMetodoAceite = {
  CONFIRMACAO_PRESENCIAL:
    "Confirmação presencial",

  ASSINATURA_MANUAL:
    "Assinatura manual",

  ACEITE_DIGITAL:
    "Aceite digital",
};

function texto(
  valor:
    unknown,

  padrao =
    "Não informado",
) {
  if (
    valor ===
      null ||
    valor ===
      undefined
  ) {
    return padrao;
  }

  const resultado =
    String(
      valor,
    ).trim();

  return resultado ||
    padrao;
}

function escaparHtml(
  valor:
    unknown,
) {
  return texto(
    valor,
    "",
  )
    .replaceAll(
      "&",
      "&amp;",
    )
    .replaceAll(
      "<",
      "&lt;",
    )
    .replaceAll(
      ">",
      "&gt;",
    )
    .replaceAll(
      '"',
      "&quot;",
    )
    .replaceAll(
      "'",
      "&#039;",
    );
}

function numero(
  valor:
    ValorMonetario,
) {
  const resultado =
    Number(
      valor ??
      0,
    );

  return Number.isFinite(
    resultado,
  )
    ? resultado
    : 0;
}

function formatarMoeda(
  valor:
    ValorMonetario,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style:
        "currency",

      currency:
        "BRL",
    },
  ).format(
    numero(
      valor,
    ),
  );
}

function formatarQuantidade(
  valor:
    ValorMonetario,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      minimumFractionDigits:
        0,

      maximumFractionDigits:
        2,
    },
  ).format(
    numero(
      valor,
    ),
  );
}

function formatarData(
  valor:
    string |
    null,
) {
  if (!valor) {
    return "Não informada";
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return texto(
      valor,
    );
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function formatarDataHora(
  valor:
    string |
    null,
) {
  if (!valor) {
    return "Não informada";
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return texto(
      valor,
    );
  }

  return data.toLocaleString(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  );
}

function nomeSeguro(
  valor:
    string,
) {
  return valor
    .normalize(
      "NFD",
    )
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
      /^[-_]+|[-_]+$/g,
      "",
    )
    .toLowerCase();
}

function montarLocalizacaoItem(
  item:
    PlanoTratamentoOdontologico["itens"][number],
) {
  const partes:
    string[] = [];

  if (
    item.denteNumero
  ) {
    partes.push(
      "Dente " +
      item.denteNumero,
    );
  }

  if (
    item.faceDentaria
  ) {
    partes.push(
      "Face " +
      item.faceDentaria,
    );
  }

  if (
    item.odontograma
  ) {
    partes.push(
      item.odontograma.titulo ||
      "Odontograma " +
      item.odontograma.versao,
    );
  }

  return partes.length >
    0
    ? partes.join(
        " • ",
      )
    : "Sem localização odontológica vinculada";
}

function montarLinhasProcedimentos(
  plano:
    PlanoTratamentoOdontologico,
) {
  if (
    plano.itens.length ===
      0
  ) {
    return (
      '<tr>' +
      '<td colspan="8" class="vazio">' +
      "Nenhum procedimento cadastrado." +
      "</td>" +
      "</tr>"
    );
  }

  return plano.itens
    .map(
      (
        item,
        indice,
      ) => (
        "<tr>" +
        "<td>" +
        String(
          indice +
          1,
        ) +
        "</td>" +
        "<td>" +
        "<strong>" +
        escaparHtml(
          item.procedimentoNome,
        ) +
        "</strong>" +
        (
          item.descricao
            ? (
                '<small class="descricao-item">' +
                escaparHtml(
                  item.descricao,
                ) +
                "</small>"
              )
            : ""
        ) +
        "</td>" +
        "<td>" +
        escaparHtml(
          montarLocalizacaoItem(
            item,
          ),
        ) +
        "</td>" +
        "<td>" +
        escaparHtml(
          nomesPrioridade[
            item.prioridade
          ],
        ) +
        "</td>" +
        "<td>" +
        escaparHtml(
          nomesStatusItem[
            item.status
          ],
        ) +
        "</td>" +
        '<td class="numero">' +
        escaparHtml(
          formatarQuantidade(
            item.quantidade,
          ),
        ) +
        "</td>" +
        '<td class="numero">' +
        escaparHtml(
          formatarMoeda(
            item.valorUnitario,
          ),
        ) +
        "</td>" +
        '<td class="numero total-item">' +
        escaparHtml(
          formatarMoeda(
            item.valorTotal,
          ),
        ) +
        "</td>" +
        "</tr>"
      ),
    )
    .join(
      "",
    );
}

function montarHtmlPlanoTratamentoOdontologico({
  plano,
  nomeClinica =
    "Marcella Caetano",
  subtituloClinica =
    "Odontologia e Estética",
}: GerarPdfPlanoTratamentoOdontologicoParametros) {
  const paciente =
    plano.prontuario
      .paciente;

  const profissional =
    plano.profissionalResponsavel;

  const aceiteRegistrado =
    Boolean(
      plano.aceitePacienteEm,
    );

  const metodoAceite =
    plano.aceitePacienteMetodo
      ? nomesMetodoAceite[
          plano.aceitePacienteMetodo
        ]
      : "Não informado";

  const linhasProcedimentos =
    montarLinhasProcedimentos(
      plano,
    );

  return (
    '<article class="documento-plano">' +
    "<style>" +
    "*{" +
    "box-sizing:border-box;" +
    "}" +
    ".documento-plano{" +
    "width:794px;" +
    "min-height:1123px;" +
    "padding:42px 46px;" +
    "background:#ffffff;" +
    "color:#303631;" +
    "font-family:Arial,Helvetica,sans-serif;" +
    "font-size:12px;" +
    "line-height:1.45;" +
    "}" +
    ".cabecalho{" +
    "display:flex;" +
    "justify-content:space-between;" +
    "align-items:flex-start;" +
    "gap:24px;" +
    "padding-bottom:20px;" +
    "border-bottom:2px solid #c6a96b;" +
    "}" +
    ".marca h1{" +
    "margin:0;" +
    "color:#3f4d45;" +
    "font-size:24px;" +
    "}" +
    ".marca p{" +
    "margin:4px 0 0;" +
    "color:#7b746a;" +
    "font-size:12px;" +
    "}" +
    ".tipo-documento{" +
    "text-align:right;" +
    "}" +
    ".tipo-documento strong{" +
    "display:block;" +
    "color:#9b7d40;" +
    "font-size:15px;" +
    "text-transform:uppercase;" +
    "}" +
    ".tipo-documento span{" +
    "display:block;" +
    "margin-top:5px;" +
    "color:#6f7a72;" +
    "}" +
    ".secao{" +
    "margin-top:22px;" +
    "}" +
    ".secao h2{" +
    "margin:0 0 11px;" +
    "padding-bottom:7px;" +
    "border-bottom:1px solid #ded8ca;" +
    "color:#3f4d45;" +
    "font-size:14px;" +
    "text-transform:uppercase;" +
    "letter-spacing:.05em;" +
    "}" +
    ".grade{" +
    "display:grid;" +
    "grid-template-columns:repeat(2,minmax(0,1fr));" +
    "gap:10px 20px;" +
    "}" +
    ".campo{" +
    "padding:9px 11px;" +
    "border:1px solid #ebe6da;" +
    "border-radius:7px;" +
    "background:#fbfaf7;" +
    "}" +
    ".campo span{" +
    "display:block;" +
    "margin-bottom:3px;" +
    "color:#7b746a;" +
    "font-size:9px;" +
    "font-weight:700;" +
    "text-transform:uppercase;" +
    "}" +
    ".campo strong{" +
    "display:block;" +
    "color:#303631;" +
    "font-size:12px;" +
    "overflow-wrap:anywhere;" +
    "}" +
    ".texto{" +
    "margin:0;" +
    "padding:12px 14px;" +
    "border:1px solid #ebe6da;" +
    "border-radius:7px;" +
    "background:#fbfaf7;" +
    "white-space:pre-wrap;" +
    "}" +
    "table{" +
    "width:100%;" +
    "border-collapse:collapse;" +
    "font-size:10px;" +
    "}" +
    "thead{" +
    "display:table-header-group;" +
    "}" +
    "tr{" +
    "page-break-inside:avoid;" +
    "}" +
    "th{" +
    "padding:8px 6px;" +
    "background:#3f4d45;" +
    "color:#ffffff;" +
    "text-align:left;" +
    "font-size:9px;" +
    "text-transform:uppercase;" +
    "}" +
    "td{" +
    "padding:8px 6px;" +
    "border-bottom:1px solid #e7e2d7;" +
    "vertical-align:top;" +
    "}" +
    ".numero{" +
    "text-align:right;" +
    "white-space:nowrap;" +
    "}" +
    ".total-item{" +
    "font-weight:700;" +
    "}" +
    ".descricao-item{" +
    "display:block;" +
    "margin-top:3px;" +
    "color:#6f7a72;" +
    "}" +
    ".vazio{" +
    "padding:18px;" +
    "text-align:center;" +
    "color:#7b746a;" +
    "}" +
    ".financeiro{" +
    "display:grid;" +
    "grid-template-columns:repeat(3,minmax(0,1fr));" +
    "gap:10px;" +
    "margin-top:14px;" +
    "}" +
    ".financeiro div{" +
    "padding:12px;" +
    "border:1px solid #ded8ca;" +
    "border-radius:8px;" +
    "text-align:right;" +
    "}" +
    ".financeiro span{" +
    "display:block;" +
    "color:#7b746a;" +
    "font-size:9px;" +
    "text-transform:uppercase;" +
    "}" +
    ".financeiro strong{" +
    "display:block;" +
    "margin-top:4px;" +
    "color:#3f4d45;" +
    "font-size:15px;" +
    "}" +
    ".financeiro .total{" +
    "border-color:#c6a96b;" +
    "background:#faf6eb;" +
    "}" +
    ".aceite{" +
    "padding:15px;" +
    "border:1px solid #bfd2c3;" +
    "border-radius:9px;" +
    "background:#f5faf6;" +
    "}" +
    ".aceite h3{" +
    "margin:0 0 9px;" +
    "color:#467053;" +
    "font-size:13px;" +
    "}" +
    ".aceite p{" +
    "margin:0;" +
    "white-space:pre-wrap;" +
    "}" +
    ".hash{" +
    "margin-top:11px;" +
    "padding:10px;" +
    "border:1px dashed #aebcb1;" +
    "border-radius:7px;" +
    "background:#ffffff;" +
    "overflow-wrap:anywhere;" +
    "font-family:monospace;" +
    "font-size:9px;" +
    "}" +
    ".assinaturas{" +
    "display:grid;" +
    "grid-template-columns:repeat(2,minmax(0,1fr));" +
    "gap:42px;" +
    "margin-top:50px;" +
    "}" +
    ".assinatura{" +
    "padding-top:8px;" +
    "border-top:1px solid #5c645e;" +
    "text-align:center;" +
    "}" +
    ".assinatura strong{" +
    "display:block;" +
    "}" +
    ".assinatura span{" +
    "display:block;" +
    "margin-top:3px;" +
    "color:#7b746a;" +
    "font-size:10px;" +
    "}" +
    ".assinatura--profissional{" +
    "text-align:left;" +
    "}" +
    ".assinatura--profissional>strong{" +
    "font-size:11px;" +
    "text-transform:uppercase;" +
    "}" +
    ".assinatura-digital-visual{" +
    "display:grid;" +
    "gap:1px;" +
    "margin-top:16px;" +
    "text-align:left;" +
    "}" +
    ".assinatura-digital-visual span{" +
    "display:block;" +
    "margin:0;" +
    "color:#303631;" +
    "font-size:9px;" +
    "line-height:1.3;" +
    "}" +
    ".assinatura-digital-visual strong{" +
    "display:block;" +
    "margin:0;" +
    "color:#303631;" +
    "font-size:9px;" +
    "font-weight:700;" +
    "line-height:1.3;" +
    "text-transform:uppercase;" +
    "}" +
    ".rodape{" +
    "margin-top:30px;" +
    "padding-top:12px;" +
    "border-top:1px solid #e0dbcf;" +
    "color:#7b746a;" +
    "font-size:9px;" +
    "text-align:center;" +
    "}" +
    "</style>" +

    '<header class="cabecalho">' +
    '<div class="marca">' +
    "<h1>" +
    escaparHtml(
      nomeClinica,
    ) +
    "</h1>" +
    "<p>" +
    escaparHtml(
      subtituloClinica,
    ) +
    "</p>" +
    "</div>" +
    '<div class="tipo-documento">' +
    "<strong>Plano de tratamento odontológico</strong>" +
    "<span>Status: " +
    escaparHtml(
      nomesStatusPlano[
        plano.status
      ],
    ) +
    "</span>" +
    "</div>" +
    "</header>" +

    '<section class="secao">' +
    "<h2>Identificação</h2>" +
    '<div class="grade">' +
    '<div class="campo"><span>Paciente</span><strong>' +
    escaparHtml(
      paciente.nome,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>CPF</span><strong>' +
    escaparHtml(
      paciente.cpf,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Telefone</span><strong>' +
    escaparHtml(
      paciente.telefone ||
      paciente.whatsapp,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Profissional responsável</span><strong>' +
    escaparHtml(
      profissional
        ?.nome,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Profissão</span><strong>' +
    escaparHtml(
      profissional
        ?.profissao,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Data do plano</span><strong>' +
    escaparHtml(
      formatarData(
        plano.dataPlano,
      ),
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Validade</span><strong>' +
    escaparHtml(
      formatarData(
        plano.validadeAte,
      ),
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Aprovação</span><strong>' +
    escaparHtml(
      formatarDataHora(
        plano.aprovadoEm,
      ),
    ) +
    "</strong></div>" +
    "</div>" +
    "</section>" +

    '<section class="secao">' +
    "<h2>" +
    escaparHtml(
      plano.titulo ||
      "Plano de tratamento odontológico",
    ) +
    "</h2>" +
    (
      plano.objetivoClinico
        ? (
            '<p class="texto"><strong>Objetivo clínico:</strong><br>' +
            escaparHtml(
              plano.objetivoClinico,
            ) +
            "</p>"
          )
        : ""
    ) +
    (
      plano.descricao
        ? (
            '<p class="texto" style="margin-top:10px"><strong>Descrição:</strong><br>' +
            escaparHtml(
              plano.descricao,
            ) +
            "</p>"
          )
        : ""
    ) +
    "</section>" +

    '<section class="secao">' +
    "<h2>Procedimentos planejados</h2>" +
    "<table>" +
    "<thead>" +
    "<tr>" +
    "<th>#</th>" +
    "<th>Procedimento</th>" +
    "<th>Localização</th>" +
    "<th>Prioridade</th>" +
    "<th>Status</th>" +
    '<th class="numero">Qtd.</th>' +
    '<th class="numero">Valor unit.</th>' +
    '<th class="numero">Total</th>' +
    "</tr>" +
    "</thead>" +
    "<tbody>" +
    linhasProcedimentos +
    "</tbody>" +
    "</table>" +
    '<div class="financeiro">' +
    "<div><span>Desconto geral</span><strong>" +
    escaparHtml(
      formatarMoeda(
        plano.desconto,
      ),
    ) +
    "</strong></div>" +
    "<div><span>Acréscimo geral</span><strong>" +
    escaparHtml(
      formatarMoeda(
        plano.acrescimo,
      ),
    ) +
    "</strong></div>" +
    '<div class="total"><span>Valor total</span><strong>' +
    escaparHtml(
      formatarMoeda(
        plano.valorTotal,
      ),
    ) +
    "</strong></div>" +
    "</div>" +
    "</section>" +

    (
      plano.observacoes
        ? (
            '<section class="secao">' +
            "<h2>Observações</h2>" +
            '<p class="texto">' +
            escaparHtml(
              plano.observacoes,
            ) +
            "</p>" +
            "</section>"
          )
        : ""
    ) +

    '<section class="secao">' +
    "<h2>Aceite e consentimento</h2>" +
    '<div class="aceite">' +
    "<h3>" +
    (
      aceiteRegistrado
        ? "Aceite do paciente registrado"
        : "Aceite do paciente ainda não registrado"
    ) +
    "</h3>" +
    "<p>" +
    escaparHtml(
      plano.aceitePacienteDeclaracao ||
      "Declaro que recebi as informações sobre o plano de tratamento odontológico, incluindo os procedimentos, valores, etapas, benefícios, limitações e alternativas.",
    ) +
    "</p>" +
    '<div class="grade" style="margin-top:12px">' +
    '<div class="campo"><span>Nome</span><strong>' +
    escaparHtml(
      plano.aceitePacienteNome ||
      paciente.nome,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Documento</span><strong>' +
    escaparHtml(
      plano.aceitePacienteDocumento ||
      paciente.cpf,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Método</span><strong>' +
    escaparHtml(
      metodoAceite,
    ) +
    "</strong></div>" +
    '<div class="campo"><span>Data e hora</span><strong>' +
    escaparHtml(
      formatarDataHora(
        plano.aceitePacienteEm,
      ),
    ) +
    "</strong></div>" +
    "</div>" +
    (
      plano.hashDocumento
        ? (
            '<div class="hash"><strong>Hash SHA-256:</strong><br>' +
            escaparHtml(
              plano.hashDocumento,
            ) +
            "</div>"
          )
        : ""
    ) +
    "</div>" +
    "</section>" +

    '<div class="assinaturas">' +
    '<div class="assinatura">' +
    "<strong>" +
    escaparHtml(
      plano.aceitePacienteNome ||
      paciente.nome,
    ) +
    "</strong>" +
    "<span>Paciente ou responsável</span>" +
    "</div>" +
    '<div class="assinatura assinatura--profissional">' +
    "<strong>PROFISSIONAL: " +
    escaparHtml(
      profissional
        ?.nome,
    ) +
    "</strong>" +
    (
      plano.assinadoProfissionalEm ||
      plano.certificadoTitular
        ? (
            '<div class="assinatura-digital-visual">' +
            "<span>Assinado de forma digital por</span>" +
            "<strong>" +
            escaparHtml(
              plano.certificadoTitular ||
              profissional
                ?.nome,
            ) +
            "</strong>" +
            "<span>Emissor: " +
            escaparHtml(
              plano.certificadoEmissor,
            ) +
            "</span>" +
            "<span>Data: " +
            escaparHtml(
              formatarDataHora(
                plano.assinadoProfissionalEm,
              ),
            ) +
            "</span>" +
            "<span>" +
            escaparHtml(
              texto(
                plano.assinaturaPadrao,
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
            ) +
            "</span>" +
            "</div>"
          )
        : (
            "<span>Profissional responsável</span>"
          )
    ) +
    "</div>" +
    "</div>" +

    '<footer class="rodape">' +
    "Documento gerado pelo MarcellaERP em " +
    escaparHtml(
      new Date()
        .toLocaleString(
          "pt-BR",
        ),
    ) +
    (
      plano.certificadoTitular
        ? (
            " • Certificado digital: " +
            escaparHtml(
              plano.certificadoTitular,
            )
          )
        : ""
    ) +
    "</footer>" +
    "</article>"
  );
}

function criarElementoPdf(
  html:
    string,
) {
  const hospedeiro =
    document.createElement(
      "div",
    );

  hospedeiro.setAttribute(
    "aria-hidden",
    "true",
  );

  hospedeiro.style.position =
    "fixed";

  hospedeiro.style.left =
    "-100000px";

  hospedeiro.style.top =
    "0";

  hospedeiro.style.width =
    "794px";

  hospedeiro.style.pointerEvents =
    "none";

  hospedeiro.style.zIndex =
    "-1";

  const pagina =
    document.createElement(
      "div",
    );

  pagina.innerHTML =
    html;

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

export function criarNomeArquivoPlanoTratamentoOdontologico(
  plano:
    PlanoTratamentoOdontologico,

  sufixo =
    "plano-tratamento",
) {
  const paciente =
    texto(
      plano.prontuario
        .paciente
        .nome,
      "paciente",
    );

  const data =
    texto(
      plano.dataPlano,
      new Date()
        .toISOString(),
    ).slice(
      0,
      10,
    );

  return (
    nomeSeguro(
      [
        sufixo,
        paciente,
        data,
        plano.status.toLowerCase(),
      ].join(
        "-",
      ),
    ) +
    ".pdf"
  );
}

export function baixarBlobPlanoTratamentoOdontologico(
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

  link.href =
    url;

  link.download =
    nomeArquivo;

  document.body.appendChild(
    link,
  );

  link.click();
  link.remove();

  window.setTimeout(
    () => {
      URL.revokeObjectURL(
        url,
      );
    },
    1500,
  );
}

export async function gerarPdfPlanoTratamentoOdontologico(
  parametros:
    GerarPdfPlanoTratamentoOdontologicoParametros,
) {
  const html =
    montarHtmlPlanoTratamentoOdontologico(
      parametros,
    );

  const {
    hospedeiro,
    pagina,
  } =
    criarElementoPdf(
      html,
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