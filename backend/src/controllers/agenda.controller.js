import {
  Prisma,
} from "@prisma/client";

import prisma from "../lib/prisma.js";
import prismaMultiarea from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  bloqueioDeOutraArea,
  comSeloEscopoArea,
  escopoVisivelNaArea,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
  whereEscopoArea,
} from "../lib/escopo-area.js";
import {
  SELECAO_PROFISSIONAL_SELETOR,
  comFlagsProfissional,
  profissionalAtendeArea,
  validarProfissionalDaArea,
  whereProfissionaisDaArea,
} from "../lib/profissionais-area.js";

// Bloqueio com área definida só aparece/conflita naquela área;
// "Ambas" (null: clínica toda, férias de profissional das duas
// áreas) vale nos dois ambientes.
function andEscopoBloqueio() {
  const escopo = whereEscopoArea(obterAreaAtivaContexto());
  return escopo.OR ? { AND: [escopo] } : {};
}
import {
  formatarDataHoraSaoPaulo,
  formatarHoraSaoPaulo,
  rotuloArea,
} from "../utils/data-calendario.js";
import {
  EXPLICACAO_HORARIO_COLADO,
  sugerirHorariosLivres,
} from "../services/agenda-conflito.service.js";

const tiposPermitidos =
  new Set([
    "AVALIACAO",
    "PROCEDIMENTO",
    "RETORNO",
    "CONSULTA",
    "MANUTENCAO",
    "OUTRO",
  ]);

const statusPermitidos =
  new Set([
    "AGENDADO",
    "CONFIRMADO",
    "EM_ATENDIMENTO",
    "ATENDIDO",
    "FALTOU",
    "CANCELADO",
  ]);

const origensPermitidas =
  new Set([
    "MANUAL",
    "WHATSAPP",
    "TELEFONE",
    "INSTAGRAM",
    "SITE",
    "GOOGLE_CALENDAR",
    "OUTRO",
  ]);

const statusQueOcupamAgenda = [
  "AGENDADO",
  "CONFIRMADO",
  "EM_ATENDIMENTO",
  "ATENDIDO",
];

const includeAgendamento = {
  paciente: {
    select: {
      id: true,
      nome: true,
      cpf: true,
      telefone: true,
      whatsapp: true,
      email: true,
    },
  },

  profissional: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
    },
  },

  procedimentoCadastro: {
    select: {
      id: true,
      nome: true,
      valorPadrao: true,
      duracaoMinutos: true,
      areaSistema: true,
    },
  },
};

const includeBloqueio = {
  profissional: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
      // Varredura 9: sem profissao/areasPermitidas a tela não tinha
      // como filtrar o bloqueio legado do profissional da outra área.
      profissao: true,
      areasPermitidas: true,
      acessoSistema: true,
    },
  },
};

// Primeiro bloqueio conflitante DESTA área: legado Ambas de título/
// profissional da outra área não conflita aqui (varredura 9).
async function buscarBloqueioConflitante(whereBloqueio) {
  const candidatos = await prisma.bloqueioAgenda.findMany({
    where: whereBloqueio,
    include: includeBloqueio,
    orderBy: { inicio: "asc" },
  });
  return (
    candidatos.find(
      (bloqueio) => !bloqueioDeOutraArea(bloqueio, obterAreaAtivaContexto()),
    ) || null
  );
}

function criarErroValidacao(
  mensagem,
  statusCode = 400,
  codigo = null,
  detalhes = null,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;
  error.codigo = codigo;
  error.detalhes = detalhes;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty.call(
      objeto,
      propriedade,
    );
}

function textoOuNull(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(valor).trim();

  return texto || null;
}

function converterData(
  valor,
  nomeCampo,
  valorPadrao = null,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} inválido.`,
    );
  }

  return data;
}

function converterBooleano(
  valor,
  valorPadrao = false,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const texto =
    String(valor)
      .trim()
      .toLowerCase();

  if (
    texto === "true" ||
    texto === "1" ||
    texto === "sim"
  ) {
    return true;
  }

  if (
    texto === "false" ||
    texto === "0" ||
    texto === "nao" ||
    texto === "não"
  ) {
    return false;
  }

  throw criarErroValidacao(
    "Valor booleano inválido.",
  );
}

function normalizarEnum(
  valor,
  permitidos,
  nomeCampo,
  valorPadrao,
) {
  const valorNormalizado =
    String(
      valor ||
      valorPadrao,
    )
      .trim()
      .toUpperCase();

  if (
    !permitidos.has(
      valorNormalizado,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} inválido.`,
    );
  }

  return valorNormalizado;
}

function normalizarCor(
  valor,
  valorPadrao,
) {
  const cor =
    textoOuNull(
      valor,
    ) ||
    valorPadrao;

  if (
    !/^#[0-9A-Fa-f]{6}$/.test(
      cor,
    )
  ) {
    throw criarErroValidacao(
      "A cor deve estar no formato hexadecimal, como #B38B49.",
    );
  }

  return cor.toUpperCase();
}

function validarIntervalo(
  inicio,
  fim,
  nomeRegistro,
) {
  if (
    !(inicio instanceof Date) ||
    !(fim instanceof Date)
  ) {
    throw criarErroValidacao(
      `Informe o início e o fim do ${nomeRegistro}.`,
    );
  }

  if (
    fim <= inicio
  ) {
    throw criarErroValidacao(
      `O horário final do ${nomeRegistro} deve ser posterior ao horário inicial.`,
    );
  }

  const duracaoMinutos =
    (
      fim.getTime() -
      inicio.getTime()
    ) /
    60000;

  if (
    nomeRegistro ===
      "agendamento" &&
    duracaoMinutos <
      5
  ) {
    throw criarErroValidacao(
      "O agendamento deve possuir duração mínima de 5 minutos.",
    );
  }

  if (
    nomeRegistro ===
      "agendamento" &&
    duracaoMinutos >
      720
  ) {
    throw criarErroValidacao(
      "O agendamento não pode possuir duração superior a 12 horas.",
    );
  }
}

