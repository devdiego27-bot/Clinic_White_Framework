import { registrarAuditoria } from "../utils/auditoria.js";
import {
  createHash,
} from "node:crypto";

import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  profissionalAtendeArea,
  profissionalPodeSerPadrao,
} from "../lib/profissionais-area.js";

import { identidadeClinicaDeContexto } from "../utils/nome-sistema.js";
import {
  garantirModelosPadraoArea,
} from "../services/seed-documentos-prescritor.js";
import {
  escopoVisivelNaArea,
} from "../lib/escopo-area.js";
import {
  camposEstruturadosDaPrescricao,
  construirValoresAutomaticosDocumento,
  identidadeClinicaExibicaoDocumento,
  normalizarCamposAdicionaisDocumento,
  renderizarModeloDocumento,
  rotuloVariavelDocumento,
  tipoClinicoDoModeloDocumento,
  validarConteudoModeloClinico,
  variaveisNaoResolvidasDocumento,
} from "../services/documentos-modelo-renderizacao.service.js";
import { garantirCatalogoMedicamentos } from "../services/seed-catalogo-medicamentos.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";

// Identidade real da clínica (varredura 8) nas variáveis automáticas
// dos modelos (clinica.nome etc.): nome do tenant/painel do dono
// vence nomeSistema genérico; endereço/telefone/CNPJ só quando
// cadastrados — omitidos (vazio) em vez de cidade presumida.
function configuracaoClinicaExibicao(identidade) {
  return identidadeClinicaExibicaoDocumento(identidade);
}

function criarErro(
  mensagem,
  status = 400,
) {
  const erro = new Error(
    mensagem,
  );

  erro.status = status;

  return erro;
}

function texto(
  valor,
  padrao = "Não informado",
) {
  const resultado = String(
    valor ?? "",
  ).trim();

  return resultado || padrao;
}








function gerarCodigoDocumento() {
  const agora = new Date();

  return [
    "DOC",
    agora.getFullYear(),
    String(
      agora.getTime(),
    ).slice(-9),
  ].join("-");
}

// Idempotência da emissão por modelo (varredura 14): o front gera
// uma chave por conteúdo emitido e a reusa no retry (resposta
// perdida, PDF que falhou depois de emitir). A chave fica no
// snapshot do documento — sem migration — e o retry devolve o
// documento já emitido em vez de criar outro no histórico.
// Documento cancelado não conta: retry após cancelamento (ex.:
// assinatura que falhou) emite um novo de propósito.
export function normalizarChaveEmissaoDocumento(valor) {
  const chave = String(valor ?? "").trim();
  return /^[A-Za-z0-9-]{8,120}$/.test(chave) ? chave : null;
}

export function buscaDocumentoPorChaveEmissao(pacienteId, chaveEmissao) {
  return {
    pacienteId,
    status: { in: ["EMITIDO", "ASSINADO"] },
    dadosSnapshot: { path: ["chaveEmissao"], equals: chaveEmissao },
  };
}



async function buscarPaciente(
  pacienteId,
) {
  const paciente =
    await prisma.paciente.findUnique({
      where: {
        id: pacienteId,
      },

      select: {
        id: true,
        nome: true,
        cpf: true,
        rg: true,
        dataNascimento: true,
        telefone: true,
        whatsapp: true,
        email: true,
        cep: true,
        rua: true,
        numero: true,
        bairro: true,
        cidade: true,
        estado: true,
        complemento: true,
        responsavelAtendimentoId: true,
      },
    });

  if (!paciente) {
    throw criarErro(
      "Paciente não encontrado.",
      404,
    );
  }

  return paciente;
}

async function buscarModelo(
  modeloId,
) {
  const modelo =
    await prisma.modeloDocumento.findFirst({
      where: {
        id: modeloId,
        ativo: true,
        deletedAt: null,
      },

      include: {
        tipoDocumento: {
          select: {
            id: true,
            nome: true,
            codigo: true,
            areaSistema: true,
            categoriaDocumento: true,
          },
        },
      },
    });

  const areaAtiva = obterAreaAtivaContexto();
  // Filtro de área único pelo escopo gravado (varredura 12): modelo da
  // área ativa ou Ambas (null), tipo idem. Nome do modelo nunca
  // esconde nem libera emissão.
  if (
    !modelo ||
    !escopoVisivelNaArea(modelo.areaSistema, areaAtiva) ||
    !escopoVisivelNaArea(modelo.tipoDocumento?.areaSistema, areaAtiva)
  ) {
    throw criarErro(
      "O modelo selecionado não existe ou está inativo.",
      422,
    );
  }

  return modelo;
}

