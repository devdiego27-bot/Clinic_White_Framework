import {
  Prisma,
} from "@prisma/client";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";

import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { converterDataCalendario } from "../utils/data-calendario.js";
import {
  deCentavos,
  numeroMonetario,
  paraCentavos,
  parcelasCentavos,
  previsaoParcelas,
} from "../utils/dinheiro.js";
import {
  avaliarRecebimentoConta,
  saldoContaCentavos,
} from "../services/cobranca-unica.service.js";
import { subtotalOrcamentoCentavos } from "../services/orcamento-unificado.service.js";
import {
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
  mapearPlanoLegado,
  validarFormaPagamentoCadastrada,
  validarProfissionalOrcamento,
} from "../services/orcamento-unificado.service.js";

const statusPermitidos = new Set([
  "RASCUNHO",
  "ENVIADO",
  "APROVADO",
  "RECUSADO",
  "CANCELADO",
  "CONCLUIDO",
]);

const vistasPermitidas = new Set([
  "FRONTAL",
  "PERFIL_ESQUERDO",
  "PERFIL_DIREITO",
]);

function criarErroValidacao(
  mensagem,
) {
  const error = new Error(mensagem);

  error.statusCode = 400;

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

function textoOuNull(valor) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto = String(valor).trim();

  return texto || null;
}

function converterData(
  valor,
  nomeCampo,
  valorPadrao = null,
) {
  if (!valor) {
    return valorPadrao;
  }

  try {
    return converterDataCalendario(valor);
  } catch {
    throw criarErroValidacao(
      `${nomeCampo} inválida.`,
    );
  }
}

function converterNumero(
  valor,
  nomeCampo,
  {
    valorPadrao = 0,
    minimo = 0,
    maximo = null,
  } = {},
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  // Aceita decimal brasileiro em texto ("111,12" / "1.111,12"):
  // Number("111,12") é NaN e o item livre com vírgula caía em erro
  // ou, pior, era tratado como zero em telas que convertem na mão.
  const numero =
    typeof valor === "string" && valor.includes(",")
      ? Number(valor.trim().replace(/\./g, "").replace(",", "."))
      : Number(valor);

  if (
    !Number.isFinite(numero)
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número válido.`,
    );
  }

  if (numero < minimo) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou maior que ${minimo}.`,
    );
  }

  if (
    maximo !== null &&
    numero > maximo
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou menor que ${maximo}.`,
    );
  }

  return numero;
}

function converterInteiroPositivo(
  valor,
  nomeCampo,
  valorPadrao = 1,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero = Number(valor);

  if (
    !Number.isInteger(numero) ||
    numero <= 0
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número inteiro maior que zero.`,
    );
  }

  return numero;
}

function converterDecimal(
  valor,
  nomeCampo,
  configuracao = {},
) {
  const numero = converterNumero(
    valor,
    nomeCampo,
    configuracao,
  );

  return new Prisma.Decimal(
    numero.toFixed(2),
  );
}

function normalizarStatus(valor) {
  const status = String(
    valor || "RASCUNHO",
  )
    .trim()
    .toUpperCase();

  if (
    !statusPermitidos.has(status)
  ) {
    throw criarErroValidacao(
      "Status do orçamento inválido.",
    );
  }

  return status;
}

function normalizarVista(valor) {
  const vista = String(
    valor || "FRONTAL",
  )
    .trim()
    .toUpperCase();

  if (
    !vistasPermitidas.has(vista)
  ) {
    throw criarErroValidacao(
      "Vista do mapa de aplicação inválida.",
    );
  }

  return vista;
}

