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
  // Valor enviado = nome cadastrado (backend grava enum + nome).
  // Antes era o tipo e formas do mesmo tipo sumiam do dropdown.
  valor: string;
  nome: string;
  tipo: FormaPagamentoFinanceiro;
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
      tipo: valor,
    }),
  );

export function montarOpcoesFormaPagamento(
  cadastro: FormaPagamento[],
): OpcaoFormaPagamento[] {
  const vistas = new Set<string>();
  const opcoes: OpcaoFormaPagamento[] = [];
  for (const item of cadastro) {
    if (!item.ativo) continue;
    const tipo = item.tipo as FormaPagamentoFinanceiro;
    if (!nomesFormaPagamento[tipo]) continue;
    // Sem dedup por tipo: "Pix" e "Pix maquininha" são formas
    // distintas cadastradas e as duas aparecem. Só some repetição
    // exata nome+tipo (mesma forma nas duas áreas).
    const chave = `${item.nome.trim().toLowerCase()}|${tipo}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    opcoes.push({ valor: item.nome, nome: item.nome, tipo });
  }
  return opcoes;
}

// Forma pré-selecionada segura: a combinada/última usada, se estiver
// cadastrada; ou a única cadastrada. Nos demais casos vazio (escolha).
export function obterFormaPagamentoPadrao(
  opcoes: OpcaoFormaPagamento[],
  formaCombinada?: string | null,
): string {
  const combinada = String(formaCombinada ?? "").trim();
  if (combinada) {
    // valor = nome cadastrado; nome exibido pode trazer o selo
    // "· Ambas" — casa pelos dois (senão a forma combinada Ambas
    // nunca pré-selecionava, varredura 10).
    const porNome = opcoes.find(
      (o) =>
        o.valor.toLowerCase() === combinada.toLowerCase() ||
        o.nome.toLowerCase() === combinada.toLowerCase(),
    );
    if (porNome) return porNome.valor;
    const porTipo = opcoes.filter((o) => o.tipo === combinada.toUpperCase());
    if (porTipo.length === 1) return porTipo[0].valor;
  }
  return opcoes.length === 1 ? opcoes[0].valor : "";
}
