import {
  useState,
} from "react";

import {
  FiDownload,
  FiEye,
  FiKey,
} from "react-icons/fi";

import {
  useAuth,
} from "../../../../contexts/AuthContext";

import {
  assinarPdfNoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  verificarAssinadorWindows,
} from "../../../../services/documentos-pacientes";

import {
  nomeClinicaExibicao,
} from "../../../../services/tenant-contexto";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "../../../../services/documentos-pacientes";

import {
  baixarPdfAssinadoEvolucao,
  registrarAssinaturaEvolucaoWindows,
} from "../../../../services/evolucoes";

import type {
  EvolucaoClinica,
} from "../../../../types/evolucao";

import type {
  Paciente,
} from "../../../../types/paciente";

import {
  baixarBlobEvolucao,
  criarNomeArquivoEvolucao,
  gerarPdfEvolucao,
  visualizarBlobEvolucao,
} from "../gerar-pdf-evolucao";

/*
 * ACOES_PDF_ASSINATURA_EVOLUCAO
 */

const EXIBIR_ASSINATURA_DIGITAL = false;
interface AcoesPdfEvolucaoProps {
  evolucao: EvolucaoClinica;
  paciente: Paciente;

  desabilitado?: boolean;

  onAtualizar: () =>
    | Promise<void>
    | void;

  onMensagem: (
    mensagem: string,
  ) => void;

  onErro: (
    mensagem: string,
  ) => void;
}

