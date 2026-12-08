import bcrypt from "bcryptjs";

const quantidadeSaltRounds =
  12;

export function validarForcaSenha(
  senha,
) {
  const senhaNormalizada =
    String(
      senha ||
        "",
    );

  if (
    senhaNormalizada.length <
    8
  ) {
    return {
      valida: false,

      mensagem:
        "A senha deve possuir pelo menos 8 caracteres.",
    };
  }

  if (
    !/[A-Z]/.test(
      senhaNormalizada,
    )
  ) {
    return {
      valida: false,

      mensagem:
        "A senha deve possuir pelo menos uma letra maiúscula.",
    };
  }

  if (
    !/[a-z]/.test(
      senhaNormalizada,
    )
  ) {
    return {
      valida: false,

      mensagem:
        "A senha deve possuir pelo menos uma letra minúscula.",
    };
  }

  if (
    !/[0-9]/.test(
      senhaNormalizada,
    )
  ) {
    return {
      valida: false,

      mensagem:
        "A senha deve possuir pelo menos um número.",
    };
  }

  return {
    valida: true,
    mensagem: null,
  };
}

export async function criarHashSenha(
  senha,
) {
  return bcrypt.hash(
    String(senha),
    quantidadeSaltRounds,
  );
}

export async function compararSenha(
  senha,
  hash,
) {
  if (
    !senha ||
    !hash
  ) {
    return false;
  }

  return bcrypt.compare(
    String(senha),
    String(hash),
  );
}