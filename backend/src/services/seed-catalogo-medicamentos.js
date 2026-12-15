// Seed idempotente do catálogo de medicamentos das DUAS áreas
// (varredura 13, parte 1).
//
// Causa raiz do catálogo vazio: a carga existia só num script
// manual (garantir-catalogo-medicamentos-odontologicos.js) que
// nenhum provisionamento nem listagem chamava — clínica nova e
// clínica existente abriam a busca vazia, e a Harmonização nem
// tinha busca. Agora o seed roda no provisionamento (clínica nova,
// via garantirEstruturasDocumentosClinica), sob demanda nas
// listagens de modelos/documentos da área ativa (clínica
// existente) e na própria busca de medicamentos.
//
// Idempotente sem duplicar: chaveNormalizada é única; a
// Odontologia mantém as chaves legadas "odontologia-..." do script
// (linha existente é reconhecida, não duplicada) e a Harmonização
// usa "harmonizacao-...". Item existente só é reativado — conteúdo
// editado nunca é sobrescrito pelo seed. Sem posologia automática:
// o catálogo preenche identificação, a posologia é do prescritor
// (texto livre continua aceito na receita).

export const FONTE_CATALOGO_MEDICAMENTOS = "CATALOGO_INICIAL_MARCELLAERP";
const REVISAO_CATALOGO = "2026-07-30";

// [chave legada, nome, princípio ativo, apresentação, concentração,
// forma farmacêutica, via padrão, categoria]
const ITENS_CATALOGO = [
  ["odontologia-amoxicilina-500mg-capsula", "Amoxicilina 500 mg", "Amoxicilina", "Embalagem com cápsulas", "500 mg", "Cápsula dura", "Via oral", "ANTIBIOTICO"],
  ["odontologia-amoxicilina-250mg-5ml-suspensao", "Amoxicilina 250 mg/5 mL", "Amoxicilina", "Frasco para preparação de suspensão oral", "250 mg/5 mL", "Pó para suspensão oral", "Via oral", "ANTIBIOTICO"],
  ["odontologia-amoxicilina-clavulanato-875mg-125mg", "Amoxicilina + clavulanato de potássio 875 mg + 125 mg", "Amoxicilina + clavulanato de potássio", "Embalagem com comprimidos revestidos", "875 mg + 125 mg", "Comprimido revestido", "Via oral", "ANTIBIOTICO"],
  ["odontologia-azitromicina-500mg-comprimido", "Azitromicina 500 mg", "Azitromicina", "Embalagem com comprimidos revestidos", "500 mg", "Comprimido revestido", "Via oral", "ANTIBIOTICO"],
  ["odontologia-clindamicina-300mg-capsula", "Clindamicina 300 mg", "Cloridrato de clindamicina", "Embalagem com cápsulas", "300 mg", "Cápsula dura", "Via oral", "ANTIBIOTICO"],
  ["odontologia-metronidazol-250mg-comprimido", "Metronidazol 250 mg", "Metronidazol", "Embalagem com comprimidos", "250 mg", "Comprimido", "Via oral", "ANTIMICROBIANO"],
  ["odontologia-metronidazol-400mg-comprimido", "Metronidazol 400 mg", "Metronidazol", "Embalagem com comprimidos", "400 mg", "Comprimido", "Via oral", "ANTIMICROBIANO"],
  ["odontologia-cefalexina-500mg-capsula", "Cefalexina 500 mg", "Cefalexina", "Embalagem com cápsulas", "500 mg", "Cápsula dura", "Via oral", "ANTIBIOTICO"],
  ["odontologia-dipirona-500mg-comprimido", "Dipirona monoidratada 500 mg", "Dipirona monoidratada", "Embalagem com comprimidos", "500 mg", "Comprimido", "Via oral", "ANALGESICO"],
  ["odontologia-dipirona-1g-comprimido", "Dipirona monoidratada 1 g", "Dipirona monoidratada", "Embalagem com comprimidos", "1 g", "Comprimido", "Via oral", "ANALGESICO"],
  ["odontologia-dipirona-500mg-ml-gotas", "Dipirona monoidratada 500 mg/mL", "Dipirona monoidratada", "Frasco conta-gotas", "500 mg/mL", "Solução oral em gotas", "Via oral", "ANALGESICO"],
  ["odontologia-paracetamol-500mg-comprimido", "Paracetamol 500 mg", "Paracetamol", "Embalagem com comprimidos", "500 mg", "Comprimido", "Via oral", "ANALGESICO"],
  ["odontologia-paracetamol-750mg-comprimido", "Paracetamol 750 mg", "Paracetamol", "Embalagem com comprimidos", "750 mg", "Comprimido", "Via oral", "ANALGESICO"],
  ["odontologia-paracetamol-200mg-ml-gotas", "Paracetamol 200 mg/mL", "Paracetamol", "Frasco conta-gotas", "200 mg/mL", "Solução oral em gotas", "Via oral", "ANALGESICO"],
  ["odontologia-ibuprofeno-400mg-comprimido", "Ibuprofeno 400 mg", "Ibuprofeno", "Embalagem com comprimidos revestidos", "400 mg", "Comprimido revestido", "Via oral", "ANTI_INFLAMATORIO"],
  ["odontologia-ibuprofeno-600mg-comprimido", "Ibuprofeno 600 mg", "Ibuprofeno", "Embalagem com comprimidos revestidos", "600 mg", "Comprimido revestido", "Via oral", "ANTI_INFLAMATORIO"],
  ["odontologia-dexametasona-4mg-comprimido", "Dexametasona 4 mg", "Dexametasona", "Embalagem com comprimidos", "4 mg", "Comprimido", "Via oral", "CORTICOIDE"],
  ["odontologia-prednisona-20mg-comprimido", "Prednisona 20 mg", "Prednisona", "Embalagem com comprimidos", "20 mg", "Comprimido", "Via oral", "CORTICOIDE"],
  ["odontologia-clorexidina-012-solucao-bucal", "Digluconato de clorexidina 0,12%", "Digluconato de clorexidina", "Frasco com solução bucal", "0,12%", "Solução bucal", "Uso bucal", "ANTISSEPTICO_BUCAL"],
  ["odontologia-triancinolona-acetonida-1mg-g-pasta-bucal", "Triancinolona acetonida 1 mg/g", "Triancinolona acetonida", "Bisnaga com pasta bucal", "1 mg/g", "Pasta bucal", "Uso bucal", "CORTICOIDE_TOPICO"],
  ["odontologia-nistatina-100000ui-ml-suspensao", "Nistatina 100.000 UI/mL", "Nistatina", "Frasco com suspensão oral", "100.000 UI/mL", "Suspensão oral", "Uso bucal", "ANTIFUNGICO"],
  ["odontologia-miconazol-20mg-g-gel-oral", "Miconazol 20 mg/g", "Nitrato de miconazol", "Bisnaga com gel oral", "20 mg/g", "Gel oral", "Uso bucal", "ANTIFUNGICO"],
  ["odontologia-aciclovir-200mg-comprimido", "Aciclovir 200 mg", "Aciclovir", "Embalagem com comprimidos", "200 mg", "Comprimido", "Via oral", "ANTIVIRAL"],
  ["odontologia-aciclovir-50mg-g-creme", "Aciclovir 50 mg/g", "Aciclovir", "Bisnaga com creme", "50 mg/g", "Creme", "Uso tópico", "ANTIVIRAL"],
  ["odontologia-fluconazol-150mg-capsula", "Fluconazol 150 mg", "Fluconazol", "Embalagem com cápsulas", "150 mg", "Cápsula dura", "Via oral", "ANTIFUNGICO"],
];

