import crypto from "node:crypto";

import { Prisma } from "@prisma/client";

import prisma from "../lib/prisma-multiarea.js";
import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
} from "../services/consumo-procedimento.service.js";
import {
  cancelarFinanceiroEProducaoEvolucao,
  normalizarVinculoCobranca,
  preverCancelamentoEvolucao,
  registrarFinanceiroEProducaoEvolucao,
} from "../services/producao-profissional.service.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { resolverProfissionalEfetivo } from "../lib/profissionais-area.js";
import { converterDataCalendario } from "../utils/data-calendario.js";

/*
 * EVOLUCAO_CLINICA_V2_BACKEND
 *
 * Regras:
 * - somente rascunhos podem ser editados ou excluídos;
 * - finalizações criam snapshot e hash SHA-256;
 * - evoluções finalizadas não podem ser alteradas;
 * - cancelamentos preservam o registro clínico.
 */


// Nome do produto para auditoria da baixa/devolução (varredura 12):
// a movimentação criada não traz relação `produto`, então o nome é
// resolvido pelo produtoId — sem isso a auditoria gravava
// "Baixa de estoque: produto × 2" sem dizer qual produto.
async function itensEstoqueComNome(cliente, movimentacoes) {
  const lista = movimentacoes || [];
  const ids = [...new Set(lista.map((m) => m.produtoId || m.produto?.id).filter(Boolean))];
  let nomes = new Map();
  if (ids.length && cliente?.produto?.findMany) {
    const produtos = await cliente.produto.findMany({
      where: { id: { in: ids } },
      select: { id: true, nome: true },
    }).catch(() => []);
    nomes = new Map((produtos || []).map((produto) => [produto.id, produto.nome]));
  }
  return lista.map((movimentacao) => {
    const produtoId = movimentacao.produtoId || movimentacao.produto?.id || null;
    return {
      produtoId,
      produtoNome:
        movimentacao.produto?.nome ||
        movimentacao.produtoNome ||
        (produtoId ? nomes.get(produtoId) || null : null),
      quantidade:
        movimentacao.quantidade === undefined || movimentacao.quantidade === null
          ? null
          : String(movimentacao.quantidade),
    };
  });
}

const TIPOS_PERMITIDOS = new Set([
  "AVALIACAO",
  "PROCEDIMENTO",
  "RETORNO",
  "INTERCORRENCIA",
  "OBSERVACAO",
]);

const CAMPOS_PERMITIDOS = [
  "data",
  "tipo",
  "titulo",
  "descricao",
  "produtosUtilizados",
  "fotos",
  "observacoes",
  "proximoRetorno",
  "procedimentoId",
  "quantidadeRealizada",
];

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_EVOLUCAO",
) {
  const erro = new Error(mensagem);

  erro.status = status;
  erro.statusCode = status;
  erro.codigo = codigo;

  return erro;
}

function responderErro(
  erro,
  response,
) {
  console.error(
    "Erro na Evolução Clínica:",
    {
      mensagem: erro?.message,
      codigo: erro?.codigo,
      status: erro?.status || erro?.statusCode,
    },
  );

  return response
    .status(
      erro?.status ||
      erro?.statusCode ||
      500,
    )
    .json({
      erro:
        erro?.message ||
        "Não foi possível concluir a operação da evolução clínica.",

      codigo:
        erro?.codigo ||
        "ERRO_INTERNO_EVOLUCAO",

      // Conflito de cobrança vinculável / cancelamento bloqueado:
      // a tela precisa dos itens e valores reais, não só da frase.
      ...(erro?.vinculosDisponiveis
        ? { vinculosDisponiveis: erro.vinculosDisponiveis }
        : {}),
      ...(erro?.contasExistentes
        ? { contasExistentes: erro.contasExistentes }
        : {}),
      ...(erro?.contasComRecebimento
        ? { contasComRecebimento: erro.contasComRecebimento }
        : {}),
      ...(erro?.detalhesCancelamento
        ? { detalhesCancelamento: erro.detalhesCancelamento }
        : {}),
      ...(erro?.instrucaoVinculo
        ? { instrucaoVinculo: erro.instrucaoVinculo }
        : {}),
    });
}

function possuiPropriedade(
  objeto,
  propriedade,
) {
  return Boolean(
    objeto &&
    typeof objeto === "object" &&
    Object.prototype.hasOwnProperty.call(
      objeto,
      propriedade,
    ),
  );
}

function texto(
  valor,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return "";
  }

  return String(valor).trim();
}

function textoOpcional(
  valor,
) {
  const resultado = texto(valor);

  return resultado || null;
}

function dataOpcional(
  valor,
  nomeCampo,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return null;
  }

  try {
    return converterDataCalendario(valor);
  } catch {
    throw criarErro(
      `${nomeCampo} possui uma data inválida.`,
      400,
      "DATA_INVALIDA",
    );
  }
}

function obterProfissional(
  request,
) {
  const id =
    request.usuario?.id ||
    null;

  const nome =
    textoOpcional(
      request.usuario?.nome,
    );

  if (
    !id ||
    !nome
  ) {
    throw criarErro(
      "Não foi possível identificar o profissional autenticado.",
      401,
      "PROFISSIONAL_NAO_IDENTIFICADO",
    );
  }

  return {
    id,
    nome,

    perfil:
      request.usuario?.perfil ||
      null,
  };
}

