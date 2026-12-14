import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Salas de Atendimento",
  "descricao": "Cadastro das salas, consultórios e ambientes utilizados nos atendimentos, procedimentos, avaliações e atividades administrativas da clínica.",
  "rota": "salas-atendimento",
  "secao": "ADMINISTRACAO",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome da sala",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Consultório 1"
    },
    {
      "nome": "codigo",
      "rotulo": "Código ou identificação",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: SALA-01"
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
      "nome": "tipo",
      "rotulo": "Tipo da sala",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Selecione o tipo da sala",
      "opcoes": [
        "Consultório",
        "Sala de procedimentos",
        "Sala de avaliação",
        "Sala de fotografia",
        "Sala de esterilização",
        "Sala administrativa",
        "Recepção",
        "Estoque",
        "Outra"
      ]
    },
    {
      "nome": "localizacao",
      "rotulo": "Localização",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Primeiro andar, corredor direito"
    },
    {
      "nome": "capacidade",
      "rotulo": "Capacidade de pessoas",
      "tipo": "inteiro",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Ex.: 3"
    },
    {
      "nome": "permiteAgendamento",
      "rotulo": "Disponível para agendamento",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "usoExclusivo",
      "rotulo": "Sala de uso exclusivo",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "corAgenda",
      "rotulo": "Cor de identificação na agenda",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Ex.: #C6A96B"
    },
    {
      "nome": "observacoes",
      "rotulo": "Observações",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Equipamentos disponíveis, restrições e outras informações"
    },
    {
      "nome": "ativo",
      "rotulo": "Sala ativa",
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
      "PROFISSIONAL"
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

function SalasAtendimento() {
  const { areaAtiva } = useAuth();
  const configuracaoArea = useMemo<ConfiguracaoModuloCrud>(() => ({
    ...configuracao,
    campos: configuracao.campos.map((campo) =>
      campo.nome === "areaSistema"
        ? {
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
          }
        : campo,
    ),
  }), [areaAtiva]);
  return (
    <ModuloCrudGenerico
      key={areaAtiva || "sem-area"}
      configuracao={configuracaoArea}
    />
  );
}

export default SalasAtendimento;
