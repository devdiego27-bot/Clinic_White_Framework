import {
  createHash,
} from "node:crypto";

import prisma from "../lib/prisma-multiarea.js";

import recibosConfig from "../config/recibos.js";

import {
  NOME_SISTEMA_GENERICO,
  normalizarNomeSistemaExibicao,
} from "../utils/nome-sistema.js";

import {
  garantirEstruturaRecibo,
} from "./seed-documentos-recibo.js";

const PROFISSOES_ASSINANTES =
  new Set([
    "DENTISTA",
    "BIOMEDICO",
    "HARMONIZADOR",
  ]);

function criarErro(
  mensagem,
  statusCode = 400,
  codigo = null,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  erro.codigo =
    codigo;

  return erro;
}

function escaparHtml(
  valor,
) {
  return String(
    valor ?? "",
  )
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
    );
}

function formatarMoeda(
  valor,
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
    Number(
      valor,
    ),
  );
}

function formatarData(
  valor,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",

      timeZone:
        "America/Sao_Paulo",
    },
  ).format(
    new Date(
      valor,
    ),
  );
}

function formatarCpf(
  valor,
) {
  const digitos =
    String(
      valor || "",
    )
      .replace(
        /\D/g,
        "",
      );

  if (
    digitos.length !==
    11
  ) {
    return String(
      valor || "",
    );
  }

  return digitos.replace(
    /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
    "$1.$2.$3-$4",
  );
}

const UNIDADES = [
  "",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
];

const DEZ_A_DEZENOVE = [
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];

const DEZENAS = [
  "",
  "",
  "vinte",
  "trinta",
  "quarenta",
  "cinquenta",
  "sessenta",
  "setenta",
  "oitenta",
  "noventa",
];

const CENTENAS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

function ate999PorExtenso(
  numero,
) {
  if (
    numero === 0
  ) {
    return "";
  }

  if (
    numero === 100
  ) {
    return "cem";
  }

  const partes = [];

  const centena =
    Math.floor(
      numero / 100,
    );

  let resto =
    numero % 100;

  if (
    centena > 0
  ) {
    partes.push(
      CENTENAS[
        centena
      ],
    );
  }

  if (
    resto >= 10 &&
    resto <= 19
  ) {
    partes.push(
      DEZ_A_DEZENOVE[
        resto - 10
      ],
    );

    resto = 0;
  } else {
    const dezena =
      Math.floor(
        resto / 10,
      );

    const unidade =
      resto % 10;

    if (
      dezena > 0
    ) {
      partes.push(
        DEZENAS[
          dezena
        ],
      );
    }

    if (
      unidade > 0
    ) {
      partes.push(
        UNIDADES[
          unidade
        ],
      );
    }
  }

  return partes.join(
    " e ",
  );
}

function inteiroPorExtenso(
  numero,
) {
  if (
    numero === 0
  ) {
    return "zero";
  }

  const partes = [];

  const bilhoes =
    Math.floor(
      numero /
        1_000_000_000,
    );

  numero %=
    1_000_000_000;

  const milhoes =
    Math.floor(
      numero /
        1_000_000,
    );

  numero %=
    1_000_000;

  const milhares =
    Math.floor(
      numero /
        1_000,
    );

  const resto =
    numero %
    1_000;

  if (
    bilhoes > 0
  ) {
    partes.push(
      bilhoes === 1
        ? "um bilhão"
        : `${ate999PorExtenso(
            bilhoes,
          )} bilhões`,
    );
  }

  if (
    milhoes > 0
  ) {
    partes.push(
      milhoes === 1
        ? "um milhão"
        : `${ate999PorExtenso(
            milhoes,
          )} milhões`,
    );
  }

  if (
    milhares > 0
  ) {
    partes.push(
      milhares === 1
        ? "mil"
        : `${ate999PorExtenso(
            milhares,
          )} mil`,
    );
  }

  if (
    resto > 0
  ) {
    partes.push(
      ate999PorExtenso(
        resto,
      ),
    );
  }

  return partes.join(
    " e ",
  );
}

