import type {
  CertificadoWindows,
} from "../../../services/documentos-pacientes";

import type {
  EvolucaoClinica,
  TipoEvolucaoClinica,
} from "../../../types/evolucao";

import type {
  Paciente,
} from "../../../types/paciente";

import {
  gerarPdfDocumento,
} from "../DocumentosPaciente/gerar-pdf-documento";

/*
 * GERADOR_PDF_EVOLUCAO_CLINICA
 */

interface GerarPdfEvolucaoParametros {
  evolucao: EvolucaoClinica;
  paciente: Paciente;

  certificado?:
    | Partial<CertificadoWindows>
    | null;

  dataAssinatura?:
    | Date
    | string
    | null;

  padraoAssinatura?: string;

  nomeClinica?: string;
}

const nomesTipo: Record<
  TipoEvolucaoClinica,
  string
> = {
  AVALIACAO:
    "Avaliação",

  PROCEDIMENTO:
    "Procedimento",

  RETORNO:
    "Retorno",

  INTERCORRENCIA:
    "Intercorrência",

  OBSERVACAO:
    "Observação",
};

const nomesStatus: Record<
  EvolucaoClinica["status"],
  string
> = {
  RASCUNHO:
    "Rascunho",

  FINALIZADA:
    "Finalizada",

  ASSINADA:
    "Assinada digitalmente",

  CANCELADA:
    "Cancelada",
};

function escaparHtml(
  valor: unknown,
) {
  return String(
    valor ?? "",
  )
    .replaceAll(
      "&",
      "&amp;",
    )
    .replaceAll(
      "<",
      "&lt;",
    )
    .replaceAll(
      ">",
      "&gt;",
    )
    .replaceAll(
      '"',
      "&quot;",
    )
    .replaceAll(
      "'",
      "&#039;",
    );
}

function texto(
  valor: unknown,
  valorPadrao =
    "Não informado",
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return valorPadrao;
  }

  const resultado =
    String(
      valor,
    ).trim();

  return resultado ||
    valorPadrao;
}

function formatarData(
  valor:
    | string
    | Date
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
  }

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
    return String(
      valor,
    );
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function formatarDataHora(
  valor:
    | string
    | Date
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
  }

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
    return String(
      valor,
    );
  }

  return data.toLocaleString(
    "pt-BR",
  );
}

function montarCampo(
  rotulo: string,
  valor: unknown,
) {
  return `
    <div class="evolucao-pdf__campo">
      <span>
        ${escaparHtml(rotulo)}
      </span>

      <strong>
        ${escaparHtml(
          texto(
            valor,
          ),
        )}
      </strong>
    </div>
  `;
}

function montarCampoLongo(
  rotulo: string,
  valor: unknown,
) {
  return `
    <section class="evolucao-pdf__campo-longo">
      <h3>
        ${escaparHtml(rotulo)}
      </h3>

      <p>
        ${escaparHtml(
          texto(
            valor,
          ),
        ).replaceAll(
          "\n",
          "<br />",
        )}
      </p>
    </section>
  `;
}

function montarComprovanteDigital(
  evolucao: EvolucaoClinica,
  certificado:
    | Partial<CertificadoWindows>
    | null,
  dataAssinatura:
    | Date
    | string
    | null,
  padraoAssinatura: string,
) {
  const titular =
    certificado?.titular ||
    evolucao.certificadoTitular ||
    evolucao.profissionalNome ||
    "Profissional responsável";

  const emissor =
    certificado?.emissor ||
    evolucao.certificadoEmissor;

  const thumbprint =
    certificado?.thumbprint ||
    evolucao.certificadoThumbprint;

  const padrao =
    padraoAssinatura ||
    certificado?.padrao ||
    evolucao.assinaturaPadrao ||
    "PAdES";

  const data =
    dataAssinatura ||
    evolucao.assinadoProfissionalEm;

  return `
    <section class="evolucao-pdf__assinatura-digital">
      <div class="evolucao-pdf__assinatura-icone">
        ✓
      </div>

      <div>
        <span>
          DOCUMENTO ASSINADO DIGITALMENTE
        </span>

        <strong>
          ${escaparHtml(
            texto(
              titular,
            ),
          )}
        </strong>

        <p>
          Emissor:
          ${escaparHtml(
            texto(
              emissor,
            ),
          )}
        </p>

        <p>
          Certificado:
          ${escaparHtml(
            texto(
              thumbprint,
            ),
          )}
        </p>

        <p>
          Padrão:
          ${escaparHtml(
            texto(
              padrao,
            ),
          )}
        </p>

        <p>
          Data e hora:
          ${escaparHtml(
            formatarDataHora(
              data,
            ),
          )}
        </p>
      </div>
    </section>
  `;
}

