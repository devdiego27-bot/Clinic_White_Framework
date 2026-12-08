import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Detalhes de Lotes da Movimentação",
    "clientePrisma": "movimentacaoEstoqueLote",
    "campos": [
        {
            "nome": "movimentacaoEstoqueId",
            "rotulo": "Movimentação de estoque",
            "tipo": "relacao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": {
                "modelo": "MovimentacaoEstoque",
                "campoValor": "id",
                "campoRotulo": "tipoMovimentacao"
            }
        },
        {
            "nome": "produtoLoteId",
            "rotulo": "Lote do produto",
            "tipo": "relacao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": {
                "modelo": "ProdutoLote",
                "campoValor": "id",
                "campoRotulo": "numeroLote"
            }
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
            "nome": "custoUnitario",
            "rotulo": "Custo unitário",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "custoTotal",
            "rotulo": "Custo total",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "saldoLoteAnterior",
            "rotulo": "Saldo anterior do lote",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "saldoLotePosterior",
            "rotulo": "Saldo posterior do lote",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        }
    ],
    "camposPesquisa": [],
    "camposFiltro": [
        "movimentacaoEstoqueId",
        "produtoLoteId"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "movimentacaoEstoqueId",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarMovimentacaoEstoqueLote(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarMovimentacaoEstoqueLotePorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarMovimentacaoEstoqueLote(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarMovimentacaoEstoqueLote(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirMovimentacaoEstoqueLote(
  id,
) {
  return crud.excluir(
    id,
  );
}

export function listarOpcoesRelacao(
  campo,
  busca,
  limite,
) {
  return crud.listarOpcoesRelacao(campo, busca, limite);
}
