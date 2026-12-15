import prisma from "../lib/prisma-multiarea.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { garantirModelosPadraoArea } from "../services/seed-documentos-prescritor.js";
import { validarConteudoModeloClinico } from "../services/documentos-modelo-renderizacao.service.js";
import {
  comSeloEscopoArea,
  escopoVisivelNaArea,
  resolverEscopoArea,
} from "../lib/escopo-area.js";

// Filtro de área ÚNICO (varredura 12): quem decide visibilidade é o
// backend pelo escopo gravado — proxy multi-área lista modelo da área
// ativa + Ambas (null). Inferência por nome NÃO esconde mais modelo:
// "Atestado Odontológico" customizado gravado na Harmonização/Ambas
// aparece onde foi gravado; nome é só texto, área é o campo.

function comSeloModelo(modelo, areaAtiva) {
  if (!modelo) return modelo;
  const selo = comSeloEscopoArea(
    { areaSistema: modelo.areaSistema ?? null },
    areaAtiva,
  );
  return {
    ...modelo,
    areaSistemaRotulo: selo.areaSistemaRotulo,
    escopoArea: selo.escopoArea,
    origemEscopo: selo.origemEscopo,
    compartilhadoAmbas: selo.compartilhadoAmbas,
    tipoDocumento: modelo.tipoDocumento
      ? comSeloEscopoArea(modelo.tipoDocumento, areaAtiva)
      : modelo.tipoDocumento,
  };
}

function possui(objeto, propriedade) {
  return Object.prototype.hasOwnProperty.call(
    objeto,
    propriedade,
  );
}

function textoOuNull(valor) {
  if (valor === undefined || valor === null) {
    return null;
  }

  const texto = String(valor).trim();

  return texto || null;
}

function textoObrigatorio(valor, rotulo) {
  const texto = textoOuNull(valor);

  if (!texto) {
    const erro = new Error(`Informe ${rotulo}.`);
    erro.status = 422;
    throw erro;
  }

  return texto;
}

function converterBooleano(valor, padrao = false) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return padrao;
  }

  if (typeof valor === "boolean") {
    return valor;
  }

  const texto = String(valor)
    .trim()
    .toLowerCase();

  if (["true", "1", "sim"].includes(texto)) {
    return true;
  }

  if (["false", "0", "nao", "não"].includes(texto)) {
    return false;
  }

  const erro = new Error("Valor booleano inválido.");
  erro.status = 422;
  throw erro;
}

function extrairParametros(conteudoHtml) {
  const encontrados =
    String(conteudoHtml || "").match(
      /\{\{[a-zA-Z0-9_.-]+\}\}/g,
    ) || [];

  return [
    ...new Set(
      encontrados.map((item) =>
        item
          .replace("{{", "")
          .replace("}}", ""),
      ),
    ),
  ].sort();
}

function prepararMargens(margens) {
  const resultado = {
    superior: 20,
    direita: 20,
    inferior: 20,
    esquerda: 20,
  };

  if (
    !margens ||
    typeof margens !== "object" ||
    Array.isArray(margens)
  ) {
    return resultado;
  }

  for (const campo of Object.keys(resultado)) {
    const numero = Number(margens[campo]);

    if (
      Number.isFinite(numero) &&
      numero >= 0 &&
      numero <= 100
    ) {
      resultado[campo] = numero;
    }
  }

  return resultado;
}

