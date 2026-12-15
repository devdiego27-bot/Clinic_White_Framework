// Dinheiro em centavos exatos (varredura 10).
//
// Causa-raiz dos centavos errados (desconto de R$ 50,00 virando
// R$ 49,93 / total R$ 450,07 e afins): valores monetários passavam
// por float binário (Number + Math.round((v + EPSILON) * 100) / 100)
// e por rateios proporcionais em float, onde 1.005 * 100 =
// 100.49999... arredonda para baixo e somas de parcelas/rateios não
// fecham no centavo. Aqui toda conversão usa Decimal a partir da
// representação textual e toda conta fecha em centavos inteiros:
// rateio distribui o resto centavo a centavo (maior resto primeiro),
// nunca cria nem some com centavo.
import { Prisma } from "@prisma/client";

function decimalDe(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (valor instanceof Prisma.Decimal) return valor;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return null;
    // String(number) é a forma curta que o usuário digitou (50.1),
    // não a expansão binária (50.10000000000000142).
    return new Prisma.Decimal(String(valor));
  }
  let texto = String(valor).trim().replace(/\s+/g, "").replace(/^R\$/i, "");
  if (!texto) return null;
  if (texto.includes(",")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  }
  try {
    return new Prisma.Decimal(texto);
  } catch {
    return null;
  }
}