function prepararDadosStatus(
  status,
  motivoCancelamento,
  registroAtual = null,
) {
  const dados = {
    status,
  };

  const agora =
    new Date();

  if (
    status ===
    "CONFIRMADO"
  ) {
    dados.confirmadoEm =
      registroAtual
        ?.confirmadoEm ||
      agora;

    dados.canceladoEm =
      null;

    dados.motivoCancelamento =
      null;
  }

  if (
    status ===
    "EM_ATENDIMENTO"
  ) {
    dados.canceladoEm =
      null;

    dados.motivoCancelamento =
      null;
  }

  if (
    status ===
    "ATENDIDO"
  ) {
    dados.atendidoEm =
      registroAtual
        ?.atendidoEm ||
      agora;

    dados.canceladoEm =
      null;

    dados.motivoCancelamento =
      null;
  }

  if (
    status ===
    "CANCELADO"
  ) {
    const motivo =
      textoOuNull(
        motivoCancelamento,
      );

    if (!motivo) {
      throw criarErroValidacao(
        "Informe o motivo do cancelamento.",
      );
    }

    dados.canceladoEm =
      agora;

    dados.motivoCancelamento =
      motivo;
  }

  if (
    status ===
      "AGENDADO" ||
    status ===
      "FALTOU"
  ) {
    dados.canceladoEm =
      null;

    dados.motivoCancelamento =
      null;
  }

  return dados;
}

async function validarPaciente(
  pacienteId,
) {
  const areaSistema = obterAreaAtivaContexto();
  const paciente =
    await prisma.paciente.findFirst({
      where: {
        id: pacienteId,
        // Paciente só agenda na área em que tem vínculo (PacienteArea);
        // compartilhado agenda nas duas, explicado no cadastro.
        ...(areaSistema
          ? { areasAtendimento: { some: { areaSistema } } }
          : {}),
      },
      select: {
        id: true,
        responsavelAtendimento: {
          select: {
            id: true, nome: true, perfil: true, profissao: true,
            ativo: true, areasPermitidas: true,
          },
        },
      },
    });

  if (!paciente) {
    throw criarErroValidacao(
      "Paciente não encontrado neste ambiente.",
      404,
      "PACIENTE_FORA_DA_AREA",
    );
  }
  return paciente;
}

async function validarProfissional(
  profissionalId,
) {
  if (!profissionalId) {
    return null;
  }
  try {
    return await validarProfissionalDaArea(
      prisma,
      profissionalId,
      obterAreaAtivaContexto(),
    );
  } catch (erro) {
    throw criarErroValidacao(erro.message, erro.statusCode || 422, erro.codigo);
  }
}

// Sala/equipamento da área (varredura 5): `sala` do agendamento é
// texto; se o texto casa com uma sala cadastrada, ela precisa ser da
// área ativa/Ambas, ativa e permitir agendamento. Texto livre sem
// cadastro continua aceito (legado), mas sala de outra área não
// entra disfarçada de texto. Equipamento idem quando informado.
async function validarSalaEquipamentoAgendamento(body, dados) {
  const areaSistema = obterAreaAtivaContexto();
  if (dados.sala) {
    const salas = await prisma.salaAtendimento.findMany({
      where: { deletedAt: null },
      select: {
        id: true, nome: true, codigo: true, ativo: true,
        permiteAgendamento: true, areaSistema: true,
      },
    });
    const alvo = String(dados.sala).trim().toLowerCase();
    const sala = salas.find(
      (item) =>
        item.nome.trim().toLowerCase() === alvo ||
        (item.codigo && item.codigo.trim().toLowerCase() === alvo),
    );
    if (sala) {
      if (
        !escopoVisivelNaArea(sala.areaSistema, areaSistema) ||
        registroLegadoDeOutraArea(sala, areaSistema)
      ) {
        throw criarErroValidacao(
          "A sala selecionada pertence à outra área.",
          422,
          "SALA_OUTRA_AREA",
        );
      }
      if (!sala.ativo || !sala.permiteAgendamento) {
        throw criarErroValidacao(
          "A sala selecionada está inativa ou não permite agendamento.",
          422,
          "SALA_INDISPONIVEL",
        );
      }
      dados.sala = sala.nome;
    }
  }
  const equipamentoId = textoOuNull(body?.equipamentoId);
  const equipamentoNome = textoOuNull(body?.equipamento);
  if (equipamentoId || equipamentoNome) {
    const equipamento = await prisma.equipamento.findFirst({
      where: {
        deletedAt: null,
        ...(equipamentoId
          ? { id: equipamentoId }
          : { nome: { equals: equipamentoNome, mode: "insensitive" } }),
      },
      select: { id: true, nome: true, ativo: true, areaSistema: true, statusEquipamento: true },
    });
    if (!equipamento) {
      throw criarErroValidacao("Equipamento não encontrado.", 422, "EQUIPAMENTO_INVALIDO");
    }
    if (
      !escopoVisivelNaArea(equipamento.areaSistema, areaSistema) ||
      registroLegadoDeOutraArea(equipamento, areaSistema)
    ) {
      throw criarErroValidacao(
        "O equipamento selecionado pertence à outra área.",
        422,
        "EQUIPAMENTO_OUTRA_AREA",
      );
    }
    if (!equipamento.ativo) {
      throw criarErroValidacao("O equipamento selecionado está inativo.", 422, "EQUIPAMENTO_INATIVO");
    }
    // Sem coluna de equipamento no agendamento (schema pendente), o
    // vínculo validado é devolvido no payload, não gravado às cegas.
    dados.equipamentoValidado = comSeloEscopoArea(equipamento, areaSistema);
  }
  return dados;
}

