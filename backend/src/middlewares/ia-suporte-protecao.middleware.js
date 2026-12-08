const JANELA_MS = 60_000;
const MAX_POR_USUARIO = 6;

/*
 * VPS atual: 2 CPUs.
 * Apenas uma inferencia simultanea para evitar
 * que o Ollama prejudique o restante do ERP.
 */
const MAX_CONCORRENCIA = 1;

const acessos = new Map();

let inferenciasAtivas = 0;

function usuarioId(request) {
  return String(
    request.usuario?.id ??
    request.user?.id ??
    "desconhecido"
  );
}

function limparAntigos(agora) {
  for (const [id, registro] of acessos.entries()) {
    if (
      agora - registro.inicio >
      JANELA_MS * 2
    ) {
      acessos.delete(id);
    }
  }
}

export function protegerIaSuporte(
  request,
  response,
  next
) {
  const agora = Date.now();
  const id = usuarioId(request);

  limparAntigos(agora);

  let registro = acessos.get(id);

  if (
    !registro ||
    agora - registro.inicio >= JANELA_MS
  ) {
    registro = {
      inicio: agora,
      quantidade: 0,
    };

    acessos.set(id, registro);
  }

  if (
    registro.quantidade >=
    MAX_POR_USUARIO
  ) {
    return response.status(429).json({
      erro:
        "Você enviou várias mensagens em pouco tempo. Aguarde alguns segundos e tente novamente.",
      codigo:
        "IA_LIMITE_USUARIO",
    });
  }

  if (
    inferenciasAtivas >=
    MAX_CONCORRENCIA
  ) {
    return response.status(429).json({
      erro:
        "A Ma está respondendo outra solicitação neste momento. Aguarde alguns segundos e tente novamente.",
      codigo:
        "IA_OCUPADA",
    });
  }

  registro.quantidade += 1;
  inferenciasAtivas += 1;

  let liberado = false;

  const liberar = () => {
    if (liberado) return;

    liberado = true;

    inferenciasAtivas =
      Math.max(
        0,
        inferenciasAtivas - 1
      );
  };

  response.once("finish", liberar);
  response.once("close", liberar);

  return next();
}
