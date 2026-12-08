// Opções de forma de pagamento para os formulários de baixa.
//
// O select é alimentado pelo cadastro de Formas de Pagamento
// (GET /formas-pagamento): o nome exibido é o nome cadastrado e o
// valor enviado é o tipo do cadastro, que corresponde ao enum
// FormaPagamentoFinanceiro gravado nos pagamentos.
//
// O cadastro não cobre CHEQUE e MISTO: esses dois valores do enum
// continuam disponíveis com o nome padrão para não remover nenhuma
// opção que já existia. Se o cadastro estiver vazio ou a consulta
// falhar, o formulário usa a lista completa do enum, para nunca
// travar o registro de um pagamento.

import type {
  FormaPagamentoFinanceiro,
} from "../types/gestao-financeira";

import type {
  FormaPagamento,
} from "../types/formas-pagamento";

export interface OpcaoFormaPagamento {
  valor: FormaPagamentoFinanceiro;
  nome: string;
}

export const nomesFormaPagamento: Record<
  FormaPagamentoFinanceiro,
  string
> = {
  DINHEIRO: "Dinheiro",
  PIX: "PIX",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Pagamento misto",
  OUTRO: "Outro",
};

export const opcoesFormaPagamentoPadrao: OpcaoFormaPagamento[] =
  (
    Object.entries(
      nomesFormaPagamento,
    ) as Array<
      [
        FormaPagamentoFinanceiro,
        string,
      ]
    >
  ).map(
    ([
      valor,
      nome,
    ]) => ({
      valor,
      nome,
    }),
  );

export function montarOpcoesFormaPagamento(
  cadastro: FormaPagamento[],
): OpcaoFormaPagamento[] {
  const porTipo = new Map<
    FormaPagamentoFinanceiro,
    OpcaoFormaPagamento
  >();

  for (
    const item of cadastro
  ) {
    if (
      !item.ativo
    ) {
      continue;
    }

    const valor =
      item.tipo as
        FormaPagamentoFinanceiro;

    if (
      !nomesFormaPagamento[valor]
    ) {
      continue;
    }

    if (
      !porTipo.has(valor)
    ) {
      porTipo.set(valor, {
        valor,
        nome: item.nome,
      });
    }
  }

  if (
    porTipo.size === 0
  ) {
    return opcoesFormaPagamentoPadrao;
  }

  // Valores do enum sem correspondente no cadastro continuam
  // disponíveis com o nome padrão.
  for (
    const opcao of opcoesFormaPagamentoPadrao
  ) {
    if (
      !porTipo.has(opcao.valor)
    ) {
      porTipo.set(
        opcao.valor,
        opcao,
      );
    }
  }

  return [...porTipo.values()];
}
