import prisma from "../lib/prisma-multiarea.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype.hasOwnProperty.call(
    objeto,
    propriedade,
  );
}

function normalizarCaminho(
  valor,
) {
  const caminho = String(
    valor || "/",
  )
    .trim()
    .replace(
      /\/{2,}/g,
      "/",
    );

  if (
    caminho.length > 1 &&
    caminho.endsWith("/")
  ) {
    return caminho.slice(
      0,
      -1,
    );
  }

  return caminho;
}

function normalizarMetodo(
  valor,
) {
  return String(
    valor || "",
  )
    .trim()
    .toUpperCase();
}

function identificarOperacao(
  request,
) {
  const metodo =
    normalizarMetodo(
      request.method,
    );

  const caminho =
    normalizarCaminho(
      request.path,
    );

  const criacaoAnamnese =
    caminho.match(
      /^\/pacientes\/([^/]+)\/anamneses$/,
    );

  if (
    metodo === "POST" &&
    criacaoAnamnese
  ) {
    return {
      tipo:
        "ANAMNESE",

      acao:
        "CRIAR",

      entidadeId:
        null,

      pacienteIdRota:
        decodeURIComponent(
          criacaoAnamnese[1],
        ),
    };
  }

  const anamnese =
    caminho.match(
      /^\/anamneses\/([^/]+)$/,
    );

  if (
    anamnese &&
    [
      "PUT",
      "DELETE",
    ].includes(
      metodo,
    )
  ) {
    return {
      tipo:
        "ANAMNESE",

      acao:
        metodo === "PUT"
          ? "EDITAR"
          : "EXCLUIR",

      entidadeId:
        decodeURIComponent(
          anamnese[1],
        ),

      pacienteIdRota:
        null,
    };
  }

  const criacaoEvolucao =
    caminho.match(
      /^\/pacientes\/([^/]+)\/evolucoes$/,
    );

  if (
    metodo === "POST" &&
    criacaoEvolucao
  ) {
    return {
      tipo:
        "EVOLUCAO",

      acao:
        "CRIAR",

      entidadeId:
        null,

      pacienteIdRota:
        decodeURIComponent(
          criacaoEvolucao[1],
        ),
    };
  }

  const evolucao =
    caminho.match(
      /^\/evolucoes\/([^/]+)$/,
    );

  if (
    evolucao &&
    [
      "PUT",
      "DELETE",
    ].includes(
      metodo,
    )
  ) {
    return {
      tipo:
        "EVOLUCAO",

      acao:
        metodo === "PUT"
          ? "EDITAR"
          : "EXCLUIR",

      entidadeId:
        decodeURIComponent(
          evolucao[1],
        ),

      pacienteIdRota:
        null,
    };
  }

  const criacaoFoto =
    caminho.match(
      /^\/pacientes\/([^/]+)\/fotos$/,
    );

  if (
    metodo === "POST" &&
    criacaoFoto
  ) {
    return {
      tipo:
        "FOTO",

      acao:
        "CRIAR",

      entidadeId:
        null,

      pacienteIdRota:
        decodeURIComponent(
          criacaoFoto[1],
        ),
    };
  }

  const foto =
    caminho.match(
      /^\/fotos\/([^/]+)$/,
    );

  if (
    foto &&
    [
      "PUT",
      "DELETE",
    ].includes(
      metodo,
    )
  ) {
    return {
      tipo:
        "FOTO",

      acao:
        metodo === "PUT"
          ? "EDITAR"
          : "EXCLUIR",

      entidadeId:
        decodeURIComponent(
          foto[1],
        ),

      pacienteIdRota:
        null,
    };
  }

  return null;
}

function normalizarValor(
  valor,
) {
  if (
    valor === undefined
  ) {
    return null;
  }

  if (
    valor instanceof Date
  ) {
    return valor.toISOString();
  }

  if (
    typeof valor ===
    "bigint"
  ) {
    return valor.toString();
  }

  if (
    Array.isArray(
      valor,
    )
  ) {
    return valor.map(
      normalizarValor,
    );
  }

  if (
    valor &&
    typeof valor ===
      "object"
  ) {
    if (
      valor.constructor?.name ===
        "Decimal" &&
      typeof valor.toString ===
        "function"
    ) {
      return valor.toString();
    }

    const resultado = {};

    for (
      const [
        chave,
        conteudo,
      ] of Object.entries(
        valor,
      )
    ) {
      resultado[chave] =
        normalizarValor(
          conteudo,
        );
    }

    return resultado;
  }

  return valor;
}

