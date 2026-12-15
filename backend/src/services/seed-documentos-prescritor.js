// Seed sob demanda da estrutura de documentos do Prescritor
// Odontológico e do Atestado da Harmonização (varredura 8).
//
// Causa do defeito: só o Receituário tinha tipo+modelo garantidos.
// Fórmula, Solicitação de exames/cirurgias e ATESTADO_ODONTOLOGICO
// nunca eram semeados — clínica nova/migrada (Demo) falhava na
// emissão com "Tipo de documento ATESTADO_ODONTOLOGICO não
// localizado". Idem o atestado da Harmonização, sem tipo/modelo
// padrão para emitir pelos Documentos do paciente.
//
// Idempotente: cria o que falta, reativa tipo/modelo excluído ou
// inativo e corrige o escopo legado do tipo (código prova a área);
// não altera conteúdo de modelo existente.

export const CODIGO_TIPO_RECEITUARIO = "RECEITUARIO_ODONTOLOGICO";
export const NOME_MODELO_RECEITUARIO = "Receituário Odontológico Padrão";
export const CODIGO_TIPO_ATESTADO_ODONTOLOGICO = "ATESTADO_ODONTOLOGICO";
export const CODIGO_TIPO_ATESTADO_HARMONIZACAO = "ATESTADO_HARMONIZACAO";
export const CODIGO_TIPO_RECEITUARIO_HARMONIZACAO = "RECEITUARIO_HARMONIZACAO";

const MARGENS_MODELO = {
  superior: 20,
  direita: 20,
  inferior: 20,
  esquerda: 20,
};

