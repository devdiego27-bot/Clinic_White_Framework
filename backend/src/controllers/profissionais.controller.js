import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  comFlagsProfissional,
  escolherProfissionalPadrao,
  filtrarProfissionaisDaArea,
} from "../lib/profissionais-area.js";

// GET /api/profissionais — profissionais da ÁREA ATIVA (varredura 5):
// ativo + perfil de atendimento + área em areasPermitidas. ADMIN sem
// a área não entra; query ?areaSistema= de outra área é ignorada
// (o ambiente ativo manda, não o cliente). O padrão nunca é o
// logado demo/OUTRO: só vira padrão quem atende na área com
// profissão clínica; responsável do paciente/agendamento tem
// precedência quando informado (?pacienteId= / ?agendamentoId=).
export async function listarProfissionais(request, response) {
  try {
    const areaSistema = obterAreaAtivaContexto();
    const profissionaisBrutos = await prisma.usuario.findMany({
      where: {
        ativo: true,
        perfil: { in: ["ADMIN", "PROFISSIONAL"] },
        ...(areaSistema ? { areasPermitidas: { has: areaSistema } } : {}),
      },
      select: {
        id: true, nome: true, email: true, perfil: true,
        profissao: true, ativo: true, areasPermitidas: true, areaInicial: true,
      },
      orderBy: { nome: "asc" },
    });
    const profissionais = filtrarProfissionaisDaArea(profissionaisBrutos, areaSistema)
      .map((profissional) => ({
        ...comFlagsProfissional(profissional, areaSistema),
        usuarioLogado: profissional.id === request.usuario?.id,
      }));

    let doAgendamento = null;
    let responsavelPaciente = null;
    const selecao = {
      id: true, nome: true, perfil: true, profissao: true,
      ativo: true, areasPermitidas: true,
    };
    if (request.query.agendamentoId) {
      const agendamento = await prisma.agendamento.findFirst({
        where: { id: String(request.query.agendamentoId) },
        select: { profissional: { select: selecao } },
      }).catch(() => null);
      doAgendamento = agendamento?.profissional || null;
    }
    if (request.query.pacienteId) {
      const paciente = await prisma.paciente.findFirst({
        where: { id: String(request.query.pacienteId) },
        select: { responsavelAtendimento: { select: selecao } },
      }).catch(() => null);
      responsavelPaciente = paciente?.responsavelAtendimento || null;
    }
    const logado = profissionais.find((p) => p.id === request.usuario?.id) || null;
    const padrao = escolherProfissionalPadrao({
      areaSistema,
      doAgendamento,
      responsavelPaciente,
      usuarioLogado: logado,
    });

    return response.json({
      itens: profissionais,
      areaSistema,
      profissionalPadraoId: padrao?.id || null,
    });
  } catch (erro) {
    console.error("Erro ao listar profissionais:", erro);
    return response.status(500).json({
      erro: "Não foi possível carregar os profissionais da clínica.",
      codigo: "ERRO_PROFISSIONAIS",
    });
  }
}
