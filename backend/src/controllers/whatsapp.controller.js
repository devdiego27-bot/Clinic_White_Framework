// Controller do módulo WhatsApp (framework multi-clínica).
//
// Rotas em /api/whatsapp (ver routes/whatsapp.routes.js).
//
// Regra de honestidade do módulo: nenhuma mensagem é marcada como ENVIADA
// sem envio real. Não existe integração com a API do WhatsApp Business /
// Meta — o envio é manual via link wa.me. O fluxo é:
//   1. POST /whatsapp/enviar -> cria o registro com status PENDENTE e
//      devolve o link wa.me com a mensagem pronta;
//   2. a recepção abre o link e envia no WhatsApp Web/app;
//   3. POST de confirmação (PATCH /whatsapp/historico/:id/enviado) marca
//      ENVIADO — é a recepção atestando que enviou, mesma semântica do
//      PATCH /agendamentos/:id/whatsapp/enviado que já existia.

import prisma from "../lib/prisma-multiarea.js";

import {
  STATUS_MENSAGEM_WHATSAPP,
  TIPOS_MENSAGEM_WHATSAPP,
  garantirModelosPadrao,
  obterNomeClinicaTenant,
  obterStatusConfirmacao,
  prepararEnvioMensagem,
} from "../services/whatsapp.service.js";

const tiposMensagemPermitidos = new Set(TIPOS_MENSAGEM_WHATSAPP);

const statusMensagemPermitidos = new Set(STATUS_MENSAGEM_WHATSAPP);

function criarErro(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

function normalizarTipoMensagem(valor) {
  const tipo = String(valor || "").trim().toUpperCase();

  if (!tiposMensagemPermitidos.has(tipo)) {
    throw criarErro(
      `Tipo de mensagem inválido. Utilize ${TIPOS_MENSAGEM_WHATSAPP.join(", ")}.`,
    );
  }

  return tipo;
}

function normalizarStatusMensagem(valor) {
  const status = String(valor || "").trim().toUpperCase();

  if (!statusMensagemPermitidos.has(status)) {
    throw criarErro(
      `Status inválido. Utilize ${STATUS_MENSAGEM_WHATSAPP.join(", ")}.`,
    );
  }

  return status;
}

function normalizarTextoObrigatorio(valor, campo) {
  const texto = String(valor || "").trim();

  if (!texto) {
    throw criarErro(`Informe ${campo}.`);
  }

  return texto;
}

function normalizarData(valor, campo) {
  if (!valor) return null;

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    throw criarErro(`Data inválida em ${campo}.`);
  }

  return data;
}

function tratarErro(error, response) {
  console.error(error);

  if (error.statusCode) {
    return response.status(error.statusCode).json({ erro: error.message });
  }

  if (error.code === "P2025") {
    return response.status(404).json({ erro: "Registro não encontrado." });
  }

  return response.status(500).json({
    erro: error.message || "Não foi possível concluir a operação do WhatsApp.",
  });
}

function serializarModelo(modelo) {
  return {
    id: modelo.id,
    nome: modelo.nome,
    tipo: modelo.tipo,
    conteudo: modelo.conteudo,
    ativo: modelo.ativo,
    sistema: modelo.sistema,
    createdAt: modelo.createdAt,
    updatedAt: modelo.updatedAt,
  };
}

function serializarMensagem(mensagem) {
  return {
    id: mensagem.id,
    pacienteId: mensagem.pacienteId,
    paciente: mensagem.paciente
      ? {
          id: mensagem.paciente.id,
          nome: mensagem.paciente.nome,
          telefone: mensagem.paciente.telefone,
          whatsapp: mensagem.paciente.whatsapp,
        }
      : null,
    agendamentoId: mensagem.agendamentoId,
    agendamento: mensagem.agendamento
      ? {
          id: mensagem.agendamento.id,
          inicio: mensagem.agendamento.inicio,
          fim: mensagem.agendamento.fim,
          procedimento: mensagem.agendamento.procedimento,
          titulo: mensagem.agendamento.titulo,
          status: mensagem.agendamento.status,
        }
      : null,
    modeloId: mensagem.modeloId,
    modelo: mensagem.modelo
      ? { id: mensagem.modelo.id, nome: mensagem.modelo.nome }
      : null,
    tipo: mensagem.tipo,
    telefone: mensagem.telefone,
    conteudo: mensagem.conteudo,
    status: mensagem.status,
    motivoFalha: mensagem.motivoFalha,
    enviadoEm: mensagem.enviadoEm,
    createdAt: mensagem.createdAt,
    updatedAt: mensagem.updatedAt,
  };
}

