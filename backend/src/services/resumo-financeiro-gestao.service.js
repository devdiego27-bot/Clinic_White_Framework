/*
 * RESUMO_FINANCEIRO_GESTAO
 *
 * Regras dos cards da Gestao Financeira (Receber e Pagar), em centavos
 * para nao acumular erro de ponto flutuante:
 *
 * - Total contratado/total da conta: contas CANCELADAS ficam fora,
 *   salvo quando o filtro pede explicitamente as canceladas (ai o
 *   total e o delas, para a lista e o card falarem da mesma coisa).
 * - Total recebido/pago: historico de pagamentos NAO estornados do
 *   conjunto filtrado, inclusive de conta cancelada depois do
 *   pagamento (o dinheiro entrou/saiu de verdade). Pagamento
 *   estornado nunca entra.
 * - Saldo em aberto: soma, conta a conta, de max(total - pago, 0)
 *   somente de contas nao canceladas. Conta cancelada nao e saldo
 *   aberto e pagamento a maior numa conta nao abate o saldo de outra.
 * - Em atraso: soma do saldo somente das PARCELAS atrasadas de
 *   contas nao canceladas (parcela futura da mesma conta nao entra).
 */

export const DEFINICOES_RESUMO = {
  quantidade: "Contas do conjunto filtrado; porStatus soma exatamente este total.",
  pendentes: "Status PENDENTE (a vencer): não inclui contas em atraso.",
  atrasadas: "Status ATRASADA: contadas à parte das pendentes.",
  saldoAberto: "Saldo atual das contas não canceladas, incluindo atraso.",
  valorAtrasado: "Saldo só das parcelas atrasadas de contas não canceladas.",
};

function paraCentavos(valor) {
  return Math.round(Number(valor ?? 0) * 100);
}

function paraNumero(centavos) {
  return Number((centavos / 100).toFixed(2));
}

function pagoDaContaCentavos(conta) {
  if (Array.isArray(conta?.pagamentos)) {
    return conta.pagamentos
      .filter((pagamento) => !pagamento.estornado)
      .reduce((total, pagamento) => total + paraCentavos(pagamento.valor), 0);
  }
  return paraCentavos(conta?.valorPago);
}

function vencidoDaContaCentavos(conta) {
  return (conta?.parcelas ?? [])
    .filter((parcela) => parcela.status === "ATRASADA")
    .reduce(
      (total, parcela) =>
        total +
        Math.max(
          0,
          paraCentavos(parcela.valor) - paraCentavos(parcela.valorPago),
        ),
      0,
    );
}

function resumirContas(contas, { filtroCanceladas = false } = {}) {
  let totalCentavos = 0;
  let recebidoCentavos = 0;
  let pendenteCentavos = 0;
  let vencidoCentavos = 0;
  const porStatus = {
    pendentes: 0,
    parciais: 0,
    pagas: 0,
    atrasadas: 0,
    canceladas: 0,
  };

  for (const conta of contas ?? []) {
    const cancelada = conta.status === "CANCELADA";
    const pagoCentavos = pagoDaContaCentavos(conta);

    recebidoCentavos += pagoCentavos;

    if (!cancelada || filtroCanceladas) {
      totalCentavos += paraCentavos(conta.valorTotal);
    }

    if (!cancelada) {
      pendenteCentavos += Math.max(
        0,
        paraCentavos(conta.valorTotal) - pagoCentavos,
      );
      vencidoCentavos += vencidoDaContaCentavos(conta);
    }

    if (conta.status === "PENDENTE") porStatus.pendentes += 1;
    else if (conta.status === "PARCIAL") porStatus.parciais += 1;
    else if (conta.status === "PAGA") porStatus.pagas += 1;
    else if (conta.status === "ATRASADA") porStatus.atrasadas += 1;
    else if (cancelada) porStatus.canceladas += 1;
  }

  return {
    quantidade: (contas ?? []).length,
    totalCentavos,
    recebidoCentavos,
    pendenteCentavos,
    vencidoCentavos,
    porStatus,
  };
}

export function calcularResumoContasReceberGestao(
  contas,
  { filtroCanceladas = false } = {},
) {
  const resumo = resumirContas(contas, { filtroCanceladas });
  return {
    quantidade: resumo.quantidade,
    definicoes: DEFINICOES_RESUMO,
    total: paraNumero(resumo.totalCentavos),
    totalRecebido: paraNumero(resumo.recebidoCentavos),
    totalPendente: paraNumero(resumo.pendenteCentavos),
    totalVencido: paraNumero(resumo.vencidoCentavos),
    porStatus: resumo.porStatus,
  };
}

export function calcularResumoContasPagarGestao(
  contas,
  { filtroCanceladas = false } = {},
) {
  const resumo = resumirContas(contas, { filtroCanceladas });
  return {
    quantidade: resumo.quantidade,
    definicoes: DEFINICOES_RESUMO,
    valorTotal: paraNumero(resumo.totalCentavos),
    valorPago: paraNumero(resumo.recebidoCentavos),
    saldoAberto: paraNumero(resumo.pendenteCentavos),
    valorAtrasado: paraNumero(resumo.vencidoCentavos),
    porStatus: resumo.porStatus,
  };
}
