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
  obterConfiguracaoEmissaoPrescritor,
  validarRascunhoParaEmissao,
} from "./documentos-prescritor-odontologico.service.js";
import {
  camposEstruturadosDaPrescricao,
  construirValoresAutomaticosDocumento,
  normalizarCamposAdicionaisDocumento,
  renderizarModeloDocumento,
  rotuloVariavelDocumento,
  tipoClinicoDoModeloDocumento,
  validarConteudoModeloClinico,
  variaveisNaoResolvidasDocumento,
} from "./documentos-modelo-renderizacao.service.js";
import { DEFINICOES_DOCUMENTOS_PRESCRITOR } from "./seed-documentos-prescritor.js";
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

      rg: true,
      email: true,
      cep: true,
      rua: true,
      numero: true,
      bairro: true,
      cidade: true,
      estado: true,
      complemento: true,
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

const selecionarModeloEmissao = {
  id: true,
  nome: true,
  versaoAtual: true,
  tipoDocumentoId: true,
  areaSistema: true,
  conteudoHtml: true,
  parametros: true,
  exigeAssinaturaPaciente: true,
  exigeAssinaturaProfissional: true,
  tipoDocumento: {
    select: { id: true, nome: true, codigo: true, categoriaDocumento: true, areaSistema: true },
  },
};

// Estrutura da emissão estruturada (varredura 13): o modelo é o
// SELECIONADO na tela (ou gravado no rascunho); sem seleção, o
// modelo PADRÃO do tipo pelo nome padrão — nunca "qualquer modelo
// do tipo" (modelo antigo genérico sequestrava a emissão) e nunca
// HTML montado por código ignorando o modelo editado. Modelo
// selecionado inválido/sem o campo estruturado é erro claro, sem
// troca silenciosa por outro modelo.
async function obterEstruturaDocumentoPorTipo(tipoPrescricao, modeloIdPreferido = null) {
  const configuracao = obterConfiguracaoEmissaoPrescritor(tipoPrescricao);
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
      { tipoPrescricao, codigoTipoDocumento: configuracao.codigoTipoDocumento },
    );
  }

  let modelo = null;
  if (modeloIdPreferido) {
    modelo = await prisma.modeloDocumento.findFirst({
      where: {
        id: modeloIdPreferido,
        OR: [{ areaSistema: AREA_ODONTOLOGIA }, { areaSistema: null }],
        ativo: true,
        deletedAt: null,
      },
      select: selecionarModeloEmissao,
    });
    if (!modelo) {
      throw criarErro(
        "O modelo selecionado não existe, está inativo ou é de outra área. Selecione outro modelo em Documentos do paciente.",
        422,
        "MODELO_SELECIONADO_INVALIDO",
      );
    }
    const tipoDoModelo = tipoClinicoDoModeloDocumento(modelo);
    if (tipoDoModelo !== tipoPrescricao) {
      throw criarErro(
        `O modelo "${modelo.nome}" não é um modelo de ${configuracao.nomeDocumento.toLowerCase()}. Selecione o modelo do tipo certo antes de emitir.`,
        422,
        "MODELO_SELECIONADO_TIPO_DIFERENTE",
      );
    }
  } else {
    const nomePadrao =
      DEFINICOES_DOCUMENTOS_PRESCRITOR[tipoPrescricao].dadosModelo(
        tipoDocumento.id,
      ).nome;
    modelo = await prisma.modeloDocumento.findFirst({
      where: {
        nome: nomePadrao,
        tipoDocumentoId: tipoDocumento.id,
        OR: [{ areaSistema: AREA_ODONTOLOGIA }, { areaSistema: null }],
        ativo: true,
        deletedAt: null,
      },
      select: selecionarModeloEmissao,
    });
  }

  if (!modelo) {
    throw criarErro(
      `Nenhum modelo ativo foi localizado para ${configuracao.nomeDocumento}.`,
      422,
      "MODELO_DOCUMENTO_PRESCRITOR_NAO_CONFIGURADO",
      { tipoPrescricao, tipoDocumentoId: tipoDocumento.id },
    );
  }
  validarConteudoModeloClinico(modelo, tipoPrescricao);
  return { tipoDocumento: modelo.tipoDocumento || tipoDocumento, modelo };
}

// Conteúdo emitido = modelo selecionado renderizado com os campos
// estruturados compostos canonicamente: o mesmo texto da prévia.
function montarConteudoEmitido({
  rascunho,
  modelo,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
  camposAdicionais = {},
}) {
  const valoresAutomaticos = construirValoresAutomaticosDocumento({
    paciente: rascunho.paciente,
    profissional,
    codigo: codigoVerificacao,
    data: emitidaEm,
    nomeClinica,
    identidadeClinica,
  });
  const campos = {
    ...normalizarCamposAdicionaisDocumento(camposAdicionais),
    ...camposEstruturadosDaPrescricao(rascunho),
  };
  const variaveisFaltantes = variaveisNaoResolvidasDocumento({
    modelo,
    valoresAutomaticos,
    camposAdicionais: campos,
  });
  if (variaveisFaltantes.length > 0) {
    throw criarErro(
      `Não foi possível emitir: falta ${variaveisFaltantes
        .map(rotuloVariavelDocumento)
        .join(", ")}.`,
      422,
      "VARIAVEIS_DOCUMENTO_FALTANTES",
      { variaveisFaltantes },
    );
  }
  return {
    conteudoHtml: renderizarModeloDocumento({
      modelo,
      valoresAutomaticos,
      camposAdicionais: campos,
    }),
    camposAdicionais: campos,
    valoresUtilizados: { ...campos, ...valoresAutomaticos },
  };
}

export async function emitirPrescricaoOdontologica({
  pacienteId,
  prescricaoId,
  usuario,
  nomeClinica,
  identidadeClinica = null,
  profissionalId = null,
  modeloId = null,
  camposAdicionais = null,
  titulo = null,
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
        texto(modeloId) ||
          texto(objetoSeguro(rascunho.dadosSnapshot).modeloId) ||
          null,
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

  const {
    conteudoHtml,
    camposAdicionais: camposEmitidos,
    valoresUtilizados,
  } = montarConteudoEmitido({
    rascunho,
    modelo: estrutura.modelo,
    profissional,
    codigoVerificacao,
    emitidaEm,
    nomeClinica,
    identidadeClinica,
    camposAdicionais:
      camposAdicionais ??
      objetoSeguro(rascunho.dadosSnapshot).camposAdicionais ??
      {},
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
    modeloId: estrutura.modelo.id,
    camposAdicionais: camposEmitidos,
    valoresUtilizados,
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
                String(titulo || rascunho.titulo || "")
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
                estrutura.modelo.exigeAssinaturaPaciente || false,

              exigeAssinaturaProfissional:
                estrutura.modelo.exigeAssinaturaProfissional !== false,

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