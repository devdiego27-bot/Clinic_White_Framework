import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  comSeloEscopoArea,
  deduplicarPorRotulo,
  escopoVisivelNaArea,
  registroLegadoDeOutraArea,
  rotuloAreaSistema,
  whereEscopoArea,
} from "../lib/escopo-area.js";
import {
  SELECAO_PROFISSIONAL_SELETOR,
  comFlagsProfissional,
  profissionalAtendeArea,
  whereProfissionaisDaArea,
} from "../lib/profissionais-area.js";
import {
  filtrarPorBuscaSemAcento,
  normalizarTextoComparacao,
} from "../utils/normalizacao-texto.js";
import { validarDataNascimento } from "../utils/data-calendario.js";

const statusPermitidos = new Set([
  "ATIVO",
  "INATIVO",
  "PERDIDO",
]);

const classificacoesPermitidas = new Set([
  "PADRAO",
  "BRONZE",
  "PRATA",
  "OURO",
  "VIP",
]);

const preferenciasContatoPermitidas = new Set([
  "WHATSAPP",
  "TELEFONE",
  "EMAIL",
  "INSTAGRAM",
  "NAO_CONTATAR",
]);

/* PACIENTE_MULTIAREA_V11 */

const areasPacientePermitidas = new Set([
  "HARMONIZACAO",
  "ODONTOLOGIA",
]);

const camposTexto = [
  "nome",
  "cpf",
  "rg",
  "sexo",
  "telefone",
  "whatsapp",
  "email",
  "instagram",
  "profissao",
  "estadoCivil",
  "cep",
  "rua",
  "numero",
  "bairro",
  "cidade",
  "estado",
  "complemento",
  "origemPacienteId",
  "indicadorNome",
  "campanhaOrigem",
  "observacaoOrigem",
  "responsavelAtendimentoId",
  "motivoInatividade",
  "motivoPerda",
  "observacoes",
];

const camposData = [
  {
    nome: "dataNascimento",
    rotulo: "Data de nascimento",
  },
  {
    nome: "dataUltimoContato",
    rotulo: "Data do último contato",
  },
  {
    nome: "dataPrevistaRetorno",
    rotulo: "Data prevista para retorno",
  },
];

const relacionamentosPaciente = {
  areasAtendimento: {
    select: {
      areaSistema: true,
    },

    orderBy: {
      areaSistema: "asc",
    },
  },

  origemPaciente: {
    select: { id: true, nome: true, codigo: true, grupo: true, canal: true, areaSistema: true },
  },

  responsavelAtendimento: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
      // Registro do responsável p/ cabeçalho/assinatura de documentos
      // (varredura 9): sem isto o preview caía em "Não informado".
      profissao: true,
      areasPermitidas: true,
      conselhoProfissional: true,
      numeroRegistroProfissional: true,
      ufRegistroProfissional: true,
      especialidadeProfissional: true,
    },
  },
};

function criarErroPaciente(
  mensagem,
  statusCode = 400,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  return erro;
}

function obterAreaPaciente(
  request,
) {
  const area =
    String(
      request.headers[
        "x-clinica-area"
      ] ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    !areasPacientePermitidas.has(
      area,
    )
  ) {
    throw criarErroPaciente(
      "Não foi possível identificar o ambiente ativo da requisição.",
      400,
    );
  }

  return area;
}

function criarFiltroAreaPaciente(
  areaSistema,
) {
  return {
    areasAtendimento: {
      some: {
        areaSistema,
      },
    },
  };
}

