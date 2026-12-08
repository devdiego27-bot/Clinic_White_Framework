import type {
  AreaSistema,
  PerfilUsuario,
  ProfissaoUsuario,
} from "./auth";

export interface UsuarioSistema {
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

  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ResumoUsuarios {
  total: number;
  ativos: number;
  inativos: number;
  administradores: number;
  recepcao: number;
  profissionais: number;
  financeiro: number;
  dentistas?: number;
  biomedicos?: number;
  harmonizadores?: number;
  acessoHarmonizacao?: number;
  acessoOdontologia?: number;
}

export interface RespostaListaUsuarios {
  usuarios:
    UsuarioSistema[];

  resumo:
    ResumoUsuarios;
}

export interface RespostaStatusUsuario {
  mensagem: string;
  usuario:
    UsuarioSistema;
}

export interface RespostaRedefinirSenha {
  mensagem: string;

  usuario: {
    id: string;
    nome: string;
    email: string;
  };
}

export interface DadosCriarUsuario {
  nome: string;
  email: string;
  senha: string;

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

  modulosPermitidos?:
    string[];

  ativo: boolean;
}

export interface DadosAtualizarUsuario {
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

  modulosPermitidos?:
    string[];

  ativo: boolean;
}