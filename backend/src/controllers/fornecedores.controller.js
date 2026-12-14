import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  comSeloEscopoArea,
  deduplicarPorRotulo,
  escopoVisivelNaArea,
  resolverEscopoArea,
  rotuloAreaSistema,
  whereEscopoArea,
} from "../lib/escopo-area.js";

const selecaoFornecedor = {
  id: true,
  nomeFantasia: true,
  razaoSocial: true,
  cpfCnpj: true,
  telefone: true,
  whatsapp: true,
  email: true,
  cep: true,
  rua: true,
  numero: true,
  bairro: true,
  cidade: true,
  estado: true,
  complemento: true,
  contatoResponsavel: true,
  observacoes: true,
  ativo: true,
  areaSistema: true,
  createdAt: true,
  updatedAt: true,

  _count: {
    select: {
      contasPagar: true,
      produtos: true,
      pedidosCompra: true,
    },
  },
};

function serializarFornecedor(fornecedor, contagensArea = null) {
  if (!fornecedor) return fornecedor;
  const { _count, ...resto } = fornecedor;
  return comSeloEscopoArea(
    {
      ...resto,
      // Contadores rotulados e só da área ativa (varredura 5).
      contadores: contagensArea
        ? [
            { chave: "contasPagar", rotulo: "Contas a pagar nesta área", valor: contagensArea.contasPagar },
            { chave: "produtos", rotulo: "Produtos nesta área", valor: contagensArea.produtos },
            { chave: "pedidosCompra", rotulo: "Pedidos de compra nesta área", valor: contagensArea.pedidosCompra },
          ]
        : undefined,
      contasPagarAreaAtiva: contagensArea?.contasPagar,
      produtosAreaAtiva: contagensArea?.produtos,
      pedidosCompraAreaAtiva: contagensArea?.pedidosCompra,
    },
    obterAreaAtivaContexto(),
  );
}

async function contagensFornecedoresAreaAtiva(ids) {
  const areaSistema = obterAreaAtivaContexto();
  const mapa = new Map(ids.map((id) => [id, { contasPagar: 0, produtos: 0, pedidosCompra: 0 }]));
  if (!ids.length || !areaSistema) return mapa;
  const [contas, produtos, pedidos] = await Promise.all([
    prisma.contaPagar.groupBy({ by: ["fornecedorId"], where: { fornecedorId: { in: ids }, areaSistema }, _count: { _all: true } }),
    prisma.produto.groupBy({ by: ["fornecedorId"], where: { fornecedorId: { in: ids }, deletedAt: null, OR: [{ areaSistema }, { areaSistema: null }] }, _count: { _all: true } }),
    prisma.pedidoCompra.groupBy({ by: ["fornecedorId"], where: { fornecedorId: { in: ids }, areaSistema }, _count: { _all: true } }),
  ]);
  for (const linha of contas) if (mapa.has(linha.fornecedorId)) mapa.get(linha.fornecedorId).contasPagar = linha._count._all;
  for (const linha of produtos) if (mapa.has(linha.fornecedorId)) mapa.get(linha.fornecedorId).produtos = linha._count._all;
  for (const linha of pedidos) if (mapa.has(linha.fornecedorId)) mapa.get(linha.fornecedorId).pedidosCompra = linha._count._all;
  return mapa;
}

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error = new Error(
    mensagem,
  );

  error.statusCode =
    statusCode;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype.hasOwnProperty.call(
    objeto,
    propriedade,
  );
}

function normalizarTexto(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto = String(
    valor,
  ).trim();

  return texto || null;
}

function normalizarEmail(
  valor,
) {
  const email =
    normalizarTexto(
      valor,
    );

  if (!email) {
    return null;
  }

  return email.toLowerCase();
}

function validarEmail(
  email,
) {
  if (!email) {
    return;
  }

  const formatoValido =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      email,
    );

  if (!formatoValido) {
    throw criarErro(
      "Informe um e-mail válido.",
    );
  }
}

function normalizarCpfCnpj(
  valor,
) {
  const texto =
    normalizarTexto(
      valor,
    );

  if (!texto) {
    return null;
  }

  const digitos =
    texto.replace(
      /\D/g,
      "",
    );

  if (
    digitos.length !== 11 &&
    digitos.length !== 14
  ) {
    throw criarErro(
      "O CPF/CNPJ deve possuir 11 ou 14 dígitos.",
    );
  }

  return digitos;
}