function normalizarAreasPaciente(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    !Array.isArray(
      valor,
    )
  ) {
    throw criarErroPaciente(
      "As areas do paciente devem ser enviadas em uma lista.",
      400,
    );
  }

  const areas =
    [
      ...new Set(
        valor.map(
          (
            area,
          ) =>
            String(
              area,
            )
              .trim()
              .toUpperCase(),
        ),
      ),
    ];

  /*
   * Lista vazia equivale a ausencia: o cadastro usa o ambiente atual
   * (fallback em criarPaciente) e a atualizacao mantem as areas como
   * estao. Antes, o [] lancava 400 aqui e o fallback nunca era alcancado.
   */
  if (
    areas.length ===
    0
  ) {
    return undefined;
  }

  for (
    const area of
    areas
  ) {
    if (
      !areasPacientePermitidas.has(
        area,
      )
    ) {
      throw criarErroPaciente(
        "Área de atendimento inválida.",
        400,
      );
    }
  }

  return areas;
}

export {
  normalizarAreasPaciente,
};

/*
 * Resolve as areas do cadastro: areas explicitas quando informadas,
 * senao o ambiente atual da requisicao. Array vazio ja virou undefined
 * em normalizarAreasPaciente, entao o fallback sempre e alcancado.
 */
export function resolverAreasCriacaoPaciente(
  areasSolicitadas,
  areaSistema,
) {
  return areasSolicitadas &&
    areasSolicitadas.length > 0
    ? areasSolicitadas
    : [
        areaSistema,
      ];
}

function campoFoiEnviado(body, campo) {
  return Object.prototype.hasOwnProperty.call(
    body,
    campo,
  );
}

function normalizarTexto(valor) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  if (typeof valor !== "string") {
    return valor;
  }

  const texto = valor.trim();

  return texto || null;
}

function converterData(valor, rotulo) {
  if (!valor) {
    return null;
  }

  const texto = String(valor).trim();

  const data = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(`${texto}T12:00:00.000Z`)
    : new Date(texto);

  if (Number.isNaN(data.getTime())) {
    throw new Error(`${rotulo} inválida.`);
  }

  return data;
}

function converterBooleano(valor) {
  if (typeof valor === "boolean") {
    return valor;
  }

  if (typeof valor === "string") {
    return ![
      "false",
      "0",
      "nao",
      "não",
      "off",
    ].includes(
      valor.trim().toLowerCase(),
    );
  }

  return Boolean(valor);
}

function validarEnum(
  valor,
  valoresPermitidos,
  rotulo,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return undefined;
  }

  const normalizado = String(valor)
    .trim()
    .toUpperCase();

  if (!valoresPermitidos.has(normalizado)) {
    throw new Error(`${rotulo} inválido.`);
  }

  return normalizado;
}

