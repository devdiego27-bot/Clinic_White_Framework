import axios from "axios";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  FiAlertCircle,
  FiCheck,
  FiCheckCircle,
  FiCpu,
  FiDownload,
  FiFileText,
  FiKey,
  FiLoader,
  FiRefreshCw,
  FiShield,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  useAuth,
} from "../../../../contexts/AuthContext";

import {
  assinarPdfNoWindows,
  baixarPdfAssinadoWindows,
  listarCertificadosWindows,
  listarDocumentosPaciente,
  obterConfiguracaoAssinadorWindows,
  registrarAssinaturaWindows,
  verificarAssinadorWindows,
} from "../../../../services/documentos-pacientes";

import type {
  CertificadoWindows,
  ConfiguracaoAssinadorWindows,
  MetodoAssinaturaWindows,
} from "../../../../services/documentos-pacientes";

import type {
  DocumentoEmitidoPaciente,
} from "../../../../types/documentos-pacientes";

import type {
  Paciente,
} from "../../../../types/paciente";

import {
  gerarPdfDocumento,
} from "../gerar-pdf-documento";

import "./assinatura-digital-documentos.css";

interface Props {
  paciente:
    Paciente;
}

interface ModalAssinatura {
  documento:
    DocumentoEmitidoPaciente;

  metodo:
    MetodoAssinaturaWindows;
}

