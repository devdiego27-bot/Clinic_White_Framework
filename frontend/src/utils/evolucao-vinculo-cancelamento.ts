// Vínculo evolução ↔ plano/orçamento e prévia de cancelamento
// (varredura 11, frente B).
//
// Contrato assumido com o backend (frente A documenta o definitivo;
// aqui tudo é defensivo/opcional, sem quebrar o fluxo atual):
// - Payload da evolução pode levar `planoTratamentoItemId` e/ou
//   `orcamentoItemId` (ids dos itens escolhidos no seletor) e
//   `confirmarEvolucaoAvulsa: true` quando a pessoa confirma lançar
//   avulso mesmo havendo item aberto compatível.
// - Conflito/alerta do backend: HTTP 409 com `codigo` contendo
//   "VINCULO"/"DUPLICAD"/"JA_ORCADO"/"JA_PLANEJADO" e, quando
//   houver, `itensCompativeis`/`candidatos` no corpo — a tela
//   oferece vincular em vez de só mostrar erro.
// - Prévia de cancelamento (se a frente A expuser, embutida na
//   evolução ou em `previaCancelamento`/`cancelamento`): produtos
//   com quantidade, conta (valor/recebido/saldo), produção e
//   repasse. Sem prévia, a tela usa o que já tem na evolução
//   (pontos/totalPontosPorProduto, procedimento × quantidade,
//   financeiro) e diz explicitamente o que não veio detalhado —
//   nunca inventa valor.

import { formatarCentavos, paraCentavos } from "./moeda-centavos.ts";

type Registro = Record<string, unknown>;

function comoRegistro(valor: unknown): Registro | null {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Registro)
    : null;
}

function texto(valor: unknown): string {
  return String(valor ?? "").trim();
}

function moeda(valor: unknown): string | null {
  const centavos = paraCentavos(valor);
  return centavos === null ? null : formatarCentavos(centavos);
}

