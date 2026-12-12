import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Salas de Atendimento",
    "clientePrisma": "salaAtendimento",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da sala",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "codigo",
            "rotulo": "Código ou identificação",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": true,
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
            "nome": "tipo",
            "rotulo": "Tipo da sala",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "capacidade",
            "rotulo": "Capacidade de pessoas",
            "tipo": "inteiro",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "permiteAgendamento",
            "rotulo": "Disponível para agendamento",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "usoExclusivo",
            "rotulo": "Sala de uso exclusivo",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "corAgenda",
            "rotulo": "Cor de identificação na agenda",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "observacoes",
            "rotulo": "Observações",
            "tipo": "texto_longo",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "ativo",
            "rotulo": "Sala ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "tipo",
        "localizacao",
        "observacoes"
    ],
    "camposFiltro": [
        "tipo",
        "permiteAgendamento",
        "usoExclusivo",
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

export function listarSalasAtendimento(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarSalaAtendimentoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarSalaAtendimento(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarSalaAtendimento(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirSalaAtendimento(
  id,
) {
  return crud.excluir(
    id,
  );
}
