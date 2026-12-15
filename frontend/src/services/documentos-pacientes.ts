import {
  assinarPdfMarcella,
  detectarExtensaoMarcella,
  listarCertificadosMarcella,
  verificarAssinadorMarcella,
} from "./assinador-marcella";

import api from "./api";

import type {
  DadosEmissaoDocumento,
  DocumentoEmitidoPaciente,
} from "../types/documentos-pacientes";

export async function listarDocumentosPaciente(
  pacienteId: string,
) {
  const resposta =
    await api.get<{
      itens:
        DocumentoEmitidoPaciente[];
    }>(
      `/documentos-pacientes/paciente/${pacienteId}`,
    );

  return resposta.data.itens;
}

export interface MedicamentoCatalogoDocumento {
  id: string;
  nome: string;
  nomeComercial?: string | null;
  principioAtivo?: string | null;
  apresentacao?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  fabricante?: string | null;
  viaAdministracaoPadrao?: string | null;
}

// Catálogo de medicamentos em Documentos nas duas áreas
// (varredura 13): backend semeia o padrão sob demanda.
export async function buscarMedicamentosDocumentos(
  pacienteId: string,
  busca: string,
) {
  const resposta = await api.get<{
    medicamentos: MedicamentoCatalogoDocumento[];
    total: number;
  }>(`/documentos-pacientes/paciente/${pacienteId}/medicamentos`, {
    params: { busca, limite: 20 },
  });
  return resposta.data.medicamentos;
}

export async function emitirDocumentoPaciente(
  pacienteId: string,
  dados: DadosEmissaoDocumento,
) {
  const resposta =
    await api.post<{
      documento:
        DocumentoEmitidoPaciente;
    }>(
      `/documentos-pacientes/paciente/${pacienteId}`,
      dados,
    );

  return resposta.data.documento;
}

export async function cancelarDocumentoPaciente(
  documentoId: string,
) {
  const resposta =
    await api.patch<{
      documento:
        DocumentoEmitidoPaciente;
    }>(
      `/documentos-pacientes/${documentoId}/cancelar`,
    );

  return resposta.data.documento;
}

/* INTEGRACAO_ASSINATURA_DIGITAL_SERVICO_INICIO */
export async function assinarDocumentoDigitalA1(
  documentoId:
    string,

  pdf:
    Blob,

  certificado:
    File,

  senha:
    string,
) {
  const dados =
    new FormData();

  dados.append(
    "pdf",
    pdf,
    "documento-original.pdf",
  );

  dados.append(
    "certificado",
    certificado,
    certificado.name,
  );

  dados.append(
    "senha",
    senha,
  );

  const resposta =
    await api.post<{
      documento:
        DocumentoEmitidoPaciente;
    }>(
      `/documentos-pacientes/${documentoId}/assinatura-digital/a1`,
      dados,
    );

  return resposta
    .data
    .documento;
}

export async function baixarPdfAssinadoDocumento(
  documentoId:
    string,
) {
  const resposta =
    await api.get<Blob>(
      `/documentos-pacientes/${documentoId}/pdf-assinado`,
      {
        responseType:
          "blob",
      },
    );

  return resposta.data;
}
/* INTEGRACAO_ASSINATURA_DIGITAL_SERVICO_FIM */


/* ASSINADOR_LOCAL_WINDOWS_SERVICO */
export type MetodoAssinaturaWindows =
  | "A1_INSTALADO"
  | "A3";

export interface ConfiguracaoAssinadorWindows {
  disponivel:
    boolean;

  porta:
    number;

  urlBase:
    string;

  token:
    string;

  canal?:
    "EXTENSAO" |
    "LEGADO";
}

export interface StatusAssinadorWindows {
  status:
    string;

  versao:
    string;

  certificados:
    number;

  assinatura:
    string;

  padrao:
    string;

  provedor:
    string;
}

export interface CertificadoWindows {
  titular:
    string;

  emissor:
    string;

  thumbprint:
    string;

  fingerprintSha256:
    string;

  validoDe:
    string;

  validoAte:
    string;

  algoritmo:
    string;

  possuiChavePrivada:
    boolean;

  permiteAssinatura:
    boolean;

  situacao:
    string;

  padrao?:
    string;

  provedor?:
    string;
}

async function lerErroAssinadorWindows(
  resposta:
    Response,
) {
  const texto =
    await resposta.text();

  if (!texto) {
    return "O Assinador Local retornou um erro.";
  }

  try {
    const dados =
      JSON.parse(
        texto,
      ) as {
        erro?: string;
        mensagem?: string;
      };

    return (
      dados.erro ||
      dados.mensagem ||
      texto
    );
  }
  catch {
    return texto;
  }
}

function decodificarCabecalhoLocal(
  valor:
    string |
    null,
) {
  if (!valor) {
    return "";
  }

  const normalizado =
    valor
      .replace(
        /-/g,
        "+",
      )
      .replace(
        /_/g,
        "/",
      );

  const preenchimento =
    "=".repeat(
      (
        4 -
        (
          normalizado.length %
          4
        )
      ) %
      4,
    );

  const binario =
    window.atob(
      normalizado +
      preenchimento,
    );

  const bytes =
    Uint8Array.from(
      binario,
      (
        caractere,
      ) =>
        caractere.charCodeAt(
          0,
        ),
    );

  return new TextDecoder()
    .decode(
      bytes,
    );
}

