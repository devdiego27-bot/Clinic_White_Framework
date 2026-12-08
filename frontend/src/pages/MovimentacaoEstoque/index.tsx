import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Movimentações de Estoque",
  "descricao": "Histórico imutável das movimentações de estoque separado por área do sistema.",
  "rota": "movimentacoes-estoque",
  "secao": "GESTAO",
  "campos": [
    {
      "nome": "produtoId",
      "rotulo": "Produto",
      "tipo": "relacao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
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
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "opcoes": [
        "SALDO_INICIAL",
        "ENTRADA",
        "SAIDA",
        "CONSUMO",
        "AJUSTE_POSITIVO",
        "AJUSTE_NEGATIVO",
        "ESTORNO"
      ]
    },
    {
      "nome": "quantidade",
      "rotulo": "Quantidade",
      "tipo": "decimal",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 3
    },
    {
      "nome": "saldoAnterior",
      "rotulo": "Saldo anterior",
      "tipo": "decimal",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 3
    },
    {
      "nome": "saldoPosterior",
      "rotulo": "Saldo posterior",
      "tipo": "decimal",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 3
    },
    {
      "nome": "custoUnitario",
      "rotulo": "Custo unitário",
      "tipo": "decimal",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 4
    },
    {
      "nome": "custoTotal",
      "rotulo": "Custo total",
      "tipo": "decimal",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 2
    },
    {
      "nome": "numeroLote",
      "rotulo": "Número do lote",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "somenteLeitura": true
    },
    {
      "nome": "dataValidade",
      "rotulo": "Data de validade",
      "tipo": "data",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "somenteLeitura": true
    },
    {
      "nome": "origem",
      "rotulo": "Origem",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "opcoes": [
        "MANUAL",
        "INVENTARIO",
        "PROCEDIMENTO",
        "ESTORNO",
        "SALDO_INICIAL"
      ]
    },
    {
      "nome": "responsavel",
      "rotulo": "Responsável",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "somenteLeitura": true
    },
    {
      "nome": "observacao",
      "rotulo": "Observação",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "somenteLeitura": true
    },
    {
      "nome": "movimentacaoOrigemId",
      "rotulo": "Movimentação de origem",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "somenteLeitura": true
    },
    {
      "nome": "estornadaEm",
      "rotulo": "Estornada em",
      "tipo": "data_hora",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "somenteLeitura": true
    }
  ],
  "permissoes": {
    "visualizar": [
      "ADMIN",
      "RECEPCAO",
      "FINANCEIRO"
    ],
    "criar": [
      "ADMIN"
    ],
    "editar": [
      "ADMIN"
    ],
    "excluir": [
      "ADMIN"
    ]
  },
  "recursos": {
    "listagem": true,
    "cadastro": false,
    "edicao": false,
    "exclusao": false,
    "filtros": true,
    "paginacao": true,
    "auditoria": true,
    "exclusaoLogica": false
  },
  "acoes": [
    {
      "nome": "registrarEntrada",
      "rotulo": "Registrar entrada",
      "metodo": "POST",
      "rota": "registrar-entrada",
      "perfis": [
        "ADMIN",
        "RECEPCAO"
      ],
      "campos": [
        {
          "nome": "produtoId",
          "rotulo": "Produto",
          "tipo": "relacao",
          "obrigatorio": true,
          "relacao": {
            "modelo": "Produto",
            "campoValor": "id",
            "campoRotulo": "nome",
            "rota": "produtos"
          }
        },
        {
          "nome": "quantidade",
          "rotulo": "Quantidade",
          "tipo": "decimal",
          "obrigatorio": true
        },
        {
          "nome": "custoUnitario",
          "rotulo": "Custo unitário",
          "tipo": "decimal",
          "obrigatorio": true
        },
        {
          "nome": "numeroLote",
          "rotulo": "Número do lote",
          "tipo": "texto",
          "obrigatorio": false
        },
        {
          "nome": "dataValidade",
          "rotulo": "Data de validade",
          "tipo": "data",
          "obrigatorio": false
        },
        {
          "nome": "observacao",
          "rotulo": "Observação",
          "tipo": "texto_longo",
          "obrigatorio": false
        }
      ],
      "visivelNoFrontend": true
    },
    {
      "nome": "registrarSaida",
      "rotulo": "Registrar saída",
      "metodo": "POST",
      "rota": "registrar-saida",
      "perfis": [
        "ADMIN",
        "RECEPCAO"
      ],
      "campos": [
        {
          "nome": "produtoId",
          "rotulo": "Produto",
          "tipo": "relacao",
          "obrigatorio": true,
          "relacao": {
            "modelo": "Produto",
            "campoValor": "id",
            "campoRotulo": "nome",
            "rota": "produtos"
          }
        },
        {
          "nome": "quantidade",
          "rotulo": "Quantidade",
          "tipo": "decimal",
          "obrigatorio": true
        },
        {
          "nome": "numeroLote",
          "rotulo": "Número do lote",
          "tipo": "texto",
          "obrigatorio": false
        },
        {
          "nome": "observacao",
          "rotulo": "Observação",
          "tipo": "texto_longo",
          "obrigatorio": false
        }
      ],
      "visivelNoFrontend": true
    },
    {
      "nome": "ajustarInventario",
      "rotulo": "Ajustar inventário",
      "metodo": "POST",
      "rota": "ajustar-inventario",
      "perfis": [
        "ADMIN"
      ],
      "campos": [
        {
          "nome": "produtoId",
          "rotulo": "Produto",
          "tipo": "relacao",
          "obrigatorio": true,
          "relacao": {
            "modelo": "Produto",
            "campoValor": "id",
            "campoRotulo": "nome",
            "rota": "produtos"
          }
        },
        {
          "nome": "quantidadeFisica",
          "rotulo": "Quantidade física",
          "tipo": "decimal",
          "obrigatorio": true
        },
        {
          "nome": "observacao",
          "rotulo": "Observação",
          "tipo": "texto_longo",
          "obrigatorio": true
        }
      ],
      "visivelNoFrontend": true
    },
    {
      "nome": "estornarMovimentacao",
      "rotulo": "Estornar movimentação",
      "metodo": "POST",
      "rota": "estornar-movimentacao",
      "perfis": [
        "ADMIN"
      ],
      "campos": [
        {
          "nome": "movimentacaoId",
          "rotulo": "Movimentação",
          "tipo": "texto",
          "obrigatorio": true
        },
        {
          "nome": "observacao",
          "rotulo": "Observação",
          "tipo": "texto_longo",
          "obrigatorio": true
        }
      ],
      "visivelNoFrontend": true
    }
  ]
} satisfies ConfiguracaoModuloCrud;

function MovimentacaoEstoque() {
  return (
    <ModuloCrudGenerico
      configuracao={
        configuracao
      }
    />
  );
}

export default MovimentacaoEstoque;
