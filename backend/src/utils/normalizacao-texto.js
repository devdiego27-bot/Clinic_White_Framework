// Normalização de texto para comparação e busca (framework multi-clínica).
//
// - `normalizarTextoComparacao`: forma canônica para detectar duplicidade
//   de nomes (trim, espaços internos colapsados, caixa baixa e sem
//   acentos). "Résina  Composta", "resina composta" e " RESINA COMPOSTA "
//   viram a mesma chave.
// - `termosDeBusca` / `filtroNomePorTermos`: busca de pessoa por nome
//   completo. Antes o `contains` recebia a frase inteira, então espaços
//   extras, ordem diferente dos sobrenomes ou um nome do meio omitido
//   faziam a busca não encontrar o paciente ("Mariana Costa Lima" não
//   encontrava, "Mariana" encontrava). Agora cada termo precisa estar no
//   nome (AND de `contains` insensitive), o que mantém o comportamento
//   para termo único e aceita o nome completo em qualquer ordem.
//   Limitação conhecida: o `contains` do Prisma/Postgres não ignora
//   acentos, então termo digitado sem acento não casa com nome gravado
//   com acento (e vice-versa); resolver isso exigiria a extensão
//   `unaccent` no banco ou filtragem em memória.

export function normalizarTextoComparacao(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function termosDeBusca(texto) {
  return String(texto ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

// Fragmento de `where` do Prisma para casar todos os termos no campo
// `nome`. Devolve null quando não há termo (sem filtro).
export function filtroNomePorTermos(texto) {
  const termos = termosDeBusca(texto);

  if (termos.length === 0) {
    return null;
  }

  const condicoes = termos.map((termo) => ({
    nome: {
      contains: termo,
      mode: "insensitive",
    },
  }));

  return condicoes.length === 1 ? condicoes[0] : { AND: condicoes };
}

// Procura, numa lista de registros { id, nome }, um nome equivalente ao
// informado na comparação normalizada. `ignorarId` exclui o próprio
// registro (edição). Devolve o registro duplicado ou null.
export function encontrarNomeDuplicado(nome, registros, { ignorarId = null, campo = "nome" } = {}) {
  const chave = normalizarTextoComparacao(nome);

  if (!chave) {
    return null;
  }

  const lista = Array.isArray(registros) ? registros : [];

  return (
    lista.find(
      (registro) =>
        registro &&
        registro.id !== ignorarId &&
        normalizarTextoComparacao(registro[campo]) === chave,
    ) || null
  );
}
