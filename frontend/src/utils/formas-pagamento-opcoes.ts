// Opções de forma de pagamento para os formulários de baixa.
//
// O select é alimentado pelo cadastro de Formas de Pagamento
// (GET /formas-pagamento): o nome exibido é o nome cadastrado e o
// valor enviado é o tipo do cadastro, que corresponde ao enum
// FormaPagamentoFinanceiro gravado nos pagamentos.
//
// Só formas cadastradas e ativas aparecem. Pix/Boleto/etc. NÃO são
// inventados quando não estão cadastrados (varredura 5): sem cadastro
// a lista fica vazia e a tela pede o cadastro em Formas de Pagamento,
// em vez de pré-selecionar uma forma que a clínica não usa.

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

  return [...porTipo.values()];
}

// Forma pré-selecionada segura: a combinada/última usada, se estiver
// cadastrada; ou a única cadastrada. Nos demais casos vazio (escolha).
export function obterFormaPagamentoPadrao(
  opcoes: OpcaoFormaPagamento[],
  formaCombinada?: string | null,
): FormaPagamentoFinanceiro | "" {
  const combinada = String(formaCombinada ?? "").trim();
  if (combinada) {
    const achada = opcoes.find(
      (o) => o.valor === combinada || o.nome.toLowerCase() === combinada.toLowerCase(),
    );
    if (achada) return achada.valor;
  }
  return opcoes.length === 1 ? opcoes[0].valor : "";
}
