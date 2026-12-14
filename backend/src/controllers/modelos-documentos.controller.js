import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { garantirEstruturaDocumentoPrescritor } from "../services/seed-documentos-prescritor.js";
import {
  comSeloEscopoArea,
  escopoVisivelNaArea,
  inferirAreaInequivocaPorTexto,
  normalizarAreaSistema,
  registroLegadoDeOutraArea,
  rotuloAreaSistema,
} from "../lib/escopo-area.js";

// Modelo visível nesta área (varredura 9): a área do modelo é
// estrita, mas legado nasceu com o default HARMONIZACAO mesmo sendo
// de Odontologia — nome do modelo/tipo ou tipo com área definida
// provam a outra área e tiram o modelo da listagem/uso daqui.
// Ambas só existe no tipo (null = compartilhado/legado, com selo).
function modeloDeOutraArea(modelo, areaAtiva) {
  const ativa = normalizarAreaSistema(areaAtiva);
  if (!ativa || !modelo) return false;
  const areaModelo = normalizarAreaSistema(modelo.areaSistema);
  if (areaModelo && areaModelo !== ativa) return true;
  const tipo = modelo.tipoDocumento || null;
  if (tipo) {
    const areaTipo = normalizarAreaSistema(tipo.areaSistema);
    if (areaTipo && areaTipo !== ativa) return true;
    if (registroLegadoDeOutraArea(tipo, ativa)) return true;
  }
  // Nome inequívoco da outra área vence o default legado do modelo.
  const inferida = inferirAreaInequivocaPorTexto(modelo.nome);
  return Boolean(inferida && inferida !== ativa);
}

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
        id: true, nome: true, codigo: true, areaSistema: true,
        assinaturaPaciente: true, assinaturaProfissional: true,
      },
    });

  if (
    tipoDocumento &&
    (!escopoVisivelNaArea(
      tipoDocumento.areaSistema,
      obterAreaAtivaContexto(),
    ) ||
      registroLegadoDeOutraArea(tipoDocumento, obterAreaAtivaContexto()))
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

    const limite = Math.min(
      Math.max(
        Number.parseInt(
          String(request.query.limite || 20),
          10,
        ) || 20,
        1,
      ),
      100,
    );

    const busca = textoOuNull(request.query.busca);

    const tipoDocumentoId = textoOuNull(
      request.query.tipoDocumentoId,
    );

    const where = {
      deletedAt: null,
    };

    if (busca) {
      where.OR = [
        {
          nome: {
            contains: busca,
            mode: "insensitive",
          },
        },
        {
          descricao: {
            contains: busca,
            mode: "insensitive",
          },
        },
        {
          tipoDocumento: {
            nome: {
              contains: busca,
              mode: "insensitive",
            },
          },
        },
      ];
    }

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

    // Atestado padrão da área ativa sempre listável p/ emissão
    // (clínica nova/migrada sem seed — varredura 8).
    await garantirEstruturaDocumentoPrescritor(
      prisma,
      obterAreaAtivaContexto() === "ODONTOLOGIA"
        ? "ATESTADO"
        : "ATESTADO_HARMONIZACAO",
    ).catch(() => null);

    const encontrados = await prisma.modeloDocumento.findMany({
      where,
      include: includeModelo,
      orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    });
    const areaAtiva = obterAreaAtivaContexto();
    const visiveis = encontrados.filter(
      (modelo) => !modeloDeOutraArea(modelo, areaAtiva),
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

    if (!modelo || modeloDeOutraArea(modelo, obterAreaAtivaContexto())) {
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

      modelo,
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

    if (!atual || modeloDeOutraArea(atual, obterAreaAtivaContexto())) {
      return response.status(404).json({
        erro: "Modelo de documento não encontrado.",
      });
    }

    const dados = prepararDados(
      request.body,
      atual,
    );

    await validarTipoDocumento(
      dados.tipoDocumentoId,
    );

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

      modelo,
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
    if (!atual || modeloDeOutraArea(atual, obterAreaAtivaContexto())) {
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

    if (!modelo || modeloDeOutraArea(modelo, obterAreaAtivaContexto())) {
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
    if (!modelo || modeloDeOutraArea(modelo, obterAreaAtivaContexto())) {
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