function normalizarCep(
  valor,
) {
  const texto =
    normalizarTexto(
      valor,
    );

  if (!texto) {
    return null;
  }

  const digitos =
    texto.replace(
      /\D/g,
      "",
    );

  if (
    digitos.length !== 8
  ) {
    throw criarErro(
      "O CEP deve possuir 8 dígitos.",
    );
  }

  return digitos;
}

function normalizarEstado(
  valor,
) {
  const estado =
    normalizarTexto(
      valor,
    );

  if (!estado) {
    return null;
  }

  const estadoNormalizado =
    estado.toUpperCase();

  if (
    estadoNormalizado.length !==
    2
  ) {
    throw criarErro(
      "Informe a sigla do estado com 2 letras.",
    );
  }

  return estadoNormalizado;
}

function converterBooleano(
  valor,
) {
  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const texto =
    String(
      valor || "",
    )
      .trim()
      .toLowerCase();

  if (
    [
      "true",
      "1",
      "sim",
    ].includes(
      texto,
    )
  ) {
    return true;
  }

  if (
    [
      "false",
      "0",
      "nao",
      "não",
    ].includes(
      texto,
    )
  ) {
    return false;
  }

  throw criarErro(
    "O status informado é inválido.",
  );
}

function validarTamanho({
  valor,
  nomeCampo,
  maximo,
}) {
  if (
    valor &&
    valor.length >
      maximo
  ) {
    throw criarErro(
      `${nomeCampo} deve possuir no máximo ${maximo} caracteres.`,
    );
  }
}

async function buscarFornecedorOuFalhar(
  id,
) {
  const fornecedor =
    await prisma.fornecedor.findUnique({
      where: {
        id,
      },

      select:
        selecaoFornecedor,
    });

  if (
    !fornecedor ||
    !escopoVisivelNaArea(fornecedor.areaSistema, obterAreaAtivaContexto())
  ) {
    throw criarErro(
      "Fornecedor não encontrado.",
      404,
    );
  }

  return fornecedor;
}

async function verificarCpfCnpjDuplicado({
  cpfCnpj,
  fornecedorIgnoradoId = null,
}) {
  if (!cpfCnpj) {
    return;
  }

  const fornecedorExistente =
    await prisma.fornecedor.findFirst({
      where: {
        cpfCnpj,

        ...(fornecedorIgnoradoId
          ? {
              id: {
                not:
                  fornecedorIgnoradoId,
              },
            }
          : {}),
      },

      select: {
        id: true,
        nomeFantasia: true,
        areaSistema: true,
      },
    });

  if (fornecedorExistente) {
    // cpfCnpj é @unique global: o mesmo fornecedor não pode ser
    // recadastrado na outra área. A saída é tornar o cadastro Ambas
    // (escolha consciente) — ver necessidade de schema no relatório.
    throw criarErro(
      `O CPF/CNPJ informado já está vinculado ao fornecedor ${fornecedorExistente.nomeFantasia} (${rotuloAreaSistema(fornecedorExistente.areaSistema)}). Edite esse cadastro e escolha Ambas se ele atende as duas áreas, em vez de duplicar.`,
      409,
    );
  }
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
      });
  }

  if (
    error.code ===
    "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um fornecedor cadastrado com este CPF/CNPJ.",
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Fornecedor não encontrado.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível concluir a operação com o fornecedor.",
    });
}

