import {
  PrismaClient,
} from "@prisma/client";

import {
  criarHashSenha,
  validarForcaSenha,
} from "../src/utils/senha.js";

import {
  validarConfiguracaoProducao,
} from "../src/config/ambiente.js";

validarConfiguracaoProducao(
  process.env,
);

if (
  process.env
    .CONFIRM_PRODUCTION_BOOTSTRAP !==
  "CRIAR_ADMIN_PRODUCAO"
) {
  throw new Error(
    "PRODUCAO_BLOQUEADA: confirmacao do bootstrap ausente.",
  );
}

const nome =
  String(
    process.env.ADMIN_NOME || "",
  ).trim();

const email =
  String(
    process.env.ADMIN_EMAIL || "",
  )
    .trim()
    .toLowerCase();

const senha =
  String(
    process.env.ADMIN_SENHA || "",
  );

if (
  !nome ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email,
  )
) {
  throw new Error(
    "ADMIN_NOME e ADMIN_EMAIL valido sao obrigatorios.",
  );
}

const forca =
  validarForcaSenha(
    senha,
  );

if (!forca.valida) {
  throw new Error(
    forca.mensagem,
  );
}

const prisma =
  new PrismaClient();

try {
  let adminCriado =
    false;

  let configuracaoCriada =
    false;

  await prisma.$transaction(
    async (tx) => {
      const configuracaoExistente =
        await tx
          .configuracaoClinica
          .findUnique({
            where: {
              id:
                "principal",
            },

            select: {
              id:
                true,
            },
          });

      if (
        !configuracaoExistente
      ) {
        await tx
          .configuracaoClinica
          .create({
            data: {
              id:
                "principal",

              modoClinica:
                "AMBOS",

              areasHabilitadas: [
                "ODONTOLOGIA",
                "HARMONIZACAO",
              ],
            },
          });

        configuracaoCriada =
          true;
      }

      const usuarioExistente =
        await tx.usuario
          .findUnique({
            where: {
              email,
            },

            select: {
              id:
                true,

              perfil:
                true,

              ativo:
                true,
            },
          });

      if (usuarioExistente) {

        if (
          usuarioExistente
            .perfil !==
            "ADMIN" ||
          !usuarioExistente
            .ativo
        ) {
          throw new Error(
            "PRODUCAO_BLOQUEADA: ADMIN_EMAIL ja existe, mas nao corresponde a um ADMIN ativo.",
          );
        }

        return;
      }

      const senhaHash =
        await criarHashSenha(
          senha,
        );

      await tx.usuario
        .create({
          data: {
            nome,
            email,

            senha:
              senhaHash,

            perfil:
              "ADMIN",

            ativo:
              true,

            areasPermitidas: [
              "ODONTOLOGIA",
              "HARMONIZACAO",
            ],

            areaInicial:
              "ODONTOLOGIA",
          },
        });

      adminCriado =
        true;
    },
  );

  console.log(
    `BOOTSTRAP_PRODUCAO_OK configuracao=${configuracaoCriada ? "criada" : "existente"} admin=${adminCriado ? "criado" : "existente"} dados_fake=0`,
  );
}
finally {
  await prisma.$disconnect();
}