// Controller do módulo Acompanhamento Ortodôntico (framework multi-clínica).
//
// Rotas em /api/ortodontia (ver routes/ortodontia.routes.js). A trava de
// área (só no ambiente de Odontologia) é aplicada pelo router; o bloqueio
// por módulo do tenant ("ortodontia" desligado -> 403) é feito pelo
// middleware de módulo, pelo prefixo /ortodontia; os perfis, pelo
// middleware de permissões.
//
// Validação de entrada com zod, como no painel-dono.controller.js. Erros
// no formato { erro: "mensagem em português" }.

import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { z } from "zod";

import prisma from "../lib/prisma-multiarea.js";

import {
  STATUS_MANUTENCAO_ORTODONTICA,
  STATUS_TRATAMENTO_ORTODONTICO,
  TIPOS_TRATAMENTO_ORTODONTICO,
  calcularProximoRetorno,
  dataPuraBrasilia,
  converterDataCalendario,
  montarDadosRetorno,
  montarTituloRetorno,
  resolverFinalizadoEm,
  validarPacienteOdontologia,
  validarPodeCriarTratamento,
  validarTratamentoNaoFinalizado,
  validarTrocaAlinhadorPermitida,
  validarTrocaTipo,
} from "../services/ortodontia.service.js";
import { verificarDisponibilidadeAgendamento } from "./agenda.controller.js";
import { validarProfissionalDaArea } from "../lib/profissionais-area.js";

