// Rótulos em linguagem da clínica a partir de códigos internos (enums,
// nomes de campo e de entidade). A tela nunca deve mostrar o código cru
// ("HARMONIZACAO", "CLASSIFICACAO", "ACOES"): aqui ele vira texto
// acentuado e legível ("Harmonização", "Classificação", "Ações").

const PALAVRAS_ACENTUADAS: Record<string, string> = {
  acao: "ação",
  acoes: "ações",
  administracao: "administração",
  alteracao: "alteração",
  anuncios: "anúncios",
  anamnese: "anamnese",
  area: "área",
  areas: "áreas",
  atualizacao: "atualização",
  autenticacao: "autenticação",
  avaliacao: "avaliação",
  cancelamento: "cancelamento",
  classificacao: "classificação",
  clinica: "clínica",
  codigo: "código",
  comunicacao: "comunicação",
  confirmacao: "confirmação",
  confirmacoes: "confirmações",
  configuracao: "configuração",
  consulta: "consulta",
  criacao: "criação",
  data: "data",
  descricao: "descrição",
  desativacao: "desativação",
  documento: "documento",
  documentos: "documentos",
  endereco: "endereço",
  evolucao: "evolução",
  evolucoes: "evoluções",
  exclusao: "exclusão",
  gestao: "gestão",
  harmonizacao: "harmonização",
  historico: "histórico",
  informacao: "informação",
  informacoes: "informações",
  laboratorio: "laboratório",
  movimentacao: "movimentação",
  movimentacoes: "movimentações",
  nao: "não",
  numero: "número",
  observacao: "observação",
  observacoes: "observações",
  odontologia: "odontologia",
  operacao: "operação",
  orcamento: "orçamento",
  orcamentos: "orçamentos",
  origem: "origem",
  padrao: "padrão",
  paciente: "paciente",
  pacientes: "pacientes",
  permissao: "permissão",
  permissoes: "permissões",
  producao: "produção",
  prontuario: "prontuário",
  proxima: "próxima",
  proximo: "próximo",
  protese: "prótese",
  recepcao: "recepção",
  redefinicao: "redefinição",
  relatorio: "relatório",
  relatorios: "relatórios",
  sala: "sala",
  saude: "saúde",
  situacao: "situação",
  ultima: "última",
  ultimo: "último",
  usuario: "usuário",
  usuarios: "usuários",
  validade: "validade",
  valor: "valor",
  vencimento: "vencimento",
};

// Códigos compostos conhecidos, traduzidos por inteiro.
const ROTULOS_CODIGO: Record<string, string> = {
  ADMIN: "Administrador",
  AMBOS: "Odontologia e Harmonização",
  ATIVAR: "Ativação",
  ALTERAR_SENHA: "Alteração de senha",
  CADASTROS: "Cadastros",
  CANCELAR: "Cancelamento",
  CONFIRMACAO: "Confirmação",
  CONFIRMACOES: "Confirmações",
  CONFIRMAR: "Confirmação",
  CRIAR: "Cadastro",
  DESATIVAR: "Desativação",
  EDITAR: "Edição",
  ESTORNAR: "Estorno",
  ESTOQUE: "Estoque",
  EXCLUIR: "Exclusão",
  FINANCEIRO: "Financeiro",
  HARMONIZACAO: "Harmonização",
  HARMONIZADOR: "Harmonizador",
  LABORATORIO_PROTESE: "Laboratório de prótese",
  LOGIN: "Entrada no sistema",
  LOGOUT: "Saída do sistema",
  MARKETING: "Marketing",
  ODONTOLOGIA: "Odontologia",
  ORTODONTIA: "Ortodontia",
  PAGAR: "Pagamento",
  PROFISSIONAL: "Profissional",
  RECEPCAO: "Recepção",
  REDEFINIR_SENHA: "Redefinição de senha",
};

function capitalizar(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// "HARMONIZACAO" -> "Harmonização"; "classificacaoPaciente" ->
// "Classificação paciente"; "dadosAnteriores" -> "Dados anteriores".
export function formatarRotuloClinica(
  valor: string | null | undefined,
): string {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "Não informado";
  if (ROTULOS_CODIGO[bruto]) return ROTULOS_CODIGO[bruto];

  const palavras = bruto
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((palavra) => {
      const minuscula = palavra.toLowerCase();
      return PALAVRAS_ACENTUADAS[minuscula] ?? minuscula;
    });

  if (palavras.length === 0) return "Não informado";
  return capitalizar(palavras.join(" "));
}

// true quando o valor parece código interno (enum), não texto da clínica.
export function pareceCodigoInterno(valor: unknown): boolean {
  return (
    typeof valor === "string" &&
    /^[A-Z][A-Z0-9_]*$/.test(valor.trim()) &&
    valor.trim().length > 2
  );
}

// Valor de listagem: código interno vira rótulo; texto comum fica como está.
export function formatarValorClinica(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") {
    return "Não informado";
  }
  if (pareceCodigoInterno(valor)) {
    return formatarRotuloClinica(String(valor));
  }
  return String(valor);
}
