import prisma from "../lib/prisma-multiarea.js";

const AREA_ODONTOLOGIA = "ODONTOLOGIA";

export async function exigirAnamneseDoPaciente(
  request,
  response,
  next,
) {
  try {
    const pacienteId = String(
      request.params.pacienteId || "",
    ).trim();

    const anamneseId = String(
      request.params.id || "",
    ).trim();

    if (!pacienteId || !anamneseId) {
      return response.status(400).json({
        sucesso: false,
        mensagem: "Paciente e anamnese são obrigatórios.",
        codigo: "IDENTIFICADORES_OBRIGATORIOS",
      });
    }

    const anamnese =
      await prisma.anamneseOdontologica.findFirst({
        where: {
          id: anamneseId,
          pacienteId,
          areaSistema: AREA_ODONTOLOGIA,
        },
        select: {
          id: true,
        },
      });

    if (!anamnese) {
      return response.status(404).json({
        sucesso: false,
        mensagem: "Anamnese odontológica não encontrada para este paciente.",
        codigo: "ANAMNESE_NAO_PERTENCE_AO_PACIENTE",
      });
    }

    return next();
  } catch (erro) {
    return next(erro);
  }
}
