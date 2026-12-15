import "dotenv/config";

import { PrismaClient } from "@prisma/client";

import {
  CATALOGO_MEDICAMENTOS_PADRAO,
  FONTE_CATALOGO_MEDICAMENTOS,
  garantirCatalogoMedicamentos,
} from "../src/services/seed-catalogo-medicamentos.js";

// Carga manual do catálogo padrão nas DUAS áreas (varredura 13).
// O caminho normal não depende deste script: provisionamento,
// listagens de modelos/documentos e a busca semeiam sob demanda
// com o mesmo serviço idempotente. Este script continua útil para
// conferir/reparar uma base manualmente, sem duplicar.
const prisma = new PrismaClient();

try {
  for (const areaSistema of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const resultado = await garantirCatalogoMedicamentos(
      prisma,
      areaSistema,
    );
    const medicamentos = await prisma.medicamentoCatalogo.findMany({
      where: {
        areaSistema,
        fonte: FONTE_CATALOGO_MEDICAMENTOS,
        ativo: true,
      },
      orderBy: [{ nome: "asc" }, { concentracao: "asc" }],
      select: {
        nome: true,
        principioAtivo: true,
        concentracao: true,
        formaFarmaceutica: true,
        apresentacao: true,
        viaAdministracaoPadrao: true,
      },
    });
    if (medicamentos.length !== CATALOGO_MEDICAMENTOS_PADRAO.length) {
      throw new Error(
        `Esperados ${CATALOGO_MEDICAMENTOS_PADRAO.length} medicamentos em ${areaSistema}, encontrados ${medicamentos.length}.`,
      );
    }
    console.log(
      JSON.stringify(
        { ...resultado, catalogoAtivoNoBanco: medicamentos.length },
        null,
        2,
      ),
    );
  }
} finally {
  await prisma.$disconnect();
}
