import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Insumos do Procedimento",
    "clientePrisma": "procedimentoInsumo",
    "campos": [
        {
            "nome": "procedimentoId",
            "rotulo": "Procedimento",
            "tipo": "relacao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": {
                "modelo": "Procedimento",
                "campoValor": "id",
                "campoRotulo": "nome",
                "rota": "procedimentos"
            }
        },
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
            "nome": "quantidadePrevista",
            "rotulo": "Quantidade prevista",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "ativo",
            "rotulo": "Ativo",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        }
    ],
    "camposPesquisa": [],
    "camposFiltro": [
        "procedimentoId",
        "produtoId",
        "ativo"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "procedimentoId",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarProcedimentoInsumo(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarProcedimentoInsumoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarProcedimentoInsumo(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarProcedimentoInsumo(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirProcedimentoInsumo(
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
