import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Estoque por Área",
    "clientePrisma": "produtoEstoque",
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
                "rota": "produtos"
            }
        },
        {
            "nome": "saldoAtual",
            "rotulo": "Saldo atual",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "estoqueMinimo",
            "rotulo": "Estoque mínimo",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "custoMedio",
            "rotulo": "Custo médio",
            "tipo": "moeda",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "ultimaMovimentacaoEm",
            "rotulo": "Última movimentação",
            "tipo": "data_hora",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        }
    ],
    "camposPesquisa": [],
    "camposFiltro": [
        "produtoId"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "produtoId",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarProdutoEstoque(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarProdutoEstoquePorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarProdutoEstoque(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarProdutoEstoque(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirProdutoEstoque(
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