// Profissional que realizou (varredura 5): informado é validado na
// área (ativo + atendimento + areasPermitidas, sem curinga ADMIN).
// Sem escolha, o padrão é agendamento > responsável do paciente >
// logado clínico da área — nunca demo/OUTRO. Sem candidato, devolve
// null: rascunho fica sem profissional e finalizar exige a escolha.
async function resolverProfissionalEvolucao(
  cliente, request, profissionalIdInformado, areaSistema,
  { pacienteId = null, agendamentoId = null } = {},
) {
  const profissional = await resolverProfissionalEfetivo(cliente, {
    profissionalIdInformado,
    areaSistema,
    pacienteId,
    agendamentoId: agendamentoId || request.body?.agendamentoId || null,
    usuarioLogado: request.usuario,
  });
  return profissional
    ? { id: profissional.id, nome: profissional.nome, perfil: profissional.perfil || null }
    : null;
}

// Contrato de vínculo de cobrança (varredura 11), aceito em
// criar/atualizar/finalizar evolução:
//   vinculoCobranca: { orcamentoItemId } | { planoItemId }
//                    | { orcamentoId } | { planoId }
//   confirmarCobrancaDistinta: true (avulsa, sem consumir item)
// Campos soltos orcamentoItemId/planoItemId também são aceitos.
export function opcoesCobrancaEvolucao(body) {
  const corpo = body && typeof body === "object" ? body : {};
  const vinculo = normalizarVinculoCobranca(
    corpo.vinculoCobranca && typeof corpo.vinculoCobranca === "object"
      ? corpo.vinculoCobranca
      : {
        orcamentoId: corpo.orcamentoId,
        orcamentoItemId: corpo.orcamentoItemId,
        planoId: corpo.planoId,
        planoItemId: corpo.planoItemId
          ?? corpo.planoTratamentoItemId
          ?? corpo.planoTratamentoOdontologicoItemId,
      },
  );
  return {
    vinculoCobranca: vinculo,
    confirmarCobrancaDistinta: corpo.confirmarCobrancaDistinta === true
      || corpo.confirmarEvolucaoAvulsa === true,
  };
}

function dadosVinculoEvolucao(body) {
  const { vinculoCobranca } = opcoesCobrancaEvolucao(body);
  if (!vinculoCobranca) return {};
  return {
    orcamentoItemId: vinculoCobranca.orcamentoItemId || null,
    planoTratamentoOdontologicoItemId: vinculoCobranca.planoItemId || null,
  };
}

function prepararDados(
  body,
  {
    parcial = false,
  } = {},
) {
  const origem =
    body &&
    typeof body === "object"
      ? body
      : {};

  const dados = {};

  for (const campo of CAMPOS_PERMITIDOS) {
    if (
      possuiPropriedade(
        origem,
        campo,
      )
    ) {
      dados[campo] =
        origem[campo];
    }
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "data",
    )
  ) {
    dados.data =
      dataOpcional(
        dados.data,
        "A data da evolução",
      ) ||
      new Date();
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "tipo",
    )
  ) {
    const tipo =
      texto(
        dados.tipo,
      ).toUpperCase() ||
      "AVALIACAO";

    if (
      !TIPOS_PERMITIDOS.has(
        tipo,
      )
    ) {
      throw criarErro(
        "O tipo informado para a evolução clínica é inválido.",
        400,
        "TIPO_EVOLUCAO_INVALIDO",
      );
    }

    dados.tipo = tipo;
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "descricao",
    )
  ) {
    const descricao =
      texto(
        dados.descricao,
      );

    if (descricao.length < 3) {
      throw criarErro(
        "Informe uma descrição clínica com pelo menos 3 caracteres.",
        400,
        "DESCRICAO_EVOLUCAO_INVALIDA",
      );
    }

    dados.descricao =
      descricao;
  }

  for (
    const campo of [
      "titulo",
      "produtosUtilizados",
      "fotos",
      "observacoes",
    ]
  ) {
    if (
      !parcial ||
      possuiPropriedade(
        dados,
        campo,
      )
    ) {
      dados[campo] =
        textoOpcional(
          dados[campo],
        );
    }
  }

  if (!parcial || possuiPropriedade(dados, "procedimentoId")) {
    dados.procedimentoId = textoOpcional(dados.procedimentoId);
  }

  if (!parcial || possuiPropriedade(dados, "quantidadeRealizada")) {
    const valor = dados.quantidadeRealizada ?? 1;
    try {
      dados.quantidadeRealizada = new Prisma.Decimal(valor).toDecimalPlaces(3);
    } catch {
      throw criarErro("A quantidade realizada deve ser um decimal válido.", 422, "QUANTIDADE_REALIZADA_INVALIDA");
    }
    if (dados.quantidadeRealizada.lessThanOrEqualTo(0)) {
      throw criarErro("A quantidade realizada deve ser maior que zero.", 422, "QUANTIDADE_REALIZADA_INVALIDA");
    }
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "proximoRetorno",
    )
  ) {
    dados.proximoRetorno =
      dataOpcional(
        dados.proximoRetorno,
        "A data do próximo retorno",
      );
  }

  if (
    parcial &&
    Object.keys(dados).length === 0
  ) {
    throw criarErro(
      "Nenhum campo válido foi informado para atualização.",
      400,
      "DADOS_ATUALIZACAO_AUSENTES",
    );
  }

  return dados;
}

function ordenarObjeto(
  valor,
) {
  if (valor instanceof Date) {
    return valor.toISOString();
  }

  if (Array.isArray(valor)) {
    return valor.map(
      ordenarObjeto,
    );
  }

  if (
    valor &&
    typeof valor === "object"
  ) {
    return Object
      .keys(valor)
      .sort()
      .reduce(
        (
          acumulador,
          chave,
        ) => {
          acumulador[chave] =
            ordenarObjeto(
              valor[chave],
            );

          return acumulador;
        },
        {},
      );
  }

  return valor;
}

