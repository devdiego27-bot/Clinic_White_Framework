import prisma from "../lib/prisma-multiarea.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { garantirCatalogoMedicamentos } from "./seed-catalogo-medicamentos.js";
import { normalizarCamposAdicionaisDocumento } from "./documentos-modelo-renderizacao.service.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const TIPOS_PRESCRICAO =
  new Set([
    "RECEITA",
    "FORMULA",
    "EXAME_CIRURGIA",
    "ATESTADO",
  ]);

const STATUS_PRESCRICAO =
  new Set([
    "RASCUNHO",
    "EMITIDA",
    "ASSINADA",
    "CANCELADA",
  ]);

const TIPOS_ITEM =
  new Set([
    "MEDICAMENTO",
    "FORMULA",
    "EXAME",
    "CIRURGIA",
    "ATESTADO",
    "TEXTO_LIVRE",
  ]);

const incluirPrescricao = {
  paciente: {
    select: {
      id:
        true,

      nome:
        true,

      cpf:
        true,

      dataNascimento:
        true,

      telefone:
        true,

      whatsapp:
        true,
    },
  },

  profissional: {
    select: {
      id:
        true,

      nome:
        true,

      email:
        true,

      profissao:
        true,

      conselhoProfissional:
        true,

      numeroRegistroProfissional:
        true,

      ufRegistroProfissional:
        true,

      especialidadeProfissional:
        true,
    },
  },

  itens: {
    orderBy: [
      {
        ordem:
          "asc",
      },

      {
        createdAt:
          "asc",
      },
    ],
  },

  documentoEmitido: {
    select: {
      id:
        true,

      titulo:
        true,

      conteudoHtml:
        true,

      status:
        true,

      pdfUrl:
        true,

      nomeArquivo:
        true,

      hashDocumento:
        true,

      assinadoProfissionalEm:
        true,

      modeloId:
        true,

      modeloVersao:
        true,

      modelo: {
        select: {
          id: true,
          nome: true,
        },
      },

      dadosSnapshot:
        true,

      emitidoEm:
        true,

      createdAt:
        true,

      updatedAt:
        true,
    },
  },
};

function criarErro(
  mensagem,
  statusCode = 400,
  codigo = "ERRO_PRESCRITOR_ODONTOLOGICO",
  detalhes = undefined,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  erro.codigo =
    codigo;

  erro.detalhes =
    detalhes;

  return erro;
}

function garantirAreaOdontologia() {
  const areaAtiva =
    obterAreaAtivaContexto();

  if (
    areaAtiva !==
    AREA_ODONTOLOGIA
  ) {
    throw criarErro(
      "O Prescritor Odontológico está disponível apenas no ambiente de Odontologia.",
      403,
      "AREA_PRESCRITOR_INVALIDA",
    );
  }
}

function textoOpcional(
  valor,
  limite = null,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null
  ) {
    return null;
  }

  const texto =
    String(
      valor,
    ).trim();

  if (!texto) {
    return null;
  }

  if (
    Number.isInteger(
      limite,
    ) &&
    limite > 0 &&
    texto.length >
      limite
  ) {
    return texto.slice(
      0,
      limite,
    );
  }

  return texto;
}

function textoObrigatorio(
  valor,
  nomeCampo,
  limite = null,
) {
  const texto =
    textoOpcional(
      valor,
      limite,
    );

  if (!texto) {
    throw criarErro(
      `O campo ${nomeCampo} é obrigatório.`,
      400,
      "CAMPO_PRESCRICAO_OBRIGATORIO",
      {
        campo:
          nomeCampo,
      },
    );
  }

  return texto;
}

function normalizarTipoPrescricao(
  valor,
  obrigatorio = false,
) {
  const tipo =
    textoOpcional(
      valor,
      40,
    )
      ?.toUpperCase() ??
    null;

  if (
    !tipo &&
    !obrigatorio
  ) {
    return undefined;
  }

  if (
    !tipo ||
    !TIPOS_PRESCRICAO.has(
      tipo,
    )
  ) {
    throw criarErro(
      "O tipo da prescrição é inválido.",
      400,
      "TIPO_PRESCRICAO_INVALIDO",
      {
        tiposPermitidos:
          Array.from(
            TIPOS_PRESCRICAO,
          ),
      },
    );
  }

  return tipo;
}

function normalizarStatusPrescricao(
  valor,
) {
  const status =
    textoOpcional(
      valor,
      40,
    )
      ?.toUpperCase() ??
    null;

  if (!status) {
    return undefined;
  }

  if (
    !STATUS_PRESCRICAO.has(
      status,
    )
  ) {
    throw criarErro(
      "O status da prescrição é inválido.",
      400,
      "STATUS_PRESCRICAO_INVALIDO",
    );
  }

  return status;
}

function normalizarTipoItem(
  valor,
) {
  const tipo =
    textoObrigatorio(
      valor,
      "tipo do item",
      40,
    ).toUpperCase();

  if (
    !TIPOS_ITEM.has(
      tipo,
    )
  ) {
    throw criarErro(
      "O tipo do item da prescrição é inválido.",
      400,
      "TIPO_ITEM_PRESCRICAO_INVALIDO",
      {
        tiposPermitidos:
          Array.from(
            TIPOS_ITEM,
          ),
      },
    );
  }

  return tipo;
}