async function buscarProfissional(
  usuarioId,
) {
  if (!usuarioId) {
    return null;
  }

  return prisma.usuario.findUnique({
    where: {
      id: usuarioId,
    },

    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
      profissao: true,
      ativo: true,
      areasPermitidas: true,
      conselhoProfissional: true,
      numeroRegistroProfissional: true,
      ufRegistroProfissional: true,
      especialidadeProfissional: true,
    },
  });
}

// Varredura 6: documento/receituário nunca nasce com o usuário
// logado (demo—OUTRO). Profissional = informado na emissão ou
// responsável do paciente, validado clínico e da área ativa.
async function resolverProfissionalDocumento(request, paciente, modelo) {
  const areaSistema = obterAreaAtivaContexto();
  const informadoId = texto(request.body?.profissionalId, "");
  const candidatoId = informadoId || paciente?.responsavelAtendimentoId || null;
  const profissional = candidatoId ? await buscarProfissional(candidatoId) : null;
  // Informado explicitamente: basta atender na área (ativo + perfil
  // de atendimento + área; sem login e nome de teste incluídos).
  // Padrão pelo responsável do paciente continua exigindo profissão
  // clínica e nunca demo (varredura 8).
  const valido =
    profissional &&
    profissional.ativo !== false &&
    profissionalAtendeArea(profissional, areaSistema) &&
    (informadoId ||
      profissionalPodeSerPadrao(profissional, areaSistema));
  if (informadoId && !valido) {
    throw criarErro(
      "O profissional selecionado não atende nesta área. Escolha um profissional clínico da área ativa.",
      422,
    );
  }
  if (!valido && modelo?.exigeAssinaturaProfissional) {
    throw criarErro(
      "Selecione o profissional responsável pela assinatura antes de emitir.",
      422,
    );
  }
  const resolvido = valido ? profissional : null;
  if (documentoExigePrescritor(modelo)) {
    if (!resolvido) {
      const erro = criarErro(
        "Selecione o profissional prescritor antes de emitir receita, atestado ou solicitação de exames.",
        422,
      );
      erro.codigo = "PRESCRITOR_OBRIGATORIO";
      throw erro;
    }
    if (!profissionalTemRegistroPrescritor(resolvido)) {
      const erro = criarErro(
        "O profissional prescritor precisa de conselho e número de registro completos para emitir receita, atestado ou solicitação de exames. Complete o cadastro em Usuários ou escolha outro profissional.",
        422,
      );
      erro.codigo = "PRESCRITOR_SEM_REGISTRO";
      throw erro;
    }
  }
  return resolvido;
}

// Receita/atestado (e fórmula, categoria Receita) exigem prescritor
// de verdade também via Documentos (varredura 12): profissional ativo
// da área com conselho + número de registro — a mesma regra dura do
// motor estruturado do Prescritor, sem caminho frouxo paralelo.
export function documentoExigePrescritor(modelo) {
  const codigo = String(modelo?.tipoDocumento?.codigo || "").toUpperCase();
  const categoria = String(
    modelo?.tipoDocumento?.categoriaDocumento || "",
  ).toLowerCase();
  return (
    codigo.startsWith("RECEITUARIO") ||
    codigo.startsWith("ATESTADO") ||
    codigo.startsWith("FORMULA") ||
    codigo.startsWith("SOLICITACAO_EXAMES") ||
    categoria === "receita" ||
    categoria === "atestado" ||
    categoria === "exame"
  );
}

export function profissionalTemRegistroPrescritor(profissional) {
  return Boolean(
    profissional &&
      String(profissional.conselhoProfissional || "").trim() &&
      String(profissional.numeroRegistroProfissional || "").trim(),
  );
}

