import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Marcas de Produtos",
    "clientePrisma": "marcaProduto",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da marca",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "codigo",
            "rotulo": "Código interno",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "fabricante",
            "rotulo": "Fabricante",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "paisOrigem",
            "rotulo": "País de origem",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "telefone",
            "rotulo": "Telefone",
            "tipo": "telefone",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "email",
            "rotulo": "E-mail",
            "tipo": "email",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "site",
            "rotulo": "Site",
            "tipo": "texto",
            "obrigatorio": false,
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
            "nome": "areaSistema",
            "rotulo": "Área",
            "tipo": "selecao",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [
                "ODONTOLOGIA",
                "HARMONIZACAO",
                "AMBAS"
            ]
        },
        {
            "nome": "ativo",
            "rotulo": "Marca ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "fabricante",
        "paisOrigem",
        "telefone",
        "email",
        "site",
        "descricao"
    ],
    "camposFiltro": [
        "nome",
        "paisOrigem",
        "ativo"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "nome",
    "multiArea": {
        "modo": "ESCOPO"
    }
},
  );

export {
  ErroCrudGenerico,
};

export function listarMarcasProdutos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarMarcaProdutoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarMarcaProduto(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarMarcaProduto(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirMarcaProduto(
  id,
) {
  return crud.excluir(
    id,
  );
}
