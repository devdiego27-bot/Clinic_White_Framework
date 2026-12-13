import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Equipamentos",
    "clientePrisma": "equipamento",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome do equipamento",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "codigoPatrimonio",
            "rotulo": "Código de patrimônio",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "tipo",
            "rotulo": "Tipo do equipamento",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "modeloEquipamento",
            "rotulo": "Modelo",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "numeroSerie",
            "rotulo": "Número de série",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "salaAtual",
            "rotulo": "Sala ou localização atual",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "dataAquisicao",
            "rotulo": "Data de aquisição",
            "tipo": "data",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "valorAquisicao",
            "rotulo": "Valor de aquisição",
            "tipo": "moeda",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "garantiaAte",
            "rotulo": "Garantia até",
            "tipo": "data",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "ultimaManutencao",
            "rotulo": "Última manutenção",
            "tipo": "data",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "proximaManutencao",
            "rotulo": "Próxima manutenção",
            "tipo": "data",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "periodicidadeManutencaoDias",
            "rotulo": "Periodicidade da manutenção em dias",
            "tipo": "inteiro",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "exigeManutencao",
            "rotulo": "Exige manutenção periódica",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "statusEquipamento",
            "rotulo": "Situação do equipamento",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "areaSistema",
            "rotulo": "Área",
            "tipo": "selecao",
            "obrigatorio": false,
            "unico": false,
            "opcoes": [
                "ODONTOLOGIA",
                "HARMONIZACAO",
                "AMBAS"
            ]
        },
        {
            "nome": "ativo",
            "rotulo": "Equipamento ativo",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigoPatrimonio",
        "tipo",
        "marca",
        "modeloEquipamento",
        "numeroSerie",
        "salaAtual",
        "observacoes"
    ],
    "camposFiltro": [
        "tipo",
        "exigeManutencao",
        "statusEquipamento",
        "ativo"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "nome",
    "multiArea": {
        "modo": "ESCOPO"
    }
},
  );

export {
  ErroCrudGenerico,
};

export function listarEquipamentos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarEquipamentoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarEquipamento(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarEquipamento(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirEquipamento(
  id,
) {
  return crud.excluir(
    id,
  );
}
