import { validarValidadeLote } from "../modules/estoque/handlers-movimentacao-estoque.js";
import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Lotes de Estoque",
    "clientePrisma": "produtoLote",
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
            "nome": "numeroLote",
            "rotulo": "Número do lote",
            "tipo": "texto",
            "obrigatorio": true,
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
            "nome": "recebidoEm",
            "rotulo": "Recebido em",
            "tipo": "data_hora",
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
    "camposPesquisa": [
        "produtoId",
        "numeroLote"
    ],
    "camposFiltro": [
        "produtoId",
        "numeroLote",
        "dataValidade",
        "ativo"
    ],
    "exclusaoLogica": false,
    "campoOrdenacao": "numeroLote",
    "multiArea": {
        "modo": "DIRETO"
    },
    "camposRelacaoAcoes": []
},
  );

export {
  ErroCrudGenerico,
};

export function listarProdutoLote(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarProdutoLotePorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarProdutoLote(
  entrada,
) {
  // Lote vencido só com confirmação explícita (varredura 10).
  validarValidadeLote(entrada?.dataValidade, entrada || {});
  return crud.criar(
    entrada,
  );
}

export function atualizarProdutoLote(
  id,
  entrada,
) {
  if (entrada && Object.prototype.hasOwnProperty.call(entrada, "dataValidade")) {
    validarValidadeLote(entrada.dataValidade, entrada);
  }
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirProdutoLote(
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
