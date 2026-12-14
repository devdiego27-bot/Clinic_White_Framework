import type {
  CertificadoWindows,
} from "../../../services/documentos-pacientes";
// Default genérico só sem clínica: quem chama passa o nome real
// (nomeClinicaExibicao/identidadeClinicaExibicao do tenant).
import { NOME_SISTEMA_GENERICO } from "../../../utils/identidade-clinica";

import type {
  Anamnese,
} from "../../../types/anamnese";

import type {
  Paciente,
} from "../../../types/paciente";

import {
  gerarPdfDocumento,
} from "../DocumentosPaciente/gerar-pdf-documento";

interface GerarPdfAnamneseParametros {
  anamnese:
    Anamnese;

  paciente:
    Paciente;

  nomeProfissional:
    string;

  nomeClinica?:
    string;

  // Identidade completa cadastrada (varredura 9): linha de contato
  // do cabeçalho e registro do responsável; omitidos sem cadastro.
  identidadeClinica?: { linhaContato?: string | null } | null;
  registroProfissional?: string | null;

  certificado?:
    CertificadoWindows | null;

  dataAssinatura?:
    Date | null;

  padraoAssinatura?:
    string;
}

const condicoesSaude = [
  ["diabetes", "Diabetes"],
  ["hipertensao", "Hipertensão"],
  ["cardiopatias", "Cardiopatias"],
  ["gestante", "Gestante"],
  ["lactante", "Lactante"],
  ["alergias", "Alergias"],
  ["epilepsia", "Epilepsia"],
  ["autoimunes", "Doenças autoimunes"],
  ["herpes", "Herpes"],
  ["hiv", "HIV"],
  ["hepatite", "Hepatite"],
  ["cancer", "Câncer"],
  ["tabagismo", "Tabagismo"],
  ["consumoAlcool", "Consumo de álcool"],
] as const;

const regioesFaciais = [
  ["frontal", "Frontal"],
  ["glabela", "Glabela"],
  ["olheiras", "Olheiras"],
  ["nariz", "Nariz"],
  ["malar", "Malar"],
  ["bigodeChines", "Bigode chinês"],
  ["mandibula", "Mandíbula"],
  ["queixo", "Queixo"],
  ["labios", "Lábios"],
  ["mento", "Mento"],
  ["pescoco", "Pescoço"],
  ["papada", "Papada"],
  ["pele", "Pele"],
  ["flacidez", "Flacidez"],
  ["assimetria", "Assimetria"],
] as const;

function escaparHtml(
  valor:
    unknown,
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

function texto(
  valor:
    unknown,

  padrao =
    "Não informado",
) {
  const resultado =
    String(
      valor ??
        "",
    ).trim();

  return resultado ||
    padrao;
}

function formatarData(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "Não informada";
  }

  const data =
    new Date(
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
      dateStyle:
        "short",

      timeZone:
        "UTC",
    },
  ).format(
    data,
  );
}

function formatarDataHora(
  valor:
    Date,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "medium",
    },
  ).format(
    valor,
  );
}

function obterItensMarcados(
  anamnese:
    Anamnese,

  itens:
    readonly (
      readonly [
        keyof Anamnese,
        string,
      ]
    )[],
) {
  return itens
    .filter(
      (
        [
          campo,
        ],
      ) =>
        Boolean(
          anamnese[
            campo
          ],
        ),
    )
    .map(
      (
        [
          ,
          nome,
        ],
      ) =>
        nome,
    );
}

function montarEtiquetas(
  itens:
    string[],
) {
  if (
    itens.length ===
      0
  ) {
    return `
      <p class="anamnese-pdf__vazio">
        Nenhuma condição informada.
      </p>
    `;
  }

  return `
    <div class="anamnese-pdf__etiquetas">
      ${itens
        .map(
          (
            item,
          ) => `
            <span>
              ${escaparHtml(
                item,
              )}
            </span>
          `,
        )
        .join(
          "",
        )}
    </div>
  `;
}

function montarCampoTexto(
  titulo:
    string,

  valor:
    unknown,
) {
  return `
    <section class="anamnese-pdf__campo">
      <strong>
        ${escaparHtml(
          titulo,
        )}
      </strong>

      <p>
        ${escaparHtml(
          texto(
            valor,
          ),
        ).replace(
          /\n/g,
          "<br>",
        )}
      </p>
    </section>
  `;
}

