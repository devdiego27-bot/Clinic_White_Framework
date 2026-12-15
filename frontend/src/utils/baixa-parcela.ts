// Validação única da baixa de parcela a receber (varredura 12):
// a mesma regra na aba Financeiro do paciente e na Gestão
// Financeira, porque as duas usam o mesmo modal
// (BaixaParcelaReceberModal). Forma obrigatória, valor maior que
// zero e nunca acima do saldo da parcela, data obrigatória.
import { centavosOuZero, formatarCentavos } from "./moeda-centavos.ts";

export function validarBaixaParcela({
  valorTexto,
  formaPagamento,
  dataPagamento,
  saldoCentavos,
  temFormasCadastradas,
}: {
  valorTexto: string;
  formaPagamento: string;
  dataPagamento: string;
  saldoCentavos: number;
  temFormasCadastradas: boolean;
}): string | null {
  if (!formaPagamento) {
    return temFormasCadastradas
      ? "Selecione a forma de pagamento cadastrada."
      : "Nenhuma forma de pagamento ativa cadastrada. Cadastre em Formas de Pagamento antes de receber.";
  }
  const valorCentavos = centavosOuZero(valorTexto);
  if (valorCentavos <= 0) {
    return "Informe um valor de pagamento maior que zero.";
  }
  if (valorCentavos > saldoCentavos) {
    return `O valor não pode ser maior que o saldo de ${formatarCentavos(saldoCentavos)}.`;
  }
  if (!dataPagamento) {
    return "Informe a data do pagamento.";
  }
  return null;
}