function gerarHashDocumento(
  snapshot,
) {
  const conteudo =
    JSON.stringify(
      ordenarObjeto(
        snapshot,
      ),
    );

  return crypto
    .createHash("sha256")
    .update(
      conteudo,
      "utf8",
    )
    .digest("hex");
}

async function buscarObrigatoria(
  id,
  opcoes = {},
  cliente = prisma,
) {
  const evolucao =
    await cliente
      .evolucaoClinica
      .findUnique({
        where: {
          id,
        },

        ...opcoes,
      });

  if (!evolucao) {
    throw criarErro(
      "Evolução clínica não encontrada.",
      404,
      "EVOLUCAO_NAO_ENCONTRADA",
    );
  }

  return evolucao;
}


const includeEvolucaoCompleta = {
  paciente: {
    select: { id: true, nome: true, cpf: true, dataNascimento: true },
  },
  procedimento: {
    select: { id: true, nome: true, valorPadrao: true, duracaoMinutos: true, areaSistema: true },
  },
  pontosAplicacao: { orderBy: { numero: "asc" } },
};

function serializarEvolucao(evolucao) {
  if (!evolucao) return evolucao;
  const pontos = (evolucao.pontosAplicacao || []).map((ponto) => ({
    ...ponto,
    posicaoX: ponto.posicaoX === null || ponto.posicaoX === undefined ? null : Number(ponto.posicaoX),
    posicaoY: ponto.posicaoY === null || ponto.posicaoY === undefined ? null : Number(ponto.posicaoY),
    quantidade: Number(ponto.quantidade),
  }));
  const totais = new Map();
  for (const ponto of pontos) {
    const chave = ponto.produtoId || `nome:${ponto.produtoNome}`;
    const atual = totais.get(chave) || {
      produtoId: ponto.produtoId,
      produtoNome: ponto.produtoNome,
      unidade: ponto.unidade,
      quantidadeTotal: new Prisma.Decimal(0),
    };
    atual.quantidadeTotal = atual.quantidadeTotal.plus(ponto.quantidade);
    totais.set(chave, atual);
  }
  return {
    ...evolucao,
    pontosAplicacao: pontos,
    totalPontosPorProduto: [...totais.values()].map((item) => ({
      ...item,
      quantidadeTotal: Number(item.quantidadeTotal.toDecimalPlaces(3)),
    })),
  };
}

// Procedimento válido da área ativa nunca é recusado ao salvar; inválido
// (inexistente, inativo ou de outra área) retorna erro claro, sem 500.
async function validarProcedimentoEvolucao(cliente, procedimentoId, areaSistema) {
  if (!procedimentoId) return null;
  const procedimento = await cliente.procedimento.findFirst({
    where: { id: procedimentoId, areaSistema, ativo: true, deletedAt: null },
    select: { id: true, nome: true, valorPadrao: true, duracaoMinutos: true, areaSistema: true },
  });
  if (!procedimento) {
    throw criarErro(
      "O procedimento informado não existe, está inativo ou não pertence à área ativa.",
      422,
      "PROCEDIMENTO_INVALIDO_PARA_AREA",
    );
  }
  return procedimento;
}

function prepararPontosAplicacao(pontos) {
  if (pontos === undefined || pontos === null) return null;
  if (!Array.isArray(pontos)) {
    throw criarErro("Os pontos de aplicação devem ser enviados em uma lista.", 422, "PONTOS_APLICACAO_INVALIDOS");
  }
  const numeros = new Set();
  return pontos.map((ponto, indice) => {
    const numero = Number(ponto?.numero ?? indice + 1);
    if (!Number.isInteger(numero) || numero <= 0 || numeros.has(numero)) {
      throw criarErro(`Número do ponto de aplicação inválido ou repetido: ${ponto?.numero}.`, 422, "PONTOS_APLICACAO_INVALIDOS");
    }
    numeros.add(numero);
    let quantidade;
    try {
      quantidade = new Prisma.Decimal(ponto?.quantidade).toDecimalPlaces(3);
    } catch {
      throw criarErro(`Informe a quantidade do ponto ${numero}.`, 422, "PONTOS_APLICACAO_INVALIDOS");
    }
    if (quantidade.lessThanOrEqualTo(0)) {
      throw criarErro(`A quantidade do ponto ${numero} deve ser maior que zero.`, 422, "PONTOS_APLICACAO_INVALIDOS");
    }
    const vista = texto(ponto?.vista || "FRONTAL").toUpperCase();
    if (!["FRONTAL", "PERFIL_ESQUERDO", "PERFIL_DIREITO"].includes(vista)) {
      throw criarErro(`Vista do ponto ${numero} inválida.`, 422, "PONTOS_APLICACAO_INVALIDOS");
    }
    const posicao = (valor, campo) => {
      if (valor === null || valor === undefined || valor === "") return null;
      const numeroPosicao = Number(valor);
      if (!Number.isFinite(numeroPosicao) || numeroPosicao < 0 || numeroPosicao > 100) {
        throw criarErro(`${campo} do ponto ${numero} deve estar entre 0 e 100.`, 422, "PONTOS_APLICACAO_INVALIDOS");
      }
      return new Prisma.Decimal(numeroPosicao.toFixed(2));
    };
    return {
      numero,
      vista,
      posicaoX: posicao(ponto?.posicaoX, "Posição horizontal"),
      posicaoY: posicao(ponto?.posicaoY, "Posição vertical"),
      regiao: textoOpcional(ponto?.regiao),
      produtoId: textoOpcional(ponto?.produtoId),
      produtoNome: textoOpcional(ponto?.produtoNome || ponto?.produto),
      marca: textoOpcional(ponto?.marca),
      quantidade,
      unidade: textoOpcional(ponto?.unidade),
      lote: textoOpcional(ponto?.lote),
      observacao: textoOpcional(ponto?.observacao),
      cor: textoOpcional(ponto?.cor) || "#B38B49",
    };
  });
}

