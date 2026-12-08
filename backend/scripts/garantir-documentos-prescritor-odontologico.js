import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const documentos = [
  {
    codigoTipo:
      "FORMULA_ODONTOLOGICA",

    nomeTipo:
      "Fórmula Odontológica",

    categoriaDocumento:
      "CLINICO",

    aplicacao:
      "ODONTOLOGIA",

    descricaoTipo:
      "Documento odontológico destinado ao registro e à emissão de fórmulas e composições manipuladas.",

    nomeModelo:
      "Fórmula Odontológica Padrão",

    descricaoModelo:
      "Modelo padrão utilizado na emissão de fórmulas odontológicas pelo Prescritor Odontológico.",

    marcador:
      "MODELO_FORMULA_ODONTOLOGICA_PADRAO_V1",

    parametros: [
      "paciente",
      "profissional",
      "formula",
      "documento",
      "codigoVerificacao",
    ],

    conteudoHtml: `
      <article data-modelo="MODELO_FORMULA_ODONTOLOGICA_PADRAO_V1">
        <header>
          <h1>
            Fórmula Odontológica
          </h1>
        </header>

        <section>
          <strong>
            Paciente:
          </strong>

          {{paciente.nome}}
        </section>

        <section>
          {{formula.conteudo}}
        </section>

        <footer>
          {{profissional.nome}}
          {{profissional.registro}}
          {{documento.codigoVerificacao}}
        </footer>
      </article>
    `,
  },

  {
    codigoTipo:
      "SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS",

    nomeTipo:
      "Solicitação de Exames e Cirurgias Odontológicas",

    categoriaDocumento:
      "CLINICO",

    aplicacao:
      "ODONTOLOGIA",

    descricaoTipo:
      "Documento odontológico destinado à solicitação de exames complementares e procedimentos cirúrgicos.",

    nomeModelo:
      "Solicitação de Exames e Cirurgias Odontológicas Padrão",

    descricaoModelo:
      "Modelo padrão utilizado na emissão de solicitações de exames e procedimentos cirúrgicos.",

    marcador:
      "MODELO_SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS_PADRAO_V1",

    parametros: [
      "paciente",
      "profissional",
      "solicitacao",
      "documento",
      "codigoVerificacao",
    ],

    conteudoHtml: `
      <article data-modelo="MODELO_SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS_PADRAO_V1">
        <header>
          <h1>
            Solicitação de Exames e Cirurgias
          </h1>
        </header>

        <section>
          <strong>
            Paciente:
          </strong>

          {{paciente.nome}}
        </section>

        <section>
          {{solicitacao.conteudo}}
        </section>

        <footer>
          {{profissional.nome}}
          {{profissional.registro}}
          {{documento.codigoVerificacao}}
        </footer>
      </article>
    `,
  },
];

function dadosTipoDocumento(
  definicao,
) {
  return {
    nome:
      definicao.nomeTipo,

    codigo:
      definicao.codigoTipo,

    categoriaDocumento:
      definicao
        .categoriaDocumento,

    aplicacao:
      definicao.aplicacao,

    exigeAssinatura:
      true,

    assinaturaPaciente:
      false,

    assinaturaProfissional:
      true,

    obrigatorioNoProntuario:
      false,

    permiteMultiplosArquivos:
      false,

    possuiValidade:
      false,

    validadePadraoDias:
      null,

    formatosPermitidos:
      "PDF",

    descricao:
      definicao.descricaoTipo,

    ativo:
      true,

    deletedAt:
      null,
  };
}

function dadosModeloDocumento(
  definicao,
  tipoDocumentoId,
) {
  return {
    areaSistema:
      "ODONTOLOGIA",

    nome:
      definicao.nomeModelo,

    descricao:
      definicao
        .descricaoModelo,

    tipoDocumentoId,

    conteudoHtml:
      definicao.conteudoHtml,

    parametros:
      definicao.parametros,

    cabecalhoHtml:
      null,

    rodapeHtml:
      null,

    orientacao:
      "RETRATO",

    tamanhoPapel:
      "A4",

    margens: {
      superior:
        12,

      direita:
        12,

      inferior:
        12,

      esquerda:
        12,
    },

    exigeAssinaturaPaciente:
      false,

    exigeAssinaturaProfissional:
      true,

    ativo:
      true,

    versaoAtual:
      1,

    deletedAt:
      null,
  };
}

