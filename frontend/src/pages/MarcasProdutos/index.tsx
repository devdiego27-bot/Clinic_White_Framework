import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";
import { exemplosPorArea } from "../../utils/area-sistema";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Marcas de Produtos",
  "descricao": "Cadastro das marcas e fabricantes dos produtos, materiais, medicamentos e insumos utilizados pela clínica.",
  "rota": "marcas-produtos",
  "secao": "CLINICA",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome da marca",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Marca do produto"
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
      "placeholder": "Ex.: ALL"
    },
    {
      "nome": "fabricante",
      "rotulo": "Fabricante",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Nome do fabricante ou laboratório"
    },
    {
      "nome": "paisOrigem",
      "rotulo": "País de origem",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Brasil"
    },
    {
      "nome": "telefone",
      "rotulo": "Telefone",
      "tipo": "telefone",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "(00) 00000-0000"
    },
    {
      "nome": "email",
      "rotulo": "E-mail",
      "tipo": "email",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "contato@marca.com.br"
    },
    {
      "nome": "site",
      "rotulo": "Site",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "https://www.marca.com.br"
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
      "placeholder": "Informações adicionais sobre a marca e seus produtos"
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
      "nome": "ativo",
      "rotulo": "Marca ativa",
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


function configuracaoComArea(
  areaAtiva: string | null | undefined,
): ConfiguracaoModuloCrud {
  // Campo Área travado no ambiente ativo: só a área atual ou Ambas,
  // nunca cadastrar/mover para a outra área a partir daqui.
  return {
    ...configuracao,
    campos: configuracao.campos.map((campo) =>
      campo.nome === "nome"
        ? { ...campo, placeholder: exemplosPorArea.marca(areaAtiva) }
        : campo.nome === "codigo"
          ? { ...campo, placeholder: exemplosPorArea.codigoMarca(areaAtiva) }
          : campo.nome === "areaSistema"
        ? {
            ...campo,
            obrigatorio: true,
          placeholder: "Selecione a área (somente esta área ou Ambas)",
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
          }
        : campo,
    ),
  };
}

function MarcasProdutos() {
  const { areaAtiva } = useAuth();
  const configuracaoArea = useMemo(
    () => configuracaoComArea(areaAtiva),
    [areaAtiva],
  );
  return (
    <ModuloCrudGenerico
      key={areaAtiva || "sem-area"}
      configuracao={configuracaoArea}
    />
  );
}

export default MarcasProdutos;
