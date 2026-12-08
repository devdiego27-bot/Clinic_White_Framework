import axios from "axios";

import api from "./api";

import { executarPublicacaoAutomatica } from "./publicacao-automatica";

export interface ConfiguracaoConstrutorIa {
  ativo: boolean;
  modo: string;
  maximoArquivos: number;
  maximoTentativas: number;
  execucaoComandosAtiva: boolean;
}

export interface RespostaStatusConstrutorIa {
  sucesso: true;
  construtorIa: ConfiguracaoConstrutorIa;
  mensagem: string;
  data: string;
}

export interface ErroValidacaoEspecificacao {
  caminho: string;
  codigo: string;
  mensagem: string;
}

export interface UsuarioValidador {
  id: string;
  nome: string;
  perfil: string;
}

export interface RespostaValidacaoEspecificacao {
  sucesso: boolean;
  valida: boolean;

  especificacao:
    | Record<string, unknown>
    | null;

  erros:
    ErroValidacaoEspecificacao[];

  validadoPor?: UsuarioValidador;
  validadoEm?: string;
}

export interface ArquivoPreviewConstrutorIa {
  caminho: string;

  destinoSugerido:
    | string
    | null;

  tamanhoBytes: number;
}

export interface ModuloPreviewConstrutorIa {
  nome: string;
  titulo: string;
  rota: string;
  modelo: string;
  tabela: string;
}

export interface PreviewConstrutorIa {
  id: string;
  criadoEm: string;
  pasta: string;
  modulo: ModuloPreviewConstrutorIa;
  totalArquivos: number;
  arquivos: ArquivoPreviewConstrutorIa[];
}

export interface RespostaPreviewConstrutorIa {
  sucesso: true;
  preview: PreviewConstrutorIa;
}

export interface ErroGeracaoPreview {
  codigo: string;
  mensagem: string;
  detalhes: ErroValidacaoEspecificacao[];
}

export interface RespostaErroPreviewConstrutorIa {
  sucesso: false;
  preview: null;
  erro: ErroGeracaoPreview;
}

export type RespostaGeracaoPreviewConstrutorIa =
  | RespostaPreviewConstrutorIa
  | RespostaErroPreviewConstrutorIa;

export interface ConteudoArquivoPreviewConstrutorIa {
  previewId: string;
  caminho: string;

  destinoSugerido:
    | string
    | null;

  tamanhoBytes: number;
  linguagem: string;
  conteudo: string;
}

export interface RespostaConteudoArquivoPreview {
  sucesso: true;
  arquivo: ConteudoArquivoPreviewConstrutorIa;
}

export interface RespostaErroConteudoArquivoPreview {
  sucesso: false;
  arquivo: null;

  erro: {
    codigo: string;
    mensagem: string;
  };
}

export type RespostaLeituraArquivoPreview =
  | RespostaConteudoArquivoPreview
  | RespostaErroConteudoArquivoPreview;

export type StatusOperacaoPublicacao =
  | "NOVO"
  | "IDENTICO"
  | "PENDENTE"
  | "JA_INTEGRADO"
  | "CONFLITO";

export interface OperacaoPlanoPublicacao {
  tipo: string;

  origem:
    | string
    | null;

  destino: string;
  status: StatusOperacaoPublicacao;
  motivo: string;
  hashOrigem?: string;
  hashDestino?: string;
}

export interface ResumoPlanoPublicacao {
  totalOperacoes: number;
  novos: number;
  identicos: number;
  pendentesIntegracao: number;
  jaIntegrados: number;
  conflitos: number;
}

export interface ModuloPlanoPublicacao {
  nome: string;
  titulo: string;
  rota: string;
  modelo: string;
  tabela: string;
}

export interface PlanoPublicacaoConstrutorIa {
  previewId: string;
  criadoEm: string;
  modulo: ModuloPlanoPublicacao;
  podePublicar: boolean;
  resumo: ResumoPlanoPublicacao;
  operacoes: OperacaoPlanoPublicacao[];
}

export interface RespostaPlanoPublicacao {
  sucesso: true;
  plano: PlanoPublicacaoConstrutorIa;
}

export interface RespostaErroPlanoPublicacao {
  sucesso: false;
  plano: null;

  erro: {
    codigo: string;
    mensagem: string;
    detalhes?: unknown[];
  };
}

export type RespostaAnalisePublicacao =
  | RespostaPlanoPublicacao
  | RespostaErroPlanoPublicacao;

export interface AlteracaoPreparacaoPublicacao {
  tipo: string;
  destino: string;
  resultado: string;
}

