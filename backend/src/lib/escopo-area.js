// Escopo de área dos cadastros compartilháveis (varredura 3).
//
// Decisão de desenho: produto, categoria de produto, fornecedor e
// sala têm `areaSistema` anulável.
//   - null  -> compartilhado: aparece em Odontologia E Harmonização
//              (registros legados, anteriores a esta separação, e quem
//              escolher "Ambas" no cadastro);
//   - valor -> só aparece naquela área (listas, selects, pedidos de
//              compra e financeiro).
// Cadastro novo nasce na área ativa, salvo escolha explícita de
// "Ambas" (somente o token AMBAS/COMPARTILHADO; campo vazio/ausente
// NUNCA vira Ambas silenciosamente — varredura 5). O campo Área é
// travado na área ativa (varredura 4): não dá para cadastrar nem
// mover um registro para a outra área a partir deste ambiente —
// só área ativa ou Ambas. O saldo do produto continua separado
// por área em ProdutoEstoque, mesmo quando o cadastro do produto
// é compartilhado.

export const AREAS_SISTEMA = ["HARMONIZACAO", "ODONTOLOGIA"];

export function normalizarAreaSistema(valor) {
  const texto = String(valor ?? "").trim().toUpperCase();
  return AREAS_SISTEMA.includes(texto) ? texto : null;
}

// true quando o valor enviado significa "compartilhado de propósito".
export function ehEscopoAmbas(valor) {
  const texto = String(valor ?? "").trim().toUpperCase();
  return texto === "AMBAS" || texto === "AMBOS" || texto === "COMPARTILHADO";
}

// Resolve o escopo a gravar.
// - campo ausente/vazio/null: criação usa a área ativa; edição mantém
//   o escopo atual (nunca move o registro de área sozinho);
// - "AMBAS"/"COMPARTILHADO" explícito: compartilhado (null), escolha
//   consciente de quem cadastra;
// - área válida: aquela área (travada na área ativa).
export function resolverEscopoArea({ entrada, areaAtiva, escopoAtual, criacao }) {
  const informado = entrada && Object.prototype.hasOwnProperty.call(entrada, "areaSistema");
  const valorBruto = informado ? entrada.areaSistema : undefined;
  // null EXPLÍCITO = Ambas (escopo compartilhado), nunca "ausente":
  // a tela de modelos enviava null para Ambas e o modelo nascia só
  // na área ativa (varredura 12, prova em banco real).
  if (informado && valorBruto === null) {
    return null;
  }
  if (!informado || String(valorBruto ?? "").trim() === "") {
    return criacao ? normalizarAreaSistema(areaAtiva) : (escopoAtual ?? null);
  }
  if (ehEscopoAmbas(valorBruto)) {
    return null;
  }
  const area = normalizarAreaSistema(entrada.areaSistema);
  const ativa = normalizarAreaSistema(areaAtiva);
  if (area && ativa && area !== ativa) {
    const erro = new Error(
      "A área fica travada no ambiente ativo: escolha a área atual ou Ambas.",
    );
    erro.status = 422;
    erro.statusCode = 422;
    erro.codigo = "area_sistema_outra_area";
    throw erro;
  }
  if (!area) {
    const erro = new Error("Área inválida: escolha Odontologia, Harmonização ou Ambas.");
    erro.status = 422;
    erro.statusCode = 422;
    erro.codigo = "area_sistema_invalida";
    throw erro;
  }
  return area;
}

// Filtro Prisma: registros da área ativa + compartilhados.
export function whereEscopoArea(areaAtiva) {
  const area = normalizarAreaSistema(areaAtiva);
  if (!area) return {};
  return { OR: [{ areaSistema: area }, { areaSistema: null }] };
}

// Um registro está visível na área ativa?
export function escopoVisivelNaArea(escopoRegistro, areaAtiva) {
  const area = normalizarAreaSistema(areaAtiva);
  if (!area) return true;
  const escopo = normalizarAreaSistema(escopoRegistro);
  return escopo === null || escopo === area;
}

// Grupo padrão da categoria de produto conforme a área ativa.
export function grupoPadraoCategoria(areaAtiva) {
  return normalizarAreaSistema(areaAtiva) === "ODONTOLOGIA"
    ? "Odontologia"
    : "Harmonização facial";
}

// Área inferida do grupo legado da categoria (antes do escopo):
// grupo "Odontologia" só faz sentido na Odontologia, idem harmonização;
// grupos genéricos (Medicamentos, descartáveis...) são compartilhados.
export function areaDoGrupoCategoria(grupo) {
  const texto = String(grupo ?? "").trim().toLowerCase();
  if (texto === "odontologia") return "ODONTOLOGIA";
  if (texto.startsWith("harmoniza")) return "HARMONIZACAO";
  return null;
}

export function rotuloAreaSistema(area) {
  const normalizada = normalizarAreaSistema(area);
  if (normalizada === "ODONTOLOGIA") return "Odontologia";
  if (normalizada === "HARMONIZACAO") return "Harmonização";
  return "Ambas";
}

// Selo de escopo para a API/frontend (varredura 5): toda listagem de
// uso devolve areaSistema + rótulo + origem do escopo, para o legado
// "Ambas" nunca aparecer sem selo na outra área. Sem coluna de
// confirmação no schema, null é "AMBAS_OU_LEGADO" (não dá para provar
// se foi escolha consciente ou legado anterior à separação).
export function seloEscopoArea(registro, areaAtiva) {
  const escopo = normalizarAreaSistema(registro?.areaSistema);
  const ativa = normalizarAreaSistema(areaAtiva);
  return {
    areaSistema: escopo,
    areaSistemaRotulo: rotuloAreaSistema(escopo),
    escopoArea: escopo === null ? "AMBAS" : escopo === ativa ? "AREA_ATIVA" : "OUTRA_AREA",
    origemEscopo: escopo === null ? "AMBAS_OU_LEGADO" : "AREA_DEFINIDA",
    compartilhadoAmbas: escopo === null,
  };
}

