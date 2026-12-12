import prisma from "../lib/prisma-multiarea.js";
import { extrairDataPuraISO, hojeSaoPauloISO } from "../utils/data-calendario.js";

const DIA_EM_MILISSEGUNDOS = 24 * 60 * 60 * 1000;

function inicioDiaUtc(data) {
  return Date.UTC(
    data.getUTCFullYear(),
    data.getUTCMonth(),
    data.getUTCDate(),
  );
}

export function classificarValidade(dataValidade, agora = new Date()) {
  if (!dataValidade) return "SEM_VALIDADE";

  // Validade é data pura: compara o dia literal com hoje em
  // São Paulo (à noite, o dia UTC já virou e marcava vencido).
  const validadeISO = extrairDataPuraISO(dataValidade);
  const hojeISO = hojeSaoPauloISO(agora);
  const dias = validadeISO
    ? Math.round(
        (Date.parse(`${validadeISO}T12:00:00Z`) -
          Date.parse(`${hojeISO}T12:00:00Z`)) /
          DIA_EM_MILISSEGUNDOS,
      )
    : Math.round(
        (inicioDiaUtc(new Date(dataValidade)) - inicioDiaUtc(agora)) /
          DIA_EM_MILISSEGUNDOS,
      );

  if (dias < 0) return "VENCIDO";
  if (dias <= 30) return "ATE_30_DIAS";
  if (dias <= 60) return "DE_31_A_60_DIAS";
  return "NORMAL";
}

function serializarDecimal(valor) {
  return valor?.toString?.() ?? String(valor);
}

export async function obterAlertasEstoque({
  areaSistema,
  agora = new Date(),
  clientePrisma = prisma,
}) {
  const [estoques, lotes] = await Promise.all([
    clientePrisma.produtoEstoque.findMany({
      where: { areaSistema, deletedAt: null },
      select: {
        produtoId: true,
        saldoAtual: true,
        estoqueMinimo: true,
        produto: { select: { nome: true } },
      },
      orderBy: { produto: { nome: "asc" } },
    }),
    clientePrisma.produtoLote.findMany({
      where: {
        areaSistema,
        ativo: true,
        saldoAtual: { gt: 0 },
      },
      select: {
        id: true,
        produtoId: true,
        numeroLote: true,
        dataValidade: true,
        saldoAtual: true,
        produto: { select: { nome: true } },
      },
      orderBy: [
        { dataValidade: { sort: "asc", nulls: "last" } },
        { numeroLote: "asc" },
      ],
    }),
  ]);

  const itensEstoqueBaixo = estoques
    .filter((item) => item.saldoAtual.lte(item.estoqueMinimo))
    .map((item) => ({
      produtoId: item.produtoId,
      produtoNome: item.produto.nome,
      saldoAtual: serializarDecimal(item.saldoAtual),
      estoqueMinimo: serializarDecimal(item.estoqueMinimo),
    }));

  const validade = {
    vencidos: [],
    ate30Dias: [],
    de31a60Dias: [],
    normal: [],
    semValidade: [],
  };
  const destinoPorClassificacao = {
    VENCIDO: validade.vencidos,
    ATE_30_DIAS: validade.ate30Dias,
    DE_31_A_60_DIAS: validade.de31a60Dias,
    NORMAL: validade.normal,
    SEM_VALIDADE: validade.semValidade,
  };

  for (const lote of lotes) {
    const classificacao = classificarValidade(lote.dataValidade, agora);
    destinoPorClassificacao[classificacao].push({
      produtoId: lote.produtoId,
      produtoNome: lote.produto.nome,
      produtoLoteId: lote.id,
      numeroLote: lote.numeroLote,
      dataValidade: lote.dataValidade,
      saldoAtual: serializarDecimal(lote.saldoAtual),
      classificacao,
    });
  }

  return {
    estoqueBaixo: {
      quantidade: itensEstoqueBaixo.length,
      itens: itensEstoqueBaixo,
    },
    validade,
  };
}
