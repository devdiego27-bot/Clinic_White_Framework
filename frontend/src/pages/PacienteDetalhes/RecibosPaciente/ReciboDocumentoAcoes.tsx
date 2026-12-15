import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import api from "../../../services/api";

import {
  assinarPdfNoWindows,
  baixarPdfAssinadoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  registrarAssinaturaWindows,
  verificarAssinadorWindows,
} from "../../../services/documentos-pacientes";

import type {
  CertificadoWindows,
} from "../../../services/documentos-pacientes";

import {
  buscarRecibo,
} from "../../../services/recibos";

import type {
  ReciboPagamento,
} from "../../../types/recibos";

import {
  gerarPdfDocumento,
} from "../DocumentosPaciente/gerar-pdf-documento";
import { escolherOpcaoInterna } from "../../../utils/dialogo-interno";

interface ProfissionalRecibo {
  id: string;
  nome: string;
  profissao?: string | null;
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  ufRegistroProfissional?: string | null;
  especialidadeProfissional?: string | null;
}

interface DocumentoRecibo {
  id: string;
  profissionalId?: string | null;
  titulo: string;
  conteudoHtml: string;
  status: string;
  pdfUrl?: string | null;
  nomeArquivo?: string | null;
  hashDocumento?: string | null;
  assinadoProfissionalEm?: string | null;
  emitidoEm?: string | null;

  profissional?: ProfissionalRecibo | null;
}

interface Props {
  recibo: ReciboPagamento;

  onAtualizado:
    (
      recibo: ReciboPagamento,
    ) => void;

  // Emitir recibo gera e baixa o PDF na mesma ação (duas áreas):
  // o pai liga esta flag logo após emitir.
  baixarPdfAoEmitir?: boolean;
  onPdfProcessado?: () => void;
}

function documentoDoRecibo(
  recibo: ReciboPagamento,
) {
  return (
    recibo as unknown as {
      documentoEmitido?:
        DocumentoRecibo |
        null;
    }
  ).documentoEmitido ||
    null;
}

function limparMensagemInterna(mensagem: string) {
  // Código interno nunca aparece para a clínica.
  if (/RECIBO_PAGAMENTO/.test(mensagem)) {
    return "O recibo de pagamento ainda não está configurado nesta clínica. Avise o administrador para concluir a configuração.";
  }
  return mensagem
    .replace(/\b(ODONTOLOGIA|HARMONIZACAO)_EVOLUCAO\s*:\s*/gi, "")
    .replace(/\bdataValidade\b/g, "data de validade");
}

function mensagemErro(
  erro: unknown,
  fallback: string,
) {
  const detalhe =
    erro as {
      message?: string;

      response?: {
        data?: {
          erro?: string;
          mensagem?: string;
        };
      };
    };

  return limparMensagemInterna(
    detalhe.response?.data?.erro ||
      detalhe.response?.data?.mensagem ||
      detalhe.message ||
      fallback,
  );
}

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

function sanitizarHtml(
  html: string,
) {
  const parser =
    new DOMParser();

  const documento =
    parser.parseFromString(
      html,
      "text/html",
    );

  documento
    .querySelectorAll(
      "script, iframe, object, embed",
    )
    .forEach(
      (elemento) =>
        elemento.remove(),
    );

  documento
    .querySelectorAll(
      "*",
    )
    .forEach(
      (elemento) => {
        for (
          const atributo of
          Array.from(
            elemento.attributes,
          )
        ) {
          const nome =
            atributo.name
              .toLowerCase();

          const valor =
            atributo.value
              .trim()
              .toLowerCase();

          if (
            nome.startsWith(
              "on",
            )
          ) {
            elemento.removeAttribute(
              atributo.name,
            );
          }

          if (
            (
              nome === "href" ||
              nome === "src"
            ) &&
            valor.startsWith(
              "javascript:",
            )
          ) {
            elemento.removeAttribute(
              atributo.name,
            );
          }
        }
      },
    );

  return documento
    .body
    .innerHTML;
}

