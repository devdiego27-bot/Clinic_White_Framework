import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Tipos de Documentos",
  "descricao": "Cadastro dos tipos de documentos da clínica. A emissão de receita, fórmula, exames, atestado, termos e contratos acontece só em Documentos do paciente, usando os modelos deste tipo.",
  "rota": "tipos-documentos",
  "secao": "ADMINISTRACAO",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome do tipo de documento",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Termo de consentimento"
    },
    {
      "nome": "codigo",
      "rotulo": "Código interno",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": true,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: TERMO-CONSENT"
    },
    {
      "nome": "categoriaDocumento",
      "rotulo": "Categoria do documento",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Selecione a categoria",
      "opcoes": [
        "Documento pessoal",
        "Termo de consentimento",
        "Contrato",
        "Anamnese",
        "Exame",
        "Fotografia clínica",
        "Receita",
        "Atestado",
        "Orçamento",
        "Comprovante",
        "Prontuário",
        "Documento administrativo",
        "Outro"
      ]
    },
    {
      "nome": "aplicacao",
      "rotulo": "Área de utilização",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "placeholder": "Selecione a utilização",
      "opcoes": [
        "Paciente",
        "Prontuário",
        "Procedimento",
        "Orçamento",
        "Financeiro",
        "Profissional",
        "Fornecedor",
        "Equipamento",
        "Administrativo",
        "Uso geral"
      ]
    },
    {
      "nome": "exigeAssinatura",
      "rotulo": "Exige assinatura",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "assinaturaPaciente",
      "rotulo": "Exige assinatura do paciente",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "assinaturaProfissional",
      "rotulo": "Exige assinatura do profissional",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "obrigatorioNoProntuario",
      "rotulo": "Obrigatório no prontuário",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "permiteMultiplosArquivos",
      "rotulo": "Permitir vários arquivos",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false
    },
    {
      "nome": "possuiValidade",
      "rotulo": "Documento possui validade",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "validadePadraoDias",
      "rotulo": "Validade padrão em dias",
      "tipo": "inteiro",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Ex.: 365"
    },
    {
      "nome": "formatosPermitidos",
      "rotulo": "Formatos de arquivo permitidos",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: PDF, JPG, PNG"
    },
    {
      "nome": "descricao",
      "rotulo": "Descrição e orientações",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Finalidade do documento e orientações para utilização"
    },
    {
      "nome": "areaSistema",
      "rotulo": "Área do documento",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "placeholder": "Selecione a área",
      "formatarValorListagem": (valor: unknown) =>
        valor === "ODONTOLOGIA"
          ? "Odontologia"
          : valor === "HARMONIZACAO"
            ? "Harmonização"
            : "Ambas as áreas",
      "opcoes": [
        { "valor": "ODONTOLOGIA", "rotulo": "Odontologia" },
        { "valor": "HARMONIZACAO", "rotulo": "Harmonização" },
        { "valor": "AMBAS", "rotulo": "Ambas (compartilhada)" }
      ]
    },
    {
      "nome": "ativo",
      "rotulo": "Situação do tipo de documento",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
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
      "RECEPCAO"
    ],
    "editar": [
      "ADMIN",
      "RECEPCAO"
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

function TiposDocumentos() {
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

export default TiposDocumentos;
