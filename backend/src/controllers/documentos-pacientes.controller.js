import { montarRegistroProfissional } from "../utils/registro-profissional.js";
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

import {
  identidadeClinicaDeContexto,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";
import {
  garantirModelosPadraoArea,
} from "../services/seed-documentos-prescritor.js";
import {
  escopoVisivelNaArea,
} from "../lib/escopo-area.js";

// Identidade real da clínica (varredura 8) nas variáveis automáticas
// dos modelos (clinica.nome etc.): nome do tenant/painel do dono
// vence nomeSistema genérico; endereço/telefone/CNPJ só quando
// cadastrados — omitidos (vazio) em vez de cidade presumida.
function configuracaoClinicaExibicao(identidade) {
  const resolvida =
    identidade && typeof identidade === "object"
      ? identidade
      : resolverIdentidadeClinica({
          configuracaoClinica: { nomeSistema: identidade },
        });
  return {
    nome: resolvida.nome,
    cnpj: resolvida.cnpj || "",
    endereco:
      resolvida.endereco ||
      [resolvida.cidade, resolvida.estado].filter(Boolean).join(" - "),
    telefone: resolvida.telefone || "",
    cidade: resolvida.cidade || "",
    estado: resolvida.estado || "",
    subtituloArea: resolvida.subtituloArea || "",
    linhaContato: resolvida.linhaContato || "",
    enderecoCompleto: resolvida.enderecoCompleto || "",
  };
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

function escaparHtml(
  valor,
) {
  return String(
    valor ?? "",
  )
    .replace(
      /&/g,
      "&amp;",
    )
    .replace(
      /</g,
      "&lt;",
    )
    .replace(
      />/g,
      "&gt;",
    )
    .replace(
      /"/g,
      "&quot;",
    )
    .replace(
      /'/g,
      "&#039;",
    )
    .replace(
      /\r?\n/g,
      "<br>",
    );
}

function sanitizarHtmlBasico(
  html,
) {
  return String(
    html ?? "",
  )
    .replace(
      /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
      "",
    )
    .replace(
      /<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi,
      "",
    )
    .replace(
      /<object[\s\S]*?>[\s\S]*?<\/object>/gi,
      "",
    )
    .replace(
      /<embed[\s\S]*?>/gi,
      "",
    )
    .replace(
      /\son[a-z]+\s*=\s*"[^"]*"/gi,
      "",
    )
    .replace(
      /\son[a-z]+\s*=\s*'[^']*'/gi,
      "",
    )
    .replace(
      /\son[a-z]+\s*=\s*[^\s>]+/gi,
      "",
    )
    .replace(
      /(href|src)\s*=\s*["']javascript:[^"']*["']/gi,
      '$1="#"',
    );
}

function formatarData(
  data,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    },
  ).format(
    data,
  );
}

function formatarDataExtenso(
  data,
  cidade = null,
) {
  const dataFormatada =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/Sao_Paulo",
      },
    ).format(
      data,
    );

  // Cidade só quando cadastrada de verdade (nunca presumida).
  return cidade ? `${cidade}, ${dataFormatada}` : dataFormatada;
}

function calcularIdade(
  dataNascimento,
) {
  if (!dataNascimento) {
    return "Não informado";
  }

  const nascimento = new Date(
    dataNascimento,
  );

  if (
    Number.isNaN(
      nascimento.getTime(),
    )
  ) {
    return "Não informado";
  }

  const hoje = new Date();

  let idade =
    hoje.getFullYear() -
    nascimento.getFullYear();

  const aniversarioPendente =
    hoje.getMonth() <
      nascimento.getMonth() ||
    (
      hoje.getMonth() ===
        nascimento.getMonth() &&
      hoje.getDate() <
        nascimento.getDate()
    );

  if (aniversarioPendente) {
    idade -= 1;
  }

  return `${Math.max(idade, 0)} anos`;
}

function obterPrimeiroNome(
  nome,
) {
  return texto(
    nome,
  ).split(
    /\s+/,
  )[0];
}

function montarEndereco(
  paciente,
) {
  const ruaNumero = [
    paciente.rua,
    paciente.numero,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    ruaNumero,
    paciente.bairro,
    paciente.cidade,
    paciente.estado,
    paciente.cep,
    paciente.complemento,
  ]
    .filter(Boolean)
    .join(" - ") ||
    "Não informado";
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

function normalizarCamposAdicionais(
  entrada,
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(
      entrada,
    ).map(
      ([
        chave,
        valor,
      ]) => [
        String(chave).trim(),
        String(valor ?? "").trim(),
      ],
    ),
  );
}