export function prepararItensOrcamento(itens) {
  if (
    !Array.isArray(itens) ||
    itens.length === 0
  ) {
    throw criarErroValidacao(
      "Adicione pelo menos um procedimento ao orçamento.",
    );
  }

  return itens.map(
    (item, index) => {
      // Item livre (varredura 7): nome livre sem procedimentoId é
      // aceito — a tela pode enviar procedimento, nome, titulo ou
      // descricao. Vincular procedimento cadastrado é opcional.
      const procedimento =
        textoOuNull(item.procedimento) ||
        textoOuNull(item.nome) ||
        textoOuNull(item.nomeLivre) ||
        textoOuNull(item.itemLivre) ||
        textoOuNull(item.titulo) ||
        textoOuNull(item.descricaoLivre) ||
        textoOuNull(item.descricao);

      if (!procedimento && !textoOuNull(item.procedimentoId)) {
        // Item com valor mas sem nome/vínculo NUNCA é descartado em
        // silêncio (varredura 8): o orçamento inteiro é recusado
        // com o item identificado, para o total não cair de
        // R$ 300 para R$ 188,88 sem aviso.
        throw criarErroValidacao(
          `Informe o procedimento ou o nome livre do item ${index + 1}: ` +
            "item com valor sem nome não é descartado nem entra sem identificação.",
        );
      }

      return {
        ordem:
          converterInteiroPositivo(
            item.ordem,
            `Ordem do item ${index + 1}`,
            index + 1,
          ),

        procedimento: procedimento || "",

        procedimentoId: textoOuNull(item.procedimentoId),

        duracaoMinutos:
          item.duracaoMinutos === undefined || item.duracaoMinutos === null || item.duracaoMinutos === ""
            ? null
            : converterInteiroPositivo(item.duracaoMinutos, `Duração do item ${index + 1}`, 1),

        valorUnitarioInformado:
          (item.valorUnitario ?? item.valor ?? item.preco) !== undefined &&
          (item.valorUnitario ?? item.valor ?? item.preco) !== null &&
          (item.valorUnitario ?? item.valor ?? item.preco) !== "",

        descricao:
          textoOuNull(
            item.descricao,
          ),

        quantidade:
          converterDecimal(
            item.quantidade,
            `Quantidade do item ${index + 1}`,
            {
              valorPadrao: 1,
              minimo: 0.01,
            },
          ),

        valorUnitario:
          converterDecimal(
            item.valorUnitario ?? item.valor ?? item.preco,
            `Valor unitário do item ${index + 1}`,
            {
              valorPadrao: 0,
              minimo: 0,
            },
          ),
      };
    },
  );
}

function prepararPontosAplicacao(
  pontos,
) {
  if (
    pontos === undefined ||
    pontos === null
  ) {
    return [];
  }

  if (!Array.isArray(pontos)) {
    throw criarErroValidacao(
      "Os pontos de aplicação devem ser enviados em uma lista.",
    );
  }

  const numerosUtilizados =
    new Set();

  return pontos.map(
    (ponto, index) => {
      const numero =
        converterInteiroPositivo(
          ponto.numero,
          `Número do ponto ${index + 1}`,
          index + 1,
        );

      if (
        numerosUtilizados.has(
          numero,
        )
      ) {
        throw criarErroValidacao(
          `O número ${numero} foi utilizado em mais de um ponto.`,
        );
      }

      numerosUtilizados.add(
        numero,
      );

      const produto =
        textoOuNull(
          ponto.produto,
        );

      if (!produto) {
        throw criarErroValidacao(
          `Informe o produto do ponto ${numero}.`,
        );
      }

      const unidade =
        textoOuNull(
          ponto.unidade,
        );

      if (!unidade) {
        throw criarErroValidacao(
          `Informe a unidade do ponto ${numero}.`,
        );
      }

      return {
        numero,

        vista:
          normalizarVista(
            ponto.vista,
          ),

        posicaoX:
          converterDecimal(
            ponto.posicaoX,
            `Posição horizontal do ponto ${numero}`,
            {
              valorPadrao: 50,
              minimo: 0,
              maximo: 100,
            },
          ),

        posicaoY:
          converterDecimal(
            ponto.posicaoY,
            `Posição vertical do ponto ${numero}`,
            {
              valorPadrao: 50,
              minimo: 0,
              maximo: 100,
            },
          ),

        regiao:
          textoOuNull(
            ponto.regiao,
          ),

        produto,

        marca:
          textoOuNull(
            ponto.marca,
          ),

        quantidade:
          converterDecimal(
            ponto.quantidade,
            `Quantidade do ponto ${numero}`,
            {
              valorPadrao: 0,
              minimo: 0,
            },
          ),

        unidade,

        lote:
          textoOuNull(
            ponto.lote,
          ),

        observacao:
          textoOuNull(
            ponto.observacao,
          ),

        cor:
          textoOuNull(
            ponto.cor,
          ) || "#B38B49",
      };
    },
  );
}

