import prisma from "../lib/prisma.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { sanitizarDescricaoAuditoria } from "../utils/auditoria.js";
import { inferirAreaInequivocaPorTexto } from "../lib/escopo-area.js";

// Módulos exclusivos de uma área (varredura 5): Laboratório/Ortodontia
// não aparecem na Harmonização. O filtro usa a coluna areaSistema
// (varredura 5), o módulo exclusivo e o legado em dadosNovos.
export const MODULOS_EXCLUSIVOS_AREA = {
  // Exclusivos da Odontologia (varredura 11): prontuário/odontograma,
  // plano de tratamento e prescrição odontológica não aparecem na
  // Harmonização. Documento do paciente NÃO é exclusivo (atestado
  // da Harmonização precisa aparecer).
  ODONTOLOGIA: [
    "LABORATORIO_PROTESE", "ORTODONTIA", "PRONTUARIOS",
    "PLANOS_TRATAMENTO", "PRESCRICOES",
  ],
  HARMONIZACAO: [],
};
export const ROTULOS_AREA_AUDITORIA = {
  ODONTOLOGIA: "Odontologia",
  HARMONIZACAO: "Harmonização",
};
export const MODULOS_AUDITORIA = [
  "AGENDA", "PACIENTES", "CLINICA", "FINANCEIRO", "ORCAMENTOS",
  "ESTOQUE", "CADASTROS", "MARKETING", "LABORATORIO_PROTESE",
  "ORTODONTIA", "USUARIOS", "AUTENTICACAO", "ANAMNESES",
  "EVOLUCOES", "FOTOS", "WHATSAPP",
  // Módulos específicos (varredura 7); os genéricos acima seguem
  // para o legado e como filtro pai.
  "RECIBOS", "CONTAS_RECEBER", "CONTAS_PAGAR", "PRODUCAO_REPASSE",
  "FECHAMENTO_PROCEDIMENTO", "PRODUTOS", "MOVIMENTACOES_ESTOQUE",
  "ESTOQUE_PRODUTOS", "COMPRAS", "PROCEDIMENTOS", "CONVENIOS",
  "CATEGORIAS_PRODUTOS", "MARCAS_PRODUTOS", "UNIDADES_MEDIDA",
  "ORIGENS_PACIENTES", "SALAS_ATENDIMENTO", "EQUIPAMENTOS",
  "TIPOS_DOCUMENTOS", "MODELOS_DOCUMENTOS", "FORMAS_PAGAMENTO",
  // Gravados pelo middleware/controllers e ausentes do filtro
  // (varredura 11): filtrar por eles retornava vazio e a auditoria
  // "sumia" da tela.
  "PLANOS_TRATAMENTO", "PRESCRICOES", "DOCUMENTOS_PACIENTE",
  "PRONTUARIOS", "FICHA_INSUMOS",
];
export const MODULOS_PAI_AUDITORIA = {
  FINANCEIRO: [
    "FINANCEIRO", "RECIBOS", "CONTAS_RECEBER", "CONTAS_PAGAR",
    "PRODUCAO_REPASSE", "FECHAMENTO_PROCEDIMENTO",
  ],
  ESTOQUE: [
    "ESTOQUE", "PRODUTOS", "MOVIMENTACOES_ESTOQUE",
    "ESTOQUE_PRODUTOS", "COMPRAS",
  ],
  CADASTROS: [
    "CADASTROS", "PROCEDIMENTOS", "CONVENIOS", "CATEGORIAS_PRODUTOS",
    "MARCAS_PRODUTOS", "UNIDADES_MEDIDA", "ORIGENS_PACIENTES",
    "SALAS_ATENDIMENTO", "EQUIPAMENTOS", "TIPOS_DOCUMENTOS",
    "MODELOS_DOCUMENTOS", "FORMAS_PAGAMENTO", "FICHA_INSUMOS",
  ],
};
export function modulosFiltroAuditoria(modulo) {
  const normalizado = String(modulo || "").trim().toUpperCase();
  return MODULOS_PAI_AUDITORIA[normalizado] || [normalizado];
}

