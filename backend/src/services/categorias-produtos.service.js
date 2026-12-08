import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Categorias de Produtos",
    "clientePrisma": "categoriaProduto",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da categoria",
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
            "nome": "grupo",
            "rotulo": "Grupo principal",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [
                "Harmonização facial",
                "Odontologia",
                "Medicamentos",
                "Materiais descartáveis",
                "Higiene e limpeza",
                "Equipamentos",
                "Material administrativo",
                "Outro"
            ]
        },
        {
            "nome": "controlaLote",
            "rotulo": "Controlar lote",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "controlaValidade",
            "rotulo": "Controlar validade",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "permiteEstoqueNegativo",
            "rotulo": "Permitir estoque negativo",
            "tipo": "booleano",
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
            "rotulo": "Categoria ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "descricao"
    ],
    "camposFiltro": [
        "nome",
        "grupo",
        "controlaLote",
        "controlaValidade",
        "permiteEstoqueNegativo",
        "ativo"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "nome"
},
  );

export {
  ErroCrudGenerico,
};

export function listarCategoriasProdutos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarCategoriaProdutoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarCategoriaProduto(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarCategoriaProduto(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirCategoriaProduto(
  id,
) {
  return crud.excluir(
    id,
  );
}