function valorPorExtenso(
  valor,
) {
  const centavosTotais =
    Math.round(
      Number(
        valor,
      ) * 100,
    );

  const reais =
    Math.floor(
      centavosTotais /
        100,
    );

  const centavos =
    centavosTotais %
    100;

  const partes = [];

  if (
    reais > 0
  ) {
    partes.push(
      `${inteiroPorExtenso(
        reais,
      )} ${
        reais === 1
          ? "real"
          : "reais"
      }`,
    );
  }

  if (
    centavos > 0
  ) {
    partes.push(
      `${inteiroPorExtenso(
        centavos,
      )} ${
        centavos === 1
          ? "centavo"
          : "centavos"
      }`,
    );
  }

  if (
    partes.length === 0
  ) {
    return "zero reais";
  }

  return partes.join(
    " e ",
  );
}

function nomeFormaPagamento(
  forma,
) {
  const nomes = {
    DINHEIRO:
      "Dinheiro",

    PIX:
      "Pix",

    CARTAO_CREDITO:
      "Cartão de crédito",

    CARTAO_DEBITO:
      "Cartão de débito",

    BOLETO:
      "Boleto",

    TRANSFERENCIA:
      "Transferência",

    CHEQUE:
      "Cheque",

    MISTO:
      "Misto",

    OUTRO:
      "Outro",
  };

  return (
    nomes[
      forma
    ] ||
    forma
  );
}

function registroProfissional(
  profissional,
) {
  return [
    profissional
      .conselhoProfissional,

    profissional
      .numeroRegistroProfissional,

    profissional
      .ufRegistroProfissional,
  ]
    .filter(
      Boolean,
    )
    .join(
      " ",
    );
}

function normalizarReferenteARecibo(
  valor,
) {
  return String(
    valor || "",
  )
    .trim()
    .replace(
      /^referente\s+a\s*:?\s*/i,
      "",
    )
    .replace(
      /\s+\.$/,
      ".",
    )
    .trim();
}