function sanitizarReferenciasFotos(
  valor,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return null;
  }

  const texto =
    String(valor);

  if (
    /data:image|base64,/i.test(
      texto,
    )
  ) {
    return {
      conteudoOmitido:
        true,

      motivo:
        "Conteúdo de imagem em base64 não foi armazenado na auditoria.",

      tamanhoOriginal:
        texto.length,
    };
  }

  if (
    texto.length >
    15000
  ) {
    return {
      conteudoOmitido:
        true,

      motivo:
        "O campo de fotos excedeu o limite permitido para auditoria.",

      tamanhoOriginal:
        texto.length,
    };
  }

  return texto;
}

function selecionarPaciente(
  paciente,
) {
  if (!paciente) {
    return null;
  }

  return {
    id:
      paciente.id,

    nome:
      paciente.nome,
  };
}

function selecionarDadosAnamnese(
  anamnese,
) {
  if (!anamnese) {
    return null;
  }

  const campos = [
    "id",
    "pacienteId",
    "dataPreenchimento",

    "diabetes",
    "hipertensao",
    "cardiopatias",
    "gestante",
    "lactante",
    "alergias",
    "epilepsia",
    "autoimunes",
    "herpes",
    "hiv",
    "hepatite",
    "cancer",
    "tabagismo",
    "consumoAlcool",

    "medicamentosUso",
    "cirurgiasAnteriores",
    "procedimentosEsteticos",
    "alergiasDescricao",
    "observacoes",

    "frontal",
    "glabela",
    "olheiras",
    "nariz",
    "malar",
    "bigodeChines",
    "mandibula",
    "queixo",
    "labios",
    "mento",
    "pescoco",
    "papada",
    "pele",
    "flacidez",
    "assimetria",

    "fototipo",
    "classificacaoGlogau",

    "createdAt",
    "updatedAt",
  ];

  const resultado = {};

  for (
    const campo of campos
  ) {
    if (
      propriedadeExiste(
        anamnese,
        campo,
      )
    ) {
      resultado[campo] =
        normalizarValor(
          anamnese[campo],
        );
    }
  }

  /*
   * A auditoria registra somente a existência
   * das assinaturas, nunca seu conteúdo ou URL.
   */
  resultado.possuiAssinaturaPaciente =
    Boolean(
      anamnese.assinaturaPacienteUrl,
    );

  resultado.possuiAssinaturaProfissional =
    Boolean(
      anamnese.assinaturaProfissionalUrl,
    );

  if (
    anamnese.paciente
  ) {
    resultado.paciente =
      selecionarPaciente(
        anamnese.paciente,
      );
  }

  return resultado;
}

function selecionarDadosEvolucao(
  evolucao,
) {
  if (!evolucao) {
    return null;
  }

  const campos = [
    "id",
    "pacienteId",
    "data",
    "tipo",
    "titulo",
    "descricao",
    "produtosUtilizados",
    "observacoes",
    "proximoRetorno",
    "createdAt",
    "updatedAt",
  ];

  const resultado = {};

  for (
    const campo of campos
  ) {
    if (
      propriedadeExiste(
        evolucao,
        campo,
      )
    ) {
      resultado[campo] =
        normalizarValor(
          evolucao[campo],
        );
    }
  }

  resultado.fotos =
    sanitizarReferenciasFotos(
      evolucao.fotos,
    );

  if (
    evolucao.paciente
  ) {
    resultado.paciente =
      selecionarPaciente(
        evolucao.paciente,
      );
  }

  return resultado;
}

function selecionarDadosFoto(
  foto,
) {
  if (!foto) {
    return null;
  }

  /*
   * Apenas metadados do arquivo são armazenados.
   * O conteúdo da imagem nunca é copiado.
   */
  const campos = [
    "id",
    "pacienteId",
    "tipo",
    "titulo",
    "descricao",
    "dataFoto",
    "arquivoNome",
    "arquivoOriginal",
    "arquivoUrl",
    "mimeType",
    "tamanhoBytes",
    "createdAt",
    "updatedAt",
  ];

  const resultado = {};

  for (
    const campo of campos
  ) {
    if (
      propriedadeExiste(
        foto,
        campo,
      )
    ) {
      resultado[campo] =
        normalizarValor(
          foto[campo],
        );
    }
  }

  if (
    foto.paciente
  ) {
    resultado.paciente =
      selecionarPaciente(
        foto.paciente,
      );
  }

  return resultado;
}

