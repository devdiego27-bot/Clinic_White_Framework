import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Consumos de Estoque por Procedimento",
    "clientePrisma": "consumoEstoqueProcedimento",
    "campos": [
        {
            "nome": "origemTipo",
            "rotulo": "Tipo da origem",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "origemRegistroId",
            "rotulo": "Registro de origem",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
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
            "nome": "quantidadeRealizada",
            "rotulo": "Quantidade realizada",
            "tipo": "decimal",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [],
            "somenteLeitura": true,
            "relacao": null
        },
        {
            "nome": "estornadoEm",
            "rotulo": "Estornado em",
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
        "origemTipo",
        "origemRegistroId",
        "procedimentoId"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "origemTipo",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarConsumoEstoqueProcedimento(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarConsumoEstoqueProcedimentoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarConsumoEstoqueProcedimento(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarConsumoEstoqueProcedimento(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirConsumoEstoqueProcedimento(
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
