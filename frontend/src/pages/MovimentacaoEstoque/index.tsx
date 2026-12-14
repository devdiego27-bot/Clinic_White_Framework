import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";
import { limparCodigosInternos } from "../../utils/texto-legivel";

// O backend grava o responsável como "Nome (id-interno)"; na tela
// aparece só o nome, sem o ID.
function formatarResponsavel(valor: unknown) {
  if (valor === null || valor === undefined || valor === "") {
    return "Não informado";
  }

  const texto = String(valor).trim();
  const semId = texto
    .replace(
      /\s*\((?:[0-9a-f]{8}-[0-9a-f-]{27,}|[A-Za-z0-9_-]{16,})\)\s*$/i,
      "",
    )
    .trim();

  return semId || "Não informado";
}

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
        { "valor": "SALDO_INICIAL", "rotulo": "Saldo inicial" },
        { "valor": "ENTRADA", "rotulo": "Entrada" },
        { "valor": "SAIDA", "rotulo": "Saída" },
        { "valor": "CONSUMO", "rotulo": "Consumo" },
        { "valor": "AJUSTE_POSITIVO", "rotulo": "Ajuste positivo" },
        { "valor": "AJUSTE_NEGATIVO", "rotulo": "Ajuste negativo" },
        { "valor": "ESTORNO", "rotulo": "Estorno" },
        { "valor": "TRANSFERENCIA_SAIDA", "rotulo": "Transferência (saída)" },
        { "valor": "TRANSFERENCIA_ENTRADA", "rotulo": "Transferência (entrada)" }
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
      "tipo": "moeda",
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
      "tipo": "moeda",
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
        { "valor": "MANUAL", "rotulo": "Manual" },
        { "valor": "INVENTARIO", "rotulo": "Inventário" },
        { "valor": "PROCEDIMENTO", "rotulo": "Procedimento" },
        { "valor": "ESTORNO", "rotulo": "Estorno" },
        { "valor": "TRANSFERENCIA_SAIDA", "rotulo": "Transferência (saída)" },
        { "valor": "TRANSFERENCIA_ENTRADA", "rotulo": "Transferência (entrada)" },
        { "valor": "SALDO_INICIAL", "rotulo": "Saldo inicial" },
        { "valor": "TRANSFERENCIA_AREA", "rotulo": "Transferência entre áreas" },
        { "valor": "COMPRA", "rotulo": "Compra" },
        { "valor": "AJUSTE", "rotulo": "Ajuste" }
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
      "somenteLeitura": true,
      "formatarValorListagem": formatarResponsavel
    },
    {
      "nome": "observacao",
      "rotulo": "Observação",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "somenteLeitura": true,
      "formatarValorListagem": (valor: unknown) =>
        limparCodigosInternos(valor) || "Não informado"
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
      "FINANCEIRO",
      "PROFISSIONAL"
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
          "tipo": "moeda",
          "obrigatorio": true,
          "placeholder": "R$ 0,00",
          "ajuda": "Custo de cada unidade deste lote, por exemplo R$ 500,00."
        },
        {
          "nome": "numeroLote",
          "rotulo": "Número do lote",
          "tipo": "texto",
          "obrigatorio": false,
          "ajuda": "Informe o lote recebido para o saldo ficar rastreável."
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
          "rotulo": "Quantidade física contada",
          "tipo": "decimal",
          "obrigatorio": true,
          "ajuda": "Quantidade que está na prateleira nesta área, por exemplo 10,5."
        },
        {
          "nome": "ajustePositivo",
          "rotulo": "A contagem encontrou mais do que o saldo do sistema?",
          "tipo": "selecao",
          "obrigatorio": true,
          "opcoes": [
            { "valor": "NAO", "rotulo": "Não, é igual ou menor" },
            { "valor": "SIM", "rotulo": "Sim, ajuste positivo" }
          ],
          "ajuda": "Se encontrou material a mais, informe lote, validade e custo desse lote."
        },
        {
          "nome": "numeroLote",
          "rotulo": "Número do lote encontrado",
          "tipo": "texto",
          "obrigatorio": true,
          "exibirQuando": { "campo": "ajustePositivo", "valores": ["SIM"] }
        },
        {
          "nome": "dataValidade",
          "rotulo": "Data de validade do lote",
          "tipo": "data",
          "obrigatorio": true,
          "exibirQuando": { "campo": "ajustePositivo", "valores": ["SIM"] }
        },
        {
          "nome": "custoUnitario",
          "rotulo": "Custo unitário do lote",
          "tipo": "moeda",
          "obrigatorio": true,
          "placeholder": "R$ 0,00",
          "ajuda": "Custo de cada unidade encontrada, por exemplo R$ 500,00.",
          "exibirQuando": { "campo": "ajustePositivo", "valores": ["SIM"] }
        },
        {
          "nome": "observacao",
          "rotulo": "Observação",
          "tipo": "texto_longo",
          "obrigatorio": true,
          "ajuda": "Por que a contagem divergiu do sistema?"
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
          "rotulo": "Movimentação (busque pelo produto)",
          "tipo": "relacao",
          "obrigatorio": true,
          "placeholder": "Ex.: produto, entrada, lote...",
          "relacao": {
            "modelo": "MovimentacaoEstoque",
            "campoValor": "id",
            "campoRotulo": "numeroLote",
            "rota": "movimentacoes-estoque"
          }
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
