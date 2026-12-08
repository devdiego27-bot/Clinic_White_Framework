export type PerfilUsuario =
  | "ADMIN"
  | "RECEPCAO"
  | "PROFISSIONAL"
  | "FINANCEIRO";

export type AreaSistema =
  | "HARMONIZACAO"
  | "ODONTOLOGIA";

export interface ConfiguracaoClinica {
  id: string;
  nomeSistema: string;
  modoClinica:
    | "HARMONIZACAO"
    | "ODONTOLOGIA"
    | "AMBOS";
  areasHabilitadas: AreaSistema[];
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;

  perfil: PerfilUsuario;

  profissao: string;

  conselhoProfissional: string | null;
  numeroRegistroProfissional: string | null;
  ufRegistroProfissional: string | null;
  especialidadeProfissional: string | null;

  areaInicial: AreaSistema;
  areasPermitidas: AreaSistema[];
  modulosPermitidos: string[];

  areasAcesso: AreaSistema[];
  areaInicialEfetiva: AreaSistema;

  ativo: boolean;
  exigirTrocaSenha: boolean;
  corPrincipal: string;

  createdAt: string;
  updatedAt: string;
}

export interface RespostaLogin {
  token: string;
  tipoToken: "Bearer";
  expiresIn: string;

  usuario: Usuario;

  configuracaoClinica:
    ConfiguracaoClinica;
}

export interface RespostaUsuario {
  usuario: Usuario;

  configuracaoClinica:
    ConfiguracaoClinica;
}