function montarSeloDigital(
  documento:
    DocumentoRecibo,

  certificado:
    CertificadoWindows,
) {
  const profissional =
    documento.profissional;

  const registro =
    [
      profissional
        ?.conselhoProfissional,

      profissional
        ?.numeroRegistroProfissional,

      profissional
        ?.ufRegistroProfissional,
    ]
      .filter(
        Boolean,
      )
      .join(
        " ",
      );

  const data =
    new Date()
      .toLocaleString(
        "pt-BR",
      );

  return `
    <section
      style="
        margin:0 0 14px 0;
        padding:10px 12px;
        border:1px solid #c9b37b;
        border-radius:8px;
        background:#fffdf7;
        font-family:Arial,Helvetica,sans-serif;
        color:#292929;
        text-align:center;
        overflow-wrap:anywhere;
      "
    >
      <div
        style="
          font-size:10px;
          font-weight:700;
          letter-spacing:.08em;
          color:#8a6c2d;
          margin-bottom:6px;
        "
      >
        ASSINATURA DIGITAL
      </div>

      <div
        style="
          font-size:13px;
          font-weight:700;
          margin-bottom:4px;
        "
      >
        ${escaparHtml(
          profissional?.nome ||
          certificado.titular,
        )}
      </div>

      ${
        registro
          ? `
            <div style="font-size:11px;margin-bottom:4px;">
              ${escaparHtml(
                registro,
              )}
            </div>
          `
          : ""
      }

      <div
        style="
          font-size:10px;
          line-height:1.45;
          color:#5d5d5d;
        "
      >
        Documento preparado em ${escaparHtml(
          data,
        )} para assinatura digital
        ICP-Brasil no padrão PAdES pelo
        Assinador.
      </div>

      <div
        style="
          margin-top:6px;
          font-size:9px;
          color:#777;
          overflow-wrap:anywhere;
        "
      >
        Certificado:
        ${escaparHtml(
          certificado.titular,
        )}
      </div>
    </section>
  `;
}

async function gerarPdfRecibo(
  documento:
    DocumentoRecibo,

  selo = "",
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

  const artigo =
    document.createElement(
      "article",
    );

  artigo.style.width =
    "210mm";

  artigo.style.minHeight =
    "297mm";

  artigo.style.boxSizing =
    "border-box";

  artigo.style.padding =
    "14mm";

  artigo.style.background =
    "#ffffff";

  artigo.style.color =
    "#252525";

  artigo.style.fontFamily =
    "Arial, Helvetica, sans-serif";

  artigo.innerHTML =
    sanitizarHtml(
      documento.conteudoHtml,
    );

  const campoAssinatura =
    artigo.querySelector<HTMLElement>(
      '[data-recibo-assinatura-profissional="true"]',
    ) ||
    Array.from(
      artigo.querySelectorAll<HTMLElement>(
        "div",
      ),
    ).find(
      (
        elemento,
      ) => {
        const estilo =
          (
            elemento.getAttribute(
              "style",
            ) || ""
          ).replace(
            /\\s/g,
            "",
          );

        return (
          estilo.includes(
            "width:320px",
          ) &&
          Boolean(
            elemento.querySelector(
              '[style*="border-top"]',
            ),
          )
        );
      },
    ) ||
    null;

  if (campoAssinatura) {
    campoAssinatura.style.marginLeft =
      "auto";

    campoAssinatura.style.marginRight =
      "auto";
  }

  if (selo) {
    if (!campoAssinatura) {
      throw new Error(
        "Não foi possível localizar o campo de assinatura do profissional no recibo.",
      );
    }

    campoAssinatura.insertAdjacentHTML(
      "afterbegin",
      selo,
    );
  }

  hospedeiro.appendChild(
    artigo,
  );

  document.body.appendChild(
    hospedeiro,
  );

  try {
    const pdf = await Promise.race([
      gerarPdfDocumento(artigo),
      new Promise<never>((_resolve, reject) =>
        window.setTimeout(
          () =>
            reject(
              new Error(
                "Tempo esgotado ao gerar o PDF do recibo. Tente novamente.",
              ),
            ),
          30000,
        ),
      ),
    ]);

    if (
      !(pdf instanceof Blob) ||
      pdf.size < 5
    ) {
      throw new Error(
        "Não foi possível gerar o PDF do recibo.",
      );
    }

    return pdf;
  }
  finally {
    hospedeiro.remove();
  }
}

