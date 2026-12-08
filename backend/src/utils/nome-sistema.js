// Nome genérico neutro exibido quando a clínica ainda não configurou
// um nome próprio (ou quando o nome armazenado é a marca antiga do
// produto). Nunca exibir "Marcella ERP" ao usuário: essa era a marca do
// sistema original, não o nome de nenhuma clínica.

export const NOME_SISTEMA_GENERICO = "Sistema da clínica";

// Legado: nome da marca antiga do produto, que pode existir em linhas
// antigas de ConfiguracaoClinica / Tenant. Tratado como "sem nome".
const NOME_MARCA_ANTIGA = /^marcella[\s-]?erp$/i;

export function normalizarNomeSistemaExibicao(valor) {
  const nome = String(valor ?? "").trim();

  if (!nome || NOME_MARCA_ANTIGA.test(nome)) {
    return NOME_SISTEMA_GENERICO;
  }

  return nome;
}

// Nome da clínica para exibição a partir do contexto da requisição:
// tema do tenant (multi-tenant) tem prioridade, depois o nome do
// sistema da clínica (ConfiguracaoClinica, via autenticarUsuario),
// depois o genérico neutro.
export function nomeClinicaDeContexto(request) {
  return normalizarNomeSistemaExibicao(
    request?.tenant?.tema?.nomeExibicao ||
      request?.tenant?.nomeSistema ||
      request?.contextoClinica?.nomeSistema,
  );
}