export async function obterConfiguracaoAssinadorWindows() {
  const extensao =
    await detectarExtensaoMarcella();

  if (
    extensao.instalada
  ) {
    return {
      disponivel:
        true,

      porta:
        38471,

      urlBase:
        "marcellaerp-assinador://extensao",

      token:
        "",

      canal:
        "EXTENSAO" as const,
    };
  }

  const resposta =
    await api.get<ConfiguracaoAssinadorWindows>(
      "/documentos-pacientes/assinatura-local/configuracao",
    );

  return {
    ...resposta.data,

    canal:
      "LEGADO" as const,
  };
}

export async function verificarAssinadorWindows(
  configuracao:
    ConfiguracaoAssinadorWindows,
) {
  if (
    configuracao.canal ===
      "EXTENSAO"
  ) {
    return await verificarAssinadorMarcella();
  }

  const resposta =
    await fetch(
      `${configuracao.urlBase}/health`,
      {
        method:
          "GET",

        cache:
          "no-store",

        headers: {
          "X-Clinica-Token":
            configuracao.token,
        },
      },
    );

  if (!resposta.ok) {
    throw new Error(
      await lerErroAssinadorWindows(
        resposta,
      ),
    );
  }

  return await resposta.json() as
    StatusAssinadorWindows;
}

function certificadoWindowsAptoParaAssinatura(
  certificado: CertificadoWindows,
) {
  return (
    certificado.situacao ===
      "VALIDO" &&
    certificado.possuiChavePrivada &&
    certificado.permiteAssinatura &&
    Boolean(
      certificado.thumbprint,
    )
  );
}

export async function listarCertificadosWindows(
  configuracao:
    ConfiguracaoAssinadorWindows,
) {
  if (
    configuracao.canal ===
      "EXTENSAO"
  ) {
    return (
      await listarCertificadosMarcella()
    ).filter(
      certificadoWindowsAptoParaAssinatura,
    );
  }

  const resposta =
    await fetch(
      `${configuracao.urlBase}/certificates`,
      {
        method:
          "GET",

        cache:
          "no-store",

        headers: {
          "X-Clinica-Token":
            configuracao.token,
        },
      },
    );

  if (!resposta.ok) {
    throw new Error(
      await lerErroAssinadorWindows(
        resposta,
      ),
    );
  }

  const dados =
    await resposta.json() as {
      certificados:
        CertificadoWindows[];
    };

  return dados.certificados.filter(
    certificadoWindowsAptoParaAssinatura,
  );
}

export async function assinarPdfNoWindows(
  configuracao:
    ConfiguracaoAssinadorWindows,

  pdf:
    Blob,

  thumbprint:
    string,

  motivo:
    string,
) {
  if (
    configuracao.canal ===
      "EXTENSAO"
  ) {
    return await assinarPdfMarcella(
      pdf,
      thumbprint,
      motivo,
    );
  }

  const resposta =
    await fetch(
      `${configuracao.urlBase}/sign`,
      {
        method:
          "POST",

        cache:
          "no-store",

        headers: {
          "Content-Type":
            "application/pdf",

          "X-Clinica-Token":
            configuracao.token,

          "X-Clinica-Certificate-Thumbprint":
            thumbprint,

          "X-Clinica-Signature-Reason":
            motivo,
        },

        body:
          pdf,
      },
    );

  if (!resposta.ok) {
    throw new Error(
      await lerErroAssinadorWindows(
        resposta,
      ),
    );
  }

  const pdfAssinado =
    await resposta.blob();

  return {
    pdf:
      pdfAssinado,

    certificado: {
      thumbprint:
        resposta.headers.get(
          "X-Clinica-Certificate-Thumbprint",
        ) ||
        thumbprint,

      fingerprintSha256:
        resposta.headers.get(
          "X-Clinica-Certificate-Sha256",
        ) ||
        "",

      titular:
        decodificarCabecalhoLocal(
          resposta.headers.get(
            "X-Clinica-Certificate-Subject",
          ),
        ),

      emissor:
        decodificarCabecalhoLocal(
          resposta.headers.get(
            "X-Clinica-Certificate-Issuer",
          ),
        ),

      validoAte:
        resposta.headers.get(
          "X-Clinica-Certificate-Valid-To",
        ) ||
        "",

      padrao:
        resposta.headers.get(
          "X-Clinica-Signature-Standard",
        ) ||
        "PAdES_BASELINE_B",

      provedor:
        resposta.headers.get(
          "X-Clinica-Signature-Provider",
        ) ||
        "WINDOWS_MSCAPI",
    },
  };
}

export async function registrarAssinaturaWindows(
  documentoId:
    string,

  pdfOriginal:
    Blob,

  pdfAssinado:
    Blob,

  metodo:
    MetodoAssinaturaWindows,

  certificado:
    Partial<CertificadoWindows> & {
      padrao?: string;
      provedor?: string;
    },
) {
  const formulario =
    new FormData();

  formulario.append(
    "pdfOriginal",
    pdfOriginal,
    "documento-original.pdf",
  );

  formulario.append(
    "pdfAssinado",
    pdfAssinado,
    "documento-assinado.pdf",
  );

  formulario.append(
    "metodo",
    metodo,
  );

  formulario.append(
    "certificadoJson",
    JSON.stringify(
      certificado,
    ),
  );

  const resposta =
    await api.postForm<{
      mensagem:
        string;

      nomeArquivo:
        string;
    }>(
      `/documentos-pacientes/${documentoId}/assinatura-local`,
      formulario,
    );

  return resposta.data;
}

export async function baixarPdfAssinadoWindows(
  documentoId:
    string,
) {
  const resposta =
    await api.get<Blob>(
      `/documentos-pacientes/${documentoId}/pdf-assinado-local`,
      {
        responseType:
          "blob",
      },
    );

  return resposta.data;
}