function normalizarOrdem(
  valor,
  indice,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null ||
    valor ===
      ""
  ) {
    return indice;
  }

  const ordem =
    Number(
      valor,
    );

  if (
    !Number.isInteger(
      ordem,
    ) ||
    ordem < 0
  ) {
    throw criarErro(
      "A ordem do item deve ser um número inteiro maior ou igual a zero.",
      400,
      "ORDEM_ITEM_INVALIDA",
    );
  }

  return ordem;
}

function normalizarItem(
  item,
  indice,
) {
  if (
    !item ||
    typeof item !==
      "object" ||
    Array.isArray(
      item,
    )
  ) {
    throw criarErro(
      `O item ${indice + 1} da prescrição é inválido.`,
      400,
      "ITEM_PRESCRICAO_INVALIDO",
    );
  }

  const medicamentoCatalogoId =
    textoOpcional(
      item.medicamentoCatalogoId,
      120,
    );

  const tipo =
    normalizarTipoItem(
      item.tipo,
    );

  const nome =
    textoOpcional(
      item.nome,
      300,
    );

  if (
    !nome &&
    !medicamentoCatalogoId
  ) {
    throw criarErro(
      `O nome do item ${indice + 1} é obrigatório.`,
      400,
      "NOME_ITEM_PRESCRICAO_OBRIGATORIO",
    );
  }

  return {
    medicamentoCatalogoId,

    tipo,

    ordem:
      normalizarOrdem(
        item.ordem,
        indice,
      ),

    nome,

    nomeComercial:
      textoOpcional(
        item.nomeComercial,
        300,
      ),

    principioAtivo:
      textoOpcional(
        item.principioAtivo,
        500,
      ),

    apresentacao:
      textoOpcional(
        item.apresentacao,
        300,
      ),

    concentracao:
      textoOpcional(
        item.concentracao,
        200,
      ),

    formaFarmaceutica:
      textoOpcional(
        item.formaFarmaceutica,
        200,
      ),

    fabricante:
      textoOpcional(
        item.fabricante,
        300,
      ),

    viaAdministracao:
      textoOpcional(
        item.viaAdministracao,
        120,
      ),

    posologia:
      textoOpcional(
        item.posologia,
      ),

    frequencia:
      textoOpcional(
        item.frequencia,
        200,
      ),

    duracao:
      textoOpcional(
        item.duracao,
        200,
      ),

    quantidade:
      textoOpcional(
        item.quantidade,
        120,
      ),

    unidade:
      textoOpcional(
        item.unidade,
        120,
      ),

    instrucoes:
      textoOpcional(
        item.instrucoes,
      ),

    observacoes:
      textoOpcional(
        item.observacoes,
      ),
  };
}

function normalizarItens(
  valor,
) {
  if (valor === undefined) {
    return undefined;
  }

  if (!Array.isArray(valor)) {
    throw criarErro(
      "Os itens da prescrição devem ser enviados em uma lista.",
      400,
      "LISTA_ITENS_PRESCRICAO_INVALIDA",
    );
  }

  if (
    valor.length >
    100
  ) {
    throw criarErro(
      "A prescrição não pode possuir mais de 100 itens.",
      400,
      "LIMITE_ITENS_PRESCRICAO",
    );
  }

  return valor.map(
    normalizarItem,
  );
}

// Receita/atestado com prescritor selecionado nunca salva título
// "SEM PRESCRITOR" (varredura 12): o marcador é estado da tela, não
// nome do documento. Sem prescritor, o título informado é respeitado
// (rascunho marcado sem prescritor continua legível como tal).
export function limparTituloSemPrescritor(titulo, profissional) {
  if (!titulo || !profissional) return titulo ?? null;
  const limpo = String(titulo)
    .replace(/\(?\s*sem\s+prescritor\s*\)?/gi, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[-–—:·\s]+|[-–—:·\s]+$/g, "")
    .trim();
  return limpo || null;
}

// Modelo selecionado + campos extras do modelo viajam no snapshot
// do rascunho (varredura 13): reabrir restaura o mesmo modelo e a
// emissão renderiza ESSE modelo — não um padrão qualquer. Payload
// sem modeloId preserva o gravado; modeloId vazio explícito limpa.
export function snapshotModeloDocumento(dados, snapshotAnterior = {}) {
  const anterior =
    snapshotAnterior && typeof snapshotAnterior === "object"
      ? snapshotAnterior
      : {};
  const informouModelo = Object.prototype.hasOwnProperty.call(
    dados || {},
    "modeloId",
  );
  const informouCampos = Object.prototype.hasOwnProperty.call(
    dados || {},
    "camposAdicionais",
  );
  return {
    modeloId: informouModelo
      ? textoOpcional(dados?.modeloId, 120)
      : anterior.modeloId || null,
    camposAdicionais: informouCampos
      ? normalizarCamposAdicionaisDocumento(dados?.camposAdicionais)
      : normalizarCamposAdicionaisDocumento(anterior.camposAdicionais),
  };
}

