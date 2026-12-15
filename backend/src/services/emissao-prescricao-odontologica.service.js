import { montarRegistroProfissional } from "../utils/registro-profissional.js";
import {
  createHash,
  randomUUID,
} from "node:crypto";

import prisma
  from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

import {
  montarHtmlDocumentoPrescritor,
  obterConfiguracaoEmissaoPrescritor,
  validarRascunhoParaEmissao,
} from "./documentos-prescritor-odontologico.service.js";

import {
  normalizarNomeSistemaExibicao,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";
const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const incluirPrescricaoEmitida = {
  paciente: {
    select: {
      id:
        true,

      nome:
        true,

      cpf:
        true,

      dataNascimento:
        true,

      telefone:
        true,

      whatsapp:
        true,
    },
  },

  profissional: {
    select: {
      id:
        true,

      nome:
        true,

      email:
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
  },

  itens: {
    orderBy: [
      {
        ordem:
          "asc",
      },

      {
        createdAt:
          "asc",
      },
    ],
  },

  documentoEmitido: {
    select: {
      id:
        true,

      titulo:
        true,

      conteudoHtml:
        true,

      status:
        true,

      pdfUrl:
        true,

      nomeArquivo:
        true,

      hashDocumento:
        true,

      assinadoProfissionalEm:
        true,

      modeloId:
        true,

      modeloVersao:
        true,

      modelo: {
        select: { id: true, nome: true },
      },

      dadosSnapshot:
        true,

      emitidoEm:
        true,

      createdAt:
        true,

      updatedAt:
        true,
    },
  },
};

function criarErro(
  mensagem,
  statusCode = 400,
  codigo =
    "ERRO_EMISSAO_PRESCRICAO_ODONTOLOGICA",
  detalhes = undefined,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  erro.codigo =
    codigo;

  erro.detalhes =
    detalhes;

  return erro;
}

function garantirAreaOdontologia() {
  const areaAtiva =
    obterAreaAtivaContexto();

  if (
    areaAtiva !==
    AREA_ODONTOLOGIA
  ) {
    throw criarErro(
      "A emissão de prescrições está disponível somente no ambiente Odontologia.",
      403,
      "AREA_ODONTOLOGIA_OBRIGATORIA",
    );
  }
}

function texto(
  valor,
  padrao = "",
) {
  const resultado =
    String(
      valor ??
      "",
    ).trim();

  return resultado ||
    padrao;
}

function objetoSeguro(
  valor,
) {
  if (
    valor &&
    typeof valor ===
      "object" &&
    !Array.isArray(
      valor,
    )
  ) {
    return {
      ...valor,
    };
  }

  return {};
}

function escaparHtml(
  valor,
) {
  return String(
    valor ??
    "",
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
    )
    .replace(
      /\r?\n/g,
      "<br>",
    );
}

function formatarData(
  valor,
) {
  const data =
    valor instanceof Date
      ? valor
      : new Date(
          valor,
        );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "Data não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone:
        "America/Sao_Paulo",

      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",
    },
  ).format(
    data,
  );
}


