// Identidade da clínica para exibição e documentos (varredura 8).
//
// Fonte única: o nome REAL da clínica (painel do dono / tenant) manda;
// `nomeSistema` genérico ("Sistema da clínica") ou a marca antiga do
// produto ("Marcella ERP") são tratados como "sem nome" e nunca vencem
// um nome real. Endereço/telefone/CNPJ/cidade só aparecem quando
// cadastrados de verdade (ConfiguracaoClinica) — nunca presumidos
// (o cabeçalho antigo gravava "Formosa - GO" para toda clínica).

export const NOME_SISTEMA_GENERICO = "Sistema da clínica";

// Legado: nome da marca antiga do produto, que pode existir em linhas
// antigas de ConfiguracaoClinica / Tenant. Tratado como "sem nome".
const NOME_MARCA_ANTIGA = /^marcella[\s-]?erp$/i;

function textoLimpo(valor) {
  return String(valor ?? "").trim();
}

// Nome real ou null (genérico/marca antiga/vazio não são nome).
export function nomeRealClinica(valor) {
  const nome = textoLimpo(valor);
  if (!nome || NOME_MARCA_ANTIGA.test(nome)) return null;
  if (nome.toLowerCase() === NOME_SISTEMA_GENERICO.toLowerCase()) return null;
  return nome;
}

export function normalizarNomeSistemaExibicao(valor) {
  return nomeRealClinica(valor) || NOME_SISTEMA_GENERICO;
}

export function subtituloAreaClinica(areaSistema) {
  const area = textoLimpo(areaSistema).toUpperCase();
  if (area === "ODONTOLOGIA") return "Odontologia";
  if (area === "HARMONIZACAO") return "Harmonização Facial";
  return null;
}

// Identidade completa a partir de qualquer combinação das fontes:
// tenant do registro (nome, nomeSistema, tema.nomeExibicao),
// ConfiguracaoClinica do banco da clínica (nomeClinica, nomeSistema,
// endereco, telefone, cnpj, cidade, estado) e área ativa.
// Prioridade do nome: nomeExibicao do tema > nome do tenant (painel
// do dono) > nomeClinica da configuração > nomeSistema real >
// genérico (só quando não há clínica/nome nenhum).
export function resolverIdentidadeClinica({
  tenant = null,
  configuracaoClinica = null,
  contextoClinica = null,
  areaSistema = null,
} = {}) {
  const config = configuracaoClinica || contextoClinica || {};
  const nome =
    nomeRealClinica(tenant?.tema?.nomeExibicao) ||
    nomeRealClinica(tenant?.nome) ||
    nomeRealClinica(config.nomeClinica) ||
    // Identidade já resolvida reaproveitada como contexto (nome).
    nomeRealClinica(config.nome) ||
    nomeRealClinica(tenant?.nomeSistema) ||
    nomeRealClinica(config.nomeSistema) ||
    NOME_SISTEMA_GENERICO;

  const cidade = textoLimpo(config.cidade) || null;
  const estado = textoLimpo(config.estado).toUpperCase() || null;
  const endereco = textoLimpo(config.endereco) || null;
  const telefone = textoLimpo(config.telefone) || null;
  const cnpj = textoLimpo(config.cnpj) || null;

  // Linha de contato do cabeçalho: só o que existe de verdade.
  const linhaContato = [
    endereco,
    cidade && estado ? `${cidade} - ${estado}` : cidade,
    telefone ? `Telefone: ${telefone}` : null,
    cnpj ? `CNPJ: ${cnpj}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  // "Rua Exemplo, 100 — Cidade Exemplo/UF" ou null sem cadastro
  // (WhatsApp/recibo omitem a frase de endereço).
  const enderecoCompleto =
    [
      endereco,
      cidade && estado ? `${cidade}/${estado}` : cidade,
    ]
      .filter(Boolean)
      .join(" — ") || null;

  return {
    nome,
    nomeSistema: nomeRealClinica(config.nomeSistema) || nome,
    endereco,
    enderecoCompleto,
    telefone,
    cnpj,
    cidade,
    estado,
    linhaContato: linhaContato || null,
    subtituloArea: subtituloAreaClinica(areaSistema),
    areaSistema: textoLimpo(areaSistema).toUpperCase() || null,
  };
}

// Identidade a partir do contexto da requisição (tenant resolvido
// pelo host + ConfiguracaoClinica via autenticarUsuario).
export function identidadeClinicaDeContexto(request, areaSistema = null) {
  return resolverIdentidadeClinica({
    tenant: request?.tenant || null,
    contextoClinica: request?.contextoClinica || null,
    areaSistema: areaSistema || request?.areaAtiva || request?.contextoClinica?.areaAtiva || null,
  });
}

// Nome da clínica para exibição a partir do contexto da requisição.
export function nomeClinicaDeContexto(request) {
  return identidadeClinicaDeContexto(request).nome;
}