export const CATALOGO_MEDICAMENTOS_PADRAO = Object.freeze(
  ITENS_CATALOGO.map(
    ([
      chaveLegada,
      nome,
      principioAtivo,
      apresentacao,
      concentracao,
      formaFarmaceutica,
      viaAdministracaoPadrao,
      categoria,
    ]) => ({
      chaveLegada,
      nome,
      principioAtivo,
      apresentacao,
      concentracao,
      formaFarmaceutica,
      viaAdministracaoPadrao,
      categoria,
    }),
  ),
);

export function chaveCatalogoMedicamento(item, areaSistema) {
  const sufixo = item.chaveLegada.replace(/^odontologia-/, "");
  return areaSistema === "HARMONIZACAO"
    ? `harmonizacao-${sufixo}`
    : item.chaveLegada;
}

function dadosCatalogo(item, areaSistema) {
  return {
    areaSistema,
    nome: item.nome,
    nomeComercial: null,
    principioAtivo: item.principioAtivo,
    apresentacao: item.apresentacao,
    concentracao: item.concentracao,
    formaFarmaceutica: item.formaFarmaceutica,
    fabricante: null,
    viaAdministracaoPadrao: item.viaAdministracaoPadrao,
    registroSanitario: null,
    fonte: FONTE_CATALOGO_MEDICAMENTOS,
    codigoFonte: chaveCatalogoMedicamento(item, areaSistema),
    ativo: true,
    dadosOrigem: {
      origem: FONTE_CATALOGO_MEDICAMENTOS,
      revisao: REVISAO_CATALOGO,
      categoria: item.categoria,
      observacao: "Cadastro genérico sem posologia automática.",
    },
  };
}

// Garante as 25 apresentações padrão na área. Uma leitura quando já
// está completo; upsert só do que falta ou está inativo.
export async function garantirCatalogoMedicamentos(clientePrisma, areaSistema) {
  const area = areaSistema === "HARMONIZACAO" ? "HARMONIZACAO" : "ODONTOLOGIA";
  const existentes = await clientePrisma.medicamentoCatalogo.findMany({
    where: { areaSistema: area, fonte: FONTE_CATALOGO_MEDICAMENTOS },
    select: { chaveNormalizada: true, ativo: true },
  });
  const porChave = new Map(
    existentes.map((item) => [item.chaveNormalizada, item]),
  );
  let criadosOuReativados = 0;
  for (const item of CATALOGO_MEDICAMENTOS_PADRAO) {
    const chaveNormalizada = chaveCatalogoMedicamento(item, area);
    const existente = porChave.get(chaveNormalizada);
    if (existente?.ativo) continue;
    await clientePrisma.medicamentoCatalogo.upsert({
      where: { chaveNormalizada },
      // Existente: só reativa e corrige a área da chave — nunca
      // sobrescreve conteúdo que a clínica possa ter ajustado.
      update: { areaSistema: area, ativo: true },
      create: {
        chaveNormalizada,
        ...dadosCatalogo(item, area),
      },
    });
    criadosOuReativados += 1;
  }
  return {
    areaSistema: area,
    totalPadrao: CATALOGO_MEDICAMENTOS_PADRAO.length,
    criadosOuReativados,
  };
}