export function comSeloEscopoArea(registro, areaAtiva) {
  if (!registro || typeof registro !== "object") return registro;
  return { ...registro, ...seloEscopoArea(registro, areaAtiva) };
}

function normalizarTextoInferencao(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Inferência INEQUÍVOCA de área pelo nome/código (varredura 5): só
// termos que só existem em uma área. Genérico ("Termo de
// consentimento", "Confirmação de consulta", "Unidade") retorna null
// e continua Ambas com selo — nunca inventa área sem prova.
const TERMOS_ODONTOLOGIA = [
  "odontolog", "ortodont", "endodont", "periodont", "implantodont",
  "protese dentaria", "laboratorio de protese", "receituario odontologico",
  "canal radicular", "extracao dentaria", "clareamento dental",
];
const TERMOS_HARMONIZACAO = [
  "harmonizac", "toxina botulinica", "botox", "preenchimento facial",
  "acido hialuronico", "bioestimulador", "skinbooster", "fios de pdo",
  "lipo de papada", "rinomodelacao",
];

export function inferirAreaInequivocaPorTexto(...textos) {
  const texto = normalizarTextoInferencao(textos.filter(Boolean).join(" "));
  if (!texto) return null;
  // Anestésico (varredura 7): o de uso odontológico não aparece na
  // Harmonização; anestésico tópico é da Harmonização.
  if (/anestesico topico|anestesia topica/.test(texto)) return "HARMONIZACAO";
  if (/\banestesico\b|\banestesia local\b/.test(texto)) return "ODONTOLOGIA";
  // Varredura 9: apelidos inequívocos usados nos cadastros reais
  // ("Bloqueio Odonto", "Pix Harmo") também provam a área do legado.
  const odonto =
    TERMOS_ODONTOLOGIA.some((termo) => texto.includes(termo)) ||
    /\bodonto\b/.test(texto);
  const harmo =
    TERMOS_HARMONIZACAO.some((termo) => texto.includes(termo)) ||
    /\bharmo\b/.test(texto);
  if (odonto === harmo) return null; // nenhum ou os dois: ambíguo
  return odonto ? "ODONTOLOGIA" : "HARMONIZACAO";
}

// Registro legado Ambas cujo nome/código prova ser da outra área não
// entra na listagem de uso da área ativa (ex.: Receituário
// Odontológico na Harmonização, Termo de Harmonização na Odontologia).
export function registroLegadoDeOutraArea(registro, areaAtiva) {
  const ativa = normalizarAreaSistema(areaAtiva);
  if (!ativa || normalizarAreaSistema(registro?.areaSistema)) return false;
  const inferida = inferirAreaInequivocaPorTexto(
    registro?.nome, registro?.codigo, registro?.nomeFantasia, registro?.titulo,
  );
  return Boolean(inferida && inferida !== ativa);
}

// Bloqueio de agenda legado (varredura 9): além do título que prova
// a área ("Bloqueio Odonto" com areaSistema null vazava para a
// Harmonização), bloqueio de profissional com areasPermitidas
// explícitas só da outra área não aparece nem conflita nesta área.
// Profissão sozinha não restringe (dentista pode atender nas duas);
// areasPermitidas vazio é legado Ambas. Bloqueio geral (sem
// profissional) e Ambas explícito continuam nas duas áreas.
export function bloqueioDeOutraArea(bloqueio, areaAtiva) {
  const ativa = normalizarAreaSistema(areaAtiva);
  if (!ativa || !bloqueio) return false;
  const escopo = normalizarAreaSistema(bloqueio.areaSistema);
  if (escopo) return escopo !== ativa;
  if (registroLegadoDeOutraArea(bloqueio, ativa)) return true;
  const areas = (bloqueio.profissional?.areasPermitidas || [])
    .map((item) => normalizarAreaSistema(item))
    .filter(Boolean);
  return areas.length > 0 && !areas.includes(ativa);
}

// Deduplica opções de dropdown (varredura 5): mesmo rótulo normalizado
// (ou mesma chave) aparece uma vez, preferindo o registro da área
// ativa sobre o Ambas/legado, e o ativo sobre o inativo.
export function deduplicarPorRotulo(itens, { chave, areaAtiva } = {}) {
  const ativa = normalizarAreaSistema(areaAtiva);
  const melhores = new Map();
  const ordem = [];
  for (const item of itens || []) {
    const bruto = chave ? chave(item) : item?.nome ?? item?.rotulo ?? item?.nomeFantasia;
    const id = normalizarTextoInferencao(bruto);
    if (!id) { ordem.push(item); continue; }
    const atual = melhores.get(id);
    if (!atual) { melhores.set(id, item); ordem.push(id); continue; }
    const pontos = (registro) =>
      (normalizarAreaSistema(registro?.areaSistema) === ativa && ativa ? 2 : 0) +
      (registro?.ativo === false ? 0 : 1);
    if (pontos(item) > pontos(atual)) melhores.set(id, item);
  }
  return ordem.map((entrada) => (typeof entrada === "string" ? melhores.get(entrada) : entrada));
}
