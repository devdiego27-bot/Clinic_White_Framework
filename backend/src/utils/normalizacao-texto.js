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
// - `textoCorrespondeBusca` / `registroCorrespondeBusca`: busca sem
//   acento dos DOIS lados ("resina" acha "Résina" e "résina" acha
//   "Resina"). O `contains` do Prisma/Postgres não ignora acentos e a
//   extensão `unaccent` exigiria migration em cada banco de clínica;
//   por isso as listagens com busca filtram em memória sobre os
//   registros já restritos pelos demais filtros (área, status etc.),
//   sem furar o isolamento multi-área/multi-tenant.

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

// Verdadeiro quando TODOS os termos da busca aparecem no valor,
// comparando sem acento e sem caixa nos dois lados. Termo só de
// dígitos também casa com o valor só de dígitos (CPF/telefone com
// pontuação: "6199999" acha "(61) 99999-...").
export function textoCorrespondeBusca(valor, busca) {
  const termos = termosDeBusca(busca).map(normalizarTextoComparacao).filter(Boolean);
  if (termos.length === 0) return true;
  const texto = normalizarTextoComparacao(valor);
  const digitos = String(valor ?? "").replace(/\D/g, "");
  return termos.every((termo) => {
    if (texto.includes(termo)) return true;
    const termoDigitos = termo.replace(/\D/g, "");
    return termoDigitos.length >= 3 && digitos.includes(termoDigitos);
  });
}

// Verdadeiro quando a busca casa com ALGUM dos campos informados
// (nome do campo ou função que extrai o valor do registro). Para nome
// completo em qualquer ordem, os termos podem se espalhar pelos
// campos: cada termo precisa aparecer em pelo menos um campo.
export function registroCorrespondeBusca(registro, busca, campos) {
  const termos = termosDeBusca(busca);
  if (termos.length === 0) return true;
  const valores = (campos || []).map((campo) =>
    typeof campo === "function" ? campo(registro) : registro?.[campo],
  );
  return termos.every((termo) =>
    valores.some((valor) => textoCorrespondeBusca(valor, termo)),
  );
}

export function filtrarPorBuscaSemAcento(registros, busca, campos) {
  const lista = Array.isArray(registros) ? registros : [];
  if (termosDeBusca(busca).length === 0) return lista;
  return lista.filter((registro) => registroCorrespondeBusca(registro, busca, campos));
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
