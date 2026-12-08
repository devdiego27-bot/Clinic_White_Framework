import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const MARCADOR =
  "MODELO_RECEITUARIO_ODONTOLOGICO_PADRAO_V1";

const CODIGO_TIPO =
  "RECEITUARIO_ODONTOLOGICO";

const NOME_MODELO =
  "Receituário Odontológico Padrão";

const descricao =
  "Modelo inicial para prescrições odontológicas comuns. Não utilizar para medicamentos sujeitos a controle especial ou para formulários que exijam modelo sanitário específico.";

const conteudoHtml = `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; font-size: 14px; line-height: 1.55;">
    <div style="text-align: center; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1;">
      <h2 style="margin: 0 0 6px; font-size: 20px;">
        {{clinica.nome}}
      </h2>

      <p style="margin: 0;">
        {{clinica.endereco}}
      </p>

      <p style="margin: 2px 0 0;">
        Telefone: {{clinica.telefone}} | CNPJ: {{clinica.cnpj}}
      </p>
    </div>

    <h1 style="margin: 28px 0 24px; text-align: center; font-size: 22px; letter-spacing: 0.04em;">
      RECEITUÁRIO ODONTOLÓGICO
    </h1>

    <div style="padding: 14px 16px; border: 1px solid #cbd5e1; border-radius: 6px;">
      <p style="margin: 0 0 6px;">
        <strong>Paciente:</strong>
        {{paciente.nome}}
      </p>

      <p style="margin: 0;">
        <strong>CPF:</strong>
        {{paciente.cpf}}
      </p>
    </div>

    <div style="min-height: 330px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">
      {{receituario.prescricao}}
    </div>

    <p style="margin: 26px 0 0; text-align: right;">
      {{documento.data_extenso}}
    </p>

    <div style="margin: 52px auto 0; max-width: 430px; text-align: center;">
      <div style="margin-bottom: 8px;">
        {{assinatura.profissional}}
      </div>

      <p style="margin: 0;">
        <strong>{{profissional.nome}}</strong>
      </p>

      <p style="margin: 3px 0 0;">
        {{profissional.especialidade}}
      </p>

      <p style="margin: 3px 0 0;">
        {{profissional.registro}}
      </p>
    </div>

    <div style="margin-top: 42px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
      Documento: {{documento.codigo}}
    </div>
  </div>
`;

const parametros = [
  "assinatura.profissional",
  "clinica.cnpj",
  "clinica.endereco",
  "clinica.nome",
  "clinica.telefone",
  "documento.codigo",
  "documento.data_extenso",
  "paciente.cpf",
  "paciente.nome",
  "profissional.especialidade",
  "profissional.nome",
  "profissional.registro",
  "receituario.prescricao",
].sort();

const margens = {
  superior: 20,
  direita: 20,
  inferior: 20,
  esquerda: 20,
};

function normalizarJson(
  valor,
) {
  if (
    Array.isArray(
      valor,
    )
  ) {
    return [
      ...valor,
    ].sort();
  }

  if (
    valor &&
    typeof valor ===
      "object"
  ) {
    return Object.fromEntries(
      Object.entries(
        valor,
      ).sort(
        (
          [chaveA],
          [chaveB],
        ) =>
          chaveA.localeCompare(
            chaveB,
          ),
      ),
    );
  }

  return valor;
}

function jsonIgual(
  valorA,
  valorB,
) {
  return (
    JSON.stringify(
      normalizarJson(
        valorA,
      ),
    ) ===
    JSON.stringify(
      normalizarJson(
        valorB,
      ),
    )
  );
}