function normalizarDadosPrescricao(
  dados,
  {
    criacao = false,
  } = {},
) {
  if (
    !dados ||
    typeof dados !==
      "object" ||
    Array.isArray(
      dados,
    )
  ) {
    throw criarErro(
      "Os dados da prescrição são inválidos.",
      400,
      "DADOS_PRESCRICAO_INVALIDOS",
    );
  }

  const resultado = {
    tipo:
      normalizarTipoPrescricao(
        dados.tipo,
        criacao,
      ),

    titulo:
      dados.titulo ===
      undefined
        ? undefined
        : textoOpcional(
            dados.titulo,
            300,
          ),

    conteudoLivre:
      dados.conteudoLivre ===
      undefined
        ? undefined
        : textoOpcional(
            dados.conteudoLivre,
          ),

    observacoes:
      dados.observacoes ===
      undefined
        ? undefined
        : textoOpcional(
            dados.observacoes,
          ),

    itens:
      normalizarItens(
        dados.itens,
      ),
  };

  if (
    criacao &&
    resultado.itens ===
      undefined
  ) {
    resultado.itens =
      [];
  }

  return resultado;
}

async function obterPaciente(
  pacienteId,
) {
  const id =
    textoObrigatorio(
      pacienteId,
      "paciente",
      120,
    );

  const paciente =
    await prisma
      .paciente
      .findUnique({
        where: {
          id,
        },

        select: {
          id:
            true,

          nome:
            true,

          cpf:
            true,

          rg:
            true,

          dataNascimento:
            true,

          sexo:
            true,

          telefone:
            true,

          whatsapp:
            true,

          email:
            true,

          cidade:
            true,

          estado:
            true,

          statusPaciente:
            true,
        },
      });

  if (!paciente) {
    throw criarErro(
      "Paciente não encontrado.",
      404,
      "PACIENTE_PRESCRICAO_NAO_ENCONTRADO",
    );
  }

  return paciente;
}

// Dentistas selecionáveis no prescritor (varredura 8): ativos da
// Odontologia (ou legado sem áreas), com ou sem login. Quem não tem
// conselho/número aparece com a pendência indicada — a emissão é que
// exige registro completo, a lista não some com a pessoa.
export async function listarProfissionaisPrescritores(cliente = prisma) {
  const profissionais = await cliente.usuario.findMany({
    where: {
      ativo: true,
      perfil: { in: ["ADMIN", "PROFISSIONAL"] },
      profissao: "DENTISTA",
      OR: [
        { areasPermitidas: { has: AREA_ODONTOLOGIA } },
        { areasPermitidas: { isEmpty: true } },
      ],
    },
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
      profissao: true,
      ativo: true,
      acessoSistema: true,
      areasPermitidas: true,
      conselhoProfissional: true,
      numeroRegistroProfissional: true,
      ufRegistroProfissional: true,
      especialidadeProfissional: true,
    },
    orderBy: { nome: "asc" },
  });
  return profissionais.map((profissional) => ({
    ...profissional,
    semLogin: profissional.acessoSistema === false,
    registroCompleto: Boolean(
      profissional.conselhoProfissional &&
        profissional.numeroRegistroProfissional,
    ),
  }));
}

async function obterProfissional(
  usuario,
  profissionalIdInformado = null,
) {
  // Varredura 9: logado nunca é o prescritor presumido (contexto,
  // rascunho). Só o profissional explicitamente informado entra;
  // sem escolha, profissional fica null e a tela pede a seleção.
  void usuario;
  const usuarioId =
    textoOpcional(
      profissionalIdInformado,
      120,
    );

  if (!usuarioId) {
    return null;
  }

  return prisma
    .usuario
    .findFirst({
      where: {
        id:
          usuarioId,

        ativo:
          true,
      },

      select: {
        id:
          true,

        nome:
          true,

        email:
          true,

        perfil:
          true,

        profissao:
          true,

        conselhoProfissional:
          true,

        numeroRegistroProfissional:
          true,

        ufRegistroProfissional:
          true,

        especialidadeProfissional:
          true,
      },
    });
}

