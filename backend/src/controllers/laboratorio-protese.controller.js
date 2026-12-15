// Controller do módulo Laboratório de Prótese (framework multi-clínica).
//
// Rotas em /api/laboratorio-protese (ver
// routes/laboratorio-protese.routes.js). A trava de área (só no ambiente
// de Odontologia) é aplicada pelo router; o bloqueio por módulo do tenant
// ("laboratorio-protese" desligado -> 403) é feito pelo middleware de
// módulo, pelo prefixo /laboratorio-protese; os perfis, pelo middleware
// de permissões.
//
// Validação de entrada com zod, como no ortodontia.controller.js. Erros
// no formato { erro: "mensagem em português" }.

import { z } from "zod";

import prisma from "../lib/prisma-multiarea.js";

import {
  STATUS_AGUARDANDO_LABORATORIO,
  STATUS_PEDIDO_PROTESE,
  TIPOS_TRABALHO_PROTESE,
  pedidoEstaAtrasado,
  resolverDatasTransicao,
  validarPacienteOdontologiaProtese,
  validarPedidoEditavel,
  validarTransicaoStatus,
} from "../services/laboratorio-protese.service.js";
import {
  resumirContaLaboratorio,
  sincronizarContaPagarPedidoProtese,
} from "../services/laboratorio-protese-financeiro.service.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import {
  converterDataCalendario,
  hojeSaoPauloISO,
} from "../utils/data-calendario.js";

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

const custoOpcional = z
  .number({ error: "O custo do laboratório precisa ser um número." })
  .min(0, "O custo do laboratório não pode ser negativo.")
  .nullable()
  .optional();

// Na criação o pedido nasce aguardando envio ou já enviado ao laboratório.
const STATUS_CRIACAO = ["AGUARDANDO_ENVIO", "ENVIADO"];

export const esquemaCriarPedido = z.object({
  pacienteId: z.string().trim().min(1, "Informe o paciente."),
  tipo: z.enum(TIPOS_TRABALHO_PROTESE, {
    error: `Tipo de trabalho inválido. Utilize ${TIPOS_TRABALHO_PROTESE.join(", ")}.`,
  }),
  descricao: textoOpcional,
  dentes: textoOpcional,
  laboratorio: z
    .string({ error: "Informe o laboratório." })
    .trim()
    .min(1, "Informe o laboratório."),
  profissionalId: profissionalIdOpcional,
  status: z
    .enum(STATUS_CRIACAO, {
      error: `Status inicial inválido. Utilize ${STATUS_CRIACAO.join(", ")}.`,
    })
    .optional(),
  dataEnvio: dataValida("Informe uma data de envio válida.")
    .nullable()
    .optional(),
  prazoEntrega: dataValida("Informe um prazo de entrega válido.")
    .nullable()
    .optional(),
  custoLaboratorio: custoOpcional,
  observacoes: textoOpcional,
});

export const esquemaAtualizarPedido = z.object({
  tipo: z
    .enum(TIPOS_TRABALHO_PROTESE, {
      error: `Tipo de trabalho inválido. Utilize ${TIPOS_TRABALHO_PROTESE.join(", ")}.`,
    })
    .optional(),
  descricao: textoOpcional,
  dentes: textoOpcional,
  laboratorio: z
    .string()
    .trim()
    .min(1, "Informe o laboratório.")
    .optional(),
  profissionalId: profissionalIdOpcional,
  status: z
    .enum(STATUS_PEDIDO_PROTESE, {
      error: `Status inválido. Utilize ${STATUS_PEDIDO_PROTESE.join(", ")}.`,
    })
    .optional(),
  dataEnvio: dataValida("Informe uma data de envio válida.")
    .nullable()
    .optional(),
  prazoEntrega: dataValida("Informe um prazo de entrega válido.")
    .nullable()
    .optional(),
  dataRecebimento: dataValida("Informe uma data de recebimento válida.")
    .nullable()
    .optional(),
  custoLaboratorio: custoOpcional,
  observacoes: textoOpcional,
  // Observação registrada no histórico quando o status muda.
  observacaoStatus: textoOpcional,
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

function normalizarData(valor) {
  if (valor === null || valor === undefined) return null;

  // Envio/prazo/recebimento são datas puras: meio-dia UTC, sem -1 dia.
  return converterDataCalendario(valor);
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
    erro:
      error.message ||
      "Não foi possível concluir a operação do laboratório de prótese.",
  });
}