function montarHtmlItem(
  item,
  indice,
) {
  const detalhes =
    [
      texto(
        item.principioAtivo,
      )
        ? `Princípio ativo: ${escaparHtml(
            item.principioAtivo,
          )}`
        : "",

      texto(
        item.concentracao,
      )
        ? `Concentração: ${escaparHtml(
            item.concentracao,
          )}`
        : "",

      texto(
        item.formaFarmaceutica,
      )
        ? `Forma: ${escaparHtml(
            item.formaFarmaceutica,
          )}`
        : "",

      texto(
        item.apresentacao,
      )
        ? `Apresentação: ${escaparHtml(
            item.apresentacao,
          )}`
        : "",
    ]
      .filter(
        Boolean,
      )
      .join(
        " • ",
      );

  const quantidade =
    [
      texto(
        item.quantidade,
      ),
      texto(
        item.unidade,
      ),
    ]
      .filter(
        Boolean,
      )
      .join(
        " ",
      );

  const tratamento =
    [
      texto(
        item.viaAdministracao,
      )
        ? `Via: ${escaparHtml(
            item.viaAdministracao,
          )}`
        : "",

      texto(
        item.frequencia,
      )
        ? `Frequência: ${escaparHtml(
            item.frequencia,
          )}`
        : "",

      texto(
        item.duracao,
      )
        ? `Duração: ${escaparHtml(
            item.duracao,
          )}`
        : "",

      quantidade
        ? `Quantidade: ${escaparHtml(
            quantidade,
          )}`
        : "",
    ]
      .filter(
        Boolean,
      )
      .join(
        " • ",
      );

  return `
    <section style="margin-top:18px;padding:16px 18px;border:1px solid #d7dce2;border-radius:10px;page-break-inside:avoid;">
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <strong style="display:inline-flex;min-width:28px;height:28px;align-items:center;justify-content:center;border-radius:50%;background:#1f2937;color:#ffffff;">
          ${indice + 1}
        </strong>

        <div style="flex:1;">
          <h2 style="margin:0;font-size:17px;color:#111827;">
            ${escaparHtml(
              item.nome,
            )}
          </h2>

          ${
            detalhes
              ? `
                <p style="margin:6px 0 0;color:#4b5563;font-size:12px;">
                  ${detalhes}
                </p>
              `
              : ""
          }
        </div>
      </div>

      <div style="margin-top:14px;padding:12px 14px;border-left:4px solid #b99a60;background:#faf8f4;">
        <strong style="display:block;margin-bottom:4px;">
          Posologia
        </strong>

        <span>
          ${escaparHtml(
            item.posologia,
          )}
        </span>
      </div>

      ${
        tratamento
          ? `
            <p style="margin:12px 0 0;color:#374151;">
              ${tratamento}
            </p>
          `
          : ""
      }

      ${
        texto(
          item.instrucoes,
        )
          ? `
            <p style="margin:10px 0 0;">
              <strong>Orientações:</strong>
              ${escaparHtml(
                item.instrucoes,
              )}
            </p>
          `
          : ""
      }

      ${
        texto(
          item.observacoes,
        )
          ? `
            <p style="margin:8px 0 0;color:#4b5563;">
              <strong>Observações:</strong>
              ${escaparHtml(
                item.observacoes,
              )}
            </p>
          `
          : ""
      }
    </section>
  `;
}

