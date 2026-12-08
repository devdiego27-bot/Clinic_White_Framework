import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const MARCADOR =
  "TIPO_RECEITUARIO_ODONTOLOGICO_V1";

const dadosEsperados = {
  nome:
    "Receituário Odontológico",

  codigo:
    "RECEITUARIO_ODONTOLOGICO",

  categoriaDocumento:
    "Receita",

  aplicacao:
    "Prontuário",

  exigeAssinatura:
    true,

  assinaturaPaciente:
    false,

  assinaturaProfissional:
    true,

  obrigatorioNoProntuario:
    true,

  permiteMultiplosArquivos:
    false,

  possuiValidade:
    false,

  validadePadraoDias:
    null,

  formatosPermitidos:
    "PDF",

  descricao:
    "Receituário clínico emitido por profissional da área odontológica e vinculado ao prontuário do paciente.",

  ativo:
    true,
};

const camposComparados = [
  "nome",
  "codigo",
  "categoriaDocumento",
  "aplicacao",
  "exigeAssinatura",
  "assinaturaPaciente",
  "assinaturaProfissional",
  "obrigatorioNoProntuario",
  "permiteMultiplosArquivos",
  "possuiValidade",
  "validadePadraoDias",
  "formatosPermitidos",
  "descricao",
  "ativo",
];

function valorComparavel(
  valor,
) {
  return valor === undefined
    ? null
    : valor;
}

function estaConfigurado(
  registro,
) {
  if (!registro) {
    return false;
  }

  if (
    registro.deletedAt !==
    null
  ) {
    return false;
  }

  return camposComparados.every(
    (
      campo,
    ) =>
      valorComparavel(
        registro[campo],
      ) ===
      valorComparavel(
        dadosEsperados[campo],
      ),
  );
}

async function localizarRegistro() {
  const [
    porCodigo,
    porNome,
  ] =
    await Promise.all([
      prisma.tipoDocumento
        .findUnique({
          where: {
            codigo:
              dadosEsperados.codigo,
          },
        }),

      prisma.tipoDocumento
        .findUnique({
          where: {
            nome:
              dadosEsperados.nome,
          },
        }),
    ]);

  if (
    porCodigo &&
    porNome &&
    porCodigo.id !==
      porNome.id
  ) {
    throw new Error(
      "Conflito: o código e o nome do Receituário Odontológico pertencem a registros diferentes.",
    );
  }

  return (
    porCodigo ||
    porNome ||
    null
  );
}

async function garantirTipoReceituario() {
  const existente =
    await localizarRegistro();

  if (!existente) {
    const criado =
      await prisma
        .tipoDocumento
        .create({
          data:
            dadosEsperados,
        });

    return {
      acao:
        "CRIADO",

      registro:
        criado,
    };
  }

  if (
    estaConfigurado(
      existente,
    )
  ) {
    return {
      acao:
        "JA_CONFIGURADO",

      registro:
        existente,
    };
  }

  const atualizado =
    await prisma
      .tipoDocumento
      .update({
        where: {
          id:
            existente.id,
        },

        data: {
          ...dadosEsperados,

          deletedAt:
            null,
        },
      });

  return {
    acao:
      "ATUALIZADO",

    registro:
      atualizado,
  };
}

async function validarResultado(
  idEsperado,
) {
  const registros =
    await prisma
      .tipoDocumento
      .findMany({
        where: {
          OR: [
            {
              codigo:
                dadosEsperados.codigo,
            },
            {
              nome:
                dadosEsperados.nome,
            },
          ],
        },
      });

  if (
    registros.length !==
    1
  ) {
    throw new Error(
      "A validação encontrou uma quantidade inesperada de tipos de Receituário Odontológico: " +
        registros.length,
    );
  }

  const registro =
    registros[0];

  if (
    registro.id !==
    idEsperado
  ) {
    throw new Error(
      "O registro validado não corresponde ao registro criado ou atualizado.",
    );
  }

  if (
    !estaConfigurado(
      registro,
    )
  ) {
    throw new Error(
      "O tipo Receituário Odontológico não ficou com a configuração esperada.",
    );
  }

  return registro;
}

async function main() {
  const resultado =
    await garantirTipoReceituario();

  const validado =
    await validarResultado(
      resultado.registro.id,
    );

  console.log("");
  console.log(MARCADOR);
  console.log(
    "AÇÃO: " +
      resultado.acao,
  );
  console.log(
    "ID: " +
      validado.id,
  );
  console.log(
    "NOME: " +
      validado.nome,
  );
  console.log(
    "CÓDIGO: " +
      validado.codigo,
  );
  console.log(
    "CATEGORIA: " +
      validado.categoriaDocumento,
  );
  console.log(
    "APLICAÇÃO: " +
      validado.aplicacao,
  );
  console.log(
    "ASSINATURA PROFISSIONAL: " +
      validado.assinaturaProfissional,
  );
  console.log(
    "ATIVO: " +
      validado.ativo,
  );
}

main()
  .catch(
    (
      error,
    ) => {
      console.error("");
      console.error(
        "ERRO AO GARANTIR O TIPO RECEITUÁRIO ODONTOLÓGICO:",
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