function prepararDadosPaciente(
  body,
  edicao = false,
) {
  const dados = {};

  for (const campo of camposTexto) {
    if (
      !edicao ||
      campoFoiEnviado(body, campo)
    ) {
      dados[campo] =
        normalizarTexto(body[campo]);
    }
  }

  for (const campoData of camposData) {
    if (
      !edicao ||
      campoFoiEnviado(
        body,
        campoData.nome,
      )
    ) {
      dados[campoData.nome] =
        converterData(
          body[campoData.nome],
          campoData.rotulo,
        );
      // Nascimento futuro/implausível é erro claro (varredura 10):
      // ano 9999 gerava idade -7973 na ficha.
      if (campoData.nome === "dataNascimento" && dados[campoData.nome]) {
        validarDataNascimento(dados[campoData.nome]);
      }
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "statusPaciente",
    )
  ) {
    const status = validarEnum(
      body.statusPaciente,
      statusPermitidos,
      "Status do paciente",
    );

    if (status) {
      dados.statusPaciente = status;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "classificacaoPaciente",
    )
  ) {
    const classificacao =
      validarEnum(
        body.classificacaoPaciente,
        classificacoesPermitidas,
        "Classificação do paciente",
      );

    if (classificacao) {
      dados.classificacaoPaciente =
        classificacao;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "preferenciaContato",
    )
  ) {
    const preferencia =
      validarEnum(
        body.preferenciaContato,
        preferenciasContatoPermitidas,
        "Preferência de contato",
      );

    if (preferencia) {
      dados.preferenciaContato =
        preferencia;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "autorizaContato",
    )
  ) {
    dados.autorizaContato =
      body.autorizaContato === undefined
        ? true
        : converterBooleano(
            body.autorizaContato,
          );
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "nps",
    )
  ) {
    const valorNps = body.nps;

    if (
      valorNps === null ||
      valorNps === undefined ||
      valorNps === ""
    ) {
      dados.nps = null;
    } else {
      const nps = Number(valorNps);

      if (
        !Number.isInteger(nps) ||
        nps < 0 ||
        nps > 10
      ) {
        throw new Error(
          "O NPS deve ser um número inteiro entre 0 e 10.",
        );
      }

      dados.nps = nps;
    }
  }

  if (dados.autorizaContato === false) {
    dados.preferenciaContato =
      "NAO_CONTATAR";
  }

  if (
    dados.statusPaciente ===
    "ATIVO"
  ) {
    dados.motivoInatividade = null;
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "INATIVO"
  ) {
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "PERDIDO"
  ) {
    dados.motivoInatividade = null;
  }

  return dados;
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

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

  if (error.code === "P2002") {
    const alvo = String(error.meta?.target || "");
    return response
      .status(409)
      .json({
        erro: alvo.includes("codigoPublico")
          ? "Não foi possível gerar o código do paciente. Tente salvar novamente."
          : "Já existe um paciente cadastrado com esse CPF.",
      });
  }

  if (error.code === "P2003") {
    return response
      .status(400)
      .json({
        erro:
          "A origem ou o responsável selecionado não existe mais.",
      });
  }

  if (error.code === "P2025") {
    return response
      .status(404)
      .json({
        erro:
          "Paciente não encontrado.",
      });
  }

  if (error.codigo === "PACIENTE_POSSIVEL_DUPLICADO") {
    return response.status(409).json({
      erro: error.message,
      codigo: error.codigo,
      requerConfirmacaoDuplicado: true,
      pacienteExistente: error.pacienteExistente || null,
    });
  }

  if (
    error.codigo?.startsWith("DATA_") ||
    error.message?.includes(
      "inválid",
    ) ||
    error.message?.includes(
      "NPS",
    )
  ) {
    return response
      .status(400)
      .json({
        erro: error.message,
      });
  }

  // Erro inesperado: detalhe técnico fica no log (console.error
  // acima), a clínica recebe só a mensagem genérica (varredura 6).
  return response
    .status(500)
    .json({
      erro:
        "Não foi possível concluir a operação. Tente novamente em instantes; se continuar, avise o suporte.",
    });
}

// Paciente é cadastro mestre compartilhável: o vínculo PacienteArea
// diz em quais áreas ele aparece. A API explica o compartilhamento
// (varredura 5) em vez de parecer vazamento entre áreas.
export function serializarPacienteArea(paciente, areaSistema) {
  if (!paciente) return paciente;
  const areas = (paciente.areasAtendimento || []).map((vinculo) => vinculo.areaSistema);
  const compartilhado = areas.length > 1;
  return {
    ...paciente,
    areaSistemaAtiva: areaSistema,
    areasAtendimentoRotulos: areas.map((area) => rotuloAreaSistema(area)),
    pacienteCompartilhado: compartilhado,
    escopoPaciente: compartilhado
      ? "COMPARTILHADO_ENTRE_AREAS"
      : "SOMENTE_AREA_ATIVA",
    escopoPacienteRotulo: compartilhado
      ? `Paciente compartilhado (${areas.map((area) => rotuloAreaSistema(area)).join(" e ")})`
      : `Paciente somente de ${rotuloAreaSistema(areaSistema)}`,
    origemPaciente: paciente.origemPaciente
      ? comSeloEscopoArea(paciente.origemPaciente, areaSistema)
      : paciente.origemPaciente,
  };
}