function montarComprovanteDigital(
  certificado:
    CertificadoWindows,

  dataAssinatura:
    Date,

  padrao:
    string,
) {
  return `
    <div class="anamnese-pdf__comprovante-digital">
      <span>
        Assinado de forma digital por
      </span>

      <strong>
        ${escaparHtml(
          texto(
            certificado.titular,
            "Profissional",
          ),
        )}
      </strong>

      <span>
        Emissor:
        ${escaparHtml(
          texto(
            certificado.emissor,
          ),
        )}
      </span>

      <span>
        Data:
        ${escaparHtml(
          formatarDataHora(
            dataAssinatura,
          ),
        )}
      </span>

      <span>
        ${escaparHtml(
          texto(
            padrao,
            "PAdES Baseline-B",
          )
            .replace(
              /_/g,
              " ",
            )
            .replace(
              /PADES BASELINE B/gi,
              "PAdES Baseline-B",
            ),
        )}
      </span>
    </div>
  `;
}

function montarHtmlAnamnese({
  anamnese,
  paciente,
  nomeProfissional,
  nomeClinica = NOME_SISTEMA_GENERICO,
  identidadeClinica,
  registroProfissional,
  certificado,
  dataAssinatura,
  padraoAssinatura,
}: GerarPdfAnamneseParametros) {
  const condicoes =
    obterItensMarcados(
      anamnese,
      condicoesSaude,
    );

  const regioes =
    obterItensMarcados(
      anamnese,
      regioesFaciais,
    );

  const comprovanteDigital =
    certificado &&
    dataAssinatura
      ? montarComprovanteDigital(
          certificado,
          dataAssinatura,
          padraoAssinatura ||
            certificado.padrao ||
            "PAdES Baseline-B",
        )
      : "";

  return `
    <article class="anamnese-pdf">
      <header class="anamnese-pdf__cabecalho">
        <div>
          <span>
            ${nomeClinica.toUpperCase()}
          </span>

          <strong>
            Harmonização Facial
          </strong>
          ${
            identidadeClinica?.linhaContato
              ? `<span>${escaparHtml(identidadeClinica.linhaContato)}</span>`
              : ""
          }
        </div>

        <div>
          <span>
            PRONTUÁRIO CLÍNICO
          </span>

          <strong>
            Anamnese
          </strong>
        </div>
      </header>

      <section class="anamnese-pdf__titulo">
        <h1>
          ANAMNESE CLÍNICA
        </h1>

        <p>
          Registro das condições de saúde e da avaliação facial.
        </p>
      </section>

      <section class="anamnese-pdf__identificacao">
        <h2>
          Identificação do paciente
        </h2>

        <div class="anamnese-pdf__grade">
          <div>
            <span>
              Nome
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  paciente.nome,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              CPF
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  paciente.cpf,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              RG
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  paciente.rg,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              Data de nascimento
            </span>

            <strong>
              ${escaparHtml(
                formatarData(
                  paciente.dataNascimento,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              Telefone
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  paciente.telefone ||
                    paciente.whatsapp,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              E-mail
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  paciente.email,
                ),
              )}
            </strong>
          </div>
        </div>
      </section>

      <section class="anamnese-pdf__identificacao">
        <h2>
          Dados do registro
        </h2>

        <div class="anamnese-pdf__grade">
          <div>
            <span>
              Data do preenchimento
            </span>

            <strong>
              ${escaparHtml(
                formatarData(
                  anamnese.dataPreenchimento,
                ),
              )}
            </strong>
          </div>

          <div>
            <span>
              Status
            </span>

            <strong>
              ${escaparHtml(
                anamnese.status,
              )}
            </strong>
          </div>

          <div>
            <span>
              Finalizada em
            </span>

            <strong>
              ${escaparHtml(
                anamnese.finalizadaEm
                  ? new Intl.DateTimeFormat(
                      "pt-BR",
                      {
                        dateStyle:
                          "short",

                        timeStyle:
                          "short",
                      },
                    ).format(
                      new Date(
                        anamnese.finalizadaEm,
                      ),
                    )
                  : "Não informada",
              )}
            </strong>
          </div>

          <div>
            <span>
              Profissional responsável
            </span>

            <strong>
              ${escaparHtml(
                texto(
                  nomeProfissional,
                  "Profissional responsável",
                ),
              )}
              ${
                registroProfissional
                  ? ` — ${escaparHtml(registroProfissional)}`
                  : ""
              }
            </strong>
          </div>

          <div>
            <span>
              Hash do conteúdo
            </span>

            <strong class="anamnese-pdf__hash">
              ${escaparHtml(
                texto(
                  anamnese.hashDocumento,
                  "Não informado",
                ),
              )}
            </strong>
          </div>
        </div>
      </section>

      <section class="anamnese-pdf__secao">
        <h2>
          Condições de saúde
        </h2>

        ${montarEtiquetas(
          condicoes,
        )}
      </section>

      <section class="anamnese-pdf__campos">
        ${montarCampoTexto(
          "Medicamentos em uso",
          anamnese.medicamentosUso,
        )}

        ${montarCampoTexto(
          "Cirurgias anteriores",
          anamnese.cirurgiasAnteriores,
        )}

        ${montarCampoTexto(
          "Procedimentos estéticos realizados",
          anamnese.procedimentosEsteticos,
        )}

        ${montarCampoTexto(
          "Descrição das alergias",
          anamnese.alergiasDescricao,
        )}
      </section>

      <section class="anamnese-pdf__secao">
        <h2>
          Avaliação facial
        </h2>

        ${montarEtiquetas(
          regioes,
        )}
      </section>

      <section class="anamnese-pdf__identificacao">
        <h2>
          Classificações clínicas
        </h2>

        <div class="anamnese-pdf__grade">
          <div>
            <span>
              Fototipo
            </span>

            <strong>
              ${escaparHtml(
                anamnese.fototipo
                  ? `Fototipo ${anamnese.fototipo}`
                  : "Não informado",
              )}
            </strong>
          </div>

          <div>
            <span>
              Classificação Glogau
            </span>

            <strong>
              ${escaparHtml(
                anamnese.classificacaoGlogau
                  ? `Glogau ${anamnese.classificacaoGlogau}`
                  : "Não informada",
              )}
            </strong>
          </div>
        </div>
      </section>

      ${montarCampoTexto(
        "Observações clínicas",
        anamnese.observacoes,
      )}

      <section class="anamnese-pdf__declaracao">
        <h2>
          Declaração
        </h2>

        <p>
          Declaro que as informações registradas nesta anamnese são verdadeiras
          e foram fornecidas para auxiliar a avaliação e o planejamento clínico.
        </p>
      </section>

      <section class="anamnese-pdf__assinaturas">
        <div class="anamnese-pdf__assinatura">
          <div class="anamnese-pdf__linha-assinatura"></div>

          <strong>
            PROFISSIONAL:
            ${escaparHtml(
              texto(
                nomeProfissional,
                "Profissional responsável",
              ),
            )}
          </strong>

          ${comprovanteDigital}
        </div>

        <div class="anamnese-pdf__assinatura">
          <div class="anamnese-pdf__linha-assinatura"></div>

          <strong>
            PACIENTE:
            ${escaparHtml(
              texto(
                paciente.nome,
              ),
            )}
          </strong>
        </div>
      </section>
    </article>
  `;
}