function prepararDados(entrada, atual = null) {
  const nome = possui(entrada, "nome")
    ? textoObrigatorio(entrada.nome, "o nome do modelo")
    : atual?.nome;

  const tipoDocumentoId = possui(
    entrada,
    "tipoDocumentoId",
  )
    ? textoObrigatorio(
        entrada.tipoDocumentoId,
        "o tipo do documento",
      )
    : atual?.tipoDocumentoId;

  const conteudoHtml = possui(entrada, "conteudoHtml")
    ? textoObrigatorio(
        entrada.conteudoHtml,
        "o conteúdo do documento",
      )
    : atual
      ? atual.conteudoHtml
      : textoObrigatorio(undefined, "o conteúdo do documento");

  return {
    nome,
    tipoDocumentoId,
    conteudoHtml,
    // Área gravada explicitamente (varredura 12): payload "AMBAS" vira
    // null (compartilhado), área válida é a ativa (travada), ausente
    // nasce na área ativa e edição sem área mantém o escopo atual.
    // Nunca depende de proxy/default silencioso.
    areaSistema: resolverEscopoArea({
      entrada,
      areaAtiva: obterAreaAtivaContexto(),
      escopoAtual: atual?.areaSistema ?? null,
      criacao: !atual,
    }),
    parametros: extrairParametros(conteudoHtml),

    descricao: possui(entrada, "descricao")
      ? textoOuNull(entrada.descricao)
      : atual?.descricao || null,

    cabecalhoHtml: possui(entrada, "cabecalhoHtml")
      ? textoOuNull(entrada.cabecalhoHtml)
      : atual?.cabecalhoHtml || null,

    rodapeHtml: possui(entrada, "rodapeHtml")
      ? textoOuNull(entrada.rodapeHtml)
      : atual?.rodapeHtml || null,

    orientacao: possui(entrada, "orientacao")
      ? textoOuNull(entrada.orientacao) || "RETRATO"
      : atual?.orientacao || "RETRATO",

    tamanhoPapel: possui(entrada, "tamanhoPapel")
      ? textoOuNull(entrada.tamanhoPapel) || "A4"
      : atual?.tamanhoPapel || "A4",

    margens: possui(entrada, "margens")
      ? prepararMargens(entrada.margens)
      : prepararMargens(atual?.margens),

    exigeAssinaturaPaciente: possui(
      entrada,
      "exigeAssinaturaPaciente",
    )
      ? converterBooleano(
          entrada.exigeAssinaturaPaciente,
          false,
        )
      : atual?.exigeAssinaturaPaciente || false,

    exigeAssinaturaProfissional: possui(
      entrada,
      "exigeAssinaturaProfissional",
    )
      ? converterBooleano(
          entrada.exigeAssinaturaProfissional,
          false,
        )
      : atual?.exigeAssinaturaProfissional || false,

    ativo: possui(entrada, "ativo")
      ? converterBooleano(entrada.ativo, true)
      : atual?.ativo ?? true,
  };
}

const includeModelo = {
  tipoDocumento: {
    select: {
      id: true,
      nome: true,
      codigo: true,
      areaSistema: true,
      categoriaDocumento: true,
      aplicacao: true,
      exigeAssinatura: true,
      assinaturaPaciente: true,
      assinaturaProfissional: true,
      ativo: true,
    },
  },

  criadoPor: {
    select: {
      id: true,
      nome: true,
      email: true,
    },
  },

  _count: {
    select: {
      versoes: true,
      documentos: true,
    },
  },
};

async function validarTipoDocumento(tipoDocumentoId) {
  const tipoDocumento =
    await prisma.tipoDocumento.findFirst({
      where: {
        id: tipoDocumentoId,
        deletedAt: null,
        ativo: true,
      },

      select: {
        id: true, nome: true, codigo: true, categoriaDocumento: true, areaSistema: true,
        assinaturaPaciente: true, assinaturaProfissional: true,
      },
    });

  if (
    tipoDocumento &&
    !escopoVisivelNaArea(
      tipoDocumento.areaSistema,
      obterAreaAtivaContexto(),
    )
  ) {
    const erro = new Error(
      "O tipo de documento selecionado pertence à outra área.",
    );
    erro.status = 422;
    erro.codigo = "TIPO_DOCUMENTO_OUTRA_AREA";
    throw erro;
  }
  if (!tipoDocumento) {
    const erro = new Error(
      "O tipo de documento selecionado não existe ou está inativo.",
    );

    erro.status = 422;
    throw erro;
  }

  return tipoDocumento;
}

// Modelo Ambas precisa de tipo Ambas: com tipo de uma área só, o
// modelo apareceria nas duas áreas mas só emitiria numa (o tipo
// bloqueia a outra) — exatamente o "modelo some" da varredura 12.
function validarCompatibilidadeAreaModeloTipo(dados, tipoDocumento) {
  if (dados.areaSistema === null && tipoDocumento.areaSistema) {
    const erro = new Error(
      "Modelo para Ambas as áreas precisa de um tipo de documento também Ambas. Escolha um tipo compartilhado ou grave o modelo só na área ativa.",
    );
    erro.status = 422;
    erro.codigo = "MODELO_AMBAS_TIPO_DE_AREA";
    throw erro;
  }
}

// Unicidade (nome, área) também para Ambas: no banco, null não
// conflita com null, então a trava de duplicidade é aqui.
async function validarNomeModeloUnico(dados, ignorarId = null) {
  const existente = await prisma.modeloDocumento.findFirst({
    where: {
      nome: dados.nome,
      areaSistema: dados.areaSistema,
      deletedAt: null,
      ...(ignorarId ? { id: { not: ignorarId } } : {}),
    },
    select: { id: true },
  });
  if (existente) {
    const erro = new Error(
      "Já existe um modelo de documento com este nome nesta área.",
    );
    erro.status = 409;
    erro.codigo = "MODELO_DOCUMENTO_NOME_DUPLICADO";
    throw erro;
  }
}