// Paciente duplicado (varredura 10): mesmo nome (sem acento/caixa)
// + mesmo telefone/whatsapp (só dígitos) devolve conflito
// confirmável — a tela pergunta e reenvia com
// confirmarDuplicado=true. Homônimo com telefone diferente, ou
// mesmo telefone com nome diferente, cadastra normal.
export function pacientePareceDuplicado(dados, existente) {
  // Mesmo CPF (só dígitos, com ou sem máscara) é a mesma pessoa
  // mesmo com nome/telefone diferentes — o unique do banco não
  // pega "123.456.789-09" x "12345678909" (varredura 13).
  const cpfDigitos = (valor) => String(valor ?? "").replace(/\D/g, "");
  const cpfNovo = cpfDigitos(dados?.cpf);
  if (cpfNovo.length === 11 && cpfNovo === cpfDigitos(existente?.cpf)) {
    return true;
  }
  const nomeNovo = normalizarTextoComparacao(dados?.nome);
  const nomeExistente = normalizarTextoComparacao(existente?.nome);
  if (!nomeNovo || nomeNovo !== nomeExistente) return false;
  const telefones = (registro) => [registro?.telefone, registro?.whatsapp]
    .map((valor) => String(valor ?? "").replace(/\D/g, ""))
    .filter((digitos) => digitos.length >= 8);
  const novos = telefones(dados);
  const existentes = telefones(existente);
  return novos.some((telefone) => existentes.includes(telefone));
}

async function garantirPacienteNaoDuplicado(dados, { ignorarId = null, confirmarDuplicado = false } = {}) {
  if (confirmarDuplicado === true || !dados?.nome) return;
  const candidatos = await prisma.paciente.findMany({
    where: ignorarId ? { id: { not: ignorarId } } : {},
    select: { id: true, nome: true, cpf: true, telefone: true, whatsapp: true, codigoPublico: true },
  }).catch(() => []);
  const duplicado = (candidatos || []).find((candidato) =>
    pacientePareceDuplicado(dados, candidato));
  if (duplicado) {
    const erro = criarErroPaciente(
      `Já existe um paciente cadastrado com o nome "${duplicado.nome}" e o mesmo CPF ou telefone. Se for a mesma pessoa, use o cadastro existente; se for outra pessoa, confirme para cadastrar mesmo assim.`,
      409,
    );
    erro.codigo = "PACIENTE_POSSIVEL_DUPLICADO";
    erro.pacienteExistente = {
      id: duplicado.id,
      nome: duplicado.nome,
      codigoPublico: duplicado.codigoPublico ?? null,
    };
    throw erro;
  }
}

async function validarOrigemEResponsavelPaciente(dados, areaSistema) {
  if (dados.origemPacienteId) {
    const origem = await prisma.origemPaciente.findFirst({
      where: { id: dados.origemPacienteId, deletedAt: null },
      select: { id: true, nome: true, areaSistema: true },
    });
    if (
      !origem ||
      !escopoVisivelNaArea(origem.areaSistema, areaSistema) ||
      registroLegadoDeOutraArea(origem, areaSistema)
    ) {
      throw criarErroPaciente("A origem selecionada pertence à outra área.", 422);
    }
  }
  if (dados.responsavelAtendimentoId) {
    const responsavel = await prisma.usuario.findFirst({
      where: { id: dados.responsavelAtendimentoId, ativo: true },
      select: { id: true, perfil: true, profissao: true, ativo: true, areasPermitidas: true },
    });
    if (!responsavel || !profissionalAtendeArea(responsavel, areaSistema)) {
      throw criarErroPaciente(
        "O responsável selecionado não atende nesta área. Escolha um profissional da área ativa.",
        422,
      );
    }
  }
}

// Identificador da URL do paciente (varredura 6): a ficha usa o
// código público sequencial (/pacientes/123) nas duas áreas; link
// antigo com o id interno continua resolvendo para o mesmo
// paciente. Retorna o filtro do Prisma ou null se inválido.
export function filtroPacientePorIdentificador(identificador) {
  const texto = String(identificador ?? "").trim();
  if (!texto) return null;
  if (/^\d+$/.test(texto)) {
    const codigo = Number(texto);
    if (!Number.isSafeInteger(codigo) || codigo <= 0) return null;
    return { codigoPublico: codigo };
  }
  return { id: texto };
}

