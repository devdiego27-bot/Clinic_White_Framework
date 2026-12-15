// Controller do módulo WhatsApp (framework multi-clínica).
//
// Rotas em /api/whatsapp (ver routes/whatsapp.routes.js).
//
// Regra de honestidade do módulo: nenhuma mensagem é marcada como ENVIADA
// sem envio real. Dois modos de envio:
//   - automático, pela Cloud API do WhatsApp Business (Meta), quando a
//     clínica conectou o próprio número (ver
//     services/whatsapp-business.service.js e a aba "Conexão" do módulo);
//   - manual via link wa.me, quando não há conexão: o fluxo é
//       1. POST /whatsapp/enviar -> cria o registro com status PENDENTE e
//          devolve o link wa.me com a mensagem pronta;
//       2. a recepção abre o link e envia no WhatsApp Web/app;
//       3. POST de confirmação (PATCH /whatsapp/historico/:id/enviado)
//          marca ENVIADO — é a recepção atestando que enviou, mesma
//          semântica do PATCH /agendamentos/:id/whatsapp/enviado que já
//          existia.

import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  comSeloEscopoArea,
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
  rotuloAreaSistema,
} from "../lib/escopo-area.js";

import {
  STATUS_MENSAGEM_WHATSAPP,
  TIPOS_MENSAGEM_WHATSAPP,
  garantirModelosPadrao,
  obterIdentidadeClinicaWhatsApp,
  confirmacaoSemMensagem,
  obterStatusConfirmacao,
  resumirConfirmacoes,
  inicioDiaSaoPaulo,
  prepararEnvioMensagem,
} from "../services/whatsapp.service.js";

import {
  enviarTemplateWhatsApp,
  enviarTextoWhatsApp,
  extrairParametrosTemplate,
  mapearErroMeta,
  obterConfiguracaoAtiva,
  obterConfiguracaoWhatsApp,
  obterTokenGuardado,
  salvarConfiguracaoWhatsApp,
  serializarConfiguracao,
  testarConexaoWhatsApp,
} from "../services/whatsapp-business.service.js";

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
  return comSeloEscopoArea({
    id: modelo.id,
    nome: modelo.nome,
    tipo: modelo.tipo,
    conteudo: modelo.conteudo,
    ativo: modelo.ativo,
    sistema: modelo.sistema,
    areaSistema: modelo.areaSistema || null,
    templateMetaNome: modelo.templateMetaNome || null,
    templateMetaIdioma: modelo.templateMetaIdioma || "pt_BR",
    createdAt: modelo.createdAt,
    updatedAt: modelo.updatedAt,
  }, obterAreaAtivaContexto());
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
    mensagemExternaId: mensagem.mensagemExternaId || null,
    modoEnvio: mensagem.modoEnvio || "manual",
    statusEntrega: mensagem.statusEntrega || null,
    createdAt: mensagem.createdAt,
    updatedAt: mensagem.updatedAt,
  };
}

function exigirAdmin(request) {
  if (request.usuario?.perfil !== "ADMIN") {
    throw criarErro(
      "Somente o administrador da clínica pode alterar a conexão do WhatsApp.",
      403,
    );
  }
}

function normalizarTemplateMetaNome(valor) {
  if (valor === null || valor === undefined || valor === "") {
    return null;
  }

  const nome = String(valor).trim().toLowerCase();

  if (!/^[a-z0-9_]{1,512}$/.test(nome)) {
    throw criarErro(
      "Nome do template da Meta inválido: use só letras minúsculas, números e underline.",
    );
  }

  return nome;
}

function normalizarTemplateMetaIdioma(valor) {
  if (valor === null || valor === undefined || valor === "") {
    return "pt_BR";
  }

  const idioma = String(valor).trim();

  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(idioma)) {
    throw criarErro(
      "Idioma do template inválido (ex.: pt_BR).",
    );
  }

  return idioma;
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