function construirValoresAutomaticos({
  paciente,
  profissional,
  codigo,
  data,
  nomeClinica,
  identidadeClinica = null,
}) {
  const clinica = configuracaoClinicaExibicao(
    identidadeClinica || nomeClinica,
  );
  return {
    "paciente.nome":
      texto(paciente.nome),

    "paciente.primeiro_nome":
      obterPrimeiroNome(
        paciente.nome,
      ),

    "paciente.cpf":
      texto(paciente.cpf),

    "paciente.rg":
      texto(paciente.rg),

    "paciente.data_nascimento":
      paciente.dataNascimento
        ? formatarData(
            paciente.dataNascimento,
          )
        : "Não informado",

    "paciente.idade":
      calcularIdade(
        paciente.dataNascimento,
      ),

    "paciente.telefone":
      texto(paciente.telefone),

    "paciente.whatsapp":
      texto(paciente.whatsapp),

    "paciente.email":
      texto(paciente.email),

    "paciente.endereco":
      montarEndereco(paciente),

    "paciente.cidade":
      texto(paciente.cidade),

    "paciente.estado":
      texto(paciente.estado),

    "profissional.nome":
      texto(profissional?.nome),

    "profissional.email":
      texto(profissional?.email),

    "profissional.conselho":
      texto(
        profissional
          ?.conselhoProfissional,
        "",
      ),

    "profissional.numero_registro":
      texto(
        profissional
          ?.numeroRegistroProfissional,
        "",
      ),

    "profissional.uf_registro":
      texto(
        profissional
          ?.ufRegistroProfissional,
        "",
      ),

    "profissional.especialidade":
      texto(
        profissional
          ?.especialidadeProfissional,
        "",
      ),

    "profissional.registro":
      montarRegistroProfissional(
        profissional,
      ),

    "profissional.cro":
      montarRegistroProfissional(
        profissional,
      ),

    "clinica.nome": clinica.nome,

    "clinica.cnpj": clinica.cnpj,

    "clinica.endereco": clinica.endereco,

    "clinica.telefone": clinica.telefone,

    "clinica.cidade": clinica.cidade,

    "clinica.estado": clinica.estado,

    "clinica.subtitulo": clinica.subtituloArea,

    "clinica.linha_contato": clinica.linhaContato,

    "clinica.endereco_completo": clinica.enderecoCompleto,

    "documento.data":
      formatarData(data),

    "documento.data_extenso":
      formatarDataExtenso(data, clinica.cidade || null),

    "documento.codigo":
      codigo,

    "assinatura.paciente":
      "________________________________________",

    "assinatura.profissional":
      "________________________________________",
  };
}

function preencherConteudo(
  conteudoHtml,
  valores,
) {
  const conteudoSanitizado =
    sanitizarHtmlBasico(
      conteudoHtml,
    );

  return conteudoSanitizado.replace(
    /\{\{([a-zA-Z0-9_.-]+)\}\}/g,
    (
      marcador,
      chave,
    ) => {
      if (
        !Object.prototype
          .hasOwnProperty
          .call(
            valores,
            chave,
          )
      ) {
        return marcador;
      }

      return escaparHtml(
        valores[chave],
      );
    },
  );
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
        "Selecione o profissional prescritor antes de emitir receita/atestado.",
        422,
      );
      erro.codigo = "PRESCRITOR_OBRIGATORIO";
      throw erro;
    }
    if (!profissionalTemRegistroPrescritor(resolvido)) {
      const erro = criarErro(
        "O profissional prescritor precisa de conselho e número de registro completos para emitir receita/atestado. Complete o cadastro em Usuários ou escolha outro profissional.",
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
    categoria === "receita" ||
    categoria === "atestado"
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

// Prévia = conteudoHtml do modelo SELECIONADO com parâmetros
// substituídos (varredura 12). Nunca declaração genérica no lugar do
// atestado: o HTML devolvido é o do modelo pedido, e modeloNome/
// tipoDocumento acompanham para a tela provar o que está mostrando.
// Campo livre ainda não preenchido fica como {{campo}} visível na
// prévia e listado em camposFaltantes; a emissão continua exigindo
// todos preenchidos.
export function montarPreviaDocumento({
  modelo,
  paciente,
  profissional = null,
  camposAdicionais = {},
  identidadeClinica = null,
  data = new Date(),
  codigo = "PRÉVIA",
}) {
  const valoresAutomaticos = construirValoresAutomaticos({
    paciente,
    profissional,
    codigo,
    data,
    nomeClinica: identidadeClinica?.nome,
    identidadeClinica,
  });
  const adicionais = normalizarCamposAdicionais(camposAdicionais);
  const parametros = Array.isArray(modelo.parametros)
    ? modelo.parametros
    : [];
  const camposFaltantes = parametros.filter(
    (chave) =>
      !Object.prototype.hasOwnProperty.call(valoresAutomaticos, chave) &&
      !String(adicionais[chave] ?? "").trim(),
  );
  const conteudoHtml = preencherConteudo(modelo.conteudoHtml, {
    ...adicionais,
    ...valoresAutomaticos,
  });
  return {
    modeloId: modelo.id,
    modeloNome: modelo.nome,
    modeloVersao: modelo.versaoAtual,
    tipoDocumento: modelo.tipoDocumento || null,
    parametros,
    camposFaltantes,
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

    const [paciente, modelo] = await Promise.all([
      buscarPaciente(request.params.pacienteId),
      buscarModelo(modeloId),
    ]);
    const profissional = await resolverProfissionalDocumento(request, paciente, modelo);

    const camposAdicionais =
      normalizarCamposAdicionais(
        request.body?.camposAdicionais,
      );

    const dataEmissao = new Date();
    const codigo = gerarCodigoDocumento();

    const identidadeClinica = identidadeClinicaDeContexto(request);
    const nomeClinica = identidadeClinica.nome;

    const valoresAutomaticos =
      construirValoresAutomaticos({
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

    const camposFaltantes =
      parametros.filter(
        (chave) => {
          const automatico =
            Object.prototype
              .hasOwnProperty
              .call(
                valoresAutomaticos,
                chave,
              );

          const adicional =
            String(
              camposAdicionais[chave] ??
              "",
            ).trim();

          return (
            !automatico &&
            !adicional
          );
        },
      );

    if (
      camposFaltantes.length > 0
    ) {
      throw criarErro(
        `Preencha os campos: ${camposFaltantes.join(", ")}.`,
        422,
      );
    }

    // Varredura 9: campo adicional NUNCA sobrescreve valor automático
    // (o preview mandava profissional.registro="Não informado" e
    // apagava o CRO/CRBM real do profissional escolhido).
    const valoresUtilizados = {
      ...camposAdicionais,
      ...valoresAutomaticos,
    };

    const conteudoHtml =
      preencherConteudo(
        modelo.conteudoHtml,
        valoresUtilizados,
      );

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