export interface PreparacaoPublicacaoConstrutorIa {
  versao: string;
  sucesso: true;
  preparacaoId: string;
  previewId: string;
  preparadoEm: string;
  modulo: ModuloPlanoPublicacao;
  totalAlteracoes: number;
  alteracoes: AlteracaoPreparacaoPublicacao[];
  proximaEtapa: string;
}

export interface RespostaErroPreparacaoPublicacao {
  sucesso: false;
  preparacao: null;

  erro: {
    codigo: string;
    mensagem: string;
    detalhes: unknown[];
  };
}

export type RespostaPreparacaoPublicacao =
  | PreparacaoPublicacaoConstrutorIa
  | RespostaErroPreparacaoPublicacao;

export interface MigrationPublicacao {
  nome: string;
  caminho: string;
}

export interface ValidacoesPublicacao {
  prisma: boolean;
  prismaClient: boolean;
  backend: boolean;
  frontend: boolean;
  migrationAplicada: boolean;
  migrationsSincronizadas: boolean;
}

export interface PublicacaoConstrutorIa {
  versao: string;
  publicacaoId: string;
  previewId: string;
  preparacaoId: string;
  execucaoId: string;
  publicadoEm: string;

  publicadoPor:
    | {
        id: string;
        nome: string;
        perfil: string;
      }
    | null;

  modulo: ModuloPlanoPublicacao;
  migration: MigrationPublicacao;
  validacoes: ValidacoesPublicacao;
  log: string;

  rollback: {
    arquivosViaBackup: boolean;
    bancoAutomatico: boolean;
    observacao: string;
  };

  estado: "PUBLICADO";
}

export interface RespostaConclusaoPublicacao {
  sucesso: true;
  publicacao: PublicacaoConstrutorIa;
}

export interface RespostaErroConclusaoPublicacao {
  sucesso: false;
  publicacao: null;

  erro: {
    codigo: string;
    mensagem: string;
    detalhes: unknown[];
  };
}

export type RespostaFinalizacaoPublicacao =
  | RespostaConclusaoPublicacao
  | RespostaErroConclusaoPublicacao;

export interface RespostaDesfazerPreparacao {
  sucesso: true;
  preparacaoId: string;
  previewId: string;
  desfeitoEm: string;
  mensagem: string;
}

export interface RespostaErroDesfazerPreparacao {
  sucesso: false;
  desfazer: null;

  erro: {
    codigo: string;
    mensagem: string;
    detalhes: unknown[];
  };
}

export type RespostaRestauracaoPreparacao =
  | RespostaDesfazerPreparacao
  | RespostaErroDesfazerPreparacao;

function ehObjeto(
  valor: unknown,
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(
      valor,
    )
  );
}

function ehErroValidacao(
  valor: unknown,
): valor is ErroValidacaoEspecificacao {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    typeof valor.caminho === "string" &&
    typeof valor.codigo === "string" &&
    typeof valor.mensagem === "string"
  );
}

function ehErroApi(
  valor: unknown,
): valor is {
  codigo: string;
  mensagem: string;
  detalhes?: unknown[];
} {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    typeof valor.codigo === "string" &&
    typeof valor.mensagem === "string" &&
    (
      valor.detalhes === undefined ||
      Array.isArray(
        valor.detalhes,
      )
    )
  );
}

function ehRespostaValidacao(
  valor: unknown,
): valor is RespostaValidacaoEspecificacao {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    typeof valor.sucesso === "boolean" &&
    typeof valor.valida === "boolean" &&
    Array.isArray(
      valor.erros,
    ) &&
    valor.erros.every(
      ehErroValidacao,
    )
  );
}

function ehRespostaErroPreview(
  valor: unknown,
): valor is RespostaErroPreviewConstrutorIa {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  if (
    valor.sucesso !== false ||
    valor.preview !== null
  ) {
    return false;
  }

  const erro =
    valor.erro;

  return (
    ehObjeto(
      erro,
    ) &&
    typeof erro.codigo === "string" &&
    typeof erro.mensagem === "string" &&
    Array.isArray(
      erro.detalhes,
    )
  );
}

function ehRespostaErroConteudo(
  valor: unknown,
): valor is RespostaErroConteudoArquivoPreview {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  if (
    valor.sucesso !== false ||
    valor.arquivo !== null
  ) {
    return false;
  }

  return ehErroApi(
    valor.erro,
  );
}

function ehRespostaErroPlano(
  valor: unknown,
): valor is RespostaErroPlanoPublicacao {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    valor.sucesso === false &&
    valor.plano === null &&
    ehErroApi(
      valor.erro,
    )
  );
}

