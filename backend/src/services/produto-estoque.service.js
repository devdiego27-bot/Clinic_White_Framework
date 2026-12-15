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
                "rota": "produtos",
                "escopoArea": true,
                "somenteAtivos": true,
                "exclusaoLogica": true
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
    "camposPesquisa": [
        "produtoId"
    ],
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

// Status sempre preenchido na tela (antes a coluna vinha vazia):
// derivado do saldo x mínimo da área ativa, com o critério único
// de estoque baixo (varredura 13): mínimo > 0 e saldo <= mínimo —
// o mesmo do alerta do Dashboard e da sugestão de compra.
export function statusEstoqueArea(registro) {
  const saldo = Number(registro?.saldoAtual ?? 0);
  const minimo = Number(registro?.estoqueMinimo ?? 0);
  if (saldo <= 0) return "SEM_ESTOQUE";
  if (minimo > 0 && saldo <= minimo) return "ESTOQUE_BAIXO";
  return "EM_ESTOQUE";
}

function comStatus(registro) {
  return registro ? { ...registro, status: statusEstoqueArea(registro) } : registro;
}

export async function listarProdutoEstoque(
  parametros,
) {
  const resultado = await crud.listar(
    parametros,
  );
  return { ...resultado, itens: resultado.itens.map(comStatus) };
}

export async function buscarProdutoEstoquePorId(
  id,
) {
  return comStatus(await crud.buscarPorId(
    id,
  ));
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