export async function listarOpcoesPaciente(
  request,
  response,
) {
  try {
    const [
      origens,
      profissionais,
    ] =
      await Promise.all([
        prisma.origemPaciente.findMany({
          where: {
            deletedAt: null,
            ativo: true,
            // Dropdown de origem não vaza entre áreas.
            ...(() => {
              const escopo = whereEscopoArea(obterAreaAtivaContexto());
              return escopo.OR ? { AND: [escopo] } : {};
            })(),
          },

          select: {
            id: true, nome: true, codigo: true, grupo: true, canal: true,
            areaSistema: true,
          },

          orderBy: {
            nome: "asc",
          },
        }),

        prisma.usuario.findMany({
          where: whereProfissionaisDaArea(obterAreaAtivaContexto()),
          select: SELECAO_PROFISSIONAL_SELETOR,

          orderBy: {
            nome: "asc",
          },
        }),
      ]);

    const areaAtiva = obterAreaAtivaContexto();
    return response.json({
      origens: deduplicarPorRotulo(
        origens.filter((origem) => !registroLegadoDeOutraArea(origem, areaAtiva)),
        { chave: (origem) => origem.nome, areaAtiva },
      ).map((origem) => comSeloEscopoArea(origem, areaAtiva)),
      profissionais: profissionais
        .filter((profissional) =>
          profissionalAtendeArea(profissional, areaAtiva),
        )
        .map((profissional) =>
          comFlagsProfissional(profissional, areaAtiva),
        ),
      areaSistema: areaAtiva,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarPacientes(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const pesquisa = String(
      request.query.pesquisa ||
        "",
    ).trim();

    const status = validarEnum(
      request.query.status,
      statusPermitidos,
      "Status",
    );

    const classificacao =
      validarEnum(
        request.query.classificacao,
        classificacoesPermitidas,
        "Classificação",
      );

    const origemPacienteId =
      normalizarTexto(
        request.query.origemPacienteId,
      );

    const where = {
      ...criarFiltroAreaPaciente(
        areaSistema,
      ),
    };

    // Busca sem acento dos dois lados ("joao" acha "João" e vice-
    // versa) filtra em memória abaixo; o contains do Postgres não
    // ignora acentos. Área/status/classificação seguem no where.
    if (status) {
      where.statusPaciente =
        status;
    }

    if (classificacao) {
      where.classificacaoPaciente =
        classificacao;
    }

    if (origemPacienteId) {
      where.origemPacienteId =
        origemPacienteId;
    }

    const pacientesEncontrados =
      await prisma.paciente.findMany({
        where,

        include:
          relacionamentosPaciente,

        orderBy: {
          createdAt: "desc",
        },
      });

    const pacientes = pesquisa
      ? filtrarPorBuscaSemAcento(pacientesEncontrados, pesquisa, [
          "nome",
          "cpf",
          "telefone",
          "whatsapp",
          "email",
          "cidade",
          "indicadorNome",
        ])
      : pacientesEncontrados;

    return response.json(
      pacientes.map((paciente) => serializarPacienteArea(paciente, areaSistema)),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const filtroIdentificador =
      filtroPacientePorIdentificador(request.params.id);

    const paciente = !filtroIdentificador
      ? null
      : await prisma.paciente.findFirst({
          where: {
            ...filtroIdentificador,

            ...criarFiltroAreaPaciente(
              areaSistema,
            ),
          },

          include:
            relacionamentosPaciente,
        });

    if (!paciente) {
      return response
        .status(404)
        .json({
          erro:
            "Paciente não encontrado neste ambiente.",
        });
    }

    return response.json(serializarPacienteArea(paciente, areaSistema));
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const dados =
      prepararDadosPaciente(
        request.body,
      );

    const areasSolicitadas =
      normalizarAreasPaciente(
        request.body
          ?.areasAtendimento,
      );

    const areasAtendimento =
      resolverAreasCriacaoPaciente(
        areasSolicitadas,
        areaSistema,
      );

    await validarOrigemEResponsavelPaciente(dados, areaSistema);
    await garantirPacienteNaoDuplicado(dados, {
      confirmarDuplicado: request.body?.confirmarDuplicado === true,
    });

    const paciente =
      await prisma.paciente.create({
        data: {
          ...dados,

          areasAtendimento: {
            create:
              areasAtendimento.map(
                (
                  areaSistemaNova,
                ) => ({
                  areaSistema:
                    areaSistemaNova,
                }),
              ),
          },
        },

        include:
          relacionamentosPaciente,
      });

    return response
      .status(201)
      .json(serializarPacienteArea(paciente, areaSistema));
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarPaciente(
  request,
  response,
) {
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const filtroIdentificador =
      filtroPacientePorIdentificador(request.params.id);

    const existente = !filtroIdentificador
      ? null
      : await prisma.paciente.findFirst({
          where: {
            ...filtroIdentificador,

            ...criarFiltroAreaPaciente(
              areaSistema,
            ),
          },

          select: {
            id: true,
          },
        });

    if (!existente) {
      throw criarErroPaciente(
        "Paciente não encontrado neste ambiente.",
        404,
      );
    }

    const areasAtendimento =
      normalizarAreasPaciente(
        request.body
          .areasAtendimento,
      );

    const dados =
      prepararDadosPaciente(
        request.body,
        true,
      );

    await validarOrigemEResponsavelPaciente(dados, areaSistema);

    const paciente =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          await transaction
            .paciente
            .update({
              where: {
                id:
                  existente.id,
              },

              data:
                dados,
            });

          if (
            areasAtendimento
          ) {
            await transaction
              .pacienteArea
              .deleteMany({
                where: {
                  pacienteId:
                    existente.id,
                },
              });

            await transaction
              .pacienteArea
              .createMany({
                data:
                  areasAtendimento
                    .map(
                      (
                        areaSistemaNova,
                      ) => ({
                        pacienteId:
                          existente.id,

                        areaSistema:
                          areaSistemaNova,
                      }),
                    ),
              });
          }

          return transaction
            .paciente
            .findUnique({
              where: {
                id:
                  existente.id,
              },

              include:
                relacionamentosPaciente,
            });
        },
      );

    return response.json(serializarPacienteArea(paciente, areaSistema));
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirPaciente(
  request,
  response,
) {
  /*
   * PACIENTE_DELETE_MULTIAREA_V12
   *
   * Se o paciente pertence a mais de uma area,
   * excluir na area atual significa apenas remover
   * o vinculo PacienteArea.
   *
   * O cadastro mestre somente e excluido quando
   * aquela for a ultima area do paciente.
   */
  try {
    const areaSistema =
      obterAreaPaciente(
        request,
      );

    const resultado =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          const filtroIdentificador =
            filtroPacientePorIdentificador(request.params.id);

          const paciente = !filtroIdentificador
            ? null
            : await transaction.paciente.findFirst({
              where: {
                ...filtroIdentificador,

                areasAtendimento: {
                  some: {
                    areaSistema,
                  },
                },
              },

              select: {
                id:
                  true,

                areasAtendimento: {
                  select: {
                    areaSistema:
                      true,
                  },
                },
              },
            });

          if (!paciente) {
            throw criarErroPaciente(
              "Paciente não encontrado.",
              404,
            );
          }

          if (
            paciente
              .areasAtendimento
              .length >
            1
          ) {
            await transaction.pacienteArea.delete({
              where: {
                pacienteId_areaSistema: {
                  pacienteId:
                    paciente.id,

                  areaSistema,
                },
              },
            });

            return "DESVINCULADO";
          }

          await transaction.paciente.delete({
            where: {
              id:
                paciente.id,
            },
          });

          return "EXCLUIDO";
        },
      );

    response.setHeader(
      "X-Clinica-Paciente-Delete",
      resultado,
    );

    return response
      .status(204)
      .send();
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