function baixarBlob(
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
    () =>
      URL.revokeObjectURL(
        url,
      ),
    1000,
  );
}

function certificadoWindowsAptoParaAssinatura(
  certificado: CertificadoWindows,
) {
  return (
    certificado.situacao === "VALIDO" &&
    certificado.possuiChavePrivada &&
    certificado.permiteAssinatura &&
    Boolean(certificado.thumbprint)
  );
}

async function escolherCertificado(
  certificados:
    CertificadoWindows[],
) {
  if (
    certificados.length ===
    1
  ) {
    return certificados[0];
  }

  const lista =
    certificados
      .map(
        (
          certificado,
          indice,
        ) =>
          `${indice + 1} - ${
            certificado.titular ||
            certificado.thumbprint
          }`,
      )
      .join(
        "\n",
      );

  const resposta =
    await escolherOpcaoInterna({ titulo: "Escolha o certificado", opcoes: lista.split("\n").map((linha) => ({ valor: linha.split(" - ")[0].trim(), rotulo: linha })) });

  if (!resposta) {
    return null;
  }

  const indice =
    Number(
      resposta,
    ) - 1;

  if (
    !Number.isInteger(
      indice,
    ) ||
    !certificados[indice]
  ) {
    throw new Error(
      "Certificado selecionado inválido.",
    );
  }

  return certificados[indice];
}

