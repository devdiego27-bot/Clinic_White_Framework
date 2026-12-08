import type {
  CertificadoWindows,
} from "../../../../services/documentos-pacientes";

import type {
  AnamneseOdontologica,
} from "../../../../types/anamnese-odontologica";

import {
  gerarPdfDocumento,
} from "../../DocumentosPaciente/gerar-pdf-documento";

interface GerarPdfAnamneseOdontologicaParametros {
  anamnese:
    AnamneseOdontologica;

  nomeProfissional:
    string;

  nomeClinica?:
    string;

  certificado?:
    CertificadoWindows | null;

  dataAssinatura?:
    Date | null;

  padraoAssinatura?:
    string;
}

const condicoesGerais = [
  ["diabetes", "Diabetes"],
  ["hipertensao", "Hipertensão"],
  ["cardiopatias", "Cardiopatias"],
  ["gestante", "Gestante"],
  ["lactante", "Lactante"],
  ["epilepsia", "Epilepsia"],
  ["autoimunes", "Doenças autoimunes"],
  ["hiv", "HIV"],
  ["hepatite", "Hepatite"],
  ["cancer", "Câncer"],
  ["tabagismo", "Tabagismo"],
  ["consumoAlcool", "Consumo de álcool"],
] as const;

const alertasClinicos = [
  ["usaAnticoagulante", "Uso de anticoagulante"],
  ["possuiAlergias", "Possui alergias"],
  ["sangramentoExcessivo", "Sangramento excessivo"],
  ["reacaoAnestesia", "Reação anterior à anestesia"],
] as const;

const sintomasBucais = [
  ["sangramentoGengival", "Sangramento gengival"],
  ["sensibilidadeDentaria", "Sensibilidade dentária"],
  ["dorDentaria", "Dor dentária"],
  ["mauHalito", "Mau hálito"],
  ["bocaSeca", "Boca seca"],
  ["feridasBucais", "Feridas bucais"],
] as const;

const habitosCondicoes = [
  ["bruxismo", "Bruxismo"],
  ["apertamentoDentario", "Apertamento dentário"],
  ["usaProteseDentaria", "Uso de prótese dentária"],
  ["usaAparelhoOrtodontico", "Uso de aparelho ortodôntico"],
  ["respiracaoBucal", "Respiração bucal"],
] as const;

const condicoesAtm = [
  ["estalosAtm", "Estalos na ATM"],
  ["dorAtm", "Dor na ATM"],
  ["dificuldadeMastigacao", "Dificuldade de mastigação"],
  ["dificuldadeAberturaBoca", "Dificuldade para abrir a boca"],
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
    string |
    Date |
    null |
    undefined,
) {
  if (!valor) {
    return "Não informada";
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
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "medium",
    },
  ).format(
    data,
  );
}

function simNao(
  valor:
    boolean,
) {
  return valor
    ? "Sim"
    : "Não";
}

function obterItensMarcados(
  anamnese:
    AnamneseOdontologica,

  itens:
    readonly (
      readonly [
        keyof AnamneseOdontologica,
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
          rotulo,
        ],
      ) =>
        rotulo,
    );
}