// Reversão de produção/repasse ao cancelar conta (varredura 15):
// a ação é UMA entrada, gravada no módulo da conta
// (CONTAS_RECEBER/FINANCEIRO) com o detalhe completo na descrição
// e em dadosNovos.producoesRevertidas. Filtrar por
// PRODUCAO_REPASSE precisa encontrar essa entrada — antes a busca
// por módulo retornava 0 e a reversão parecia não auditada.
export function registroAuditoriaTemReversaoProducaoRepasse(registro) {
  const revertidas = registro?.dadosNovos?.producoesRevertidas
    || registro?.dadosNovos?.producoesRevertidasCortesia;
  if (revertidas && Number(revertidas.quantidade) > 0) return true;
  return /produ[cç][aã]o\/repasse revertidos/i.test(
    String(registro?.descricao || ""),
  );
}

export function registroAuditoriaCorrespondeModulo(registro, modulo) {
  const normalizado = String(modulo || "").trim().toUpperCase();
  if (!normalizado) return true;
  if (modulosFiltroAuditoria(normalizado).includes(
    String(registro?.modulo || "").toUpperCase(),
  )) return true;
  return normalizado === "PRODUCAO_REPASSE"
    && registroAuditoriaTemReversaoProducaoRepasse(registro);
}
export function modulosAuditoriaDaArea(areaSistema) {
  const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  return MODULOS_AUDITORIA.filter((modulo) => !exclusivosOutra.includes(modulo));
}
export function auditoriaVisivelNaArea(registro, areaSistema) {
  if (!areaSistema) return true;
  const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  if (exclusivosOutra.includes(String(registro?.modulo || "").toUpperCase())) return false;
  const dados = registro?.dadosNovos && typeof registro.dadosNovos === "object"
    ? registro.dadosNovos
    : {};
  const areaGravada = registro?.areaSistema || dados.areaSistema;
  if (areaGravada && areaGravada !== areaSistema && areaGravada !== "AMBAS") return false;
  if (!areaGravada) {
    // Legado sem área gravada (varredura 12): se a descrição/entidade/
    // objeto prova inequivocamente a outra área (ex.: "Atestado
    // Odontológico emitido" na Harmonização), não vaza. Genérico sem
    // prova continua visível como legado Ambas.
    const inferida = inferirAreaInequivocaPorTexto(
      registro?.descricao,
      registro?.entidade,
      dados.tipoDocumento,
      dados.modeloNome,
      dados.nomeRegistro,
      dados.titulo,
    );
    if (inferida && inferida !== areaSistema) return false;
  }
  return true;
}
function sanitizarDadosAuditoria(dados) {
  if (!dados || typeof dados !== "object") return dados ?? null;
  if (Array.isArray(dados)) return dados.map(sanitizarDadosAuditoria);
  const saida = {};
  for (const [chave, valor] of Object.entries(dados)) {
    const normalizada = chave.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      ["hash", "hashdocumento", "hashconteudo", "codigoverificacao", "senha", "token"].includes(normalizada) &&
      typeof valor === "string" && valor.length > 12
    ) {
      saida[chave] = `${valor.slice(0, 8)}…[protegido]`;
    } else {
      saida[chave] = sanitizarDadosAuditoria(valor);
    }
  }
  return saida;
}

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function normalizarTexto(
  valor,
) {
  const texto =
    String(
      valor || "",
    ).trim();

  return texto || null;
}

function converterInteiro({
  valor,
  padrao,
  minimo,
  maximo,
}) {
  const numero =
    Number.parseInt(
      String(
        valor || "",
      ),
      10,
    );

  if (
    Number.isNaN(
      numero,
    )
  ) {
    return padrao;
  }

  return Math.min(
    Math.max(
      numero,
      minimo,
    ),
    maximo,
  );
}

function converterData(
  valor,
  nomeCampo,
) {
  if (!valor) {
    return null;
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      `A data informada em ${nomeCampo} é inválida.`,
    );
  }

  return data;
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
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível consultar a auditoria.",
    });
}