export default function ReciboDocumentoAcoes({
  recibo,
  onAtualizado,
  baixarPdfAoEmitir = false,
  onPdfProcessado,
}: Props) {
  const {
    usuario,
  } =
    useAuth();

  const documento =
    documentoDoRecibo(
      recibo,
    );

  const perfil =
    usuario?.perfil;

  const podePreparar =
    perfil === "ADMIN" ||
    perfil === "RECEPCAO" ||
    perfil === "FINANCEIRO";

  const podeAssinar =
    (
      perfil === "ADMIN" ||
      perfil === "PROFISSIONAL"
    ) &&
    Boolean(
      documento,
    ) &&
    documento
      ?.profissionalId ===
      usuario?.id;

  const [
    profissionais,
    setProfissionais,
  ] =
    useState<
      ProfissionalRecibo[]
    >([]);

  const [
    profissionalId,
    setProfissionalId,
  ] =
    useState(
      "",
    );

  const [
    processando,
    setProcessando,
  ] =
    useState(
      "",
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [sucesso, setSucesso] = useState("");
  const [profissionaisCarregados, setProfissionaisCarregados] =
    useState(false);

  const nomeArquivo =
    useMemo(
      () =>
        `${recibo.numero ||
          "recibo"}.pdf`,
      [
        recibo.numero,
      ],
    );

  useEffect(
    () => {
      if (
        documento ||
        recibo.status !==
          "EMITIDO" ||
        !podePreparar
      ) {
        return;
      }

      let ativo =
        true;

      api
        .get(
          "/recibos/profissionais",
        )
        .then(
          (
            resposta,
          ) => {
            if (!ativo) {
              return;
            }

            const dados =
              resposta.data as
                | {
                    profissionais?:
                      ProfissionalRecibo[];
                  }
                | ProfissionalRecibo[];

            const lista =
              Array.isArray(
                dados,
              )
                ? dados
                : dados.profissionais ||
                  [];

            setProfissionais(
              lista,
            );
            setProfissionaisCarregados(true);

            if (
              lista.length ===
              1
            ) {
              setProfissionalId(
                lista[0].id,
              );
            }
          },
        )
        .catch(
          (
            falha,
          ) => {
            if (ativo) {
              setProfissionaisCarregados(true);
              setErro(
                mensagemErro(
                  falha,
                  "Não foi possível carregar os profissionais.",
                ),
              );
            }
          },
        );

      return () => {
        ativo =
          false;
      };
    },
    [
      documento,
      podePreparar,
      recibo.status,
    ],
  );

  async function atualizar() {
    const atualizado =
      await buscarRecibo(
        recibo.id,
      );

    onAtualizado(
      atualizado,
    );

    return atualizado;
  }

  async function prepararDocumento(profissionalEscolhido = profissionalId) {
    if (!profissionalEscolhido) {
      setSucesso("");
      setErro(
        profissionaisCarregados && profissionais.length === 0
          ? "Não foi possível gerar o PDF: nenhum profissional com profissão e registro profissional completo (conselho, número e UF) está cadastrado para esta área. Complete o cadastro do profissional em Usuários e tente novamente."
          : "Selecione o profissional responsável pelo recibo para gerar o PDF.",
      );

      return;
    }

    try {
      setErro(
        "",
      );

      setProcessando(
        "preparar",
      );

      await api.post(
        `/recibos/${encodeURIComponent(
          recibo.id,
        )}/documento`,
        {
          profissionalId: profissionalEscolhido,
        },
      );

      const atualizado =
        await atualizar();

      const documentoPreparado =
        documentoDoRecibo(
          atualizado,
        );

      if (!documentoPreparado) {
        throw new Error(
          "O documento foi preparado, mas não retornou os dados necessários para gerar o PDF.",
        );
      }

      // "Gerar PDF" baixa o PDF na mesma ação (antes só preparava o
      // documento e o usuário precisava clicar de novo em Baixar).
      const pdf = await gerarPdfRecibo(documentoPreparado);
      baixarBlob(pdf, nomeArquivo);
      setSucesso(
        `PDF do recibo ${recibo.numero || ""} gerado e baixado com sucesso.`.replace("  ", " "),
      );
    }
    catch (falha) {
      setErro(
        mensagemErro(
          falha,
          "Não foi possível preparar o PDF do recibo.",
        ),
      );
    }
    finally {
      setProcessando(
        "",
      );
    }
  }

  async function baixarPdf() {
    if (!documento) {
      return;
    }

    try {
      setErro(
        "",
      );

      setProcessando(
        "pdf",
      );

      const pdf =
        await gerarPdfRecibo(
          documento,
        );

      baixarBlob(
        pdf,
        nomeArquivo,
      );
      setSucesso(
        `PDF do recibo ${recibo.numero || ""} gerado e baixado com sucesso.`.replace("  ", " "),
      );
    }
    catch (falha) {
      setSucesso("");
      setErro(
        mensagemErro(
          falha,
          "Não foi possível gerar o PDF.",
        ),
      );
    }
    finally {
      setProcessando(
        "",
      );
    }
  }

  const tentouBaixarAoEmitir = useRef(false);

  // Emitiu -> gera e baixa o PDF sem segundo clique. Se houver mais
  // de um profissional elegível e nenhum selecionado, orienta a
  // escolher no seletor (o recibo já está emitido).
  useEffect(() => {
    if (
      !baixarPdfAoEmitir ||
      tentouBaixarAoEmitir.current ||
      recibo.status !== "EMITIDO" ||
      !podePreparar
    ) {
      return;
    }
    if (documento) {
      tentouBaixarAoEmitir.current = true;
      void baixarPdf().finally(() => onPdfProcessado?.());
      return;
    }
    if (!profissionaisCarregados) return;
    tentouBaixarAoEmitir.current = true;
    const escolhido =
      profissionalId ||
      (profissionais.length === 1 ? profissionais[0].id : "") ||
      profissionais.find((profissional) => profissional.id === usuario?.id)?.id ||
      "";
    if (escolhido) {
      setProfissionalId(escolhido);
      void prepararDocumento(escolhido).finally(() => onPdfProcessado?.());
    } else {
      setErro(
        profissionais.length === 0
          ? "Recibo emitido. Para baixar o PDF, complete o cadastro do profissional (profissão e registro completo) em Usuários e clique em Gerar PDF."
          : "Recibo emitido. Selecione o profissional responsável ao lado e clique em Gerar PDF para baixar.",
      );
      onPdfProcessado?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    baixarPdfAoEmitir,
    documento,
    podePreparar,
    profissionais,
    profissionaisCarregados,
    recibo.status,
  ]);

  async function assinar() {
    if (!documento) {
      return;
    }

    if (!podeAssinar) {
      setErro(
        "Este recibo está vinculado a outro profissional ou seu perfil não pode assiná-lo.",
      );

      return;
    }

    try {
      setErro(
        "",
      );

      setProcessando(
        "assinar",
      );

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      const statusAssinador =
        await verificarAssinadorWindows(
          configuracao,
        );

      if (
        statusAssinador.status !== "ONLINE" ||
        statusAssinador.assinatura !== "DISPONIVEL"
      ) {
        throw new Error(
          "O Assinador não está pronto para assinar.",
        );
      }

      const certificados =
        await listarCertificadosWindows(
          configuracao,
        );

      const certificadosAptos =
        certificados.filter(
          certificadoWindowsAptoParaAssinatura,
        );

      if (
        certificadosAptos.length ===
        0
      ) {
        throw new Error(
          "Nenhum certificado válido e apto para assinatura foi encontrado.",
        );
      }

      const certificado =
        await escolherCertificado(
          certificadosAptos,
        );

      if (!certificado) {
        return;
      }

      const selo =
        montarSeloDigital(
          documento,
          certificado,
        );

      const pdfOriginal =
        await gerarPdfRecibo(
          documento,
          selo,
        );

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          `Recibo ${recibo.numero || ""} assinado digitalmente`,
        );

      if (
        !(
          assinatura.pdf instanceof
          Blob
        ) ||
        assinatura.pdf.size <
          5
      ) {
        throw new Error(
          "O Assinador não retornou um PDF válido.",
        );
      }

      await registrarAssinaturaWindows(
        documento.id,
        pdfOriginal,
        assinatura.pdf,
        "A1_INSTALADO" as Parameters<
          typeof registrarAssinaturaWindows
        >[3],
        {
          ...certificado,
          ...assinatura.certificado,
        },
      );

      await atualizar();
      setSucesso("Recibo assinado digitalmente com sucesso.");
    }
    catch (falha) {
      setSucesso("");
      setErro(
        mensagemErro(
          falha,
          "Não foi possível assinar o recibo.",
        ),
      );
    }
    finally {
      setProcessando(
        "",
      );
    }
  }

  async function baixarAssinado() {
    if (!documento) {
      return;
    }

    try {
      setErro(
        "",
      );

      setProcessando(
        "assinado",
      );

      const pdf =
        await baixarPdfAssinadoWindows(
          documento.id,
        );

      baixarBlob(
        pdf,
        `${
          recibo.numero ||
          "recibo"
        }-assinado.pdf`,
      );
      setSucesso("PDF assinado do recibo baixado com sucesso.");
    }
    catch (falha) {
      setErro(
        mensagemErro(
          falha,
          "Não foi possível baixar o PDF assinado.",
        ),
      );
    }
    finally {
      setProcessando(
        "",
      );
    }
  }

  const assinado =
    documento?.status ===
      "ASSINADO" ||
    recibo.status ===
      "ASSINADO" ||
    Boolean(
      documento?.pdfUrl,
    );

  return (
    <div
      style={{
        display:
          "flex",
        gap:
          "7px",
        flexWrap:
          "wrap",
        alignItems:
          "center",
      }}
    >
      {!documento &&
        recibo.status ===
          "EMITIDO" &&
        podePreparar && (
          <>
            <select
              value={
                profissionalId
              }
              onChange={
                (
                  event,
                ) =>
                  setProfissionalId(
                    event.target
                      .value,
                  )
              }
              disabled={
                processando ===
                "preparar"
              }
              style={{
                minHeight:
                  "32px",
                border:
                  "1px solid #d8d2c6",
                borderRadius:
                  "8px",
                padding:
                  "0 8px",
                background:
                  "#fff",
              }}
            >
              <option value="">
                Profissional
              </option>

              {profissionais.map(
                (
                  profissional,
                ) => (
                  <option
                    key={
                      profissional.id
                    }
                    value={
                      profissional.id
                    }
                  >
                    {
                      profissional.nome
                    }
                    {
                      profissional
                        .numeroRegistroProfissional
                        ? ` - ${
                            profissional
                              .conselhoProfissional ||
                            ""
                          } ${
                            profissional
                              .numeroRegistroProfissional
                          }`
                        : ""
                    }
                  </option>
                ),
              )}
            </select>

            <button
              type="button"
              className="recibos-acao"
              disabled={
                processando ===
                  "preparar"
              }
              onClick={
                () =>
                  void prepararDocumento()
              }
            >
              {processando ===
              "preparar"
                ? "Preparando..."
                : "Gerar PDF"}
            </button>
          </>
        )}

      {!documento &&
        recibo.status ===
          "EMITIDO" &&
        !podePreparar && (
          <small>
            PDF aguardando preparação.
          </small>
        )}

      {documento && (
        <button
          type="button"
          className="recibos-acao"
          disabled={
            processando ===
            "pdf"
          }
          onClick={
            () =>
              void baixarPdf()
          }
        >
          {processando ===
          "pdf"
            ? "Gerando..."
            : "Baixar PDF"}
        </button>
      )}

      {documento &&
        recibo.status ===
          "EMITIDO" &&
        !assinado &&
        podeAssinar && (
          <button
            type="button"
            className="recibos-acao recibos-acao--emitir"
            disabled={
              processando ===
              "assinar"
            }
            onClick={
              () =>
                void assinar()
            }
          >
            {processando ===
            "assinar"
              ? "Assinando..."
              : "Assinar digitalmente"}
          </button>
        )}

      {documento &&
        recibo.status ===
          "EMITIDO" &&
        !assinado &&
        !podeAssinar && (
          <small
            title={
              documento.profissional
                ?.nome
            }
          >
            Assinatura:{" "}
            {documento.profissional
              ?.nome ||
              "profissional responsável"}
          </small>
        )}

      {documento &&
        assinado && (
          <button
            type="button"
            className="recibos-acao recibos-acao--emitir"
            disabled={
              processando ===
              "assinado"
            }
            onClick={
              () =>
                void baixarAssinado()
            }
          >
            {processando ===
            "assinado"
              ? "Baixando..."
              : "Baixar PDF assinado"}
          </button>
        )}

      {!documento &&
        recibo.status === "EMITIDO" &&
        podePreparar &&
        profissionaisCarregados &&
        profissionais.length === 0 && (
          <small style={{ width: "100%", color: "#9f2d2d" }} role="alert">
            Nenhum profissional com profissão e registro profissional
            completo (conselho, número e UF) cadastrado para esta área:
            o PDF do recibo não pode ser gerado até completar o cadastro
            em Usuários.
          </small>
        )}

      {sucesso && (
        <small
          style={{ width: "100%", color: "#1e6b3a" }}
          role="status"
        >
          {sucesso}
        </small>
      )}

      {erro && (
        <small
          style={{
            width:
              "100%",
            color:
              "#9f2d2d",
          }}
          role="alert"
        >
          {erro}
        </small>
      )}
    </div>
  );
}
