import type {
  AtualizarPlanoTratamentoDados,
  CriarPlanoTratamentoDados,
  ItemPlanoTratamentoDados,
  PlanoTratamentoOdontologico,
  PlanoTratamentoOpcoes,
  RegistrarAceitePlanoTratamentoDados,
  ResultadoItemPlanoTratamento,
  ResultadoRemocaoItemPlanoTratamento,
  StatusPlanoTratamentoOdontologico,
} from "../types/plano-tratamento-odontologico";

import api from "./api";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "./documentos-pacientes";

interface RespostaListaPlanos {
  planos: PlanoTratamentoOdontologico[];
}

interface RespostaPlano {
  plano: PlanoTratamentoOdontologico;
}

interface RespostaAceitePlano {
  mensagem: string;
  plano: PlanoTratamentoOdontologico;
}

interface RespostaAssinaturaPlano {
  mensagem: string;
  nomeArquivo: string;
  plano: PlanoTratamentoOdontologico;
}

interface RespostaOpcoes {
  opcoes: PlanoTratamentoOpcoes;
}

function obterRotaPlanos(
  pacienteId: string,
) {
  return (
    `/pacientes/${pacienteId}` +
    "/odontologia/planos-tratamento"
  );
}

export async function listarPlanosTratamentoPaciente(
  pacienteId: string,
  status?: StatusPlanoTratamentoOdontologico | null,
) {
  const response =
    await api.get<RespostaListaPlanos>(
      obterRotaPlanos(
        pacienteId,
      ),
      {
        params:
          status
            ? {
                status,
              }
            : undefined,
      },
    );

  return response.data.planos;
}

export async function listarOpcoesPlanoTratamentoPaciente(
  pacienteId: string,
) {
  const response =
    await api.get<RespostaOpcoes>(
      `${obterRotaPlanos(
        pacienteId,
      )}/opcoes`,
    );

  return response.data.opcoes;
}

export async function criarPlanoTratamentoPaciente(
  pacienteId: string,
  dados: CriarPlanoTratamentoDados,
) {
  const response =
    await api.post<RespostaPlano>(
      obterRotaPlanos(
        pacienteId,
      ),
      dados,
    );

  return response.data.plano;
}

export async function buscarPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
) {
  const response =
    await api.get<RespostaPlano>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}`,
    );

  return response.data.plano;
}

export async function atualizarPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  dados: AtualizarPlanoTratamentoDados,
) {
  const response =
    await api.patch<RespostaPlano>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}`,
      dados,
    );

  return response.data.plano;
}

export async function adicionarItemPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  dados: ItemPlanoTratamentoDados,
) {
  const response =
    await api.post<ResultadoItemPlanoTratamento>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}/itens`,
      dados,
    );

  return response.data;
}

export async function atualizarItemPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  itemId: string,
  dados: ItemPlanoTratamentoDados,
) {
  const response =
    await api.patch<ResultadoItemPlanoTratamento>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}/itens/${itemId}`,
      dados,
    );

  return response.data;
}

export async function cancelarConclusaoItemPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  itemId: string,
  motivo: string,
) {
  const response =
    await api.post<{
      item: ResultadoItemPlanoTratamento["item"];
    }>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}/itens/${itemId}/cancelar-conclusao`,
      {
        motivo,
      },
    );

  return response.data.item;
}

export async function removerItemPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  itemId: string,
) {
  const response =
    await api.delete<ResultadoRemocaoItemPlanoTratamento>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}/itens/${itemId}`,
    );

  return response.data;
}
export async function concluirPlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  profissionalResponsavelId?: string | null,
) {
  const response =
    await api.post<RespostaPlano>(
      `${obterRotaPlanos(
        pacienteId,
      )}/${planoId}/concluir`,
      {
        profissionalResponsavelId:
          profissionalResponsavelId ||
          null,
      },
    );

  return response.data.plano;
}
export async function registrarAceitePlanoTratamentoPaciente(
  pacienteId: string,
  planoId: string,
  dados: RegistrarAceitePlanoTratamentoDados,
) {
  const response =
    await api.post<RespostaAceitePlano>(
      obterRotaPlanos(pacienteId) + "/" + planoId + "/aceite",
      dados,
    );

  return response.data.plano;
}

/* ASSINATURA_LOCAL_PLANO_ODONTOLOGICO_SERVICO */
export async function registrarAssinaturaPlanoTratamentoOdontologicoWindows(
  pacienteId: string,
  planoId: string,
  pdfOriginal: Blob,
  pdfAssinado: Blob,
  metodo: MetodoAssinaturaWindows,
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
    "plano-tratamento-odontologico-original.pdf",
  );

  formulario.append(
    "pdfAssinado",
    pdfAssinado,
    "plano-tratamento-odontologico-assinado.pdf",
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

  const response =
    await api.postForm<RespostaAssinaturaPlano>(
      obterRotaPlanos(pacienteId) +
        "/" +
        planoId +
        "/assinatura-local",
      formulario,
    );

  return response.data;
}

export async function baixarPdfAssinadoPlanoTratamentoOdontologico(
  pacienteId: string,
  planoId: string,
) {
  const response =
    await api.get<Blob>(
      obterRotaPlanos(pacienteId) +
        "/" +
        planoId +
        "/pdf-assinado-local",
      {
        responseType:
          "blob",
      },
    );

  return response.data;
}
/* ASSINATURA_LOCAL_PLANO_ODONTOLOGICO_SERVICO_FIM */