async function buscarAnamnese(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.anamnese.findUnique({
    where: {
      id,
    },

    include: {
      paciente: {
        select: {
          id: true,
          nome: true,
        },
      },
    },
  });
}

async function buscarEvolucao(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.evolucaoClinica.findUnique({
    where: {
      id,
    },

    include: {
      paciente: {
        select: {
          id: true,
          nome: true,
        },
      },
    },
  });
}

async function buscarFoto(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.fotoPaciente.findUnique({
    where: {
      id,
    },

    include: {
      paciente: {
        select: {
          id: true,
          nome: true,
        },
      },
    },
  });
}

async function buscarPaciente(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.paciente.findUnique({
    where: {
      id,
    },

    select: {
      id: true,
      nome: true,
    },
  });
}

async function buscarEntidade(
  tipo,
  id,
) {
  if (
    tipo ===
    "ANAMNESE"
  ) {
    return buscarAnamnese(
      id,
    );
  }

  if (
    tipo ===
    "EVOLUCAO"
  ) {
    return buscarEvolucao(
      id,
    );
  }

  return buscarFoto(
    id,
  );
}

function selecionarDadosEntidade(
  tipo,
  entidade,
) {
  if (
    tipo ===
    "ANAMNESE"
  ) {
    return selecionarDadosAnamnese(
      entidade,
    );
  }

  if (
    tipo ===
    "EVOLUCAO"
  ) {
    return selecionarDadosEvolucao(
      entidade,
    );
  }

  return selecionarDadosFoto(
    entidade,
  );
}

function extrairEntidadeResposta(
  corpoResposta,
  tipo,
) {
  if (
    !corpoResposta ||
    typeof corpoResposta !==
      "object"
  ) {
    return null;
  }

  if (
    corpoResposta.id
  ) {
    return corpoResposta;
  }

  const chavesPorTipo = {
    ANAMNESE: [
      "anamnese",
      "data",
    ],

    EVOLUCAO: [
      "evolucao",
      "evolucaoClinica",
      "data",
    ],

    FOTO: [
      "foto",
      "fotoPaciente",
      "data",
    ],
  };

  const chaves =
    chavesPorTipo[tipo] ||
    [];

  for (
    const chave of chaves
  ) {
    const valor =
      corpoResposta[chave];

    if (
      valor &&
      typeof valor ===
        "object"
    ) {
      if (
        valor.id
      ) {
        return valor;
      }

      for (
        const chaveInterna of chaves
      ) {
        if (
          valor[chaveInterna]?.id
        ) {
          return valor[
            chaveInterna
          ];
        }
      }
    }
  }

  return null;
}

function obterPacienteId({
  operacao,
  entidadeAnterior,
  entidadeNova,
  entidadeResposta,
}) {
  return (
    operacao.pacienteIdRota ||
    entidadeNova?.pacienteId ||
    entidadeAnterior?.pacienteId ||
    entidadeResposta?.pacienteId ||
    null
  );
}

function obterNomePaciente({
  entidadeAnterior,
  entidadeNova,
  pacienteFallback,
}) {
  return (
    entidadeNova?.paciente
      ?.nome ||
    entidadeAnterior?.paciente
      ?.nome ||
    pacienteFallback?.nome ||
    "paciente não identificado"
  );
}

function obterModulo(
  tipo,
) {
  const modulos = {
    ANAMNESE:
      "ANAMNESES",

    EVOLUCAO:
      "EVOLUCOES",

    FOTO:
      "FOTOS",
  };

  return modulos[tipo];
}

function obterNomeEntidade(
  tipo,
) {
  const entidades = {
    ANAMNESE:
      "Anamnese",

    EVOLUCAO:
      "EvolucaoClinica",

    FOTO:
      "FotoPaciente",
  };

  return entidades[tipo];
}

function criarDescricao({
  tipo,
  acao,
  usuarioNome,
  pacienteNome,
}) {
  if (
    tipo ===
    "ANAMNESE"
  ) {
    const descricoes = {
      CRIAR:
        `${usuarioNome} criou uma anamnese para ${pacienteNome}.`,

      EDITAR:
        `${usuarioNome} alterou a anamnese de ${pacienteNome}.`,

      EXCLUIR:
        `${usuarioNome} excluiu uma anamnese de ${pacienteNome}.`,
    };

    return descricoes[acao];
  }

  if (
    tipo ===
    "EVOLUCAO"
  ) {
    const descricoes = {
      CRIAR:
        `${usuarioNome} registrou uma evolução clínica para ${pacienteNome}.`,

      EDITAR:
        `${usuarioNome} alterou uma evolução clínica de ${pacienteNome}.`,

      EXCLUIR:
        `${usuarioNome} excluiu uma evolução clínica de ${pacienteNome}.`,
    };

    return descricoes[acao];
  }

  const descricoesFoto = {
    CRIAR:
      `${usuarioNome} adicionou uma foto clínica ao cadastro de ${pacienteNome}.`,

    EDITAR:
      `${usuarioNome} alterou os dados de uma foto clínica de ${pacienteNome}.`,

    EXCLUIR:
      `${usuarioNome} excluiu uma foto clínica de ${pacienteNome}.`,
  };

  return descricoesFoto[acao];
}

