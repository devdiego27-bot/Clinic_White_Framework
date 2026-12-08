const PROIBIDAS =
  new Set([
    "sql",
    "querysql",
    "shell",
    "command",
    "comando",
    "prisma",
    "database",
    "databaseurl",
    "password",
    "senha",
    "secret",
    "token",
  ]);

function objeto(valor) {
  return (
    valor !== null &&
    typeof valor ===
      "object" &&
    !Array.isArray(valor)
  );
}

function inspecionar(
  valor,
  nivel = 0,
) {
  if (nivel > 5) {
    throw new Error(
      "MA_PAYLOAD_PROFUNDO",
    );
  }

  if (Array.isArray(valor)) {
    for (const item of valor) {
      inspecionar(
        item,
        nivel + 1,
      );
    }

    return;
  }

  if (!objeto(valor)) {
    return;
  }

  for (
    const [
      chave,
      conteudo,
    ] of Object.entries(valor)
  ) {
    const normalizada =
      String(chave)
        .replace(
          /[^a-z0-9]/gi,
          "",
        )
        .toLowerCase();

    if (
      PROIBIDAS.has(
        normalizada,
      )
    ) {
      throw new Error(
        "MA_PAYLOAD_PROIBIDO",
      );
    }

    inspecionar(
      conteudo,
      nivel + 1,
    );
  }
}

export function validarAcaoMa(
  body,
) {
  if (!objeto(body)) {
    throw new Error(
      "MA_BODY_INVALIDO",
    );
  }

  const acao =
    String(
      body.acao || "",
    )
      .trim()
      .toUpperCase()
      .slice(0, 120);

  if (!acao) {
    throw new Error(
      "MA_ACAO_OBRIGATORIA",
    );
  }

  const payload =
    objeto(body.payload)
      ? body.payload
      : {};

  if (
    Buffer.byteLength(
      JSON.stringify(
        payload,
      ),
      "utf8",
    ) > 8000
  ) {
    throw new Error(
      "MA_PAYLOAD_GRANDE",
    );
  }

  inspecionar(payload);

  return {
    acao,
    payload,

    confirmacao:
      body.confirmacao ===
      true,
  };
}
