// Varredura 7 — separação de áreas nas telas (frente TELAS FUNCIONAIS).
//
// Regra única para dropdowns e listas: registro só da OUTRA área nunca
// aparece na tela da área atual; registro "Ambas" (AMBAS/AMBOS/null/
// ausente = compartilhado/legado) aparece com selo "Ambas"; registro
// da própria área aparece sem selo de outra área. Vale mesmo se a API
// devolver tudo (defesa na tela, sem depender de todasAreas).

export type AreaSistemaTela = "ODONTOLOGIA" | "HARMONIZACAO";

export function normalizarAreaSistema(
  valor: string | null | undefined,
): string {
  return String(valor ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function ehAreaAmbas(
  areaSistema: string | null | undefined,
): boolean {
  const area = normalizarAreaSistema(areaSistema);
  return (
    area === "" ||
    area === "AMBAS" ||
    area === "AMBOS" ||
    area === "TODAS" ||
    area === "COMPARTILHADO"
  );
}

// true se o registro pode aparecer na tela da área informada.
// Sem área da tela conhecida, só Ambas (nunca presumir a outra área).
export function registroDaArea(
  areaSistema: string | null | undefined,
  areaTela: string | null | undefined,
): boolean {
  if (ehAreaAmbas(areaSistema)) return true;
  const tela = normalizarAreaSistema(areaTela);
  if (!tela) return false;
  return normalizarAreaSistema(areaSistema) === tela;
}

export function filtrarPorAreaSistema<
  T extends { areaSistema?: string | null },
>(itens: readonly T[] | null | undefined, areaTela: string | null | undefined): T[] {
  return (itens ?? []).filter((item) =>
    registroDaArea(item?.areaSistema, areaTela),
  );
}

// "Nome · Ambas" só para compartilhado; própria área sem selo.
export function rotuloComSeloAmbas(
  nome: string,
  areaSistema: string | null | undefined,
): string {
  return ehAreaAmbas(areaSistema) ? `${nome} · Ambas` : nome;
}

export interface FormaPagamentoCadastroMinimo {
  id?: string;
  nome: string;
  tipo: string;
  ativo?: boolean;
  areaSistema?: string | null;
}

export type TipoFormaPagamentoArea =
  | "DINHEIRO"
  | "PIX"
  | "CARTAO_CREDITO"
  | "CARTAO_DEBITO"
  | "BOLETO"
  | "TRANSFERENCIA"
  | "CHEQUE"
  | "MISTO"
  | "OUTRO";

export interface OpcaoFormaPagamentoArea {
  // Valor enviado = nome cadastrado (backend grava enum + nome).
  valor: string;
  // Rótulo exibido: nome cadastrado + selo "· Ambas" quando Ambas.
  nome: string;
  tipo: TipoFormaPagamentoArea;
  areaSistema: string | null;
}

const TIPOS_FORMA_CONHECIDOS = new Set([
  "DINHEIRO",
  "PIX",
  "CARTAO_CREDITO",
  "CARTAO_DEBITO",
  "BOLETO",
  "TRANSFERENCIA",
  "CHEQUE",
  "MISTO",
  "OUTRO",
]);

// Dropdown de forma de pagamento da tela: só formas ativas da área da
// tela + Ambas (com selo). Forma somente da outra área nunca entra,
// mesmo que a API devolva todas. Sem dedup por tipo (duas formas Pix
// cadastradas são duas opções); dedup só de repetição exata
// nome+tipo+área. Ordem alfabética pelo nome exibido.
export function montarOpcoesFormaPagamentoDaArea(
  cadastro: readonly FormaPagamentoCadastroMinimo[] | null | undefined,
  areaTela: string | null | undefined,
): OpcaoFormaPagamentoArea[] {
  const vistas = new Set<string>();
  const opcoes: OpcaoFormaPagamentoArea[] = [];
  for (const item of cadastro ?? []) {
    if (!item || item.ativo === false) continue;
    const nome = String(item.nome ?? "").trim();
    const tipo = String(item.tipo ?? "").trim().toUpperCase();
    if (!nome || !TIPOS_FORMA_CONHECIDOS.has(tipo)) continue;
    if (!registroDaArea(item.areaSistema, areaTela)) continue;
    const chave = `${nome.toLowerCase()}|${tipo}|${normalizarAreaSistema(item.areaSistema)}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    opcoes.push({
      valor: nome,
      nome: rotuloComSeloAmbas(nome, item.areaSistema),
      tipo: tipo as TipoFormaPagamentoArea,
      areaSistema: item.areaSistema ?? null,
    });
  }
  return opcoes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export const NOMES_FORMA_PAGAMENTO: Record<string, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Pagamento misto",
  OUTRO: "Outro",
};

// Nome exibido da forma em lista/detalhe/recibo/fluxo: o nome
// CADASTRADO manda (formaPagamentoNome); o enum só rotula quando não
// há nome. Nunca "Outro" quando existe formaPagamentoNome. Aceita
// registro, enum solto ou nome cadastrado solto (defensivo).
export function rotuloFormaPagamento(
  registro:
    | {
        formaPagamento?: string | { nome?: string | null } | null;
        formaPagamentoNome?: string | null;
        nomeFormaPagamento?: string | null;
      }
    | string
    | null
    | undefined,
  fallback = "Não informada",
): string {
  if (registro && typeof registro === "object") {
    const nomeCadastrado = String(
      registro.formaPagamentoNome ?? registro.nomeFormaPagamento ?? "",
    ).trim();
    if (nomeCadastrado) return nomeCadastrado;
    const forma = registro.formaPagamento;
    if (forma && typeof forma === "object") {
      const nomeObjeto = String(forma.nome ?? "").trim();
      if (nomeObjeto) return nomeObjeto;
      return fallback;
    }
    return rotuloFormaPagamento(forma ?? null, fallback);
  }
  const valor = String(registro ?? "").trim();
  if (!valor) return fallback;
  const enumConhecido = NOMES_FORMA_PAGAMENTO[valor.toUpperCase()];
  // Valor que não é enum é o próprio nome cadastrado gravado.
  return enumConhecido ?? valor;
}

// Deduplica lista por id e, quando houver, por número oficial
// (recibo idempotente devolvido de novo não duplica na tela,
// no contador nem no valor ativo).
export function deduplicarPorIdENumero<
  T extends { id: string; numero?: string | null },
>(itens: readonly T[]): T[] {
  const ids = new Set<string>();
  const numeros = new Set<string>();
  const resultado: T[] = [];
  for (const item of itens) {
    const numero = String(item.numero ?? "").trim();
    if (ids.has(item.id)) continue;
    if (numero && numeros.has(numero)) continue;
    ids.add(item.id);
    if (numero) numeros.add(numero);
    resultado.push(item);
  }
  return resultado;
}