function quantidadeTexto(valor: unknown): string {
  const numero = Number(String(valor ?? "").replace(",", "."));
  if (!Number.isFinite(numero)) return texto(valor);
  return numero.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

/** Item aberto de plano/orçamento oferecido no formulário. */
export interface ItemVinculavelEvolucao {
  /** "plano:<id>" ou "orcamento:<id>" (valor do seletor). */
  chave: string;
  origem: "PLANO" | "ORCAMENTO";
  itemId: string;
  rotulo: string;
  procedimentoId: string | null;
  procedimentoNome: string;
}

const STATUS_ITEM_ABERTO = new Set([
  "PENDENTE",
  "PLANEJADO",
  "EM_ANDAMENTO",
  "EM_EXECUCAO",
  "AGENDADO",
  "APROVADO",
  "ENVIADO",
  "RASCUNHO",
  "",
]);

function itemAberto(status: unknown): boolean {
  const normalizado = texto(status).toUpperCase();
  return STATUS_ITEM_ABERTO.has(normalizado);
}

/**
 * Itens abertos compatíveis com o procedimento escolhido: mesmo
 * procedimentoId ou mesmo nome (sem acento/caixa). Sem procedimento
 * escolhido, devolve todos os abertos (a pessoa ainda pode vincular).
 */
export function itensVinculaveisCompativeis(
  itens: readonly ItemVinculavelEvolucao[],
  procedimentoId: string | null | undefined,
  procedimentoNome?: string | null,
): ItemVinculavelEvolucao[] {
  if (!procedimentoId && !texto(procedimentoNome)) return [...itens];
  const nomeAlvo = texto(procedimentoNome)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return itens.filter((item) => {
    if (procedimentoId && item.procedimentoId === procedimentoId) return true;
    if (!nomeAlvo) return false;
    const nomeItem = item.procedimentoNome
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return nomeItem === nomeAlvo;
  });
}

/** Normaliza planos (com itens) da API para o seletor de vínculo. */
export function itensVinculaveisDePlanos(planos: unknown): ItemVinculavelEvolucao[] {
  if (!Array.isArray(planos)) return [];
  const resultado: ItemVinculavelEvolucao[] = [];
  for (const planoBruto of planos) {
    const plano = comoRegistro(planoBruto);
    if (!plano || !itemAberto(plano.status)) continue;
    const itens = Array.isArray(plano.itens) ? plano.itens : [];
    for (const itemBruto of itens) {
      const item = comoRegistro(itemBruto);
      if (!item || !texto(item.id) || !itemAberto(item.status)) continue;
      const nome =
        texto(item.procedimentoNome) ||
        texto(comoRegistro(item.procedimento)?.nome) ||
        "Item do plano";
      const valor = moeda(item.valorTotal);
      resultado.push({
        chave: `plano:${texto(item.id)}`,
        origem: "PLANO",
        itemId: texto(item.id),
        procedimentoId: texto(item.procedimentoId) || null,
        procedimentoNome: nome,
        rotulo: `Plano de tratamento — ${nome}${valor ? ` (${valor})` : ""}`,
      });
    }
  }
  return resultado;
}

/** Normaliza orçamentos (com itens) da API para o seletor. */
export function itensVinculaveisDeOrcamentos(
  orcamentos: unknown,
): ItemVinculavelEvolucao[] {
  if (!Array.isArray(orcamentos)) return [];
  const resultado: ItemVinculavelEvolucao[] = [];
  for (const orcamentoBruto of orcamentos) {
    const orcamento = comoRegistro(orcamentoBruto);
    if (!orcamento) continue;
    const status = texto(orcamento.status).toUpperCase();
    if (["RECUSADO", "CANCELADO", "CONCLUIDO"].includes(status)) continue;
    const itens = Array.isArray(orcamento.itens) ? orcamento.itens : [];
    for (const itemBruto of itens) {
      const item = comoRegistro(itemBruto);
      if (!item || !texto(item.id)) continue;
      if (item.status !== undefined && !itemAberto(item.status)) continue;
      const nome = texto(item.procedimento) || texto(item.nome) || "Item do orçamento";
      const quantidade = Number(item.quantidade) || 1;
      const valorUnitario = paraCentavos(item.valorUnitario);
      const valor =
        valorUnitario === null
          ? null
          : formatarCentavos(Math.round(valorUnitario * quantidade));
      resultado.push({
        chave: `orcamento:${texto(item.id)}`,
        origem: "ORCAMENTO",
        itemId: texto(item.id),
        procedimentoId: texto(item.procedimentoId) || null,
        procedimentoNome: nome,
        rotulo: `Orçamento${texto(orcamento.titulo) ? ` “${texto(orcamento.titulo)}”` : ""} — ${nome}${valor ? ` (${valor})` : ""}`,
      });
    }
  }
  return resultado;
}

/** Campos de vínculo do payload a partir da chave do seletor. */
export function payloadVinculoEvolucao(chave: string): {
  planoTratamentoItemId?: string;
  orcamentoItemId?: string;
} {
  if (chave.startsWith("plano:")) {
    return { planoTratamentoItemId: chave.slice("plano:".length) };
  }
  if (chave.startsWith("orcamento:")) {
    return { orcamentoItemId: chave.slice("orcamento:".length) };
  }
  return {};
}

/** Erro de conflito de vínculo/duplicidade vindo do backend? */
export function ehConflitoVinculoEvolucao(dadosErro: unknown): boolean {
  const dados = comoRegistro(dadosErro);
  if (!dados) return false;
  const codigo = texto(dados.codigo).toUpperCase();
  if (
    /VINCULO|DUPLICAD|JA_ORCADO|JA_PLANEJADO|ITEM_ABERTO|COBRANCA/.test(codigo)
  ) {
    return true;
  }
  return Array.isArray(dados.itensCompativeis) || Array.isArray(dados.candidatos);
}

/**
 * Linhas com valores REAIS do que o cancelamento reverte
 * (varredura 11): produtos/quantidades, conta, produção, repasse e
 * recebido. Consome a prévia do backend quando existir (campos
 * opcionais, vários nomes prováveis) e cai para os dados da própria
 * evolução; o que não houver detalhe é dito como tal.
 */
export function detalhesCancelamentoEvolucao(evolucaoBruta: unknown): string[] {
  const evolucao = comoRegistro(evolucaoBruta) ?? {};
  const previa =
    comoRegistro(evolucao.cancelamentoPreview) ??
    comoRegistro(evolucao.previaCancelamento) ??
    comoRegistro(comoRegistro(evolucao.cancelamento)?.preview) ??
    comoRegistro(evolucao.reversao) ??
    {};
  const linhas: string[] = [];

  const titulo = texto(evolucao.titulo);
  if (titulo) linhas.push(`Registro: ${titulo}.`);

  // Estoque: prévia > totalPontosPorProduto > pontos > baixa.
  const estoquePrevia = comoRegistro(previa.estoque);
  const produtosPrevia =
    (Array.isArray(estoquePrevia?.itens) && estoquePrevia.itens) ||
    (Array.isArray(previa.produtos) && previa.produtos) ||
    (Array.isArray(previa.estoque) && previa.estoque) ||
    (Array.isArray(previa.itensEstoque) && previa.itensEstoque) ||
    null;
  const produtos: string[] = [];
  if (produtosPrevia) {
    for (const bruto of produtosPrevia) {
      const produto = comoRegistro(bruto);
      if (!produto) continue;
      const nome = texto(produto.produtoNome) || texto(produto.nome);
      if (!nome) continue;
      const qtd = quantidadeTexto(
        produto.quantidade ?? produto.quantidadeBaixada ?? produto.quantidadeDevolver,
      );
      const unidade = texto(produto.unidade);
      produtos.push(`${nome}: ${qtd}${unidade ? ` ${unidade}` : ""}`);
    }
  }
  if (produtos.length === 0 && Array.isArray(evolucao.totalPontosPorProduto)) {
    for (const bruto of evolucao.totalPontosPorProduto) {
      const produto = comoRegistro(bruto);
      if (!produto || !texto(produto.produtoNome)) continue;
      produtos.push(
        `${texto(produto.produtoNome)}: ${quantidadeTexto(produto.quantidadeTotal)}${texto(produto.unidade) ? ` ${texto(produto.unidade)}` : ""}`,
      );
    }
  }
  if (produtos.length === 0) {
    const baixa = comoRegistro(evolucao.baixaEstoque);
    const transferencias = Array.isArray(baixa?.transferencias)
      ? baixa.transferencias
      : [];
    for (const bruto of transferencias) {
      const transferencia = comoRegistro(bruto);
      if (!transferencia || !texto(transferencia.produtoNome)) continue;
      produtos.push(
        `${texto(transferencia.produtoNome)}: ${quantidadeTexto(transferencia.quantidade)}`,
      );
    }
  }
  linhas.push(
    produtos.length > 0
      ? `Estoque devolvido ao saldo/lote de origem — ${produtos.join("; ")}.`
      : "Estoque: nenhuma baixa de produto registrada nesta evolução (nada a devolver) ou sem detalhe nesta tela.",
  );

  // Conta a receber / recebido (varredura 12: texto fiel ao que o
  // backend faz). A prévia lista cada conta com origem e
  // seraCancelada: só a conta GERADA pela evolução é cancelada. A
  // conta do orçamento/plano NÃO é cancelada — permanece pendente e
  // o item volta a ficar aberto (reaberto). O diálogo diz isso
  // explicitamente e nunca promete cancelar conta preservada.
  const contasPrevia = (Array.isArray(previa.contas) ? previa.contas : [])
    .map((bruta) => comoRegistro(bruta))
    .filter((conta): conta is Registro => Boolean(conta));
  const financeiro = comoRegistro(evolucao.financeiro);
  const vinculo = comoRegistro(previa.vinculoCobranca);
  const vinculadoOrcamento = Boolean(
    texto(evolucao.orcamentoItemId) ||
      texto(vinculo?.orcamentoItemId) ||
      texto(vinculo?.orcamentoId),
  );
  const vinculadoPlano = Boolean(
    texto(evolucao.planoTratamentoOdontologicoItemId) ||
      texto(vinculo?.planoItemId) ||
      texto(vinculo?.planoId),
  );
  const rotuloOrigemConta = (origem: string) =>
    origem === "ORCAMENTO"
      ? "do orçamento"
      : origem === "PLANO_TRATAMENTO"
        ? "do plano de tratamento"
        : origem === "MANUAL"
          ? "manual"
          : "desta evolução";
  const linhaContaPreservada = (origem: string, partes: string[]) => {
    const detalhe = partes.length ? ` (${partes.join(", ")})` : "";
    if (origem === "ORCAMENTO") {
      return (
        `Conta do orçamento${detalhe} NÃO será cancelada: ela permanece ` +
        "pendente no Financeiro e o item do orçamento volta a ficar " +
        "aberto (reaberto) para ser realizado depois. Cancelar esta " +
        "evolução não cancela essa conta."
      );
    }
    if (origem === "PLANO_TRATAMENTO") {
      return (
        `Conta do plano de tratamento${detalhe} NÃO será cancelada: ela ` +
        "permanece pendente no Financeiro e o item do plano volta a " +
        "ficar aberto (reaberto). Cancelar esta evolução não cancela essa conta."
      );
    }
    return (
      `Conta ${rotuloOrigemConta(origem)}${detalhe} NÃO será cancelada: ` +
      "ela permanece pendente no Financeiro. Cancelar esta evolução " +
      "não cancela essa conta."
    );
  };

  // Cortesia (varredura 16): produção com valor cobrado zero não
  // gerou conta desta evolução — o modal não cita a conta do
  // orçamento parcial como se fosse dela. Só conta que será
  // cancelada (gerada pela evolução, valor > 0) ou recebimento
  // real que bloqueia são citados.
  const producaoPrevia = comoRegistro(previa.producao);
  const cortesia =
    (producaoPrevia !== null &&
      paraCentavos(producaoPrevia.valorCobrado) === 0) ||
    /cortesia/i.test(texto(financeiro?.mensagem));
  const contasCitaveis = cortesia
    ? contasPrevia.filter(
        (conta) =>
          (conta.seraCancelada === true &&
            (paraCentavos(conta.valorTotal ?? conta.valor) ?? 0) > 0) ||
          (paraCentavos(
            conta.recebido ?? conta.valorPago ?? conta.valorRecebido,
          ) ?? 0) > 0,
      )
    : contasPrevia;

  if (contasCitaveis.length > 0) {
    const recebidoTotal = contasCitaveis.reduce(
      (total, conta) =>
        total +
        Math.max(
          0,
          paraCentavos(
            conta.recebido ?? conta.valorPago ?? conta.valorRecebido,
          ) ?? 0,
        ),
      0,
    );
    if (recebidoTotal > 0) {
      linhas.push(
        `Já há ${formatarCentavos(recebidoTotal)} recebido em conta ` +
          "vinculada a esta evolução: o cancelamento será recusado até " +
          "estornar o recebimento no Financeiro. Nada será revertido " +
          "enquanto houver recebimento.",
      );
    } else {
      for (const conta of contasCitaveis) {
        const origem = texto(conta.origem).toUpperCase() || "EVOLUCAO";
        const partes = [
          moeda(conta.valorTotal ?? conta.valor)
            ? `valor ${moeda(conta.valorTotal ?? conta.valor)}`
            : null,
          moeda(conta.saldo) ? `saldo ${moeda(conta.saldo)}` : null,
        ].filter(Boolean) as string[];
        if (conta.seraCancelada === true) {
          linhas.push(
            `Conta a receber ${rotuloOrigemConta(origem)}` +
              `${partes.length ? ` (${partes.join(", ")})` : ""} será cancelada.`,
          );
        } else if (texto(conta.status).toUpperCase() !== "CANCELADA") {
          linhas.push(linhaContaPreservada(origem, partes));
        }
      }
    }
  } else if (cortesia) {
    linhas.push("Cortesia: sem conta a receber desta evolução.");
  } else if (vinculadoOrcamento || vinculadoPlano) {
    // Sem prévia detalhada, mas com vínculo conhecido: a conta da
    // origem é preservada — dizer isso em vez de prometer estorno.
    linhas.push(
      linhaContaPreservada(vinculadoOrcamento ? "ORCAMENTO" : "PLANO_TRATAMENTO", []),
    );
    linhas.push(
      "Se já houver recebimento nessa conta, o cancelamento será " +
        "recusado até estornar no Financeiro.",
    );
  } else {
    const conta =
      comoRegistro(previa.contaReceber) ??
      comoRegistro(previa.conta) ??
      comoRegistro(evolucao.contaReceber) ??
      null;
    const valorConta = moeda(
      conta?.valorTotal ?? conta?.valor ?? previa.valorConta ?? previa.contaValor,
    );
    const recebido = moeda(
      conta?.valorPago ??
        conta?.valorRecebido ??
        conta?.recebido ??
        previa.valorRecebido ??
        comoRegistro(previa.recebido)?.valor ??
        previa.recebido,
    );
    const saldoConta = moeda(conta?.saldo ?? previa.saldoConta);
    if (valorConta || recebido || saldoConta) {
      const partes = [
        valorConta ? `valor ${valorConta}` : null,
        recebido ? `já recebido ${recebido}` : null,
        saldoConta ? `saldo ${saldoConta}` : null,
      ].filter(Boolean);
      linhas.push(
        recebido && paraCentavos(recebido.replace(/[^\d,]/g, "")) !== 0
          ? `Conta a receber desta evolução (${partes.join(", ")}): já há valor recebido, então o cancelamento será recusado até estornar o recebimento no Financeiro.`
          : `Conta a receber desta evolução (${partes.join(", ")}) será cancelada.`,
      );
    } else if (financeiro?.contaReceberId) {
      linhas.push(
        "Conta a receber gerada por esta evolução será cancelada " +
          "(valor não detalhado nesta tela; confira no Financeiro do " +
          "paciente). Se já houver recebimento, o cancelamento será " +
          "recusado até o estorno.",
      );
    } else {
      const procedimento = comoRegistro(evolucao.procedimento);
      const valorPadrao = paraCentavos(procedimento?.valorPadrao);
      const quantidade = Number(evolucao.quantidadeRealizada) || 1;
      linhas.push(
        valorPadrao !== null
          ? `Cobrança/produção geradas por este procedimento (${formatarCentavos(Math.round(valorPadrao * quantidade))} pelo valor do procedimento × ${quantidadeTexto(quantidade)}) serão canceladas; se já houver recebimento, o cancelamento será recusado até estornar no Financeiro.`
          : "Conta a receber e produção/repasse gerados por esta evolução serão cancelados; se já houver recebimento, o cancelamento será recusado até estornar no Financeiro.",
      );
    }
  }

  // Produção/repasse.
  const producao = moeda(
    previa.valorProducao ??
      comoRegistro(previa.producao)?.valorCobrado ??
      previa.producao ??
      comoRegistro(previa.producaoRepasse)?.valorProducao,
  );
  const repasse = moeda(
    previa.valorRepasse ??
      comoRegistro(previa.repasse)?.valor ??
      previa.repasse ??
      comoRegistro(previa.producaoRepasse)?.valorRepasse,
  );
  if (producao || repasse) {
    linhas.push(
      `Produção${producao ? ` de ${producao}` : ""}${repasse ? ` e repasse de ${repasse}` : ""} serão revertidos.`,
    );
  }

  linhas.push(
    "O registro clínico permanece preservado no histórico como cancelado, com o motivo.",
  );
  return linhas;
}

/**
 * Mensagem clara do 409 de cancelamento com recebimento
 * (varredura 11): orienta estornar no Financeiro antes, em vez de
 * erro genérico. Devolve null quando não é esse caso.
 */
export function mensagemCancelamentoComRecebido(
  statusHttp: number | undefined,
  dadosErro: unknown,
): string | null {
  const dados = comoRegistro(dadosErro) ?? {};
  const codigo = texto(dados.codigo).toUpperCase();
  const mensagem = texto(dados.erro) || texto(dados.mensagem) || texto(dados.message);
  const pareceRecebido =
    /RECEBID|ESTORN|PAGAMENTO/.test(codigo) ||
    /recebid|estorn/i.test(mensagem);
  if (statusHttp !== 409 && !pareceRecebido) return null;
  if (!pareceRecebido && statusHttp === 409 && !mensagem) return null;
  const recebido = moeda(
    dados.valorRecebido ?? dados.recebido ?? dados.valorPago,
  );
  return (
    `Não é possível cancelar esta evolução porque já há recebimento${recebido ? ` de ${recebido}` : ""} vinculado a ela. ` +
    "Nada foi revertido. Para cancelar: abra o Financeiro do paciente (ou Gestão Financeira → Receber), estorne o recebimento desta conta e só então cancele a evolução — assim estoque, conta, produção e repasse revertem sem deixar dinheiro órfão." +
    (mensagem ? ` Detalhe do sistema: ${mensagem}` : "")
  );
}
