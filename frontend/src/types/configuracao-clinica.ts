import type {
  AreaSistema,
} from "./auth";

export type ModoClinica =
  | "HARMONIZACAO"
  | "ODONTOLOGIA"
  | "AMBOS";

export interface ConfiguracaoClinicaAdministrativa {
  id: string;
  nomeSistema: string;
  // Identidade para documentos (varredura 8); null = omitir no papel.
  nomeClinica?: string | null;
  endereco?: string | null;
  telefone?: string | null;
  cnpj?: string | null;
  cidade?: string | null;
  estado?: string | null;

  modoClinica:
    ModoClinica;

  areasHabilitadas:
    AreaSistema[];

  createdAt: string;
  updatedAt: string;
}

export interface RespostaConfiguracaoClinica {
  configuracao:
    ConfiguracaoClinicaAdministrativa;
}

export interface RespostaAtualizarConfiguracaoClinica {
  mensagem: string;

  configuracao:
    ConfiguracaoClinicaAdministrativa;
}

export interface DadosAtualizarConfiguracaoClinica {
  nomeSistema: string;
  nomeClinica?: string | null;
  endereco?: string | null;
  telefone?: string | null;
  cnpj?: string | null;
  cidade?: string | null;
  estado?: string | null;

  modoClinica:
    ModoClinica;
}