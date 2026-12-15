import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";
import { exemplosPorArea } from "../../utils/area-sistema";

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
      "placeholder": "Ex.: Categoria de materiais"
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
      "nome": "areaSistema",
      "rotulo": "Área",
      "tipo": "selecao",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Selecione a área",
      "formatarValorListagem": (valor: unknown) =>
        valor === "ODONTOLOGIA"
          ? "Odontologia"
          : valor === "HARMONIZACAO"
            ? "Harmonização"
            : "Ambas",
      "opcoes": [
        { "valor": "ODONTOLOGIA", "rotulo": "Odontologia" },
        { "valor": "HARMONIZACAO", "rotulo": "Harmonização" },
        { "valor": "AMBAS", "rotulo": "Ambas (compartilhada)" }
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
  const { areaAtiva } = useAuth();
  // Grupo padrão e área padrão = ambiente ativo: categoria criada na
  // Harmonização não nasce como "Odontologia" nem vaza para lá.
  const configuracaoArea = useMemo<ConfiguracaoModuloCrud>(() => ({
    ...configuracao,
    campos: configuracao.campos.map((campo) => {
      if (campo.nome === "nome") {
        return { ...campo, placeholder: exemplosPorArea.categoriaProduto(areaAtiva) };
      }
      if (campo.nome === "codigo") {
        return { ...campo, placeholder: exemplosPorArea.codigoCategoriaProduto(areaAtiva) };
      }
      if (campo.nome === "grupo") {
        return {
          ...campo,
          placeholder: "Selecione o grupo",
          // Grupo da outra área não é opção neste ambiente.
          opcoes: (campo.opcoes ?? []).filter((opcao) => {
            const valor = typeof opcao === "string" ? opcao : opcao.valor;
            if (areaAtiva === "ODONTOLOGIA") return valor !== "Harmonização facial";
            if (areaAtiva === "HARMONIZACAO") return valor !== "Odontologia";
            return valor !== "Harmonização facial" && valor !== "Odontologia";
          }),
        };
      }
      if (campo.nome === "areaSistema") {
        return {
          ...campo,
          obrigatorio: true,
          placeholder: "Selecione a área (somente esta área ou Ambas)",
          // Área travada no ambiente ativo: só área atual ou Ambas.
          opcoes: areaAtiva
            ? [
                {
                  valor: areaAtiva,
                  rotulo:
                    areaAtiva === "ODONTOLOGIA"
                      ? "Odontologia"
                      : "Harmonização",
                },
                { valor: "AMBAS", rotulo: "Ambas (compartilhada)" },
              ]
            : campo.opcoes,
        };
      }
      return campo;
    }),
  }), [areaAtiva]);
  return (
    <ModuloCrudGenerico
      key={areaAtiva || "sem-area"}
      configuracao={configuracaoArea}
    />
  );
}

export default CategoriasProdutos;
