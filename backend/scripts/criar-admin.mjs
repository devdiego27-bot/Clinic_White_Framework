import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

import bcrypt from "bcryptjs";

const prisma =
  new PrismaClient();

function encerrarComErro(
  mensagem,
) {
  console.error(
    mensagem,
  );

  process.exitCode =
    1;
}

function validarSenha(
  senha,
) {
  if (
    senha.length <
    8
  ) {
    throw new Error(
      "A senha deve possuir pelo menos 8 caracteres.",
    );
  }

  if (
    !/[A-Z]/.test(
      senha,
    )
  ) {
    throw new Error(
      "A senha deve possuir pelo menos uma letra maiúscula.",
    );
  }

  if (
    !/[a-z]/.test(
      senha,
    )
  ) {
    throw new Error(
      "A senha deve possuir pelo menos uma letra minúscula.",
    );
  }

  if (
    !/[0-9]/.test(
      senha,
    )
  ) {
    throw new Error(
      "A senha deve possuir pelo menos um número.",
    );
  }
}

async function executar() {
  const nome =
    String(
      process.env.ADMIN_NOME ||
        "",
    ).trim();

  const email =
    String(
      process.env.ADMIN_EMAIL ||
        "",
    )
      .trim()
      .toLowerCase();

  const senha =
    String(
      process.env.ADMIN_SENHA ||
        "",
    );

  if (
    !nome ||
    !email ||
    !senha
  ) {
    throw new Error(
      [
        "Informe as variáveis temporárias:",
        "ADMIN_NOME",
        "ADMIN_EMAIL",
        "ADMIN_SENHA",
      ].join(" "),
    );
  }

  validarSenha(
    senha,
  );

  const senhaHash =
    await bcrypt.hash(
      senha,
      12,
    );

  const usuario =
    await prisma.usuario.upsert({
      where: {
        email,
      },

      update: {
        nome,
        senha:
          senhaHash,
        perfil:
          "ADMIN",
        ativo:
          true,
      },

      create: {
        nome,
        email,
        senha:
          senhaHash,
        perfil:
          "ADMIN",
        ativo:
          true,
      },

      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        ativo: true,
        createdAt: true,
        updatedAt: true,
      },
    });

  console.log(
    "Administrador criado ou atualizado com sucesso:",
  );

  console.table([
    usuario,
  ]);
}

try {
  await executar();
} catch (error) {
  encerrarComErro(
    error.message ||
      "Não foi possível criar o administrador.",
  );
} finally {
  await prisma.$disconnect();
}