function montarHtmlEvolucao({
  evolucao,
  paciente,
  certificado = null,
  dataAssinatura = null,
  padraoAssinatura = "",
  nomeClinica = "Sistema da clínica",
}: GerarPdfEvolucaoParametros) {
  const dadosPaciente =
    paciente as Paciente & {
      cpf?:
        | string
        | null;

      dataNascimento?:
        | string
        | Date
        | null;

      telefone?:
        | string
        | null;

      whatsapp?:
        | string
        | null;
    };

  const telefone =
    dadosPaciente.whatsapp ||
    dadosPaciente.telefone;

  const comprovanteDigital =
    evolucao.status ===
      "ASSINADA" ||
    Boolean(
      certificado,
    )
      ? montarComprovanteDigital(
          evolucao,
          certificado,
          dataAssinatura,
          padraoAssinatura,
        )
      : "";

  const cancelamento =
    evolucao.status ===
      "CANCELADA"
      ? `
        <section class="evolucao-pdf__cancelamento">
          <h2>
            Registro cancelado
          </h2>

          <p>
            <strong>
              Data do cancelamento:
            </strong>

            ${escaparHtml(
              formatarDataHora(
                evolucao.canceladaEm,
              ),
            )}
          </p>

          <p>
            <strong>
              Motivo:
            </strong>

            ${escaparHtml(
              texto(
                evolucao.motivoCancelamento,
              ),
            )}
          </p>

          <p>
            O registro original permanece preservado
            no histórico clínico.
          </p>
        </section>
      `
      : "";

  return `
    <article class="evolucao-pdf">
      <header class="evolucao-pdf__cabecalho">
        <div>
          <span>
            ${nomeClinica.toUpperCase()}
          </span>

          <strong>
            Odontologia e Estética
          </strong>
        </div>

        <div>
          <span>
            PRONTUÁRIO ELETRÔNICO
          </span>

          <strong>
            Evolução Clínica
          </strong>
        </div>
      </header>

      <section class="evolucao-pdf__titulo">
        <h1>
          EVOLUÇÃO CLÍNICA
        </h1>

        <p>
          Registro:
          ${escaparHtml(
            evolucao.id,
          )}
        </p>
      </section>

      <section class="evolucao-pdf__secao">
        <h2>
          Identificação do paciente
        </h2>

        <div class="evolucao-pdf__grade">
          ${montarCampo(
            "Paciente",
            paciente.nome,
          )}

          ${montarCampo(
            "CPF",
            dadosPaciente.cpf,
          )}

          ${montarCampo(
            "Data de nascimento",
            formatarData(
              dadosPaciente.dataNascimento,
            ),
          )}

          ${montarCampo(
            "Telefone",
            telefone,
          )}
        </div>
      </section>

      <section class="evolucao-pdf__secao">
        <h2>
          Dados do registro
        </h2>

        <div class="evolucao-pdf__grade">
          ${montarCampo(
            "Data da evolução",
            formatarData(
              evolucao.data,
            ),
          )}

          ${montarCampo(
            "Tipo",
            nomesTipo[
              evolucao.tipo
            ],
          )}

          ${montarCampo(
            "Status",
            nomesStatus[
              evolucao.status
            ],
          )}

          ${montarCampo(
            "Profissional responsável",
            evolucao.profissionalNome,
          )}

          ${montarCampo(
            "Título",
            evolucao.titulo,
          )}

          ${montarCampo(
            "Próximo retorno",
            formatarData(
              evolucao.proximoRetorno,
            ),
          )}
        </div>
      </section>

      <section class="evolucao-pdf__secao">
        <h2>
          Informações clínicas
        </h2>

        ${montarCampoLongo(
          "Descrição clínica",
          evolucao.descricao,
        )}

        ${montarCampoLongo(
          "Produtos utilizados",
          evolucao.produtosUtilizados,
        )}

        ${montarCampoLongo(
          "Referências das fotos",
          evolucao.fotos,
        )}

        ${montarCampoLongo(
          "Observações adicionais",
          evolucao.observacoes,
        )}
      </section>

      <section class="evolucao-pdf__secao">
        <h2>
          Integridade do registro
        </h2>

        <div class="evolucao-pdf__grade">
          ${montarCampo(
            "Finalizada em",
            formatarDataHora(
              evolucao.finalizadaEm,
            ),
          )}

          ${montarCampo(
            "Assinada em",
            formatarDataHora(
              evolucao.assinadoProfissionalEm,
            ),
          )}

          ${montarCampo(
            "Criada em",
            formatarDataHora(
              evolucao.createdAt,
            ),
          )}

          ${montarCampo(
            "Última atualização",
            formatarDataHora(
              evolucao.updatedAt,
            ),
          )}
        </div>

        <div class="evolucao-pdf__hash">
          <span>
            HASH DE INTEGRIDADE
          </span>

          <strong>
            ${escaparHtml(
              texto(
                evolucao.hashDocumento,
              ),
            )}
          </strong>
        </div>
      </section>

      ${cancelamento}

      ${comprovanteDigital}

      <footer class="evolucao-pdf__rodape">
        <p>
          Documento gerado pelo sistema em
          ${escaparHtml(
            formatarDataHora(
              new Date(),
            ),
          )}.
        </p>

        <p>
          Este documento representa o registro eletrônico
          armazenado no prontuário do paciente.
        </p>
      </footer>
    </article>
  `;
}

