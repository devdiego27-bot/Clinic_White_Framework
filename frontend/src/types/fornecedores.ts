export interface ContagemFornecedor {
  contasPagar: number;
}

export interface Fornecedor {
  id: string;

  nomeFantasia: string;
  razaoSocial: string | null;
  cpfCnpj: string | null;

  telefone: string | null;
  whatsapp: string | null;
  email: string | null;

  cep: string | null;
  rua: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  complemento: string | null;

  contatoResponsavel: string | null;
  observacoes: string | null;

  ativo: boolean;

  createdAt: string;
  updatedAt: string;

  _count: ContagemFornecedor;
}

export interface ResumoFornecedores {
  total: number;
  ativos: number;
  inativos: number;
  vinculadosContasPagar: number;
}

export interface RespostaFornecedores {
  fornecedores: Fornecedor[];
  resumo: ResumoFornecedores;
}

export interface FiltrosFornecedores {
  busca?: string;
  cidade?: string;
  estado?: string;
  ativo?: "" | "true" | "false";
}

export interface DadosFornecedor {
  nomeFantasia: string;
  razaoSocial?: string | null;
  cpfCnpj?: string | null;

  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;

  cep?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  complemento?: string | null;

  contatoResponsavel?: string | null;
  observacoes?: string | null;

  ativo: boolean;
}

export interface RespostaAlteracaoStatusFornecedor {
  mensagem: string;
  fornecedor: Fornecedor;
}