function entidadeDocumentoAuditoria(documento, modelo) {
  const texto = [
    documento?.tipoDocumento?.nome,
    documento?.tipoDocumento?.categoriaDocumento,
    modelo?.tipoDocumento?.nome,
    modelo?.tipoDocumento?.categoriaDocumento,
    documento?.titulo,
  ].filter(Boolean).join(" ").toLowerCase();
  if (texto.includes("atestado")) return "atestado";
  if (texto.includes("receita")) return "receita";
  return "documento do paciente";
}

const includeDocumento = {
  modelo: {
    select: {
      id: true,
      nome: true,
      versaoAtual: true,
    },
  },

  tipoDocumento: {
    select: {
      id: true,
      nome: true,
      codigo: true,
      categoriaDocumento: true,
    },
  },

  profissional: {
    select: {
      id: true,
      nome: true,
      email: true,
      profissao: true,
      conselhoProfissional: true,
      numeroRegistroProfissional: true,
      ufRegistroProfissional: true,
      especialidadeProfissional: true,
    },
  },
};

function responderErro(
  error,
  response,
) {
  console.error(
    "Erro em documentos do paciente:",
    error,
  );

  return response
    .status(
      error?.status || 500,
    )
    .json({
      erro:
        error?.message ||
        "Não foi possível concluir a operação.",
      ...(error?.codigo ? { codigo: error.codigo } : {}),
      ...(Array.isArray(error?.variaveisFaltantes)
        ? { variaveisFaltantes: error.variaveisFaltantes }
        : {}),
    });
}

// Histórico nunca mostra "Modelo removido" para modelo que existe ou
// existiu (varredura 12): nome do modelo vem da relação ou do snapshot
// gravado na emissão (dadosSnapshot.modelo.nome / modeloNome /
// emissao do prescritor), mesmo se o modelo for excluído depois.
export function nomeModeloDocumento(documento) {
  const snapshot =
    documento?.dadosSnapshot && typeof documento.dadosSnapshot === "object"
      ? documento.dadosSnapshot
      : {};
  return (
    documento?.modelo?.nome ||
    snapshot.modeloNome ||
    snapshot.modelo?.nome ||
    snapshot.emissaoPrescricaoOdontologica?.documento?.modeloNome ||
    null
  );
}

function enriquecerDocumento(documento) {
  if (!documento) return documento;
  const modeloNome = nomeModeloDocumento(documento);
  return {
    ...documento,
    modeloNome,
    modelo: documento.modelo
      ? documento.modelo
      : modeloNome
        ? {
            id: documento.modeloId || documento.dadosSnapshot?.modelo?.id || null,
            nome: modeloNome,
            versaoAtual: documento.modeloVersao ?? null,
          }
        : null,
  };
}

