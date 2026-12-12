import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Estoque por Área",
  "descricao": "Saldo operacional dos produtos na área ativa (Odontologia ou Harmonização). Troque o ambiente no topo para ver a outra área; os saldos não se misturam.",
  "rota": "produto-estoque",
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
      "nome": "areaSistema",
      "rotulo": "Área",
      "tipo": "selecao",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "opcoes": [
        { "valor": "ODONTOLOGIA", "rotulo": "Odontologia" },
        { "valor": "HARMONIZACAO", "rotulo": "Harmonização" }
      ]
    },
    {
      "nome": "saldoAtual",
      "rotulo": "Saldo atual",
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
      "nome": "estoqueMinimo",
      "rotulo": "Estoque mínimo",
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
      "nome": "custoMedio",
      "rotulo": "Custo médio",
      "tipo": "moeda",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "precisao": 14,
      "escala": 4
    },
    {
      "nome": "status",
      "rotulo": "Status",
      "tipo": "selecao",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true,
      "opcoes": [
        { "valor": "EM_ESTOQUE", "rotulo": "Em estoque" },
        { "valor": "ESTOQUE_BAIXO", "rotulo": "Estoque baixo" },
        { "valor": "SEM_ESTOQUE", "rotulo": "Sem estoque" }
      ]
    },
    {
      "nome": "ultimaMovimentacaoEm",
      "rotulo": "Última movimentação",
      "tipo": "data_hora",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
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
    "exclusaoLogica": true
  },
  "acoes": []
  ,"obterIndicadorRegistro": (registro) =>
    Number(registro.saldoAtual) <= Number(registro.estoqueMinimo)
      ? { rotulo: "Estoque baixo", tom: "danger" as const }
      : null
} satisfies ConfiguracaoModuloCrud;

function ProdutoEstoque() {
  return (
    <ModuloCrudGenerico
      configuracao={
        configuracao
      }
    />
  );
}

export default ProdutoEstoque;