function responderErro(error, response) {
  console.error(
    "Erro em Modelos de Documentos:",
    error,
  );

  if (error?.code === "P2002") {
    return response.status(409).json({
      erro:
        "Já existe um modelo de documento com este nome.",
    });
  }

  if (error?.code === "P2025") {
    return response.status(404).json({
      erro: "Modelo de documento não encontrado.",
    });
  }

  return response
    .status(error?.status || 500)
    .json({
      erro:
        error?.message ||
        "Não foi possível concluir a operação.",
      ...(error?.codigo ? { codigo: error.codigo } : {}),
    });
}

export async function listarModelosDocumentos(
  request,
  response,
) {
  try {
    const pagina = Math.max(
      Number.parseInt(
        String(request.query.pagina || 1),
        10,
      ) || 1,
      1,
    );

    // Sem teto silencioso de 100 (varredura 12): limite explícito até
    // 1000 e total/totalPaginas sempre devolvidos para paginar tudo.
    const LIMITE_MAXIMO_MODELOS = 1000;
    const limite = Math.min(
      Math.max(
        Number.parseInt(
          String(request.query.limite || 20),
          10,
        ) || 20,
        1,
      ),
      LIMITE_MAXIMO_MODELOS,
    );

    const busca = textoOuNull(request.query.busca);

    const tipoDocumentoId = textoOuNull(
      request.query.tipoDocumentoId,
    );

    const where = {
      deletedAt: null,
    };

    // Busca sem acento em memória (varredura 10).

    if (tipoDocumentoId) {
      where.tipoDocumentoId = tipoDocumentoId;
    }

    if (
      request.query.ativo !== undefined &&
      request.query.ativo !== ""
    ) {
      where.ativo = converterBooleano(
        request.query.ativo,
        true,
      );
    }

    // Modelos padrão completos da área ativa sempre listáveis
    // (varredura 12): atestado, receituário, exames, consentimento,
    // declaração, recibo (+ fórmula na Odontologia), clínica existente
    // inclusive. Falha de seed é erro visível, nunca lista vazia.
    await garantirModelosPadraoArea(prisma, obterAreaAtivaContexto());

    const encontrados = await prisma.modeloDocumento.findMany({
      where,
      include: includeModelo,
      orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    });
    const areaAtiva = obterAreaAtivaContexto();
    const visiveis = filtrarPorBuscaSemAcento(
      encontrados,
      busca,
      ["nome", "descricao", (modelo) => modelo.tipoDocumento?.nome],
    );
    const total = visiveis.length;
    const itens = visiveis
      .slice((pagina - 1) * limite, pagina * limite)
      .map((modelo) => comSeloModelo(modelo, areaAtiva));

    return response.json({
      itens,

      paginacao: {
        pagina,
        limite,
        limiteMaximo: LIMITE_MAXIMO_MODELOS,
        total,
        totalPaginas: Math.max(
          Math.ceil(total / limite),
          1,
        ),
      },
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function buscarModeloDocumento(
  request,
  response,
) {
  try {
    const modelo =
      await prisma.modeloDocumento.findFirst({
        where: {
          id: request.params.id,
          deletedAt: null,
        },

        include: {
          ...includeModelo,

          versoes: {
            orderBy: {
              numero: "desc",
            },

            include: {
              criadoPor: {
                select: {
                  id: true,
                  nome: true,
                },
              },
            },
          },
        },
      });

    if (!modelo) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }

    return response.json({
      modelo: comSeloModelo(modelo, obterAreaAtivaContexto()),
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function criarModeloDocumento(
  request,
  response,
) {
  try {
    const dados = prepararDados(request.body);

    const tipoDocumento =
      await validarTipoDocumento(
        dados.tipoDocumentoId,
      );

    validarCompatibilidadeAreaModeloTipo(dados, tipoDocumento);
    // Modelo clínico sem o campo estruturado do tipo não nasce nem
    // é editado em silêncio (varredura 13): receituário antigo com
    // texto genérico de declaração aponta o que falta ao salvar.
    validarConteudoModeloClinico({ ...dados, tipoDocumento });
    await validarNomeModeloUnico(dados);

    if (
      !possui(
        request.body,
        "exigeAssinaturaPaciente",
      )
    ) {
      dados.exigeAssinaturaPaciente =
        tipoDocumento.assinaturaPaciente;
    }

    if (
      !possui(
        request.body,
        "exigeAssinaturaProfissional",
      )
    ) {
      dados.exigeAssinaturaProfissional =
        tipoDocumento.assinaturaProfissional;
    }

    const usuarioId = request.usuario?.id || null;

    const modelo = await prisma.$transaction(
      async (transaction) => {
        const criado =
          await transaction.modeloDocumento.create({
            data: {
              ...dados,
              versaoAtual: 1,
              criadoPorId: usuarioId,
            },
          });

        await transaction.modeloDocumentoVersao.create({
          data: {
            modeloId: criado.id,
            numero: 1,
            conteudoHtml: criado.conteudoHtml,
            parametros: criado.parametros,
            cabecalhoHtml: criado.cabecalhoHtml,
            rodapeHtml: criado.rodapeHtml,
            criadoPorId: usuarioId,
          },
        });

        return transaction.modeloDocumento.findUnique({
          where: {
            id: criado.id,
          },

          include: includeModelo,
        });
      },
    );

    return response.status(201).json({
      mensagem:
        "Modelo de documento criado com sucesso.",

      modelo: comSeloModelo(modelo, obterAreaAtivaContexto()),
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function atualizarModeloDocumento(
  request,
  response,
) {
  try {
    const atual =
      await prisma.modeloDocumento.findFirst({
        where: {
          id: request.params.id,
          deletedAt: null,
        },
        include: includeModelo,
      });

    if (!atual) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }

    const dados = prepararDados(
      request.body,
      atual,
    );

    const tipoDocumentoAtualizado = await validarTipoDocumento(
      dados.tipoDocumentoId,
    );

    if (
      possui(request.body, "areaSistema") ||
      possui(request.body, "tipoDocumentoId")
    ) {
      validarCompatibilidadeAreaModeloTipo(
        dados,
        tipoDocumentoAtualizado,
      );
    }
    validarConteudoModeloClinico({
      ...dados,
      tipoDocumento: tipoDocumentoAtualizado,
    });
    await validarNomeModeloUnico(dados, atual.id);

    const usuarioId = request.usuario?.id || null;
    const proximaVersao = atual.versaoAtual + 1;

    const modelo = await prisma.$transaction(
      async (transaction) => {
        const atualizado =
          await transaction.modeloDocumento.update({
            where: {
              id: atual.id,
            },

            data: {
              ...dados,
              versaoAtual: proximaVersao,
            },
          });

        await transaction.modeloDocumentoVersao.create({
          data: {
            modeloId: atualizado.id,
            numero: proximaVersao,
            conteudoHtml: atualizado.conteudoHtml,
            parametros: atualizado.parametros,
            cabecalhoHtml: atualizado.cabecalhoHtml,
            rodapeHtml: atualizado.rodapeHtml,
            criadoPorId: usuarioId,
          },
        });

        return transaction.modeloDocumento.findUnique({
          where: {
            id: atualizado.id,
          },

          include: includeModelo,
        });
      },
    );

    return response.json({
      mensagem:
        "Modelo atualizado e nova versão registrada.",

      modelo: comSeloModelo(modelo, obterAreaAtivaContexto()),
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function alterarStatusModeloDocumento(
  request,
  response,
) {
  try {
    const ativo = converterBooleano(
      request.body.ativo,
      true,
    );

    const atual = await prisma.modeloDocumento.findFirst({
      where: { id: request.params.id, deletedAt: null },
      include: includeModelo,
    });
    if (!atual) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }

    const modelo =
      await prisma.modeloDocumento.update({
        where: {
          id: request.params.id,
        },

        data: {
          ativo,
        },

        include: includeModelo,
      });

    return response.json({
      mensagem: ativo
        ? "Modelo ativado com sucesso."
        : "Modelo inativado com sucesso.",

      modelo,
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function excluirModeloDocumento(
  request,
  response,
) {
  try {
    const modelo =
      await prisma.modeloDocumento.findFirst({
        where: {
          id: request.params.id,
          deletedAt: null,
        },

        include: {
          ...includeModelo,
          _count: {
            select: {
              documentos: true,
            },
          },
        },
      });

    if (!modelo) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }

    if (modelo._count.documentos > 0) {
      await prisma.modeloDocumento.update({
        where: {
          id: modelo.id,
        },

        data: {
          ativo: false,
        },
      });

      return response.json({
        mensagem:
          "O modelo possui documentos emitidos e foi inativado.",
      });
    }

    await prisma.modeloDocumento.update({
      where: {
        id: modelo.id,
      },

      data: {
        deletedAt: new Date(),
        ativo: false,
      },
    });

    return response.status(204).send();
  }
  catch (error) {
    return responderErro(error, response);
  }
}

export async function listarVersoesModeloDocumento(
  request,
  response,
) {
  try {
    const modelo = await prisma.modeloDocumento.findFirst({
      where: { id: request.params.id, deletedAt: null },
      include: includeModelo,
    });
    if (!modelo) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }
    const itens =
      await prisma.modeloDocumentoVersao.findMany({
        where: {
          modeloId: request.params.id,
        },

        include: {
          criadoPor: {
            select: {
              id: true,
              nome: true,
            },
          },
        },

        orderBy: {
          numero: "desc",
        },
      });

    return response.json({
      itens,
    });
  }
  catch (error) {
    return responderErro(error, response);
  }
}