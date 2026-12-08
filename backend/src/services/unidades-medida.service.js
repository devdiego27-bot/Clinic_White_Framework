import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Unidades de Medida",
    "clientePrisma": "unidadeMedida",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da unidade",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "sigla",
            "rotulo": "Sigla",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "tipo",
            "rotulo": "Tipo de medida",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [
                "Quantidade",
                "Peso",
                "Volume",
                "Comprimento",
                "Área",
                "Tempo",
                "Outro"
            ]
        },
        {
            "nome": "permiteFracionamento",
            "rotulo": "Permitir fracionamento",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "casasDecimais",
            "rotulo": "Casas decimais",
            "tipo": "inteiro",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "descricao",
            "rotulo": "Descrição",
            "tipo": "texto_longo",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "ativo",
            "rotulo": "Unidade ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "sigla",
        "descricao"
    ],
    "camposFiltro": [
        "nome",
        "tipo",
        "permiteFracionamento",
        "ativo"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "nome"
},
  );

export {
  ErroCrudGenerico,
};

export function listarUnidadesMedida(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarUnidadeMedidaPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarUnidadeMedida(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarUnidadeMedida(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirUnidadeMedida(
  id,
) {
  return crud.excluir(
    id,
  );
}