// Nome do registro afetado em linguagem da clínica, extraído do que
// foi gravado (nomeRegistro/nome/pacienteNome/título/descrição ou o
// nome entre aspas na descrição). ID interno nunca vira nome.
export function extrairNomeRegistroAuditoria(registro) {
  const dados = registro?.dadosNovos;
  const candidatos = [
    dados?.nomeRegistro,
    dados?.titulo,
    dados?.procedimentoNome,
    dados?.produtoNome,
    dados?.modeloNome,
    dados?.tipoDocumento,
    dados?.referenteA,
    dados?.nome,
    dados?.pacienteNome,
  ];
  for (const candidato of candidatos) {
    if (typeof candidato === "string" && candidato.trim()) {
      return candidato.trim().slice(0, 160);
    }
  }
  const entreAspas = String(registro?.descricao || "").match(/[“"]([^”"]{2,160})[”"]/);
  return entreAspas ? entreAspas[1].trim() : null;
}

function enriquecerAuditoria(registro, areaSistemaAtiva = null) {
  const areaRegistro = registro.areaSistema ?? registro.dadosNovos?.areaSistema ?? null;
  const { entidadeId, ...resto } = registro;
  return {
    ...resto,
    // ID interno não vai para a tela; descrição sanitizada.
    entidadeId: null,
    descricao: sanitizarDescricaoAuditoria(registro.descricao, entidadeId),
    dadosAnteriores: sanitizarDadosAuditoria(registro.dadosAnteriores),
    dadosNovos: sanitizarDadosAuditoria(registro.dadosNovos),
    areaSistema: areaRegistro,
    areaSistemaRotulo: ROTULOS_AREA_AUDITORIA[areaRegistro] || null,
    pertenceAreaAtiva: areaSistemaAtiva
      ? auditoriaVisivelNaArea(registro, areaSistemaAtiva)
      : null,
    nomeRegistro: extrairNomeRegistroAuditoria(registro),
    // Nome completo gravado na auditoria (nunca só o primeiro nome
    // quando o cadastro tem o nome completo).
    usuarioNomeCompleto: registro.usuarioNome || null,
  };
}

export function montarFiltroAreaAuditoria(areaSistema) {
  const ambas = areaSistema === "AMBAS";
  const exclusivosOutraArea = ambas ? [] : Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  return {
    areaSistema: areaSistema || null,
    rotulo: ambas ? "Ambas as áreas" : ROTULOS_AREA_AUDITORIA[areaSistema] || null,
    aplicado: Boolean(areaSistema),
    incluiLegadoSemArea: true,
    modulosExclusivosOutraArea: areaSistema && !ambas ? exclusivosOutraArea : [],
    mensagem: ambas
      ? "Mostrando auditoria de ambas as áreas."
      : areaSistema
        ? `Mostrando auditoria de ${ROTULOS_AREA_AUDITORIA[areaSistema]} (inclui registros antigos sem área).`
        : "Mostrando auditoria de todas as áreas.",
  };
}

// Filtro de área pedido na tela (varredura 11): honrado somente
// dentro das áreas permitidas do usuário (lista vazia = ambas);
// fora disso vale a área ativa do contexto, sem vazar outra área.
export function areaAuditoriaSolicitada(request) {
  const pedida = String(
    request?.query?.areaSistema ?? request?.query?.area ?? "",
  ).trim().toUpperCase();
  if (!["ODONTOLOGIA", "HARMONIZACAO", "AMBAS"].includes(pedida)) return null;
  const permitidas = request?.usuario?.areasPermitidas;
  const temAmbas = !Array.isArray(permitidas) || permitidas.length === 0
    || (permitidas.includes("ODONTOLOGIA") && permitidas.includes("HARMONIZACAO"));
  if (pedida === "AMBAS") return temAmbas ? "AMBAS" : null;
  if (Array.isArray(permitidas) && permitidas.length && !permitidas.includes(pedida)) return null;
  return pedida;
}

export async function listarAuditorias(
  request,
  response,
) {
  try {
    const pagina =
      converterInteiro({
        valor:
          request.query
            .pagina,

        padrao:
          1,

        minimo:
          1,

        maximo:
          100000,
      });

    const limite =
      converterInteiro({
        valor:
          request.query
            .limite,

        padrao:
          30,

        minimo:
          1,

        maximo:
          100,
      });

    const busca =
      normalizarTexto(
        request.query
          .busca,
      );

    const modulo =
      normalizarTexto(
        request.query
          .modulo,
      );

    const acao =
      normalizarTexto(
        request.query
          .acao,
      );

    const usuarioId =
      normalizarTexto(
        request.query
          .usuarioId,
      );

    const inicio =
      converterData(
        request.query
          .inicio,
        "inicio",
      );

    const fim =
      converterData(
        request.query
          .fim,
        "fim",
      );

    if (
      inicio &&
      fim &&
      inicio > fim
    ) {
      throw criarErro(
        "A data inicial não pode ser maior que a data final.",
      );
    }

    const areaPedida = areaAuditoriaSolicitada(request);
    const areaSistema = areaPedida === "AMBAS"
      ? null
      : areaPedida || obterAreaAtivaContexto();
    const where = {};
    const modulosPermitidos = modulosAuditoriaDaArea(areaSistema);
    if (areaSistema) {
      const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
        .filter(([area]) => area !== areaSistema)
        .flatMap(([, modulos]) => modulos);
      if (exclusivosOutra.length) {
        where.modulo = { notIn: exclusivosOutra };
      }
      // Coluna areaSistema (varredura 5): área ativa + legado sem
      // área; o legado com área só em dadosNovos ainda é filtrado na
      // leitura por auditoriaVisivelNaArea.
      where.AND = [
        ...(where.AND || []),
        { OR: [{ areaSistema }, { areaSistema: null }] },
      ];
    }

    if (modulo) {
      const moduloNormalizado = modulo.toUpperCase();
      if (areaSistema && !modulosPermitidos.includes(moduloNormalizado)) {
        return response.json({
          auditorias: [],
          modulosDisponiveis: modulosPermitidos,
          areaSistema,
          filtroArea: montarFiltroAreaAuditoria(areaPedida || areaSistema),
          paginacao: { pagina, limite, total: 0, totalPaginas: 1 },
        });
      }
      // PRODUCAO_REPASSE também casa a entrada única do
      // cancelamento de conta com reversão (módulo da conta,
      // detalhe em dadosNovos/descricao — varredura 15): não
      // restringe no banco, filtra em memória abaixo. Os demais
      // módulos seguem restringindo no banco como antes.
      if (moduloNormalizado !== "PRODUCAO_REPASSE") {
        where.modulo = { in: modulosFiltroAuditoria(moduloNormalizado) };
      }
    }

    if (acao) {
      where.acao =
        acao.toUpperCase();
    }

    if (usuarioId) {
      where.usuarioId =
        usuarioId;
    }

    if (
      inicio ||
      fim
    ) {
      where.createdAt = {};

      if (inicio) {
        where.createdAt.gte =
          inicio;
      }

      if (fim) {
        where.createdAt.lte =
          fim;
      }
    }

    // Busca sem acento e legado com área só em dadosNovos são
    // filtrados em memória ANTES de paginar (varredura 11): antes
    // a página vinha curta e o total contava registro de outra
    // área que depois sumia da lista.
    const encontradas = await prisma.auditoria.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    let filtradas = encontradas.filter(
      (registro) => auditoriaVisivelNaArea(registro, areaSistema),
    );
    if (modulo) {
      filtradas = filtradas.filter(
        (registro) => registroAuditoriaCorrespondeModulo(registro, modulo),
      );
    }
    if (busca) {
      filtradas = filtrarPorBuscaSemAcento(filtradas, busca, [
        "usuarioNome", "usuarioEmail", "descricao", "modulo", "acao", "entidade",
        // Texto da reversão também pelo detalhe gravado: buscar
        // "producao repasse", "450" ou "180" encontra a entrada
        // única mesmo se a descrição legada for genérica.
        (registro) => (registroAuditoriaTemReversaoProducaoRepasse(registro)
          ? `producao repasse revertidos ${JSON.stringify(
            registro.dadosNovos?.producoesRevertidas
            || registro.dadosNovos?.producoesRevertidasCortesia
            || {},
          )}`
          : ""),
      ]);
    }
    const total = filtradas.length;
    const auditorias = filtradas.slice((pagina - 1) * limite, pagina * limite);

    return response.json({
      auditorias: auditorias.map(
        (registro) => enriquecerAuditoria(registro, areaSistema),
      ),
      modulosDisponiveis: modulosPermitidos,
      areaSistema,
      filtroArea: montarFiltroAreaAuditoria(areaPedida || areaSistema),

      paginacao: {
        pagina,
        limite,
        total,

        totalPaginas:
          Math.max(
            1,
            Math.ceil(
              total /
                limite,
            ),
          ),
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarAuditoria(
  request,
  response,
) {
  try {
    const auditoria =
      await prisma.auditoria.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!auditoria || !auditoriaVisivelNaArea(auditoria, obterAreaAtivaContexto())) {
      throw criarErro(
        "Registro de auditoria não encontrado.",
        404,
      );
    }

    return response.json({
      ...enriquecerAuditoria(auditoria, obterAreaAtivaContexto()),
      filtroArea: montarFiltroAreaAuditoria(obterAreaAtivaContexto()),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}