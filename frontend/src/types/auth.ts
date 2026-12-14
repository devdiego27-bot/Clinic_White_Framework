export type PerfilUsuario =
  | "ADMIN"
  | "RECEPCAO"
  | "PROFISSIONAL"
  | "FINANCEIRO";

export type AreaSistema =
  | "HARMONIZACAO"
  | "ODONTOLOGIA";

export type ModoClinica =
  | "HARMONIZACAO"
  | "ODONTOLOGIA"
  | "AMBOS";

export type ProfissaoUsuario =
  | "ADMINISTRADOR"
  | "DENTISTA"
  | "BIOMEDICO"
  | "HARMONIZADOR"
  | "RECEPCIONISTA"
  | "FINANCEIRO"
  | "OUTRO";

export interface ConfiguracaoClinicaAutenticacao {
  id: string;
  nomeSistema: string;
  // Identidade cadastrada (varredura 9): fonte autenticada do
  // cabeçalho completo, incl. CNPJ que o contexto público não expõe.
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
  createdAt?: string;
  updatedAt?: string;
}

export interface UsuarioAutenticado {
  id: string;
  nome: string;
  email: string;
  perfil:
    PerfilUsuario;
  profissao:
    ProfissaoUsuario;

  conselhoProfissional:
    string | null;

  numeroRegistroProfissional:
    string | null;

  ufRegistroProfissional:
    string | null;

  especialidadeProfissional:
    string | null;

  areaInicial:
    AreaSistema;
  areasPermitidas:
    AreaSistema[];
  modulosPermitidos:
    string[];
  areasAcesso:
    AreaSistema[];
  areaInicialEfetiva:
    AreaSistema;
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
  usuario:
    UsuarioAutenticado;
  configuracaoClinica:
    ConfiguracaoClinicaAutenticacao;
}

export interface RespostaUsuarioAutenticado {
  usuario:
    UsuarioAutenticado;
  configuracaoClinica:
    ConfiguracaoClinicaAutenticacao;
}