async function obterAnamneseClinica(
  pacienteId,
) {
  const buscarPorStatus = (status) => prisma
    .anamneseOdontologica
    .findFirst({
      where: {
        pacienteId,

        status: {
          in: status,
        },
      },

      orderBy: [
        {
          updatedAt:
            "desc",
        },

        {
          createdAt:
            "desc",
        },
      ],

      select: {
        id:
          true,

        status:
          true,

        versao:
          true,

        diabetes:
          true,

        hipertensao:
          true,

        cardiopatias:
          true,

        gestante:
          true,

        lactante:
          true,

        epilepsia:
          true,

        autoimunes:
          true,

        hiv:
          true,

        hepatite:
          true,

        cancer:
          true,

        usaAnticoagulante:
          true,

        possuiAlergias:
          true,

        sangramentoExcessivo:
          true,

        reacaoAnestesia:
          true,

        medicamentosUso:
          true,

        alergiasDescricao:
          true,

        reacaoAnestesiaDescricao:
          true,

        observacoesSaude:
          true,

        finalizadaEm:
          true,

        assinadoProfissionalEm:
          true,

        createdAt:
          true,

        updatedAt:
          true,
      },
    });

  const finalizada = await buscarPorStatus([
    "FINALIZADA",
    "ASSINADA",
  ]);

  if (finalizada) {
    return finalizada;
  }

  // Anamnese salva em rascunho também é localizada: antes o receituário
  // dizia "não localizada" mesmo com a anamnese preenchida e salva,
  // porque só FINALIZADA/ASSINADA eram consultadas. O alerta de
  // rascunho (montarAlertasClinicos) pede a finalização.
  return buscarPorStatus([
    "RASCUNHO",
  ]);
}

function adicionarAlerta(
  alertas,
  condicao,
  {
    codigo,
    nivel,
    titulo,
    descricao,
  },
) {
  if (!condicao) {
    return;
  }

  alertas.push({
    codigo,
    nivel,
    titulo,
    descricao,
  });
}

