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
  identificacao: "identificação",
  profissao: "profissão",
  profissoes: "profissões",
  ultimos: "últimos",
  ultimas: "últimas",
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
  anuncio: "anúncio",
  cartao: "cartão",
  clinico: "clínico",
  convenio: "convênio",
  credito: "crédito",
  debito: "débito",
  dentario: "dentário",
  eletronica: "eletrônica",
  farmaceutico: "farmacêutico",
  formula: "fórmula",
  harmonizador: "harmonizador",
  historica: "histórica",
  invalido: "inválido",
  localizacao: "localização",
  manutencao: "manutenção",
  maxima: "máxima",
  maximo: "máximo",
  medico: "médico",
  medica: "médica",
  minima: "mínima",
  minimo: "mínimo",
  odontologica: "odontológica",
  odontologico: "odontológico",
  odontologicas: "odontológicas",
  odontologicos: "odontológicos",
  opcao: "opção",
  opcoes: "opções",
  pagina: "página",
  periodo: "período",
  prescricao: "prescrição",
  prescricoes: "prescrições",
  prontuarios: "prontuários",
  publico: "público",
  receituario: "receituário",
  regiao: "região",
  relacao: "relação",
  responsavel: "responsável",
  selecao: "seleção",
  sessao: "sessão",
  sessoes: "sessões",
  titulo: "título",
  transferencia: "transferência",
  versao: "versão",
  alergia: "alergia",
  analgesico: "analgésico",
  antibiotico: "antibiótico",
  aprovacao: "aprovação",
  assinatura: "assinatura",
  cancer: "câncer",
  carie: "cárie",
  cicatrizacao: "cicatrização",
  cirurgia: "cirurgia",
  clausula: "cláusula",
  convenios: "convênios",
  diagnostico: "diagnóstico",
  diferenca: "diferença",
  doenca: "doença",
  duracao: "duração",
  emissao: "emissão",
  fabricacao: "fabricação",
  frequencia: "frequência",
  horario: "horário",
  horarios: "horários",
  indicacao: "indicação",
  infeccao: "infecção",
  inflamacao: "inflamação",
  inicio: "início",
  inventario: "inventário",
  lesao: "lesão",
  liberacao: "liberação",
  medicacao: "medicação",
  preco: "preço",
  precos: "preços",
  pressao: "pressão",
  renovacao: "renovação",
  restauracao: "restauração",
  saida: "saída",
  saudavel: "saudável",
  termino: "término",
  vigencia: "vigência",
  vinculo: "vínculo",
  acrescimo: "acréscimo",
};

// Códigos compostos conhecidos, traduzidos por inteiro.
const ROTULOS_CODIGO: Record<string, string> = {
  ADMIN: "Administrador",
  OUTRO: "Outro",
  AMBAS: "Odontologia e Harmonização",
  NAO_INFORMADO: "Não informado",
  ENDERECO: "Endereço",
  OBSERVACAO: "Observação",
  RESPONSAVEL: "Responsável",
  PROFISSAO: "Profissão",
  IDENTIFICACAO: "Identificação",
  EXCLUSAO: "Exclusão",
  ATUALIZACAO: "Atualização",
  CRIACAO: "Criação",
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
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  TRANSFERENCIA_BANCARIA: "Transferência bancária",
  PIX: "Pix",
  BOLETO: "Boleto",
  DINHEIRO: "Dinheiro",
  CONVENIO: "Convênio",
  RECEITUARIO: "Receituário",
  PRESCRICAO: "Prescrição",
  REDEFINIR_SENHA: "Redefinição de senha",
  CARIE: "Cárie",
  areaSistema: "Área",
  AREA_SISTEMA: "Área",
  SAUDAVEL: "Saudável",
  RESTAURACAO: "Restauração",
  PROTESE: "Prótese",
  FRATURA: "Fratura",
  DESGASTE: "Desgaste",
  MANCHA: "Mancha",
  ENDODONTIA: "Endodontia",
  IMPLANTE: "Implante",
  COROA: "Coroa",
  AUSENTE: "Ausente",
  EXTRAIDO: "Extraído",
  PENDENTE: "Pendente",
  APROVADO: "Aprovado",
  REPROVADO: "Reprovado",
  CANCELADO: "Cancelado",
  EMITIDO: "Emitido",
  PAGO: "Pago",
  VENCIDO: "Vencido",
  ATRASADO: "Atrasado",
  PARCIAL: "Parcial",
  ABERTO: "Aberto",
  FECHADO: "Fechado",
  LIBERADO: "Liberado",
  PREVISTO: "Previsto",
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

// Contagem legível com plural certo e espaço garantido:
// contagemLegivel(1, "conta", "contas") -> "1 conta";
// contagemLegivel(0, "produção", "produções") -> "0 produções".
// Substitui os "produção(ões)", "item(ns)", "1 contas" da tela.
export function contagemLegivel(
  quantidade: number | null | undefined,
  singular: string,
  plural: string,
): string {
  const numero = Number(quantidade ?? 0);
  return `${numero} ${numero === 1 ? singular : plural}`;
}

// Rótulos com espaço garantido numa string só (varredura 8):
// "Passo 1 de 3" / "Página 1 de 2" nunca viram "Passo1de3" quando o
// texto é montado por pedaços JSX em contêiner flex/grid.
export function rotuloPasso(atual: number, total: number): string {
  return `Passo ${atual} de ${total}`;
}

export function rotuloPagina(pagina: number, totalPaginas: number): string {
  return `Página ${pagina} de ${totalPaginas}`;
}
