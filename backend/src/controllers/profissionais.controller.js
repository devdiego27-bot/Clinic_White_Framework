import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { listarProfissionaisClinica } from "../services/orcamento-unificado.service.js";

// GET /api/profissionais — profissionais reais da clínica (ADMIN +
// PROFISSIONAL ativos com acesso à área, incluindo o usuário logado)
// para os seletores de plano/orçamento e agenda.
export async function listarProfissionais(request, response) {
  try {
    const areaSolicitada = String(request.query.areaSistema || "").trim().toUpperCase();
    const areaSistema = ["ODONTOLOGIA", "HARMONIZACAO"].includes(areaSolicitada)
      ? areaSolicitada
      : obterAreaAtivaContexto();
    const profissionais = await listarProfissionaisClinica(prisma, {
      areaSistema,
      usuarioLogado: request.usuario,
    });
    return response.json({
      itens: profissionais,
      profissionalPadraoId: request.usuario?.id || null,
    });
  } catch (erro) {
    console.error("Erro ao listar profissionais:", erro);
    return response.status(500).json({
      erro: "Não foi possível carregar os profissionais da clínica.",
      codigo: "ERRO_PROFISSIONAIS",
    });
  }
}