function montarHtmlReceita({
  prescricao,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  const identidade =
    identidadeClinica ||
    resolverIdentidadeClinica({
      configuracaoClinica: { nomeSistema: nomeClinica },
      areaSistema: AREA_ODONTOLOGIA,
    });
  const itensHtml =
    prescricao.itens
      .map(
        montarHtmlItem,
      )
      .join(
        "",
      );

  return `
    <article style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;font-size:14px;line-height:1.55;">
      <header style="padding-bottom:16px;border-bottom:2px solid #b99a60;text-align:center;">
        <h1 style="margin:0;font-size:22px;color:#111827;">
          ${escaparHtml(identidade.nome)}
        </h1>

        <p style="margin:5px 0 0;color:#4b5563;">
          ${escaparHtml(identidade.subtituloArea || "Odontologia")}
        </p>
        ${
          identidade.linhaContato
            ? `<p style="margin:3px 0 0;color:#4b5563;font-size:12px;">${escaparHtml(identidade.linhaContato)}</p>`
            : ""
        }
      </header>

      <section style="margin-top:24px;text-align:center;">
        <h2 style="margin:0;font-size:21px;letter-spacing:.06em;text-transform:uppercase;">
          Receita Odontológica
        </h2>
      </section>

      <section style="margin-top:22px;padding:15px 17px;border:1px solid #d7dce2;border-radius:10px;background:#fafafa;">
        <p style="margin:0;">
          <strong>Paciente:</strong>
          ${escaparHtml(
            prescricao
              .paciente
              .nome,
          )}
        </p>

        <p style="margin:6px 0 0;">
          <strong>CPF:</strong>
          ${escaparHtml(
            texto(
              prescricao
                .paciente
                .cpf,
              "Não informado",
            ),
          )}
        </p>

        <p style="margin:6px 0 0;">
          <strong>Data de emissão:</strong>
          ${escaparHtml(
            formatarData(
              emitidaEm,
            ),
          )}
        </p>
      </section>

      <section style="margin-top:24px;">
        <h2 style="margin:0 0 8px;font-size:16px;">
          Medicamentos prescritos
        </h2>

        ${itensHtml}
      </section>

      ${
        texto(
          prescricao.observacoes,
        )
          ? `
            <section style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#f5f5f4;">
              <strong>Observações gerais</strong>

              <p style="margin:7px 0 0;">
                ${escaparHtml(
                  prescricao.observacoes,
                )}
              </p>
            </section>
          `
          : ""
      }

      <section style="margin-top:58px;text-align:center;page-break-inside:avoid;">
        <div style="width:320px;max-width:100%;margin:0 auto;border-top:1px solid #374151;"></div>

        <strong style="display:block;margin-top:8px;">
          ${escaparHtml(
            profissional.nome,
          )}
        </strong>

        <span style="display:block;margin-top:3px;color:#4b5563;">
          ${escaparHtml(
            montarRegistroProfissional(
              profissional,
            ),
          )}
        </span>
      </section>

      <footer style="margin-top:38px;padding-top:12px;border-top:1px solid #d7dce2;color:#6b7280;font-size:10px;text-align:center;">

        <br>

      </footer>
    </article>
  `;
}

function possuiRegistroProfissional(
  profissional,
) {
  return Boolean(
    texto(
      profissional
        ?.conselhoProfissional,
    ) &&
    texto(
      profissional
        ?.numeroRegistroProfissional,
    ),
  );
}

const selecionarProfissional = {
  id:
    true,

  nome:
    true,

  email:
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
};

async function buscarDentistaPrescritorPorId(
  profissionalId,
) {
  const id =
    texto(
      profissionalId,
    );

  if (!id) {
    return null;
  }

  const profissional =
    await prisma
      .usuario
      .findFirst({
        where: {
          id,

          ativo:
            true,

          profissao:
            "DENTISTA",

          OR: [
            { areasPermitidas: { has: AREA_ODONTOLOGIA } },
            { areasPermitidas: { isEmpty: true } },
          ],
        },

        select:
          selecionarProfissional,
      });

  if (
    !profissional ||
    !possuiRegistroProfissional(
      profissional,
    )
  ) {
    return null;
  }

  return profissional;
}

async function obterProfissional({
  usuario,
  profissionalIdPreferido,
}) {
  // Varredura 9: emissão exige prescritor explicitamente escolhido
  // (ou gravado no rascunho). Logado e "único dentista com registro"
  // não são mais padrão silencioso.
  void usuario;
  const idPreferido = texto(profissionalIdPreferido);
  if (idPreferido) {
    const profissional = await buscarDentistaPrescritorPorId(idPreferido);
    if (profissional) return profissional;
    throw criarErro(
      "O profissional prescritor selecionado não é um dentista ativo da Odontologia com conselho e número de registro completos. Complete o cadastro em Usuários ou escolha outro profissional.",
      422,
      "PROFISSIONAL_PRESCRITOR_INVALIDO",
    );
  }

  const candidatos =
    await prisma
      .usuario
      .findMany({
        where: {
          ativo:
            true,

          profissao:
            "DENTISTA",

          OR: [
            { areasPermitidas: { has: AREA_ODONTOLOGIA } },
            { areasPermitidas: { isEmpty: true } },
          ],
        },

        select:
          selecionarProfissional,

        orderBy: {
          nome:
            "asc",
        },
      });

  const registrados =
    candidatos.filter(
      possuiRegistroProfissional,
    );

  if (
    registrados.length ===
    0
  ) {
    throw criarErro(
      "Nenhum dentista ativo com conselho e número de registro profissional foi localizado para emitir o documento odontológico.",
      422,
      "PROFISSIONAL_PRESCRITOR_NAO_CONFIGURADO",
    );
  }

  throw criarErro(
    "Selecione o profissional prescritor antes da emissão.",
    422,
    "SELECAO_PROFISSIONAL_OBRIGATORIA",
    {
      profissionais:
        registrados.map(
          (
            profissional,
          ) => ({
            id:
              profissional.id,

            nome:
              profissional.nome,

            conselhoProfissional:
              profissional
                .conselhoProfissional,

            numeroRegistroProfissional:
              profissional
                .numeroRegistroProfissional,

            ufRegistroProfissional:
              profissional
                .ufRegistroProfissional,
          }),
        ),
    },
  );
}

import {
  garantirEstruturaDocumentoPrescritor,
  garantirEstruturaReceituario,
} from "./seed-documentos-prescritor.js";

// Busca tipo de documento por código na Odontologia (ou Ambas).
// codigo não é único sozinho (@@unique [codigo, areaSistema]):
// findUnique({codigo}) quebrava com erro de validação do Prisma e
// a receita ficava em rascunho (varredura 6). Exportada p/ teste.
export async function buscarTipoDocumentoOdontologico(cliente, codigo) {
  return cliente.tipoDocumento.findFirst({
    where: {
      codigo,
      OR: [{ areaSistema: AREA_ODONTOLOGIA }, { areaSistema: null }],
      deletedAt: null,
    },
    orderBy: [{ areaSistema: "desc" }],
    select: { id: true, nome: true, codigo: true },
  });
}

async function obterEstruturaDocumento() {
  // Garante tipo + modelo do receituário antes de procurar: clínicas
  // provisionadas sem o seed (todas as atuais) falhavam aqui com 422.
  await garantirEstruturaReceituario(prisma);

  const tipoDocumento = await buscarTipoDocumentoOdontologico(
    prisma,
    "RECEITUARIO_ODONTOLOGICO",
  );

  if (!tipoDocumento) {
    throw criarErro(
      "O tipo de documento RECEITUARIO_ODONTOLOGICO não foi localizado.",
      422,
      "TIPO_RECEITUARIO_NAO_CONFIGURADO",
    );
  }

  const modelo =
    await prisma
      .modeloDocumento
      .findFirst({
        where: {
          // Modelo da área ou Ambas (null) — varredura 12.
          OR: [
            { areaSistema: AREA_ODONTOLOGIA },
            { areaSistema: null },
          ],

          tipoDocumentoId:
            tipoDocumento.id,

          ativo:
            true,

          deletedAt:
            null,
        },

        orderBy: [
          {
            versaoAtual:
              "desc",
          },

          {
            updatedAt:
              "desc",
          },
        ],

        select: {
          id:
            true,

          nome:
            true,

          versaoAtual:
            true,

          tipoDocumentoId:
            true,

          parametros:
            true,
        },
      });

  if (!modelo) {
    throw criarErro(
      "O modelo de Receituário Odontológico não foi localizado ou está inativo.",
      422,
      "MODELO_RECEITUARIO_NAO_CONFIGURADO",
    );
  }

  return {
    tipoDocumento,
    modelo,
  };
}

async function obterRascunho(
  pacienteId,
  prescricaoId,
) {
  const prescricao =
    await prisma
      .prescricaoOdontologica
      .findFirst({
        where: {
          areaSistema:
            AREA_ODONTOLOGIA,

          id:
            prescricaoId,

          pacienteId,
        },

        include:
          incluirPrescricaoEmitida,
      });

  if (!prescricao) {
    throw criarErro(
      "Prescrição odontológica não encontrada.",
      404,
      "PRESCRICAO_NAO_ENCONTRADA",
    );
  }

  if (
    prescricao.status !==
    "RASCUNHO"
  ) {
    throw criarErro(
      "Somente prescrições em rascunho podem ser emitidas.",
      409,
      "PRESCRICAO_NAO_EMITIVEL",
      {
        status:
          prescricao.status,
      },
    );
  }

  if (
    prescricao.documentoEmitidoId
  ) {
    throw criarErro(
      "Esta prescrição já possui um documento emitido.",
      409,
      "PRESCRICAO_JA_EMITIDA",
    );
  }

  return prescricao;
}

async function obterEstruturaDocumentoPorTipo(
  tipoPrescricao,
) {
  if (
    tipoPrescricao ===
    "RECEITA"
  ) {
    return obterEstruturaDocumento();
  }

  const configuracao =
    obterConfiguracaoEmissaoPrescritor(
      tipoPrescricao,
    );

  // Varredura 8: fórmula/exames/atestado também têm tipo+modelo
  // garantidos sob demanda (antes só a receita; o atestado falhava
  // com ATESTADO_ODONTOLOGICO não localizado em clínica nova/migrada).
  await garantirEstruturaDocumentoPrescritor(prisma, tipoPrescricao);

  const tipoDocumento = await buscarTipoDocumentoOdontologico(
    prisma,
    configuracao.codigoTipoDocumento,
  );

  if (!tipoDocumento) {
    throw criarErro(
      `O tipo de documento ${configuracao.codigoTipoDocumento} não foi localizado.`,
      422,
      "TIPO_DOCUMENTO_PRESCRITOR_NAO_CONFIGURADO",
      {
        tipoPrescricao,
        codigoTipoDocumento:
          configuracao
            .codigoTipoDocumento,
      },
    );
  }

  const modelo =
    await prisma
      .modeloDocumento
      .findFirst({
        where: {
          // Modelo da área ou Ambas (null) — varredura 12.
          OR: [
            { areaSistema: AREA_ODONTOLOGIA },
            { areaSistema: null },
          ],

          tipoDocumentoId:
            tipoDocumento.id,

          ativo:
            true,

          deletedAt:
            null,
        },

        orderBy: [
          {
            versaoAtual:
              "desc",
          },

          {
            updatedAt:
              "desc",
          },
        ],

        select: {
          id:
            true,

          nome:
            true,

          versaoAtual:
            true,

          tipoDocumentoId:
            true,

          parametros:
            true,
        },
      });

  if (!modelo) {
    throw criarErro(
      `Nenhum modelo ativo foi localizado para ${configuracao.nomeDocumento}.`,
      422,
      "MODELO_DOCUMENTO_PRESCRITOR_NAO_CONFIGURADO",
      {
        tipoPrescricao,
        tipoDocumentoId:
          tipoDocumento.id,
      },
    );
  }

  return {
    tipoDocumento,
    modelo,
  };
}

function montarConteudoEmitido({
  rascunho,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  if (
    rascunho.tipo ===
    "RECEITA"
  ) {
    return montarHtmlReceita({
      prescricao:
        rascunho,

      profissional,
      codigoVerificacao,
      emitidaEm,
      nomeClinica,
      identidadeClinica,
    });
  }

  return montarHtmlDocumentoPrescritor({
    prescricao:
      rascunho,

    profissional,
    codigoVerificacao,
    emitidaEm,
    nomeClinica,
    identidadeClinica,
  });
}
export async function emitirPrescricaoOdontologica({
  pacienteId,
  prescricaoId,
  usuario,
  nomeClinica,
  identidadeClinica = null,
  profissionalId = null,
}) {
  garantirAreaOdontologia();

  const rascunho =
    await obterRascunho(
      texto(
        pacienteId,
      ),
      texto(
        prescricaoId,
      ),
    );

  const configuracao =
    validarRascunhoParaEmissao(
      rascunho,
    );
  const [
    profissional,
    estrutura,
  ] =
    await Promise.all([
      obterProfissional({
        usuario,

        profissionalIdPreferido:
          profissionalId ||
          rascunho
            .profissionalId,
      }),

      obterEstruturaDocumentoPorTipo(
        rascunho.tipo,
      ),
    ]);

  const emitidaEm =
    new Date();

  const codigoVerificacao =
    [
      configuracao
        .prefixoCodigo,

      emitidaEm
        .toISOString()
        .slice(
          0,
          10,
        )
        .replace(
          /-/g,
          "",
        ),

      randomUUID()
        .replace(
          /-/g,
          "",
        )
        .slice(
          0,
          12,
        )
        .toUpperCase(),
    ].join(
      "-",
    );

  const conteudoHtml =
    montarConteudoEmitido({
      rascunho,
      profissional,
      codigoVerificacao,
      emitidaEm,
      nomeClinica,
      identidadeClinica,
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

  const snapshotAnterior =
    objetoSeguro(
      rascunho.dadosSnapshot,
    );

  const snapshotEmissao = {
    ...snapshotAnterior,

    // Snapshot nunca fica "sem prescritor" com prescritor da emissão,
    // e o nome do modelo fica gravado para o histórico (varredura 12).
    profissional,
    modeloNome: estrutura.modelo.nome,
    modelo: {
      id: estrutura.modelo.id,
      nome: estrutura.modelo.nome,
      versao: estrutura.modelo.versaoAtual,
    },

    emissaoPrescricaoOdontologica: {
      versao:
        1,

      tipo:
        rascunho.tipo,

      status:
        "EMITIDA",

      codigoVerificacao,
      hashConteudo,

      emitidaEm:
        emitidaEm.toISOString(),

      paciente:
        rascunho.paciente,

      profissional,

      alertasClinicos:
        rascunho.alertasClinicos,

      itens:
        rascunho.itens,

      documento: {
        tipoDocumentoId:
          estrutura
            .tipoDocumento
            .id,

        tipoDocumentoCodigo:
          estrutura
            .tipoDocumento
            .codigo,

        modeloId:
          estrutura
            .modelo
            .id,

        modeloNome:
          estrutura
            .modelo
            .nome,

        modeloVersao:
          estrutura
            .modelo
            .versaoAtual,
      },
    },
  };

  return prisma.$transaction(
    async (
      transaction,
    ) => {
      const estadoAtual =
        await transaction
          .prescricaoOdontologica
          .findFirst({
            where: {
              areaSistema:
                AREA_ODONTOLOGIA,

              id:
                rascunho.id,

              pacienteId:
                rascunho.pacienteId,
            },

            select: {
              id:
                true,

              status:
                true,

              documentoEmitidoId:
                true,
            },
          });

      if (!estadoAtual) {
        throw criarErro(
          "Prescrição odontológica não encontrada.",
          404,
          "PRESCRICAO_NAO_ENCONTRADA",
        );
      }

      if (
        estadoAtual.status !==
          "RASCUNHO" ||
        estadoAtual
          .documentoEmitidoId
      ) {
        throw criarErro(
          "A prescrição deixou de ser um rascunho e não pode ser emitida novamente.",
          409,
          "PRESCRICAO_JA_PROCESSADA",
        );
      }

      const documento =
        await transaction
          .documentoEmitido
          .create({
            data: {
              areaSistema:
                AREA_ODONTOLOGIA,

              modeloId:
                estrutura
                  .modelo
                  .id,

              modeloVersao:
                estrutura
                  .modelo
                  .versaoAtual,

              tipoDocumentoId:
                estrutura
                  .tipoDocumento
                  .id,

              pacienteId:
                rascunho
                  .pacienteId,

              profissionalId:
                profissional.id,

              titulo: texto(
                String(rascunho.titulo || "")
                  .replace(/\(?\s*sem\s+prescritor\s*\)?/gi, " ")
                  .replace(/\s{2,}/g, " ")
                  .trim(),
                configuracao.tituloPadrao,
              ),

              conteudoHtml,

              dadosSnapshot:
                snapshotEmissao,

              parametros:
                estrutura
                  .modelo
                  .parametros ||
                [],

              status:
                "EMITIDO",

              hashDocumento:
                hashConteudo,

              exigeAssinaturaPaciente:
                false,

              exigeAssinaturaProfissional:
                true,

              emitidoEm:
                emitidaEm,
            },
          });

      const atualizacao =
        await transaction
          .prescricaoOdontologica
          .updateMany({
            where: {
              areaSistema:
                AREA_ODONTOLOGIA,

              id:
                rascunho.id,

              pacienteId:
                rascunho
                  .pacienteId,

              status:
                "RASCUNHO",

              documentoEmitidoId:
                null,
            },

            data: {
              profissionalId:
                profissional.id,

              status:
                "EMITIDA",

              codigoVerificacao,
              hashConteudo,

              documentoEmitidoId:
                documento.id,

              dadosSnapshot:
                snapshotEmissao,

              emitidaEm,

              assinadaEm:
                null,

              canceladaEm:
                null,

              motivoCancelamento:
                null,
            },
          });

      if (
        atualizacao.count !==
        1
      ) {
        throw criarErro(
          "O documento não pôde ser emitido porque seu estado foi alterado.",
          409,
          "CONFLITO_EMISSAO_PRESCRICAO",
        );
      }

      return transaction
        .prescricaoOdontologica
        .findUnique({
          where: {
            id:
              rascunho.id,
          },

          include:
            incluirPrescricaoEmitida,
        });
    },
  );
}