function criarElementoPdf(
  html: string,
) {
  const container =
    document.createElement(
      "div",
    );

  container.setAttribute(
    "aria-hidden",
    "true",
  );

  container.style.position =
    "fixed";

  container.style.left =
    "-100000px";

  container.style.top =
    "0";

  container.style.width =
    "794px";

  container.style.background =
    "#ffffff";

  container.style.zIndex =
    "-1";

  const estilo =
    document.createElement(
      "style",
    );

  estilo.textContent = `
    .evolucao-pdf {
      background: #ffffff;
      color: #292722;
      display: grid;
      font-family: Arial, Helvetica, sans-serif;
      gap: 18px;
      line-height: 1.45;
      padding: 38px 42px;
      width: 794px;
    }

    .evolucao-pdf,
    .evolucao-pdf * {
      box-sizing: border-box;
    }

    .evolucao-pdf h1,
    .evolucao-pdf h2,
    .evolucao-pdf h3,
    .evolucao-pdf p {
      margin: 0;
    }

    .evolucao-pdf__cabecalho {
      align-items: flex-end;
      border-bottom: 3px solid #b18b4d;
      display: flex;
      justify-content: space-between;
      padding-bottom: 13px;
    }

    .evolucao-pdf__cabecalho > div {
      display: grid;
      gap: 3px;
    }

    .evolucao-pdf__cabecalho > div:last-child {
      text-align: right;
    }

    .evolucao-pdf__cabecalho span {
      color: #8a6b38;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.12em;
    }

    .evolucao-pdf__cabecalho strong {
      font-size: 17px;
    }

    .evolucao-pdf__titulo {
      padding: 4px 0 2px;
      text-align: center;
    }

    .evolucao-pdf__titulo h1 {
      font-size: 25px;
      letter-spacing: 0.06em;
    }

    .evolucao-pdf__titulo p {
      color: #777066;
      font-size: 11px;
      margin-top: 5px;
    }

    .evolucao-pdf__secao {
      break-inside: avoid;
      display: grid;
      gap: 12px;
    }

    .evolucao-pdf__secao > h2 {
      background: #f1eee7;
      border-left: 4px solid #b18b4d;
      color: #5c4b30;
      font-size: 15px;
      padding: 9px 12px;
    }

    .evolucao-pdf__grade {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .evolucao-pdf__campo {
      background: #faf9f6;
      border: 1px solid #ded8cc;
      border-radius: 7px;
      display: grid;
      gap: 5px;
      min-height: 62px;
      padding: 10px 12px;
    }

    .evolucao-pdf__campo span,
    .evolucao-pdf__campo-longo h3 {
      color: #76654a;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .evolucao-pdf__campo strong {
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    .evolucao-pdf__campo-longo {
      background: #faf9f6;
      border: 1px solid #ded8cc;
      border-radius: 7px;
      break-inside: avoid;
      display: grid;
      gap: 7px;
      padding: 12px 14px;
    }

    .evolucao-pdf__campo-longo p {
      font-size: 13px;
      white-space: normal;
    }

    .evolucao-pdf__hash {
      background: #f4f5f3;
      border: 1px dashed #879088;
      border-radius: 7px;
      display: grid;
      gap: 6px;
      padding: 11px 13px;
    }

    .evolucao-pdf__hash span {
      color: #59635c;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }

    .evolucao-pdf__hash strong {
      font-family: "Courier New", monospace;
      font-size: 10px;
      overflow-wrap: anywhere;
    }

    .evolucao-pdf__cancelamento {
      background: #fff2f2;
      border: 1px solid #d7a1a1;
      border-radius: 8px;
      break-inside: avoid;
      display: grid;
      gap: 8px;
      padding: 14px;
    }

    .evolucao-pdf__cancelamento h2 {
      color: #9b3434;
      font-size: 15px;
    }

    .evolucao-pdf__cancelamento p {
      font-size: 12px;
    }

    .evolucao-pdf__assinatura-digital {
      align-items: flex-start;
      background: #edf7f0;
      border: 1px solid #8eb39a;
      border-radius: 9px;
      break-inside: avoid;
      display: flex;
      gap: 13px;
      padding: 15px;
    }

    .evolucao-pdf__assinatura-icone {
      align-items: center;
      background: #36724f;
      border-radius: 50%;
      color: #ffffff;
      display: flex;
      flex: 0 0 34px;
      font-size: 19px;
      height: 34px;
      justify-content: center;
      width: 34px;
    }

    .evolucao-pdf__assinatura-digital > div:last-child {
      display: grid;
      gap: 4px;
    }

    .evolucao-pdf__assinatura-digital span {
      color: #326747;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }

    .evolucao-pdf__assinatura-digital strong {
      font-size: 15px;
    }

    .evolucao-pdf__assinatura-digital p {
      font-size: 11px;
      overflow-wrap: anywhere;
    }

    .evolucao-pdf__rodape {
      border-top: 1px solid #d8d2c6;
      color: #777067;
      display: grid;
      font-size: 9px;
      gap: 4px;
      padding-top: 10px;
      text-align: center;
    }
  `;

  container.appendChild(
    estilo,
  );

  const conteudo =
    document.createElement(
      "div",
    );

  conteudo.innerHTML =
    html;

  container.appendChild(
    conteudo,
  );

  document.body.appendChild(
    container,
  );

  const elemento =
    conteudo.firstElementChild;

  if (
    !(elemento instanceof HTMLElement)
  ) {
    container.remove();

    throw new Error(
      "Não foi possível montar o documento da evolução clínica.",
    );
  }

  return {
    container,
    elemento,
  };
}