function modeloConfigurado(
  modelo,
  tipoDocumentoId,
) {
  if (!modelo) {
    return false;
  }

  if (
    modelo.deletedAt !==
    null
  ) {
    return false;
  }

  return (
    modelo.areaSistema ===
      "ODONTOLOGIA" &&
    modelo.nome ===
      NOME_MODELO &&
    modelo.descricao ===
      descricao &&
    modelo.tipoDocumentoId ===
      tipoDocumentoId &&
    modelo.conteudoHtml ===
      conteudoHtml &&
    jsonIgual(
      modelo.parametros,
      parametros,
    ) &&
    modelo.cabecalhoHtml ===
      null &&
    modelo.rodapeHtml ===
      null &&
    modelo.orientacao ===
      "RETRATO" &&
    modelo.tamanhoPapel ===
      "A4" &&
    jsonIgual(
      modelo.margens,
      margens,
    ) &&
    modelo.exigeAssinaturaPaciente ===
      false &&
    modelo.exigeAssinaturaProfissional ===
      true &&
    modelo.ativo ===
      true
  );
}

async function buscarTipoDocumento() {
  const tipo =
    await prisma
      .tipoDocumento
      .findFirst({
        where: {
          codigo:
            CODIGO_TIPO,

          deletedAt:
            null,
        },
      });

  if (!tipo) {
    throw new Error(
      "O tipo Receituário Odontológico ainda não existe no banco.",
    );
  }

  if (!tipo.ativo) {
    throw new Error(
      "O tipo Receituário Odontológico está inativo.",
    );
  }

  return tipo;
}

async function localizarModelo() {
  const modelos =
    await prisma
      .modeloDocumento
      .findMany({
        where: {
          nome:
            NOME_MODELO,
        },

        orderBy: {
          createdAt:
            "asc",
        },
      });

  if (
    modelos.length >
    1
  ) {
    throw new Error(
      "Foram encontrados modelos duplicados com o nome Receituário Odontológico Padrão.",
    );
  }

  return (
    modelos[0] ||
    null
  );
}

function dadosModelo(
  tipoDocumentoId,
) {
  return {
    areaSistema:
      "ODONTOLOGIA",

    nome:
      NOME_MODELO,

    descricao,

    tipoDocumentoId,

    conteudoHtml,

    parametros,

    cabecalhoHtml:
      null,

    rodapeHtml:
      null,

    orientacao:
      "RETRATO",

    tamanhoPapel:
      "A4",

    margens,

    exigeAssinaturaPaciente:
      false,

    exigeAssinaturaProfissional:
      true,

    ativo:
      true,
  };
}

function dadosVersao(
  modeloId,
  numero,
) {
  return {
    modeloId,
    numero,
    conteudoHtml,
    parametros,
    cabecalhoHtml:
      null,
    rodapeHtml:
      null,
    criadoPorId:
      null,
  };
}

async function criarModelo(
  tipoDocumentoId,
) {
  return prisma
    .$transaction(
      async (
        transaction,
      ) => {
        const modelo =
          await transaction
            .modeloDocumento
            .create({
              data: {
                ...dadosModelo(
                  tipoDocumentoId,
                ),

                versaoAtual:
                  1,

                criadoPorId:
                  null,
              },
            });

        await transaction
          .modeloDocumentoVersao
          .create({
            data:
              dadosVersao(
                modelo.id,
                1,
              ),
          });

        return modelo;
      },
    );
}

async function atualizarModelo(
  existente,
  tipoDocumentoId,
) {
  const maiorVersao =
    await prisma
      .modeloDocumentoVersao
      .aggregate({
        where: {
          modeloId:
            existente.id,
        },

        _max: {
          numero:
            true,
        },
      });

  const proximaVersao =
    Math.max(
      existente.versaoAtual ||
        0,

      maiorVersao._max
        .numero ||
        0,
    ) + 1;

  return prisma
    .$transaction(
      async (
        transaction,
      ) => {
        const atualizado =
          await transaction
            .modeloDocumento
            .update({
              where: {
                id:
                  existente.id,
              },

              data: {
                ...dadosModelo(
                  tipoDocumentoId,
                ),

                versaoAtual:
                  proximaVersao,

                deletedAt:
                  null,
              },
            });

        await transaction
          .modeloDocumentoVersao
          .create({
            data:
              dadosVersao(
                atualizado.id,
                proximaVersao,
              ),
          });

        return atualizado;
      },
    );
}