function mensagemErro(
  erro:
    unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const resposta =
      erro.response
        ?.data as
        | {
            erro?: string;
            mensagem?: string;
          }
        | undefined;

    return (
      resposta?.erro ||
      resposta?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function formatarData(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return "Não informado";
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

function formatarDataHora(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return "Não informado";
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

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(
    data,
  );
}

function nomeArquivoSeguro(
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
      /^-+|-+$/g,
      "",
    )
    .slice(
      0,
      100,
    ) ||
    "documento-assinado";
}

function baixarBlob(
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
    1000,
  );
}

function sanitizarHtml(
  html:
    string,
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
      (elemento) => {
        elemento.remove();
      },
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

            continue;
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

async function gerarPdfOriginal(
  documento:
    DocumentoEmitidoPaciente,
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
    "20mm";

  artigo.style.background =
    "#ffffff";

  artigo.style.color =
    "#252925";

  artigo.style.fontFamily =
    "Arial, Helvetica, sans-serif";

  artigo.style.fontSize =
    "12pt";

  artigo.style.lineHeight =
    "1.6";

  artigo.innerHTML =
    sanitizarHtml(
      documento.conteudoHtml,
    );

  hospedeiro.appendChild(
    artigo,
  );

  document.body.appendChild(
    hospedeiro,
  );

  try {
    const pdf =
      await gerarPdfDocumento(
        artigo,
      );

    if (
      !(pdf instanceof Blob)
    ) {
      throw new Error(
        "Não foi possível gerar o PDF original.",
      );
    }

    return pdf;
  }
  finally {
    hospedeiro.remove();
  }
}

function AssinaturaDigitalDocumentos({
  paciente,
}: Props) {
  const {
    usuario,
  } = useAuth();

  const [
    documentos,
    setDocumentos,
  ] = useState<
    DocumentoEmitidoPaciente[]
  >([]);

  const [
    configuracao,
    setConfiguracao,
  ] = useState<
    ConfiguracaoAssinadorWindows |
    null
  >(null);

  const [
    certificados,
    setCertificados,
  ] = useState<
    CertificadoWindows[]
  >([]);

  const [
    thumbprint,
    setThumbprint,
  ] = useState(
    "",
  );

  const [
    modal,
    setModal,
  ] = useState<
    ModalAssinatura |
    null
  >(null);

  const [
    carregando,
    setCarregando,
  ] = useState(
    true,
  );

  const [
    assinadorOnline,
    setAssinadorOnline,
  ] = useState(
    false,
  );

  const [
    processandoId,
    setProcessandoId,
  ] = useState<
    string |
    null
  >(null);

  const [
    erroTela,
    setErroTela,
  ] = useState(
    "",
  );

  const certificadosValidos =
    useMemo(
      () =>
        certificados.filter(
          (certificado) =>
            certificado.situacao ===
              "VALIDO" &&
            certificado.permiteAssinatura,
        ),
      [
        certificados,
      ],
    );

  const podeAssinar =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "PROFISSIONAL";

  async function carregarDocumentos() {
    const lista =
      await listarDocumentosPaciente(
        paciente.id,
      );

    setDocumentos(
      lista,
    );
  }

  async function carregarAssinador() {
    const novaConfiguracao =
      await obterConfiguracaoAssinadorWindows();

    const status =
      await verificarAssinadorWindows(
        novaConfiguracao,
      );

    if (
      status.status !==
        "ONLINE" ||
      status.assinatura !==
        "DISPONIVEL"
    ) {
      throw new Error(
        "O Assinador Local não está pronto para assinar.",
      );
    }

    const lista =
      await listarCertificadosWindows(
        novaConfiguracao,
      );

    setConfiguracao(
      novaConfiguracao,
    );

    setCertificados(
      lista,
    );

    setAssinadorOnline(
      true,
    );

    const validos =
      lista.filter(
        (certificado) =>
          certificado.situacao ===
            "VALIDO" &&
          certificado.permiteAssinatura,
      );

    if (
      validos.length ===
      1
    ) {
      setThumbprint(
        validos[0]
          .thumbprint,
      );
    }
  }

  async function atualizarTudo() {
    try {
      setCarregando(
        true,
      );

      setErroTela(
        "",
      );

      await Promise.all([
        carregarDocumentos(),
        carregarAssinador(),
      ]);
    }
    catch (erro) {
      console.error(
        erro,
      );

      setAssinadorOnline(
        false,
      );

      setErroTela(
        mensagemErro(
          erro,
        ),
      );
    }
    finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void atualizarTudo();
    },
    [
      paciente.id,
    ],
  );

  function abrirModal(
    documento:
      DocumentoEmitidoPaciente,

    metodo:
      MetodoAssinaturaWindows,
  ) {
    setErroTela(
      "",
    );

    setModal({
      documento,
      metodo,
    });

    if (
      certificadosValidos.length ===
      1
    ) {
      setThumbprint(
        certificadosValidos[0]
          .thumbprint,
      );
    }
  }

  function fecharModal() {
    if (processandoId) {
      return;
    }

    setModal(
      null,
    );
  }

  async function confirmarAssinatura() {
    if (
      !modal ||
      !configuracao
    ) {
      return;
    }

    const certificado =
      certificadosValidos.find(
        (item) =>
          item.thumbprint ===
          thumbprint,
      );

    if (!certificado) {
      setErroTela(
        "Selecione um certificado válido.",
      );

      return;
    }

    try {
      setProcessandoId(
        modal.documento.id,
      );

      setErroTela(
        "",
      );

      const pdfOriginal =
        await gerarPdfOriginal(
          modal.documento,
        );

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          "Documento clínico assinado digitalmente",
        );

      const resultado =
        await registrarAssinaturaWindows(
          modal.documento.id,
          pdfOriginal,
          assinatura.pdf,
          modal.metodo,
          {
            ...certificado,
            ...assinatura.certificado,
          },
        );

      baixarBlob(
        assinatura.pdf,
        resultado.nomeArquivo ||
          `${nomeArquivoSeguro(
            modal.documento.titulo,
          )}-assinado.pdf`,
      );

      setModal(
        null,
      );

      await carregarDocumentos();

      await Swal.fire({
        icon:
          "success",

        title:
          "Documento assinado",

        text:
          modal.metodo ===
          "A3"
            ? "A assinatura com o certificado A3 foi concluída."
            : "A assinatura com o certificado A1 instalado foi concluída.",
      });
    }
    catch (erro) {
      console.error(
        erro,
      );

      setErroTela(
        mensagemErro(
          erro,
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function baixarDocumento(
    documento:
      DocumentoEmitidoPaciente,
  ) {
    try {
      setProcessandoId(
        documento.id,
      );

      const blob =
        await baixarPdfAssinadoWindows(
          documento.id,
        );

      baixarBlob(
        blob,
        documento.nomeArquivo ||
          `${nomeArquivoSeguro(
            documento.titulo,
          )}-assinado.pdf`,
      );
    }
    catch (erro) {
      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível baixar",

        text:
          mensagemErro(
            erro,
          ),
      });
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  return (
    <section className="assinatura-local">
      <header className="assinatura-local__cabecalho">
        <div>
          <span>
            Certificado digital
          </span>

          <h3>
            Assinatura profissional
          </h3>

          <p>
            Use o certificado instalado no Windows ou conectado por token.
          </p>
        </div>

        <button
          type="button"
          onClick={
            () =>
              void atualizarTudo()
          }
          disabled={
            carregando
          }
        >
          <FiRefreshCw />
          Atualizar
        </button>
      </header>

      <div
        className={
          assinadorOnline
            ? "assinatura-local__status online"
            : "assinatura-local__status offline"
        }
      >
        {carregando ? (
          <FiLoader className="assinatura-local__girando" />
        ) : assinadorOnline ? (
          <FiCheckCircle />
        ) : (
          <FiAlertCircle />
        )}

        <div>
          <strong>
            {carregando
              ? "Verificando Assinador Local"
              : assinadorOnline
                ? "Assinador Local conectado"
                : "Assinador Local desconectado"}
          </strong>

          <span>
            {assinadorOnline
              ? `${certificadosValidos.length} certificado(s) válido(s)`
              : "Inicie o serviço local e clique em Atualizar"}
          </span>
        </div>
      </div>

      <div className="assinatura-local__metodos">
        <article>
          <FiKey />

          <div>
            <strong>
              Certificado A1 instalado
            </strong>

            <span>
              Repositório de certificados do Windows
            </span>
          </div>
        </article>

        <article>
          <FiCpu />

          <div>
            <strong>
              Certificado A3
            </strong>

            <span>
              Token ou cartão conectado ao computador
            </span>
          </div>
        </article>
      </div>

      {erroTela && (
        <div className="assinatura-local__erro">
          <FiAlertCircle />
          {erroTela}
        </div>
      )}

      {carregando ? (
        <div className="assinatura-local__vazio">
          <FiLoader className="assinatura-local__girando" />
          Carregando documentos...
        </div>
      ) : documentos.length ===
        0 ? (
        <div className="assinatura-local__vazio">
          <FiFileText />
          Nenhum documento emitido.
        </div>
      ) : (
        <div className="assinatura-local__lista">
          {documentos.map(
            (documento) => {
              const assinado =
                documento.status ===
                  "ASSINADO" ||
                Boolean(
                  documento
                    .assinadoProfissionalEm,
                );

              const cancelado =
                documento.status ===
                "CANCELADO";

              return (
                <article
                  key={
                    documento.id
                  }
                  className={
                    assinado
                      ? "assinado"
                      : cancelado
                        ? "cancelado"
                        : ""
                  }
                >
                  <header>
                    <div className="assinatura-local__icone-documento">
                      {assinado ? (
                        <FiCheckCircle />
                      ) : (
                        <FiShield />
                      )}
                    </div>

                    <section>
                      <h4>
                        {
                          documento.titulo
                        }
                      </h4>

                      <span>
                        {documento
                          .tipoDocumento
                          ?.nome ||
                          "Documento"}
                      </span>
                    </section>

                    <strong>
                      {cancelado
                        ? "Cancelado"
                        : assinado
                          ? "Assinado digitalmente"
                          : "Aguardando assinatura"}
                    </strong>
                  </header>

                  <dl>
                    <div>
                      <dt>
                        Emissão
                      </dt>

                      <dd>
                        {formatarDataHora(
                          documento.createdAt,
                        )}
                      </dd>
                    </div>

                    <div>
                      <dt>
                        Profissional
                      </dt>

                      <dd>
                        {documento
                          .profissional
                          ?.nome ||
                          "Não informado"}
                      </dd>
                    </div>

                    {assinado && (
                      <div>
                        <dt>
                          Assinado em
                        </dt>

                        <dd>
                          {formatarDataHora(
                            documento
                              .assinadoProfissionalEm,
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <footer>
                    {!assinado &&
                      !cancelado &&
                      podeAssinar && (
                        <>
                          <button
                            type="button"
                            className="a1"
                            onClick={
                              () =>
                                abrirModal(
                                  documento,
                                  "A1_INSTALADO",
                                )
                            }
                            disabled={
                              !assinadorOnline
                            }
                          >
                            <FiKey />
                            Assinar com A1
                          </button>

                          <button
                            type="button"
                            className="a3"
                            onClick={
                              () =>
                                abrirModal(
                                  documento,
                                  "A3",
                                )
                            }
                            disabled={
                              !assinadorOnline
                            }
                          >
                            <FiCpu />
                            Assinar com A3
                          </button>
                        </>
                      )}

                    {assinado && (
                      <button
                        type="button"
                        className="download"
                        onClick={
                          () =>
                            void baixarDocumento(
                              documento,
                            )
                        }
                        disabled={
                          processandoId ===
                          documento.id
                        }
                      >
                        {processandoId ===
                        documento.id ? (
                          <FiLoader className="assinatura-local__girando" />
                        ) : (
                          <FiDownload />
                        )}

                        Baixar PDF assinado
                      </button>
                    )}
                  </footer>
                </article>
              );
            },
          )}
        </div>
      )}

      {modal && (
        <div className="assinatura-local__modal-fundo">
          <section
            className="assinatura-local__modal"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <span>
                  {modal.metodo ===
                  "A3"
                    ? "Certificado A3"
                    : "Certificado A1 instalado"}
                </span>

                <h3>
                  {
                    modal.documento
                      .titulo
                  }
                </h3>
              </div>

              <button
                type="button"
                className="fechar"
                onClick={
                  fecharModal
                }
                disabled={
                  Boolean(
                    processandoId,
                  )
                }
              >
                <FiX />
              </button>
            </header>

            <div className="assinatura-local__seguranca">
              <FiShield />

              <p>
                A chave privada permanecerá protegida no Windows. O MarcellaERP receberá apenas o PDF assinado.
              </p>
            </div>

            {modal.metodo ===
              "A3" && (
              <div className="assinatura-local__aviso">
                <FiAlertCircle />

                <p>
                  Conecte o token ou cartão. O dispositivo poderá solicitar o PIN durante a assinatura.
                </p>
              </div>
            )}

            <div className="assinatura-local__seletor-titulo">
              <div>
                <strong>
                  Selecione o certificado
                </strong>

                <span>
                  {certificadosValidos.length} certificado(s) disponível(is)
                </span>
              </div>

              <button
                type="button"
                onClick={
                  () =>
                    void atualizarTudo()
                }
                disabled={
                  carregando ||
                  Boolean(
                    processandoId,
                  )
                }
              >
                <FiRefreshCw />
                Procurar
              </button>
            </div>

            <div className="assinatura-local__certificados">
              {certificadosValidos.map(
                (certificado) => {
                  const selecionado =
                    certificado.thumbprint ===
                    thumbprint;

                  return (
                    <button
                      type="button"
                      key={
                        certificado.thumbprint
                      }
                      className={
                        selecionado
                          ? "selecionado"
                          : ""
                      }
                      onClick={
                        () =>
                          setThumbprint(
                            certificado.thumbprint,
                          )
                      }
                    >
                      <span className="assinatura-local__certificado-icone">
                        {selecionado ? (
                          <FiCheck />
                        ) : (
                          <FiKey />
                        )}
                      </span>

                      <span className="assinatura-local__certificado-dados">
                        <strong>
                          {
                            certificado.titular
                          }
                        </strong>

                        <small>
                          {
                            certificado.emissor
                          }
                        </small>

                        <small>
                          Válido até{" "}
                          {formatarData(
                            certificado.validoAte,
                          )}
                        </small>
                      </span>
                    </button>
                  );
                },
              )}
            </div>

            {certificadosValidos.length ===
              0 && (
              <div className="assinatura-local__vazio">
                <FiAlertCircle />
                Nenhum certificado válido foi encontrado.
              </div>
            )}

            <div className="assinatura-local__aviso">
              <FiAlertCircle />

              <p>
                Após a assinatura, o documento ficará bloqueado. Uma correção exigirá cancelamento e nova emissão.
              </p>
            </div>

            <footer>
              <button
                type="button"
                className="voltar"
                onClick={
                  fecharModal
                }
                disabled={
                  Boolean(
                    processandoId,
                  )
                }
              >
                Voltar
              </button>

              <button
                type="button"
                className="confirmar"
                onClick={
                  () =>
                    void confirmarAssinatura()
                }
                disabled={
                  Boolean(
                    processandoId,
                  ) ||
                  !thumbprint
                }
              >
                {processandoId ? (
                  <FiLoader className="assinatura-local__girando" />
                ) : (
                  <FiShield />
                )}

                {processandoId
                  ? "Assinando..."
                  : "Assinar documento"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default AssinaturaDigitalDocumentos;