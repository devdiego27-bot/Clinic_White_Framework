import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Categorias de Produtos",
  "descricao": "Cadastro das categorias utilizadas para organizar produtos, materiais, medicamentos e insumos da clínica.",
  "rota": "categorias-produtos",
  "secao": "CLINICA",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome da categoria",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Toxinas botulínicas"
    },
    {
      "nome": "codigo",
      "rotulo": "Código interno",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: TOX"
    },
    {
      "nome": "grupo",
      "rotulo": "Grupo principal",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "placeholder": "Selecione o grupo",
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
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "controlaValidade",
      "rotulo": "Controlar validade",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "permiteEstoqueNegativo",
      "rotulo": "Permitir estoque negativo",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "descricao",
      "rotulo": "Descrição",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Descreva quais produtos pertencem a esta categoria"
    },
    {
      "nome": "ativo",
      "rotulo": "Categoria ativa",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    }
  ],
  "permissoes": {
    "visualizar": [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO"
    ],
    "criar": [
      "ADMIN",
      "FINANCEIRO"
    ],
    "editar": [
      "ADMIN",
      "FINANCEIRO"
    ],
    "excluir": [
      "ADMIN"
    ]
  },
  "recursos": {
    "listagem": true,
    "cadastro": true,
    "edicao": true,
    "exclusao": true,
    "filtros": true,
    "paginacao": true,
    "auditoria": true,
    "exclusaoLogica": true
  }
} satisfies ConfiguracaoModuloCrud;

function CategoriasProdutos() {
  return (
    <ModuloCrudGenerico
      configuracao={
        configuracao
      }
    />
  );
}

export default CategoriasProdutos;