// Valor monetário -> centavos inteiros (half-up, como o caixa).
// Retorna null para valor inválido/ausente.
export function paraCentavos(valor) {
  const decimal = decimalDe(valor);
  if (!decimal) return null;
  return decimal.times(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

// Centavos inteiros -> número com 2 casas exatas para gravar/exibir.
export function deCentavos(centavos) {
  return new Prisma.Decimal(Math.trunc(Number(centavos) || 0)).dividedBy(100).toNumber();
}

// Arredonda um valor monetário para centavos exatos (substituto do
// antigo Math.round((v + EPSILON) * 100) / 100 em float).
export function arredondarCentavos(valor) {
  const centavos = paraCentavos(valor ?? 0);
  return centavos === null ? 0 : deCentavos(centavos);
}

// Quantidade (pode ser fracionária, ex.: 0,5 sessão) x valor unitário,
// em centavos exatos.
export function multiplicarCentavos(quantidade, valorUnitario) {
  const qtd = decimalDe(quantidade);
  const unitario = decimalDe(valorUnitario);
  if (!qtd || !unitario) return null;
  return qtd.times(unitario).times(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

// Percentual sobre um valor, em centavos exatos:
// percentualCentavos(45000, "33,33") = 14999 (R$ 149,99), sem float.
export function percentualCentavos(valorCentavos, percentual) {
  const pct = decimalDe(percentual);
  if (pct === null || !Number.isFinite(Number(valorCentavos))) return null;
  return new Prisma.Decimal(Math.trunc(Number(valorCentavos)))
    .times(pct).dividedBy(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

// Rateio de um total em centavos entre pesos: a soma das partes é
// EXATAMENTE o total (maior resto recebe os centavos que sobram).
// Pesos zero/negativos são ignorados; sem peso válido, tudo na
// primeira parte. Total negativo rateia o módulo e reaplica o sinal.
export function ratearCentavos(totalCentavos, pesos = []) {
  const total = Math.trunc(Number(totalCentavos) || 0);
  const lista = Array.isArray(pesos) ? pesos : [];
  if (lista.length === 0) return [];
  const pesosDecimal = lista.map((peso) => {
    const decimal = decimalDe(peso);
    return decimal && decimal.greaterThan(0) ? decimal : new Prisma.Decimal(0);
  });
  const somaPesos = pesosDecimal.reduce(
    (soma, peso) => soma.plus(peso), new Prisma.Decimal(0),
  );
  if (somaPesos.equals(0)) {
    return lista.map((_, indice) => (indice === 0 ? total : 0));
  }
  const sinal = total < 0 ? -1 : 1;
  const modulo = Math.abs(total);
  const exatos = pesosDecimal.map((peso) =>
    new Prisma.Decimal(modulo).times(peso).dividedBy(somaPesos));
  const partes = exatos.map((valor) => valor.floor().toNumber());
  let resto = modulo - partes.reduce((soma, parte) => soma + parte, 0);
  const ordem = exatos
    .map((valor, indice) => ({ indice, fracao: valor.minus(valor.floor()) }))
    .sort((a, b) => b.fracao.comparedTo(a.fracao) || a.indice - b.indice);
  for (const { indice } of ordem) {
    if (resto <= 0) break;
    partes[indice] += 1;
    resto -= 1;
  }
  return partes.map((parte) => parte * sinal);
}

// Parcelas em centavos: soma exata do total, resto nas primeiras
// (mesma regra histórica de gerarParcelasReceber/gerarParcelasCompra).
export function parcelasCentavos(totalCentavos, numeroParcelas) {
  const total = Math.trunc(Number(totalCentavos) || 0);
  const parcelas = Math.trunc(Number(numeroParcelas) || 0);
  if (parcelas <= 0) return [];
  const base = Math.floor(total / parcelas);
  const resto = total - base * parcelas;
  return Array.from({ length: parcelas }, (_, indice) =>
    base + (indice < resto ? 1 : 0));
}

// Prévia de parcelas para a tela (varredura 11): a lista completa,
// não só "valorParcela" — 500/3 prévia é [166,67, 166,67, 166,66]
// somando 500,00; multiplicar a primeira parcela por 3 perdia/
// criava centavo na prévia. Cada valor sai em centavos exatos.
export function previsaoParcelas(totalCentavos, numeroParcelas) {
  return parcelasCentavos(totalCentavos, numeroParcelas).map(
    (centavos, indice) => ({
      numero: indice + 1,
      valor: deCentavos(centavos),
      valorCentavos: centavos,
    }),
  );
}

// Valor monetário qualquer (Decimal, string brasileira, float
// sujo) -> número JSON com 2 casas exatas. 111.11000061035156
// vira 111.11; null/ausente continua null.
export function numeroMonetario(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  const centavos = paraCentavos(valor);
  return centavos === null ? null : deCentavos(centavos);
}

// Rede de segurança da serialização JSON (varredura 11): nenhum
// valor monetário sai com float binário exposto, venha ele de
// Decimal, de soma em float ou de snapshot antigo. Só chaves de
// dinheiro são tocadas (valor*, saldo*, desconto, total...);
// percentual, quantidade, número e contadores ficam intactos.
const CHAVE_MONETARIA = /^(valor|saldo|desconto|acrescimo|subtotal|total|preco|custo|receita|despesa|lucro|faturamento|comissao|repasse|recebido|pago|aberto|pendente)/i;
const CHAVE_NAO_MONETARIA = /(percentual|taxa|quantidade|numero|percent|contagem|quantidade)/i;

export function ehChaveMonetaria(chave) {
  const nome = String(chave || "");
  if (!nome || CHAVE_NAO_MONETARIA.test(nome)) return false;
  // *Centavos já é inteiro exato: nunca dividir por 100 de novo.
  if (/Centavos$/i.test(nome)) return false;
  // "totalPaginas"/"totalItens" são contadores, não dinheiro.
  if (/^total(Paginas|Itens|Registros|Producoes|Parcelas|Clientes|Pacientes)$/i.test(nome)) {
    return false;
  }
  return CHAVE_MONETARIA.test(nome);
}

export function serializarValoresMonetarios(valor, chave = null) {
  if (Array.isArray(valor)) {
    return valor.map((item) => serializarValoresMonetarios(item));
  }
  if (valor instanceof Date) return valor;
  if (valor && typeof valor === "object") {
    if (valor instanceof Prisma.Decimal) {
      return ehChaveMonetaria(chave) ? numeroMonetario(valor) : valor;
    }
    const saida = {};
    for (const [campo, conteudo] of Object.entries(valor)) {
      saida[campo] = serializarValoresMonetarios(conteudo, campo);
    }
    return saida;
  }
  if (typeof valor === "number" && ehChaveMonetaria(chave)) {
    return numeroMonetario(valor);
  }
  if (
    typeof valor === "string" && ehChaveMonetaria(chave)
    && /^-?\d+\.\d{3,}$/.test(valor.trim())
  ) {
    // Decimal serializado como texto com casas além do centavo.
    return numeroMonetario(valor);
  }
  return valor;
}

// Middleware: aplica a serialização monetária em toda resposta
// JSON de sucesso/erro, sem tocar em PDF/stream (só response.json).
export function serializarRespostasMonetarias(request, response, next) {
  const jsonOriginal = response.json?.bind(response);
  if (jsonOriginal) {
    response.json = (corpo) =>
      jsonOriginal(serializarValoresMonetarios(corpo));
  }
  return next();
}