async function garantirTipoDocumento(
  transaction,
  definicao,
) {
  return transaction
    .tipoDocumento
    .upsert({
      where: {
        codigo:
          definicao.codigoTipo,
      },

      update:
        dadosTipoDocumento(
          definicao,
        ),

      create:
        dadosTipoDocumento(
          definicao,
        ),
    });
}

async function garantirModeloDocumento(
  transaction,
  definicao,
  tipoDocumento,
) {
  const atual =
    await transaction
      .modeloDocumento
      .findFirst({
        where: {
          areaSistema:
            "ODONTOLOGIA",

          nome:
            definicao.nomeModelo,
        },
      });

  const dados =
    dadosModeloDocumento(
      definicao,
      tipoDocumento.id,
    );

  const modelo =
    atual
      ? await transaction
          .modeloDocumento
          .update({
            where: {
              id:
                atual.id,
            },

            data:
              dados,
          })
      : await transaction
          .modeloDocumento
          .create({
            data:
              dados,
          });

  const versaoAtual =
    await transaction
      .modeloDocumentoVersao
      .findFirst({
        where: {
          modeloId:
            modelo.id,

          numero:
            1,
        },
      });

  const dadosVersao = {
    numero:
      1,

    conteudoHtml:
      definicao.conteudoHtml,

    parametros:
      definicao.parametros,

    cabecalhoHtml:
      null,

    rodapeHtml:
      null,
  };

  if (versaoAtual) {
    await transaction
      .modeloDocumentoVersao
      .update({
        where: {
          id:
            versaoAtual.id,
        },

        data:
          dadosVersao,
      });
  }
  else {
    await transaction
      .modeloDocumentoVersao
      .create({
        data: {
          modeloId:
            modelo.id,

          ...dadosVersao,
        },
      });
  }

  return modelo;
}

async function executar() {
  const resultados =
    await prisma.$transaction(
      async (
        transaction,
      ) => {
        const registros =
          [];

        for (
          const definicao of
          documentos
        ) {
          const tipoDocumento =
            await garantirTipoDocumento(
              transaction,
              definicao,
            );

          const modelo =
            await garantirModeloDocumento(
              transaction,
              definicao,
              tipoDocumento,
            );

          registros.push({
            codigoTipo:
              tipoDocumento.codigo,

            tipoDocumentoId:
              tipoDocumento.id,

            nomeModelo:
              modelo.nome,

            modeloId:
              modelo.id,

            areaSistema:
              modelo.areaSistema,

            versaoAtual:
              modelo.versaoAtual,
          });
        }

        const codigosEsperados =
          documentos.map(
            (
              documento,
            ) =>
              documento.codigoTipo,
          );

        const tiposConfirmados =
          await transaction
            .tipoDocumento
            .findMany({
              where: {
                codigo: {
                  in:
                    codigosEsperados,
                },
              },

              select: {
                id:
                  true,

                codigo:
                  true,

                ativo:
                  true,

                assinaturaProfissional:
                  true,
              },
            });

        if (
          tiposConfirmados.length !==
          documentos.length
        ) {
          throw new Error(
            "Nem todos os tipos de documento foram confirmados.",
          );
        }

        const modelosConfirmados =
          await transaction
            .modeloDocumento
            .findMany({
              where: {
                areaSistema:
                  "ODONTOLOGIA",

                nome: {
                  in:
                    documentos.map(
                      (
                        documento,
                      ) =>
                        documento.nomeModelo,
                    ),
                },

                ativo:
                  true,

                deletedAt:
                  null,
              },

              select: {
                id:
                  true,

                nome:
                  true,

                tipoDocumentoId:
                  true,

                areaSistema:
                  true,

                versaoAtual:
                  true,
              },
            });

        if (
          modelosConfirmados.length !==
          documentos.length
        ) {
          throw new Error(
            "Nem todos os modelos de documento foram confirmados.",
          );
        }

        return registros;
      },
    );

  console.log(
    "",
  );

  console.log(
    "ESTRUTURAS GARANTIDAS NO BANCO.",
  );

  for (
    const resultado of
    resultados
  ) {
    console.log(
      [
        resultado.codigoTipo,
        resultado.nomeModelo,
        resultado.areaSistema,
        `versão ${resultado.versaoAtual}`,
      ].join(
        " | ",
      ),
    );
  }
}

executar()
  .catch(
    (
      erro,
    ) => {
      console.error(
        "",
      );

      console.error(
        "Falha ao garantir estruturas do Prescritor Odontológico:",
      );

      console.error(
        erro,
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