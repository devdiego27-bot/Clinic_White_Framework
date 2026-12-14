import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Unidades de Medida",
  "descricao": "Cadastro das unidades utilizadas para controlar produtos, materiais, medicamentos e insumos da clínica.",
  "rota": "unidades-medida",
  "secao": "CLINICA",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome da unidade",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Unidade"
    },
    {
      "nome": "sigla",
      "rotulo": "Sigla",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: UN"
    },
    {
      "nome": "tipo",
      "rotulo": "Tipo de medida",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "placeholder": "Selecione o tipo",
      "opcoes": [
        "Quantidade",
        "Peso",
        "Volume",
        "Comprimento",
        "Área",
        "Tempo",
        "Outro"
      ]
    },
    {
      "nome": "permiteFracionamento",
      "rotulo": "Permitir fracionamento",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "casasDecimais",
      "rotulo": "Casas decimais",
      "tipo": "inteiro",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Ex.: 2"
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
      "placeholder": "Informações adicionais sobre a utilização desta unidade"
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
      "rotulo": "Unidade ativa",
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
      campo.nome === "areaSistema"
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

function UnidadesMedida() {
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

export default UnidadesMedida;