function resumirProfissional(profissional) {
  if (!profissional) return null;

  return { id: profissional.id, nome: profissional.nome };
}

function serializarPedido(pedido) {
  return {
    id: pedido.id,
    pacienteId: pedido.pacienteId,
    paciente: pedido.paciente
      ? { id: pedido.paciente.id, nome: pedido.paciente.nome }
      : null,
    tipo: pedido.tipo,
    descricao: pedido.descricao,
    dentes: pedido.dentes,
    laboratorio: pedido.laboratorio,
    profissionalId: pedido.profissionalId,
    profissional: resumirProfissional(pedido.profissional),
    status: pedido.status,
    dataEnvio: pedido.dataEnvio,
    prazoEntrega: pedido.prazoEntrega,
    dataRecebimento: pedido.dataRecebimento,
    dataInstalacao: pedido.dataInstalacao,
    custoLaboratorio:
      pedido.custoLaboratorio === null || pedido.custoLaboratorio === undefined
        ? null
        : Number(pedido.custoLaboratorio),
    observacoes: pedido.observacoes,
    // Conta a pagar gerada pelo custo do laboratório (null sem custo).
    contaPagar: resumirContaLaboratorio(
      pedido.contaPagar || null,
      pedido.contaPagarPreservada,
    ),
    atrasado: pedidoEstaAtrasado(pedido),
    createdAt: pedido.createdAt,
    updatedAt: pedido.updatedAt,
  };
}

function serializarHistorico(registro) {
  return {
    id: registro.id,
    pedidoId: registro.pedidoId,
    statusAnterior: registro.statusAnterior,
    statusNovo: registro.statusNovo,
    observacoes: registro.observacoes,
    usuarioId: registro.usuarioId,
    usuario: resumirProfissional(registro.usuario),
    createdAt: registro.createdAt,
  };
}

const incluirProfissional = {
  select: { id: true, nome: true },
};

const incluirPedido = {
  paciente: { select: { id: true, nome: true } },
  profissional: incluirProfissional,
  contaPagar: {
    include: {
      parcelas: { orderBy: { numero: "asc" } },
      pagamentos: { select: { id: true } },
    },
  },
};

const incluirPedidoDetalhe = {
  ...incluirPedido,
  historico: {
    include: { usuario: incluirProfissional },
    orderBy: { createdAt: "asc" },
  },
};

async function verificarProfissional(profissionalId) {
  if (!profissionalId) return;

  const profissional = await prisma.usuario.findUnique({
    where: { id: profissionalId },
    select: { id: true },
  });

  if (!profissional) {
    throw criarErro("Profissional não encontrado.", 404);
  }
}

// Contadores globais (sem os filtros da lista): total, atrasados e por
// status — alimentam os cartões do topo da página.
async function calcularContadores() {
  // Prazo é data pura (novo: meio-dia UTC; legado: meia-noite UTC):
  // atrasado é dia anterior a hoje em São Paulo. O limite é a
  // meia-noite UTC do dia de hoje em SP — ontem (meia-noite ou
  // meio-dia) entra; hoje (qualquer gravação) não entra.
  const [ano, mes, dia] = hojeSaoPauloISO().split("-").map(Number);
  const inicioHoje = new Date(Date.UTC(ano, mes - 1, dia));

  const [porStatusBruto, atrasados, total] = await Promise.all([
    prisma.pedidoProtese.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.pedidoProtese.count({
      where: {
        status: { in: STATUS_AGUARDANDO_LABORATORIO },
        prazoEntrega: { lt: inicioHoje },
      },
    }),
    prisma.pedidoProtese.count(),
  ]);

  const porStatus = Object.fromEntries(
    STATUS_PEDIDO_PROTESE.map((status) => [status, 0]),
  );

  for (const linha of porStatusBruto) {
    porStatus[linha.status] = linha._count._all;
  }

  const aguardando = STATUS_AGUARDANDO_LABORATORIO.reduce(
    (soma, status) => soma + (porStatus[status] || 0),
    0,
  );
  return {
    total,
    atrasados,
    aguardando,
    aguardandoEnvio: porStatus.AGUARDANDO_ENVIO || 0,
    porStatus,
    definicaoAguardando:
      "Aguardando laboratório = aguardando envio + enviado + em produção + refeito.",
  };
}

