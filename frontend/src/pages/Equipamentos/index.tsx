import { useMemo } from "react";
import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";
import { useAuth } from "../../contexts/AuthContext";
import { exemplosPorArea } from "../../utils/area-sistema";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = {
  "titulo": "Equipamentos",
  "descricao": "Cadastro e controle dos equipamentos, aparelhos, mobiliários e bens utilizados pela clínica, incluindo patrimônio, manutenção, garantia, localização e disponibilidade.",
  "rota": "equipamentos",
  "secao": "ADMINISTRACAO",
  "campos": [
    {
      "nome": "nome",
      "rotulo": "Nome do equipamento",
      "tipo": "texto",
      "obrigatorio": true,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Autoclave 21 litros"
    },
    {
      "nome": "codigoPatrimonio",
      "rotulo": "Código de patrimônio",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": true,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: PAT-001"
    },
    {
      "nome": "tipo",
      "rotulo": "Tipo do equipamento",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": true,
      "placeholder": "Selecione o tipo",
      "opcoes": [
        "Equipamento odontológico",
        "Equipamento de harmonização",
        "Equipamento de fotografia",
        "Equipamento de esterilização",
        "Equipamento de informática",
        "Equipamento administrativo",
        "Mobiliário",
        "Instrumental",
        "Outro"
      ]
    },
    {
      "nome": "marca",
      "rotulo": "Marca",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Cristófoli"
    },
    {
      "nome": "modeloEquipamento",
      "rotulo": "Modelo",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Vitale Class 21"
    },
    {
      "nome": "numeroSerie",
      "rotulo": "Número de série",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": true,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Número de série do fabricante"
    },
    {
      "nome": "salaAtual",
      "rotulo": "Sala ou localização atual",
      "tipo": "texto",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Ex.: Consultório 01"
    },
    {
      "nome": "dataAquisicao",
      "rotulo": "Data de aquisição",
      "tipo": "data",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false
    },
    {
      "nome": "valorAquisicao",
      "rotulo": "Valor de aquisição",
      "tipo": "moeda",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "0,00"
    },
    {
      "nome": "garantiaAte",
      "rotulo": "Garantia até",
      "tipo": "data",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false
    },
    {
      "nome": "ultimaManutencao",
      "rotulo": "Última manutenção",
      "tipo": "data",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false
    },
    {
      "nome": "proximaManutencao",
      "rotulo": "Próxima manutenção",
      "tipo": "data",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": false,
      "permitirPesquisa": false
    },
    {
      "nome": "periodicidadeManutencaoDias",
      "rotulo": "Periodicidade da manutenção em dias",
      "tipo": "inteiro",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": false,
      "placeholder": "Ex.: 180"
    },
    {
      "nome": "exigeManutencao",
      "rotulo": "Exige manutenção periódica",
      "tipo": "booleano",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": true,
      "permitirPesquisa": false
    },
    {
      "nome": "statusEquipamento",
      "rotulo": "Situação do equipamento",
      "tipo": "selecao",
      "obrigatorio": true,
      "unico": false,
      "exibirNaListagem": true,
      "permitirFiltro": true,
      "permitirPesquisa": false,
      "placeholder": "Selecione a situação",
      "opcoes": [
        "Disponível",
        "Em uso",
        "Em manutenção",
        "Indisponível",
        "Baixado"
      ]
    },
    {
      "nome": "observacoes",
      "rotulo": "Observações técnicas",
      "tipo": "texto_longo",
      "obrigatorio": false,
      "unico": false,
      "exibirNaListagem": false,
      "permitirFiltro": false,
      "permitirPesquisa": true,
      "placeholder": "Informações técnicas, acessórios, restrições e histórico"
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
      "rotulo": "Equipamento ativo",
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


function configuracaoComArea(
  areaAtiva: string | null | undefined,
): ConfiguracaoModuloCrud {
  // Campo Área travado no ambiente ativo: só a área atual ou Ambas,
  // nunca cadastrar/mover para a outra área a partir daqui.
  return {
    ...configuracao,
    campos: configuracao.campos.map((campo) =>
      campo.nome === "nome"
        ? { ...campo, placeholder: exemplosPorArea.equipamentoNome(areaAtiva) }
        : campo.nome === "marca"
          ? { ...campo, placeholder: exemplosPorArea.equipamentoMarca(areaAtiva) }
          : campo.nome === "salaAtual"
            ? { ...campo, placeholder: exemplosPorArea.equipamentoSala(areaAtiva) }
            : campo.nome === "tipo"
        ? {
            ...campo,
            // Sem padrão presumido (nasce vazio) e sem o tipo da
            // outra área na lista deste ambiente.
            opcoes: (campo.opcoes ?? []).filter((opcao) => {
              const valor = typeof opcao === "string" ? opcao : opcao.valor;
              if (areaAtiva === "HARMONIZACAO") return valor !== "Equipamento odontológico";
              if (areaAtiva === "ODONTOLOGIA") return valor !== "Equipamento de harmonização";
              // Sem área conhecida, nenhum tipo de área específica
              // (era assim que "Equipamento odontológico" aparecia
              // na Harmonização quando a área ainda não carregou).
              return (
                valor !== "Equipamento odontológico" &&
                valor !== "Equipamento de harmonização"
              );
            }),
          }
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

function Equipamentos() {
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

export default Equipamentos;
