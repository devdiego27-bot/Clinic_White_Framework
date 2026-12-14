import {
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";

const configuracoesEmissao = Object.freeze({
  RECEITA: {
    tipo:
      "RECEITA",

    codigoTipoDocumento:
      "RECEITUARIO_ODONTOLOGICO",

    tituloPadrao:
      "Receita odontológica",

    prefixoCodigo:
      "RX",

    nomeDocumento:
      "Receita Odontológica",
  },

  FORMULA: {
    tipo:
      "FORMULA",

    codigoTipoDocumento:
      "FORMULA_ODONTOLOGICA",

    tituloPadrao:
      "Fórmula odontológica",

    prefixoCodigo:
      "FO",

    nomeDocumento:
      "Fórmula Odontológica",
  },

  EXAME_CIRURGIA: {
    tipo:
      "EXAME_CIRURGIA",

    codigoTipoDocumento:
      "SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS",

    tituloPadrao:
      "Solicitação de exames e cirurgias odontológicas",

    prefixoCodigo:
      "SE",

    nomeDocumento:
      "Solicitação de Exames e Cirurgias",
  },

  ATESTADO: {
    tipo:
      "ATESTADO",

    codigoTipoDocumento:
      "ATESTADO_ODONTOLOGICO",

    tituloPadrao:
      "Atestado odontológico",

    prefixoCodigo:
      "AT",

    nomeDocumento:
      "Atestado Odontológico",
  },
});

function criarErro(
  mensagem,
  statusCode,
  codigo,
  detalhes = undefined,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  erro.codigo =
    codigo;

  erro.detalhes =
    detalhes;

  return erro;
}

function texto(
  valor,
  padrao = "",
) {
  const normalizado =
    String(
      valor ??
      "",
    ).trim();

  return normalizado ||
    padrao;
}

function escaparHtml(
  valor,
) {
  return String(
    valor ??
    "",
  )
    .replace(
      /&/g,
      "&amp;",
    )
    .replace(
      /</g,
      "&lt;",
    )
    .replace(
      />/g,
      "&gt;",
    )
    .replace(
      /"/g,
      "&quot;",
    )
    .replace(
      /'/g,
      "&#039;",
    );
}

function escaparHtmlComQuebras(
  valor,
) {
  return escaparHtml(
    texto(
      valor,
    ),
  ).replace(
    /\r?\n/g,
    "<br>",
  );
}

function formatarData(
  valor,
) {
  const data =
    valor instanceof Date
      ? valor
      : new Date(
          valor,
        );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",
    },
  ).format(
    data,
  );
}

function montarRegistroProfissional(
  profissional,
) {
  const conselho =
    texto(
      profissional
        ?.conselhoProfissional,
  );

  const numero =
    texto(
      profissional
        ?.numeroRegistroProfissional,
  );

  const uf =
    texto(
      profissional
        ?.ufRegistroProfissional,
  );

  return [
    conselho,
    numero,
    uf,
  ]
    .filter(
      Boolean,
    )
    .join(
      " ",
    );
}

