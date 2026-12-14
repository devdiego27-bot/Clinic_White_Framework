import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { extrairDataPuraISO } from "../../utils/busca-e-datas";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

function classificarValidade(valor: unknown) {
  if (!valor) return { rotulo: "Sem validade", tom: "neutral" as const };
  // Validade é data pura: compara a parte AAAA-MM-DD literal com o
  // dia local de hoje, sem deslocamento de fuso (-1 dia).
  const pura = extrairDataPuraISO(valor);
  if (!pura) return { rotulo: "Sem validade", tom: "neutral" as const };
  const [ano, mes, dia] = pura.split("-").map(Number);
  const agora = new Date();
  const dias = Math.round(
    (Date.UTC(ano, mes - 1, dia) -
      Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate())) /
      86_400_000,
  );
  if (dias < 0) return { rotulo: "Validade vencida", tom: "danger" as const };
  if (dias <= 30) return { rotulo: "Vence em até 30 dias", tom: "warning" as const };
  if (dias <= 60) return { rotulo: "Vence em 31–60 dias", tom: "warning" as const };
  return { rotulo: "Validade normal (mais de 60 dias)", tom: "success" as const };
}

const configuracao = {
  "titulo": "Lotes de Estoque",
  "descricao": "Saldos operacionais por lote de produto, separados pela área ativa do sistema.",
  "rota": "produto-lote",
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
      "nome": "numeroLote",
      "rotulo": "Número do lote",
      "tipo": "texto",
      "obrigatorio": true,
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
      "nome": "custoUnitario",
      "rotulo": "Custo unitário",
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
      "nome": "recebidoEm",
      "rotulo": "Recebido em",
      "tipo": "data_hora",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "somenteLeitura": true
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
    },
    {
      "nome": "ativo",
      "rotulo": "Lote ativo",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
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
  "acoes": []
  ,"rotuloIndicadorRegistro": "Validade"
  ,"obterIndicadorRegistro": (registro) => classificarValidade(registro.dataValidade)
} satisfies ConfiguracaoModuloCrud;

function ProdutoLote() {
  return (
    <ModuloCrudGenerico
      configuracao={
        configuracao
      }
    />
  );
}

export default ProdutoLote;
