import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Origens de Pacientes",
    "clientePrisma": "origemPaciente",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da origem",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "codigo",
            "rotulo": "Código interno",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "grupo",
            "rotulo": "Grupo da origem",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "permiteCampanha",
            "rotulo": "Permitir vincular campanha",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "custoEstimadoAquisicao",
            "rotulo": "Custo estimado por paciente",
            "tipo": "moeda",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "descricao",
            "rotulo": "Descrição",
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
            "rotulo": "Origem ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "grupo",
        "canal",
        "descricao"
    ],
    "camposFiltro": [
        "grupo",
        "canal",
        "permiteIdentificarIndicador",
        "permiteCampanha",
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

export function listarOrigensPacientes(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarOrigemPacientePorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarOrigemPaciente(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarOrigemPaciente(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirOrigemPaciente(
  id,
) {
  return crud.excluir(
    id,
  );
}
