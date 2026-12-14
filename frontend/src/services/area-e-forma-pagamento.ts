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

// Escopo de um registro em relação à tela (varredura 8): o selo e o
// filtro de Estoque/Formas distinguem "só desta área" de
// "compartilhado (Ambas)" — produto Ambas (ex.: anestésico) aparece
// na Harmonização legitimamente, mas nunca disfarçado de item
// exclusivo da área.
export type EscopoAreaRegistro = "PROPRIA" | "AMBAS" | "OUTRA";

export function escopoAreaRegistro(
  areaSistema: string | null | undefined,
  areaTela: string | null | undefined,
): EscopoAreaRegistro {
  if (ehAreaAmbas(areaSistema)) return "AMBAS";
  return registroDaArea(areaSistema, areaTela) ? "PROPRIA" : "OUTRA";
}

export function rotuloEscopoArea(
  areaSistema: string | null | undefined,
  areaTela: string | null | undefined,
): string {
  const escopo = escopoAreaRegistro(areaSistema, areaTela);
  if (escopo === "AMBAS") return "Ambas as áreas (compartilhado)";
  const area = normalizarAreaSistema(areaSistema);
  if (area === "ODONTOLOGIA") return "Somente Odontologia";
  if (area === "HARMONIZACAO") return "Somente Harmonização";
  return "Área não informada";
}

// Registro de agenda (agendamento/bloqueio) pertence à tela?
// Bloqueio legado sem areaSistema, mas de profissional só da outra
// área (área declarada, areasPermitidas ou profissão DENTISTA/
// HARMONIZADOR), não vaza para a Harmonização/Odontologia.
// Bloqueio geral (sem profissional) e Ambas continuam nas duas.
export interface RegistroAgendaAreaMinimo {
  areaSistema?: string | null;
  profissional?: {
    areaSistema?: string | null;
    areasPermitidas?: string[] | null;
    profissao?: string | null;
  } | null;
}

export function registroAgendaDaArea(
  item: RegistroAgendaAreaMinimo,
  areaTela: string | null | undefined,
): boolean {
  if (!registroDaArea(item.areaSistema, areaTela)) return false;
  const profissional = item.profissional;
  if (!profissional) return true;
  if (!registroDaArea(profissional.areaSistema, areaTela)) return false;
  const permitidas = profissional.areasPermitidas?.filter(Boolean) ?? [];
  if (
    permitidas.length > 0 &&
    areaTela &&
    !permitidas.includes(areaTela) &&
    !permitidas.includes("AMBAS")
  ) {
    return false;
  }
  if (permitidas.length === 0 && ehAreaAmbas(profissional.areaSistema)) {
    const profissao = String(profissional.profissao ?? "").toUpperCase();
    if (areaTela === "HARMONIZACAO" && profissao === "DENTISTA") return false;
    if (areaTela === "ODONTOLOGIA" && profissao === "HARMONIZADOR") return false;
  }
  return true;
}

// --- Varredura 9 (Frente B): seletor de forma estável e rotulado ---

// Rótulo completo da forma no seletor: nome + área sempre visível
// ("Pix TESTE V8 · Odontologia", "Pix · Ambas as áreas"), para opções
// longas truncadas pelo select não esconderem de que área são.
export function rotuloFormaComArea(
  nome: string,
  areaSistema: string | null | undefined,
): string {
  const area = normalizarAreaSistema(areaSistema);
  if (area === "ODONTOLOGIA") return `${nome} · Odontologia`;
  if (area === "HARMONIZACAO") return `${nome} · Harmonização`;
  return `${nome} · Ambas as áreas`;
}

// Valor do seletor é o ID da forma (não o nome): duas formas com o
// mesmo nome em áreas diferentes não colidem nem trocam sozinhas.
// Ao reabrir um orçamento, a forma gravada é o nome; resolve para o
// id preferindo a forma da área ativa, depois Ambas. Nome que não
// casa com cadastro devolve "" (a tela mostra a forma combinada).
export function resolverFormaSelecionadaId(
  formas: readonly FormaPagamentoCadastroMinimo[] | null | undefined,
  formaGravada: string | null | undefined,
  areaTela: string | null | undefined,
): string {
  const gravada = String(formaGravada ?? "").trim();
  if (!gravada) return "";
  const lista = (formas ?? []).filter(
    (forma) => forma?.id && registroDaArea(forma.areaSistema, areaTela),
  );
  const porId = lista.find((forma) => forma.id === gravada);
  if (porId?.id) return porId.id;
  const chave = gravada.toLowerCase();
  const porNome = lista.filter(
    (forma) => String(forma.nome ?? "").trim().toLowerCase() === chave,
  );
  const tela = normalizarAreaSistema(areaTela);
  const escolhida =
    porNome.find(
      (forma) => normalizarAreaSistema(forma.areaSistema) === tela && tela,
    ) ||
    porNome.find((forma) => ehAreaAmbas(forma.areaSistema)) ||
    porNome[0];
  return escolhida?.id ?? "";
}

// Inferência inequívoca de área pelo nome (espelho do backend):
// legado Ambas "Bloqueio Odonto"/"Pix Harmo" não aparece na outra área.
export function inferirAreaPorTexto(
  texto: string | null | undefined,
): "ODONTOLOGIA" | "HARMONIZACAO" | null {
  const normalizado = String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!normalizado.trim()) return null;
  const odonto =
    /odontolog|ortodont|endodont|periodont|implantodont|protese dentaria|clareamento dental|\bodonto\b/.test(
      normalizado,
    );
  const harmo =
    /harmonizac|toxina botulinica|botox|preenchimento facial|acido hialuronico|bioestimulador|skinbooster|\bharmo\b/.test(
      normalizado,
    );
  if (odonto === harmo) return null;
  return odonto ? "ODONTOLOGIA" : "HARMONIZACAO";
}

export function registroLegadoDaOutraArea(
  registro: { nome?: string | null; titulo?: string | null; areaSistema?: string | null },
  areaTela: string | null | undefined,
): boolean {
  if (!ehAreaAmbas(registro?.areaSistema)) return false;
  const inferida = inferirAreaPorTexto(registro?.nome ?? registro?.titulo);
  const tela = normalizarAreaSistema(areaTela);
  return Boolean(inferida && tela && inferida !== tela);
}