export async function listarDocumentosPaciente(
  request,
  response,
) {
  try {
    await buscarPaciente(
      request.params.pacienteId,
    );

    // Modelos padrão completos da área ativa sempre disponíveis para
    // emissão (varredura 12), clínica existente inclusive. Falha de
    // seed é erro visível, nunca lista vazia silenciosa.
    await garantirModelosPadraoArea(prisma, obterAreaAtivaContexto());

    const itens =
      await prisma.documentoEmitido.findMany({
        where: {
          pacienteId:
            request.params.pacienteId,
        },

        include:
          includeDocumento,

        orderBy: {
          createdAt: "desc",
        },
      });

    return response.json({
      itens: itens.map(enriquecerDocumento),
    });
  }
  catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

// Prévia = conteudoHtml do modelo SELECIONADO renderizado pelo
// mesmo serviço da emissão (varredura 13): prévia, conteúdo
// emitido e PDF são o mesmo texto. Modelo clínico antigo sem o
// campo estruturado (ex.: receituário com declaração genérica) é
// erro claro aqui e na emissão — nunca texto de outro documento.
// Campo ainda não preenchido fica como {{campo}} visível e listado
// em camposFaltantes; variável essencial sem valor (clínica,
// profissional, registro) entra em variaveisFaltantes.
export function montarPreviaDocumento({
  modelo,
  paciente,
  profissional = null,
  camposAdicionais = {},
  prescricaoEstruturada = null,
  identidadeClinica = null,
  data = new Date(),
  codigo = "PRÉVIA",
}) {
  validarConteudoModeloClinico(modelo);
  const valoresAutomaticos = construirValoresAutomaticosDocumento({
    paciente,
    profissional,
    codigo,
    data,
    nomeClinica: identidadeClinica?.nome,
    identidadeClinica,
  });
  // Campo estruturado entra na prévia pela MESMA composição da
  // emissão (varredura 15): prescrição estruturada compõe
  // finalidade/texto, posologia/frequência/duração/quantidade e
  // itens por camposEstruturadosDaPrescricao, vencendo qualquer
  // cópia velha em camposAdicionais.
  const adicionais = normalizarCamposAdicionaisDocumento({
    ...(camposAdicionais && typeof camposAdicionais === "object"
      ? camposAdicionais
      : {}),
    ...(prescricaoEstruturada
      ? camposEstruturadosDaPrescricao(prescricaoEstruturada)
      : {}),
  });
  const parametros = Array.isArray(modelo.parametros)
    ? modelo.parametros
    : [];
  const variaveisFaltantes = variaveisNaoResolvidasDocumento({
    modelo,
    valoresAutomaticos,
    camposAdicionais: adicionais,
  });
  const conteudoHtml = renderizarModeloDocumento({
    modelo,
    valoresAutomaticos,
    camposAdicionais: adicionais,
  });
  return {
    // Identidade/valores da MESMA fonte da emissão (varredura 16):
    // a prévia da tela usa clinica.nome daqui em vez de reconstruir
    // do contexto do tenant, que podia vir sem o nome real
    // (declaração prévia sem clínica, PDF com clínica).
    identidadeClinica: identidadeClinicaExibicaoDocumento(identidadeClinica),
    valoresAutomaticos,
    modeloId: modelo.id,
    modeloNome: modelo.nome,
    modeloVersao: modelo.versaoAtual,
    tipoDocumento: modelo.tipoDocumento || null,
    tipoClinico: tipoClinicoDoModeloDocumento(modelo),
    parametros,
    camposFaltantes: variaveisFaltantes,
    variaveisFaltantes,
    conteudoHtml,
  };
}

export async function previaDocumentoPaciente(request, response) {
  try {
    const modeloId = texto(request.body?.modeloId, "");
    if (!modeloId) {
      throw criarErro("Selecione o modelo do documento.", 422);
    }
    const [paciente, modelo] = await Promise.all([
      buscarPaciente(request.params.pacienteId),
      buscarModelo(modeloId),
    ]);
    const profissionalId = texto(request.body?.profissionalId, "");
    const profissional = profissionalId
      ? await buscarProfissional(profissionalId)
      : null;
    const previa = montarPreviaDocumento({
      modelo,
      paciente,
      profissional,
      camposAdicionais: request.body?.camposAdicionais,
      prescricaoEstruturada:
        request.body?.prescricaoEstruturada &&
        typeof request.body.prescricaoEstruturada === "object"
          ? request.body.prescricaoEstruturada
          : null,
      identidadeClinica: identidadeClinicaDeContexto(request),
    });
    return response.json({ previa });
  } catch (error) {
    return responderErro(error, response);
  }
}

export async function emitirDocumentoPaciente(
  request,
  response,
) {
  try {
    const modeloId = texto(
      request.body?.modeloId,
      "",
    );

    if (!modeloId) {
      throw criarErro(
        "Selecione o modelo do documento.",
        422,
      );
    }

    // Retry da mesma emissão: devolve o documento já emitido,
    // sem criar outro nem duplicar auditoria (varredura 14).
    const chaveEmissao = normalizarChaveEmissaoDocumento(
      request.body?.chaveEmissao,
    );
    if (chaveEmissao) {
      const jaEmitido = await prisma.documentoEmitido.findFirst({
        where: buscaDocumentoPorChaveEmissao(
          request.params.pacienteId,
          chaveEmissao,
        ),
        include: includeDocumento,
        orderBy: { createdAt: "desc" },
      });
      if (jaEmitido) {
        return response.status(200).json({
          mensagem:
            "Documento já emitido nesta tentativa; nenhum duplicado foi criado.",
          documento: enriquecerDocumento(jaEmitido),
          jaEmitido: true,
        });
      }
    }

    const [paciente, modelo] = await Promise.all([
      buscarPaciente(request.params.pacienteId),
      buscarModelo(modeloId),
    ]);
    const profissional = await resolverProfissionalDocumento(request, paciente, modelo);

    const camposAdicionais =
      normalizarCamposAdicionaisDocumento(
        request.body?.camposAdicionais,
      );

    const dataEmissao = new Date();
    const codigo = gerarCodigoDocumento();

    const identidadeClinica = identidadeClinicaDeContexto(request);
    const nomeClinica = identidadeClinica.nome;

    const valoresAutomaticos =
      construirValoresAutomaticosDocumento({
        paciente,
        profissional,
        codigo,
        data: dataEmissao,
        nomeClinica,
        identidadeClinica,
      });

    const parametros =
      Array.isArray(
        modelo.parametros,
      )
        ? modelo.parametros
        : [];

    // Modelo clínico sem o campo estruturado não emite texto
    // genérico; variável essencial sem valor bloqueia nomeando o
    // que falta (varredura 13). Marcadores do conteúdo contam,
    // não só a lista de parâmetros gravada (legado incompleto).
    validarConteudoModeloClinico(modelo);
    const variaveisFaltantes = variaveisNaoResolvidasDocumento({
      modelo,
      valoresAutomaticos,
      camposAdicionais,
    });
    if (variaveisFaltantes.length > 0) {
      const erro = criarErro(
        `Não foi possível emitir: falta ${variaveisFaltantes
          .map(rotuloVariavelDocumento)
          .join(", ")}.`,
        422,
      );
      erro.codigo = "VARIAVEIS_DOCUMENTO_FALTANTES";
      erro.variaveisFaltantes = variaveisFaltantes;
      throw erro;
    }

    const valoresUtilizados = {
      ...camposAdicionais,
      ...valoresAutomaticos,
    };

    const conteudoHtml = renderizarModeloDocumento({
      modelo,
      valoresAutomaticos,
      camposAdicionais,
    });

    const titulo = texto(
      request.body?.titulo,
      modelo.nome,
    );

    const hashDocumento =
      createHash("sha256")
        .update(
          conteudoHtml,
          "utf8",
        )
        .digest("hex");

    const documento =
      await prisma.documentoEmitido.create({
        data: {
          modeloId: modelo.id,

          modeloVersao:
            modelo.versaoAtual,

          tipoDocumentoId:
            modelo.tipoDocumentoId,

          pacienteId:
            paciente.id,

          profissionalId:
            profissional?.id ||
            null,

          titulo,
          conteudoHtml,

          dadosSnapshot: {
            paciente,
            profissional,
            clinica:
              configuracaoClinicaExibicao(
                identidadeClinica,
              ),

            camposAdicionais,
            valoresUtilizados,

            modelo: {
              id: modelo.id,
              nome: modelo.nome,
              versao:
                modelo.versaoAtual,
            },

            modeloNome: modelo.nome,

            codigoDocumento:
              codigo,

            ...(chaveEmissao ? { chaveEmissao } : {}),

            emitidoEm:
              dataEmissao.toISOString(),
          },

          parametros,

          status: "EMITIDO",

          hashDocumento,

          exigeAssinaturaPaciente:
            modelo
              .exigeAssinaturaPaciente,

          exigeAssinaturaProfissional:
            modelo
              .exigeAssinaturaProfissional,

          emitidoEm:
            dataEmissao,
        },

        include:
          includeDocumento,
      });

    // Entrada própria e visível (varredura 10): atestado/receita da
    // Harmonização não aparecia na auditoria. Uma entrada por ação
    // (dedupe central suprime a do middleware geral).
    await registrarAuditoria({
      request,
      acao: "EMITIR",
      modulo: "DOCUMENTOS_PACIENTE",
      entidade: entidadeDocumentoAuditoria(documento, modelo),
      entidadeId: documento.id,
      descricao: `${modelo.tipoDocumento?.nome || titulo} emitido para ${paciente.nome}.`,
      dadosNovos: {
        documentoId: documento.id,
        tipoDocumento: modelo.tipoDocumento?.nome || null,
        modeloNome: modelo.nome,
        nomeRegistro: titulo,
        categoriaDocumento: modelo.tipoDocumento?.categoriaDocumento || null,
        pacienteId: paciente.id,
        pacienteNome: paciente.nome,
        profissionalId: profissional?.id || null,
        areaSistema: obterAreaAtivaContexto(),
      },
    });

    return response
      .status(201)
      .json({
        mensagem:
          "Documento emitido e vinculado ao paciente.",

        documento: enriquecerDocumento(documento),
      });
  }
  catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

// Busca no catálogo de medicamentos em Documentos nas DUAS áreas
// (varredura 13): seed idempotente sob demanda (clínica existente
// inclusive) e busca sem acento. Texto livre continua aceito na
// receita — o catálogo só preenche a identificação.
export async function buscarMedicamentosDocumentos(request, response) {
  try {
    await buscarPaciente(request.params.pacienteId);
    const areaSistema = obterAreaAtivaContexto();
    await garantirCatalogoMedicamentos(prisma, areaSistema);
    const termo = texto(request.query?.busca, "");
    const limite = Math.min(
      Math.max(Number(request.query?.limite) || 20, 1),
      50,
    );
    const medicamentos = await prisma.medicamentoCatalogo.findMany({
      where: { areaSistema, ativo: true },
      orderBy: [{ nome: "asc" }, { concentracao: "asc" }],
      ...(termo ? {} : { take: limite }),
      select: {
        id: true,
        nome: true,
        nomeComercial: true,
        principioAtivo: true,
        apresentacao: true,
        concentracao: true,
        formaFarmaceutica: true,
        fabricante: true,
        viaAdministracaoPadrao: true,
        registroSanitario: true,
        fonte: true,
        codigoFonte: true,
      },
    });
    const filtrados = filtrarPorBuscaSemAcento(medicamentos, termo, [
      "nome",
      "nomeComercial",
      "principioAtivo",
      "concentracao",
      "fabricante",
    ]).slice(0, limite);
    return response.json({ medicamentos: filtrados, total: filtrados.length });
  } catch (error) {
    return responderErro(error, response);
  }
}

export async function cancelarDocumentoPaciente(
  request,
  response,
) {
  try {
    const documentoAtual =
      await prisma.documentoEmitido.findUnique({
        where: {
          id: request.params.id,
        },
      });

    if (!documentoAtual) {
      throw criarErro(
        "Documento não encontrado.",
        404,
      );
    }

    const jaCancelado = documentoAtual.status === "CANCELADO";
    const motivo = texto(request.body?.motivo, "") || null;

    // Cancelar o documento cancela a prescrição ligada (varredura 12):
    // antes a prescrição continuava EMITIDA/ASSINADA com o documento
    // cancelado. Idempotente: documento já cancelado só repara a
    // sincronização, sem auditar de novo.
    const documento = await prisma.$transaction(async (transaction) => {
      const atualizado = jaCancelado
        ? await transaction.documentoEmitido.findUnique({
            where: { id: documentoAtual.id },
            include: includeDocumento,
          })
        : await transaction.documentoEmitido.update({
            where: { id: documentoAtual.id },
            data: { status: "CANCELADO" },
            include: includeDocumento,
          });
      await transaction.prescricaoOdontologica.updateMany({
        where: {
          documentoEmitidoId: documentoAtual.id,
          status: { in: ["EMITIDA", "ASSINADA"] },
        },
        data: {
          status: "CANCELADA",
          canceladaEm: new Date(),
          ...(motivo ? { motivoCancelamento: motivo } : {}),
        },
      });
      return atualizado;
    });

    if (jaCancelado) {
      if (request && typeof request === "object") {
        request.auditoriaSuprimida = true;
      }
      return response.json({
        mensagem: "O documento já estava cancelado.",
        documento: enriquecerDocumento(documento),
      });
    }

    await registrarAuditoria({
      request,
      acao: "CANCELAR",
      modulo: "DOCUMENTOS_PACIENTE",
      entidade: entidadeDocumentoAuditoria(documento),
      entidadeId: documento.id,
      descricao: `${documento.tipoDocumento?.nome || documento.titulo || "Documento"} cancelado.`,
      dadosNovos: {
        documentoId: documento.id,
        status: documento.status,
        nomeRegistro: documento.titulo || documento.tipoDocumento?.nome || null,
        modeloNome: nomeModeloDocumento(documento),
      },
    });

    return response.json({
      mensagem:
        "Documento cancelado. O registro foi preservado no histórico.",
      documento: enriquecerDocumento(documento),
    });
  }
  catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}
