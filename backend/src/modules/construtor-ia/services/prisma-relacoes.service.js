function primeiraMaiuscula(valor) {
  return `${valor.charAt(0).toUpperCase()}${valor.slice(1)}`;
}

export function nomeRelacaoPrisma(especificacao, campo) {
  return `ConstrutorIa_${especificacao.modelo.nome}_${campo.nome}`;
}

export function nomeRelacaoInversaPrisma(especificacao, campo) {
  return `construtorIa${especificacao.modelo.nome}${primeiraMaiuscula(campo.nome)}`;
}

function localizarBlocoModelo(schema, nomeModelo) {
  const expressao = new RegExp(`(^|\\n)\\s*model\\s+${nomeModelo}\\s*\\{`, "m");
  const correspondencia = expressao.exec(schema);
  if (!correspondencia) return null;
  const inicio = correspondencia.index + correspondencia[0].lastIndexOf("model");
  const fim = schema.indexOf("}", inicio);
  return fim < 0 ? null : { inicio, fim };
}

export function integrarRelacoesInversasPrisma(schemaOriginal, especificacao) {
  let schema = schemaOriginal;
  for (const campo of especificacao.modelo.campos.filter((item) => item.tipo === "relacao")) {
    const bloco = localizarBlocoModelo(schema, campo.relacao.modelo);
    if (!bloco) {
      throw new Error(`O model Prisma ${campo.relacao.modelo} nao foi encontrado para gerar a relacao inversa.`);
    }
    const nomeCampo = nomeRelacaoInversaPrisma(especificacao, campo);
    const trecho = schema.slice(bloco.inicio, bloco.fim);
    if (new RegExp(`(^|\\n)\\s*${nomeCampo}\\s+`, "m").test(trecho)) continue;
    const nomeRelacao = nomeRelacaoPrisma(especificacao, campo);
    const linha = `  ${nomeCampo} ${especificacao.modelo.nome}[] @relation(${JSON.stringify(nomeRelacao)})\n`;
    schema = `${schema.slice(0, bloco.fim)}${linha}${schema.slice(bloco.fim)}`;
  }
  return schema;
}

export function integrarModeloPrismaAoSchema(schemaOriginal, especificacao, fragmento) {
  const schemaComInversas = integrarRelacoesInversasPrisma(schemaOriginal, especificacao);
  return `${schemaComInversas.trimEnd()}\n\n${fragmento.trim()}\n`;
}