const incluirMensagem = {
  paciente: {
    select: { id: true, nome: true, telefone: true, whatsapp: true },
  },
  agendamento: {
    select: {
      id: true,
      inicio: true,
      fim: true,
      procedimento: true,
      titulo: true,
      status: true,
    },
  },
  modelo: { select: { id: true, nome: true } },
};

// GET /whatsapp/status — a clínica precisa conectar o WhatsApp Business
// para enviar de verdade. Hoje não há conexão: modo manual via wa.me.
export async function obterStatusWhatsApp(request, response) {
  return response.json({
    conectado: false,
    modo: "manual",
    provedor: null,
    mensagem:
      "O WhatsApp Business ainda não está conectado. As mensagens são preparadas aqui e enviadas manualmente pelo WhatsApp Web ou aplicativo da clínica, através do link gerado para cada paciente.",
    proximosPassos: [
      "Conectar uma conta do WhatsApp Business na Meta para habilitar o envio automático pela API oficial.",
      "Enquanto isso, use o botão de envio: o sistema abre a conversa pronta no WhatsApp e registra o envio como pendente até a confirmação.",
    ],
  });
}

// GET /whatsapp/modelos — lista (semeia os 4 padrões na primeira vez).
export async function listarModelosMensagem(request, response) {
  try {
    await garantirModelosPadrao(prisma);

    const apenasAtivos = request.query.ativos === "true";

    const modelos = await prisma.modeloMensagemWhatsApp.findMany({
      where: apenasAtivos ? { ativo: true } : undefined,
      orderBy: [{ sistema: "desc" }, { nome: "asc" }],
    });

    return response.json({
      modelos: modelos.map(serializarModelo),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /whatsapp/modelos
export async function criarModeloMensagem(request, response) {
  try {
    const nome = normalizarTextoObrigatorio(
      request.body?.nome,
      "o nome do modelo",
    );

    const tipo = normalizarTipoMensagem(request.body?.tipo || "GERAL");

    const conteudo = normalizarTextoObrigatorio(
      request.body?.conteudo,
      "o texto do modelo",
    );

    const modelo = await prisma.modeloMensagemWhatsApp.create({
      data: {
        nome,
        tipo,
        conteudo,
        ativo: request.body?.ativo !== false,
        sistema: false,
      },
    });

    return response.status(201).json(serializarModelo(modelo));
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /whatsapp/modelos/:id
export async function atualizarModeloMensagem(request, response) {
  try {
    const dados = {};

    if (request.body?.nome !== undefined) {
      dados.nome = normalizarTextoObrigatorio(
        request.body.nome,
        "o nome do modelo",
      );
    }

    if (request.body?.tipo !== undefined) {
      dados.tipo = normalizarTipoMensagem(request.body.tipo);
    }

    if (request.body?.conteudo !== undefined) {
      dados.conteudo = normalizarTextoObrigatorio(
        request.body.conteudo,
        "o texto do modelo",
      );
    }

    if (request.body?.ativo !== undefined) {
      dados.ativo = Boolean(request.body.ativo);
    }

    if (Object.keys(dados).length === 0) {
      throw criarErro("Nenhum campo para atualizar.");
    }

    const modelo = await prisma.modeloMensagemWhatsApp.update({
      where: { id: request.params.id },
      data: dados,
    });

    return response.json(serializarModelo(modelo));
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /whatsapp/modelos/:id — modelos do sistema não podem ser
// excluídos (só desativados); modelos da clínica, sim.
export async function excluirModeloMensagem(request, response) {
  try {
    const modelo = await prisma.modeloMensagemWhatsApp.findUnique({
      where: { id: request.params.id },
    });

    if (!modelo) {
      throw criarErro("Modelo não encontrado.", 404);
    }

    if (modelo.sistema) {
      throw criarErro(
        "Modelos padrão do sistema não podem ser excluídos. Desative o modelo se não quiser mais usá-lo.",
      );
    }

    await prisma.modeloMensagemWhatsApp.delete({
      where: { id: request.params.id },
    });

    return response.json({ mensagem: "Modelo excluído com sucesso." });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /whatsapp/historico?pacienteId=&status=&tipo=&limite=
export async function listarHistoricoMensagens(request, response) {
  try {
    const where = {};

    if (request.query.pacienteId) {
      where.pacienteId = String(request.query.pacienteId);
    }

    if (request.query.status) {
      where.status = normalizarStatusMensagem(request.query.status);
    }

    if (request.query.tipo) {
      where.tipo = normalizarTipoMensagem(request.query.tipo);
    }

    const limite = Math.min(
      Math.max(Number.parseInt(request.query.limite, 10) || 50, 1),
      200,
    );

    const mensagens = await prisma.mensagemWhatsApp.findMany({
      where,
      include: incluirMensagem,
      orderBy: { createdAt: "desc" },
      take: limite,
    });

    return response.json({
      mensagens: mensagens.map(serializarMensagem),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /whatsapp/historico/paciente/:pacienteId
export async function listarHistoricoPaciente(request, response) {
  try {
    const paciente = await prisma.paciente.findUnique({
      where: { id: request.params.pacienteId },
      select: { id: true, nome: true, telefone: true, whatsapp: true },
    });

    if (!paciente) {
      throw criarErro("Paciente não encontrado.", 404);
    }

    const mensagens = await prisma.mensagemWhatsApp.findMany({
      where: { pacienteId: paciente.id },
      include: incluirMensagem,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return response.json({
      paciente,
      mensagens: mensagens.map(serializarMensagem),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /whatsapp/confirmacoes?inicio=&fim=&statusConfirmacao=
// Lista de confirmações/lembretes de consultas com o status combinado
// (pendente, confirmado, enviado, falhou, cancelado).
export async function listarConfirmacoesWhatsApp(request, response) {
  try {
    const hoje = new Date();

    hoje.setHours(0, 0, 0, 0);

    const inicio = normalizarData(request.query.inicio, "inicio") || hoje;

    const fimPadrao = new Date(inicio);

    fimPadrao.setDate(fimPadrao.getDate() + 7);

    const fim = normalizarData(request.query.fim, "fim") || fimPadrao;

    const filtroStatus = request.query.statusConfirmacao
      ? String(request.query.statusConfirmacao).trim().toLowerCase()
      : null;

    const agendamentos = await prisma.agendamento.findMany({
      where: {
        inicio: { gte: inicio, lt: fim },
      },
      include: {
        paciente: {
          select: { id: true, nome: true, telefone: true, whatsapp: true },
        },
        profissional: { select: { id: true, nome: true } },
        mensagensWhatsApp: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, status: true, tipo: true, createdAt: true },
        },
      },
      orderBy: { inicio: "asc" },
    });

    const confirmacoes = agendamentos
      .map((agendamento) => {
        const statusConfirmacao = obterStatusConfirmacao(
          agendamento,
          agendamento.mensagensWhatsApp,
        );

        const { mensagensWhatsApp, ...resto } = agendamento;

        return {
          ...resto,
          statusConfirmacao,
          ultimaMensagem: mensagensWhatsApp[0] || null,
        };
      })
      .filter(
        (confirmacao) =>
          !filtroStatus || confirmacao.statusConfirmacao === filtroStatus,
      );

    return response.json({ confirmacoes });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /whatsapp/enviar — prepara o envio: cria o registro PENDENTE e
// devolve o link wa.me. Não marca como enviado.
export async function enviarMensagemWhatsApp(request, response) {
  try {
    const agendamentoId = normalizarTextoObrigatorio(
      request.body?.agendamentoId,
      "o agendamento",
    );

    const tipo = normalizarTipoMensagem(request.body?.tipo || "CONFIRMACAO");

    let modelo = null;

    if (request.body?.modeloId) {
      modelo = await prisma.modeloMensagemWhatsApp.findUnique({
        where: { id: String(request.body.modeloId) },
      });

      if (!modelo) {
        throw criarErro("Modelo não encontrado.", 404);
      }

      if (!modelo.ativo) {
        throw criarErro("O modelo selecionado está desativado.");
      }
    }

    const { agendamento, telefone, mensagem, url } =
      await prepararEnvioMensagem({
        agendamentoId,
        tipo,
        modelo,
        // Nome da clínica do tenant da requisição (ou o padrão).
        nomeClinica: obterNomeClinicaTenant(request.tenant),
      });

    const registro = await prisma.mensagemWhatsApp.create({
      data: {
        pacienteId: agendamento.pacienteId,
        agendamentoId: agendamento.id,
        modeloId: modelo?.id || null,
        tipo,
        telefone,
        conteudo: mensagem,
        status: "PENDENTE",
      },
      include: incluirMensagem,
    });

    return response.status(201).json({
      mensagem: serializarMensagem(registro),
      url,
      telefone,
      aviso:
        "Mensagem registrada como pendente. Abra o link, envie no WhatsApp e confirme o envio para registrar como enviada.",
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /whatsapp/historico/:id/enviado — a recepção atesta que enviou a
// mensagem no WhatsApp. Também atualiza o registro de envio do agendamento
// (mesma semântica do PATCH /agendamentos/:id/whatsapp/enviado).
export async function marcarMensagemEnviada(request, response) {
  try {
    const registro = await prisma.mensagemWhatsApp.findUnique({
      where: { id: request.params.id },
    });

    if (!registro) {
      throw criarErro("Mensagem não encontrada.", 404);
    }

    if (registro.status !== "PENDENTE") {
      throw criarErro(
        `Somente mensagens pendentes podem ser marcadas como enviadas (status atual: ${registro.status}).`,
      );
    }

    const agora = new Date();

    const atualizado = await prisma.mensagemWhatsApp.update({
      where: { id: registro.id },
      data: { status: "ENVIADO", enviadoEm: agora },
      include: incluirMensagem,
    });

    if (
      registro.agendamentoId &&
      (registro.tipo === "CONFIRMACAO" || registro.tipo === "LEMBRETE")
    ) {
      await prisma.agendamento.update({
        where: { id: registro.agendamentoId },
        data:
          registro.tipo === "CONFIRMACAO"
            ? { confirmacaoEnviadaEm: agora }
            : { lembreteEnviadoEm: agora },
      });
    }

    return response.json({
      mensagem: serializarMensagem(atualizado),
      aviso: "Envio registrado. O sistema não confirma entrega no WhatsApp.",
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /whatsapp/historico/:id/falhou — registra falha no envio manual.
export async function marcarMensagemFalhou(request, response) {
  try {
    const registro = await prisma.mensagemWhatsApp.findUnique({
      where: { id: request.params.id },
    });

    if (!registro) {
      throw criarErro("Mensagem não encontrada.", 404);
    }

    if (registro.status !== "PENDENTE") {
      throw criarErro(
        `Somente mensagens pendentes podem ser marcadas como falhadas (status atual: ${registro.status}).`,
      );
    }

    const motivo = request.body?.motivo
      ? String(request.body.motivo).trim()
      : null;

    const atualizado = await prisma.mensagemWhatsApp.update({
      where: { id: registro.id },
      data: { status: "FALHOU", motivoFalha: motivo },
      include: incluirMensagem,
    });

    return response.json({ mensagem: serializarMensagem(atualizado) });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /whatsapp/historico/:id/cancelar — descarta uma pendência sem enviar.
export async function cancelarMensagem(request, response) {
  try {
    const registro = await prisma.mensagemWhatsApp.findUnique({
      where: { id: request.params.id },
    });

    if (!registro) {
      throw criarErro("Mensagem não encontrada.", 404);
    }

    if (registro.status !== "PENDENTE") {
      throw criarErro(
        `Somente mensagens pendentes podem ser canceladas (status atual: ${registro.status}).`,
      );
    }

    const atualizado = await prisma.mensagemWhatsApp.update({
      where: { id: registro.id },
      data: { status: "CANCELADO" },
      include: incluirMensagem,
    });

    return response.json({ mensagem: serializarMensagem(atualizado) });
  } catch (error) {
    return tratarErro(error, response);
  }
}