function montarEtiquetas(
  itens:
    string[],

  textoVazio:
    string,
) {
  if (
    itens.length ===
      0
  ) {
    return `
      <p class="anamnese-odonto-pdf__vazio">
        ${escaparHtml(
          textoVazio,
        )}
      </p>
    `;
  }

  return `
    <div class="anamnese-odonto-pdf__etiquetas">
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
    <section class="anamnese-odonto-pdf__campo">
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

function montarItemGrade(
  titulo:
    string,

  valor:
    unknown,
) {
  return `
    <div>
      <span>
        ${escaparHtml(
          titulo,
        )}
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

function montarComprovanteDigital(
  certificado:
    CertificadoWindows,

  dataAssinatura:
    Date,

  padrao:
    string,
) {
  return `
    <div class="anamnese-odonto-pdf__comprovante-digital">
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

function montarHtmlAnamneseOdontologica({
  anamnese,
  nomeProfissional,
  nomeClinica = "Sistema da clínica",
  certificado,
  dataAssinatura,
  padraoAssinatura,
}: GerarPdfAnamneseOdontologicaParametros) {
  const paciente =
    anamnese.paciente;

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

  const condicoes =
    obterItensMarcados(
      anamnese,
      condicoesGerais,
    );

  const alertas =
    obterItensMarcados(
      anamnese,
      alertasClinicos,
    );

  const sintomas =
    obterItensMarcados(
      anamnese,
      sintomasBucais,
    );

  const habitos =
    obterItensMarcados(
      anamnese,
      habitosCondicoes,
    );

  const atm =
    obterItensMarcados(
      anamnese,
      condicoesAtm,
    );

  return `
    <article class="anamnese-odonto-pdf">
      <header class="anamnese-odonto-pdf__cabecalho">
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
            PRONTUÁRIO ODONTOLÓGICO
          </span>

          <strong>
            Anamnese clínica
          </strong>
        </div>
      </header>

      <section class="anamnese-odonto-pdf__titulo">
        <h1>
          ANAMNESE ODONTOLÓGICA
        </h1>

        <p>
          Registro das condições sistêmicas, histórico odontológico,
          hábitos e avaliação da saúde bucal.
        </p>
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Identificação do paciente
        </h2>

        <div class="anamnese-odonto-pdf__grade">
          ${montarItemGrade(
            "Nome",
            paciente.nome,
          )}

          ${montarItemGrade(
            "CPF",
            paciente.cpf,
          )}

          ${montarItemGrade(
            "Data de nascimento",
            formatarData(
              paciente.dataNascimento,
            ),
          )}

          ${montarItemGrade(
            "Telefone",
            paciente.telefone ||
              paciente.whatsapp,
          )}
        </div>
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Dados do registro
        </h2>

        <div class="anamnese-odonto-pdf__grade">
          ${montarItemGrade(
            "Data do preenchimento",
            formatarData(
              anamnese.dataPreenchimento,
            ),
          )}

          ${montarItemGrade(
            "Versão",
            anamnese.versao,
          )}

          ${montarItemGrade(
            "Status",
            anamnese.status,
          )}

          ${montarItemGrade(
            "Finalizada em",
            formatarDataHora(
              anamnese.finalizadaEm,
            ),
          )}

          ${montarItemGrade(
            "Profissional responsável",
            anamnese.profissionalNome ||
              nomeProfissional,
          )}

          <div>
            <span>
              Hash do documento
            </span>

            <strong class="anamnese-odonto-pdf__hash">
              ${escaparHtml(
                texto(
                  anamnese.hashDocumento,
                ),
              )}
            </strong>
          </div>
        </div>
      </section>

      <section class="anamnese-odonto-pdf__campos">
        ${montarCampoTexto(
          "Queixa principal",
          anamnese.queixaPrincipal,
        )}

        ${montarCampoTexto(
          "Histórico odontológico",
          anamnese.historicoOdontologico,
        )}

        ${montarCampoTexto(
          "Última consulta odontológica",
          formatarData(
            anamnese.ultimaConsultaOdontologica,
          ),
        )}

        ${montarCampoTexto(
          "Tratamentos odontológicos anteriores",
          anamnese.tratamentosOdontologicosAnteriores,
        )}
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Condições gerais de saúde
        </h2>

        ${montarEtiquetas(
          condicoes,
          "Nenhuma condição geral foi marcada.",
        )}
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Alertas clínicos
        </h2>

        ${montarEtiquetas(
          alertas,
          "Nenhum alerta clínico foi marcado.",
        )}
      </section>

      <section class="anamnese-odonto-pdf__campos">
        ${montarCampoTexto(
          "Medicamentos em uso",
          anamnese.medicamentosUso,
        )}

        ${montarCampoTexto(
          "Cirurgias anteriores",
          anamnese.cirurgiasAnteriores,
        )}

        ${montarCampoTexto(
          "Descrição das alergias",
          anamnese.alergiasDescricao,
        )}

        ${montarCampoTexto(
          "Reação à anestesia",
          anamnese.reacaoAnestesiaDescricao,
        )}

        ${montarCampoTexto(
          "Observações de saúde",
          anamnese.observacoesSaude,
        )}
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Higiene e sintomas bucais
        </h2>

        <div class="anamnese-odonto-pdf__grade anamnese-odonto-pdf__grade--compacta">
          ${montarItemGrade(
            "Frequência de escovação",
            anamnese.frequenciaEscovacao,
          )}

          ${montarItemGrade(
            "Usa fio dental",
            simNao(
              anamnese.usaFioDental,
            ),
          )}

          ${montarItemGrade(
            "Intensidade da dor",
            anamnese.dorIntensidade ===
              null
              ? "Não informada"
              : `${anamnese.dorIntensidade}/10`,
          )}

          ${montarItemGrade(
            "Localização da dor",
            anamnese.dorLocalizacao,
          )}
        </div>

        <div class="anamnese-odonto-pdf__espaco-superior">
          ${montarEtiquetas(
            sintomas,
            "Nenhum sintoma bucal foi marcado.",
          )}
        </div>
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          Hábitos e condições odontológicas
        </h2>

        ${montarEtiquetas(
          habitos,
          "Nenhum hábito ou condição foi marcado.",
        )}

        <div class="anamnese-odonto-pdf__espaco-superior">
          ${montarCampoTexto(
            "Outros hábitos bucais",
            anamnese.habitosBucais,
          )}
        </div>
      </section>

      <section class="anamnese-odonto-pdf__bloco">
        <h2>
          ATM e função mastigatória
        </h2>

        ${montarEtiquetas(
          atm,
          "Nenhuma alteração de ATM ou função foi marcada.",
        )}
      </section>

      ${montarCampoTexto(
        "Observações clínicas finais",
        anamnese.observacoes,
      )}

      <section class="anamnese-odonto-pdf__declaracao">
        <h2>
          Declaração
        </h2>

        <p>
          Declaro que as informações registradas nesta anamnese são
          verdadeiras e foram fornecidas para auxiliar o diagnóstico,
          o planejamento e a realização segura do tratamento odontológico.
          Comprometo-me a informar alterações relevantes em meu estado de saúde.
        </p>
      </section>

      <section class="anamnese-odonto-pdf__assinaturas">
        <div class="anamnese-odonto-pdf__assinatura">
          <div class="anamnese-odonto-pdf__linha-assinatura"></div>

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

        <div class="anamnese-odonto-pdf__assinatura">
          <div class="anamnese-odonto-pdf__linha-assinatura"></div>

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
    "10.5pt";

  pagina.style.lineHeight =
    "1.45";

  const estilo =
    document.createElement(
      "style",
    );

  estilo.textContent = `
    .anamnese-odonto-pdf {
      color: #25231f;
      display: grid;
      gap: 16px;
      width: 100%;
    }

    .anamnese-odonto-pdf * {
      box-sizing: border-box;
    }

    .anamnese-odonto-pdf h1,
    .anamnese-odonto-pdf h2,
    .anamnese-odonto-pdf p {
      margin: 0;
    }

    .anamnese-odonto-pdf__cabecalho {
      align-items: flex-end;
      border-bottom: 2px solid #b18b4d;
      display: flex;
      justify-content: space-between;
      padding-bottom: 12px;
    }

    .anamnese-odonto-pdf__cabecalho > div {
      display: grid;
      gap: 3px;
    }

    .anamnese-odonto-pdf__cabecalho > div:last-child {
      text-align: right;
    }

    .anamnese-odonto-pdf__cabecalho span {
      color: #8d6d38;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 0.12em;
    }

    .anamnese-odonto-pdf__cabecalho strong {
      font-size: 13pt;
    }

    .anamnese-odonto-pdf__titulo {
      padding: 8px 0;
      text-align: center;
    }

    .anamnese-odonto-pdf__titulo h1 {
      font-size: 18pt;
      letter-spacing: 0.05em;
    }

    .anamnese-odonto-pdf__titulo p {
      color: #6e685f;
      font-size: 9pt;
      margin-top: 5px;
    }

    .anamnese-odonto-pdf__bloco,
    .anamnese-odonto-pdf__campo,
    .anamnese-odonto-pdf__declaracao {
      border: 1px solid #ded8ce;
      border-radius: 8px;
      break-inside: avoid;
      padding: 12px;
      page-break-inside: avoid;
    }

    .anamnese-odonto-pdf h2 {
      color: #73572e;
      font-size: 10.5pt;
      margin-bottom: 9px;
      text-transform: uppercase;
    }

    .anamnese-odonto-pdf__grade {
      display: grid;
      gap: 9px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .anamnese-odonto-pdf__grade--compacta {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .anamnese-odonto-pdf__grade > div {
      display: grid;
      gap: 3px;
    }

    .anamnese-odonto-pdf__grade span,
    .anamnese-odonto-pdf__campo > strong {
      color: #776f64;
      font-size: 7.8pt;
      text-transform: uppercase;
    }

    .anamnese-odonto-pdf__grade strong {
      font-size: 9pt;
      overflow-wrap: anywhere;
    }

    .anamnese-odonto-pdf__hash {
      font-family: Consolas, monospace;
      font-size: 6.8pt !important;
    }

    .anamnese-odonto-pdf__etiquetas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .anamnese-odonto-pdf__etiquetas span {
      background: #f3eee5;
      border: 1px solid #dfd2bb;
      border-radius: 999px;
      color: #624a27;
      font-size: 7.8pt;
      font-weight: 700;
      padding: 5px 8px;
    }

    .anamnese-odonto-pdf__vazio {
      color: #80786d;
      font-size: 9pt;
      font-style: italic;
    }

    .anamnese-odonto-pdf__campos {
      display: grid;
      gap: 9px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .anamnese-odonto-pdf__campo {
      display: grid;
      gap: 7px;
    }

    .anamnese-odonto-pdf__campo p {
      font-size: 9pt;
      overflow-wrap: anywhere;
      white-space: normal;
    }

    .anamnese-odonto-pdf__espaco-superior {
      margin-top: 10px;
    }

    .anamnese-odonto-pdf__espaco-superior
      .anamnese-odonto-pdf__campo {
      border: 0;
      padding: 0;
    }

    .anamnese-odonto-pdf__declaracao p {
      font-size: 8.8pt;
      text-align: justify;
    }

    .anamnese-odonto-pdf__assinaturas {
      display: grid;
      gap: 26px;
      margin-top: 14px;
    }

    .anamnese-odonto-pdf__assinatura {
      break-inside: avoid;
      display: grid;
      gap: 7px;
      page-break-inside: avoid;
    }

    .anamnese-odonto-pdf__linha-assinatura {
      border-top: 1px solid #272727;
      margin-top: 28px;
      width: 100%;
    }

    .anamnese-odonto-pdf__assinatura > strong {
      font-size: 8.5pt;
      overflow-wrap: anywhere;
    }

    .anamnese-odonto-pdf__comprovante-digital {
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

    .anamnese-odonto-pdf__comprovante-digital strong {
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

export function criarNomeArquivoAnamneseOdontologica(
  anamnese:
    AnamneseOdontologica,

  sufixo:
    string,
) {
  const nomePaciente =
    texto(
      anamnese.paciente
        ?.nome,
      "paciente",
    );

  const data =
    texto(
      anamnese.dataPreenchimento,
      new Date()
        .toISOString(),
    ).slice(
      0,
      10,
    );

  return `${nomeSeguro(
    [
      "anamnese-odontologica",
      nomePaciente,
      data,
      `v${anamnese.versao}`,
      sufixo,
    ].join(
      "-",
    ),
  )}.pdf`;
}

export function baixarBlobAnamneseOdontologica(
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

export async function gerarPdfAnamneseOdontologica(
  parametros:
    GerarPdfAnamneseOdontologicaParametros,
) {
  const html =
    montarHtmlAnamneseOdontologica(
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