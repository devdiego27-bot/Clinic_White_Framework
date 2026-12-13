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
// "Ambas" (AMBAS / vazio enviado de propósito). O campo Área é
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
// - campo ausente na entrada: criação usa a área ativa; edição mantém
//   o escopo atual (nunca move o registro de área sozinho);
// - "AMBAS"/vazio explícito: compartilhado (null);
// - área válida: aquela área.
export function resolverEscopoArea({ entrada, areaAtiva, escopoAtual, criacao }) {
  const informado = entrada && Object.prototype.hasOwnProperty.call(entrada, "areaSistema");
  if (!informado) {
    return criacao ? normalizarAreaSistema(areaAtiva) : (escopoAtual ?? null);
  }
  if (ehEscopoAmbas(entrada.areaSistema) || String(entrada.areaSistema ?? "").trim() === "") {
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
