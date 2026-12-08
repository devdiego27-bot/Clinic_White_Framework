function converterBooleano(valor, valorPadrao = false) {
  if (typeof valor !== "string") {
    return valorPadrao;
  }

  return [
    "true",
    "1",
    "yes",
    "sim",
    "on",
  ].includes(
    valor
      .trim()
      .toLowerCase(),
  );
}

function converterNumero(valor, valorPadrao) {
  const numero =
    Number(valor);

  if (
    !Number.isFinite(numero) ||
    numero <= 0
  ) {
    return valorPadrao;
  }

  return numero;
}

export function obterConfiguracaoConstrutorIa() {
  return {
    ativo:
      converterBooleano(
        process.env.AI_BUILDER_ENABLED,
        false,
      ),

    maximoArquivos:
      converterNumero(
        process.env.AI_BUILDER_MAX_FILES,
        20,
      ),

    maximoTentativas:
      converterNumero(
        process.env.AI_BUILDER_MAX_ATTEMPTS,
        3,
      ),

    modo:
      "preparacao",
  };
}
