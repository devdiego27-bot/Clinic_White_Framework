import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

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
                "rota": "produtos"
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
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos"
            }
        },
        {
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos"
            }
        },
        {
            "nome": "produtoId",
            "tipo": "relacao",
            "relacao": {
                "modelo": "Produto",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "produtos"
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

export function listarOpcoesRelacao(
  campo,
  busca,
  limite,
) {
  return crud.listarOpcoesRelacao(campo, busca, limite);
}
