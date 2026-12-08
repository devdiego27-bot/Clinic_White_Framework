import axios from "axios";

import {
  useState,
} from "react";

import {
  FiCheckCircle,
  FiDownload,
  FiKey,
  FiLoader,
  FiPenTool,
  FiShield,
} from "react-icons/fi";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../../../services/tenant-contexto";

import {
  assinarPdfNoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  verificarAssinadorWindows,
} from "../../../services/documentos-pacientes";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "../../../services/documentos-pacientes";

import {
  baixarPdfAssinadoPlanoTratamentoOdontologico,
  registrarAssinaturaPlanoTratamentoOdontologicoWindows,
} from "../../../services/plano-tratamento-odontologico";

import type {
  PlanoTratamentoOdontologico,
} from "../../../types/plano-tratamento-odontologico";

import {
  baixarBlobPlanoTratamentoOdontologico,
  criarNomeArquivoPlanoTratamentoOdontologico,
  gerarPdfPlanoTratamentoOdontologico,
} from "./gerar-pdf-plano-tratamento-odontologico";

interface AssinaturaPlanoTratamentoOdontologicoProps {
  pacienteId: string;

  plano:
    PlanoTratamentoOdontologico;

  bloqueado: boolean;

  onAtualizado: (
    plano:
      PlanoTratamentoOdontologico,
  ) => void;

  onErro: (
    mensagem:
      string,
  ) => void;

  onSucesso: (
    mensagem:
      string,
  ) => void;
}

type OperacaoAssinatura =
  | ""
  | "assinar"
  | "baixar";

function obterMensagemErro(
  error:
    unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const dados =
      error.response
        ?.data as
        | {
            erro?: unknown;
            mensagem?: unknown;
          }
        | undefined;

    if (
      typeof dados?.erro ===
        "string" &&
      dados.erro.trim()
    ) {
      return dados.erro;
    }

    if (
      typeof dados?.mensagem ===
        "string" &&
      dados.mensagem.trim()
    ) {
      return dados.mensagem;
    }

    if (
      error.message
        .trim()
    ) {
      return error.message;
    }
  }

  if (
    error instanceof
      Error
  ) {
    return error.message;
  }

  return "Não foi possível concluir a assinatura digital do plano.";
}