// Resolve produto dos pontos: produtoId válido preenche nome/unidade;
// ponto só com nome é aceito (registro clínico), mas não baixa estoque.
async function resolverPontosAplicacao(cliente, pontos) {
  if (!pontos) return null;
  const resolvidos = [];
  for (const ponto of pontos) {
    if (ponto.produtoId) {
      const produto = await cliente.produto.findFirst({
        where: { id: ponto.produtoId, ativo: true, deletedAt: null },
        select: { id: true, nome: true, unidadeMedida: true },
      });
      if (!produto) {
        throw criarErro(
          `O produto do ponto ${ponto.numero} não existe ou está inativo.`,
          422,
          "PRODUTO_PONTO_INVALIDO",
        );
      }
      resolvidos.push({
        ...ponto,
        produtoNome: ponto.produtoNome || produto.nome,
        unidade: ponto.unidade || produto.unidadeMedida || "un",
      });
    } else {
      if (!ponto.produtoNome) {
        throw criarErro(`Informe o produto do ponto ${ponto.numero}.`, 422, "PONTOS_APLICACAO_INVALIDOS");
      }
      resolvidos.push({ ...ponto, unidade: ponto.unidade || "un" });
    }
  }
  return resolvidos;
}

async function substituirPontosAplicacao(cliente, evolucaoId, pontos) {
  if (!pontos) return;
  await cliente.evolucaoPontoAplicacao.deleteMany({ where: { evolucaoId } });
  if (pontos.length) {
    await cliente.evolucaoPontoAplicacao.createMany({
      data: pontos.map((ponto) => ({ ...ponto, evolucaoId })),
    });
  }
}


export async function listarEvolucoes(request, response) {
  try {
    const pacienteId = texto(request.params.pacienteId);
    if (!pacienteId) throw criarErro("O paciente não foi informado.", 400, "PACIENTE_NAO_INFORMADO");
    const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId }, select: { id: true } });
    if (!paciente) throw criarErro("Paciente não encontrado.", 404, "PACIENTE_NAO_ENCONTRADO");
    const evolucoes = await prisma.evolucaoClinica.findMany({
      where: { pacienteId },
      include: {
        procedimento: { select: { id: true, nome: true, valorPadrao: true, duracaoMinutos: true, areaSistema: true } },
        pontosAplicacao: { orderBy: { numero: "asc" } },
      },
      orderBy: [{ data: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    });
    return response.json(evolucoes.map(serializarEvolucao));
  } catch (erro) {
    return responderErro(erro, response);
  }
}


export async function buscarEvolucao(request, response) {
  try {
    const evolucao = await buscarObrigatoria(request.params.id, { include: includeEvolucaoCompleta });
    const serializada = serializarEvolucao(evolucao);
    // Prévia real do cancelamento no detalhe (varredura 11): o
    // diálogo mostra estoque/conta/produção/repasse/recebido reais.
    if (["FINALIZADA", "ASSINADA"].includes(evolucao.status)
      && evolucao.tipo === "PROCEDIMENTO") {
      serializada.cancelamentoPreview = await preverCancelamentoEvolucao({
        cliente: prisma,
        evolucao,
        areaSistema: evolucao.areaSistema,
      }).catch(() => null);
    }
    return response.json(serializada);
  } catch (erro) {
    return responderErro(erro, response);
  }
}

export async function preverCancelamentoEvolucaoHandler(request, response) {
  try {
    const evolucao = await buscarObrigatoria(request.params.id, { include: includeEvolucaoCompleta });
    const preview = await preverCancelamentoEvolucao({
      cliente: prisma,
      evolucao,
      areaSistema: evolucao.areaSistema,
    });
    return response.json(preview);
  } catch (erro) {
    return responderErro(erro, response);
  }
}


export async function criarEvolucao(request, response) {
  try {
    const pacienteId = texto(request.params.pacienteId);
    if (!pacienteId) throw criarErro("O paciente não foi informado.", 400, "PACIENTE_NAO_INFORMADO");
    const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId }, select: { id: true } });
    if (!paciente) throw criarErro("Paciente não encontrado.", 404, "PACIENTE_NAO_ENCONTRADO");
    const dados = prepararDados(request.body);
    const pontos = prepararPontosAplicacao(request.body?.pontosAplicacao);
    const finalizar = request.body?.finalizar === true;

    const resultado = await prisma.$transaction(async (cliente) => {
      const areaSistema = obterAreaAtivaContexto() || "HARMONIZACAO";
      const profissional = await resolverProfissionalEvolucao(cliente, request, request.body?.profissionalId, areaSistema, { pacienteId });
      await validarProcedimentoEvolucao(cliente, dados.procedimentoId, areaSistema);
      const pontosResolvidos = await resolverPontosAplicacao(cliente, pontos);
      const evolucao = await cliente.evolucaoClinica.create({
        data: {
          pacienteId,
          ...dados,
          status: "RASCUNHO",
          ...dadosVinculoEvolucao(request.body),
          profissionalId: profissional?.id || null,
          profissionalNome: profissional?.nome || null,
        },
      });
      await substituirPontosAplicacao(cliente, evolucao.id, pontosResolvidos);
      if (finalizar) {
        return finalizarEvolucaoInterno(cliente, evolucao.id, request, null, request.body?.ajustesBaixa);
      }
      const criada = await buscarObrigatoria(evolucao.id, { include: includeEvolucaoCompleta }, cliente);
      return serializarEvolucao(criada);
    }, { timeout: 60_000 });

    return response.status(201).json(resultado);
  } catch (erro) {
    return responderErro(erro, response);
  }
}