function prepararDados(body) {
  const dados = {
    data:
      converterData(
        body.data,
        "Data do orçamento",
        new Date(),
      ),

    validade:
      converterData(
        body.validade,
        "Validade do orçamento",
        null,
      ),

    status:
      normalizarStatus(
        body.status,
      ),

    titulo:
      textoOuNull(
        body.titulo,
      ),

    desconto:
      converterDecimal(
        body.desconto,
        "Desconto",
        {
          valorPadrao: 0,
          minimo: 0,
        },
      ),

    acrescimo:
      converterDecimal(
        body.acrescimo,
        "Acréscimo",
        {
          valorPadrao: 0,
          minimo: 0,
        },
      ),

    formaPagamento:
      textoOuNull(
        body.formaPagamento,
      ),

    parcelas:
      converterInteiroPositivo(
        body.parcelas,
        "Quantidade de parcelas",
        1,
      ),

    observacoes:
      textoOuNull(
        body.observacoes,
      ),

    profissionalId: textoOuNull(body.profissionalId ?? body.profissionalResponsavelId),

    primeiroVencimento: converterData(
      body.primeiroVencimento ?? body.vencimento,
      "Primeiro vencimento",
      null,
    ),

    itens:
      prepararItensOrcamento(
        body.itens,
      ),

    pontosAplicacao:
      prepararPontosAplicacao(
        body.pontosAplicacao,
      ),
  };
  // Desconto maior que o total: erro claro (varredura 10), nunca
  // clamp silencioso que faz o total divergir do desconto exibido.
  const subtotalCentavos = subtotalOrcamentoCentavos(dados.itens);
  const descontoCentavos = paraCentavos(dados.desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(dados.acrescimo) ?? 0;
  if (descontoCentavos > subtotalCentavos + acrescimoCentavos) {
    const erro = criarErroValidacao(
      "O desconto é maior que o valor total do orçamento. Ajuste o desconto.",
    );
    erro.statusCode = 422;
    erro.codigo = "DESCONTO_MAIOR_QUE_TOTAL";
    throw erro;
  }
  return dados;
}

export function serializarOrcamento(
  orcamento,
) {
  const itens =
    orcamento.itens.map(
      (item) => ({
        ...item,

        quantidade:
          Number.isFinite(Number(item.quantidade))
            ? Number(item.quantidade)
            : 0,

        valorUnitario: numeroMonetario(item.valorUnitario) ?? 0,
      }),
    );

  const pontosAplicacao =
    orcamento.pontosAplicacao.map(
      (ponto) => ({
        ...ponto,

        posicaoX:
          Number(
            ponto.posicaoX,
          ),

        posicaoY:
          Number(
            ponto.posicaoY,
          ),

        quantidade:
          Number(
            ponto.quantidade,
          ),
      }),
    );

  // Centavos exatos (varredura 10): subtotal/total/valorParcela
  // fecham no centavo; valorParcela é a primeira parcela real do
  // rateio (soma das parcelas = total), não total/parcelas em float.
  const subtotalCentavos = subtotalOrcamentoCentavos(itens);
  const descontoCentavos = paraCentavos(orcamento.desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(orcamento.acrescimo) ?? 0;
  const totalCentavos = subtotalCentavos - descontoCentavos + acrescimoCentavos;
  const desconto = deCentavos(descontoCentavos);
  const acrescimo = deCentavos(acrescimoCentavos);
  const subtotal = deCentavos(subtotalCentavos);
  const total = deCentavos(totalCentavos);

  const parcelas =
    Number.isInteger(Number(orcamento.parcelas)) &&
    Number(orcamento.parcelas) > 0
      ? Number(orcamento.parcelas)
      : 1;

  const valorParcela =
    deCentavos(parcelasCentavos(totalCentavos, parcelas)[0] ?? 0);

  return {
    ...orcamento,

    origem: "ORCAMENTO_UNIFICADO",
    tipoDocumento: orcamento.areaSistema === "ODONTOLOGIA" ? "PLANO_TRATAMENTO" : "ORCAMENTO",
    profissionalNome: orcamento.profissionalNome || orcamento.profissional?.nome || null,
    formaPagamentoNome: orcamento.formaPagamento || null,
    // Forma combinada explícita p/ pré-seleção no recebimento.
    formaPagamentoCombinada: orcamento.formaPagamento || null,
    contaReceber: orcamento.contaReceber
      ? {
          ...orcamento.contaReceber,
          valorTotal: numeroMonetario(orcamento.contaReceber.valorTotal),
          recebido: avaliarRecebimentoConta(orcamento.contaReceber).recebido,
          saldo: deCentavos(saldoContaCentavos(orcamento.contaReceber)),
        }
      : null,

    desconto,
    acrescimo,
    subtotal,
    total,
    parcelas,
    valorParcela,
    // Prévia completa e exata (500/3 = 166,67+166,67+166,66):
    // a tela não deve multiplicar valorParcela pelo nº de parcelas.
    previsaoParcelas: previsaoParcelas(totalCentavos, parcelas),

    itens,
    pontosAplicacao:
      orcamento.areaSistema === "ODONTOLOGIA" ? [] : pontosAplicacao,
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

  if (error.statusCode) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro: error.message,
        codigo: error.codigo || "ERRO_ORCAMENTO",
        ...(error.contasExistentes ? { contasExistentes: error.contasExistentes } : {}),
        ...(error.contasComRecebimento ? { contasComRecebimento: error.contasComRecebimento } : {}),
      });
  }

  if (
    error.code === "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Orçamento não encontrado.",
      });
  }

  if (
    error.code === "P2003"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Paciente inválido ou inexistente.",
      });
  }

  if (
    error.code === "P2002"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Existem pontos de aplicação com o mesmo número.",
      });
  }

  return response
    .status(500)
    .json({
      erro: "Não foi possível concluir a operação do orçamento. Tente novamente; se continuar, avise o suporte.",
      codigo: "ERRO_INTERNO_ORCAMENTO",
    });
}