function conteudoModeloPadrao({ titulo, corpoHtml, parametrosExtra = [] }) {
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; font-size: 14px; line-height: 1.55;">
    <div style="text-align: center; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1;">
      <h2 style="margin: 0 0 6px; font-size: 20px;">{{clinica.nome}}</h2>
      <p style="margin: 0;">{{clinica.subtitulo}}</p>
      <p style="margin: 2px 0 0;">{{clinica.linha_contato}}</p>
    </div>
    <h1 style="margin: 28px 0 24px; text-align: center; font-size: 22px; letter-spacing: 0.04em;">${titulo}</h1>
    <div style="padding: 14px 16px; border: 1px solid #cbd5e1; border-radius: 6px;">
      <p style="margin: 0 0 6px;"><strong>Paciente:</strong> {{paciente.nome}}</p>
      <p style="margin: 0;"><strong>CPF:</strong> {{paciente.cpf}}</p>
    </div>
    ${corpoHtml}
    <p style="margin: 26px 0 0; text-align: right;">{{documento.data_extenso}}</p>
    <div style="margin: 52px auto 0; max-width: 430px; text-align: center;">
      <div style="margin-bottom: 8px;">{{assinatura.profissional}}</div>
      <p style="margin: 0;"><strong>{{profissional.nome}}</strong></p>
      <p style="margin: 3px 0 0;">{{profissional.especialidade}}</p>
      <p style="margin: 3px 0 0;">{{profissional.registro}}</p>
    </div>
    <div style="margin-top: 42px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
      Documento: {{documento.codigo}}
    </div>
  </div>
`;
}

const PARAMETROS_BASE = [
  "assinatura.profissional",
  "clinica.cnpj",
  "clinica.endereco",
  "clinica.linha_contato",
  "clinica.nome",
  "clinica.subtitulo",
  "clinica.telefone",
  "documento.codigo",
  "documento.data_extenso",
  "paciente.cpf",
  "paciente.nome",
  "profissional.especialidade",
  "profissional.nome",
  "profissional.registro",
];

function definicaoDocumento({
  areaSistema,
  codigo,
  nomeTipo,
  categoriaDocumento,
  nomeModelo,
  descricao,
  titulo,
  corpoHtml,
  parametrosExtra = [],
}) {
  const conteudoHtml = conteudoModeloPadrao({ titulo, corpoHtml });
  const parametros = [...PARAMETROS_BASE, ...parametrosExtra].sort();
  return {
    areaSistema,
    codigo,
    dadosTipo: {
      areaSistema,
      nome: nomeTipo,
      codigo,
      categoriaDocumento,
      aplicacao: "Prontuário",
      exigeAssinatura: true,
      assinaturaPaciente: false,
      assinaturaProfissional: true,
      obrigatorioNoProntuario: true,
      permiteMultiplosArquivos: false,
      possuiValidade: false,
      validadePadraoDias: null,
      formatosPermitidos: "PDF",
      descricao,
      ativo: true,
    },
    dadosModelo: (tipoDocumentoId) => ({
      areaSistema,
      nome: nomeModelo,
      descricao,
      tipoDocumentoId,
      conteudoHtml,
      parametros,
      cabecalhoHtml: null,
      rodapeHtml: null,
      orientacao: "RETRATO",
      tamanhoPapel: "A4",
      margens: MARGENS_MODELO,
      exigeAssinaturaPaciente: false,
      exigeAssinaturaProfissional: true,
      ativo: true,
    }),
    conteudoHtml,
    parametros,
  };
}

const CORPO_ATESTADO = `
    <div style="min-height: 220px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{atestado.texto}}</div>
    <p style="margin: 12px 0 0;"><strong>Finalidade:</strong> {{atestado.finalidade}}</p>
    <p style="margin: 6px 0 0;"><strong>Período/afastamento:</strong> {{atestado.periodo}}</p>`;

export const DEFINICOES_DOCUMENTOS_PRESCRITOR = Object.freeze({
  RECEITA: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: CODIGO_TIPO_RECEITUARIO,
    nomeTipo: "Receituário Odontológico",
    categoriaDocumento: "Receita",
    nomeModelo: NOME_MODELO_RECEITUARIO,
    descricao:
      "Receituário clínico emitido por profissional da área odontológica e vinculado ao prontuário do paciente. Não utilizar para medicamentos sujeitos a controle especial ou formulários sanitários específicos.",
    titulo: "RECEITUÁRIO ODONTOLÓGICO",
    corpoHtml: `
    <div style="min-height: 330px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{receituario.prescricao}}</div>`,
    parametrosExtra: ["receituario.prescricao"],
  }),
  FORMULA: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: "FORMULA_ODONTOLOGICA",
    nomeTipo: "Fórmula Odontológica",
    categoriaDocumento: "Receita",
    nomeModelo: "Fórmula Odontológica Padrão",
    descricao: "Fórmula manipulada prescrita por profissional da área odontológica.",
    titulo: "FÓRMULA ODONTOLÓGICA",
    corpoHtml: `
    <div style="min-height: 260px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{formula.composicao}}</div>`,
    parametrosExtra: ["formula.composicao"],
  }),
  EXAME_CIRURGIA: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: "SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS",
    nomeTipo: "Solicitação de Exames e Cirurgias Odontológicas",
    categoriaDocumento: "Exame",
    nomeModelo: "Solicitação de Exames e Cirurgias Odontológicas Padrão",
    descricao: "Solicitação de exames e procedimentos cirúrgicos odontológicos.",
    titulo: "SOLICITAÇÃO DE EXAMES E CIRURGIAS",
    corpoHtml: `
    <div style="min-height: 260px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{solicitacao.itens}}</div>`,
    parametrosExtra: ["solicitacao.itens"],
  }),
  ATESTADO: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: CODIGO_TIPO_ATESTADO_ODONTOLOGICO,
    nomeTipo: "Atestado Odontológico",
    categoriaDocumento: "Atestado",
    nomeModelo: "Atestado Odontológico Padrão",
    descricao: "Atestado emitido por profissional da área odontológica.",
    titulo: "ATESTADO ODONTOLÓGICO",
    corpoHtml: CORPO_ATESTADO,
    parametrosExtra: ["atestado.finalidade", "atestado.periodo", "atestado.texto"],
  }),
  // Receita da Harmonização (varredura 10): só existia receituário
  // odontológico; na Harmonização a receita ficava indisponível.
  RECEITA_HARMONIZACAO: definicaoDocumento({
    areaSistema: "HARMONIZACAO",
    codigo: CODIGO_TIPO_RECEITUARIO_HARMONIZACAO,
    nomeTipo: "Receituário de Harmonização Facial",
    categoriaDocumento: "Receita",
    nomeModelo: "Receituário de Harmonização Facial Padrão",
    descricao:
      "Receituário clínico emitido por profissional da área de harmonização facial e vinculado ao prontuário do paciente. Não utilizar para medicamentos sujeitos a controle especial ou formulários sanitários específicos.",
    titulo: "RECEITUÁRIO",
    corpoHtml: `
    <div style="min-height: 330px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{receituario.prescricao}}</div>`,
    parametrosExtra: ["receituario.prescricao"],
  }),
  ATESTADO_HARMONIZACAO: definicaoDocumento({
    areaSistema: "HARMONIZACAO",
    codigo: CODIGO_TIPO_ATESTADO_HARMONIZACAO,
    nomeTipo: "Atestado de Harmonização Facial",
    categoriaDocumento: "Atestado",
    nomeModelo: "Atestado de Harmonização Facial Padrão",
    descricao: "Atestado emitido por profissional da área de harmonização facial.",
    titulo: "ATESTADO",
    corpoHtml: CORPO_ATESTADO,
    parametrosExtra: ["atestado.finalidade", "atestado.periodo", "atestado.texto"],
  }),
});

