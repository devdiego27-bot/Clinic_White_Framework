import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const definicao = {
  codigoTipo:
    "ATESTADO_ODONTOLOGICO",

  nomeTipo:
    "Atestado Odontológico",

  categoriaDocumento:
    "CLINICO",

  aplicacao:
    "ODONTOLOGIA",

  descricaoTipo:
    "Documento odontológico destinado à emissão de atestados, declarações de comparecimento e períodos de afastamento.",

  nomeModelo:
    "Atestado Odontológico Padrão",

  descricaoModelo:
    "Modelo padrão utilizado na emissão de atestados pelo Prescritor Odontológico.",

  marcador:
    "MODELO_ATESTADO_ODONTOLOGICO_PADRAO_V1",

  parametros: [
    "paciente",
    "profissional",
    "atestado",
    "documento",
    "codigoVerificacao",
  ],

  conteudoHtml: `
    <article data-modelo="MODELO_ATESTADO_ODONTOLOGICO_PADRAO_V1">
      <header>
        <h1>
          Atestado Odontológico
        </h1>
      </header>

      <section>
        <strong>
          Paciente:
        </strong>

        {{paciente.nome}}
      </section>

      <section>
        {{atestado.conteudo}}
      </section>

      <footer>
        {{profissional.nome}}
        {{profissional.registro}}
        {{documento.codigoVerificacao}}
      </footer>
    </article>
  `,
};

function dadosTipoDocumento() {
  return {
    nome:
      definicao.nomeTipo,

    codigo:
      definicao.codigoTipo,

    categoriaDocumento:
      definicao.categoriaDocumento,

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
  tipoDocumentoId,
) {
  return {
    areaSistema:
      "ODONTOLOGIA",

    nome:
      definicao.nomeModelo,

    descricao:
      definicao.descricaoModelo,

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

async function executar() {
  const resultado =
    await prisma.$transaction(
      async (
        transaction,
      ) => {
        const tipoDocumento =
          await transaction
            .tipoDocumento
            .upsert({
              where: {
                codigo:
                  definicao.codigoTipo,
              },

              update:
                dadosTipoDocumento(),

              create:
                dadosTipoDocumento(),
            });

        const modeloAtual =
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

        const dadosModelo =
          dadosModeloDocumento(
            tipoDocumento.id,
          );

        const modelo =
          modeloAtual
            ? await transaction
                .modeloDocumento
                .update({
                  where: {
                    id:
                      modeloAtual.id,
                  },

                  data:
                    dadosModelo,
                })
            : await transaction
                .modeloDocumento
                .create({
                  data:
                    dadosModelo,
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

        if (
          versaoAtual
        ) {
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

                numero:
                  dadosVersao.numero,

                conteudoHtml:
                  dadosVersao.conteudoHtml,

                parametros:
                  dadosVersao.parametros,

                cabecalhoHtml:
                  dadosVersao.cabecalhoHtml,

                rodapeHtml:
                  dadosVersao.rodapeHtml,
              },
            });
        }

        return {
          tipoDocumentoId:
            tipoDocumento.id,

          modeloId:
            modelo.id,
        };
      },
    );

  const tipoDocumento =
    await prisma
      .tipoDocumento
      .findUnique({
        where: {
          codigo:
            definicao.codigoTipo,
        },
      });

  const modelo =
    await prisma
      .modeloDocumento
      .findFirst({
        where: {
          id:
            resultado.modeloId,

          areaSistema:
            "ODONTOLOGIA",

          nome:
            definicao.nomeModelo,
        },
      });

  const versao =
    modelo
      ? await prisma
          .modeloDocumentoVersao
          .findFirst({
            where: {
              modeloId:
                modelo.id,

              numero:
                1,
            },
          })
      : null;

  if (
    !tipoDocumento ||
    !modelo ||
    !versao
  ) {
    throw new Error(
      "A validação final do tipo, modelo ou versão do Atestado falhou.",
    );
  }

  if (
    tipoDocumento.codigo !==
      definicao.codigoTipo ||
    modelo.tipoDocumentoId !==
      tipoDocumento.id ||
    !modelo.conteudoHtml.includes(
      definicao.marcador,
    ) ||
    !versao.conteudoHtml.includes(
      definicao.marcador,
    )
  ) {
    throw new Error(
      "Os dados cadastrados para o Atestado não correspondem à definição esperada.",
    );
  }

  console.log(
    `TIPO_OK:${tipoDocumento.codigo}`,
  );

  console.log(
    `MODELO_OK:${modelo.nome}`,
  );

  console.log(
    `VERSAO_OK:${versao.numero}`,
  );

  console.log(
    "ETAPA_BANCO_APROVADA",
  );
}

executar()
  .catch(
    (
      erro,
    ) => {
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