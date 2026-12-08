import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Movimentações dos Consumos por Procedimento",
    "clientePrisma": "consumoEstoqueProcedimentoMovimentacao",
    "campos": [
        {
            "nome": "consumoEstoqueProcedimentoId",
            "rotulo": "Consumo do procedimento",
            "tipo": "relacao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": {
                "modelo": "ConsumoEstoqueProcedimento",
                "campoValor": "id",
                "campoRotulo": "origemRegistroId"
            }
        },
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
        }
    ],
    "camposPesquisa": [],
    "camposFiltro": [
        "consumoEstoqueProcedimentoId",
        "movimentacaoEstoqueId"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "consumoEstoqueProcedimentoId",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarConsumoEstoqueProcedimentoMovimentacao(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarConsumoEstoqueProcedimentoMovimentacaoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarConsumoEstoqueProcedimentoMovimentacao(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarConsumoEstoqueProcedimentoMovimentacao(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirConsumoEstoqueProcedimentoMovimentacao(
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