// Escopo do bloqueio novo sem escolha explícita (varredura 5):
// nasce na área ativa. Ambas só com escolha explícita (AMBAS) —
// férias nas duas áreas é decisão consciente, não padrão silencioso.
function escopoBloqueioNovo() {
  return obterAreaAtivaContexto();
}

// No conflito, busca os ocupados dos próximos dias (mesmos filtros
// que disputam o horário) e monta sugestões livres + a explicação da
// regra do horário colado, para a mensagem ser acionável nos dois
// ambientes (web e agenda PWA usam este mesmo backend).
async function montarSugestoesConflito({ inicio, fim, whereAgendamento, whereBloqueio }) {
  try {
    // Sem o recorte inicio/fim do candidato: as sugestões precisam
    // enxergar TODOS os ocupados da janela, não só quem já conflita.
    const { inicio: _iA, fim: _fA, ...filtroAgendamento } = whereAgendamento;
    const { inicio: _iB, fim: _fB, ...filtroBloqueio } = whereBloqueio;
    const janelaInicio = new Date(inicio.getTime() - 24 * 3600000);
    const janelaFim = new Date(inicio.getTime() + 8 * 24 * 3600000);
    const [agendamentos, bloqueios] = await Promise.all([
      prisma.agendamento.findMany({
        where: {
          ...filtroAgendamento,
          inicio: { lt: janelaFim },
          fim: { gt: janelaInicio },
        },
        select: { inicio: true, fim: true },
      }),
      prisma.bloqueioAgenda.findMany({
        where: {
          ...filtroBloqueio,
          inicio: { lt: janelaFim },
          fim: { gt: janelaInicio },
        },
        select: {
          inicio: true,
          fim: true,
          titulo: true,
          areaSistema: true,
          profissional: { select: { areasPermitidas: true } },
        },
      }),
    ]);
    const sugestoes = sugerirHorariosLivres({
      inicio,
      fim,
      ocupados: [
        ...agendamentos,
        ...bloqueios.filter(
          (bloqueio) =>
            !bloqueioDeOutraArea(bloqueio, obterAreaAtivaContexto()),
        ),
      ],
    }).map((sugestao) => ({
      inicio: sugestao.inicio,
      fim: sugestao.fim,
      inicioLocal: formatarDataHoraSaoPaulo(sugestao.inicio),
      fimLocal: formatarHoraSaoPaulo(sugestao.fim),
    }));
    const texto = sugestoes.length
      ? ` Horários livres próximos (horário de Brasília): ${sugestoes
          .map((sugestao) => `${sugestao.inicioLocal} às ${sugestao.fimLocal}`)
          .join("; ")}.`
      : "";
    return { sugestoes, texto: `${texto} ${EXPLICACAO_HORARIO_COLADO}` };
  } catch {
    return { sugestoes: [], texto: ` ${EXPLICACAO_HORARIO_COLADO}` };
  }
}

