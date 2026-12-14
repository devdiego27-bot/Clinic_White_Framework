// Identidade da clínica para exibição/documentos (varredura 8).
// Fonte única do nome genérico e dos pedaços de cabeçalho: nome real
// da clínica manda; endereço/cidade/telefone só aparecem quando
// cadastrados de verdade — nunca presumidos (o cabeçalho antigo
// gravava o endereço da clínica original para toda clínica).

export const NOME_SISTEMA_GENERICO = "Sistema da clínica";

// Legado: nome da marca antiga do produto, que pode existir em dados
// antigos do backend. Tratado como "sem nome" — nunca exibido.
const NOME_MARCA_ANTIGA = /^marcella[\s-]?erp$/i;

// Nome real ou null (genérico/marca antiga/vazio não são nome).
export function nomeRealClinica(
  valor: string | null | undefined,
): string | null {
  const nome = String(valor ?? "").trim();
  if (!nome || NOME_MARCA_ANTIGA.test(nome)) return null;
  if (nome.toLowerCase() === NOME_SISTEMA_GENERICO.toLowerCase()) return null;
  return nome;
}

export function normalizarNomeClinicaExibicao(
  valor: string | null | undefined,
): string {
  return nomeRealClinica(valor) || NOME_SISTEMA_GENERICO;
}

export interface IdentidadeClinicaExibicao {
  nome: string;
  endereco: string | null;
  telefone: string | null;
  cnpj?: string | null;
  cidade: string | null;
  estado: string | null;
  enderecoCompleto: string | null;
  linhaContato: string | null;
}

// "Rua Exemplo, 100 — Cidade Exemplo/UF"; sem cadastro, null (o
// documento omite a linha em vez de presumir cidade/endereço).
export function enderecoCompletoClinica(identidade: {
  endereco?: string | null;
  cidade?: string | null;
  estado?: string | null;
} | null | undefined): string | null {
  const endereco = String(identidade?.endereco ?? "").trim() || null;
  const cidade = String(identidade?.cidade ?? "").trim() || null;
  const estado = String(identidade?.estado ?? "").trim().toUpperCase() || null;
  const cidadeEstado = cidade && estado ? `${cidade}/${estado}` : cidade;
  return [endereco, cidadeEstado].filter(Boolean).join(" — ") || null;
}

// Linha de contato do cabeçalho: só o que existe de verdade.
export function linhaContatoClinica(identidade: {
  endereco?: string | null;
  cidade?: string | null;
  estado?: string | null;
  telefone?: string | null;
  cnpj?: string | null;
} | null | undefined): string | null {
  const cidade = String(identidade?.cidade ?? "").trim() || null;
  const estado = String(identidade?.estado ?? "").trim().toUpperCase() || null;
  const telefone = String(identidade?.telefone ?? "").trim() || null;
  const cnpj = String(identidade?.cnpj ?? "").trim() || null;
  return (
    [
      String(identidade?.endereco ?? "").trim() || null,
      cidade && estado ? `${cidade} - ${estado}` : cidade,
      telefone ? `Telefone: ${telefone}` : null,
      cnpj ? `CNPJ: ${cnpj}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null
  );
}

// Subtítulo do cabeçalho pela área do documento; sem área conhecida,
// null (omitir — nunca "Odontologia e Estética" fixo da clínica
// original).
export function subtituloAreaClinica(
  areaSistema: string | null | undefined,
): string | null {
  const area = String(areaSistema ?? "").trim().toUpperCase();
  if (area === "ODONTOLOGIA") return "Odontologia";
  if (area === "HARMONIZACAO") return "Harmonização Facial";
  return null;
}

// Símbolo do cabeçalho: iniciais do nome real da clínica (nunca o
// "MC" fixo da clínica original). Sem nome real, uma inicial neutra.
export function iniciaisClinica(
  nome: string | null | undefined,
): string {
  const real = nomeRealClinica(nome);
  if (!real) return "S";
  const palavras = real
    .split(/\s+/)
    .filter((palavra) => !/^(da|de|do|das|dos|e)$/i.test(palavra));
  const iniciais = palavras
    .slice(0, 2)
    .map((palavra) => palavra.charAt(0).toUpperCase())
    .join("");
  return iniciais || "S";
}

// Registro profissional do profissional ESCOLHIDO (varredura 9):
// "CRO-GO 12345" / "CRBM-GO 6789". Sem cadastro, "" (omite a linha)
// — nunca "Não informado" quando o registro existe em outro campo.
export interface ProfissionalRegistroMinimo {
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  ufRegistroProfissional?: string | null;
  especialidadeProfissional?: string | null;
}

export function montarRegistroProfissional(
  profissional: ProfissionalRegistroMinimo | null | undefined,
): string {
  const conselho = String(profissional?.conselhoProfissional ?? "").trim();
  const numero = String(
    profissional?.numeroRegistroProfissional ?? "",
  ).trim();
  const uf = String(profissional?.ufRegistroProfissional ?? "")
    .trim()
    .toUpperCase();
  const conselhoComUf = [conselho, uf].filter(Boolean).join("-");
  return [conselhoComUf, numero].filter(Boolean).join(" ");
}
