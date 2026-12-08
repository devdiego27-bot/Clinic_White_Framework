import "dotenv/config";

import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const FONTE =
  "CATALOGO_INICIAL_MARCELLAERP";

const REVISAO =
  "2026-07-30";

const itensCatalogo = [
  [
    "odontologia-amoxicilina-500mg-capsula",
    "Amoxicilina 500 mg",
    "Amoxicilina",
    "Embalagem com cápsulas",
    "500 mg",
    "Cápsula dura",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-amoxicilina-250mg-5ml-suspensao",
    "Amoxicilina 250 mg/5 mL",
    "Amoxicilina",
    "Frasco para preparação de suspensão oral",
    "250 mg/5 mL",
    "Pó para suspensão oral",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-amoxicilina-clavulanato-875mg-125mg",
    "Amoxicilina + clavulanato de potássio 875 mg + 125 mg",
    "Amoxicilina + clavulanato de potássio",
    "Embalagem com comprimidos revestidos",
    "875 mg + 125 mg",
    "Comprimido revestido",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-azitromicina-500mg-comprimido",
    "Azitromicina 500 mg",
    "Azitromicina",
    "Embalagem com comprimidos revestidos",
    "500 mg",
    "Comprimido revestido",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-clindamicina-300mg-capsula",
    "Clindamicina 300 mg",
    "Cloridrato de clindamicina",
    "Embalagem com cápsulas",
    "300 mg",
    "Cápsula dura",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-metronidazol-250mg-comprimido",
    "Metronidazol 250 mg",
    "Metronidazol",
    "Embalagem com comprimidos",
    "250 mg",
    "Comprimido",
    "Via oral",
    "ANTIMICROBIANO",
  ],
  [
    "odontologia-metronidazol-400mg-comprimido",
    "Metronidazol 400 mg",
    "Metronidazol",
    "Embalagem com comprimidos",
    "400 mg",
    "Comprimido",
    "Via oral",
    "ANTIMICROBIANO",
  ],
  [
    "odontologia-cefalexina-500mg-capsula",
    "Cefalexina 500 mg",
    "Cefalexina",
    "Embalagem com cápsulas",
    "500 mg",
    "Cápsula dura",
    "Via oral",
    "ANTIBIOTICO",
  ],
  [
    "odontologia-dipirona-500mg-comprimido",
    "Dipirona monoidratada 500 mg",
    "Dipirona monoidratada",
    "Embalagem com comprimidos",
    "500 mg",
    "Comprimido",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-dipirona-1g-comprimido",
    "Dipirona monoidratada 1 g",
    "Dipirona monoidratada",
    "Embalagem com comprimidos",
    "1 g",
    "Comprimido",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-dipirona-500mg-ml-gotas",
    "Dipirona monoidratada 500 mg/mL",
    "Dipirona monoidratada",
    "Frasco conta-gotas",
    "500 mg/mL",
    "Solução oral em gotas",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-paracetamol-500mg-comprimido",
    "Paracetamol 500 mg",
    "Paracetamol",
    "Embalagem com comprimidos",
    "500 mg",
    "Comprimido",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-paracetamol-750mg-comprimido",
    "Paracetamol 750 mg",
    "Paracetamol",
    "Embalagem com comprimidos",
    "750 mg",
    "Comprimido",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-paracetamol-200mg-ml-gotas",
    "Paracetamol 200 mg/mL",
    "Paracetamol",
    "Frasco conta-gotas",
    "200 mg/mL",
    "Solução oral em gotas",
    "Via oral",
    "ANALGESICO",
  ],
  [
    "odontologia-ibuprofeno-400mg-comprimido",
    "Ibuprofeno 400 mg",
    "Ibuprofeno",
    "Embalagem com comprimidos revestidos",
    "400 mg",
    "Comprimido revestido",
    "Via oral",
    "ANTI_INFLAMATORIO",
  ],
  [
    "odontologia-ibuprofeno-600mg-comprimido",
    "Ibuprofeno 600 mg",
    "Ibuprofeno",
    "Embalagem com comprimidos revestidos",
    "600 mg",
    "Comprimido revestido",
    "Via oral",
    "ANTI_INFLAMATORIO",
  ],
  [
    "odontologia-dexametasona-4mg-comprimido",
    "Dexametasona 4 mg",
    "Dexametasona",
    "Embalagem com comprimidos",
    "4 mg",
    "Comprimido",
    "Via oral",
    "CORTICOIDE",
  ],
  [
    "odontologia-prednisona-20mg-comprimido",
    "Prednisona 20 mg",
    "Prednisona",
    "Embalagem com comprimidos",
    "20 mg",
    "Comprimido",
    "Via oral",
    "CORTICOIDE",
  ],
  [
    "odontologia-clorexidina-012-solucao-bucal",
    "Digluconato de clorexidina 0,12%",
    "Digluconato de clorexidina",
    "Frasco com solução bucal",
    "0,12%",
    "Solução bucal",
    "Uso bucal",
    "ANTISSEPTICO_BUCAL",
  ],
  [
    "odontologia-triancinolona-acetonida-1mg-g-pasta-bucal",
    "Triancinolona acetonida 1 mg/g",
    "Triancinolona acetonida",
    "Bisnaga com pasta bucal",
    "1 mg/g",
    "Pasta bucal",
    "Uso bucal",
    "CORTICOIDE_TOPICO",
  ],
  [
    "odontologia-nistatina-100000ui-ml-suspensao",
    "Nistatina 100.000 UI/mL",
    "Nistatina",
    "Frasco com suspensão oral",
    "100.000 UI/mL",
    "Suspensão oral",
    "Uso bucal",
    "ANTIFUNGICO",
  ],
  [
    "odontologia-miconazol-20mg-g-gel-oral",
    "Miconazol 20 mg/g",
    "Nitrato de miconazol",
    "Bisnaga com gel oral",
    "20 mg/g",
    "Gel oral",
    "Uso bucal",
    "ANTIFUNGICO",
  ],
  [
    "odontologia-aciclovir-200mg-comprimido",
    "Aciclovir 200 mg",
    "Aciclovir",
    "Embalagem com comprimidos",
    "200 mg",
    "Comprimido",
    "Via oral",
    "ANTIVIRAL",
  ],
  [
    "odontologia-aciclovir-50mg-g-creme",
    "Aciclovir 50 mg/g",
    "Aciclovir",
    "Bisnaga com creme",
    "50 mg/g",
    "Creme",
    "Uso tópico",
    "ANTIVIRAL",
  ],
  [
    "odontologia-fluconazol-150mg-capsula",
    "Fluconazol 150 mg",
    "Fluconazol",
    "Embalagem com cápsulas",
    "150 mg",
    "Cápsula dura",
    "Via oral",
    "ANTIFUNGICO",
  ],
];

