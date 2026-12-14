import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Origens de Pacientes",
  "descricao": "Cadastro dos canais, campanhas, indicações e meios pelos quais os pacientes conheceram a clínica, permitindo análises de marketing, conversão, faturamento e retorno por origem.",
  "rota": "origens-pacientes",
  "secao": "ADMINISTRACAO",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome da origem",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Instagram"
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
      "placeholder": "Ex.: INSTAGRAM"
    },
    {
      "nome": "grupo",
      "rotulo": "Grupo da origem",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Selecione o grupo",
      "opcoes": [
        "Rede social",
        "Mecanismo de busca",
        "Indicação",
        "Tráfego pago",
        "Contato direto",
        "Evento ou campanha",
        "Parceria",
        "Localização física",
        "Outro"
      ]
    },
    {
      "nome": "canal",
      "rotulo": "Canal de atendimento",
      "tipo": "selecao",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Selecione o canal",
      "opcoes": [
        "Instagram",
        "Facebook",
        "TikTok",
        "Google",
        "WhatsApp",
        "Telefone",
        "Site",
        "Presencial",
        "Indicação",
        "Outro"
      ]
    },
    {
      "nome": "permiteIdentificarIndicador",
      "rotulo": "Permitir informar quem indicou",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "permiteCampanha",
      "rotulo": "Permitir vincular campanha",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "custoEstimadoAquisicao",
      "rotulo": "Custo estimado por paciente",
      "tipo": "moeda",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "0,00"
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
      "placeholder": "Informações adicionais sobre esta origem"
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
      "rotulo": "Origem ativa",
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

function OrigensPacientes() {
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

export default OrigensPacientes;