function montarCabecalho({
  tituloDocumento,
  prescricao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  const identidade =
    identidadeClinica ||
    resolverIdentidadeClinica({
      configuracaoClinica: { nomeSistema: nomeClinica },
      areaSistema: "ODONTOLOGIA",
    });
  return `
    <header style="padding-bottom:16px;border-bottom:2px solid #b99a60;text-align:center;">
      <h1 style="margin:0;font-size:22px;color:#111827;">
        ${escaparHtml(identidade.nome)}
      </h1>

      <p style="margin:5px 0 0;color:#4b5563;">
        ${escaparHtml(identidade.subtituloArea || "Odontologia")}
      </p>
      ${
        identidade.linhaContato
          ? `<p style="margin:3px 0 0;color:#4b5563;font-size:12px;">${escaparHtml(identidade.linhaContato)}</p>`
          : ""
      }
    </header>

    <section style="margin-top:24px;text-align:center;">
      <h2 style="margin:0;font-size:21px;letter-spacing:.05em;text-transform:uppercase;">
        ${escaparHtml(
          tituloDocumento,
        )}
      </h2>
    </section>

    <section style="margin-top:22px;padding:15px 17px;border:1px solid #d7dce2;border-radius:10px;background:#fafafa;">
      <p style="margin:0;">
        <strong>Paciente:</strong>
        ${escaparHtml(
          prescricao
            .paciente
            .nome,
        )}
      </p>

      <p style="margin:6px 0 0;">
        <strong>CPF:</strong>
        ${escaparHtml(
          texto(
            prescricao
              .paciente
              .cpf,
            "Não informado",
          ),
        )}
      </p>

      <p style="margin:6px 0 0;">
        <strong>Data de emissão:</strong>
        ${escaparHtml(
          formatarData(
            emitidaEm,
          ),
        )}
      </p>
    </section>
  `;
}

function montarRodape({
  profissional,
  codigoVerificacao,
}) {
  return `
    <section style="margin-top:58px;text-align:center;page-break-inside:avoid;">
      <div style="width:320px;max-width:100%;margin:0 auto;border-top:1px solid #374151;"></div>

      <strong style="display:block;margin-top:8px;">
        ${escaparHtml(
          profissional.nome,
        )}
      </strong>

      <span style="display:block;margin-top:3px;color:#4b5563;">
        ${escaparHtml(
          montarRegistroProfissional(
            profissional,
          ),
        )}
      </span>
    </section>

    <footer style="margin-top:38px;padding-top:12px;border-top:1px solid #d7dce2;color:#6b7280;font-size:10px;text-align:center;">

      <br>

    </footer>
  `;
}

function montarHtmlFormula({
  prescricao,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  const item =
    prescricao.itens.find(
      (
        itemAtual,
      ) =>
        itemAtual.tipo ===
        "FORMULA",
    ) ??
    prescricao.itens[0];

  const observacoes =
    texto(
      prescricao.observacoes,
    ) ||
    texto(
      item
        ?.observacoes,
    );

  return `
    <article style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;font-size:14px;line-height:1.55;">
      ${montarCabecalho({
        tituloDocumento:
          "Fórmula Odontológica",

        prescricao,
        emitidaEm,
        nomeClinica,
        identidadeClinica,
      })}

      <section style="margin-top:24px;">
        <h2 style="margin:0 0 8px;font-size:16px;">
          Identificação da fórmula
        </h2>

        <div style="padding:16px 18px;border:1px solid #d7dce2;border-radius:10px;page-break-inside:avoid;">
          <strong style="display:block;font-size:16px;color:#111827;">
            ${escaparHtml(
              item.nome,
            )}
          </strong>
        </div>
      </section>

      <section style="margin-top:20px;padding:16px 18px;border-radius:10px;background:#f8f6f1;">
        <strong style="display:block;margin-bottom:8px;">
          Composição
        </strong>

        <p style="margin:0;white-space:normal;">
          ${escaparHtmlComQuebras(
            prescricao.conteudoLivre,
          )}
        </p>
      </section>

      ${
        texto(
          item.instrucoes,
        )
          ? `
            <section style="margin-top:20px;padding:16px 18px;border:1px solid #d7dce2;border-radius:10px;">
              <strong style="display:block;margin-bottom:8px;">
                Modo de usar
              </strong>

              <p style="margin:0;">
                ${escaparHtmlComQuebras(
                  item.instrucoes,
                )}
              </p>
            </section>
          `
          : ""
      }

      ${
        observacoes
          ? `
            <section style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#f5f5f4;">
              <strong>
                Observações clínicas
              </strong>

              <p style="margin:7px 0 0;">
                ${escaparHtmlComQuebras(
                  observacoes,
                )}
              </p>
            </section>
          `
          : ""
      }

      ${montarRodape({
        profissional,
        codigoVerificacao,
      })}
    </article>
  `;
}

function montarHtmlItemSolicitacao(
  item,
  indice,
) {
  const tipoItem =
    item.tipo ===
    "CIRURGIA"
      ? "Procedimento cirúrgico"
      : "Exame";

  return `
    <section style="margin-top:14px;padding:16px 18px;border:1px solid #d7dce2;border-radius:10px;page-break-inside:avoid;">
      <span style="display:block;color:#8a713c;font-size:11px;font-weight:700;text-transform:uppercase;">
        ${escaparHtml(
          tipoItem,
        )} ${indice + 1}
      </span>

      <strong style="display:block;margin-top:5px;font-size:16px;color:#111827;">
        ${escaparHtml(
          item.nome,
        )}
      </strong>

      ${
        texto(
          item.instrucoes,
        )
          ? `
            <p style="margin:10px 0 0;">
              <strong>Indicação clínica ou instruções:</strong>
              ${escaparHtmlComQuebras(
                item.instrucoes,
              )}
            </p>
          `
          : ""
      }

      ${
        texto(
          item.observacoes,
        )
          ? `
            <p style="margin:8px 0 0;color:#4b5563;">
              <strong>Observações:</strong>
              ${escaparHtmlComQuebras(
                item.observacoes,
              )}
            </p>
          `
          : ""
      }
    </section>
  `;
}

function montarHtmlExamesCirurgias({
  prescricao,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  const itensHtml =
    prescricao.itens
      .map(
        montarHtmlItemSolicitacao,
      )
      .join(
        "",
      );

  return `
    <article style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;font-size:14px;line-height:1.55;">
      ${montarCabecalho({
        tituloDocumento:
          "Solicitação de Exames e Cirurgias",

        prescricao,
        emitidaEm,
        nomeClinica,
        identidadeClinica,
      })}

      <section style="margin-top:24px;">
        <h2 style="margin:0 0 8px;font-size:16px;">
          Itens solicitados
        </h2>

        ${itensHtml}
      </section>

      ${
        texto(
          prescricao.conteudoLivre,
        )
          ? `
            <section style="margin-top:20px;padding:16px 18px;border-radius:10px;background:#f8f6f1;">
              <strong style="display:block;margin-bottom:8px;">
                Orientações gerais e preparo
              </strong>

              <p style="margin:0;">
                ${escaparHtmlComQuebras(
                  prescricao.conteudoLivre,
                )}
              </p>
            </section>
          `
          : ""
      }

      ${
        texto(
          prescricao.observacoes,
        )
          ? `
            <section style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#f5f5f4;">
              <strong>
                Observações clínicas gerais
              </strong>

              <p style="margin:7px 0 0;">
                ${escaparHtmlComQuebras(
                  prescricao.observacoes,
                )}
              </p>
            </section>
          `
          : ""
      }

      ${montarRodape({
        profissional,
        codigoVerificacao,
      })}
    </article>
  `;
}

function montarHtmlAtestado({
  prescricao,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  const item =
    prescricao.itens.find(
      (
        itemAtual,
      ) =>
        itemAtual.tipo ===
        "ATESTADO",
    ) ??
    prescricao.itens[0];

  const finalidade =
    texto(
      item
        ?.nome,
      "Atendimento odontológico",
    );

  const periodo =
    texto(
      item
        ?.instrucoes,
    );

  const observacoes =
    texto(
      prescricao.observacoes,
    ) ||
    texto(
      item
        ?.observacoes,
    );

  return `
    <article style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;font-size:14px;line-height:1.65;">
      ${montarCabecalho({
        tituloDocumento:
          "Atestado Odontológico",

        prescricao,
        emitidaEm,
        nomeClinica,
        identidadeClinica,
      })}

      <section style="margin-top:30px;">
        <p style="margin:0;text-align:justify;font-size:15px;line-height:1.85;">
          ${escaparHtmlComQuebras(
            prescricao.conteudoLivre,
          )}
        </p>
      </section>

      <section style="margin-top:26px;padding:16px 18px;border:1px solid #d7dce2;border-radius:10px;page-break-inside:avoid;">
        <p style="margin:0;">
          <strong>
            Finalidade:
          </strong>

          ${escaparHtml(
            finalidade,
          )}
        </p>

        ${
          periodo
            ? `
              <p style="margin:10px 0 0;">
                <strong>
                  Período, horário ou afastamento:
                </strong>

                ${escaparHtmlComQuebras(
                  periodo,
                )}
              </p>
            `
            : ""
        }
      </section>

      ${
        observacoes
          ? `
            <section style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#f5f5f4;">
              <strong>
                Observações
              </strong>

              <p style="margin:7px 0 0;">
                ${escaparHtmlComQuebras(
                  observacoes,
                )}
              </p>
            </section>
          `
          : ""
      }

      ${montarRodape({
        profissional,
        codigoVerificacao,
      })}
    </article>
  `;
}
export function obterConfiguracaoEmissaoPrescritor(
  tipo,
) {
  const configuracao =
    configuracoesEmissao[
      tipo
    ];

  if (!configuracao) {
    throw criarErro(
      "O tipo da prescrição não possui emissão configurada.",
      422,
      "TIPO_PRESCRICAO_NAO_SUPORTADO",
      {
        tipo,
      },
    );
  }

  return configuracao;
}

export function validarRascunhoParaEmissao(
  rascunho,
) {
  const configuracao =
    obterConfiguracaoEmissaoPrescritor(
      rascunho.tipo,
    );

  if (
    rascunho.tipo ===
    "RECEITA"
  ) {
    if (
      rascunho.itens.length ===
      0
    ) {
      throw criarErro(
        "Inclua pelo menos um medicamento antes de emitir a receita.",
        422,
        "RECEITA_SEM_MEDICAMENTOS",
      );
    }

    const itemInvalido =
      rascunho.itens.find(
        (
          item,
        ) =>
          !texto(
            item.nome,
          ) ||
          !texto(
            item.posologia,
          ),
      );

    if (itemInvalido) {
      throw criarErro(
        "Todos os medicamentos precisam possuir nome e posologia antes da emissão.",
        422,
        "MEDICAMENTO_INCOMPLETO",
      );
    }
  }

  if (
    rascunho.tipo ===
    "FORMULA"
  ) {
    const itemFormula =
      rascunho.itens.find(
        (
          item,
        ) =>
          item.tipo ===
          "FORMULA",
      ) ??
      rascunho.itens[0];

    if (!itemFormula) {
      throw criarErro(
        "Inclua uma fórmula antes da emissão.",
        422,
        "FORMULA_SEM_ITEM",
      );
    }

    if (
      !texto(
        itemFormula.nome,
      ) ||
      !texto(
        rascunho.conteudoLivre,
      )
    ) {
      throw criarErro(
        "A fórmula precisa possuir identificação e composição completa antes da emissão.",
        422,
        "FORMULA_INCOMPLETA",
      );
    }
  }

  if (
    rascunho.tipo ===
    "EXAME_CIRURGIA"
  ) {
    if (
      rascunho.itens.length ===
      0
    ) {
      throw criarErro(
        "Inclua pelo menos um exame ou procedimento antes da emissão.",
        422,
        "SOLICITACAO_SEM_ITENS",
      );
    }

    const itemInvalido =
      rascunho.itens.find(
        (
          item,
        ) =>
          ![
            "EXAME",
            "CIRURGIA",
          ].includes(
            item.tipo,
          ) ||
          !texto(
            item.nome,
          ),
      );

    if (itemInvalido) {
      throw criarErro(
        "Todos os itens precisam possuir tipo e nome antes da emissão.",
        422,
        "ITEM_SOLICITACAO_INCOMPLETO",
      );
    }
  }

  if (
    rascunho.tipo ===
    "ATESTADO"
  ) {
    const itemAtestado =
      rascunho.itens.find(
        (
          item,
        ) =>
          item.tipo ===
          "ATESTADO",
      ) ??
      rascunho.itens[0];

    if (!itemAtestado) {
      throw criarErro(
        "Inclua os dados do atestado antes da emissão.",
        422,
        "ATESTADO_SEM_ITEM",
      );
    }

    if (
      !texto(
        itemAtestado.nome,
      ) ||
      !texto(
        rascunho.conteudoLivre,
      )
    ) {
      throw criarErro(
        "O atestado precisa possuir finalidade e texto completo antes da emissão.",
        422,
        "ATESTADO_INCOMPLETO",
      );
    }
  }

  return configuracao;
}

export function montarHtmlDocumentoPrescritor({
  prescricao,
  profissional,
  codigoVerificacao,
  emitidaEm,
  nomeClinica,
  identidadeClinica = null,
}) {
  if (
    prescricao.tipo ===
    "FORMULA"
  ) {
    return montarHtmlFormula({
      prescricao,
      profissional,
      codigoVerificacao,
      emitidaEm,
      nomeClinica,
      identidadeClinica,
    });
  }

  if (
    prescricao.tipo ===
    "EXAME_CIRURGIA"
  ) {
    return montarHtmlExamesCirurgias({
      prescricao,
      profissional,
      codigoVerificacao,
      emitidaEm,
      nomeClinica,
      identidadeClinica,
    });
  }

  if (
    prescricao.tipo ===
    "ATESTADO"
  ) {
    return montarHtmlAtestado({
      prescricao,
      profissional,
      codigoVerificacao,
      emitidaEm,
      nomeClinica,
      identidadeClinica,
    });
  }

  throw criarErro(
    "O gerador solicitado não suporta este tipo de documento.",
    422,
    "GERADOR_DOCUMENTO_NAO_SUPORTADO",
    {
      tipo:
        prescricao.tipo,
    },
  );
}