function criarErro(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

// Data em texto (ISO com hora ou só a data) que o Date consegue interpretar.
const dataValida = (mensagem) =>
  z
    .string({ error: mensagem })
    .refine((valor) => !Number.isNaN(Date.parse(valor)), {
      message: mensagem,
    });

const textoOpcional = z.string().trim().nullable().optional();

const profissionalIdOpcional = z
  .string()
  .trim()
  .min(1, "Informe um profissional válido.")
  .nullable()
  .optional();

export const esquemaCriarTratamento = z.object({
  pacienteId: z.string().trim().min(1, "Informe o paciente."),
  tipo: z.enum(TIPOS_TRATAMENTO_ORTODONTICO, {
    error: `Tipo de tratamento inválido. Utilize ${TIPOS_TRATAMENTO_ORTODONTICO.join(", ")}.`,
  }),
  dataInicio: dataValida("Informe uma data de início válida."),
  profissionalId: profissionalIdOpcional,
  previsaoAlta: dataValida("Informe uma previsão de alta válida.")
    .nullable()
    .optional(),
  observacoes: textoOpcional,
});

export const esquemaAtualizarTratamento = z.object({
  tipo: z
    .enum(TIPOS_TRATAMENTO_ORTODONTICO, {
      error: `Tipo de tratamento inválido. Utilize ${TIPOS_TRATAMENTO_ORTODONTICO.join(", ")}.`,
    })
    .optional(),
  dataInicio: dataValida("Informe uma data de início válida.").optional(),
  profissionalId: profissionalIdOpcional,
  status: z
    .enum(STATUS_TRATAMENTO_ORTODONTICO, {
      error: `Status inválido. Utilize ${STATUS_TRATAMENTO_ORTODONTICO.join(", ")}.`,
    })
    .optional(),
  previsaoAlta: dataValida("Informe uma previsão de alta válida.")
    .nullable()
    .optional(),
  observacoes: textoOpcional,
  motivoPausa: textoOpcional,
});

export const esquemaCriarManutencao = z.object({
  data: dataValida("Informe uma data válida para a manutenção."),
  procedimento: z.string().trim().min(1, "Informe o procedimento."),
  profissionalId: profissionalIdOpcional,
  status: z
    .enum(STATUS_MANUTENCAO_ORTODONTICA, {
      error: `Status inválido. Utilize ${STATUS_MANUTENCAO_ORTODONTICA.join(", ")}.`,
    })
    .optional(),
  observacoes: textoOpcional,
  agendamentoId: z.string().trim().min(1).nullable().optional(),
});

export const esquemaAtualizarManutencao = z.object({
  data: dataValida("Informe uma data válida para a manutenção.").optional(),
  procedimento: z.string().trim().min(1, "Informe o procedimento.").optional(),
  profissionalId: profissionalIdOpcional,
  status: z
    .enum(STATUS_MANUTENCAO_ORTODONTICA, {
      error: `Status inválido. Utilize ${STATUS_MANUTENCAO_ORTODONTICA.join(", ")}.`,
    })
    .optional(),
  observacoes: textoOpcional,
});

export const esquemaCriarTrocaAlinhador = z.object({
  numero: z
    .number({ error: "Informe o número do alinhador." })
    .int("O número do alinhador precisa ser um número inteiro.")
    .min(1, "O número do alinhador precisa ser maior que zero."),
  dataTroca: dataValida("Informe uma data válida para a troca."),
  observacoes: textoOpcional,
});

export const esquemaCriarRetorno = z.object({
  data: dataValida("Informe a data do retorno."),
  duracaoMinutos: z
    .number({ error: "A duração precisa ser um número." })
    .int("A duração precisa ser um número inteiro de minutos.")
    .min(1, "A duração do retorno precisa ser maior que zero.")
    .optional()
    .default(30),
  profissionalId: profissionalIdOpcional,
  observacoes: textoOpcional,
});

function validarEntrada(schema, dados) {
  const validacao = schema.safeParse(dados ?? {});

  if (!validacao.success) {
    const primeira = validacao.error.issues[0];

    throw criarErro(primeira?.message || "Dados inválidos.");
  }

  return validacao.data;
}

function normalizarTexto(valor) {
  const texto = String(valor || "").trim();

  return texto || null;
}

// Datas de calendário (início, previsão de alta, manutenção, troca) são
// gravadas ao meio-dia UTC para não voltarem um dia no fuso de Brasília;
// ver converterDataCalendario no service.
function normalizarData(valor, mensagem) {
  return converterDataCalendario(valor, mensagem);
}

function tratarErro(error, response) {
  console.error(error);

  if (error.statusCode) {
    return response.status(error.statusCode).json({
      erro: error.message,
      codigo: error.codigo || undefined,
      detalhes: error.detalhes || undefined,
    });
  }

  if (error.code === "P2025") {
    return response.status(404).json({ erro: "Registro não encontrado." });
  }

  if (error.code === "P2002") {
    return response.status(400).json({
      erro: "Já existe um registro com esses dados neste tratamento.",
    });
  }

  return response.status(500).json({
    erro:
      error.message ||
      "Não foi possível concluir a operação do acompanhamento ortodôntico.",
  });
}

function resumirProfissional(profissional) {
  if (!profissional) return null;

  return { id: profissional.id, nome: profissional.nome };
}

function serializarTratamento(tratamento) {
  const proximoRetorno = tratamento.manutencoes
    ? calcularProximoRetorno(tratamento.manutencoes)
    : null;

  return {
    id: tratamento.id,
    pacienteId: tratamento.pacienteId,
    paciente: tratamento.paciente
      ? { id: tratamento.paciente.id, nome: tratamento.paciente.nome }
      : null,
    tipo: tratamento.tipo,
    dataInicio: tratamento.dataInicio,
    profissionalId: tratamento.profissionalId,
    profissional: resumirProfissional(tratamento.profissional),
    status: tratamento.status,
    previsaoAlta: tratamento.previsaoAlta,
    finalizadoEm: tratamento.finalizadoEm,
    motivoPausa: tratamento.motivoPausa,
    observacoes: tratamento.observacoes,
    totalManutencoes: tratamento._count?.manutencoes ?? 0,
    totalTrocasAlinhador: tratamento._count?.trocasAlinhador ?? 0,
    proximoRetorno: proximoRetorno ? proximoRetorno.toISOString() : null,
    createdAt: tratamento.createdAt,
    updatedAt: tratamento.updatedAt,
  };
}

function serializarManutencao(manutencao) {
  return {
    id: manutencao.id,
    tratamentoId: manutencao.tratamentoId,
    data: manutencao.data,
    procedimento: manutencao.procedimento,
    profissionalId: manutencao.profissionalId,
    profissional: resumirProfissional(manutencao.profissional),
    status: manutencao.status,
    observacoes: manutencao.observacoes,
    agendamentoId: manutencao.agendamentoId,
    createdAt: manutencao.createdAt,
    updatedAt: manutencao.updatedAt,
  };
}

function serializarTrocaAlinhador(troca) {
  return {
    id: troca.id,
    tratamentoId: troca.tratamentoId,
    numero: troca.numero,
    dataTroca: troca.dataTroca,
    observacoes: troca.observacoes,
    createdAt: troca.createdAt,
    updatedAt: troca.updatedAt,
  };
}

function serializarAgendamento(agendamento) {
  return {
    id: agendamento.id,
    pacienteId: agendamento.pacienteId,
    profissionalId: agendamento.profissionalId,
    titulo: agendamento.titulo,
    procedimento: agendamento.procedimento,
    tipo: agendamento.tipo,
    status: agendamento.status,
    areaSistema: agendamento.areaSistema,
    inicio: agendamento.inicio,
    fim: agendamento.fim,
    observacoes: agendamento.observacoes,
    createdAt: agendamento.createdAt,
    updatedAt: agendamento.updatedAt,
  };
}

const incluirProfissional = {
  select: { id: true, nome: true },
};

// Função, não constante: o `gte: new Date()` precisa ser o agora de
// cada requisição. Como constante de módulo, ele congelava na subida
// do servidor; com o tempo o take:1 trazia uma manutenção já passada
// e o cabeçalho/lista mostravam "Nenhum retorno agendado" mesmo com
// retorno futuro marcado.
function incluirTratamentoLista() {
  return {
    paciente: { select: { id: true, nome: true } },
    profissional: incluirProfissional,
    _count: { select: { manutencoes: true, trocasAlinhador: true } },
    // Só a próxima manutenção de hoje em diante importa para o
    // próximo retorno (data pura: a do dia não some após as 09:00).
    manutencoes: {
      where: {
        status: "AGENDADA",
        data: { gte: new Date(`${dataPuraBrasilia()}T00:00:00.000Z`) },
      },
      orderBy: { data: "asc" },
      take: 1,
      select: { data: true, status: true },
    },
  };
}

const incluirTratamentoDetalhe = {
  paciente: { select: { id: true, nome: true } },
  profissional: incluirProfissional,
  _count: { select: { manutencoes: true, trocasAlinhador: true } },
  manutencoes: {
    include: { profissional: incluirProfissional },
    orderBy: { data: "desc" },
  },
  trocasAlinhador: { orderBy: { numero: "desc" } },
};

const incluirManutencao = {
  profissional: incluirProfissional,
};

async function buscarTratamentoOu404(id) {
  const tratamento = await prisma.tratamentoOrtodontico.findUnique({
    where: { id },
  });

  if (!tratamento) {
    throw criarErro("Tratamento ortodôntico não encontrado.", 404);
  }

  return tratamento;
}

async function verificarProfissional(profissionalId) {
  if (!profissionalId) return;
  // Ortodontia é Odontologia: profissional ativo, de atendimento e
  // com ODONTOLOGIA em areasPermitidas (varredura 5).
  try {
    await validarProfissionalDaArea(prisma, profissionalId, "ODONTOLOGIA");
  } catch (erro) {
    throw criarErro(erro.message, erro.statusCode || 422);
  }
}

// GET /ortodontia?pacienteId=&status=&tipo=&busca=&profissionalId=
export async function listarTratamentos(request, response) {
  try {
    const where = {};

    if (request.query.pacienteId) {
      where.pacienteId = String(request.query.pacienteId);
    }

    if (request.query.profissionalId) {
      where.profissionalId = String(request.query.profissionalId);
    }

    if (request.query.status) {
      const status = String(request.query.status).trim().toUpperCase();

      if (!STATUS_TRATAMENTO_ORTODONTICO.includes(status)) {
        throw criarErro(
          `Status inválido. Utilize ${STATUS_TRATAMENTO_ORTODONTICO.join(", ")}.`,
        );
      }

      where.status = status;
    }

    if (request.query.tipo) {
      const tipo = String(request.query.tipo).trim().toUpperCase();

      if (!TIPOS_TRATAMENTO_ORTODONTICO.includes(tipo)) {
        throw criarErro(
          `Tipo de tratamento inválido. Utilize ${TIPOS_TRATAMENTO_ORTODONTICO.join(", ")}.`,
        );
      }

      where.tipo = tipo;
    }

    const tratamentosBrutos = await prisma.tratamentoOrtodontico.findMany({
      where,
      include: incluirTratamentoLista(),
      orderBy: { updatedAt: "desc" },
    });

    // Busca por paciente sem acento dos dois lados.
    const tratamentos = request.query.busca
      ? filtrarPorBuscaSemAcento(
          tratamentosBrutos,
          String(request.query.busca).trim(),
          [(tratamento) => tratamento.paciente?.nome],
        )
      : tratamentosBrutos;

    return response.json({
      tratamentos: tratamentos.map(serializarTratamento),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /ortodontia/:id
export async function buscarTratamento(request, response) {
  try {
    const tratamento = await prisma.tratamentoOrtodontico.findUnique({
      where: { id: request.params.id },
      include: incluirTratamentoDetalhe,
    });

    if (!tratamento) {
      throw criarErro("Tratamento ortodôntico não encontrado.", 404);
    }

    const { manutencoes, trocasAlinhador, ...resto } = tratamento;

    return response.json({
      tratamento: {
        ...serializarTratamento({ ...resto, manutencoes }),
        manutencoes: manutencoes.map(serializarManutencao),
        trocasAlinhador: trocasAlinhador.map(serializarTrocaAlinhador),
      },
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /ortodontia
export async function criarTratamento(request, response) {
  try {
    const dados = validarEntrada(esquemaCriarTratamento, request.body);

    const paciente = await prisma.paciente.findUnique({
      where: { id: dados.pacienteId },
      include: {
        areasAtendimento: { select: { areaSistema: true } },
      },
    });

    if (!paciente) {
      throw criarErro("Paciente não encontrado.", 404);
    }

    validarPacienteOdontologia(paciente);

    await verificarProfissional(dados.profissionalId);

    const existentes = await prisma.tratamentoOrtodontico.findMany({
      where: {
        pacienteId: paciente.id,
        status: { in: ["ATIVO", "PAUSADO"] },
      },
      select: { status: true },
    });

    validarPodeCriarTratamento(existentes);

    const tratamento = await prisma.tratamentoOrtodontico.create({
      data: {
        pacienteId: paciente.id,
        tipo: dados.tipo,
        dataInicio: normalizarData(
          dados.dataInicio,
          "Informe uma data de início válida.",
        ),
        profissionalId: dados.profissionalId || null,
        previsaoAlta: normalizarData(
          dados.previsaoAlta,
          "Informe uma previsão de alta válida.",
        ),
        observacoes: normalizarTexto(dados.observacoes),
      },
      include: incluirTratamentoLista(),
    });

    return response.status(201).json({
      tratamento: serializarTratamento(tratamento),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /ortodontia/:id
export async function atualizarTratamento(request, response) {
  try {
    const dados = validarEntrada(esquemaAtualizarTratamento, request.body);

    if (Object.keys(dados).length === 0) {
      throw criarErro("Nenhum campo para atualizar.");
    }

    const atual = await prisma.tratamentoOrtodontico.findUnique({
      where: { id: request.params.id },
      include: { _count: { select: { trocasAlinhador: true } } },
    });

    if (!atual) {
      throw criarErro("Tratamento ortodôntico não encontrado.", 404);
    }

    if (dados.profissionalId !== undefined) {
      await verificarProfissional(dados.profissionalId);
    }

    if (dados.tipo && dados.tipo !== atual.tipo) {
      validarTrocaTipo(
        atual.tipo,
        dados.tipo,
        atual._count?.trocasAlinhador ?? 0,
      );
    }

    const dadosAtualizacao = {};

    if (dados.tipo !== undefined) dadosAtualizacao.tipo = dados.tipo;
    if (dados.dataInicio !== undefined) {
      dadosAtualizacao.dataInicio = normalizarData(
        dados.dataInicio,
        "Informe uma data de início válida.",
      );
    }
    if (dados.profissionalId !== undefined) {
      dadosAtualizacao.profissionalId = dados.profissionalId || null;
    }
    if (dados.previsaoAlta !== undefined) {
      dadosAtualizacao.previsaoAlta = normalizarData(
        dados.previsaoAlta,
        "Informe uma previsão de alta válida.",
      );
    }
    if (dados.observacoes !== undefined) {
      dadosAtualizacao.observacoes = normalizarTexto(dados.observacoes);
    }
    if (dados.motivoPausa !== undefined) {
      dadosAtualizacao.motivoPausa = normalizarTexto(dados.motivoPausa);
    }

    if (dados.status !== undefined) {
      dadosAtualizacao.status = dados.status;

      const finalizadoEm = resolverFinalizadoEm(atual.status, dados.status);

      if (finalizadoEm !== undefined) {
        dadosAtualizacao.finalizadoEm = finalizadoEm;
      }
    }

    const tratamento = await prisma.tratamentoOrtodontico.update({
      where: { id: atual.id },
      data: dadosAtualizacao,
      include: incluirTratamentoLista(),
    });

    return response.json({
      tratamento: serializarTratamento(tratamento),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /ortodontia/:id
export async function excluirTratamento(request, response) {
  try {
    await buscarTratamentoOu404(request.params.id);

    await prisma.tratamentoOrtodontico.delete({
      where: { id: request.params.id },
    });

    return response.json({ ok: true });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /ortodontia/:id/manutencoes
export async function criarManutencao(request, response) {
  try {
    const dados = validarEntrada(esquemaCriarManutencao, request.body);

    const tratamento = await buscarTratamentoOu404(request.params.id);

    validarTratamentoNaoFinalizado(tratamento);

    await verificarProfissional(dados.profissionalId);

    if (dados.agendamentoId) {
      const agendamento = await prisma.agendamento.findUnique({
        where: { id: dados.agendamentoId },
        select: { id: true },
      });

      if (!agendamento) {
        throw criarErro("Agendamento não encontrado.", 404);
      }
    }

    const manutencao = await prisma.manutencaoOrtodontica.create({
      data: {
        tratamentoId: tratamento.id,
        data: normalizarData(
          dados.data,
          "Informe uma data válida para a manutenção.",
        ),
        procedimento: dados.procedimento.trim(),
        profissionalId: dados.profissionalId || null,
        status: dados.status || "AGENDADA",
        observacoes: normalizarTexto(dados.observacoes),
        agendamentoId: dados.agendamentoId || null,
      },
      include: incluirManutencao,
    });

    return response.status(201).json({
      manutencao: serializarManutencao(manutencao),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /ortodontia/:id/manutencoes/:manutencaoId
export async function atualizarManutencao(request, response) {
  try {
    const dados = validarEntrada(esquemaAtualizarManutencao, request.body);

    if (Object.keys(dados).length === 0) {
      throw criarErro("Nenhum campo para atualizar.");
    }

    await buscarTratamentoOu404(request.params.id);

    const manutencaoAtual = await prisma.manutencaoOrtodontica.findFirst({
      where: {
        id: request.params.manutencaoId,
        tratamentoId: request.params.id,
      },
    });

    if (!manutencaoAtual) {
      throw criarErro("Manutenção não encontrada.", 404);
    }

    if (dados.profissionalId !== undefined) {
      await verificarProfissional(dados.profissionalId);
    }

    const dadosAtualizacao = {};

    if (dados.data !== undefined) {
      dadosAtualizacao.data = normalizarData(
        dados.data,
        "Informe uma data válida para a manutenção.",
      );
    }
    if (dados.procedimento !== undefined) {
      dadosAtualizacao.procedimento = dados.procedimento.trim();
    }
    if (dados.profissionalId !== undefined) {
      dadosAtualizacao.profissionalId = dados.profissionalId || null;
    }
    if (dados.status !== undefined) {
      dadosAtualizacao.status = dados.status;
    }
    if (dados.observacoes !== undefined) {
      dadosAtualizacao.observacoes = normalizarTexto(dados.observacoes);
    }

    const manutencao = await prisma.manutencaoOrtodontica.update({
      where: { id: manutencaoAtual.id },
      data: dadosAtualizacao,
      include: incluirManutencao,
    });

    return response.json({
      manutencao: serializarManutencao(manutencao),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /ortodontia/:id/manutencoes/:manutencaoId
export async function excluirManutencao(request, response) {
  try {
    await buscarTratamentoOu404(request.params.id);

    const manutencao = await prisma.manutencaoOrtodontica.findFirst({
      where: {
        id: request.params.manutencaoId,
        tratamentoId: request.params.id,
      },
    });

    if (!manutencao) {
      throw criarErro("Manutenção não encontrada.", 404);
    }

    await prisma.manutencaoOrtodontica.delete({
      where: { id: manutencao.id },
    });

    return response.json({ ok: true });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /ortodontia/:id/alinhadores
export async function criarTrocaAlinhador(request, response) {
  try {
    const dados = validarEntrada(esquemaCriarTrocaAlinhador, request.body);

    const tratamento = await buscarTratamentoOu404(request.params.id);

    validarTrocaAlinhadorPermitida(tratamento.tipo);

    const duplicada = await prisma.trocaAlinhador.findUnique({
      where: {
        tratamentoId_numero: {
          tratamentoId: tratamento.id,
          numero: dados.numero,
        },
      },
    });

    if (duplicada) {
      throw criarErro(
        "Já existe uma troca registrada com esse número neste tratamento.",
      );
    }

    const troca = await prisma.trocaAlinhador.create({
      data: {
        tratamentoId: tratamento.id,
        numero: dados.numero,
        dataTroca: normalizarData(
          dados.dataTroca,
          "Informe uma data válida para a troca.",
        ),
        observacoes: normalizarTexto(dados.observacoes),
      },
    });

    return response.status(201).json({
      troca: serializarTrocaAlinhador(troca),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /ortodontia/:id/alinhadores/:trocaId
export async function excluirTrocaAlinhador(request, response) {
  try {
    await buscarTratamentoOu404(request.params.id);

    const troca = await prisma.trocaAlinhador.findFirst({
      where: {
        id: request.params.trocaId,
        tratamentoId: request.params.id,
      },
    });

    if (!troca) {
      throw criarErro("Troca de alinhador não encontrada.", 404);
    }

    await prisma.trocaAlinhador.delete({
      where: { id: troca.id },
    });

    return response.json({ ok: true });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /ortodontia/:id/retorno — cria o agendamento de retorno E a
// manutenção AGENDADA vinculada, na mesma transação.
export async function criarRetorno(request, response) {
  try {
    const dados = validarEntrada(esquemaCriarRetorno, request.body);

    const tratamento = await prisma.tratamentoOrtodontico.findUnique({
      where: { id: request.params.id },
      include: { paciente: { select: { id: true, nome: true } } },
    });

    if (!tratamento) {
      throw criarErro("Tratamento ortodôntico não encontrado.", 404);
    }

    validarTratamentoNaoFinalizado(tratamento);

    await verificarProfissional(dados.profissionalId);

    const { inicio, fim } = montarDadosRetorno({
      data: dados.data,
      duracaoMinutos: dados.duracaoMinutos,
      profissionalId: dados.profissionalId,
      observacoes: dados.observacoes,
    });

    const observacoes = normalizarTexto(dados.observacoes);

    // Retorno disputa a agenda como qualquer agendamento: conflito
    // gera a mesma mensagem clara com sugestões (horário colado ao
    // término de outro é permitido).
    await verificarDisponibilidadeAgendamento({
      inicio,
      fim,
      profissionalId: dados.profissionalId || null,
      sala: null,
      pacienteId: tratamento.pacienteId,
    });

    const resultado = await prisma.$transaction(async (transaction) => {
      const agendamento = await transaction.agendamento.create({
        data: {
          areaSistema: "ODONTOLOGIA",
          tipo: "MANUTENCAO",
          status: "AGENDADO",
          titulo: montarTituloRetorno(tratamento.paciente?.nome),
          inicio,
          fim,
          pacienteId: tratamento.pacienteId,
          profissionalId: dados.profissionalId || null,
          observacoes,
        },
      });

      const manutencao = await transaction.manutencaoOrtodontica.create({
        data: {
          tratamentoId: tratamento.id,
          data: inicio,
          procedimento: "Retorno ortodôntico",
          profissionalId: dados.profissionalId || null,
          status: "AGENDADA",
          observacoes,
          agendamentoId: agendamento.id,
        },
        include: incluirManutencao,
      });

      return { agendamento, manutencao };
    });

    return response.status(201).json({
      agendamento: serializarAgendamento(resultado.agendamento),
      manutencao: serializarManutencao(resultado.manutencao),
      // Cabeçalho atualiza sem depender de recarregar o detalhe.
      proximoRetorno: resultado.manutencao.data,
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}
