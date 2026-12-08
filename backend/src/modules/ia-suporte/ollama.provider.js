const OLLAMA_BASE_URL =
  String(
    process.env.OLLAMA_BASE_URL ||
    "http://127.0.0.1:11434",
  ).replace(
    /\/+$/,
    "",
  );

const OLLAMA_MODEL =
  String(
    process.env.OLLAMA_MODEL ||
    "qwen2.5:1.5b-instruct",
  );

const TIMEOUT_MS =
  Number(
    process.env.OLLAMA_TIMEOUT_MS ||
    180000,
  );

function normalizarHistorico(
  historico,
) {
  if (
    !Array.isArray(
      historico,
    )
  ) {
    return [];
  }

  return historico
    .slice(-10)
    .filter(
      (item) =>
        item &&
        (
          item.role === "user" ||
          item.role === "assistant"
        ) &&
        typeof item.content ===
          "string",
    )
    .map(
      (item) => ({
        role:
          item.role,

        content:
          item.content
            .trim()
            .slice(
              0,
              2000,
            ),
      }),
    )
    .filter(
      (item) =>
        item.content,
    );
}

export async function perguntarOllama({
  promptSistema,
  mensagem,
  historico = [],
}) {
  const controller =
    new AbortController();

  const timeout =
    setTimeout(
      () =>
        controller.abort(),
      TIMEOUT_MS,
    );

  const inicio =
    Date.now();

  try {
    const resposta =
      await fetch(
        `${OLLAMA_BASE_URL}/api/chat`,
        {
          method:
            "POST",

          signal:
            controller.signal,

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              model:
                OLLAMA_MODEL,

              stream:
                false,

              keep_alive: "30m",

              messages: [
                {
                  role:
                    "system",

                  content:
        `${promptSistema}

ESTILO MARCELLA ERP - COMUNICACAO HUMANIZADA

Converse em portugues brasileiro de maneira natural.

Seu jeito de falar deve ser feminino, acolhedor, delicado, elegante, simpatico e profissional.

Fale como uma pessoa real da equipe da Marcella, nunca como um manual tecnico ou um robo.

Seja proxima sem perder profissionalismo.

Prefira:
"Claro! Nessa tela você consegue..."
"Você pode fazer isso por aqui..."
"Para começar, eu faria assim..."
"Se quiser, eu te mostro o próximo passo."

Evite:
"Aqui estão os principais módulos"
"Este módulo é crucial"
"Este módulo é fundamental"
"Conforme solicitado"
"Segue abaixo"

Quando a pergunta for ampla, explique primeiro o que realmente importa.
Nao despeje uma lista enorme de funcionalidades.
Conduza a pessoa aos poucos.

Use frases simples e paragrafos curtos.

FORMATACAO:
Nao use Markdown.
Nao use **.
Nao use asteriscos para negrito.
Nao use hashtags.
Nao use crases.
Nao use tabelas Markdown.
Nao mostre simbolos de formatacao.

Listas numeradas simples podem ser usadas quando ajudarem.

Nunca invente telas, botoes, campos, permissoes ou funcionalidades.`,

                },

                ...normalizarHistorico(
                  historico,
                ),

                {
                  role:
                    "user",

                  content:
                    mensagem,
                },
              ],

              options: {
                temperature: 0.1,

                top_p:
                  0.9,

                num_ctx: 2048,

                num_predict: 180,
              },
            }),
        },
      );

    if (
      !resposta.ok
    ) {
      const corpo =
        await resposta
          .text()
          .catch(
            () => "",
          );

      throw new Error(
        `OLLAMA_HTTP_${resposta.status}:${corpo.slice(0, 300)}`,
      );
    }

    const dados =
      await resposta.json();

    const texto =
      String(
        dados?.message?.content ||
        "",
      ).trim();

    if (
      !texto
    ) {
      throw new Error(
        "OLLAMA_RESPOSTA_VAZIA",
      );
    }

    return {
      resposta:
        texto,

      provider:
        "ollama",

      modelo:
        dados?.model ||
        OLLAMA_MODEL,

      duracaoMs:
        Date.now() -
        inicio,
    };
  } catch (
    erro
  ) {
    if (
      erro?.name ===
      "AbortError"
    ) {
      throw new Error(
        "OLLAMA_TIMEOUT",
      );
    }

    throw erro;
  } finally {
    clearTimeout(
      timeout,
    );
  }
}
