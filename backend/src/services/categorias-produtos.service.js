import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";
import prisma from "../lib/prisma.js";
import { encontrarNomeDuplicado } from "../utils/normalizacao-texto.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  areaDoGrupoCategoria,
  escopoVisivelNaArea,
  grupoPadraoCategoria,
} from "../lib/escopo-area.js";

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
        areaSistema: true,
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
    "campoOrdenacao": "nome",
    "multiArea": {
        "modo": "ESCOPO"
    }
},
  );

export {
  ErroCrudGenerico,
};

// Categoria legada (sem escopo gravado) com grupo de uma área só
// ("Odontologia"/"Harmonização facial") não aparece na outra área:
// era o texto "Odontologia" vazando na Harmonização. Grupo genérico
// (Medicamentos, descartáveis...) continua compartilhado.
function categoriaVisivelNaAreaAtiva(categoria) {
  if (!categoria) return false;
  const areaAtiva = obterAreaAtivaContexto();
  if (!escopoVisivelNaArea(categoria.areaSistema, areaAtiva)) return false;
  if (categoria.areaSistema) return true;
  return escopoVisivelNaArea(areaDoGrupoCategoria(categoria.grupo), areaAtiva);
}

export async function listarCategoriasProdutos(
  parametros,
) {
  const resultado = await crud.listar(
    parametros,
  );
  const itens = resultado.itens.filter(categoriaVisivelNaAreaAtiva);
  // A paginação do CRUD contou também as legadas da outra área;
  // corrige o total pelo que foi removido nesta página.
  const removidos = resultado.itens.length - itens.length;
  return {
    itens,
    paginacao: {
      ...resultado.paginacao,
      total: Math.max(resultado.paginacao.total - removidos, itens.length),
    },
  };
}

export async function buscarCategoriaProdutoPorId(
  id,
) {
  const categoria = await crud.buscarPorId(
    id,
  );
  return categoriaVisivelNaAreaAtiva(categoria) ? categoria : null;
}

export async function criarCategoriaProduto(
  entrada,
) {
  await garantirNomeCategoriaDisponivel(
    entrada?.nome,
  );

  const dados = { ...(entrada || {}) };
  // Grupo padrão = área ativa (a tela já sugere; aqui é a trava).
  if (!String(dados.grupo ?? "").trim()) {
    dados.grupo = grupoPadraoCategoria(obterAreaAtivaContexto());
  }
  // Grupo de uma área só define o escopo quando ele não foi escolhido.
  if (!Object.prototype.hasOwnProperty.call(dados, "areaSistema")) {
    const areaDoGrupo = areaDoGrupoCategoria(dados.grupo);
    if (areaDoGrupo) dados.areaSistema = areaDoGrupo;
  }

  return crud.criar(
    dados,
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