function montarHtmlRecibo({
  recibo,
  profissional,
  nomeOrganizacao,
}) {
  const paciente =
    recibo.paciente;

  const cpf =
    paciente?.cpf
      ? formatarCpf(
          paciente.cpf,
        )
      : null;

  const registro =
    registroProfissional(
      profissional,
    );

  const valor =
    formatarMoeda(
      recibo.valor,
    );

  const extenso =
    valorPorExtenso(
      recibo.valor,
    );

  const dataPagamento =
    formatarData(
      recibo.dataPagamento,
    );

  const dataEmissao =
    formatarData(
      recibo.emitidoEm ||
        new Date(),
    );

  const local =
    [
      recibosConfig
        .cidade,

      recibosConfig
        .uf,
    ]
      .filter(
        Boolean,
      )
      .join(
        " - ",
      );

  return `
<section style="
  width:100%;
  box-sizing:border-box;
  color:#292724;
  font-family:Arial,Helvetica,sans-serif;
">
  <header style="
    border-bottom:1px solid #d5c39a;
    padding-bottom:18px;
    margin-bottom:28px;
  ">
    <div style="
      font-size:11px;
      text-transform:uppercase;
      letter-spacing:.16em;
      color:#9a8355;
      margin-bottom:6px;
    ">
      ${escaparHtml(
        nomeOrganizacao,
      )}
    </div>

    <h1 style="
      margin:0;
      font-size:26px;
      font-weight:600;
      color:#25221f;
    ">
      RECIBO
    </h1>

    <div style="
      margin-top:6px;
      font-size:11px;
      color:#71695f;
    ">
      ${escaparHtml(
        recibo.numero,
      )}
    </div>
  </header>

  <div style="
    margin-bottom:26px;
    font-size:13px;
    line-height:1.7;
  ">
    <p style="margin:0 0 14px 0;">
      Recebemos de
      <strong>
        ${escaparHtml(
          paciente?.nome ||
            "Paciente",
        )}
      </strong>
      ${
        cpf
          ? `, CPF ${escaparHtml(
              cpf,
            )}`
          : ""
      },
      a importância de
      <strong>
        ${escaparHtml(
          valor,
        )}
      </strong>
      (${escaparHtml(
        extenso,
      )}).
    </p>

    <p style="margin:0 0 14px 0;">
      Referente a:
      <strong>
        ${escaparHtml(
          normalizarReferenteARecibo(
            recibo.referenteA,
          ),
        )}
      </strong>.
    </p>
  </div>

  <table style="
    width:100%;
    border-collapse:collapse;
    margin-bottom:30px;
    font-size:12px;
  ">
    <tbody>
      <tr>
        <td style="
          width:34%;
          padding:10px 12px;
          border:1px solid #e2ddd4;
          background:#faf8f4;
          color:#746d63;
        ">
          Valor
        </td>

        <td style="
          padding:10px 12px;
          border:1px solid #e2ddd4;
          font-weight:600;
        ">
          ${escaparHtml(
            valor,
          )}
        </td>
      </tr>

      <tr>
        <td style="
          padding:10px 12px;
          border:1px solid #e2ddd4;
          background:#faf8f4;
          color:#746d63;
        ">
          Forma de pagamento
        </td>

        <td style="
          padding:10px 12px;
          border:1px solid #e2ddd4;
        ">
          ${escaparHtml(
            nomeFormaPagamento(
              recibo
                .formaPagamento,
            ),
          )}
        </td>
      </tr>

      <tr>
        <td style="
          padding:10px 12px;
          border:1px solid #e2ddd4;
          background:#faf8f4;
          color:#746d63;
        ">
          Data do pagamento
        </td>

        <td style="
          padding:10px 12px;
          border:1px solid #e2ddd4;
        ">
          ${escaparHtml(
            dataPagamento,
          )}
        </td>
      </tr>
    </tbody>
  </table>

  ${
    recibo.observacoes
      ? `
  <div style="
    margin-bottom:30px;
    padding:12px 14px;
    background:#faf8f4;
    border-left:3px solid #c6a96b;
    font-size:11px;
    line-height:1.6;
  ">
    <strong>Observações:</strong>
    ${escaparHtml(
      recibo.observacoes,
    )}
  </div>
`
      : ""
  }

  <div style="
    margin-top:42px;
    text-align:right;
    font-size:12px;
  ">
    ${escaparHtml(
      local,
    )},
    ${escaparHtml(
      dataEmissao,
    )}.
  </div>

  <div
    data-recibo-assinatura-profissional="true"
    style="
      width:320px;
      margin:64px auto 0;
      text-align:center;
    "
  >
    <div style="
      border-top:1px solid #5e5851;
      padding-top:8px;
      font-size:12px;
      font-weight:600;
    ">
      ${escaparHtml(
        profissional.nome,
      )}
    </div>

    <div style="
      margin-top:3px;
      font-size:10px;
      color:#6f685f;
    ">
      ${escaparHtml(
        registro,
      )}
    </div>
  </div>

  <footer style="
    margin-top:70px;
    border-top:1px solid #e5dfd5;
    padding-top:10px;
    font-size:9px;
    color:#8b8378;
    text-align:center;
  ">
    Emitido por ${escaparHtml(
      nomeOrganizacao,
    )} •
    ${escaparHtml(
      recibo.numero,
    )}
    • Este documento é um recibo de pagamento e não é NFS-e.
  </footer>
</section>
`;
}

async function buscarProfissional(
  profissionalId,
  area,
) {
  const profissional =
    await prisma.usuario.findFirst({
      where: {
        id:
          profissionalId,

        ativo:
          true,

        OR: [
          {
            areaInicial:
              area,
          },

          {
            areasPermitidas: {
              has:
                area,
            },
          },
        ],
      },

      select: {
        id:
          true,

        nome:
          true,

        email:
          true,

        perfil:
          true,

        profissao:
          true,

        conselhoProfissional:
          true,

        numeroRegistroProfissional:
          true,

        ufRegistroProfissional:
          true,

        especialidadeProfissional:
          true,

        areaInicial:
          true,

        areasPermitidas:
          true,
      },
    });

  if (
    !profissional
  ) {
    throw criarErro(
      "Profissional não encontrado ou sem acesso ao ambiente clínico ativo.",
      404,
      "PROFISSIONAL_RECIBO_NAO_ENCONTRADO",
    );
  }

  if (
    !PROFISSOES_ASSINANTES
      .has(
        profissional
          .profissao,
      )
  ) {
    throw criarErro(
      "O usuário selecionado não possui profissão habilitada para assinar o recibo.",
      422,
      "PROFISSAO_RECIBO_INVALIDA",
    );
  }

  if (
    !profissional
      .conselhoProfissional ||
    !profissional
      .numeroRegistroProfissional ||
    !profissional
      .ufRegistroProfissional
  ) {
    throw criarErro(
      "O profissional selecionado não possui registro profissional completo.",
      422,
      "REGISTRO_PROFISSIONAL_INCOMPLETO",
    );
  }

  return profissional;
}