function montarAlertasClinicos(
  anamnese,
) {
  const alertas =
    [];

  if (!anamnese) {
    return {
      anamneseDisponivel:
        false,

      anamneseId:
        null,

      versaoAnamnese:
        null,

      alertas: [
        {
          codigo:
            "ANAMNESE_NAO_LOCALIZADA",

          nivel:
            "ATENCAO",

          titulo:
            "Anamnese odontológica não localizada",

          descricao:
            "Finalize a anamnese odontológica antes de concluir a prescrição.",
        },
      ],
    };
  }

  adicionarAlerta(
    alertas,
    anamnese.status === "RASCUNHO",
    {
      codigo:
        "ANAMNESE_EM_RASCUNHO",

      nivel:
        "ATENCAO",

      titulo:
        "Anamnese odontológica em rascunho",

      descricao:
        "A anamnese foi localizada, mas ainda está em rascunho. Finalize a anamnese antes de concluir a prescrição.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.possuiAlergias ||
      Boolean(
        textoOpcional(
          anamnese.alergiasDescricao,
        ),
      ),
    {
      codigo:
        "ALERGIA",

      nivel:
        "ALTO",

      titulo:
        "Paciente com alergia registrada",

      descricao:
        textoOpcional(
          anamnese.alergiasDescricao,
        ) ||
        "Alergia informada na anamnese odontológica.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.usaAnticoagulante,
    {
      codigo:
        "ANTICOAGULANTE",

      nivel:
        "ALTO",

      titulo:
        "Uso de anticoagulante",

      descricao:
        "O paciente informou uso de anticoagulante.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.reacaoAnestesia,
    {
      codigo:
        "REACAO_ANESTESIA",

      nivel:
        "ALTO",

      titulo:
        "Histórico de reação à anestesia",

      descricao:
        textoOpcional(
          anamnese.reacaoAnestesiaDescricao,
        ) ||
        "Reação à anestesia registrada na anamnese.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.gestante,
    {
      codigo:
        "GESTANTE",

      nivel:
        "ATENCAO",

      titulo:
        "Paciente gestante",

      descricao:
        "Considere as restrições medicamentosas aplicáveis à gestação.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.lactante,
    {
      codigo:
        "LACTANTE",

      nivel:
        "ATENCAO",

      titulo:
        "Paciente lactante",

      descricao:
        "Considere as restrições medicamentosas aplicáveis à lactação.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.cardiopatias,
    {
      codigo:
        "CARDIOPATIA",

      nivel:
        "ATENCAO",

      titulo:
        "Cardiopatia registrada",

      descricao:
        "O paciente possui cardiopatia registrada na anamnese.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.hipertensao,
    {
      codigo:
        "HIPERTENSAO",

      nivel:
        "ATENCAO",

      titulo:
        "Hipertensão registrada",

      descricao:
        "O paciente possui hipertensão registrada na anamnese.",
    },
  );

  adicionarAlerta(
    alertas,
    anamnese.diabetes,
    {
      codigo:
        "DIABETES",

      nivel:
        "ATENCAO",

      titulo:
        "Diabetes registrado",

      descricao:
        "O paciente possui diabetes registrado na anamnese.",
    },
  );

  adicionarAlerta(
    alertas,
    Boolean(
      textoOpcional(
        anamnese.medicamentosUso,
      ),
    ),
    {
      codigo:
        "MEDICAMENTOS_EM_USO",

      nivel:
        "INFORMATIVO",

      titulo:
        "Medicamentos em uso",

      descricao:
        textoOpcional(
          anamnese.medicamentosUso,
        ),
    },
  );

  return {
    anamneseDisponivel:
      true,

    anamneseId:
      anamnese.id,

    versaoAnamnese:
      anamnese.versao,

    statusAnamnese:
      anamnese.status,

    alertas,
  };
}

function dataIso(
  valor,
) {
  if (!valor) {
    return null;
  }

  if (
    valor instanceof
    Date
  ) {
    return valor.toISOString();
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return null;
  }

  return data.toISOString();
}

function montarDadosSnapshot({
  paciente,
  profissional,
  anamnese,
}) {
  return {
    paciente: {
      id:
        paciente.id,

      nome:
        paciente.nome,

      cpf:
        paciente.cpf,

      rg:
        paciente.rg,

      dataNascimento:
        dataIso(
          paciente.dataNascimento,
        ),

      sexo:
        paciente.sexo,

      telefone:
        paciente.telefone,

      whatsapp:
        paciente.whatsapp,

      email:
        paciente.email,

      cidade:
        paciente.cidade,

      estado:
        paciente.estado,
    },

    profissional:
      profissional
        ? {
            id:
              profissional.id,

            nome:
              profissional.nome,

            email:
              profissional.email,

            perfil:
              profissional.perfil,

            profissao:
              profissional.profissao,

            conselhoProfissional:
              profissional.conselhoProfissional,

            numeroRegistroProfissional:
              profissional.numeroRegistroProfissional,

            ufRegistroProfissional:
              profissional.ufRegistroProfissional,

            especialidadeProfissional:
              profissional.especialidadeProfissional,
          }
        : null,

    anamnese:
      anamnese
        ? {
            id:
              anamnese.id,

            status:
              anamnese.status,

            versao:
              anamnese.versao,

            diabetes:
              anamnese.diabetes,

            hipertensao:
              anamnese.hipertensao,

            cardiopatias:
              anamnese.cardiopatias,

            gestante:
              anamnese.gestante,

            lactante:
              anamnese.lactante,

            epilepsia:
              anamnese.epilepsia,

            autoimunes:
              anamnese.autoimunes,

            hiv:
              anamnese.hiv,

            hepatite:
              anamnese.hepatite,

            cancer:
              anamnese.cancer,

            usaAnticoagulante:
              anamnese.usaAnticoagulante,

            possuiAlergias:
              anamnese.possuiAlergias,

            sangramentoExcessivo:
              anamnese.sangramentoExcessivo,

            reacaoAnestesia:
              anamnese.reacaoAnestesia,

            medicamentosUso:
              anamnese.medicamentosUso,

            alergiasDescricao:
              anamnese.alergiasDescricao,

            reacaoAnestesiaDescricao:
              anamnese.reacaoAnestesiaDescricao,

            observacoesSaude:
              anamnese.observacoesSaude,

            finalizadaEm:
              dataIso(
                anamnese.finalizadaEm,
              ),

            assinadoProfissionalEm:
              dataIso(
                anamnese.assinadoProfissionalEm,
              ),

            updatedAt:
              dataIso(
                anamnese.updatedAt,
              ),
          }
        : null,

    capturadoEm:
      new Date()
        .toISOString(),
  };
}

async function obterMedicamentosCatalogo(
  itens,
) {
  const ids =
    Array.from(
      new Set(
        itens
          .map(
            (
              item,
            ) =>
              item
                .medicamentoCatalogoId,
          )
          .filter(
            Boolean,
          ),
      ),
    );

  if (
    ids.length ===
    0
  ) {
    return new Map();
  }

  const medicamentos =
    await prisma
      .medicamentoCatalogo
      .findMany({
        where: {
          id: {
            in:
              ids,
          },

          ativo:
            true,
        },

        select: {
          id:
            true,

          nome:
            true,

          nomeComercial:
            true,

          principioAtivo:
            true,

          apresentacao:
            true,

          concentracao:
            true,

          formaFarmaceutica:
            true,

          fabricante:
            true,

          viaAdministracaoPadrao:
            true,

          registroSanitario:
            true,

          fonte:
            true,

          codigoFonte:
            true,
        },
      });

  if (
    medicamentos.length !==
    ids.length
  ) {
    const encontrados =
      new Set(
        medicamentos.map(
          (
            medicamento,
          ) =>
            medicamento.id,
        ),
      );

    const ausentes =
      ids.filter(
        (
          id,
        ) =>
          !encontrados.has(
            id,
          ),
      );

    throw criarErro(
      "Um ou mais medicamentos não foram encontrados no catálogo odontológico ativo.",
      400,
      "MEDICAMENTO_CATALOGO_INVALIDO",
      {
        ids:
          ausentes,
      },
    );
  }

  return new Map(
    medicamentos.map(
      (
        medicamento,
      ) => [
        medicamento.id,
        medicamento,
      ],
    ),
  );
}

function materializarItem(
  item,
  medicamentos,
) {
  const medicamento =
    item
      .medicamentoCatalogoId
      ? medicamentos.get(
          item
            .medicamentoCatalogoId,
        )
      : null;

  const nome =
    item.nome ||
    medicamento?.nome ||
    medicamento
      ?.nomeComercial;

  if (!nome) {
    throw criarErro(
      "Não foi possível identificar o nome do item prescrito.",
      400,
      "NOME_ITEM_PRESCRICAO_AUSENTE",
    );
  }

  return {
    medicamentoCatalogoId:
      item
        .medicamentoCatalogoId,

    tipo:
      item.tipo,

    ordem:
      item.ordem,

    nome,

    nomeComercial:
      item.nomeComercial ||
      medicamento
        ?.nomeComercial ||
      null,

    principioAtivo:
      item.principioAtivo ||
      medicamento
        ?.principioAtivo ||
      null,

    apresentacao:
      item.apresentacao ||
      medicamento
        ?.apresentacao ||
      null,

    concentracao:
      item.concentracao ||
      medicamento
        ?.concentracao ||
      null,

    formaFarmaceutica:
      item.formaFarmaceutica ||
      medicamento
        ?.formaFarmaceutica ||
      null,

    fabricante:
      item.fabricante ||
      medicamento
        ?.fabricante ||
      null,

    viaAdministracao:
      item.viaAdministracao,

    posologia:
      item.posologia,

    frequencia:
      item.frequencia,

    duracao:
      item.duracao,

    quantidade:
      item.quantidade,

    unidade:
      item.unidade,

    instrucoes:
      item.instrucoes,

    observacoes:
      item.observacoes,

    dadosSnapshot: {
      origem:
        medicamento
          ? "CATALOGO"
          : "MANUAL",

      medicamento:
        medicamento
          ? {
              ...medicamento,
            }
          : null,

      capturadoEm:
        new Date()
          .toISOString(),
    },
  };
}

async function prepararContextoClinico(
  pacienteId,
  usuario,
  profissionalIdInformado = null,
) {
  const [
    paciente,
    profissional,
    anamnese,
  ] =
    await Promise.all([
      obterPaciente(
        pacienteId,
      ),

      obterProfissional(
        usuario,
        profissionalIdInformado,
      ),

      obterAnamneseClinica(
        pacienteId,
      ),
    ]);

  const alertasClinicos =
    montarAlertasClinicos(
      anamnese,
    );

  const dadosSnapshot =
    montarDadosSnapshot({
      paciente,
      profissional,
      anamnese,
    });

  return {
    paciente,
    profissional,
    anamnese,
    alertasClinicos,
    dadosSnapshot,
  };
}

async function obterPrescricaoRascunho(
  pacienteId,
  prescricaoId,
) {
  const id =
    textoObrigatorio(
      prescricaoId,
      "prescrição",
      120,
    );

  const prescricao =
    await prisma
      .prescricaoOdontologica
      .findFirst({
        where: {
          id,

          pacienteId,
        },

        include:
          incluirPrescricao,
      });

  if (!prescricao) {
    throw criarErro(
      "Prescrição odontológica não encontrada.",
      404,
      "PRESCRICAO_NAO_ENCONTRADA",
    );
  }

  if (
    prescricao.status !==
    "RASCUNHO"
  ) {
    throw criarErro(
      "Somente prescrições em rascunho podem ser alteradas.",
      409,
      "PRESCRICAO_NAO_EDITAVEL",
      {
        status:
          prescricao.status,
      },
    );
  }

  return prescricao;
}

export async function obterContextoPrescritorOdontologico({
  pacienteId,
  usuario,
}) {
  garantirAreaOdontologia();

  const [contexto, profissionais] = await Promise.all([
    prepararContextoClinico(pacienteId, usuario),
    listarProfissionaisPrescritores(),
  ]);

  return {
    paciente:
      contexto.paciente,

    profissional:
      contexto.profissional,

    profissionais,

    mensagemProfissionaisVazio:
      profissionais.length === 0
        ? "Nenhum dentista ativo da Odontologia cadastrado. Cadastre o profissional (com ou sem login, com conselho e número de registro) em Usuários para ele aparecer aqui."
        : null,

    caminhoCadastroProfissional: "/usuarios",

    alertasClinicos:
      contexto.alertasClinicos,

    tiposPrescricao: [
      {
        valor:
          "RECEITA",

        nome:
          "Receita",
      },

      {
        valor:
          "FORMULA",

        nome:
          "Fórmula",
      },

      {
        valor:
          "EXAME_CIRURGIA",

        nome:
          "Exames e cirurgias",
      },

      {
        valor:
          "ATESTADO",

        nome:
          "Atestado",
      },
    ],

    tiposItem: [
      {
        valor:
          "MEDICAMENTO",

        nome:
          "Medicamento",
      },

      {
        valor:
          "FORMULA",

        nome:
          "Fórmula",
      },

      {
        valor:
          "EXAME",

        nome:
          "Exame",
      },

      {
        valor:
          "CIRURGIA",

        nome:
          "Cirurgia",
      },

      {
        valor:
          "ATESTADO",

        nome:
          "Atestado",
      },

      {
        valor:
          "TEXTO_LIVRE",

        nome:
          "Texto livre",
      },
    ],
  };
}

export async function buscarMedicamentosPrescritor({
  busca,
  limite = 20,
}) {
  garantirAreaOdontologia();

  const termo =
    textoOpcional(
      busca,
      120,
    );

  const quantidade =
    Math.min(
      Math.max(
        Number(
          limite,
        ) || 20,
        1,
      ),
      50,
    );

  // Catálogo padrão sob demanda (varredura 13): clínica existente
  // sem a carga manual não abre a busca vazia.
  await garantirCatalogoMedicamentos(prisma, AREA_ODONTOLOGIA);
  const where = {
    areaSistema: AREA_ODONTOLOGIA,
    ativo:
      true,
  };

  // Busca sem acento em memória (varredura 10).
  const medicamentos = await prisma
    .medicamentoCatalogo
    .findMany({
      where,

      orderBy: [
        {
          nome:
            "asc",
        },

        {
          concentracao:
            "asc",
        },
      ],

      ...(termo ? {} : { take: quantidade }),

      select: {
        id:
          true,

        nome:
          true,

        nomeComercial:
          true,

        principioAtivo:
          true,

        apresentacao:
          true,

        concentracao:
          true,

        formaFarmaceutica:
          true,

        fabricante:
          true,

        viaAdministracaoPadrao:
          true,

        registroSanitario:
          true,

        fonte:
          true,

        codigoFonte:
          true,
      },
    });
  return filtrarPorBuscaSemAcento(medicamentos, termo, [
    "nome", "nomeComercial", "principioAtivo", "concentracao", "fabricante",
  ]).slice(0, quantidade);
}

export async function listarPrescricoesOdontologicas({
  pacienteId,
  tipo,
  status,
}) {
  garantirAreaOdontologia();

  const paciente =
    await obterPaciente(
      pacienteId,
    );

  const tipoNormalizado =
    normalizarTipoPrescricao(
      tipo,
      false,
    );

  const statusNormalizado =
    normalizarStatusPrescricao(
      status,
    );

  return prisma
    .prescricaoOdontologica
    .findMany({
      where: {
        pacienteId:
          paciente.id,

        ...(tipoNormalizado
          ? {
              tipo:
                tipoNormalizado,
            }
          : {}),

        ...(statusNormalizado
          ? {
              status:
                statusNormalizado,
            }
          : {}),
      },

      include:
        incluirPrescricao,

      orderBy: [
        {
          updatedAt:
            "desc",
        },

        {
          createdAt:
            "desc",
        },
      ],
    });
}

export async function obterPrescricaoOdontologica({
  pacienteId,
  prescricaoId,
}) {
  garantirAreaOdontologia();

  await obterPaciente(
    pacienteId,
  );

  const id =
    textoObrigatorio(
      prescricaoId,
      "prescrição",
      120,
    );

  const prescricao =
    await prisma
      .prescricaoOdontologica
      .findFirst({
        where: {
          id,

          pacienteId,
        },

        include:
          incluirPrescricao,
      });

  if (!prescricao) {
    throw criarErro(
      "Prescrição odontológica não encontrada.",
      404,
      "PRESCRICAO_NAO_ENCONTRADA",
    );
  }

  return prescricao;
}

export async function criarRascunhoPrescricaoOdontologica({
  pacienteId,
  dados,
  usuario,
}) {
  garantirAreaOdontologia();

  const normalizado =
    normalizarDadosPrescricao(
      dados,
      {
        criacao:
          true,
      },
    );

  const contexto =
    await prepararContextoClinico(
      pacienteId,
      usuario,
      dados?.profissionalId || null,
    );

  const medicamentos =
    await obterMedicamentosCatalogo(
      normalizado.itens,
    );

  const itens =
    normalizado.itens.map(
      (
        item,
      ) =>
        materializarItem(
          item,
          medicamentos,
        ),
    );

  return prisma
    .prescricaoOdontologica
    .create({
      data: {
        areaSistema:
          AREA_ODONTOLOGIA,

        pacienteId:
          contexto
            .paciente
            .id,

        profissionalId:
          contexto
            .profissional
            ?.id ??
          null,

        tipo:
          normalizado.tipo,

        status:
          "RASCUNHO",

        titulo: limparTituloSemPrescritor(
          normalizado.titulo,
          contexto.profissional,
        ),

        conteudoLivre:
          normalizado
            .conteudoLivre,

        observacoes:
          normalizado
            .observacoes,

        alertasClinicos:
          contexto
            .alertasClinicos,

        dadosSnapshot: {
          ...contexto.dadosSnapshot,
          ...snapshotModeloDocumento(dados),
        },

        itens: {
          create:
            itens,
        },
      },

      include:
        incluirPrescricao,
    });
}

export async function atualizarRascunhoPrescricaoOdontologica({
  pacienteId,
  prescricaoId,
  dados,
  usuario,
}) {
  garantirAreaOdontologia();

  const atual =
    await obterPrescricaoRascunho(
      pacienteId,
      prescricaoId,
    );

  const normalizado =
    normalizarDadosPrescricao(
      dados,
      {
        criacao:
          false,
      },
    );

  const contexto =
    await prepararContextoClinico(
      pacienteId,
      usuario,
      dados?.profissionalId || null,
    );

  // Prescritor efetivo do rascunho (varredura 12): informado agora,
  // mantido do rascunho quando o payload não traz profissionalId, ou
  // removido só quando o payload traz profissionalId vazio explícito.
  // Antes, salvar sem profissionalId gravava snapshot com profissional
  // null ("SEM PRESCRITOR") mesmo com prescritor selecionado.
  const informouProfissional = Boolean(dados?.profissionalId);
  const removeuProfissional =
    Object.prototype.hasOwnProperty.call(dados || {}, "profissionalId") &&
    !dados?.profissionalId;
  const profissionalEfetivo = informouProfissional
    ? contexto.profissional
    : removeuProfissional
      ? null
      : atual.profissional || null;
  const dadosSnapshotEfetivo = {
    ...contexto.dadosSnapshot,
    ...snapshotModeloDocumento(dados, atual.dadosSnapshot),
    profissional: profissionalEfetivo
      ? {
          id: profissionalEfetivo.id,
          nome: profissionalEfetivo.nome,
          email: profissionalEfetivo.email ?? null,
          perfil: profissionalEfetivo.perfil ?? null,
          profissao: profissionalEfetivo.profissao ?? null,
          conselhoProfissional:
            profissionalEfetivo.conselhoProfissional ?? null,
          numeroRegistroProfissional:
            profissionalEfetivo.numeroRegistroProfissional ?? null,
          ufRegistroProfissional:
            profissionalEfetivo.ufRegistroProfissional ?? null,
          especialidadeProfissional:
            profissionalEfetivo.especialidadeProfissional ?? null,
        }
      : null,
  };

  const dadosAtualizacao = {
    ...(normalizado.tipo
      ? {
          tipo:
            normalizado.tipo,
        }
      : {}),

    ...(normalizado.titulo !==
    undefined
      ? {
          titulo: limparTituloSemPrescritor(
            normalizado.titulo,
            profissionalEfetivo,
          ),
        }
      : profissionalEfetivo && atual.titulo
        ? {
            titulo: limparTituloSemPrescritor(
              atual.titulo,
              profissionalEfetivo,
            ),
          }
        : {}),

    ...(normalizado.conteudoLivre !==
    undefined
      ? {
          conteudoLivre:
            normalizado
              .conteudoLivre,
        }
      : {}),

    ...(normalizado.observacoes !==
    undefined
      ? {
          observacoes:
            normalizado
              .observacoes,
        }
      : {}),

    ...(informouProfissional || removeuProfissional
      ? { profissionalId: profissionalEfetivo?.id ?? null }
      : {}),

    alertasClinicos:
      contexto
        .alertasClinicos,

    dadosSnapshot: dadosSnapshotEfetivo,
  };

  if (
    normalizado.itens ===
    undefined
  ) {
    return prisma
      .prescricaoOdontologica
      .update({
        where: {
          id:
            atual.id,
        },

        data:
          dadosAtualizacao,

        include:
          incluirPrescricao,
      });
  }

  const medicamentos =
    await obterMedicamentosCatalogo(
      normalizado.itens,
    );

  const itens =
    normalizado.itens.map(
      (
        item,
      ) =>
        materializarItem(
          item,
          medicamentos,
        ),
    );

  return prisma.$transaction(
    async (
      transaction,
    ) => {
      const atualTransacao =
        await transaction
          .prescricaoOdontologica
          .findFirst({
            where: {
              id:
                atual.id,

              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },

            select: {
              id:
                true,

              status:
                true,
            },
          });

      if (!atualTransacao) {
        throw criarErro(
          "Prescrição odontológica não encontrada.",
          404,
          "PRESCRICAO_NAO_ENCONTRADA",
        );
      }

      if (
        atualTransacao.status !==
        "RASCUNHO"
      ) {
        throw criarErro(
          "A prescrição deixou de ser um rascunho e não pode mais ser alterada.",
          409,
          "PRESCRICAO_NAO_EDITAVEL",
        );
      }

      await transaction
        .prescricaoOdontologicaItem
        .deleteMany({
          where: {
            prescricaoId:
              atual.id,
          },
        });

      await transaction
        .prescricaoOdontologica
        .update({
          where: {
            id:
              atual.id,
          },

          data: {
            ...dadosAtualizacao,

            itens: {
              create:
                itens,
            },
          },
        });

      return transaction
        .prescricaoOdontologica
        .findUnique({
          where: {
            id:
              atual.id,
          },

          include:
            incluirPrescricao,
        });
    },
  );
}

export async function excluirRascunhoPrescricaoOdontologica({
  pacienteId,
  prescricaoId,
}) {
  garantirAreaOdontologia();

  const atual =
    await obterPrescricaoRascunho(
      pacienteId,
      prescricaoId,
    );

  if (
    atual.documentoEmitidoId
  ) {
    throw criarErro(
      "A prescrição possui um documento emitido e não pode ser excluída.",
      409,
      "PRESCRICAO_COM_DOCUMENTO_EMITIDO",
    );
  }

  await prisma
    .prescricaoOdontologica
    .delete({
      where: {
        id:
          atual.id,
      },
    });

  return {
    id:
      atual.id,

    excluida:
      true,
  };
}