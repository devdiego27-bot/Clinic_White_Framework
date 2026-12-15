// Regra de repasse do procedimento aplicada à produção.
//
// Causa raiz do "30% salvava Sem repasse" (varredura 3): a produção
// nasce com um snapshot da regra do procedimento no momento da
// evolução/conclusão do item. Se o repasse era configurado (ou
// corrigido) DEPOIS, a produção PREVISTA continuava com o snapshot
// antigo ("Sem repasse", R$ 0,00) e o fechamento financeiro
// recalculava a partir desse snapshot — a configuração nova nunca
// chegava ao repasse, nas duas áreas.
//
// Regra agora: produção PREVISTA acompanha a regra atual do
// procedimento (ao salvar o procedimento, ao fechar financeiramente
// e ao liberar o repasse). Depois de LIBERADO, o snapshot fica
// preservado: repasse liberado/pago não muda retroativamente.

import {
  arredondarCentavos,
  deCentavos,
  multiplicarCentavos,
  paraCentavos,
  percentualCentavos,
} from "../utils/dinheiro.js";

export function arredondarMoedaRepasse(valor) {
  return arredondarCentavos(valor ?? 0);
}

export function calcularRepasseProcedimento({
  procedimento,
  quantidade = 1,
  valorTabela = 0,
  valorCobrado = 0,
}) {
  const tipo = procedimento?.tipoRepasseProfissional ?? "NENHUM";
  const baseCalculo =
    procedimento?.baseCalculoRepasseProfissional ?? "VALOR_COBRADO";
  const percentual =
    procedimento?.percentualRepasseProfissional == null
      ? null
      : Number(procedimento.percentualRepasseProfissional);
  const valorFixo =
    procedimento?.valorFixoRepasseProfissional == null
      ? null
      : Number(procedimento.valorFixoRepasseProfissional);
  const qtd = Number(quantidade) > 0 ? Number(quantidade) : 1;
  // Varredura 11: havendo desconto (cobrado menor que a tabela),
  // produção/repasse são sobre o valor efetivamente cobrado —
  // nunca sobre a tabela. Conta 450 => repasse de 40% é 180,
  // não 200 sobre os 500 de tabela, mesmo com base configurada
  // como VALOR_TABELA. Sem desconto, vale a base configurada.
  const temDesconto = (paraCentavos(valorCobrado) ?? 0)
    < (paraCentavos(valorTabela) ?? 0);
  const baseEfetiva = temDesconto ? "VALOR_COBRADO" : baseCalculo;
  const valorBase =
    baseEfetiva === "VALOR_TABELA" ? Number(valorTabela) : Number(valorCobrado);

  // Centavos exatos (varredura 10): percentual e valor fixo sem
  // float (33,33% de R$ 450,00 fecha no centavo).
  let valorRepasse = 0;
  if (tipo === "PERCENTUAL" && percentual != null) {
    valorRepasse = deCentavos(
      percentualCentavos(paraCentavos(valorBase) ?? 0, percentual) ?? 0,
    );
  }
  if (tipo === "VALOR_FIXO" && valorFixo != null) {
    valorRepasse = deCentavos(multiplicarCentavos(qtd, valorFixo) ?? 0);
  }

  return {
    tipo,
    percentual: tipo === "PERCENTUAL" ? percentual : null,
    valorFixo: tipo === "VALOR_FIXO" ? valorFixo : null,
    baseCalculo: baseEfetiva,
    valorBase: arredondarMoedaRepasse(valorBase),
    valorRepasse: arredondarMoedaRepasse(valorRepasse),
  };
}

// Dados para atualizar uma produção PREVISTA com a regra atual do
// procedimento. Retorna null quando a produção já saiu do previsto
// (liberada/paga/cancelada) ou não há procedimento cadastrado.
export function dadosRepasseProducaoPrevista(producao, procedimento, opcoes = {}) {
  if (!producao || producao.statusRepasse !== "PREVISTO") return null;
  if (!procedimento) return null;

  const quantidade =
    Number(producao.dadosSnapshot?.quantidade) > 0
      ? Number(producao.dadosSnapshot.quantidade)
      : 1;
  // Valor cobrado efetivo (fatia do item com desconto) corrige a
  // produção prevista legada que nasceu sobre a tabela.
  const valorCobrado = opcoes.valorCobrado !== undefined
    && opcoes.valorCobrado !== null
    ? Number(opcoes.valorCobrado)
    : Number(producao.valorCobrado ?? 0);
  const repasse = calcularRepasseProcedimento({
    procedimento,
    quantidade,
    valorTabela: Number(producao.valorTabela ?? 0),
    valorCobrado,
  });

  return {
    valorCobrado: arredondarMoedaRepasse(valorCobrado),
    tipoRepasseAplicado: repasse.tipo,
    percentualRepasseAplicado: repasse.percentual,
    valorFixoRepasseAplicado: repasse.valorFixo,
    baseCalculoRepasseAplicada: repasse.baseCalculo,
    valorBaseRepasse: repasse.valorBase,
    valorRepasse: repasse.valorRepasse,
    valorRepasseLiquido: arredondarMoedaRepasse(
      repasse.valorRepasse - Number(producao.valorCustosProfissionais ?? 0),
    ),
  };
}

// Ao salvar o procedimento, as produções previstas dele passam a
// refletir a regra nova na hora (lista, simulação e liberação).
export async function atualizarProducoesPrevistasDoProcedimento(
  cliente,
  procedimento,
) {
  if (!cliente?.producaoProfissional?.findMany || !procedimento?.id) return 0;
  const previstas = await cliente.producaoProfissional.findMany({
    where: { procedimentoId: procedimento.id, statusRepasse: "PREVISTO" },
    select: {
      id: true,
      statusRepasse: true,
      valorTabela: true,
      valorCobrado: true,
      valorCustosProfissionais: true,
      dadosSnapshot: true,
    },
  });
  let atualizadas = 0;
  for (const producao of previstas) {
    const dados = dadosRepasseProducaoPrevista(producao, procedimento);
    if (!dados) continue;
    await cliente.producaoProfissional.update({
      where: { id: producao.id },
      data: dados,
    });
    atualizadas += 1;
  }
  return atualizadas;
}