export async function atualizarEvolucao(request, response) {
  try {
    const finalizar = request.body?.finalizar === true;
    const temPontos = possuiPropriedade(request.body, "pontosAplicacao");
    const pontos = temPontos ? prepararPontosAplicacao(request.body.pontosAplicacao) : null;

    const resultado = await prisma.$transaction(async (cliente) => {
      const atual = await buscarObrigatoria(request.params.id, {}, cliente);
      if (atual.status !== "RASCUNHO") {
        // Salvar + finalizar repetido sobre evolução já finalizada é
        // idempotente: devolve o registro sem baixar de novo.
        if (finalizar && ["FINALIZADA", "ASSINADA"].includes(atual.status)) {
          return finalizarEvolucaoInterno(cliente, atual.id, request, null);
        }
        throw criarErro("Somente evoluções em rascunho podem ser editadas.", 409, "EVOLUCAO_BLOQUEADA");
      }
      let dados = {};
      try {
        dados = prepararDados(request.body, { parcial: true });
      } catch (erro) {
        // PUT só com pontosAplicacao/finalizar também é salvamento válido.
        if (!temPontos && !finalizar) throw erro;
        if (erro.codigo !== "DADOS_ATUALIZACAO_AUSENTES") throw erro;
      }
      if (possuiPropriedade(dados, "procedimentoId")) {
        await validarProcedimentoEvolucao(cliente, dados.procedimentoId, atual.areaSistema);
      }
      Object.assign(dados, dadosVinculoEvolucao(request.body));
      if (possuiPropriedade(request.body, "profissionalId") && textoOpcional(request.body.profissionalId)) {
        const profissional = await resolverProfissionalEvolucao(cliente, request, request.body.profissionalId, atual.areaSistema, { pacienteId: atual.pacienteId });
        dados.profissionalId = profissional.id;
        dados.profissionalNome = profissional.nome;
      }
      if (Object.keys(dados).length) {
        const atualizacao = await cliente.evolucaoClinica.updateMany({
          where: { id: atual.id, status: "RASCUNHO" },
          data: dados,
        });
        if (atualizacao.count !== 1) {
          throw criarErro("A evolução foi alterada por outro usuário e não pode mais ser editada.", 409, "EVOLUCAO_ALTERADA_CONCORRENTEMENTE");
        }
      }
      if (temPontos) {
        const pontosResolvidos = await resolverPontosAplicacao(cliente, pontos);
        await substituirPontosAplicacao(cliente, atual.id, pontosResolvidos);
      }
      if (finalizar) {
        return finalizarEvolucaoInterno(cliente, atual.id, request, null, request.body?.ajustesBaixa);
      }
      const atualizada = await buscarObrigatoria(atual.id, { include: includeEvolucaoCompleta }, cliente);
      return serializarEvolucao(atualizada);
    }, { timeout: 60_000 });

    return response.json(resultado);
  } catch (erro) {
    return responderErro(erro, response);
  }
}