export async function auditarOperacoesClinicas(
  request,
  response,
  next,
) {
  const operacao =
    identificarOperacao(
      request,
    );

  if (!operacao) {
    return next();
  }

  let entidadeAnterior =
    null;

  try {
    if (
      operacao.entidadeId
    ) {
      entidadeAnterior =
        await buscarEntidade(
          operacao.tipo,
          operacao.entidadeId,
        );
    }
  } catch (error) {
    /*
     * Uma falha na preparação da auditoria
     * não deve impedir a operação clínica.
     */
    console.error(
      "Erro ao buscar dados clínicos anteriores:",
      error,
    );
  }

  let corpoResposta =
    null;

  const jsonOriginal =
    response.json.bind(
      response,
    );

  response.json = (
    corpo,
  ) => {
    corpoResposta =
      corpo;

    return jsonOriginal(
      corpo,
    );
  };

  response.once(
    "finish",
    () => {
      void registrarAuditoriaClinica({
        request,
        response,
        operacao,
        entidadeAnterior,
        corpoResposta,
      });
    },
  );

  return next();
}

async function registrarAuditoriaClinica({
  request,
  response,
  operacao,
  entidadeAnterior,
  corpoResposta,
}) {
  try {
    if (
      response.statusCode < 200 ||
      response.statusCode >= 300
    ) {
      return;
    }

    const entidadeResposta =
      extrairEntidadeResposta(
        corpoResposta,
        operacao.tipo,
      );

    const entidadeId =
      operacao.entidadeId ||
      entidadeResposta?.id ||
      null;

    let entidadeNova =
      null;

    if (
      operacao.acao !==
        "EXCLUIR" &&
      entidadeId
    ) {
      try {
        entidadeNova =
          await buscarEntidade(
            operacao.tipo,
            entidadeId,
          );
      } catch (error) {
        console.error(
          "Erro ao buscar os novos dados clínicos:",
          error,
        );
      }
    }

    if (
      !entidadeNova &&
      entidadeResposta
    ) {
      entidadeNova =
        entidadeResposta;
    }

    const pacienteId =
      obterPacienteId({
        operacao,
        entidadeAnterior,
        entidadeNova,
        entidadeResposta,
      });

    let pacienteFallback =
      null;

    const possuiNomePaciente =
      entidadeAnterior
        ?.paciente?.nome ||
      entidadeNova
        ?.paciente?.nome;

    if (
      !possuiNomePaciente &&
      pacienteId
    ) {
      try {
        pacienteFallback =
          await buscarPaciente(
            pacienteId,
          );
      } catch (error) {
        console.error(
          "Erro ao buscar paciente da auditoria clínica:",
          error,
        );
      }
    }

    const dadosAnteriores =
      selecionarDadosEntidade(
        operacao.tipo,
        entidadeAnterior,
      );

    const dadosNovos =
      selecionarDadosEntidade(
        operacao.tipo,
        entidadeNova,
      );

    const pacienteNome =
      obterNomePaciente({
        entidadeAnterior,
        entidadeNova,
        pacienteFallback,
      });

    const usuarioNome =
      request.usuario?.nome ||
      "Usuário não identificado";

    await registrarAuditoria({
      request,

      acao:
        operacao.acao,

      modulo:
        obterModulo(
          operacao.tipo,
        ),

      entidade:
        obterNomeEntidade(
          operacao.tipo,
        ),

      entidadeId,

      descricao:
        criarDescricao({
          tipo:
            operacao.tipo,

          acao:
            operacao.acao,

          usuarioNome,

          pacienteNome,
        }),

      dadosAnteriores:
        operacao.acao ===
        "CRIAR"
          ? null
          : dadosAnteriores,

      dadosNovos:
        operacao.acao ===
        "EXCLUIR"
          ? null
          : dadosNovos,
    });
  } catch (error) {
    console.error(
      "Erro ao registrar auditoria clínica:",
      error,
    );
  }
}