export async function listarProfissionaisRecibo(
  area,
) {
  const usuarios =
    await prisma.usuario.findMany({
      where: {
        ativo:
          true,

        profissao: {
          in: [
            "DENTISTA",
            "BIOMEDICO",
            "HARMONIZADOR",
          ],
        },

        conselhoProfissional: {
          not:
            null,
        },

        numeroRegistroProfissional: {
          not:
            null,
        },

        ufRegistroProfissional: {
          not:
            null,
        },

        OR: [
          {
            areaInicial:
              area,
          },

          {
            areasPermitidas: {
              has:
                area,
            },
          },
        ],
      },

      select: {
        id:
          true,

        nome:
          true,

        profissao:
          true,

        conselhoProfissional:
          true,

        numeroRegistroProfissional:
          true,

        ufRegistroProfissional:
          true,

        especialidadeProfissional:
          true,
      },

      orderBy: {
        nome:
          "asc",
      },
    });

  return usuarios;
}

export async function prepararDocumentoRecibo({
  reciboId,
  profissionalId,
  area,
  nomeClinica,
}) {
  const recibo =
    await prisma.reciboPagamento.findFirst({
      where: {
        id:
          reciboId,

        areaSistema:
          area,
      },

      include: {
        paciente: {
          select: {
            id:
              true,

            nome:
              true,

            cpf:
              true,
          },
        },

        documentoEmitido: {
          include: {
            profissional: {
              select: {
                id:
                  true,

                nome:
                  true,

                conselhoProfissional:
                  true,

                numeroRegistroProfissional:
                  true,

                ufRegistroProfissional:
                  true,
              },
            },
          },
        },
      },
    });

  if (
    !recibo
  ) {
    throw criarErro(
      "Recibo não encontrado.",
      404,
      "RECIBO_NAO_ENCONTRADO",
    );
  }

  if (
    recibo.status ===
    "RASCUNHO"
  ) {
    throw criarErro(
      "O recibo precisa ser emitido antes de gerar o documento.",
      409,
      "RECIBO_NAO_EMITIDO",
    );
  }

  if (
    recibo.status ===
    "CANCELADO"
  ) {
    throw criarErro(
      "Recibo cancelado não pode gerar um novo documento.",
      409,
      "RECIBO_CANCELADO",
    );
  }

  if (
    !recibo.numero
  ) {
    throw criarErro(
      "O recibo emitido não possui número.",
      409,
      "RECIBO_SEM_NUMERO",
    );
  }

  if (
    recibo.documentoEmitido
  ) {
    if (
      recibo
        .documentoEmitido
        .profissionalId &&
      recibo
        .documentoEmitido
        .profissionalId !==
        profissionalId
    ) {
      throw criarErro(
        "Este recibo já foi preparado para outro profissional.",
        409,
        "RECIBO_PROFISSIONAL_DIVERGENTE",
      );
    }

    return {
      recibo,
      documento:
        recibo.documentoEmitido,

      criado:
        false,
    };
  }

  const profissional =
    await buscarProfissional(
      profissionalId,
      area,
    );

  // Garante tipo + modelo padrão do recibo antes de procurar:
  // clínicas provisionadas sem esse seed falhavam aqui com 422
  // TIPO_RECIBO_NAO_CONFIGURADO e o PDF do recibo não gerava.
  // Só a área ativa: o cliente multi-área força a área da requisição
  // em modeloDocumento; a outra área é garantida na primeira emissão
  // dela (e as duas, no provisionamento).
  await garantirEstruturaRecibo(
    prisma,
    [
      area,
    ],
  );

  const tipoDocumento =
    await prisma.tipoDocumento.findFirst({
      where: {
        codigo:
          "RECIBO_PAGAMENTO",

        ativo:
          true,

        deletedAt:
          null,
      },

      select: {
        id:
          true,

        codigo:
          true,

        nome:
          true,

        exigeAssinatura:
          true,

        assinaturaProfissional:
          true,
      },
    });

  if (
    !tipoDocumento
  ) {
    throw criarErro(
      "Tipo documental RECIBO_PAGAMENTO não está configurado.",
      422,
      "TIPO_RECIBO_NAO_CONFIGURADO",
    );
  }

  // Nome da clínica no recibo: o nome configurado da clínica tem
  // prioridade; sem ele, vale o nome de organização dos recibos (env)
  // ou o genérico neutro — nunca a marca antiga do produto.
  const nomeOrganizacao = (() => {
    const doContexto =
      normalizarNomeSistemaExibicao(
        nomeClinica,
      );

    if (
      doContexto !==
      NOME_SISTEMA_GENERICO
    ) {
      return doContexto;
    }

    return normalizarNomeSistemaExibicao(
      recibosConfig.organizacao,
    );
  })();

  const conteudoHtml =
    montarHtmlRecibo({
      recibo,
      profissional,
      nomeOrganizacao,
    });

  const hashConteudo =
    createHash(
      "sha256",
    )
      .update(
        conteudoHtml,
        "utf8",
      )
      .digest(
        "hex",
      );

  const nomeArquivo =
    `${recibo.numero}.pdf`;

  const resultado =
    await prisma.$transaction(
      async (
        transaction,
      ) => {
        const documento =
          await transaction
            .documentoEmitido
            .create({
              data: {
                areaSistema:
                  area,

                tipoDocumentoId:
                  tipoDocumento.id,

                pacienteId:
                  recibo.pacienteId,

                profissionalId:
                  profissional.id,

                titulo:
                  `Recibo de Pagamento - ${recibo.numero}`,

                conteudoHtml,

                dadosSnapshot: {
                  origem:
                    "RECIBO_PAGAMENTO",

                  recibo: {
                    id:
                      recibo.id,

                    numero:
                      recibo.numero,

                    tipo:
                      recibo.tipo,

                    valor:
                      Number(
                        recibo.valor,
                      ),

                    valorPorExtenso:
                      valorPorExtenso(
                        recibo.valor,
                      ),

                    dataPagamento:
                      recibo
                        .dataPagamento
                        .toISOString(),

                    formaPagamento:
                      recibo
                        .formaPagamento,

                    referenteA:
                      recibo
                        .referenteA,

                    observacoes:
                      recibo
                        .observacoes,
                  },

                  paciente: {
                    id:
                      recibo
                        .paciente
                        .id,

                    nome:
                      recibo
                        .paciente
                        .nome,

                    cpf:
                      recibo
                        .paciente
                        .cpf,
                  },

                  profissional,

                  organizacao: {
                    nome:
                      nomeOrganizacao,

                    cidade:
                      recibosConfig
                        .cidade,

                    uf:
                      recibosConfig
                        .uf,
                  },
                },

                parametros: {
                  origem:
                    "RECIBO_PAGAMENTO",

                  reciboId:
                    recibo.id,

                  numeroRecibo:
                    recibo.numero,
                },

                status:
                  "EMITIDO",

                nomeArquivo,

                hashDocumento:
                  hashConteudo,

                exigeAssinaturaPaciente:
                  false,

                exigeAssinaturaProfissional:
                  true,

                emitidoEm:
                  recibo.emitidoEm ||
                  new Date(),
              },

              include: {
                profissional: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    conselhoProfissional:
                      true,

                    numeroRegistroProfissional:
                      true,

                    ufRegistroProfissional:
                      true,
                  },
                },
              },
            });

        const reciboAtualizado =
          await transaction
            .reciboPagamento
            .update({
              where: {
                id:
                  recibo.id,
              },

              data: {
                documentoEmitidoId:
                  documento.id,
              },
            });

        return {
          documento,
          reciboAtualizado,
        };
      },
    );

  return {
    recibo: {
      ...recibo,

      documentoEmitidoId:
        resultado
          .documento
          .id,

      documentoEmitido:
        resultado
          .documento,
    },

    documento:
      resultado.documento,

    criado:
      true,
  };
}