// GET /laboratorio-protese?pacienteId=&status=&tipo=&laboratorio=&busca=
//     &profissionalId=&periodoInicio=&periodoFim=&atrasados=1
// O período filtra pelo prazo de entrega prometido. Ordenação: prazo mais
// próximo primeiro (sem prazo por último).
export async function listarPedidos(request, response) {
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

      if (!STATUS_PEDIDO_PROTESE.includes(status)) {
        throw criarErro(
          `Status inválido. Utilize ${STATUS_PEDIDO_PROTESE.join(", ")}.`,
        );
      }

      where.status = status;
    }

    if (request.query.tipo) {
      const tipo = String(request.query.tipo).trim().toUpperCase();

      if (!TIPOS_TRABALHO_PROTESE.includes(tipo)) {
        throw criarErro(
          `Tipo de trabalho inválido. Utilize ${TIPOS_TRABALHO_PROTESE.join(", ")}.`,
        );
      }

      where.tipo = tipo;
    }

    // Filtro de laboratório sem acento em memória (varredura 10).

    // Busca por paciente sem acento dos dois lados filtra em memória
    // abaixo (nome completo em qualquer ordem).

    const prazo = {};

    if (request.query.periodoInicio) {
      try {
        prazo.gte = converterDataCalendario(String(request.query.periodoInicio));
      } catch {
        throw criarErro("Período inicial inválido.");
      }
    }

    if (request.query.periodoFim) {
      try {
        // Inclui o dia inteiro do fim do período (data pura ao
        // meio-dia UTC; legado à meia-noite também entra).
        const fim = converterDataCalendario(String(request.query.periodoFim));
        fim.setUTCHours(23, 59, 59, 999);
        prazo.lte = fim;
      } catch {
        throw criarErro("Período final inválido.");
      }
    }

    if (Object.keys(prazo).length > 0) {
      where.prazoEntrega = prazo;
    }

    if (String(request.query.atrasados || "") === "1") {
      const [ano, mes, dia] = hojeSaoPauloISO().split("-").map(Number);
      const inicioHoje = new Date(Date.UTC(ano, mes - 1, dia));

      where.status = where.status || { in: STATUS_AGUARDANDO_LABORATORIO };
      where.prazoEntrega = { ...(where.prazoEntrega || {}), lt: inicioHoje };
    }

    let [pedidos, contadores] = await Promise.all([
      prisma.pedidoProtese.findMany({
        where,
        include: incluirPedido,
        orderBy: [
          { prazoEntrega: { sort: "asc", nulls: "last" } },
          { createdAt: "desc" },
        ],
      }),
      calcularContadores(),
    ]);

    // Filtro de laboratório também sem acento, antes da busca geral.
    pedidos = filtrarPorBuscaSemAcento(
      pedidos, request.query.laboratorio, ["laboratorio"],
    );
    const pedidosFiltrados = filtrarPorBuscaSemAcento(pedidos, request.query.busca, [
      (pedido) => pedido.paciente?.nome, "laboratorio", "descricao",
    ]);

    return response.json({
      pedidos: pedidosFiltrados.map(serializarPedido),
      contadores,
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /laboratorio-protese/laboratorios — nomes já usados, para as
// sugestões do campo laboratório (texto livre, sem cadastro próprio).
export async function listarLaboratorios(request, response) {
  try {
    const linhas = await prisma.pedidoProtese.findMany({
      distinct: ["laboratorio"],
      select: { laboratorio: true },
      orderBy: { laboratorio: "asc" },
    });

    return response.json({
      laboratorios: linhas.map((linha) => linha.laboratorio),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /laboratorio-protese/:id
export async function buscarPedido(request, response) {
  try {
    const pedido = await prisma.pedidoProtese.findUnique({
      where: { id: request.params.id },
      include: incluirPedidoDetalhe,
    });

    if (!pedido) {
      throw criarErro("Pedido de prótese não encontrado.", 404);
    }

    const { historico, ...resto } = pedido;

    return response.json({
      pedido: {
        ...serializarPedido(resto),
        historico: historico.map(serializarHistorico),
      },
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /laboratorio-protese
export async function criarPedido(request, response) {
  try {
    const dados = validarEntrada(esquemaCriarPedido, request.body);

    const paciente = await prisma.paciente.findUnique({
      where: { id: dados.pacienteId },
      include: {
        areasAtendimento: { select: { areaSistema: true } },
      },
    });

    if (!paciente) {
      throw criarErro("Paciente não encontrado.", 404);
    }

    validarPacienteOdontologiaProtese(paciente);

    await verificarProfissional(dados.profissionalId);

    const status = dados.status || "AGUARDANDO_ENVIO";
    const dataEnvio =
      normalizarData(dados.dataEnvio) ||
      (status === "ENVIADO" ? new Date() : null);

    const pedido = await prisma.$transaction(async (transaction) => {
      const criado = await transaction.pedidoProtese.create({
        data: {
          pacienteId: paciente.id,
          tipo: dados.tipo,
          descricao: normalizarTexto(dados.descricao),
          dentes: normalizarTexto(dados.dentes),
          laboratorio: dados.laboratorio.trim(),
          profissionalId: dados.profissionalId || null,
          status,
          dataEnvio,
          prazoEntrega: normalizarData(dados.prazoEntrega),
          custoLaboratorio: dados.custoLaboratorio ?? null,
          observacoes: normalizarTexto(dados.observacoes),
        },
        include: incluirPedido,
      });

      await transaction.historicoStatusPedidoProtese.create({
        data: {
          pedidoId: criado.id,
          statusAnterior: null,
          statusNovo: status,
          usuarioId: request.usuario?.id || null,
        },
      });

      const { conta, preservada } =
        await sincronizarContaPagarPedidoProtese(transaction, criado);
      criado.contaPagar = conta;
      criado.contaPagarPreservada = preservada;

      return criado;
    });

    return response.status(201).json({
      pedido: serializarPedido(pedido),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// PATCH /laboratorio-protese/:id — edição de campos e/ou mudança de
// status (transição validada; mudança gera registro no histórico).
export async function atualizarPedido(request, response) {
  try {
    const dados = validarEntrada(esquemaAtualizarPedido, request.body);

    if (Object.keys(dados).length === 0) {
      throw criarErro("Nenhum campo para atualizar.");
    }

    const atual = await prisma.pedidoProtese.findUnique({
      where: { id: request.params.id },
    });

    if (!atual) {
      throw criarErro("Pedido de prótese não encontrado.", 404);
    }

    const mudouStatus =
      dados.status !== undefined && dados.status !== atual.status;

    if (mudouStatus) {
      validarTransicaoStatus(atual.status, dados.status);
    }

    // Editar campos de pedido cancelado/instalado é proibido; a única
    // alteração permitida nesses status é a transição válida (ex.:
    // INSTALADO -> REFEITO), sem outros campos junto.
    const camposEditados = Object.keys(dados).filter(
      (campo) => campo !== "status" && campo !== "observacaoStatus",
    );

    if (camposEditados.length > 0) {
      validarPedidoEditavel(atual);
    } else if (!mudouStatus) {
      validarPedidoEditavel(atual);
    }

    if (dados.profissionalId !== undefined) {
      await verificarProfissional(dados.profissionalId);
    }

    const dadosAtualizacao = {};

    if (dados.tipo !== undefined) dadosAtualizacao.tipo = dados.tipo;
    if (dados.descricao !== undefined) {
      dadosAtualizacao.descricao = normalizarTexto(dados.descricao);
    }
    if (dados.dentes !== undefined) {
      dadosAtualizacao.dentes = normalizarTexto(dados.dentes);
    }
    if (dados.laboratorio !== undefined) {
      dadosAtualizacao.laboratorio = dados.laboratorio.trim();
    }
    if (dados.profissionalId !== undefined) {
      dadosAtualizacao.profissionalId = dados.profissionalId || null;
    }
    if (dados.dataEnvio !== undefined) {
      dadosAtualizacao.dataEnvio = normalizarData(dados.dataEnvio);
    }
    if (dados.prazoEntrega !== undefined) {
      dadosAtualizacao.prazoEntrega = normalizarData(dados.prazoEntrega);
    }
    if (dados.dataRecebimento !== undefined) {
      dadosAtualizacao.dataRecebimento = normalizarData(
        dados.dataRecebimento,
      );
    }
    if (dados.custoLaboratorio !== undefined) {
      dadosAtualizacao.custoLaboratorio = dados.custoLaboratorio;
    }
    if (dados.observacoes !== undefined) {
      dadosAtualizacao.observacoes = normalizarTexto(dados.observacoes);
    }

    if (mudouStatus) {
      dadosAtualizacao.status = dados.status;

      // Datas automáticas da transição — uma data informada explicitamente
      // no mesmo PATCH tem prioridade sobre a automática.
      const datasAutomaticas = resolverDatasTransicao(atual, dados.status);

      for (const [campo, valor] of Object.entries(datasAutomaticas)) {
        if (dadosAtualizacao[campo] === undefined) {
          dadosAtualizacao[campo] = valor;
        }
      }
    }

    const pedido = await prisma.$transaction(async (transaction) => {
      const atualizado = await transaction.pedidoProtese.update({
        where: { id: atual.id },
        data: dadosAtualizacao,
        include: incluirPedido,
      });

      if (mudouStatus) {
        await transaction.historicoStatusPedidoProtese.create({
          data: {
            pedidoId: atual.id,
            statusAnterior: atual.status,
            statusNovo: dados.status,
            observacoes: normalizarTexto(dados.observacaoStatus),
            usuarioId: request.usuario?.id || null,
          },
        });
      }

      // Custo/status/datas podem ter mudado: a conta a pagar acompanha
      // (gera, atualiza ou remove; conta baixada é preservada).
      const { conta, preservada } =
        await sincronizarContaPagarPedidoProtese(transaction, atualizado);
      atualizado.contaPagar = conta;
      atualizado.contaPagarPreservada = preservada;

      return atualizado;
    });

    return response.json({
      pedido: serializarPedido(pedido),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /laboratorio-protese/:id (só ADMIN, pelo middleware de permissões)
export async function excluirPedido(request, response) {
  try {
    const atual = await prisma.pedidoProtese.findUnique({
      where: { id: request.params.id },
      select: { id: true },
    });

    if (!atual) {
      throw criarErro("Pedido de prótese não encontrado.", 404);
    }

    await prisma.$transaction(async (transaction) => {
      const completo = await transaction.pedidoProtese.findUnique({
        where: { id: atual.id },
        include: { paciente: { select: { id: true, nome: true } } },
      });
      // Custo zerado na sincronização remove a conta sem baixa; conta
      // baixada é preservada e o vínculo vira null na exclusão.
      await sincronizarContaPagarPedidoProtese(transaction, {
        ...completo,
        custoLaboratorio: null,
        status: "CANCELADO",
      });
      await transaction.pedidoProtese.delete({ where: { id: atual.id } });
    });

    return response.json({ ok: true });
  } catch (error) {
    return tratarErro(error, response);
  }
}
