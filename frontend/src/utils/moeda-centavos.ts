// Dinheiro em centavos inteiros no frontend (varredura 10).
//
// Causa dos centavos "quebrados" na tela (desconto de R$ 50,00
// exibindo R$ 49,93 / total R$ 450,07): cálculos locais em float
// (subtotal - desconto + acréscimo, total / parcelas, quantidade ×
// valor) e parse com replace(",", ".") que quebrava milhar pt-BR
// ("1.234,56" virava NaN/0). O padrão único passa a ser:
// - parse pt-BR/API para CENTAVOS inteiros (sem float intermediário
//   quando o texto tem até 2 casas decimais);
// - somas/subtrações/divisão de parcelas em centavos;
// - exibição a partir dos centavos (o mesmo valor que é enviado);
// - envio ao backend como número com 2 casas derivado dos centavos
//   (centavos / 100), nunca do float acumulado da tela.

/**
 * Converte valor monetário (texto pt-BR "1.234,56", "R$ 500,00",
 * texto da API "1234.56", número) para centavos inteiros.
 * Retorna null quando não é um número válido.
 */
export function paraCentavos(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return null;
    return Math.round(valor * 100);
  }
  let texto = String(valor)
    .trim()
    .replace(/R\$/gi, "")
    .replace(/\s/g, "");
  if (!texto) return null;
  const negativo = texto.startsWith("-");
  if (negativo || texto.startsWith("+")) texto = texto.slice(1);
  if (!texto) return null;

  let inteiro: string;
  let fracao = "";
  if (texto.includes(",")) {
    // pt-BR: ponto é milhar, vírgula é decimal.
    const partes = texto.replace(/\./g, "").split(",");
    if (partes.length !== 2) return null;
    [inteiro, fracao] = partes;
  } else if (/^\d+\.\d{1,2}$/.test(texto)) {
    // API/number input: ponto decimal com 1–2 casas.
    [inteiro, fracao] = texto.split(".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(texto)) {
    // Só milhar pt-BR sem decimais: "1.234" = 1234 reais.
    inteiro = texto.replace(/\./g, "");
  } else if (/^\d+$/.test(texto)) {
    inteiro = texto;
  } else if (/^\d+\.\d+$/.test(texto)) {
    // Mais de 2 casas (custo unitário fino da API): arredonda ao
    // centavo mais próximo, uma única vez, na entrada.
    const numero = Number(texto);
    if (!Number.isFinite(numero)) return null;
    return (negativo ? -1 : 1) * Math.round(numero * 100);
  } else {
    return null;
  }
  if (!/^\d+$/.test(inteiro) || (fracao && !/^\d+$/.test(fracao))) {
    return null;
  }
  // Fração além de 2 casas digitada: arredonda half-up no 3º dígito.
  let centavosFracao = Number((fracao + "00").slice(0, 2) || "0");
  if (fracao.length > 2 && Number(fracao[2]) >= 5) centavosFracao += 1;
  const centavos = Number(inteiro) * 100 + centavosFracao;
  if (!Number.isSafeInteger(centavos)) return null;
  return negativo ? -centavos : centavos;
}

/** Centavos de um campo de formulário; inválido/vazio vira 0. */
export function centavosOuZero(valor: unknown): number {
  return paraCentavos(valor) ?? 0;
}

/** Número (reais, 2 casas) para enviar ao backend a partir dos centavos. */
export function centavosParaNumero(centavos: number): number {
  return Math.round(centavos) / 100;
}

/** Texto "1234.56" (valor de input type=number) a partir dos centavos. */
export function centavosParaTextoInput(centavos: number): string {
  return (Math.round(centavos) / 100).toFixed(2);
}

/** Exibição pt-BR a partir dos centavos: sempre o valor exato. */
export function formatarCentavos(centavos: number): string {
  return (Math.round(centavos) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Item quantidade × valor unitário em centavos. Quantidade pode ser
 * fracionária (3 casas); o produto é arredondado uma única vez ao
 * centavo, igual ao fechamento esperado do backend.
 */
export function totalItemCentavos(
  quantidade: unknown,
  valorUnitario: unknown,
): number {
  const bruto = String(quantidade ?? "").trim();
  const qtdTexto = bruto.includes(",")
    ? bruto.replace(/\./g, "").replace(",", ".")
    : bruto;
  const qtd = Number(qtdTexto);
  const unitario = paraCentavos(valorUnitario);
  if (!Number.isFinite(qtd) || unitario === null) return 0;
  return Math.round(qtd * unitario);
}

/**
 * Divisão em parcelas sem perder centavo: as primeiras parcelas
 * recebem o resto (ex.: R$ 100,00 em 3x = 33,34 + 33,33 + 33,33).
 * É o mesmo fechamento que a tela deve anunciar; exibir
 * total/parcelas em float anunciava parcela que não fecha o total.
 */
export function dividirEmParcelasCentavos(
  totalCentavos: number,
  parcelas: number,
): number[] {
  const quantidade = Math.max(1, Math.trunc(parcelas) || 1);
  const total = Math.round(totalCentavos);
  const base = Math.trunc(total / quantidade);
  const resto = total - base * quantidade;
  return Array.from({ length: quantidade }, (_, indice) =>
    base + (indice < Math.abs(resto) ? Math.sign(resto) : 0),
  );
}

/**
 * Rótulo do parcelamento com os valores EXATOS de cada parcela
 * (varredura 11): o resumo antigo "maior na 1ª, menor nas demais"
 * perdia centavo quando o resto era > 1 — R$ 500,00 em 3x virava
 * 166,67 + 166,66 + 166,66 = 499,99 na leitura da tela, embora a
 * divisão real seja 166,67 + 166,67 + 166,66 = 500,00. Agrupa por
 * valor contando quantas parcelas têm cada um, na ordem.
 */
export function rotuloParcelamento(
  totalCentavos: number,
  parcelas: number,
): string {
  const valores = dividirEmParcelasCentavos(totalCentavos, parcelas);
  const grupos: Array<{ valor: number; quantidade: number }> = [];
  for (const valor of valores) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.valor === valor) ultimo.quantidade += 1;
    else grupos.push({ valor, quantidade: 1 });
  }
  if (grupos.length === 1) {
    return `${valores.length}x de ${formatarCentavos(grupos[0].valor)}`;
  }
  const partes = grupos.map(
    (grupo) => `${grupo.quantidade}x de ${formatarCentavos(grupo.valor)}`,
  );
  return `${valores.length}x (${partes.join(" e ")})`;
}