const includeOrcamentoCompleto = {
  paciente: {
    select: { id: true, nome: true, cpf: true, rg: true, telefone: true, whatsapp: true, email: true, dataNascimento: true },
  },
  profissional: { select: { id: true, nome: true, perfil: true } },
  contaReceber: {
    select: {
      id: true, descricao: true, valorTotal: true, numeroParcelas: true,
      status: true, formaPagamento: true, dataCompetencia: true,
      parcelas: {
        select: { id: true, numero: true, vencimento: true, valor: true, valorPago: true, status: true },
        orderBy: { numero: "asc" },
      },
      pagamentos: {
        select: { id: true, valor: true, estornado: true, dataPagamento: true },
      },
    },
  },
  itens: { orderBy: [{ ordem: "asc" }, { createdAt: "asc" }] },
  pontosAplicacao: { orderBy: { numero: "asc" } },
};

// Itens vinculados ao procedimento cadastrado da área: snapshot de nome,
// valor (quando não editado) e duração. Procedimento de outra área ou
// inativo é recusado com erro claro.
async function resolverItensOrcamento(cliente, itens, areaSistema) {
  const resolvidos = [];
  for (const item of itens) {
    const { valorUnitarioInformado, ...dadosItem } = item;
    if (item.procedimentoId) {
      const procedimento = await cliente.procedimento.findFirst({
        where: { id: item.procedimentoId, areaSistema, ativo: true, deletedAt: null },
        select: { id: true, nome: true, valorPadrao: true, duracaoMinutos: true },
      });
      if (!procedimento) {
        const erro = criarErroValidacao(
          "O procedimento informado em um dos itens não existe, está inativo ou não pertence à área ativa.",
        );
        erro.codigo = "PROCEDIMENTO_INVALIDO_PARA_AREA";
        throw erro;
      }
      dadosItem.procedimento = procedimento.nome;
      dadosItem.duracaoMinutos = item.duracaoMinutos ?? procedimento.duracaoMinutos;
      if (!valorUnitarioInformado) {
        dadosItem.valorUnitario = new Prisma.Decimal(procedimento.valorPadrao).toDecimalPlaces(2);
      }
    }
    resolvidos.push(dadosItem);
  }
  return resolvidos;
}

// Valida forma e profissional (padrão: responsável do paciente; nunca o logado).
async function resolverDadosOrcamento(cliente, dados, request, atual = null) {
  const areaSistema = atual?.areaSistema || obterAreaAtivaContexto() || "HARMONIZACAO";
  const forma = await validarFormaPagamentoCadastrada(cliente, dados.formaPagamento, {
    areaSistema,
  });
  const profissional = await validarProfissionalOrcamento(
    cliente,
    dados.profissionalId ?? atual?.profissionalId,
    { areaSistema, pacienteId: atual?.pacienteId || request.params?.pacienteId || null, agendamentoId: dados.agendamentoId || null },
  );
  const itens = await resolverItensOrcamento(cliente, dados.itens, areaSistema);
  return {
    ...dados,
    // Mapa de aplicação é só da Harmonização: orçamento odontológico
    // nunca grava pontos, mesmo se a tela antiga enviar.
    pontosAplicacao: areaSistema === "HARMONIZACAO" ? dados.pontosAplicacao : [],
    formaPagamento: forma?.nome || null,
    profissionalId: profissional?.id || null,
    profissionalNome: profissional?.nome || null,
    itens,
  };
}