export async function gerarPdfEvolucao(
  parametros: GerarPdfEvolucaoParametros,
) {
  const html =
    montarHtmlEvolucao(
      parametros,
    );

  const {
    container,
    elemento,
  } =
    criarElementoPdf(
      html,
    );

  try {
    return await gerarPdfDocumento(
      elemento,
    );
  }
  finally {
    container.remove();
  }
}

function limparNomeArquivo(
  valor: string,
) {
  return valor
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9_-]+/g,
      "-",
    )
    .replace(
      /-+/g,
      "-",
    )
    .replace(
      /^-|-$/g,
      "",
    )
    .toLowerCase();
}

export function criarNomeArquivoEvolucao(
  evolucao: EvolucaoClinica,
  paciente: Paciente,
  sufixo =
    "evolucao-clinica",
) {
  const nomePaciente =
    limparNomeArquivo(
      paciente.nome ||
        "paciente",
    );

  const dataEvolucao =
    evolucao.data
      .slice(
        0,
        10,
      )
      .replaceAll(
        "-",
        "",
      );

  return [
    sufixo,
    nomePaciente,
    dataEvolucao,
  ]
    .filter(
      Boolean,
    )
    .join(
      "-",
    ) +
    ".pdf";
}

export function baixarBlobEvolucao(
  blob: Blob,
  nomeArquivo: string,
) {
  const url =
    URL.createObjectURL(
      blob,
    );

  const link =
    document.createElement(
      "a",
    );

  link.href =
    url;

  link.download =
    nomeArquivo;

  document.body.appendChild(
    link,
  );

  link.click();
  link.remove();

  window.setTimeout(
    () => {
      URL.revokeObjectURL(
        url,
      );
    },
    1_000,
  );
}

export function visualizarBlobEvolucao(
  blob: Blob,
) {
  const url =
    URL.createObjectURL(
      blob,
    );

  const janela =
    window.open(
      url,
      "_blank",
      "noopener,noreferrer",
    );

  if (!janela) {
    URL.revokeObjectURL(
      url,
    );

    throw new Error(
      "O navegador bloqueou a abertura do PDF.",
    );
  }

  window.setTimeout(
    () => {
      URL.revokeObjectURL(
        url,
      );
    },
    60_000,
  );
}

/*
 * GERADOR_PDF_EVOLUCAO_CLINICA_FIM
 */