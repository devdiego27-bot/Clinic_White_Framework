import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { whereEscopoArea } from "../lib/escopo-area.js";

function falha(mensagem, statusCode = 422) {
  return Object.assign(new Error(mensagem), { statusCode });
}

async function validarProcedimento(cliente, id, areaSistema) {
  const procedimento = await cliente.procedimento.findFirst({
    where: { id, areaSistema, deletedAt: null }, select: { id: true, nome: true },
  });
  if (!procedimento) throw falha("Procedimento não encontrado na área ativa.", 404);
  return procedimento;
}

function responderErro(error, response) {
  return response.status(error.statusCode || 500).json({ erro: error.message || "Não foi possível configurar os insumos." });
}

export async function listarInsumosProcedimento(request, response) {
  try {
    const areaSistema = obterAreaAtivaContexto();
    const procedimento = await validarProcedimento(prisma, request.params.id, areaSistema);
    const itens = await prisma.procedimentoInsumo.findMany({
      where: { procedimentoId: request.params.id, areaSistema },
      include: { produto: { select: { id: true, nome: true, unidadeMedida: true, ativo: true } } },
      orderBy: { produto: { nome: "asc" } },
    });
    return response.json({
      itens,
      procedimentoId: procedimento.id,
      procedimentoNome: procedimento.nome,
    });
  } catch (error) { return responderErro(error, response); }
}

export async function salvarInsumosProcedimento(request, response) {
  try {
    const areaSistema = obterAreaAtivaContexto();
    const entradas = Array.isArray(request.body?.itens) ? request.body.itens : [];
    const normalizados = entradas.map((item) => {
      const produtoId = String(item?.produtoId || "").trim();
      let quantidadePrevista;
      try { quantidadePrevista = new Prisma.Decimal(item?.quantidadePrevista).toDecimalPlaces(3); }
      catch { throw falha("Informe uma quantidade prevista valida."); }
      if (!produtoId || quantidadePrevista.lessThanOrEqualTo(0)) throw falha("Produto e quantidade maior que zero são obrigatórios.");
      return { produtoId, quantidadePrevista, ativo: item?.ativo !== false };
    });
    if (new Set(normalizados.map((item) => item.produtoId)).size !== normalizados.length) throw falha("Um produto não pode ser repetido.");

    let procedimentoNome = null;
    const itens = await prisma.$transaction(async (cliente) => {
      const procedimento = await validarProcedimento(cliente, request.params.id, areaSistema);
      procedimentoNome = procedimento.nome;
      const escopoProduto = whereEscopoArea(areaSistema);
      const produtos = await cliente.produto.findMany({
        where: {
          id: { in: normalizados.map((item) => item.produtoId) },
          ativo: true,
          deletedAt: null,
          ...(escopoProduto.OR ? { AND: [escopoProduto] } : {}),
        },
        select: { id: true },
      });
      if (produtos.length !== normalizados.length) throw falha("Existe produto inexistente, inativo ou de outra área na configuração.");
      await cliente.procedimentoInsumo.deleteMany({
        where: { procedimentoId: request.params.id, areaSistema,
          ...(normalizados.length ? { produtoId: { notIn: normalizados.map((item) => item.produtoId) } } : {}) },
      });
      for (const item of normalizados) {
        await cliente.procedimentoInsumo.upsert({
          where: { procedimentoId_produtoId_areaSistema: { procedimentoId: request.params.id, produtoId: item.produtoId, areaSistema } },
          create: { procedimentoId: request.params.id, areaSistema, ...item },
          update: { quantidadePrevista: item.quantidadePrevista, ativo: item.ativo },
        });
      }
      return cliente.procedimentoInsumo.findMany({
        where: { procedimentoId: request.params.id, areaSistema },
        include: { produto: { select: { id: true, nome: true, unidadeMedida: true, ativo: true } } },
        orderBy: { produto: { nome: "asc" } },
      });
    }, { timeout: 15_000 });
    // Nome do procedimento na resposta: a auditoria da ficha de
    // insumos descreve o procedimento certo (varredura 11).
    return response.json({
      itens,
      procedimentoId: request.params.id,
      procedimentoNome,
    });
  } catch (error) { return responderErro(error, response); }
}
