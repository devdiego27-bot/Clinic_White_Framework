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

/** Rótulo do parcelamento: "3x de R$ 33,34" ou faixa quando varia. */
export function rotuloParcelamento(
  totalCentavos: number,
  parcelas: number,
): string {
  const valores = dividirEmParcelasCentavos(totalCentavos, parcelas);
  const maior = Math.max(...valores);
  const menor = Math.min(...valores);
  if (maior === menor) {
    return `${valores.length}x de ${formatarCentavos(maior)}`;
  }
  return `${valores.length}x (${formatarCentavos(maior)} na 1ª, ${formatarCentavos(menor)} nas demais)`;
}
