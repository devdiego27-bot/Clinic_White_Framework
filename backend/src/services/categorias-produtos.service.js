import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";
import prisma from "../lib/prisma.js";
import { encontrarNomeDuplicado } from "../utils/normalizacao-texto.js";

// Duplicidade de nome com comparação normalizada (trim, caixa e acentos):
// o @unique do banco é exato, então "Resina", "resina " e "Résina"
// coexistiam. A checagem é prévia à gravação (a constraint exata continua
// como trava final) e ignora registros excluídos logicamente, para não
// quebrar a restauração automática do CRUD genérico.
async function garantirNomeCategoriaDisponivel(
  nome,
  ignorarId = null,
) {
  if (!String(nome ?? "").trim()) {
    return;
  }

  const existentes =
    await prisma.categoriaProduto.findMany({
      where: {
        deletedAt:
          null,
      },

      select: {
        id:
          true,

        nome:
          true,
      },
    });

  const duplicada =
    encontrarNomeDuplicado(
      nome,
      existentes,
      {
        ignorarId,
      },
    );

  if (duplicada) {
    throw new ErroCrudGenerico(
      `Já existe uma categoria de produto chamada "${duplicada.nome}". Use um nome diferente ou edite a categoria existente.`,
      {
        status:
          409,

        codigo:
          "categoria_produto_duplicada",
      },
    );
  }
}

const crud =
  criarCrudGenerico(
    {
    "titulo": "Categorias de Produtos",
    "clientePrisma": "categoriaProduto",
    "campos": [
        {
            "nome": "nome",
            "rotulo": "Nome da categoria",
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
            "rotulo": "Grupo principal",
            "tipo": "selecao",
            "obrigatorio": true,
            "unico": false,
            "opcoes": [
                "Harmonização facial",
                "Odontologia",
                "Medicamentos",
                "Materiais descartáveis",
                "Higiene e limpeza",
                "Equipamentos",
                "Material administrativo",
                "Outro"
            ]
        },
        {
            "nome": "controlaLote",
            "rotulo": "Controlar lote",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "controlaValidade",
            "rotulo": "Controlar validade",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        },
        {
            "nome": "permiteEstoqueNegativo",
            "rotulo": "Permitir estoque negativo",
            "tipo": "booleano",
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
            "nome": "ativo",
            "rotulo": "Categoria ativa",
            "tipo": "booleano",
            "obrigatorio": true,
            "unico": false,
            "opcoes": []
        }
    ],
    "camposPesquisa": [
        "nome",
        "codigo",
        "descricao"
    ],
    "camposFiltro": [
        "nome",
        "grupo",
        "controlaLote",
        "controlaValidade",
        "permiteEstoqueNegativo",
        "ativo"
    ],
    "exclusaoLogica": true,
    "campoOrdenacao": "nome"
},
  );

export {
  ErroCrudGenerico,
};

export function listarCategoriasProdutos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarCategoriaProdutoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export async function criarCategoriaProduto(
  entrada,
) {
  await garantirNomeCategoriaDisponivel(
    entrada?.nome,
  );

  return crud.criar(
    entrada,
  );
}

export async function atualizarCategoriaProduto(
  id,
  entrada,
) {
  if (
    entrada &&
    Object.prototype.hasOwnProperty.call(
      entrada,
      "nome",
    )
  ) {
    await garantirNomeCategoriaDisponivel(
      entrada.nome,
      id,
    );
  }

  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluirCategoriaProduto(
  id,
) {
  return crud.excluir(
    id,
  );
}
