// Prévia de modelo de WhatsApp com as variáveis resolvidas, do mesmo
// jeito que o servidor monta a mensagem no envio (variável desconhecida
// some). No editor, usa dados de exemplo; no envio, os dados reais do
// agendamento.

export interface DadosPreviaModelo {
  nome?: string | null;
  data?: string | null;
  hora?: string | null;
  procedimento?: string | null;
  profissional?: string | null;
  sala?: string | null;
  clinica?: string | null;
  endereco?: string | null;
}

export const EXEMPLO_PREVIA_MODELO: Record<keyof DadosPreviaModelo, string> = {
  nome: "Maria Silva",
  data: "segunda-feira, 15 de dezembro",
  hora: "14:30",
  procedimento: "avaliação",
  profissional: "Dra. Marcella",
  sala: "Sala 1",
  clinica: "sua clínica",
  endereco: "endereço da clínica",
};

export function resolverPreviaModelo(
  conteudo: string,
  dados: DadosPreviaModelo = EXEMPLO_PREVIA_MODELO,
): string {
  const nome = dados.nome?.trim() || EXEMPLO_PREVIA_MODELO.nome;
  const valores: Record<string, string> = {
    nome,
    primeiro_nome: nome.split(/\s+/)[0] || nome,
    data: dados.data?.trim() || EXEMPLO_PREVIA_MODELO.data,
    hora: dados.hora?.trim() || EXEMPLO_PREVIA_MODELO.hora,
    procedimento:
      dados.procedimento?.trim() || EXEMPLO_PREVIA_MODELO.procedimento,
    profissional:
      dados.profissional?.trim() || EXEMPLO_PREVIA_MODELO.profissional,
    sala: dados.sala?.trim() || EXEMPLO_PREVIA_MODELO.sala,
    clinica: dados.clinica?.trim() || EXEMPLO_PREVIA_MODELO.clinica,
    endereco: dados.endereco?.trim() || EXEMPLO_PREVIA_MODELO.endereco,
  };

  return String(conteudo ?? "").replace(
    /\{\{\s*([a-z_]+)\s*\}\}/g,
    (_trecho, variavel: string) => valores[variavel] ?? "",
  );
}