export async function verificarDisponibilidadeAgendamento({
  inicio,
  fim,
  profissionalId,
  sala,
  pacienteId = null,
  ignorarAgendamentoId = null,
}) {
  const filtrosConflito = [];

  if (
    profissionalId
  ) {
    filtrosConflito.push({
      profissionalId,
    });
    // Agendamento sem profissional definido ocupa a clínica naquele
    // horário: não pode ser atravessado em silêncio por outro.
    filtrosConflito.push({
      profissionalId: null,
    });
  }

  if (pacienteId) {
    filtrosConflito.push({
      pacienteId,
    });
  }

  if (
    sala
  ) {
    filtrosConflito.push({
      sala,
    });
  }

  const whereAgendamento = {
    status: {
      in:
        statusQueOcupamAgenda,
    },

    inicio: {
      lt:
        fim,
    },

    fim: {
      gt:
        inicio,
    },
  };

  if (
    ignorarAgendamentoId
  ) {
    whereAgendamento.id = {
      not:
        ignorarAgendamentoId,
    };
  }

  if (
    filtrosConflito.length >
    0
  ) {
    whereAgendamento.OR =
      filtrosConflito;
  }

  const whereBloqueio = {
    ...andEscopoBloqueio(),

    inicio: {
      lt:
        fim,
    },

    fim: {
      gt:
        inicio,
    },
  };

  // Bloqueio que disputa o horário: geral (sem profissional) ou do
  // profissional escolhido. Bloqueio de OUTRO profissional não
  // bloqueia nem entra nos horários livres (varredura 7); sem
  // profissional escolhido, só o bloqueio geral conflita.
  whereBloqueio.OR = profissionalId
    ? [{ profissionalId: null }, { profissionalId }]
    : [{ profissionalId: null }];

  const [
    agendamentoConflitante,
    bloqueioConflitante,
  ] =
    await Promise.all([
      prisma.agendamento.findFirst({
        where:
          whereAgendamento,

        include: {
          paciente: {
            select: {
              nome: true,
            },
          },

          profissional: {
            select: {
              nome: true,
            },
          },
        },

        orderBy: {
          inicio:
            "asc",
        },
      }),

      buscarBloqueioConflitante(whereBloqueio),
    ]);

  if (
    agendamentoConflitante
  ) {
    const paciente =
      agendamentoConflitante
        .paciente
        ?.nome ||
      "paciente não informado";

    const areaAtual = obterAreaAtivaContexto();
    const motivos = [];
    if (
      profissionalId &&
      agendamentoConflitante.profissionalId === profissionalId
    ) {
      motivos.push(
        areaAtual &&
          agendamentoConflitante.areaSistema &&
          agendamentoConflitante.areaSistema !== areaAtual
          ? `o mesmo profissional já tem atendimento na ${rotuloArea(agendamentoConflitante.areaSistema)} nesse horário`
          : "o mesmo profissional já tem atendimento nesse horário",
      );
    } else if (!agendamentoConflitante.profissionalId) {
      motivos.push(
        "já existe um agendamento sem profissional definido ocupando a clínica nesse horário",
      );
    }
    if (pacienteId && agendamentoConflitante.pacienteId === pacienteId) {
      motivos.push("o paciente já tem outro agendamento nesse horário");
    }
    if (sala && agendamentoConflitante.sala === sala) {
      motivos.push(`a sala ${sala} já está ocupada nesse horário`);
    }
    const motivo = motivos.length
      ? ` Motivo: ${motivos.join("; ")}.`
      : "";
    const { sugestoes, texto } = await montarSugestoesConflito({
      inicio, fim, whereAgendamento, whereBloqueio,
    });
    const profissionalConflitante =
      agendamentoConflitante.profissional?.nome || null;
    throw criarErroValidacao(
      `Existe conflito com o agendamento de ${paciente}${profissionalConflitante ? ` com ${profissionalConflitante}` : ""} (${rotuloArea(agendamentoConflitante.areaSistema)}), das ${formatarDataHoraSaoPaulo(agendamentoConflitante.inicio)} às ${formatarHoraSaoPaulo(agendamentoConflitante.fim)} (horário de Brasília).${motivo}${texto}`,
      409,
      "CONFLITO_AGENDA",
      {
        agendamentoId: agendamentoConflitante.id,
        paciente,
        profissionalId: agendamentoConflitante.profissionalId || null,
        profissionalNome: profissionalConflitante,
        motivo: motivos.join("; ") || null,
        areaSistema: agendamentoConflitante.areaSistema,
        inicio: agendamentoConflitante.inicio,
        fim: agendamentoConflitante.fim,
        inicioLocal: formatarDataHoraSaoPaulo(agendamentoConflitante.inicio),
        fimLocal: formatarDataHoraSaoPaulo(agendamentoConflitante.fim),
        sugestoesHorariosLivres: sugestoes,
        regraHorarioColado: EXPLICACAO_HORARIO_COLADO,
      },
    );
  }

  if (
    bloqueioConflitante
  ) {
    const { sugestoes, texto } = await montarSugestoesConflito({
      inicio, fim, whereAgendamento, whereBloqueio,
    });
    const profissionalBloqueio =
      bloqueioConflitante.profissional?.nome || null;
    throw criarErroValidacao(
      `O horário está bloqueado${profissionalBloqueio ? ` para ${profissionalBloqueio}` : " para toda a clínica"}: ${bloqueioConflitante.titulo} (das ${formatarDataHoraSaoPaulo(bloqueioConflitante.inicio)} às ${formatarHoraSaoPaulo(bloqueioConflitante.fim)}, horário de Brasília).${texto}`,
      409,
      "CONFLITO_BLOQUEIO_AGENDA",
      {
        bloqueioId: bloqueioConflitante.id,
        profissionalId: bloqueioConflitante.profissionalId || null,
        profissionalNome: profissionalBloqueio,
        inicio: bloqueioConflitante.inicio,
        fim: bloqueioConflitante.fim,
        inicioLocal: formatarDataHoraSaoPaulo(bloqueioConflitante.inicio),
        fimLocal: formatarHoraSaoPaulo(bloqueioConflitante.fim),
        sugestoesHorariosLivres: sugestoes,
        regraHorarioColado: EXPLICACAO_HORARIO_COLADO,
      },
    );
  }
}

async function verificarDisponibilidadeBloqueio({
  inicio,
  fim,
  profissionalId,
  ignorarBloqueioId = null,
}) {
  const whereAgendamento = {
    status: {
      in:
        statusQueOcupamAgenda,
    },

    inicio: {
      lt:
        fim,
    },

    fim: {
      gt:
        inicio,
    },
  };

  if (
    profissionalId
  ) {
    whereAgendamento.profissionalId =
      profissionalId;
  }

  const whereBloqueio = {
    ...andEscopoBloqueio(),

    inicio: {
      lt:
        fim,
    },

    fim: {
      gt:
        inicio,
    },
  };

  if (
    ignorarBloqueioId
  ) {
    whereBloqueio.id = {
      not:
        ignorarBloqueioId,
    };
  }

  whereBloqueio.OR = profissionalId
    ? [{ profissionalId: null }, { profissionalId }]
    : [{ profissionalId: null }];

  const [
    agendamentoConflitante,
    bloqueioConflitante,
  ] =
    await Promise.all([
      prisma.agendamento.findFirst({
        where:
          whereAgendamento,

        include: {
          paciente: {
            select: {
              nome: true,
            },
          },
          profissional: {
            select: {
              nome: true,
            },
          },
        },
      }),

      buscarBloqueioConflitante(whereBloqueio),
    ]);

  if (
    agendamentoConflitante
  ) {
    const { sugestoes, texto } = await montarSugestoesConflito({
      inicio, fim, whereAgendamento, whereBloqueio,
    });
    throw criarErroValidacao(
      `Não é possível bloquear o período porque existe um agendamento para ${
        agendamentoConflitante
          .paciente
          ?.nome ||
        "um paciente"
      } (${rotuloArea(agendamentoConflitante.areaSistema)}), das ${formatarDataHoraSaoPaulo(agendamentoConflitante.inicio)} às ${formatarHoraSaoPaulo(agendamentoConflitante.fim)} (horário de Brasília).${texto}`,
      409,
      "CONFLITO_AGENDA",
      {
        agendamentoId: agendamentoConflitante.id,
        areaSistema: agendamentoConflitante.areaSistema,
        sugestoesHorariosLivres: sugestoes,
        regraHorarioColado: EXPLICACAO_HORARIO_COLADO,
      },
    );
  }

  if (
    bloqueioConflitante
  ) {
    const { sugestoes, texto } = await montarSugestoesConflito({
      inicio, fim, whereAgendamento, whereBloqueio,
    });
    throw criarErroValidacao(
      `Já existe um bloqueio nesse período: ${bloqueioConflitante.titulo} (das ${formatarDataHoraSaoPaulo(bloqueioConflitante.inicio)} às ${formatarHoraSaoPaulo(bloqueioConflitante.fim)}, horário de Brasília).${texto}`,
      409,
      "CONFLITO_BLOQUEIO_AGENDA",
      {
        sugestoesHorariosLivres: sugestoes,
        regraHorarioColado: EXPLICACAO_HORARIO_COLADO,
      },
    );
  }
}