if (
  itensCatalogo.length !==
  25
) {
  throw new Error(
    "A carga deve possuir exatamente 25 apresentações.",
  );
}

const catalogo =
  itensCatalogo.map(
    (
      [
        chaveNormalizada,
        nome,
        principioAtivo,
        apresentacao,
        concentracao,
        formaFarmaceutica,
        viaAdministracaoPadrao,
        categoria,
      ],
    ) => ({
      chaveNormalizada,
      nome,
      principioAtivo,
      apresentacao,
      concentracao,
      formaFarmaceutica,
      viaAdministracaoPadrao,
      categoria,
    }),
  );

function validarCatalogo() {
  const chaves =
    new Set();

  for (
    const item of
    catalogo
  ) {
    if (
      !item.chaveNormalizada ||
      !item.nome ||
      !item.principioAtivo ||
      !item.apresentacao ||
      !item.concentracao ||
      !item.formaFarmaceutica ||
      !item.viaAdministracaoPadrao
    ) {
      throw new Error(
        `Medicamento incompleto: ${item.nome || "sem nome"}.`,
      );
    }

    if (
      chaves.has(
        item.chaveNormalizada,
      )
    ) {
      throw new Error(
        `Chave duplicada: ${item.chaveNormalizada}.`,
      );
    }

    chaves.add(
      item.chaveNormalizada,
    );
  }
}

function montarDados(
  item,
) {
  return {
    areaSistema:
      "ODONTOLOGIA",

    nome:
      item.nome,

    nomeComercial:
      null,

    principioAtivo:
      item.principioAtivo,

    apresentacao:
      item.apresentacao,

    concentracao:
      item.concentracao,

    formaFarmaceutica:
      item.formaFarmaceutica,

    fabricante:
      null,

    viaAdministracaoPadrao:
      item.viaAdministracaoPadrao,

    registroSanitario:
      null,

    fonte:
      FONTE,

    codigoFonte:
      item.chaveNormalizada,

    ativo:
      true,

    dadosOrigem: {
      origem:
        FONTE,

      revisao:
        REVISAO,

      categoria:
        item.categoria,

      observacao:
        "Cadastro genérico sem posologia automática.",
    },
  };
}

async function executar() {
  validarCatalogo();

  const operacoes =
    catalogo.map(
      (
        item,
      ) => {
        const dados =
          montarDados(
            item,
          );

        return prisma
          .medicamentoCatalogo
          .upsert({
            where: {
              chaveNormalizada:
                item.chaveNormalizada,
            },

            update:
              dados,

            create: {
              chaveNormalizada:
                item.chaveNormalizada,

              ...dados,
            },
          });
      },
    );

  await prisma.$transaction(
    operacoes,
  );

  const medicamentos =
    await prisma
      .medicamentoCatalogo
      .findMany({
        where: {
          areaSistema:
            "ODONTOLOGIA",

          fonte:
            FONTE,

          ativo:
            true,
        },

        orderBy: [
          {
            nome:
              "asc",
          },

          {
            concentracao:
              "asc",
          },
        ],

        select: {
          nome:
            true,

          principioAtivo:
            true,

          concentracao:
            true,

          formaFarmaceutica:
            true,

          apresentacao:
            true,

          viaAdministracaoPadrao:
            true,
        },
      });

  if (
    medicamentos.length !==
    catalogo.length
  ) {
    throw new Error(
      `Esperados ${catalogo.length} medicamentos, encontrados ${medicamentos.length}.`,
    );
  }

  const amoxicilina =
    medicamentos.find(
      (
        medicamento,
      ) =>
        medicamento.nome ===
        "Amoxicilina 500 mg",
    );

  if (
    !amoxicilina ||
    amoxicilina.principioAtivo !==
      "Amoxicilina" ||
    amoxicilina.concentracao !==
      "500 mg" ||
    amoxicilina.formaFarmaceutica !==
      "Cápsula dura" ||
    amoxicilina.viaAdministracaoPadrao !==
      "Via oral"
  ) {
    throw new Error(
      "O preenchimento automático da amoxicilina não foi validado.",
    );
  }

  console.log(
    JSON.stringify(
      {
        catalogoPreparado:
          catalogo.length,

        catalogoAtivoNoBanco:
          medicamentos.length,

        preenchimentoAutomaticoValidado:
          amoxicilina,

        amostras:
          medicamentos.slice(
            0,
            10,
          ),
      },
      null,
      2,
    ),
  );
}

try {
  await executar();
}
finally {
  await prisma.$disconnect();
}