async function garantirModelo() {
  const tipo =
    await buscarTipoDocumento();

  const existente =
    await localizarModelo();

  if (!existente) {
    const criado =
      await criarModelo(
        tipo.id,
      );

    return {
      acao:
        "CRIADO",

      tipo,

      modelo:
        criado,
    };
  }

  if (
    existente.tipoDocumentoId !==
    tipo.id
  ) {
    throw new Error(
      "Já existe um modelo com esse nome vinculado a outro tipo de documento.",
    );
  }

  if (
    modeloConfigurado(
      existente,
      tipo.id,
    )
  ) {
    return {
      acao:
        "JA_CONFIGURADO",

      tipo,

      modelo:
        existente,
    };
  }

  const atualizado =
    await atualizarModelo(
      existente,
      tipo.id,
    );

  return {
    acao:
      "ATUALIZADO",

    tipo,

    modelo:
      atualizado,
  };
}

async function validarResultado(
  resultado,
) {
  const modelos =
    await prisma
      .modeloDocumento
      .findMany({
        where: {
          nome:
            NOME_MODELO,
        },

        include: {
          tipoDocumento:
            true,

          versoes: {
            where: {
              numero:
                resultado.modelo
                  .versaoAtual,
            },
          },
        },
      });

  if (
    modelos.length !==
    1
  ) {
    throw new Error(
      "A validação encontrou uma quantidade inesperada de modelos: " +
        modelos.length,
    );
  }

  const modelo =
    modelos[0];

  if (
    !modeloConfigurado(
      modelo,
      resultado.tipo.id,
    )
  ) {
    throw new Error(
      "O modelo padrão não ficou com a configuração esperada.",
    );
  }

  if (
    modelo.tipoDocumento
      .codigo !==
    CODIGO_TIPO
  ) {
    throw new Error(
      "O modelo não está vinculado ao tipo correto.",
    );
  }

  if (
    modelo.versoes
      .length !==
    1
  ) {
    throw new Error(
      "A versão atual do modelo não foi registrada corretamente.",
    );
  }

  const versao =
    modelo.versoes[0];

  if (
    versao.conteudoHtml !==
      conteudoHtml ||
    !jsonIgual(
      versao.parametros,
      parametros,
    )
  ) {
    throw new Error(
      "O conteúdo da versão atual é diferente do modelo.",
    );
  }

  return modelo;
}

async function main() {
  const resultado =
    await garantirModelo();

  const modelo =
    await validarResultado(
      resultado,
    );

  console.log("");
  console.log(
    MARCADOR,
  );

  console.log(
    "ACAO: " +
      resultado.acao,
  );

  console.log(
    "ID: " +
      modelo.id,
  );

  console.log(
    "NOME: " +
      modelo.nome,
  );

  console.log(
    "TIPO: " +
      modelo.tipoDocumento
        .codigo,
  );

  console.log(
    "AREA: " +
      modelo.areaSistema,
  );

  console.log(
    "VERSAO: " +
      modelo.versaoAtual,
  );

  console.log(
    "PARAMETROS: " +
      modelo.parametros
        .length,
  );

  console.log(
    "ASSINATURA_PROFISSIONAL: " +
      modelo
        .exigeAssinaturaProfissional,
  );

  console.log(
    "ATIVO: " +
      modelo.ativo,
  );
}

main()
  .catch(
    (
      error,
    ) => {
      console.error("");
      console.error(
        "ERRO_AO_GARANTIR_MODELO_RECEITUARIO:",
      );

      console.error(
        error,
      );

      process.exitCode =
        1;
    },
  )
  .finally(
    async () => {
      await prisma
        .$disconnect();
    },
  );