function prepararDadosAgendamento(
  body,
  registroAtual = null,
) {
  const pacienteId =
    propriedadeExiste(
      body,
      "pacienteId",
    )
      ? textoOuNull(
          body.pacienteId,
        )
      : registroAtual
          ?.pacienteId;

  if (!pacienteId) {
    throw criarErroValidacao(
      "Informe o paciente do agendamento.",
    );
  }

  const profissionalId =
    propriedadeExiste(
      body,
      "profissionalId",
    )
      ? textoOuNull(
          body.profissionalId,
        )
      : registroAtual
          ?.profissionalId ||
        null;

  const titulo =
    propriedadeExiste(
      body,
      "titulo",
    )
      ? textoOuNull(
          body.titulo,
        )
      : registroAtual
          ?.titulo;

  const procedimentoId =
    propriedadeExiste(
      body,
      "procedimentoId",
    )
      ? textoOuNull(
          body.procedimentoId,
        )
      : registroAtual
          ?.procedimentoId ||
        null;

  if (!titulo && !procedimentoId) {
    throw criarErroValidacao(
      "Informe o título do agendamento ou selecione um procedimento.",
    );
  }

  const inicio =
    propriedadeExiste(
      body,
      "inicio",
    )
      ? converterData(
          body.inicio,
          "Horário inicial",
        )
      : registroAtual
          ?.inicio;

  const fim =
    propriedadeExiste(
      body,
      "fim",
    )
      ? converterData(
          body.fim,
          "Horário final",
        )
      : registroAtual
          ?.fim;

  if (!inicio) {
    throw criarErroValidacao(
      "Informe o início do agendamento.",
    );
  }

  if (fim) {
    validarIntervalo(
      inicio,
      fim,
      "agendamento",
    );
  } else if (!procedimentoId) {
    throw criarErroValidacao(
      "Informe o fim do agendamento ou selecione um procedimento para derivar a duração.",
    );
  }

  const tipo =
    normalizarEnum(
      propriedadeExiste(
        body,
        "tipo",
      )
        ? body.tipo
        : registroAtual
            ?.tipo,
      tiposPermitidos,
      "Tipo do agendamento",
      "AVALIACAO",
    );

  const status =
    normalizarEnum(
      propriedadeExiste(
        body,
        "status",
      )
        ? body.status
        : registroAtual
            ?.status,
      statusPermitidos,
      "Status do agendamento",
      "AGENDADO",
    );

  const origem =
    normalizarEnum(
      propriedadeExiste(
        body,
        "origem",
      )
        ? body.origem
        : registroAtual
            ?.origem,
      origensPermitidas,
      "Origem do agendamento",
      "MANUAL",
    );

  const procedimento =
    propriedadeExiste(
      body,
      "procedimento",
    )
      ? textoOuNull(
          body.procedimento,
        )
      : registroAtual
          ?.procedimento ||
        null;

  const sala =
    propriedadeExiste(
      body,
      "sala",
    )
      ? textoOuNull(
          body.sala,
        )
      : registroAtual
          ?.sala ||
        null;

  const observacoes =
    propriedadeExiste(
      body,
      "observacoes",
    )
      ? textoOuNull(
          body.observacoes,
        )
      : registroAtual
          ?.observacoes ||
        null;

  const cor =
    normalizarCor(
      propriedadeExiste(
        body,
        "cor",
      )
        ? body.cor
        : registroAtual
            ?.cor,
      "#B38B49",
    );

  const googleCalendarEventId =
    propriedadeExiste(
      body,
      "googleCalendarEventId",
    )
      ? textoOuNull(
          body.googleCalendarEventId,
        )
      : registroAtual
          ?.googleCalendarEventId ||
        null;

  return {
    pacienteId,
    profissionalId,
    titulo,
    procedimento,
    procedimentoId,
    tipo,
    status,
    origem,
    inicio,
    fim,
    sala,
    observacoes,
    cor,
    googleCalendarEventId,
  };
}


// Procedimento cadastrado da área ativa: título e texto do procedimento
// derivam do cadastro quando não informados, e o fim deriva da duração.
async function resolverProcedimentoAgendamento(dados) {
  if (!dados.procedimentoId) return dados;
  const areaSistema = obterAreaAtivaContexto();
  const procedimento = await prismaMultiarea.procedimento.findFirst({
    where: {
      id: dados.procedimentoId,
      ...(areaSistema ? { areaSistema } : {}),
      ativo: true,
      deletedAt: null,
    },
    select: { id: true, nome: true, duracaoMinutos: true, areaSistema: true },
  });
  if (!procedimento) {
    throw criarErroValidacao(
      "O procedimento informado não existe, está inativo ou não pertence à área ativa.",
      422,
      "PROCEDIMENTO_INVALIDO_PARA_AREA",
    );
  }
  const resolvidos = {
    ...dados,
    titulo: dados.titulo || procedimento.nome,
    procedimento: dados.procedimento || procedimento.nome,
    fim: dados.fim || new Date(dados.inicio.getTime() + procedimento.duracaoMinutos * 60_000),
  };
  validarIntervalo(resolvidos.inicio, resolvidos.fim, "agendamento");
  return resolvidos;
}

