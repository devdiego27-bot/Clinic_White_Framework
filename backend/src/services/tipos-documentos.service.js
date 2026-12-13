import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    {
    "titulo": "Tipos de Documentos",
    "clientePrisma": "tipoDocumento",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome do tipo de documento",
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
            "nome": "categoriaDocumento",
            "rotulo": "Categoria do documento",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "assinaturaPaciente",
            "rotulo": "Exige assinatura do paciente",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "assinaturaProfissional",
            "rotulo": "Exige assinatura do profissional",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "obrigatorioNoProntuario",
            "rotulo": "Obrigatório no prontuário",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "permiteMultiplosArquivos",
            "rotulo": "Permitir vários arquivos",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "possuiValidade",
            "rotulo": "Documento possui validade",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "validadePadraoDias",
            "rotulo": "Validade padrão em dias",
            "tipo": "inteiro",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "formatosPermitidos",
            "rotulo": "Formatos de arquivo permitidos",
            "tipo": "texto",
            "obrigatorio": false,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "descricao",
            "rotulo": "Descrição e orientações",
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
            "rotulo": "Tipo de documento ativo",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "categoriaDocumento",
        "formatosPermitidos",
        "descricao"
    ],
    "camposFiltro": [
        "categoriaDocumento",
        "aplicacao",
        "exigeAssinatura",
        "assinaturaPaciente",
        "assinaturaProfissional",
        "obrigatorioNoProntuario",
        "possuiValidade",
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

export function listarTiposDocumentos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarTipoDocumentoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarTipoDocumento(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizarTipoDocumento(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirTipoDocumento(
  id,
) {
  return crud.excluir(
    id,
  );
}
