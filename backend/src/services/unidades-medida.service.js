import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";
import prisma from "../lib/prisma.js";
import { encontrarNomeDuplicado } from "../utils/normalizacao-texto.js";

// Duplicidade de nome/sigla com comparação normalizada (trim, caixa e
// acentos): o @unique do banco é exato, então "Unidade"/"unidade" e
// "UN"/"un" coexistiam. A checagem é prévia à gravação (a constraint
// exata continua como trava final) e ignora registros excluídos
// logicamente, para não quebrar a restauração automática do CRUD
// genérico.
async function garantirUnidadeDisponivel(
  entrada,
  ignorarId = null,
) {
  const nome =
    entrada?.nome;

  const sigla =
    entrada?.sigla;

  if (
    !String(nome ?? "").trim() &&
    !String(sigla ?? "").trim()
  ) {
    return;
  }

  const existentes =
    await prisma.unidadeMedida.findMany({
      where: {
        deletedAt:
          null,
      },

      select: {
        id:
          true,

        nome:
          true,

        sigla:
          true,
      },
    });

  const nomeDuplicado =
    encontrarNomeDuplicado(
      nome,
      existentes,
      {
        ignorarId,
      },
    );

  if (nomeDuplicado) {
    throw new ErroCrudGenerico(
      `Já existe uma unidade de medida chamada "${nomeDuplicado.nome}". Use um nome diferente ou edite a unidade existente.`,
      {
        status:
          409,

        codigo:
          "unidade_medida_duplicada",
      },
    );
  }

  const siglaDuplicada =
    encontrarNomeDuplicado(
      sigla,
      existentes,
      {
        ignorarId,

        campo:
          "sigla",
      },
    );

  if (siglaDuplicada) {
    throw new ErroCrudGenerico(
      `Já existe uma unidade de medida com a sigla "${siglaDuplicada.sigla}". Use uma sigla diferente ou edite a unidade existente.`,
      {
        status:
          409,

        codigo:
          "unidade_medida_sigla_duplicada",
      },
    );
  }
}

const crud =
  criarCrudGenerico(
    {
    "titulo": "Unidades de Medida",
    "clientePrisma": "unidadeMedida",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da unidade",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "sigla",
            "rotulo": "Sigla",
            "tipo": "texto",
            "obrigatorio": true,
            "unico": true,
            "opcoes": []
        },
        {
            "nome": "tipo",
            "rotulo": "Tipo de medida",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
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
            "opcoes": []
        },
        {
            "nome": "casasDecimais",
            "rotulo": "Casas decimais",
            "tipo": "inteiro",
            "obrigatorio": true,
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
            "rotulo": "Unidade ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "sigla",
        "descricao"
    ],
    "camposFiltro": [
        "nome",
        "tipo",
        "permiteFracionamento",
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

export function listarUnidadesMedida(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarUnidadeMedidaPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export async function criarUnidadeMedida(
  entrada,
) {
  await garantirUnidadeDisponivel(
    entrada,
  );

  return crud.criar(
    entrada,
  );
}

export async function atualizarUnidadeMedida(
  id,
  entrada,
) {
  await garantirUnidadeDisponivel(
    entrada,
    id,
  );

  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirUnidadeMedida(
  id,
) {
  return crud.excluir(
    id,
  );
}