export async function listarFornecedores(
  request,
  response,
) {
  try {
    const busca =
      normalizarTexto(
        request.query.busca,
      );

    const cidade =
      normalizarTexto(
        request.query.cidade,
      );

    const estadoInformado =
      normalizarTexto(
        request.query.estado,
      );

    const estado =
      estadoInformado
        ? normalizarEstado(
            estadoInformado,
          )
        : null;

    const ativoInformado =
      propriedadeExiste(
        request.query,
        "ativo",
      ) &&
      request.query.ativo !==
        "" &&
      request.query.ativo !==
        "TODOS"
        ? converterBooleano(
            request.query.ativo,
          )
        : null;

    const escopo = whereEscopoArea(obterAreaAtivaContexto());
    const where = escopo.OR ? { AND: [escopo] } : {};

    if (busca) {
      const digitosBusca =
        busca.replace(
          /\D/g,
          "",
        );

      where.OR = [
        {
          nomeFantasia: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          razaoSocial: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          contatoResponsavel: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          email: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          telefone: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          whatsapp: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        ...(digitosBusca
          ? [
              {
                cpfCnpj: {
                  contains:
                    digitosBusca,
                },
              },
            ]
          : []),
      ];
    }

    if (cidade) {
      where.cidade = {
        contains:
          cidade,

        mode:
          "insensitive",
      };
    }

    if (estado) {
      where.estado =
        estado;
    }

    if (
      ativoInformado !==
      null
    ) {
      where.ativo =
        ativoInformado;
    }

    const [
      fornecedores,
      total,
      ativos,
      vinculados,
    ] =
      await Promise.all([
        prisma.fornecedor.findMany({
          where,

          select:
            selecaoFornecedor,

          orderBy: [
            { createdAt: "desc" },
            { updatedAt: "desc" },
            { nomeFantasia: "asc" },
          ],
        }),

        prisma.fornecedor.count({ where: escopo }),

        prisma.fornecedor.count({
          where: {
            ...escopo,
            ativo:
              true,
          },
        }),

        prisma.fornecedor.count({
          where: {
            ...escopo,
            contasPagar: {
              some: { areaSistema: obterAreaAtivaContexto() },
            },
          },
        }),
      ]);

    // Dropdown/API sem duplicados: mesmo CPF/CNPJ ou mesmo nome
    // normalizado aparece uma vez (área ativa vence Ambas).
    // ?incluirDuplicados=true mostra todos para saneamento.
    const incluirDuplicados = request.query.incluirDuplicados === "true";
    const semDuplicados = incluirDuplicados
      ? fornecedores
      : deduplicarPorRotulo(fornecedores, {
          chave: (f) => f.cpfCnpj || f.nomeFantasia,
          areaAtiva: obterAreaAtivaContexto(),
        });
    const contagens = await contagensFornecedoresAreaAtiva(
      semDuplicados.map((f) => f.id),
    );
    const areaAtiva = obterAreaAtivaContexto();
    return response.json({
      fornecedores: semDuplicados.map((f) =>
        serializarFornecedor(f, contagens.get(f.id)),
      ),
      duplicadosOcultos: fornecedores.length - semDuplicados.length,
      resumo: {
        total,
        ativos,
        inativos: total - ativos,
        vinculadosContasPagar: vinculados,
        contadores: [
          { chave: "total", rotulo: `Fornecedores visíveis em ${rotuloAreaSistema(areaAtiva)} (inclui Ambas)`, valor: total },
          { chave: "ativos", rotulo: "Ativos visíveis nesta área", valor: ativos },
          { chave: "vinculadosContasPagar", rotulo: "Com contas a pagar nesta área", valor: vinculados },
        ],
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarFornecedor(
  request,
  response,
) {
  try {
    const fornecedor =
      await buscarFornecedorOuFalhar(
        request.params.id,
      );

    const areaSistema = obterAreaAtivaContexto();
    const [compras, contas, pagamentos] = await Promise.all([
      prisma.pedidoCompra.findMany({ where: { fornecedorId: fornecedor.id, areaSistema }, select: { id: true, numero: true, status: true, valorTotal: true, dataPedido: true }, orderBy: { dataPedido: "desc" }, take: 20 }),
      prisma.contaPagar.findMany({ where: { fornecedorId: fornecedor.id, areaSistema }, include: { parcelas: true }, orderBy: { dataCompetencia: "desc" }, take: 50 }),
      prisma.pagamentoPagar.aggregate({ where: { estornado: false, contaPagar: { fornecedorId: fornecedor.id, areaSistema } }, _sum: { valor: true } }),
    ]);
    const abertas = contas.filter((conta) => ["PENDENTE", "PARCIAL", "ATRASADA"].includes(conta.status));
    return response.json({ ...serializarFornecedor(fornecedor), historicoFinanceiro: {
      compras: compras.map((compra) => ({ ...compra, valorTotal: Number(compra.valorTotal) })),
      contas: contas.map((conta) => ({ id: conta.id, descricao: conta.descricao, status: conta.status, origem: conta.origem, valorTotal: Number(conta.valorTotal), saldo: conta.parcelas.reduce((s, parcela) => s + Number(parcela.valor) - Number(parcela.valorPago), 0) })),
      totalAberto: abertas.flatMap((conta) => conta.parcelas).reduce((s, parcela) => s + Number(parcela.valor) - Number(parcela.valorPago), 0),
      contasVencidas: contas.filter((conta) => conta.status === "ATRASADA").length,
      totalPago: Number(pagamentos._sum.valor || 0), areaSistema,
    } });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarFornecedor(
  request,
  response,
) {
  try {
    const nomeFantasia =
      normalizarTexto(
        request.body
          .nomeFantasia,
      );

    const razaoSocial =
      normalizarTexto(
        request.body
          .razaoSocial,
      );

    const cpfCnpj =
      normalizarCpfCnpj(
        request.body
          .cpfCnpj,
      );

    const telefone =
      normalizarTexto(
        request.body
          .telefone,
      );

    const whatsapp =
      normalizarTexto(
        request.body
          .whatsapp,
      );

    const email =
      normalizarEmail(
        request.body.email,
      );

    const cep =
      normalizarCep(
        request.body.cep,
      );

    const rua =
      normalizarTexto(
        request.body.rua,
      );

    const numero =
      normalizarTexto(
        request.body.numero,
      );

    const bairro =
      normalizarTexto(
        request.body.bairro,
      );

    const cidade =
      normalizarTexto(
        request.body.cidade,
      );

    const estado =
      normalizarEstado(
        request.body.estado,
      );

    const complemento =
      normalizarTexto(
        request.body
          .complemento,
      );

    const contatoResponsavel =
      normalizarTexto(
        request.body
          .contatoResponsavel,
      );

    const observacoes =
      normalizarTexto(
        request.body
          .observacoes,
      );

    const ativo =
      propriedadeExiste(
        request.body,
        "ativo",
      )
        ? converterBooleano(
            request.body.ativo,
          )
        : true;

    if (!nomeFantasia) {
      throw criarErro(
        "Informe o nome do fornecedor.",
      );
    }

    validarTamanho({
      valor:
        nomeFantasia,

      nomeCampo:
        "O nome do fornecedor",

      maximo:
        150,
    });

    validarTamanho({
      valor:
        razaoSocial,

      nomeCampo:
        "A razão social",

      maximo:
        180,
    });

    validarTamanho({
      valor:
        contatoResponsavel,

      nomeCampo:
        "O contato responsável",

      maximo:
        120,
    });

    validarEmail(
      email,
    );

    await verificarCpfCnpjDuplicado({
      cpfCnpj,
    });

    const fornecedor =
      await prisma.fornecedor.create({
        data: {
          nomeFantasia,
          razaoSocial,
          cpfCnpj,
          telefone,
          whatsapp,
          email,
          cep,
          rua,
          numero,
          bairro,
          cidade,
          estado,
          complemento,
          contatoResponsavel,
          observacoes,
          ativo,
          areaSistema: resolverEscopoArea({
            entrada: request.body,
            areaAtiva: obterAreaAtivaContexto(),
            criacao: true,
          }),
        },

        select:
          selecaoFornecedor,
      });

    return response
      .status(201)
      .json(serializarFornecedor(fornecedor));
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarFornecedor(
  request,
  response,
) {
  try {
    const fornecedorAtual =
      await buscarFornecedorOuFalhar(
        request.params.id,
      );

    const nomeFantasia =
      propriedadeExiste(
        request.body,
        "nomeFantasia",
      )
        ? normalizarTexto(
            request.body
              .nomeFantasia,
          )
        : fornecedorAtual
            .nomeFantasia;

    const razaoSocial =
      propriedadeExiste(
        request.body,
        "razaoSocial",
      )
        ? normalizarTexto(
            request.body
              .razaoSocial,
          )
        : fornecedorAtual
            .razaoSocial;

    const cpfCnpj =
      propriedadeExiste(
        request.body,
        "cpfCnpj",
      )
        ? normalizarCpfCnpj(
            request.body
              .cpfCnpj,
          )
        : fornecedorAtual
            .cpfCnpj;

    const telefone =
      propriedadeExiste(
        request.body,
        "telefone",
      )
        ? normalizarTexto(
            request.body
              .telefone,
          )
        : fornecedorAtual
            .telefone;

    const whatsapp =
      propriedadeExiste(
        request.body,
        "whatsapp",
      )
        ? normalizarTexto(
            request.body
              .whatsapp,
          )
        : fornecedorAtual
            .whatsapp;

    const email =
      propriedadeExiste(
        request.body,
        "email",
      )
        ? normalizarEmail(
            request.body.email,
          )
        : fornecedorAtual.email;

    const cep =
      propriedadeExiste(
        request.body,
        "cep",
      )
        ? normalizarCep(
            request.body.cep,
          )
        : fornecedorAtual.cep;

    const rua =
      propriedadeExiste(
        request.body,
        "rua",
      )
        ? normalizarTexto(
            request.body.rua,
          )
        : fornecedorAtual.rua;

    const numero =
      propriedadeExiste(
        request.body,
        "numero",
      )
        ? normalizarTexto(
            request.body.numero,
          )
        : fornecedorAtual.numero;

    const bairro =
      propriedadeExiste(
        request.body,
        "bairro",
      )
        ? normalizarTexto(
            request.body.bairro,
          )
        : fornecedorAtual.bairro;

    const cidade =
      propriedadeExiste(
        request.body,
        "cidade",
      )
        ? normalizarTexto(
            request.body.cidade,
          )
        : fornecedorAtual.cidade;

    const estado =
      propriedadeExiste(
        request.body,
        "estado",
      )
        ? normalizarEstado(
            request.body.estado,
          )
        : fornecedorAtual.estado;

    const complemento =
      propriedadeExiste(
        request.body,
        "complemento",
      )
        ? normalizarTexto(
            request.body
              .complemento,
          )
        : fornecedorAtual
            .complemento;

    const contatoResponsavel =
      propriedadeExiste(
        request.body,
        "contatoResponsavel",
      )
        ? normalizarTexto(
            request.body
              .contatoResponsavel,
          )
        : fornecedorAtual
            .contatoResponsavel;

    const observacoes =
      propriedadeExiste(
        request.body,
        "observacoes",
      )
        ? normalizarTexto(
            request.body
              .observacoes,
          )
        : fornecedorAtual
            .observacoes;

    const ativo =
      propriedadeExiste(
        request.body,
        "ativo",
      )
        ? converterBooleano(
            request.body.ativo,
          )
        : fornecedorAtual.ativo;

    if (!nomeFantasia) {
      throw criarErro(
        "Informe o nome do fornecedor.",
      );
    }

    validarTamanho({
      valor:
        nomeFantasia,

      nomeCampo:
        "O nome do fornecedor",

      maximo:
        150,
    });

    validarTamanho({
      valor:
        razaoSocial,

      nomeCampo:
        "A razão social",

      maximo:
        180,
    });

    validarTamanho({
      valor:
        contatoResponsavel,

      nomeCampo:
        "O contato responsável",

      maximo:
        120,
    });

    validarEmail(
      email,
    );

    await verificarCpfCnpjDuplicado({
      cpfCnpj,

      fornecedorIgnoradoId:
        fornecedorAtual.id,
    });

    const fornecedor =
      await prisma.fornecedor.update({
        where: {
          id:
            fornecedorAtual.id,
        },

        data: {
          nomeFantasia,
          razaoSocial,
          cpfCnpj,
          telefone,
          whatsapp,
          email,
          cep,
          rua,
          numero,
          bairro,
          cidade,
          estado,
          complemento,
          contatoResponsavel,
          observacoes,
          ativo,
          areaSistema: resolverEscopoArea({
            entrada: request.body,
            areaAtiva: obterAreaAtivaContexto(),
            escopoAtual: fornecedorAtual.areaSistema ?? null,
            criacao: false,
          }),
        },

        select:
          selecaoFornecedor,
      });

    return response.json(serializarFornecedor(fornecedor));
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function alterarStatusFornecedor(
  request,
  response,
) {
  try {
    if (
      !propriedadeExiste(
        request.body,
        "ativo",
      )
    ) {
      throw criarErro(
        "Informe se o fornecedor deve ficar ativo ou inativo.",
      );
    }

    const fornecedorAtual =
      await buscarFornecedorOuFalhar(
        request.params.id,
      );

    const ativo =
      converterBooleano(
        request.body.ativo,
      );

    const fornecedor =
      await prisma.fornecedor.update({
        where: {
          id:
            fornecedorAtual.id,
        },

        data: {
          ativo,
        },

        select:
          selecaoFornecedor,
      });

    return response.json({
      mensagem:
        ativo
          ? "Fornecedor ativado com sucesso."
          : "Fornecedor desativado com sucesso.",

      fornecedor: serializarFornecedor(fornecedor),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirFornecedor(
  request,
  response,
) {
  try {
    const fornecedor =
      await buscarFornecedorOuFalhar(
        request.params.id,
      );

    if (
      fornecedor._count
        .contasPagar >
      0
    ) {
      throw criarErro(
        "O fornecedor possui contas a pagar vinculadas. Desative-o em vez de excluí-lo.",
        409,
      );
    }

    await prisma.fornecedor.delete({
      where: {
        id:
          fornecedor.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