export async function listarOrcamentosPaciente(
  request,
  response,
) {
  try {
    const orcamentos =
      await prisma.orcamento.findMany({
        where: {
          pacienteId:
            request.params
              .pacienteId,
        },

        include: {
          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },

        orderBy: [
          {
            data: "desc",
          },
          {
            createdAt: "desc",
          },
        ],
      });

    return response.json(
      orcamentos.map(
        serializarOrcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarOrcamentosGeral(
  request,
  response,
) {
  try {
    const statusFiltro = String(
      request.query.status || "",
    )
      .trim()
      .toUpperCase();

    if (
      statusFiltro &&
      !statusPermitidos.has(
        statusFiltro,
      )
    ) {
      throw criarErroValidacao(
        "Status do orçamento inválido.",
      );
    }

    const busca = String(
      request.query.busca || "",
    ).trim();

    const pagina = Math.max(
      1,
      Number(
        request.query.pagina,
      ) || 1,
    );

    const limite = Math.min(
      100,
      Math.max(
        1,
        Number(
          request.query.limite,
        ) || 20,
      ),
    );

    const where = {};

    if (statusFiltro) {
      where.status =
        statusFiltro;
    }

    // Busca sem acento em memória (varredura 10).
    const [
      totalBanco,
      encontrados,
    ] = await Promise.all([
      prisma.orcamento.count({
        where,
      }),

      prisma.orcamento.findMany({
        where,

        include: {
          paciente: {
            select: {
              id: true,
              nome: true,
              telefone: true,
              whatsapp: true,
            },
          },

          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },

        orderBy: [
          {
            data: "desc",
          },
          {
            createdAt: "desc",
          },
        ],

        ...(busca
          ? {}
          : {
              skip: (pagina - 1) * limite,
              take: limite,
            }),
      }),
    ]);
    const filtrados = filtrarPorBuscaSemAcento(encontrados, busca, [
      (orcamento) => orcamento.paciente?.nome,
      "titulo",
    ]);
    const total = busca ? filtrados.length : totalBanco;
    const orcamentos = busca
      ? filtrados.slice((pagina - 1) * limite, pagina * limite)
      : filtrados;

    return response.json({
      itens: orcamentos.map(
        serializarOrcamento,
      ),

      paginacao: {
        pagina,
        limite,
        total,
        totalPaginas:
          Math.max(
            1,
            Math.ceil(
              total / limite,
            ),
          ),
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarOrcamento(
  request,
  response,
) {
  try {
    const orcamento =
      await prisma.orcamento.findUnique({
        where: {
          id:
            request.params.id,
        },

        include: {
          paciente: {
            select: {
              id: true,
              nome: true,
              cpf: true,
              rg: true,
              telefone: true,
              whatsapp: true,
              email: true,
              dataNascimento: true,
            },
          },

          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },
      });

    if (!orcamento) {
      return response
        .status(404)
        .json({
          erro:
            "Orçamento não encontrado.",
        });
    }

    return response.json(
      serializarOrcamento(
        orcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarOrcamento(request, response) {
  try {
    const pacienteId = request.params.pacienteId;
    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true },
    });
    if (!paciente) {
      return response.status(404).json({ erro: "Paciente não encontrado." });
    }
    const dadosBrutos = prepararDados(request.body);

    const resultado = await prisma.$transaction(async (cliente) => {
      const dados = await resolverDadosOrcamento(cliente, dadosBrutos, request);
      const { itens, pontosAplicacao, ...dadosOrcamento } = dados;
      const orcamento = await cliente.orcamento.create({
        data: {
          pacienteId,
          ...dadosOrcamento,
          itens: { create: itens },
          pontosAplicacao: { create: pontosAplicacao },
        },
        include: includeOrcamentoCompleto,
      });
      if (orcamento.status === "APROVADO") {
        const aprovacao = await aprovarOrcamentoUnificado({
          cliente,
          orcamentoId: orcamento.id,
          usuario: request.usuario,
          dados: request.body,
        });
        const completo = await cliente.orcamento.findUnique({
          where: { id: orcamento.id },
          include: includeOrcamentoCompleto,
        });
        return {
          ...serializarOrcamento(completo),
          contaReceberGerada: serializarContaAprovacao(aprovacao),
        };
      }
      return serializarOrcamento(orcamento);
    }, { timeout: 60_000 });

    return response.status(201).json(resultado);
  } catch (error) {
    return tratarErro(error, response);
  }
}

export async function atualizarOrcamento(request, response) {
  try {
    const dadosBrutos = prepararDados(request.body);
    const resultado = await prisma.$transaction(async (cliente) => {
      const atual = await cliente.orcamento.findUnique({ where: { id: request.params.id } });
      if (!atual) {
        const erro = criarErroValidacao("Orçamento não encontrado.");
        erro.statusCode = 404;
        throw erro;
      }
      const dados = await resolverDadosOrcamento(cliente, dadosBrutos, request, atual);
      const { itens, pontosAplicacao, ...dadosOrcamento } = dados;
      if (["CANCELADO", "RECUSADO"].includes(dadosOrcamento.status)
        && !["CANCELADO", "RECUSADO"].includes(atual.status)) {
        await garantirSemRecebimentoParaEncerrar(
          cliente, { orcamentoId: atual.id }, "Este orçamento",
        );
      }
      const orcamento = await cliente.orcamento.update({
        where: { id: request.params.id },
        data: {
          ...dadosOrcamento,
          itens: { deleteMany: {}, create: itens },
          pontosAplicacao: { deleteMany: {}, create: pontosAplicacao },
        },
        include: includeOrcamentoCompleto,
      });
      if (orcamento.status === "APROVADO") {
        const aprovacao = await aprovarOrcamentoUnificado({
          cliente,
          orcamentoId: orcamento.id,
          usuario: request.usuario,
          dados: request.body,
        });
        const completo = await cliente.orcamento.findUnique({
          where: { id: orcamento.id },
          include: includeOrcamentoCompleto,
        });
        return {
          ...serializarOrcamento(completo),
          contaReceberGerada: serializarContaAprovacao(aprovacao),
        };
      }
      return serializarOrcamento(orcamento);
    }, { timeout: 60_000 });
    return response.json(resultado);
  } catch (error) {
    return tratarErro(error, response);
  }
}

async function garantirSemRecebimentoParaEncerrar(cliente, whereConta, rotulo) {
  const conta = await cliente.contaReceber.findFirst({
    where: { ...whereConta, status: { not: "CANCELADA" } },
    include: { parcelas: true, pagamentos: true },
  }).catch(() => null);
  if (conta && avaliarRecebimentoConta(conta).temRecebimento) {
    const erro = criarErroValidacao(
      `${rotulo} já possui valor recebido e não pode ser cancelado/recusado. Estorne o pagamento no Financeiro antes.`,
    );
    erro.statusCode = 409;
    erro.codigo = "ORCAMENTO_COM_RECEBIMENTO_NAO_CANCELAVEL";
    erro.contasComRecebimento = [{
      id: conta.id,
      descricao: conta.descricao,
      valorTotal: numeroMonetario(conta.valorTotal),
      recebido: avaliarRecebimentoConta(conta).recebido,
      saldo: deCentavos(saldoContaCentavos(conta)),
      status: conta.status,
    }];
    throw erro;
  }
  return conta;
}

export async function atualizarStatusOrcamento(request, response) {
  try {
    if (!propriedadeExiste(request.body, "status")) {
      throw criarErroValidacao("Informe o novo status do orçamento.");
    }
    const status = normalizarStatus(request.body.status);

    // Aprovar gera/sincroniza a conta a receber (sem duplicar), com
    // edição manual opcional no corpo: valorTotal, numeroParcelas,
    // primeiroVencimento e formaPagamento.
    if (status === "APROVADO") {
      const resultado = await prisma.$transaction(async (cliente) => {
        const aprovacao = await aprovarOrcamentoUnificado({
          cliente,
          orcamentoId: request.params.id,
          usuario: request.usuario,
          dados: request.body,
        });
        const completo = await cliente.orcamento.findUnique({
          where: { id: request.params.id },
          include: includeOrcamentoCompleto,
        });
        return {
          ...serializarOrcamento(completo),
          contaReceberGerada: serializarContaAprovacao(aprovacao),
        };
      }, { timeout: 60_000 });
      return response.json(resultado);
    }

    const existente = await prisma.orcamento.findUnique({
      where: { id: request.params.id },
      select: { id: true },
    });
    if (!existente) {
      // Orçamento do plano legado aparece na leitura unificada com o
      // id do plano: concluir/recusar/cancelar precisa cair no plano,
      // não em "Orçamento não encontrado" (varredura 6).
      const plano = await prisma.planoTratamentoOdontologico.findUnique({
        where: { id: request.params.id },
        select: { id: true, status: true },
      }).catch(() => null);
      if (!plano) {
        return response.status(404).json({
          erro: "Orçamento não encontrado.",
          codigo: "ORCAMENTO_NAO_ENCONTRADO",
        });
      }
      if (["CANCELADO", "RECUSADO"].includes(status)
        && !["CANCELADO", "RECUSADO"].includes(plano.status)) {
        await garantirSemRecebimentoParaEncerrar(
          prisma,
          { planoTratamentoOdontologicoId: plano.id },
          "Este plano de tratamento",
        );
      }
      const statusPlano = {
        RASCUNHO: "RASCUNHO",
        ENVIADO: "EM_ANALISE",
        RECUSADO: "RECUSADO",
        CANCELADO: "CANCELADO",
        CONCLUIDO: "CONCLUIDO",
      }[status];
      const atualizado = await prisma.planoTratamentoOdontologico.update({
        where: { id: plano.id },
        data: {
          status: statusPlano,
          ...(status === "CONCLUIDO" ? { concluidoEm: new Date() } : {}),
        },
        include: {
          itens: { orderBy: { ordem: "asc" } },
          prontuario: { select: { pacienteId: true, paciente: { select: { id: true, nome: true } } } },
          profissionalResponsavel: { select: { id: true, nome: true } },
          contaReceberUnificada: true,
        },
      });
      const mapeado = mapearPlanoLegado(atualizado);
      if (mapeado.contaReceber) {
        mapeado.contaReceber = { ...mapeado.contaReceber, valorTotal: numeroMonetario(mapeado.contaReceber.valorTotal) };
      }
      return response.json(mapeado);
    }
    if (["CANCELADO", "RECUSADO"].includes(status)) {
      const atual = await prisma.orcamento.findUnique({
        where: { id: request.params.id },
        select: { status: true },
      });
      if (!["CANCELADO", "RECUSADO"].includes(atual?.status)) {
        await garantirSemRecebimentoParaEncerrar(
          prisma, { orcamentoId: request.params.id }, "Este orçamento",
        );
      }
    }
    const orcamento = await prisma.orcamento.update({
      where: { id: request.params.id },
      data: { status },
      include: includeOrcamentoCompleto,
    });
    return response.json(serializarOrcamento(orcamento));
  } catch (error) {
    return tratarErro(error, response);
  }
}

function serializarContaAprovacao(aprovacao) {
  const conta = aprovacao.conta;
  // Cortesia (desconto de 100%): aprovado sem conta a receber.
  if (!conta) return null;
  return {
    id: conta.id,
    descricao: conta.descricao,
    valorTotal: numeroMonetario(conta.valorTotal),
    recebido: avaliarRecebimentoConta(conta).recebido,
    saldo: deCentavos(saldoContaCentavos(conta)),
    numeroParcelas: conta.numeroParcelas,
    status: conta.status,
    formaPagamento: conta.formaPagamento,
    criada: aprovacao.contaCriada,
    sincronizada: aprovacao.contaSincronizada,
    adotada: Boolean(aprovacao.contaAdotada),
    contaReutilizada: Boolean(aprovacao.contaReutilizada ?? aprovacao.contaAdotada),
    origemContaReutilizada: aprovacao.origemContaReutilizada || null,
    avisoCobrancaUnica: aprovacao.avisoCobrancaUnica || null,
    idempotente: aprovacao.idempotente,
    formaPagamentoCombinada: conta.formaPagamento || null,
    parcelas: (conta.parcelas || []).map((parcela) => ({
      formaPagamentoCombinada: conta.formaPagamento || null,
      id: parcela.id,
      numero: parcela.numero,
      vencimento: parcela.vencimento,
      valor: numeroMonetario(parcela.valor),
      valorPago: numeroMonetario(parcela.valorPago),
      saldo: deCentavos(Math.max(
        0,
        (paraCentavos(parcela.valor) ?? 0) - (paraCentavos(parcela.valorPago) ?? 0),
      )),
      status: parcela.status,
    })),
  };
}

// POST /orcamentos/:id/aprovar — aprovação explícita do orçamento
// unificado (mesma operação do PATCH status=APROVADO).
export async function aprovarOrcamento(request, response) {
  try {
    const resultado = await prisma.$transaction(async (cliente) => {
      const existeOrcamento = await cliente.orcamento.findUnique({
        where: { id: request.params.id },
        select: { id: true },
      });
      if (!existeOrcamento) {
        const plano = await cliente.planoTratamentoOdontologico.findUnique({
          where: { id: request.params.id },
          select: { id: true },
        }).catch(() => null);
        if (plano) {
          const aprovacaoPlano = await aprovarPlanoLegadoUnificado({
            cliente,
            planoId: plano.id,
            usuario: request.usuario,
            dados: request.body || {},
          });
          return {
            ...aprovacaoPlano.orcamento,
            contaReceberGerada: serializarContaAprovacao(aprovacaoPlano),
          };
        }
      }
      const aprovacao = await aprovarOrcamentoUnificado({
        cliente,
        orcamentoId: request.params.id,
        usuario: request.usuario,
        dados: request.body || {},
      });
      const completo = await cliente.orcamento.findUnique({
        where: { id: request.params.id },
        include: includeOrcamentoCompleto,
      });
      return {
        ...serializarOrcamento(completo),
        contaReceberGerada: serializarContaAprovacao(aprovacao),
      };
    }, { timeout: 60_000 });
    return response.json(resultado);
  } catch (error) {
    return tratarErro(error, response);
  }
}

// GET /orcamentos/unificados — leitura unificada: orçamentos (objeto
// novo, as duas áreas conforme ambiente ativo) + planos de tratamento
// odontológicos legados mapeados, sem migrar nem apagar dados.
export async function listarOrcamentosUnificados(request, response) {
  try {
    const statusFiltro = String(request.query.status || "").trim().toUpperCase();
    const busca = String(request.query.busca || "").trim();
    const pagina = Math.max(1, Number(request.query.pagina) || 1);
    const limite = Math.min(100, Math.max(1, Number(request.query.limite) || 20));
    const areaSistema = obterAreaAtivaContexto();

    const whereOrcamento = {};
    if (statusFiltro) whereOrcamento.status = statusFiltro;
    // Busca sem acento em memória (varredura 10).

    const orcamentos = filtrarPorBuscaSemAcento(
      await prisma.orcamento.findMany({
        where: whereOrcamento,
        include: includeOrcamentoCompleto,
        orderBy: [{ data: "desc" }, { createdAt: "desc" }],
      }),
      busca,
      [(orcamento) => orcamento.paciente?.nome, "titulo"],
    );

    let planosLegados = [];
    if (areaSistema === "ODONTOLOGIA") {
      const planos = await prisma.planoTratamentoOdontologico.findMany({
        where: {
          ...(statusFiltro ? { status: statusFiltro } : {}),
        },
        include: {
          itens: {
            orderBy: { ordem: "asc" },
            include: { procedimento: { select: { duracaoMinutos: true } } },
          },
          prontuario: {
            select: { pacienteId: true, paciente: { select: { id: true, nome: true, telefone: true, whatsapp: true } } },
          },
          profissionalResponsavel: { select: { id: true, nome: true } },
          contaReceberUnificada: {
            select: { id: true, descricao: true, valorTotal: true, numeroParcelas: true, status: true, formaPagamento: true },
          },
        },
        orderBy: [{ dataPlano: "desc" }, { createdAt: "desc" }],
      });
      planosLegados = filtrarPorBuscaSemAcento(planos, busca, [
        (plano) => plano.prontuario?.paciente?.nome,
        "titulo",
      ]).map((plano) => {
        const mapeado = mapearPlanoLegado(plano);
        if (mapeado.contaReceber) {
          mapeado.contaReceber = { ...mapeado.contaReceber, valorTotal: numeroMonetario(mapeado.contaReceber.valorTotal) };
        }
        return mapeado;
      });
    }

    const todos = [
      ...orcamentos.map(serializarOrcamento),
      ...planosLegados,
    ].sort((a, b) => new Date(b.data) - new Date(a.data));
    const total = todos.length;
    const itens = todos.slice((pagina - 1) * limite, pagina * limite);
    return response.json({
      itens,
      paginacao: { pagina, limite, total, totalPaginas: Math.max(1, Math.ceil(total / limite)) },
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}

// POST /orcamentos/unificados/plano-legado/:id/aprovar — aprova o plano
// legado gerando/sincronizando a conta vinculada ao plano.
export async function aprovarPlanoLegado(request, response) {
  try {
    const resultado = await prisma.$transaction(async (cliente) => {
      const aprovacao = await aprovarPlanoLegadoUnificado({
        cliente,
        planoId: request.params.id,
        usuario: request.usuario,
        dados: request.body || {},
      });
      return {
        ...aprovacao.orcamento,
        contaReceberGerada: serializarContaAprovacao(aprovacao),
      };
    }, { timeout: 60_000 });
    return response.json(resultado);
  } catch (error) {
    return tratarErro(error, response);
  }
}

export async function excluirOrcamento(
  request,
  response,
) {
  try {
    // Excluir orçamento com conta ativa deixaria a cobrança órfã
    // (vínculo SetNull) e duplicável: cancela a conta antes.
    const contaAtiva = await prisma.contaReceber.findFirst({
      where: { orcamentoId: request.params.id, status: { not: "CANCELADA" } },
      include: { parcelas: true, pagamentos: true },
    }).catch(() => null);
    if (contaAtiva) {
      const recebido = avaliarRecebimentoConta(contaAtiva);
      const erro = criarErroValidacao(
        recebido.temRecebimento
          ? "Este orçamento já possui valor recebido e não pode ser excluído. Estorne o pagamento no Financeiro antes."
          : "Este orçamento possui conta a receber ativa e não pode ser excluído. Cancele a conta no Financeiro antes.",
      );
      erro.statusCode = 409;
      erro.codigo = "ORCAMENTO_COM_CONTA_ATIVA";
      erro.contasComRecebimento = [{
        id: contaAtiva.id,
        descricao: contaAtiva.descricao,
        valorTotal: numeroMonetario(contaAtiva.valorTotal),
        recebido: recebido.recebido,
        saldo: deCentavos(saldoContaCentavos(contaAtiva)),
        status: contaAtiva.status,
      }];
      throw erro;
    }
    await prisma.orcamento.delete({
      where: {
        id:
          request.params.id,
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