// GET /whatsapp/status — reflete a conexão real da clínica: conectado
// (envio automático pela Cloud API), desconectado (envio manual via
// wa.me) ou erro na última verificação.
export async function obterStatusWhatsApp(request, response) {
  try {
    const configuracao = await obterConfiguracaoWhatsApp(prisma);
    const serializada = serializarConfiguracao(configuracao);

    if (!configuracao || configuracao.status !== "CONECTADO") {
      return response.json({
        conectado: false,
        modo: "manual",
        provedor: "WhatsApp Business (Cloud API)",
        configuracao: serializada,
        mensagem:
          "O WhatsApp Business ainda não está conectado. As mensagens são preparadas aqui e enviadas manualmente pelo WhatsApp Web ou aplicativo da clínica, através do link gerado para cada paciente.",
        proximosPassos: [
          "Abra a aba Conexão e conecte o número do WhatsApp Business da clínica (Phone Number ID e token permanente da Meta) para habilitar o envio automático pela API oficial.",
          "Enquanto isso, use o botão de envio: o sistema abre a conversa pronta no WhatsApp e registra o envio como pendente até a confirmação.",
        ],
      });
    }

    return response.json({
      conectado: true,
      modo: "api",
      provedor: "WhatsApp Business (Cloud API)",
      configuracao: serializada,
      mensagem:
        "O WhatsApp Business está conectado. Confirmações e lembretes são enviados automaticamente pela API oficial da Meta.",
      proximosPassos: [
        "Modelos com template da Meta enviam fora da janela de 24h; modelos sem template enviam texto livre (só dentro da janela de 24h).",
        "A entrega e a leitura chegam pelo webhook e aparecem no histórico da mensagem.",
      ],
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// ---------------------------------------------------------------------------
// Conexão do WhatsApp Business (Cloud API da Meta) — uma por clínica.
// O token nunca volta numa resposta HTTP; só "temToken: true/false".
// ---------------------------------------------------------------------------

// GET /whatsapp/conexao
export async function obterConfiguracaoWhatsAppController(
  request,
  response,
) {
  try {
    const configuracao = await obterConfiguracaoWhatsApp(prisma);

    return response.json({
      configuracao: serializarConfiguracao(configuracao),
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /whatsapp/conexao — ADMIN. Guarda Phone Number ID, token
// permanente, app secret (opcional) e verify token (opcional: gerado).
export async function salvarConfiguracaoWhatsAppController(
  request,
  response,
) {
  try {
    exigirAdmin(request);

    const configuracao = await salvarConfiguracaoWhatsApp(prisma, {
      phoneNumberId: request.body?.phoneNumberId,
      token: request.body?.token,
      nomeExibicao: request.body?.nomeExibicao,
      appSecret: request.body?.appSecret,
      verifyToken: request.body?.verifyToken,
    });

    return response.status(201).json({
      configuracao,
      aviso:
        "Credenciais guardadas. Use “Testar conexão” para confirmar que a Meta aceita o número e o token.",
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /whatsapp/conexao/testar — ADMIN. Consulta o número na Meta com o
// token guardado (ou com o token informado no corpo, antes de salvar).
// Sucesso: status CONECTADO. Falha: status ERRO com o motivo.
export async function testarConexaoWhatsAppController(request, response) {
  try {
    exigirAdmin(request);

    const guardada = await obterConfiguracaoWhatsApp(prisma);

    const phoneNumberId =
      String(request.body?.phoneNumberId || "").trim() ||
      guardada?.phoneNumberId ||
      "";

    const token =
      String(request.body?.token || "").trim() || null;

    if (!phoneNumberId) {
      throw criarErro(
        "Informe o Phone Number ID do número no WhatsApp Business.",
      );
    }

    let tokenParaTestar = token;

    if (!tokenParaTestar) {
      if (!guardada) {
        throw criarErro(
          "Informe o token de acesso permanente para testar a conexão.",
        );
      }

      // Lê o token guardado sem exigir status CONECTADO: a configuração
      // recém-salva está DESCONECTADO até o primeiro teste passar.
      tokenParaTestar = await obterTokenGuardado(prisma);

      if (!tokenParaTestar) {
        throw criarErro(
          "Não foi possível ler o token guardado. Salve a conexão novamente.",
        );
      }
    }

    try {
      const resultado = await testarConexaoWhatsApp({
        phoneNumberId,
        token: tokenParaTestar,
      });

      let configuracao = guardada;

      if (guardada) {
        configuracao = await prisma.whatsAppConfiguracao.update({
          where: { id: "principal" },
          data: {
            status: "CONECTADO",
            nomeExibicao:
              resultado.displayName || guardada.nomeExibicao,
            ultimoErro: null,
            ultimaVerificacao: new Date(),
          },
        });
      }

      return response.json({
        ok: true,
        configuracao: serializarConfiguracao(configuracao),
        numero: resultado,
        mensagem: `Conectado ao WhatsApp Business${resultado.displayName ? ` (${resultado.displayName})` : ""}.`,
      });
    } catch (error) {
      const motivo = mapearErroMeta(error);

      if (guardada) {
        await prisma.whatsAppConfiguracao.update({
          where: { id: "principal" },
          data: {
            status: "ERRO",
            ultimoErro: motivo,
            ultimaVerificacao: new Date(),
          },
        });
      }

      return response.status(502).json({
        ok: false,
        erro: motivo,
        configuracao: serializarConfiguracao(
          await obterConfiguracaoWhatsApp(prisma),
        ),
      });
    }
  } catch (error) {
    return tratarErro(error, response);
  }
}

// DELETE /whatsapp/conexao — ADMIN. Apaga as credenciais; o módulo volta
// ao envio manual.
export async function desconectarWhatsAppController(request, response) {
  try {
    exigirAdmin(request);

    await prisma.whatsAppConfiguracao.deleteMany({
      where: { id: "principal" },
    });

    return response.json({
      desconectado: true,
      mensagem:
        "WhatsApp Business desconectado. O módulo voltou ao envio manual.",
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /whatsapp/modelos — lista (semeia os 4 padrões na primeira vez).
export async function listarModelosMensagem(request, response) {
  try {
    await garantirModelosPadrao(prisma);

    const apenasAtivos = request.query.ativos === "true";

    const modelos = await prisma.modeloMensagemWhatsApp.findMany({
      where: apenasAtivos ? { ativo: true } : undefined,
      orderBy: [{ createdAt: "desc" }, { updatedAt: "desc" }, { nome: "asc" }],
    });

    return response.json({
      modelos: modelos
        .filter((modelo) => !registroLegadoDeOutraArea(modelo, obterAreaAtivaContexto()))
        .map(serializarModelo),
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

    const areaResolvida = resolverEscopoArea({
      entrada: request.body || {},
      areaAtiva: obterAreaAtivaContexto(),
      criacao: true,
    });
    const inferida = inferirAreaInequivocaPorTexto(nome);
    if (inferida && areaResolvida && areaResolvida !== inferida) {
      throw criarErro(
        `Este modelo é de ${rotuloAreaSistema(inferida)} pelo nome e não pode ser criado neste ambiente.`,
        422,
      );
    }
    const modelo = await prisma.modeloMensagemWhatsApp.create({
      data: {
        nome,
        tipo,
        conteudo,
        areaSistema: inferida && areaResolvida === null ? inferida : areaResolvida,
        ativo: request.body?.ativo !== false,
        sistema: false,
        templateMetaNome: normalizarTemplateMetaNome(
          request.body?.templateMetaNome,
        ),
        templateMetaIdioma: normalizarTemplateMetaIdioma(
          request.body?.templateMetaIdioma,
        ),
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

    if (request.body?.templateMetaNome !== undefined) {
      dados.templateMetaNome = normalizarTemplateMetaNome(
        request.body.templateMetaNome,
      );
    }

    if (request.body?.templateMetaIdioma !== undefined) {
      dados.templateMetaIdioma = normalizarTemplateMetaIdioma(
        request.body.templateMetaIdioma,
      );
    }

    if (request.body?.areaSistema !== undefined) {
      const atual = await prisma.modeloMensagemWhatsApp.findUnique({
        where: { id: request.params.id },
        select: { areaSistema: true },
      });
      if (!atual) throw criarErro("Modelo não encontrado.", 404);
      dados.areaSistema = resolverEscopoArea({
        entrada: request.body,
        areaAtiva: obterAreaAtivaContexto(),
        escopoAtual: atual.areaSistema ?? null,
        criacao: false,
      });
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

// DELETE /whatsapp/modelos/:id — qualquer modelo pode ser excluído,
// inclusive o padrão do sistema (gestão completa pela clínica; o
// histórico mantém as mensagens, modeloId vira null).
export async function excluirModeloMensagem(request, response) {
  try {
    const modelo = await prisma.modeloMensagemWhatsApp.findUnique({
      where: { id: request.params.id },
    });

    if (!modelo) {
      throw criarErro("Modelo não encontrado.", 404);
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
    const hoje = inicioDiaSaoPaulo();

    const inicio = normalizarData(request.query.inicio, "inicio") || hoje;

    // Mesmo período da Central de Confirmações e da Agenda
    // (varredura 13): hoje e amanhã. Antes o padrão era 7 dias e
    // os contadores do WhatsApp divergiam dos da Central.
    const fimPadrao = new Date(inicio);

    fimPadrao.setDate(fimPadrao.getDate() + 2);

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
          // Só confirmação/lembrete contam para o status combinado;
          // as últimas 5 bastam para saber se já houve envio.
          where: { tipo: { in: ["CONFIRMACAO", "LEMBRETE"] } },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, status: true, tipo: true, createdAt: true },
        },
      },
      orderBy: { inicio: "asc" },
    });

    const todasConfirmacoes = agendamentos
      .map((agendamento) => {
        const statusConfirmacao = obterStatusConfirmacao(
          agendamento,
          agendamento.mensagensWhatsApp,
        );

        const { mensagensWhatsApp, ...resto } = agendamento;

        return {
          ...resto,
          statusConfirmacao,
          semMensagem: confirmacaoSemMensagem(
            agendamento,
            agendamento.mensagensWhatsApp,
          ),
          ultimaMensagem: mensagensWhatsApp[0] || null,
        };
      })
    const confirmacoes = todasConfirmacoes.filter(
      (confirmacao) =>
        !filtroStatus || confirmacao.statusConfirmacao === filtroStatus,
    );

    return response.json({
      confirmacoes,
      // Fonte única de contagem (varredura 13): Central, WhatsApp
      // e Agenda exibem este resumo, sem recontar no navegador.
      resumo: resumirConfirmacoes(todasConfirmacoes, { inicio, fim }),
      periodo: {
        inicio: inicio.toISOString(),
        fim: fim.toISOString(),
        rotulo: "Hoje e amanhã",
      },
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /whatsapp/enviar — cria o registro PENDENTE e envia:
//   - conectado: pela Cloud API da Meta (template aprovado quando o
//     modelo tem templateMetaNome; texto livre caso contrário). Sucesso
//     marca ENVIADO com o id externo; falha marca FALHOU com o motivo e
//     devolve o link wa.me como fallback manual.
//   - desconectado: devolve o link wa.me e mantém o fluxo manual.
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

    // Nome/endereço cadastrados da clínica (tenant + contexto);
    // sem endereço cadastrado, a linha é omitida (varredura 8).
    const identidadeWhatsApp = obterIdentidadeClinicaWhatsApp(
      request.tenant,
      request.contextoClinica,
    );

    const {
      agendamento,
      telefone,
      mensagem,
      url,
      variaveis,
      conteudoModelo,
    } = await prepararEnvioMensagem({
      agendamentoId,
      tipo,
      modelo,
      nomeClinica: identidadeWhatsApp.nome,
      enderecoClinica: identidadeWhatsApp.endereco,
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

    // Conexão ativa? Tenta o envio pela Cloud API. Sem conexão (ou sem
    // conseguir ler a configuração), mantém o fluxo manual de sempre.
    let configuracaoAtiva = null;

    try {
      configuracaoAtiva = await obterConfiguracaoAtiva(prisma);
    } catch {
      configuracaoAtiva = null;
    }

    if (!configuracaoAtiva) {
      return response.status(201).json({
        mensagem: serializarMensagem(registro),
        modo: "manual",
        url,
        telefone,
        aviso:
          "Mensagem registrada como pendente. Abra o link, envie no WhatsApp e confirme o envio para registrar como enviada.",
      });
    }

    const { configuracao, token } = configuracaoAtiva;

    try {
      const mensagemExternaId = modelo?.templateMetaNome
        ? await enviarTemplateWhatsApp({
            phoneNumberId: configuracao.phoneNumberId,
            token,
            telefone,
            templateNome: modelo.templateMetaNome,
            idioma: modelo.templateMetaIdioma || "pt_BR",
            parametros: extrairParametrosTemplate(
              conteudoModelo,
              variaveis,
            ),
          })
        : await enviarTextoWhatsApp({
            phoneNumberId: configuracao.phoneNumberId,
            token,
            telefone,
            texto: mensagem,
          });

      const agora = new Date();

      const enviada = await prisma.mensagemWhatsApp.update({
        where: { id: registro.id },
        data: {
          status: "ENVIADO",
          enviadoEm: agora,
          mensagemExternaId,
          modoEnvio: "api",
          statusEntrega: "sent",
        },
        include: incluirMensagem,
      });

      if (tipo === "CONFIRMACAO") {
        await prisma.agendamento.update({
          where: { id: agendamento.id },
          data: { confirmacaoEnviadaEm: agora },
        });
      } else if (tipo === "LEMBRETE") {
        await prisma.agendamento.update({
          where: { id: agendamento.id },
          data: { lembreteEnviadoEm: agora },
        });
      }

      return response.status(201).json({
        mensagem: serializarMensagem(enviada),
        modo: "api",
        messageId: mensagemExternaId,
        url: null,
        telefone,
        aviso:
          "Mensagem enviada automaticamente pelo WhatsApp Business.",
      });
    } catch (error) {
      const motivo = mapearErroMeta(error);

      const falhada = await prisma.mensagemWhatsApp.update({
        where: { id: registro.id },
        data: { status: "FALHOU", motivoFalha: motivo },
        include: incluirMensagem,
      });

      return response.status(502).json({
        erro: motivo,
        mensagem: serializarMensagem(falhada),
        modo: "api",
        url,
        telefone,
        aviso:
          "O envio automático falhou. Você pode enviar manualmente pelo link do WhatsApp.",
      });
    }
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
