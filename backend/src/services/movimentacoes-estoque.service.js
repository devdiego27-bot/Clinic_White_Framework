import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";
import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Movimentações de Estoque",
    "clientePrisma": "movimentacaoEstoque",
    "campos": [
        {
            "nome": "produtoId",
            "rotulo": "Produto",
            "tipo": "relacao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos",
                "escopoArea": true,
                "somenteAtivos": true,
                "exclusaoLogica": true
            }
        },
        {
            "nome": "tipoMovimentacao",
            "rotulo": "Tipo de movimentação",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [
                "SALDO_INICIAL",
                "ENTRADA",
                "SAIDA",
                "CONSUMO",
                "AJUSTE_POSITIVO",
                "AJUSTE_NEGATIVO",
                "TRANSFERENCIA_SAIDA",
                "TRANSFERENCIA_ENTRADA",
                "ESTORNO"
            ],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "quantidade",
            "rotulo": "Quantidade",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "saldoAnterior",
            "rotulo": "Saldo anterior",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "saldoPosterior",
            "rotulo": "Saldo posterior",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "custoUnitario",
            "rotulo": "Custo unitário",
            "tipo": "decimal",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "custoTotal",
            "rotulo": "Custo total",
            "tipo": "decimal",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "numeroLote",
            "rotulo": "Número do lote",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "dataValidade",
            "rotulo": "Data de validade",
            "tipo": "data",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "origem",
            "rotulo": "Origem",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [
                "MANUAL",
                "INVENTARIO",
                "PROCEDIMENTO",
                "ESTORNO",
                "TRANSFERENCIA_AREA",
                "SALDO_INICIAL"
            ],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "responsavel",
            "rotulo": "Responsável",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "observacao",
            "rotulo": "Observação",
            "tipo": "texto_longo",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "movimentacaoOrigemId",
            "rotulo": "Movimentação de origem",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "estornadaEm",
            "rotulo": "Estornada em",
            "tipo": "data_hora",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        }
    ],
    "camposPesquisa": [
        "produtoId",
        "numeroLote",
        "responsavel",
        "observacao"
    ],
    "camposFiltro": [
        "produtoId",
        "tipoMovimentacao",
        "numeroLote",
        "dataValidade",
        "origem",
        "movimentacaoOrigemId",
        "estornadaEm"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "tipoMovimentacao",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": [
        {
            "nome": "movimentacaoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "MovimentacaoEstoque",
                "campoValor": "id",
                "campoRotulo": "numeroLote",
                "rota": "movimentacoes-estoque"
            }
        },
        {
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos",
                "escopoArea": true,
                "somenteAtivos": true,
                "exclusaoLogica": true
            }
        },
        {
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos",
                "escopoArea": true,
                "somenteAtivos": true,
                "exclusaoLogica": true
            }
        },
        {
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos",
                "escopoArea": true,
                "somenteAtivos": true,
                "exclusaoLogica": true
            }
        }
    ]
},
  );

export {
  ErroCrudGenerico,
};

export function listarMovimentacaoEstoque(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarMovimentacaoEstoquePorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarMovimentacaoEstoque(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarMovimentacaoEstoque(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirMovimentacaoEstoque(
  id,
) {
  return crud.excluir(
    id,
  );
}

const ROTULOS_TIPO_MOVIMENTACAO = {
  SALDO_INICIAL: "Saldo inicial",
  ENTRADA: "Entrada",
  SAIDA: "Saída",
  CONSUMO: "Consumo",
  AJUSTE_POSITIVO: "Ajuste positivo",
  AJUSTE_NEGATIVO: "Ajuste negativo",
  TRANSFERENCIA_SAIDA: "Transferência (saída)",
  TRANSFERENCIA_ENTRADA: "Transferência (entrada)",
};

// Estorno por busca legível (produto, tipo, quantidade, lote, data),
// sem exigir o ID interno da movimentação. Só movimentações da área
// ativa ainda não estornadas (estorno de estorno não entra).
export async function listarOpcoesMovimentacaoParaEstorno(busca = "", limite = 20) {
  const areaSistema = obterAreaAtivaContexto();
  const limiteSeguro = Math.min(50, Math.max(1, Number(limite) || 20));
  const movimentacoes = await prisma.movimentacaoEstoque.findMany({
    where: {
      ...(areaSistema ? { areaSistema } : {}),
      estornadaEm: null,
      tipoMovimentacao: { not: "ESTORNO" },
    },
    include: { produto: { select: { nome: true, unidadeMedida: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const opcoes = movimentacoes.map((movimentacao) => {
    const data = new Date(movimentacao.createdAt).toLocaleDateString("pt-BR");
    const tipo = ROTULOS_TIPO_MOVIMENTACAO[movimentacao.tipoMovimentacao] || movimentacao.tipoMovimentacao;
    const lote = movimentacao.numeroLote ? ` · lote ${movimentacao.numeroLote}` : "";
    return {
      valor: movimentacao.id,
      rotulo: `${movimentacao.produto?.nome || "Produto"} — ${tipo} de ${Number(movimentacao.quantidade)} ${movimentacao.produto?.unidadeMedida || ""} em ${data}${lote}`,
    };
  });
  return filtrarPorBuscaSemAcento(opcoes, String(busca || "").trim(), ["rotulo"])
    .slice(0, limiteSeguro);
}

export function listarOpcoesRelacao(
  campo,
  busca,
  limite,
) {
  if (campo === "movimentacaoId") {
    return listarOpcoesMovimentacaoParaEstorno(busca, limite);
  }
  return crud.listarOpcoesRelacao(campo, busca, limite);
}