function ehRespostaErroPreparacao(
  valor: unknown,
): valor is RespostaErroPreparacaoPublicacao {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    valor.sucesso === false &&
    valor.preparacao === null &&
    ehErroApi(
      valor.erro,
    )
  );
}

function ehRespostaErroDesfazer(
  valor: unknown,
): valor is RespostaErroDesfazerPreparacao {
  if (
    !ehObjeto(
      valor,
    )
  ) {
    return false;
  }

  return (
    valor.sucesso === false &&
    valor.desfazer === null &&
    ehErroApi(
      valor.erro,
    )
  );
}

export async function consultarStatusConstrutorIa():
  Promise<RespostaStatusConstrutorIa> {
  const resposta =
    await api.get<RespostaStatusConstrutorIa>(
      "/construtor-ia/status",
    );

  return resposta.data;
}

export async function validarEspecificacaoConstrutorIa(
  especificacao: unknown,
): Promise<RespostaValidacaoEspecificacao> {
  try {
    const resposta =
      await api.post<RespostaValidacaoEspecificacao>(
        "/construtor-ia/validar-especificacao",
        {
          especificacao,
        },
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaValidacao(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export async function gerarPreviewConstrutorIa(
  especificacao: unknown,
): Promise<RespostaGeracaoPreviewConstrutorIa> {
  try {
    const resposta =
      await api.post<RespostaPreviewConstrutorIa>(
        "/construtor-ia/gerar-preview",
        {
          especificacao,
        },
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaErroPreview(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export async function lerArquivoPreviewConstrutorIa(
  previewId: string,
  caminho: string,
  signal?: AbortSignal,
): Promise<RespostaLeituraArquivoPreview> {
  try {
    const resposta =
      await api.get<RespostaConteudoArquivoPreview>(
        `/construtor-ia/previews/${encodeURIComponent(
          previewId,
        )}/arquivo`,
        {
          params: {
            caminho,
          },

          signal,
        },
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaErroConteudo(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export async function analisarPublicacaoPreview(
  previewId: string,
): Promise<RespostaAnalisePublicacao> {
  try {
    const resposta =
      await api.post<RespostaPlanoPublicacao>(
        `/construtor-ia/previews/${encodeURIComponent(
          previewId,
        )}/planejar-publicacao`,
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaErroPlano(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export async function prepararPublicacaoPreviewConstrutorIa(
  previewId: string,
  confirmacao: string,
): Promise<RespostaPreparacaoPublicacao> {
  try {
    const resposta =
      await api.post<PreparacaoPublicacaoConstrutorIa>(
        `/construtor-ia/previews/${encodeURIComponent(
          previewId,
        )}/preparar-publicacao`,
        {
          confirmacao,
        },
        {
          timeout:
            120_000,
        },
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaErroPreparacao(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export async function concluirPublicacaoPreparadaConstrutorIa(
  preparacaoId: string,
  confirmacao: string,
): Promise<RespostaFinalizacaoPublicacao> {
  return executarPublicacaoAutomatica(
    preparacaoId,
    confirmacao,
  );
}

export async function desfazerPreparacaoConstrutorIa(
  preparacaoId: string,
  confirmacao: string,
): Promise<RespostaRestauracaoPreparacao> {
  try {
    const resposta =
      await api.post<RespostaDesfazerPreparacao>(
        `/construtor-ia/preparacoes/${encodeURIComponent(
          preparacaoId,
        )}/desfazer`,
        {
          confirmacao,
        },
        {
          timeout:
            120_000,
        },
      );

    return resposta.data;
  } catch (error) {
    if (
      axios.isAxiosError(
        error,
      ) &&
      ehRespostaErroDesfazer(
        error.response?.data,
      )
    ) {
      return error.response.data;
    }

    throw error;
  }
}

export interface InformacoesGeracaoIa {
  provedor: string;
  modelo: string;
  tentativa: number;
  respostaId: string | null;
}

export interface RespostaGeracaoEspecificacaoIa {
  sucesso: true;

  especificacao:
    Record<string, unknown>;

  validacao:
    RespostaValidacaoEspecificacao;

  ia:
    InformacoesGeracaoIa;

  geradoPor: {
    id: string;
    nome: string;
    perfil: string;
  };

  geradoEm: string;
}

export async function gerarEspecificacaoIaConstrutor(
  prompt: string,
): Promise<RespostaGeracaoEspecificacaoIa> {
  const resposta =
    await api.post<RespostaGeracaoEspecificacaoIa>(
      "/construtor-ia/gerar-especificacao-ia",
      {
        prompt,
      },
      {
        timeout:
          180_000,
      },
    );

  return resposta.data;
}