/** Prévia das parcelas em centavos: soma sempre igual ao total. */
export function previaParcelasCentavos(
  totalCentavos: number,
  parcelas: number,
): number[] {
  return dividirEmParcelasCentavos(totalCentavos, parcelas);
}

/**
 * Saldo restante em centavos a partir de valores da API/formulário
 * (varredura 11): float da API (111.11000061035156) nunca vai para
 * a tela nem para o campo de recebimento — entra em centavos uma
 * única vez e sai formatado/com 2 casas.
 */
export function saldoRestanteCentavos(
  valorTotal: unknown,
  valorPago: unknown,
): number {
  return Math.max(
    0,
    (paraCentavos(valorTotal) ?? 0) - (paraCentavos(valorPago) ?? 0),
  );
}

/** Saldo da parcela em centavos, preferindo o saldo da API. */
export function saldoParcelaCentavos(parcela: {
  saldo?: unknown;
  valor?: unknown;
  valorPago?: unknown;
}): number {
  const saldo = paraCentavos(parcela.saldo);
  if (saldo !== null) return Math.max(0, saldo);
  return saldoRestanteCentavos(parcela.valor, parcela.valorPago);
}

/** Texto de input (2 casas) do saldo, sem float exposto. */
export function textoInputSaldo(valor: unknown): string {
  const centavos = Math.max(0, paraCentavos(valor) ?? 0);
  return centavos > 0 ? centavosParaTextoInput(centavos) : "";
}

/**
 * Total com desconto/acréscimo em centavos SEM clamp silencioso
 * (varredura 11): desconto maior que subtotal+acréscimo devolve o
 * erro claro já na prévia, em vez de exibir total R$ 0,00 como se
 * estivesse certo e só recusar no salvar.
 */
export function totalComDescontoCentavos(
  subtotalCentavos: number,
  descontoCentavos: number,
  acrescimoCentavos = 0,
): { totalCentavos: number; erroDesconto: string | null } {
  const subtotal = Math.round(subtotalCentavos);
  const desconto = Math.max(0, Math.round(descontoCentavos));
  const acrescimo = Math.max(0, Math.round(acrescimoCentavos));
  if (desconto > subtotal + acrescimo) {
    return {
      totalCentavos: 0,
      erroDesconto: `O desconto de ${formatarCentavos(desconto)} é maior que o subtotal (${formatarCentavos(subtotal)}${acrescimo ? ` + acréscimo de ${formatarCentavos(acrescimo)}` : ""}). Reduza o desconto.`,
    };
  }
  return {
    totalCentavos: subtotal - desconto + acrescimo,
    erroDesconto: null,
  };
}

/**
 * Texto de campo monetário em pt-BR a partir de qualquer valor da
 * API (varredura 16): float interno (33.34000015258789) entra em
 * centavos uma única vez e sai "33,34" — nunca exposto no campo de
 * recebimento. Vazio/inválido vira "" (ou "0,00" com zero=true).
 */
export function textoInputMoedaPtBr(
  valor: unknown,
  opcoes: { zero?: boolean } = {},
): string {
  const centavos = paraCentavos(valor);
  if (centavos === null || (centavos === 0 && !opcoes.zero)) return "";
  return (centavos / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Número de envio de um campo monetário de texto (varredura 19):
 * parse em centavos inteiros e volta com 2 casas, sem float
 * intermediário — "450" envia 450, nunca 449,96. Campo monetário
 * não usa type=number: o step do navegador (roda do mouse/setas
 * sobre o campo focado) alterava o valor já digitado em passos de
 * 0,01 e o Number(texto) do envio aceitava em silêncio. Inválido
 * ou vazio retorna null para a tela recusar com mensagem.
 */
export function numeroCampoMoeda(texto: unknown): number | null {
  const centavos = paraCentavos(texto);
  return centavos === null ? null : centavosParaNumero(centavos);
}

/**
 * Máscara do campo monetário só no blur (varredura 19): "450"
 * vira "450,00" ao sair do campo, conferível antes de salvar.
 * onChange nunca reformata (não briga com a digitação). Vazio
 * continua vazio e inválido é preservado para a validação da
 * tela mostrar o erro sobre o que foi digitado.
 */
export function normalizarTextoCampoMoeda(texto: unknown): string {
  const bruto = String(texto ?? "");
  if (!bruto.trim()) return "";
  const centavos = paraCentavos(bruto);
  if (centavos === null) return bruto;
  return textoInputMoedaPtBr(centavosParaNumero(centavos), {
    zero: true,
  });
}