function extrairMensagemErro(
  erro: unknown,
  mensagemPadrao: string,
) {
  if (
    erro instanceof Error &&
    erro.message
  ) {
    return erro.message;
  }

  return mensagemPadrao;
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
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
    return valor;
  }

  return data.toLocaleDateString(
    "pt-BR",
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
          .permiteAssinatura,
    );

  if (
    disponiveis.length ===
    0
  ) {
    throw new Error(
      "Nenhum certificado apto para assinatura foi encontrado.",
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
          [
            `${indice + 1} - ${certificado.titular}`,
            `válido até ${formatarData(certificado.validoAte)}`,
          ].join(
            " | ",
          ),
      )
      .join(
        "\n",
      );

  const resposta =
    window.prompt(
      [
        "Escolha o certificado:",
        "",
        opcoes,
        "",
        "Digite o número correspondente.",
      ].join(
        "\n",
      ),
    );

  if (
    resposta === null
  ) {
    return null;
  }

  const indice =
    Number(
      resposta.trim(),
    ) -
    1;

  if (
    !Number.isInteger(
      indice,
    ) ||
    indice < 0 ||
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
  | MetodoAssinaturaWindows
  | null {
  const resposta =
    window.prompt(
      [
        "Informe o tipo do certificado:",
        "",
        "1 - A1 instalado no Windows",
        "2 - A3 conectado por token ou cartão",
        "",
        "Digite 1 ou 2.",
      ].join(
        "\n",
      ),
      "1",
    );

  if (
    resposta === null
  ) {
    return null;
  }

  const escolha =
    resposta.trim();

  if (
    escolha ===
    "1"
  ) {
    return "A1_INSTALADO";
  }

  if (
    escolha ===
    "2"
  ) {
    return "A3";
  }

  throw new Error(
    "O tipo de certificado informado é inválido.",
  );
}

function AcoesPdfEvolucao({
  evolucao,
  paciente,
  desabilitado = false,
  onAtualizar,
  onMensagem,
  onErro,
}: AcoesPdfEvolucaoProps) {
  const {
    contextoTenant,
  } =
    useAuth();

  const [
    processando,
    setProcessando,
  ] =
    useState(
      false,
    );

  const registroFinalizado =
    evolucao.status !==
    "RASCUNHO";

  const registroAssinado =
    evolucao.status ===
    "ASSINADA";

  const podeAssinar =
    evolucao.status ===
    "FINALIZADA";

  const bloqueado =
    desabilitado ||
    processando;

  function limparAvisos() {
    onMensagem(
      "",
    );

    onErro(
      "",
    );
  }

  function obterNomeArquivo(
    sufixo: string,
  ) {
    return (
      evolucao.nomeArquivo ||
      criarNomeArquivoEvolucao(
        evolucao,
        paciente,
        sufixo,
      )
    );
  }

  async function obterPdfVisualizacao() {
    if (
      registroAssinado
    ) {
      return await baixarPdfAssinadoEvolucao(
        evolucao.id,
      );
    }

    return await gerarPdfEvolucao({
      evolucao,
      paciente,
      nomeClinica:
        nomeClinicaExibicao(contextoTenant),
    });
  }

  async function visualizarPdf() {
    if (
      !registroFinalizado
    ) {
      onErro(
        "Finalize a evolução antes de visualizar o PDF.",
      );

      return;
    }

    try {
      setProcessando(
        true,
      );

      limparAvisos();

      const pdf =
        await obterPdfVisualizacao();

      if (
        !(
          pdf instanceof
          Blob
        ) ||
        pdf.size <
          5
      ) {
        throw new Error(
          "Não foi possível gerar um PDF válido.",
        );
      }

      visualizarBlobEvolucao(
        pdf,
      );

      onMensagem(
        registroAssinado
          ? "PDF assinado aberto para visualização."
          : "PDF da evolução aberto para visualização.",
      );
    }
    catch (erro) {
      console.error(
        erro,
      );

      onErro(
        extrairMensagemErro(
          erro,
          "Não foi possível visualizar o PDF.",
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  async function baixarPdf() {
    if (
      !registroFinalizado
    ) {
      onErro(
        "Finalize a evolução antes de emitir o PDF.",
      );

      return;
    }

    try {
      setProcessando(
        true,
      );

      limparAvisos();

      const pdf =
        await obterPdfVisualizacao();

      if (
        !(
          pdf instanceof
          Blob
        ) ||
        pdf.size <
          5
      ) {
        throw new Error(
          "Não foi possível gerar um PDF válido.",
        );
      }

      baixarBlobEvolucao(
        pdf,
        obterNomeArquivo(
          registroAssinado
            ? "evolucao-assinada"
            : "evolucao-clinica",
        ),
      );

      onMensagem(
        registroAssinado
          ? "PDF assinado baixado com sucesso."
          : "PDF da evolução emitido com sucesso.",
      );
    }
    catch (erro) {
      console.error(
        erro,
      );

      onErro(
        extrairMensagemErro(
          erro,
          "Não foi possível baixar o PDF.",
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  async function assinarDigitalmente() {
    if (
      !podeAssinar
    ) {
      onErro(
        "Somente evoluções finalizadas podem ser assinadas.",
      );

      return;
    }

    try {
      setProcessando(
        true,
      );

      limparAvisos();

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      if (
        !configuracao.disponivel
      ) {
        throw new Error(
          "O Assinador Local não está configurado neste computador.",
        );
      }

      const status =
        await verificarAssinadorWindows(
          configuracao,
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
            "Assinar esta evolução clínica digitalmente?",
            "",
            `Certificado: ${certificado.titular}`,
            "",
            "Depois da assinatura, o PDF assinado será armazenado como documento definitivo.",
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

      const pdfOriginal =
        await gerarPdfEvolucao({
          evolucao,
          paciente,
          certificado,
          dataAssinatura,
          padraoAssinatura:
            status.padrao ||
            "PAdES",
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
          "Não foi possível gerar o PDF original da evolução.",
        );
      }

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          "Evolução clínica assinada digitalmente",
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
        status.padrao ||
        "PAdES";

      const provedor =
        certificadoRetornado
          .provedor ||
        status.provedor ||
        "";

      const registro =
        await registrarAssinaturaEvolucaoWindows(
          evolucao.id,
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

      baixarBlobEvolucao(
        pdfAssinado,
        registro.nomeArquivo ||
          criarNomeArquivoEvolucao(
            evolucao,
            paciente,
            "evolucao-assinada",
          ),
      );

      await onAtualizar();

      onMensagem(
        "Evolução assinada, registrada e baixada com sucesso.",
      );
    }
    catch (erro) {
      console.error(
        erro,
      );

      onErro(
        extrairMensagemErro(
          erro,
          "Não foi possível assinar digitalmente a evolução.",
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  if (
    !registroFinalizado
  ) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() =>
          void visualizarPdf()
        }
        disabled={
          bloqueado
        }
      >
        <FiEye />

        Visualizar PDF
      </button>

      <button
        type="button"
        onClick={() =>
          void baixarPdf()
        }
        disabled={
          bloqueado
        }
      >
        <FiDownload />

        {registroAssinado
          ? "Baixar assinado"
          : "Baixar PDF"}
      </button>

      {EXIBIR_ASSINATURA_DIGITAL && podeAssinar && (
        <button
          type="button"
          onClick={() =>
            void assinarDigitalmente()
          }
          disabled={
            bloqueado
          }
        >
          <FiKey />

          {processando
            ? "Processando..."
            : "Assinar digitalmente"}
        </button>
      )}
    </>
  );
}

export default AcoesPdfEvolucao;

/*
 * ACOES_PDF_ASSINATURA_EVOLUCAO_FIM
 */