export async function excluirEvolucao(
  request,
  response,
) {
  try {
    const atual =
      await buscarObrigatoria(
        request.params.id,
      );

    if (
      atual.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente evoluções em rascunho podem ser excluídas.",
        409,
        "EVOLUCAO_BLOQUEADA",
      );
    }

    const resultado =
      await prisma
        .evolucaoClinica
        .deleteMany({
          where: {
            id: atual.id,
            status: "RASCUNHO",
          },
        });

    if (resultado.count !== 1) {
      throw criarErro(
        "A evolução foi alterada por outro usuário e não pode mais ser excluída.",
        409,
        "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
      );
    }

    return response
      .status(204)
      .send();
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

// Finalização reutilizável (endpoint /finalizar, criar com finalizar:true
// e PUT com finalizar:true — salvar + finalizar numa chamada só).
// Idempotente: evolução já FINALIZADA/ASSINADA devolve o registro com
// baixaEstoque.idempotente=true, sem baixar nem gerar financeiro de novo.
async function finalizarEvolucaoInterno(cliente, evolucaoId, request, dadosSalvar, ajustesBaixa = null) {
  let evolucao = await buscarObrigatoria(evolucaoId, { include: includeEvolucaoCompleta }, cliente);

  if (["FINALIZADA", "ASSINADA"].includes(evolucao.status)) {
    const consumo = await cliente.consumoEstoqueProcedimento.findFirst({
      where: {
        areaSistema: evolucao.areaSistema,
        origemTipo: `${evolucao.areaSistema}_EVOLUCAO`,
        origemRegistroId: evolucao.id,
      },
      select: { id: true, pendenciasEstoque: true },
    }).catch(() => null);
    // Repetição sem efeito não é ação nova na auditoria.
    if (request && typeof request === "object") {
      request.auditoriaSuprimida = true;
    }
    return {
      ...serializarEvolucao(evolucao),
      idempotente: true,
      baixaEstoque: {
        movimentacoes: 0,
        transferencias: [],
        pendencias: consumo?.pendenciasEstoque || [],
        idempotente: true,
      },
    };
  }
  if (evolucao.status !== "RASCUNHO") {
    throw criarErro("Somente evoluções em rascunho podem ser finalizadas.", 409, "EVOLUCAO_NAO_ELEGIVEL");
  }

  // Salvar + finalizar: aplica os campos enviados antes de fechar.
  if (dadosSalvar && Object.keys(dadosSalvar).length) {
    const { pontosAplicacao, ajustesBaixa: _ajustesBaixaIgnorado, profissionalId: profissionalIdSalvar, ...campos } = dadosSalvar;
    let dados = {};
    try {
      dados = prepararDados(campos, { parcial: true });
    } catch (erro) {
      if (erro.codigo !== "DADOS_ATUALIZACAO_AUSENTES") throw erro;
    }
    if (possuiPropriedade(dados, "procedimentoId")) {
      await validarProcedimentoEvolucao(cliente, dados.procedimentoId, evolucao.areaSistema);
    }
    if (textoOpcional(profissionalIdSalvar)) {
      const profissional = await resolverProfissionalEvolucao(cliente, request, profissionalIdSalvar, evolucao.areaSistema, { pacienteId: evolucao.pacienteId });
      dados.profissionalId = profissional.id;
      dados.profissionalNome = profissional.nome;
    }
    Object.assign(dados, dadosVinculoEvolucao(dadosSalvar));
    if (Object.keys(dados).length) {
      await cliente.evolucaoClinica.updateMany({
        where: { id: evolucao.id, status: "RASCUNHO" },
        data: dados,
      });
    }
    if (ajustesBaixa == null && dadosSalvar.ajustesBaixa !== undefined) {
      ajustesBaixa = dadosSalvar.ajustesBaixa;
    }
    if (pontosAplicacao !== undefined) {
      const pontosResolvidos = await resolverPontosAplicacao(
        cliente,
        prepararPontosAplicacao(pontosAplicacao),
      );
      await substituirPontosAplicacao(cliente, evolucao.id, pontosResolvidos);
    }
    evolucao = await buscarObrigatoria(evolucao.id, { include: includeEvolucaoCompleta }, cliente);
  }

  if (texto(evolucao.descricao).length < 3) {
    throw criarErro("A evolução não possui uma descrição clínica válida.", 400, "DESCRICAO_EVOLUCAO_INVALIDA");
  }
  const profissional = await resolverProfissionalEvolucao(
    cliente, request, evolucao.profissionalId, evolucao.areaSistema,
    { pacienteId: evolucao.pacienteId },
  );
  if (!profissional) {
    throw criarErro(
      "Selecione o profissional que realizou o atendimento antes de finalizar a evolução.",
      422,
      "PROFISSIONAL_OBRIGATORIO",
    );
  }
  if (evolucao.tipo === "PROCEDIMENTO") {
    if (!evolucao.procedimentoId) {
      throw criarErro("Selecione o procedimento realizado antes de finalizar a evolução.", 422, "PROCEDIMENTO_OBRIGATORIO");
    }
    await validarProcedimentoEvolucao(cliente, evolucao.procedimentoId, evolucao.areaSistema);
  }

  const agora = new Date();
  const pontosSerializados = serializarEvolucao(evolucao).pontosAplicacao;
  const snapshot = {
    versao: 3,
    tipoRegistro: "EVOLUCAO_CLINICA",
    paciente: {
      id: evolucao.paciente.id,
      nome: evolucao.paciente.nome,
      cpf: evolucao.paciente.cpf,
      dataNascimento: evolucao.paciente.dataNascimento?.toISOString() || null,
    },
    profissional: { id: profissional.id, nome: profissional.nome, perfil: profissional.perfil },
    evolucao: {
      id: evolucao.id,
      pacienteId: evolucao.pacienteId,
      data: evolucao.data.toISOString(),
      tipo: evolucao.tipo,
      titulo: evolucao.titulo,
      descricao: evolucao.descricao,
      procedimentoId: evolucao.procedimentoId,
      procedimentoNome: evolucao.procedimento?.nome || null,
      quantidadeRealizada: evolucao.quantidadeRealizada?.toString() || null,
      produtosUtilizados: evolucao.produtosUtilizados,
      ajustesBaixa: Array.isArray(ajustesBaixa) ? ajustesBaixa : null,
      pontosAplicacao: pontosSerializados.map((ponto) => ({
        numero: ponto.numero,
        regiao: ponto.regiao,
        produtoId: ponto.produtoId,
        produtoNome: ponto.produtoNome,
        quantidade: ponto.quantidade,
        unidade: ponto.unidade,
      })),
      fotos: evolucao.fotos,
      observacoes: evolucao.observacoes,
      proximoRetorno: evolucao.proximoRetorno?.toISOString() || null,
      criadaEm: evolucao.createdAt.toISOString(),
      atualizadaEm: evolucao.updatedAt.toISOString(),
    },
    finalizadaEm: agora.toISOString(),
  };
  const hashDocumento = gerarHashDocumento(snapshot);

  /*
   * Baixa automática de estoque (decisão do Diego, 2026-12-12): lançou o
   * procedimento na evolução e finalizou, baixa os insumos da ficha na
   * área da evolução — Odontologia e Harmonização. Na Harmonização, os
   * pontos de aplicação são a quantidade real detalhada da mesma
   * aplicação: substituem a prevista da ficha do mesmo produto
   * (ficha 2 + pontos 2 baixa 2, nunca 4 — varredura 9).
   * Saldo insuficiente não bloqueia: baixa parcial + pendência; saldo
   * só na outra área gera transferência registrada entre áreas.
   */
  let baixaEstoque = null;
  let financeiro = null;
  if (evolucao.tipo === "PROCEDIMENTO") {
    {
      // Produção/repasse consistentes nas duas áreas (varredura 7),
      // reutilizando conta de orçamento/manual da própria área.
      const opcoesCobranca = opcoesCobrancaEvolucao(
        dadosSalvar && Object.keys(dadosSalvar).length
          ? dadosSalvar
          : request.body,
      );
      const producao = await registrarFinanceiroEProducaoEvolucao({
        cliente,
        evolucao,
        profissional,
        areaSistema: evolucao.areaSistema,
        ...opcoesCobranca,
      });
      const contaReceberIdEvolucao = producao?.contaReceberId || producao?.contaReceber?.id || null;
      financeiro = {
        contaReceberId: contaReceberIdEvolucao,
        cortesia: Boolean(producao?.cortesia) || !contaReceberIdEvolucao,
        orcamentoId: producao?.orcamentoVinculadoId || null,
        planoId: producao?.planoVinculadoId || null,
        vinculoCobranca: producao?.vinculoCobranca || null,
        valorCobrado: producao?.valorCobrado ?? null,
        valorRepasse: producao?.valorRepasse ?? null,
        contaReutilizada: Boolean(producao?.contaReutilizada),
        origemContaReutilizada: producao?.origemContaReutilizada || null,
        avisoCobrancaUnica: producao?.avisoCobrancaUnica || null,
        // Varredura 15: mensagem de conta só quando conta existe;
        // cortesia (valor zero) não gera conta nem diz que gerou.
        mensagem: !contaReceberIdEvolucao
          ? "Evolução finalizada como cortesia (valor zero): nenhuma conta a receber foi gerada."
          : producao?.contaReutilizada
          ? producao?.origemContaReutilizada === "MANUAL"
            ? "Evolução vinculada à conta manual já lançada: nenhuma cobrança duplicada foi gerada."
            : producao?.origemContaReutilizada === "PLANO_TRATAMENTO"
              ? "Evolução vinculada ao item do plano de tratamento: nenhuma conta nova foi gerada."
              : "Evolução vinculada ao orçamento aprovado: nenhuma conta nova foi gerada."
          : producao?.vinculoCobranca
            ? "Evolução vinculada ao item orçado/planejado: a conta gerada é a única cobrança deste item."
            : "Conta a receber gerada para esta evolução.",
      };
    }
    const consumosDetalhados = [];
    const pontosSemProduto = [];
    if (evolucao.areaSistema === "HARMONIZACAO") {
      const porProduto = new Map();
      for (const ponto of evolucao.pontosAplicacao || []) {
        if (!ponto.produtoId) {
          pontosSemProduto.push(ponto);
          continue;
        }
        const atual = porProduto.get(ponto.produtoId) || {
          produtoId: ponto.produtoId,
          produtoNome: ponto.produtoNome,
          quantidade: new Prisma.Decimal(0),
        };
        atual.quantidade = atual.quantidade.plus(ponto.quantidade);
        porProduto.set(ponto.produtoId, atual);
      }
      consumosDetalhados.push(...porProduto.values());
    }
    const resultadoBaixa = await consumirEstoqueDoProcedimento({
      cliente,
      areaSistema: evolucao.areaSistema,
      usuario: request.usuario,
      procedimentoId: evolucao.procedimentoId,
      quantidadeRealizada: evolucao.quantidadeRealizada ?? 1,
      origemTipo: `${evolucao.areaSistema}_EVOLUCAO`,
      origemRegistroId: evolucao.id,
      pacienteId: evolucao.pacienteId,
      pacienteNome: evolucao.paciente?.nome || null,
      consumosDetalhados,
      quantidadesAjustadas: Array.isArray(ajustesBaixa) ? ajustesBaixa : [],
    });
    const pendencias = [...(resultadoBaixa.pendencias || [])];
    for (const ponto of pontosSemProduto) {
      pendencias.push({
        produtoId: null,
        produtoNome: ponto.produtoNome,
        quantidadeNecessaria: new Prisma.Decimal(ponto.quantidade).toFixed(3),
        quantidadeBaixada: "0.000",
        quantidadeFaltante: new Prisma.Decimal(ponto.quantidade).toFixed(3),
        motivo: "Ponto de aplicação sem produto vinculado ao cadastro; baixa não realizada.",
      });
    }
    if (pontosSemProduto.length && resultadoBaixa.consumo?.id && !resultadoBaixa.idempotente) {
      await cliente.consumoEstoqueProcedimento.update({
        where: { id: resultadoBaixa.consumo.id },
        data: { pendenciasEstoque: pendencias },
      });
    }
    baixaEstoque = {
      movimentacoes: resultadoBaixa.movimentacoes.length,
      // Produto/quantidade da baixa para auditoria e tela (varredura 12).
      itens: await itensEstoqueComNome(cliente, resultadoBaixa.movimentacoes),
      transferencias: resultadoBaixa.transferencias || [],
      pendencias,
      idempotente: resultadoBaixa.idempotente,
      mensagem: resultadoBaixa.mensagem || null,
    };
  }

  const resultado = await cliente.evolucaoClinica.updateMany({
    where: { id: evolucao.id, status: "RASCUNHO" },
    data: {
      status: "FINALIZADA",
      finalizadaEm: agora,
      dadosSnapshot: snapshot,
      hashDocumento,
      profissionalId: profissional.id,
      profissionalNome: profissional.nome,
    },
  });
  if (resultado.count !== 1) {
    throw criarErro("A evolução foi alterada por outro usuário e não pôde ser finalizada.", 409, "EVOLUCAO_ALTERADA_CONCORRENTEMENTE");
  }
  const registroFinalizado = await buscarObrigatoria(evolucao.id, { include: includeEvolucaoCompleta }, cliente);
  return { ...serializarEvolucao(registroFinalizado), baixaEstoque, financeiro };
}

export async function finalizarEvolucao(request, response) {
  try {
    const corpo = request.body && typeof request.body === "object" ? request.body : {};
    const { finalizar, ...dadosSalvar } = corpo;
    const finalizada = await prisma.$transaction(
      (cliente) => finalizarEvolucaoInterno(
        cliente,
        request.params.id,
        request,
        Object.keys(dadosSalvar).length ? dadosSalvar : null,
      ),
      { timeout: 60_000 },
    );
    return response.json(finalizada);
  } catch (erro) {
    return responderErro(erro, response);
  }
}

// Cancelamento completo (varreduras 10/11), nas duas áreas, único
// caminho de cancelamento de evolução:
// - financeiro/produção primeiro: QUALQUER valor recebido em conta
//   vinculada (própria, orçamento, plano ou manual) bloqueia com
//   409 claro (dinheiro recebido nunca some em silêncio; estornar
//   no Financeiro antes);
// - estoque devolve exatamente o que saiu (baixa parcial devolve só
//   a parte baixada, transferência entre áreas desfaz as duas
//   pernas) e a pendência de reposição é limpa;
// - idempotente: cancelar de novo devolve a evolução já cancelada
//   sem devolver estoque/financeiro segunda vez;
// - tudo numa transação: qualquer falha desfaz o conjunto.
export async function cancelarEvolucao(request, response) {
  try {
    const motivo = texto(request.body?.motivo);
    if (motivo.length < 5) {
      throw criarErro(
        "Informe um motivo de cancelamento com pelo menos 5 caracteres.",
        400,
        "MOTIVO_CANCELAMENTO_INVALIDO",
      );
    }

    const cancelada = await prisma.$transaction(async (cliente) => {
      const evolucao = await buscarObrigatoria(request.params.id, {}, cliente);

      if (evolucao.status === "CANCELADA") {
        if (request && typeof request === "object") {
          request.auditoriaSuprimida = true;
        }
        const atual = await buscarObrigatoria(
          evolucao.id, { include: includeEvolucaoCompleta }, cliente,
        );
        return {
          ...serializarEvolucao(atual),
          jaCancelada: true,
          idempotente: true,
          cancelamento: {
            estoqueEstornado: false,
            pendenciasLimpas: 0,
            financeiroCancelado: false,
            mensagem: "Esta evolução já estava cancelada; nenhum estorno novo foi feito.",
          },
        };
      }

      if (!["FINALIZADA", "ASSINADA"].includes(evolucao.status)) {
        throw criarErro(
          "Somente evoluções finalizadas ou assinadas podem ser canceladas.",
          409,
          "EVOLUCAO_NAO_ELEGIVEL",
        );
      }

      let financeiroCancelado = false;
      let estoqueEstornado = false;
      let pendenciasLimpas = 0;
      let itensDevolvidos = [];
      let cancelamentoPreview = null;
      let cancelamentoFinanceiro = null;
      if (evolucao.tipo === "PROCEDIMENTO") {
        cancelamentoPreview = await preverCancelamentoEvolucao({
          cliente,
          evolucao,
          areaSistema: evolucao.areaSistema,
        }).catch(() => null);
        const producao = await cancelarFinanceiroEProducaoEvolucao({
          cliente,
          evolucaoId: evolucao.id,
          evolucao,
          motivo,
          areaSistema: evolucao.areaSistema,
        });
        financeiroCancelado = Boolean(producao);
        cancelamentoFinanceiro = producao?.cancelamentoFinanceiro || null;
        const estorno = await estornarEstoqueDoProcedimento({
          cliente,
          areaSistema: evolucao.areaSistema,
          usuario: request.usuario,
          origemTipo: `${evolucao.areaSistema}_EVOLUCAO`,
          origemRegistroId: evolucao.id,
          observacao: motivo,
        });
        estoqueEstornado = !estorno.idempotente;
        pendenciasLimpas = estorno.pendenciasLimpas || 0;
        // Produto/quantidade devolvidos para auditoria (varredura 12).
        itensDevolvidos = await itensEstoqueComNome(cliente, estorno.estornos);
      }

      const resultado = await cliente.evolucaoClinica.updateMany({
        where: {
          id: evolucao.id,
          status: { in: ["FINALIZADA", "ASSINADA"] },
        },
        data: {
          status: "CANCELADA",
          canceladaEm: new Date(),
          motivoCancelamento: motivo,
        },
      });
      if (resultado.count !== 1) {
        throw criarErro(
          "A evolução foi alterada por outro usuário e não pôde ser cancelada.",
          409,
          "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
        );
      }

      const atual = await buscarObrigatoria(
        evolucao.id, { include: includeEvolucaoCompleta }, cliente,
      );
      return {
        ...serializarEvolucao(atual),
        jaCancelada: false,
        idempotente: false,
        cancelamento: {
          estoqueEstornado,
          itensDevolvidos,
          pendenciasLimpas,
          financeiroCancelado,
          contasCanceladas: cancelamentoFinanceiro?.contasCanceladas || [],
          contasPreservadas: cancelamentoFinanceiro?.contasPreservadas || [],
          preview: cancelamentoPreview,
          mensagem: "Evolução cancelada: estoque devolvido, pendência limpa e financeiro/produção revertidos.",
        },
      };
    }, { timeout: 60_000 });

    return response.json(cancelada);
  } catch (erro) {
    return responderErro(erro, response);
  }
}