async function garantirTipo(clientePrisma, definicao) {
  let tipo = await clientePrisma.tipoDocumento.findFirst({
    where: { codigo: definicao.codigo },
  });

  if (!tipo) {
    tipo = await clientePrisma.tipoDocumento.create({
      data: definicao.dadosTipo,
    });
  } else if (
    tipo.areaSistema !== definicao.areaSistema ||
    tipo.ativo === false ||
    tipo.deletedAt
  ) {
    // Legado Ambas/errado, inativo ou excluído: o código prova a área
    // e a emissão precisa do tipo ativo — reativa sem apagar histórico.
    tipo = await clientePrisma.tipoDocumento.update({
      where: { id: tipo.id },
      data: {
        areaSistema: definicao.areaSistema,
        ativo: true,
        deletedAt: null,
      },
    });
  }

  return tipo;
}

async function garantirModelo(clientePrisma, definicao, tipo) {
  const modelo = await clientePrisma.modeloDocumento.findFirst({
    where: {
      areaSistema: definicao.areaSistema,
      tipoDocumentoId: tipo.id,
      ativo: true,
      deletedAt: null,
    },
    orderBy: [{ versaoAtual: "desc" }, { updatedAt: "desc" }],
  });

  if (modelo) {
    // Reparo idempotente (varredura 9): modelo PADRÃO semeado antes
    // do cabeçalho completo (sem subtítulo da área/linha de contato)
    // é atualizado para o template atual, com nova versão. Modelo
    // customizado (outro nome) nunca é tocado.
    const ehPadraoAntigo =
      modelo.nome === definicao.dadosModelo(tipo.id).nome &&
      !String(modelo.conteudoHtml || "").includes("{{clinica.subtitulo}}");
    if (!ehPadraoAntigo) return modelo;
    const atualizar = async (cliente) => {
      const proximaVersao = (modelo.versaoAtual || 1) + 1;
      const atualizado = await cliente.modeloDocumento.update({
        where: { id: modelo.id },
        data: {
          conteudoHtml: definicao.conteudoHtml,
          parametros: definicao.parametros,
          versaoAtual: proximaVersao,
        },
      });
      await cliente.modeloDocumentoVersao.create({
        data: {
          modeloId: modelo.id,
          numero: proximaVersao,
          conteudoHtml: definicao.conteudoHtml,
          parametros: definicao.parametros,
          cabecalhoHtml: modelo.cabecalhoHtml || null,
          rodapeHtml: modelo.rodapeHtml || null,
          criadoPorId: null,
        },
      });
      return atualizado;
    };
    return clientePrisma.$transaction
      ? clientePrisma.$transaction(atualizar)
      : atualizar(clientePrisma);
  }

  const criar = async (cliente) => {
    const criado = await cliente.modeloDocumento.create({
      data: {
        ...definicao.dadosModelo(tipo.id),
        versaoAtual: 1,
        criadoPorId: null,
      },
    });
    await cliente.modeloDocumentoVersao.create({
      data: {
        modeloId: criado.id,
        numero: 1,
        conteudoHtml: definicao.conteudoHtml,
        parametros: definicao.parametros,
        cabecalhoHtml: null,
        rodapeHtml: null,
        criadoPorId: null,
      },
    });
    return criado;
  };

  return clientePrisma.$transaction
    ? clientePrisma.$transaction(criar)
    : criar(clientePrisma);
}

export async function garantirEstruturaDocumentoPrescritor(
  clientePrisma,
  chave,
) {
  const definicao = DEFINICOES_DOCUMENTOS_PRESCRITOR[chave];
  if (!definicao) {
    throw new Error(`Documento do prescritor sem seed definido: ${chave}`);
  }
  const tipo = await garantirTipo(clientePrisma, definicao);
  const modelo = await garantirModelo(clientePrisma, definicao, tipo);
  return { tipoId: tipo.id, modeloId: modelo?.id || null };
}

// Compatibilidade: receituário continua com a mesma garantia.
export async function garantirEstruturaReceituario(clientePrisma) {
  const { tipoId } = await garantirEstruturaDocumentoPrescritor(
    clientePrisma,
    "RECEITA",
  );
  return { tipoId };
}

// Todos os documentos do prescritor odontológico + atestado da
// Harmonização (provisionamento e reparo de clínica migrada).
export async function garantirEstruturasDocumentosClinica(clientePrisma) {
  const resultado = {};
  for (const chave of Object.keys(DEFINICOES_DOCUMENTOS_PRESCRITOR)) {
    resultado[chave] = await garantirEstruturaDocumentoPrescritor(
      clientePrisma,
      chave,
    );
  }
  return resultado;
}

export async function garantirEstruturaReceitaHarmonizacao(clientePrisma) {
  return garantirEstruturaDocumentoPrescritor(
    clientePrisma,
    "RECEITA_HARMONIZACAO",
  );
}

export async function garantirEstruturaAtestadoHarmonizacao(clientePrisma) {
  return garantirEstruturaDocumentoPrescritor(
    clientePrisma,
    "ATESTADO_HARMONIZACAO",
  );
}