function criarElementoPdf(
  html:
    string,
) {
  const hospedeiro =
    document.createElement(
      "div",
    );

  hospedeiro.style.position =
    "fixed";

  hospedeiro.style.left =
    "-100000px";

  hospedeiro.style.top =
    "0";

  hospedeiro.style.width =
    "210mm";

  hospedeiro.style.background =
    "#ffffff";

  hospedeiro.style.pointerEvents =
    "none";

  hospedeiro.style.zIndex =
    "-10000";

  const pagina =
    document.createElement(
      "div",
    );

  pagina.innerHTML =
    html;

  pagina.style.width =
    "170mm";

  pagina.style.margin =
    "0 auto";

  pagina.style.background =
    "#ffffff";

  pagina.style.color =
    "#25231f";

  pagina.style.fontFamily =
    "Arial, Helvetica, sans-serif";

  pagina.style.fontSize =
    "11pt";

  pagina.style.lineHeight =
    "1.5";

  const estilo =
    document.createElement(
      "style",
    );

  estilo.textContent = `
    .anamnese-pdf {
      color: #25231f;
      display: grid;
      gap: 18px;
      width: 100%;
    }

    .anamnese-pdf * {
      box-sizing: border-box;
    }

    .anamnese-pdf h1,
    .anamnese-pdf h2,
    .anamnese-pdf p {
      margin: 0;
    }

    .anamnese-pdf__cabecalho {
      align-items: flex-end;
      border-bottom: 2px solid #b18b4d;
      display: flex;
      justify-content: space-between;
      padding-bottom: 12px;
    }

    .anamnese-pdf__cabecalho > div {
      display: grid;
      gap: 3px;
    }

    .anamnese-pdf__cabecalho > div:last-child {
      text-align: right;
    }

    .anamnese-pdf__cabecalho span {
      color: #8d6d38;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 0.12em;
    }

    .anamnese-pdf__cabecalho strong {
      font-size: 13pt;
    }

    .anamnese-pdf__titulo {
      padding: 8px 0;
      text-align: center;
    }

    .anamnese-pdf__titulo h1 {
      font-size: 19pt;
      letter-spacing: 0.05em;
    }

    .anamnese-pdf__titulo p {
      color: #6e685f;
      font-size: 9.5pt;
      margin-top: 5px;
    }

    .anamnese-pdf__identificacao,
    .anamnese-pdf__secao,
    .anamnese-pdf__campo,
    .anamnese-pdf__declaracao {
      border: 1px solid #ded8ce;
      border-radius: 8px;
      padding: 13px;
    }

    .anamnese-pdf h2 {
      color: #73572e;
      font-size: 11pt;
      margin-bottom: 10px;
      text-transform: uppercase;
    }

    .anamnese-pdf__grade {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .anamnese-pdf__grade > div {
      display: grid;
      gap: 3px;
    }

    .anamnese-pdf__grade span,
    .anamnese-pdf__campo > strong {
      color: #776f64;
      font-size: 8pt;
      text-transform: uppercase;
    }

    .anamnese-pdf__grade strong {
      font-size: 9.5pt;
      overflow-wrap: anywhere;
    }

    .anamnese-pdf__hash {
      font-family: Consolas, monospace;
      font-size: 7pt !important;
    }

    .anamnese-pdf__etiquetas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .anamnese-pdf__etiquetas span {
      background: #f3eee5;
      border: 1px solid #dfd2bb;
      border-radius: 999px;
      color: #624a27;
      font-size: 8pt;
      font-weight: 700;
      padding: 5px 8px;
    }

    .anamnese-pdf__vazio {
      color: #80786d;
      font-style: italic;
    }

    .anamnese-pdf__campos {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .anamnese-pdf__campo {
      display: grid;
      gap: 7px;
    }

    .anamnese-pdf__campo p {
      font-size: 9.5pt;
      overflow-wrap: anywhere;
      white-space: normal;
    }

    .anamnese-pdf__declaracao p {
      font-size: 9pt;
      text-align: justify;
    }

    .anamnese-pdf__assinaturas {
      display: grid;
      gap: 26px;
      margin-top: 14px;
    }

    .anamnese-pdf__assinatura {
      break-inside: avoid;
      display: grid;
      gap: 7px;
      page-break-inside: avoid;
    }

    .anamnese-pdf__linha-assinatura {
      border-top: 1px solid #272727;
      margin-top: 28px;
      width: 100%;
    }

    .anamnese-pdf__assinatura > strong {
      font-size: 8.5pt;
      overflow-wrap: anywhere;
    }

    .anamnese-pdf__comprovante-digital {
      background: transparent;
      border: 0;
      color: #111111;
      display: grid;
      font-size: 7.5pt;
      gap: 1px;
      line-height: 1.3;
      margin-top: 5px;
      max-width: 115mm;
      padding: 0;
    }

    .anamnese-pdf__comprovante-digital strong {
      font-size: 8pt;
      overflow-wrap: anywhere;
    }
  `;

  hospedeiro.appendChild(
    estilo,
  );

  hospedeiro.appendChild(
    pagina,
  );

  document.body.appendChild(
    hospedeiro,
  );

  return {
    hospedeiro,
    pagina,
  };
}

function nomeSeguro(
  valor:
    string,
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
      /^[-_]+|[-_]+$/g,
      "",
    )
    .toLowerCase();
}

export function criarNomeArquivoAnamnese(
  anamnese:
    Anamnese,

  paciente:
    Paciente,

  sufixo:
    string,
) {
  const nomePaciente =
    texto(
      paciente.nome,
      "paciente",
    );

  const data =
    anamnese
      .dataPreenchimento
      .slice(
        0,
        10,
      );

  return `${nomeSeguro(
    `anamnese-${nomePaciente}-${data}-${sufixo}`,
  )}.pdf`;
}

export function baixarBlobAnamnese(
  blob:
    Blob,

  nomeArquivo:
    string,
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
    1500,
  );
}

export async function gerarPdfAnamnese(
  parametros:
    GerarPdfAnamneseParametros,
) {
  const html =
    montarHtmlAnamnese(
      parametros,
    );

  const {
    hospedeiro,
    pagina,
  } =
    criarElementoPdf(
      html,
    );

  try {
    return await gerarPdfDocumento(
      pagina,
    );
  }
  finally {
    hospedeiro.remove();
  }
}