function prepararDadosBloqueio(
  body,
  registroAtual = null,
) {
  const profissionalId =
    propriedadeExiste(
      body,
      "profissionalId",
    )
      ? textoOuNull(
          body.profissionalId,
        )
      : registroAtual
          ?.profissionalId ||
        null;

  const titulo =
    propriedadeExiste(
      body,
      "titulo",
    )
      ? textoOuNull(
          body.titulo,
        )
      : registroAtual
          ?.titulo;

  if (!titulo) {
    throw criarErroValidacao(
      "Informe o título do bloqueio.",
    );
  }

  const inicio =
    propriedadeExiste(
      body,
      "inicio",
    )
      ? converterData(
          body.inicio,
          "Horário inicial",
        )
      : registroAtual
          ?.inicio;

  const fim =
    propriedadeExiste(
      body,
      "fim",
    )
      ? converterData(
          body.fim,
          "Horário final",
        )
      : registroAtual
          ?.fim;

  validarIntervalo(
    inicio,
    fim,
    "bloqueio",
  );

  const diaInteiro =
    propriedadeExiste(
      body,
      "diaInteiro",
    )
      ? converterBooleano(
          body.diaInteiro,
        )
      : registroAtual
          ?.diaInteiro ||
        false;

  const motivo =
    propriedadeExiste(
      body,
      "motivo",
    )
      ? textoOuNull(
          body.motivo,
        )
      : registroAtual
          ?.motivo ||
        null;

  const cor =
    normalizarCor(
      propriedadeExiste(
        body,
        "cor",
      )
        ? body.cor
        : registroAtual
            ?.cor,
      "#7B746A",
    );

  const areaSistema =
    propriedadeExiste(
      body,
      "areaSistema",
    )
      ? resolverEscopoArea({
          entrada: body,
          areaAtiva: obterAreaAtivaContexto(),
          escopoAtual: registroAtual?.areaSistema ?? null,
          criacao: !registroAtual,
        })
      : registroAtual
        ? (registroAtual.areaSistema ?? null)
        : undefined;

  return {
    profissionalId,
    titulo,
    inicio,
    fim,
    diaInteiro,
    motivo,
    cor,
    // undefined na criação = decidir pelo profissional (criarBloqueio).
    areaSistema,
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
        codigo: error.codigo || "ERRO_AGENDA",
        detalhes: error.detalhes || undefined,
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Agendamento ou bloqueio não encontrado.",
      });
  }

  if (
    error.code ===
    "P2002"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "O evento informado já está vinculado ao Google Calendar.",
      });
  }

  if (
    error.code ===
    "P2003"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Paciente ou profissional inválido.",
      });
  }

  if (
    error instanceof
    Prisma.PrismaClientValidationError
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Os dados enviados para a agenda são inválidos.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

async function listarAgendaInterna(
  request,
  response,
  profissionalIdObrigatorio = null,
) {
  try {
    const hoje =
      new Date();

    const inicioPadrao =
      new Date(
        hoje.getFullYear(),
        hoje.getMonth(),
        1,
        0,
        0,
        0,
        0,
      );

    const fimPadrao =
      new Date(
        hoje.getFullYear(),
        hoje.getMonth() + 2,
        1,
        0,
        0,
        0,
        0,
      );

    const inicio =
      converterData(
        request.query.inicio,
        "Data inicial",
        inicioPadrao,
      );

    const fim =
      converterData(
        request.query.fim,
        "Data final",
        fimPadrao,
      );

    validarIntervalo(
      inicio,
      fim,
      "período",
    );

    const profissionalId =
      profissionalIdObrigatorio ||
      textoOuNull(
        request.query
          .profissionalId,
      );

    const pacienteId =
      textoOuNull(
        request.query
          .pacienteId,
      );

    const status =
      textoOuNull(
        request.query.status,
      );

    const whereAgendamento = {
      inicio: {
        lt:
          fim,
      },

      fim: {
        gt:
          inicio,
      },
    };

    if (
      profissionalId
    ) {
      whereAgendamento.profissionalId =
        profissionalId;
    }

    if (
      pacienteId
    ) {
      whereAgendamento.pacienteId =
        pacienteId;
    }

    if (
      status &&
      status !==
        "TODOS"
    ) {
      whereAgendamento.status =
        normalizarEnum(
          status,
          statusPermitidos,
          "Status",
          "AGENDADO",
        );
    }

    const whereBloqueio = {
      ...andEscopoBloqueio(),

      inicio: {
        lt:
          fim,
      },

      fim: {
        gt:
          inicio,
      },
    };

    if (
      profissionalId
    ) {
      whereBloqueio.OR = [
        {
          profissionalId:
            null,
        },
        {
          profissionalId,
        },
      ];
    }

    const [
      agendamentos,
      bloqueios,
    ] =
      await Promise.all([
        prismaMultiarea.agendamento.findMany({
          where:
            whereAgendamento,

          include:
            includeAgendamento,

          orderBy: [
            {
              inicio:
                "asc",
            },
            {
              createdAt:
                "asc",
            },
          ],
        }),

        prisma.bloqueioAgenda.findMany({
          where:
            whereBloqueio,

          include:
            includeBloqueio,

          orderBy: [
            {
              inicio:
                "asc",
            },
            {
              createdAt:
                "asc",
            },
          ],
        }),
      ]);

    return response.json({
      periodo: {
        inicio,
        fim,
      },

      agendamentos,
      bloqueios: bloqueios
        .filter(
          (bloqueio) =>
            !bloqueioDeOutraArea(bloqueio, obterAreaAtivaContexto()),
        )
        .map((bloqueio) =>
          comSeloEscopoArea(bloqueio, obterAreaAtivaContexto()),
        ),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarAgenda(
  request,
  response,
) {
  return listarAgendaInterna(
    request,
    response,
  );
}

export async function listarMinhaAgenda(
  request,
  response,
) {
  const usuarioId =
    textoOuNull(
      request.usuario?.id,
    );

  if (!usuarioId) {
    return response
      .status(401)
      .json({
        erro:
          "Usuario autenticado nao identificado.",
      });
  }

  /*
   * SEGURANCA AGENDA
   *
   * O profissionalId enviado pelo cliente e
   * deliberadamente ignorado neste endpoint.
   *
   * A consulta utiliza exclusivamente o ID
   * obtido pelo middleware de autenticacao.
   */
  return listarAgendaInterna(
    request,
    response,
    usuarioId,
  );
}

export async function listarProfissionaisAgenda(
  request,
  response,
) {
  try {
    const areaSistema = obterAreaAtivaContexto();
    const profissionaisBrutos =
      await prisma.usuario.findMany({
        where: whereProfissionaisDaArea(areaSistema),
        select: SELECAO_PROFISSIONAL_SELETOR,

        orderBy: {
          nome:
            "asc",
        },
      });

    return response.json(
      profissionaisBrutos
        .filter((profissional) =>
          profissionalAtendeArea(profissional, areaSistema),
        )
        .map((profissional) =>
          comFlagsProfissional(profissional, areaSistema),
        ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarAgendamentosPaciente(
  request,
  response,
) {
  try {
    const agendamentos =
      await prismaMultiarea.agendamento.findMany({
        where: {
          pacienteId:
            request.params
              .pacienteId,
        },

        include:
          includeAgendamento,

        orderBy: [
          {
            inicio:
              "desc",
          },
          {
            createdAt:
              "desc",
          },
        ],
      });

    return response.json(
      agendamentos,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarAgendamento(
  request,
  response,
) {
  try {
    const agendamento =
      await prismaMultiarea.agendamento.findUnique({
        where: {
          id:
            request.params.id,
        },

        include:
          includeAgendamento,
      });

    if (!agendamento) {
      throw criarErroValidacao(
        "Agendamento não encontrado.",
        404,
      );
    }

    return response.json(
      agendamento,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarAgendamento(
  request,
  response,
) {
  try {
    const dados =
      await resolverProcedimentoAgendamento(
        prepararDadosAgendamento(
          request.body,
        ),
      );

    const [pacienteValidado] = await Promise.all([
      validarPaciente(dados.pacienteId),
      validarProfissional(dados.profissionalId),
    ]);
    // Padrão seguro: sem profissional informado, vale o responsável
    // do paciente se ele atende nesta área — nunca o logado demo.
    if (!dados.profissionalId) {
      const responsavel = pacienteValidado?.responsavelAtendimento;
      if (responsavel && profissionalAtendeArea(responsavel, obterAreaAtivaContexto())) {
        dados.profissionalId = responsavel.id;
      }
    }
    await validarSalaEquipamentoAgendamento(request.body, dados);

    if (
      statusQueOcupamAgenda.includes(
        dados.status,
      )
    ) {
      await verificarDisponibilidadeAgendamento({
        inicio:
          dados.inicio,

        fim:
          dados.fim,

        profissionalId:
          dados.profissionalId,

        sala:
          dados.sala,

        pacienteId:
          dados.pacienteId,
      });
    }

    const dadosStatus =
      prepararDadosStatus(
        dados.status,
        request.body
          .motivoCancelamento,
      );

    const { equipamentoValidado, ...dadosGravaveis } = dados;
    const agendamento =
      await prismaMultiarea.agendamento.create({
        data: {
          ...dadosGravaveis,
          ...dadosStatus,
        },

        include:
          includeAgendamento,
      });

    return response
      .status(201)
      .json(
        agendamento,
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarAgendamento(
  request,
  response,
) {
  try {
    const registroAtual =
      await prismaMultiarea.agendamento.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!registroAtual) {
      throw criarErroValidacao(
        "Agendamento não encontrado.",
        404,
      );
    }

    const dados =
      await resolverProcedimentoAgendamento(
        prepararDadosAgendamento(
          request.body,
          registroAtual,
        ),
      );

    const [pacienteValidado] = await Promise.all([
      validarPaciente(dados.pacienteId),
      validarProfissional(dados.profissionalId),
    ]);
    // Padrão seguro: sem profissional informado, vale o responsável
    // do paciente se ele atende nesta área — nunca o logado demo.
    if (!dados.profissionalId && !propriedadeExiste(request.body, "profissionalId")) {
      const responsavel = pacienteValidado?.responsavelAtendimento;
      if (responsavel && profissionalAtendeArea(responsavel, obterAreaAtivaContexto())) {
        dados.profissionalId = responsavel.id;
      }
    }
    await validarSalaEquipamentoAgendamento(request.body, dados);

    if (
      statusQueOcupamAgenda.includes(
        dados.status,
      )
    ) {
      await verificarDisponibilidadeAgendamento({
        inicio:
          dados.inicio,

        fim:
          dados.fim,

        profissionalId:
          dados.profissionalId,

        sala:
          dados.sala,

        pacienteId:
          dados.pacienteId,

        ignorarAgendamentoId:
          registroAtual.id,
      });
    }

    const dadosStatus =
      prepararDadosStatus(
        dados.status,
        propriedadeExiste(
          request.body,
          "motivoCancelamento",
        )
          ? request.body
              .motivoCancelamento
          : registroAtual
              .motivoCancelamento,
        registroAtual,
      );

    const { equipamentoValidado, ...dadosGravaveis } = dados;
    const agendamento =
      await prismaMultiarea.agendamento.update({
        where: {
          id:
            registroAtual.id,
        },

        data: {
          ...dadosGravaveis,
          ...dadosStatus,
        },

        include:
          includeAgendamento,
      });

    return response.json(
      agendamento,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarStatusAgendamento(
  request,
  response,
) {
  try {
    /*
     * SEGURANCA_AGENDA_STATUS_PROPRIO
     *
     * Profissionais podem alterar somente o status
     * de agendamentos vinculados ao proprio usuario.
     *
     * ADMIN/RECEPCAO mantem o comportamento atual.
     */
    if (
      request.usuario?.perfil ===
      "PROFISSIONAL"
    ) {
      const agendamentoDoProfissional =
        await prismaMultiarea.agendamento.findUnique({
          where: {
            id:
              request.params.id,
          },

          select: {
            id: true,
            profissionalId: true,
          },
        });

      if (!agendamentoDoProfissional) {
        return response
          .status(404)
          .json({
            erro:
              "Agendamento não encontrado.",
          });
      }

      if (
        agendamentoDoProfissional.profissionalId !==
        request.usuario.id
      ) {
        return response
          .status(403)
          .json({
            erro:
              "Você só pode alterar seus próprios agendamentos.",
          });
      }
    }
    if (
      !propriedadeExiste(
        request.body,
        "status",
      )
    ) {
      throw criarErroValidacao(
        "Informe o novo status do agendamento.",
      );
    }

    const agendamentoAtual =
      await prismaMultiarea.agendamento.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!agendamentoAtual) {
      throw criarErroValidacao(
        "Agendamento não encontrado.",
        404,
      );
    }

    const status =
      normalizarEnum(
        request.body.status,
        statusPermitidos,
        "Status do agendamento",
        agendamentoAtual.status,
      );

    if (
      statusQueOcupamAgenda.includes(
        status,
      )
    ) {
      await verificarDisponibilidadeAgendamento({
        inicio:
          agendamentoAtual
            .inicio,

        fim:
          agendamentoAtual
            .fim,

        profissionalId:
          agendamentoAtual
            .profissionalId,

        sala:
          agendamentoAtual
            .sala,

        pacienteId:
          agendamentoAtual
            .pacienteId,

        ignorarAgendamentoId:
          agendamentoAtual
            .id,
      });
    }

    const dadosStatus =
      prepararDadosStatus(
        status,
        request.body
          .motivoCancelamento,
        agendamentoAtual,
      );

    const agendamento =
      await prismaMultiarea.agendamento.update({
        where: {
          id:
            agendamentoAtual.id,
        },

        data:
          dadosStatus,

        include:
          includeAgendamento,
      });

    return response.json(
      agendamento,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirAgendamento(
  request,
  response,
) {
  try {
    await prismaMultiarea.agendamento.delete({
      where: {
        id:
          request.params.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarBloqueioAgenda(
  request,
  response,
) {
  try {
    const dados =
      prepararDadosBloqueio(
        request.body,
      );

    const profissional = await validarProfissional(
      dados.profissionalId,
    );

    if (dados.areaSistema === undefined) {
      dados.areaSistema = escopoBloqueioNovo();
    }

    await verificarDisponibilidadeBloqueio({
      inicio:
        dados.inicio,

      fim:
        dados.fim,

      profissionalId:
        dados.profissionalId,
    });

    const bloqueio =
      await prisma.bloqueioAgenda.create({
        data:
          dados,

        include:
          includeBloqueio,
      });

    return response
      .status(201)
      .json(
        bloqueio,
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarBloqueioAgenda(
  request,
  response,
) {
  try {
    const registroAtual =
      await prisma.bloqueioAgenda.findUnique({
        where: {
          id:
            request.params.id,
        },
        include: includeBloqueio,
      });

    if (
      !registroAtual ||
      !escopoVisivelNaArea(registroAtual.areaSistema, obterAreaAtivaContexto()) ||
      bloqueioDeOutraArea(registroAtual, obterAreaAtivaContexto())
    ) {
      throw criarErroValidacao(
        "Bloqueio não encontrado.",
        404,
      );
    }

    const dados =
      prepararDadosBloqueio(
        request.body,
        registroAtual,
      );

    await validarProfissional(
      dados.profissionalId,
    );

    await verificarDisponibilidadeBloqueio({
      inicio:
        dados.inicio,

      fim:
        dados.fim,

      profissionalId:
        dados.profissionalId,

      ignorarBloqueioId:
        registroAtual.id,
    });

    const bloqueio =
      await prisma.bloqueioAgenda.update({
        where: {
          id:
            registroAtual.id,
        },

        data:
          dados,

        include:
          includeBloqueio,
      });

    return response.json(
      bloqueio,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirBloqueioAgenda(
  request,
  response,
) {
  try {
    const registroAtual = await prisma.bloqueioAgenda.findUnique({
      where: { id: request.params.id },
      select: {
        id: true,
        areaSistema: true,
        titulo: true,
        profissional: { select: { areasPermitidas: true } },
      },
    });

    if (
      !registroAtual ||
      !escopoVisivelNaArea(registroAtual.areaSistema, obterAreaAtivaContexto()) ||
      bloqueioDeOutraArea(registroAtual, obterAreaAtivaContexto())
    ) {
      throw criarErroValidacao("Bloqueio não encontrado.", 404);
    }

    await prisma.bloqueioAgenda.delete({
      where: {
        id:
          request.params.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}