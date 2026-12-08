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

  modoClinica:
    ModoClinica;
}