function formatarData(
  valor:
    string,
) {
  if (!valor) {
    return "Data não informada";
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
    return valor;
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function formatarDataHora(
  valor:
    string |
    null,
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
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  );
}

function escolherCertificado(
  certificados:
    CertificadoWindows[],
) {
  const disponiveis =
    certificados.filter(
      (
        certificado,
      ) =>
        certificado
          .possuiChavePrivada &&
        certificado
          .permiteAssinatura &&
        certificado
          .situacao ===
          "VALIDO",
    );

  if (
    disponiveis.length ===
      0
  ) {
    throw new Error(
      "Nenhum certificado digital válido e apto para assinatura foi encontrado.",
    );
  }

  if (
    disponiveis.length ===
      1
  ) {
    return disponiveis[0];
  }

  const opcoes =
    disponiveis
      .map(
        (
          certificado,
          indice,
        ) =>
          `${indice + 1} - ${certificado.titular} | válido até ${formatarData(
            certificado.validoAte,
          )}`,
      )
      .join(
        "\n",
      );

  const escolha =
    window.prompt(
      [
        "Escolha o certificado digital:",
        "",
        opcoes,
      ].join(
        "\n",
      ),
      "1",
    );

  if (
    escolha ===
      null
  ) {
    return null;
  }

  const indice =
    Number.parseInt(
      escolha,
      10,
    ) -
    1;

  if (
    !Number.isInteger(
      indice,
    ) ||
    indice <
      0 ||
    indice >=
      disponiveis.length
  ) {
    throw new Error(
      "A opção de certificado informada é inválida.",
    );
  }

  return disponiveis[
    indice
  ];
}

function escolherMetodoAssinatura():
  MetodoAssinaturaWindows |
  null {
  const escolha =
    window.prompt(
      [
        "Informe o tipo do certificado:",
        "",
        "1 - A1 instalado no Windows",
        "3 - A3 em token ou cartão",
      ].join(
        "\n",
      ),
      "1",
    );

  if (
    escolha ===
      null
  ) {
    return null;
  }

  return escolha.trim() ===
    "3"
    ? "A3"
    : "A1_INSTALADO";
}

function AssinaturaPlanoTratamentoOdontologico({
  pacienteId,
  plano,
  bloqueado,
  onAtualizado,
  onErro,
  onSucesso,
}: AssinaturaPlanoTratamentoOdontologicoProps) {
  const {
    usuario,
    contextoTenant,
  } =
    useAuth();

  const [
    operacao,
    setOperacao,
  ] =
    useState<OperacaoAssinatura>(
      "",
    );

  const podeAssinarDigitalmente =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "PROFISSIONAL";

  const aceiteRegistrado =
    Boolean(
      plano.aceitePacienteEm,
    );

  const assinaturaRegistrada =
    Boolean(
      plano.assinadoProfissionalEm,
    );

  const processando =
    bloqueado ||
    operacao !==
      "";

  if (
    !aceiteRegistrado
  ) {
    return null;
  }

  async function assinarDigitalmente() {
    if (
      !podeAssinarDigitalmente
    ) {
      onErro(
        "Seu perfil não possui permissão para assinar planos odontológicos.",
      );

      return;
    }

    if (
      assinaturaRegistrada
    ) {
      onErro(
        "Este plano já possui uma assinatura profissional.",
      );

      return;
    }

    if (
      ![
        "APROVADO",
        "EM_EXECUCAO",
        "CONCLUIDO",
      ].includes(
        plano.status,
      )
    ) {
      onErro(
        "O status atual do plano não permite assinatura profissional.",
      );

      return;
    }

    try {
      setOperacao(
        "assinar",
      );

      onErro(
        "",
      );

      onSucesso(
        "",
      );

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      if (
        !configuracao.disponivel
      ) {
        throw new Error(
          "O Assinador Local não está configurado neste computador.",
        );
      }

      const statusAssinador =
        await verificarAssinadorWindows(
          configuracao,
        );

      if (
        statusAssinador.status !==
          "ONLINE" ||
        statusAssinador.assinatura !==
          "DISPONIVEL"
      ) {
        throw new Error(
          "O Assinador Local não está pronto para assinar.",
        );
      }

      const certificados =
        await listarCertificadosWindows(
          configuracao,
        );

      const certificado =
        escolherCertificado(
          certificados,
        );

      if (
        !certificado
      ) {
        return;
      }

      const metodo =
        escolherMetodoAssinatura();

      if (
        !metodo
      ) {
        return;
      }

      const confirmou =
        window.confirm(
          [
            "Assinar este plano de tratamento odontológico digitalmente?",
            "",
            `Certificado: ${certificado.titular}`,
            "",
            "O PDF assinado será armazenado como documento profissional definitivo.",
          ].join(
            "\n",
          ),
        );

      if (
        !confirmou
      ) {
        return;
      }

      const dataAssinatura =
        new Date();

      const padraoPreAssinatura =
        certificado.padrao ||
        statusAssinador.padrao ||
        "PAdES_BASELINE_B";

      const planoParaAssinatura:
        PlanoTratamentoOdontologico = {
          ...plano,

          assinadoProfissionalEm:
            dataAssinatura.toISOString(),

          certificadoTitular:
            certificado.titular,

          certificadoEmissor:
            certificado.emissor ||
            null,

          certificadoThumbprint:
            certificado.thumbprint,

          assinaturaPadrao:
            padraoPreAssinatura,
        };

      const pdfOriginal =
        await gerarPdfPlanoTratamentoOdontologico({
          plano:
            planoParaAssinatura,

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),
        });

      if (
        !(
          pdfOriginal instanceof
            Blob
        ) ||
        pdfOriginal.size <
          5
      ) {
        throw new Error(
          "Não foi possível gerar o PDF original do plano.",
        );
      }

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          "Plano de tratamento odontológico assinado digitalmente",
        );

      const pdfAssinado =
        assinatura.pdf;

      if (
        !(
          pdfAssinado instanceof
            Blob
        ) ||
        pdfAssinado.size <
          5
      ) {
        throw new Error(
          "O Assinador Local não retornou um PDF assinado válido.",
        );
      }

      const certificadoRetornado =
        assinatura.certificado;

      const padrao =
        certificadoRetornado
          .padrao ||
        statusAssinador
          .padrao ||
        "PAdES_BASELINE_B";

      const provedor =
        certificadoRetornado
          .provedor ||
        statusAssinador
          .provedor ||
        "WINDOWS_MSCAPI";

      const registro =
        await registrarAssinaturaPlanoTratamentoOdontologicoWindows(
          pacienteId,
          plano.id,
          pdfOriginal,
          pdfAssinado,
          metodo,
          {
            ...certificado,
            ...certificadoRetornado,
            padrao,
            provedor,
          },
        );

      const planoAtualizadoCompleto:
        PlanoTratamentoOdontologico = {
          ...plano,
          ...registro.plano,
        };

      onAtualizado(
        planoAtualizadoCompleto,
      );

      baixarBlobPlanoTratamentoOdontologico(
        pdfAssinado,
        registro.nomeArquivo ||
          criarNomeArquivoPlanoTratamentoOdontologico(
            planoAtualizadoCompleto,
            "plano-tratamento-assinado",
          ),
      );

      onSucesso(
        "Plano assinado, registrado e baixado com sucesso.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      onErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  async function baixarPdfAssinado() {
    if (
      !assinaturaRegistrada
    ) {
      onErro(
        "Este plano ainda não possui um PDF profissional assinado.",
      );

      return;
    }

    try {
      setOperacao(
        "baixar",
      );

      onErro(
        "",
      );

      onSucesso(
        "",
      );

      const pdf =
        await baixarPdfAssinadoPlanoTratamentoOdontologico(
          pacienteId,
          plano.id,
        );

      baixarBlobPlanoTratamentoOdontologico(
        pdf,
        plano.nomeArquivo ||
          criarNomeArquivoPlanoTratamentoOdontologico(
            plano,
            "plano-tratamento-assinado",
          ),
      );

      onSucesso(
        "PDF profissional assinado baixado com sucesso.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      onErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setOperacao(
        "",
      );
    }
  }

  if (
    assinaturaRegistrada
  ) {
    return (
      <section className="plano-tratamento-assinatura plano-tratamento-assinatura--concluida">
        <header className="plano-tratamento-assinatura-cabecalho">
          <div className="plano-tratamento-assinatura-icone plano-tratamento-assinatura-icone--sucesso">
            <FiCheckCircle />
          </div>

          <div>
            <span>
              Certificado digital
            </span>

            <h3>
              Assinatura profissional registrada
            </h3>

            <p>
              O PDF definitivo foi assinado digitalmente e armazenado no prontuário do paciente.
            </p>
          </div>
        </header>

        <div className="plano-tratamento-assinatura-resumo">
          <div>
            <span>
              Titular
            </span>

            <strong>
              {plano.certificadoTitular ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Emissor
            </span>

            <strong>
              {plano.certificadoEmissor ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Padrão
            </span>

            <strong>
              {plano.assinaturaPadrao ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Assinado em
            </span>

            <strong>
              {formatarDataHora(
                plano.assinadoProfissionalEm,
              )}
            </strong>
          </div>
        </div>

        <footer className="plano-tratamento-assinatura-acoes">
          <button
            type="button"
            className="plano-tratamento-assinatura-botao plano-tratamento-assinatura-botao--download"
            disabled={
              processando
            }
            onClick={() =>
              void baixarPdfAssinado()
            }
          >
            {operacao ===
            "baixar" ? (
              <FiLoader className="plano-tratamento-girando" />
            ) : (
              <FiDownload />
            )}

            {operacao ===
            "baixar"
              ? "Baixando PDF..."
              : "Baixar PDF assinado"}
          </button>
        </footer>
      </section>
    );
  }

  return (
    <section className="plano-tratamento-assinatura">
      <header className="plano-tratamento-assinatura-cabecalho">
        <div className="plano-tratamento-assinatura-icone">
          <FiShield />
        </div>

        <div>
          <span>
            Certificado digital
          </span>

          <h3>
            Assinatura profissional
          </h3>

          <p>
            Use um certificado A1 instalado no Windows ou um certificado A3 conectado por token ou cartão.
          </p>
        </div>
      </header>

      <div className="plano-tratamento-assinatura-aviso">
        <FiKey />

        <div>
          <strong>
            Assinador Local
          </strong>

          <span>
            O serviço local precisa estar instalado, iniciado e conectado ao sistema.
          </span>
        </div>
      </div>

      {!podeAssinarDigitalmente && (
        <div className="plano-tratamento-assinatura-sem-permissao">
          Somente usuários com perfil Administrador ou Profissional podem assinar este documento.
        </div>
      )}

      <footer className="plano-tratamento-assinatura-acoes">
        <button
          type="button"
          className="plano-tratamento-assinatura-botao"
          disabled={
            processando ||
            !podeAssinarDigitalmente
          }
          onClick={() =>
            void assinarDigitalmente()
          }
        >
          {operacao ===
          "assinar" ? (
            <FiLoader className="plano-tratamento-girando" />
          ) : (
            <FiPenTool />
          )}

          {operacao ===
          "assinar"
            ? "Assinando digitalmente..."
            : "Assinar digitalmente"}
        </button>
      </footer>
    </section>
  );
}

export default AssinaturaPlanoTratamentoOdontologico;