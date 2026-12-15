// Seed sob demanda da estrutura de documentos do Recibo de Pagamento.
// Garante que toda clínica (nova ou já provisionada) tenha o tipo
// RECIBO_PAGAMENTO e o modelo padrão do recibo nas áreas pedidas, sem os
// quais a preparação do documento do recibo (e o PDF dele) falha com
// 422 TIPO_RECIBO_NAO_CONFIGURADO.
//
// Equivalente ao seed do receituário (seed-documentos-prescritor.js):
// chamado sob demanda na preparação do documento do recibo — cobrindo
// clínicas existentes sem passo manual — e no provisionamento de
// clínicas novas.
//
// Idempotente: só cria o que falta e nunca duplica. Um registro do tipo
// ou do modelo padrão que exista inativo/excluído é reativado, porque
// sem ele o recibo não gera documento; o conteúdo de um modelo
// existente nunca é alterado.

export const CODIGO_TIPO_RECIBO = "RECIBO_PAGAMENTO";
export const NOME_MODELO_RECIBO = "Recibo de Pagamento Padrão";

const AREAS_RECIBO = ["HARMONIZACAO", "ODONTOLOGIA"];

const DADOS_TIPO_RECIBO = {
  // Tipo do recibo é das duas áreas (null = Ambas); o modelo de
  // recibo, esse sim, é um por área.
  areaSistema: null,

  nome:
    "Recibo de Pagamento",

  codigo:
    "RECIBO_PAGAMENTO",

  categoriaDocumento:
    "Financeiro",

  aplicacao:
    "Prontuário",

  exigeAssinatura:
    true,

  assinaturaPaciente:
    false,

  assinaturaProfissional:
    true,

  obrigatorioNoProntuario:
    false,

  permiteMultiplosArquivos:
    false,

  possuiValidade:
    false,

  validadePadraoDias:
    null,

  formatosPermitidos:
    "PDF",

  descricao:
    "Recibo de pagamento emitido para o paciente, vinculado ao prontuário e assinado pelo profissional responsável. Não é NFS-e.",

  ativo:
    true,
};

const DESCRICAO_MODELO_RECIBO = "Modelo padrão do recibo de pagamento. O documento do recibo é montado pelo sistema a partir dos dados do pagamento; este modelo registra a estrutura padrão do tipo documental.";

const CONTEUDO_HTML_MODELO_RECIBO = `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #292724; font-size: 14px; line-height: 1.6;">
    <div style="padding-bottom: 14px; border-bottom: 1px solid #d5c39a;">
      <p style="margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.16em; color: #9a8355;">
        {{clinica.nome}}
      </p>

      <h1 style="margin: 0; font-size: 26px;">
        RECIBO
      </h1>

      <p style="margin: 6px 0 0; font-size: 11px; color: #71695f;">
        {{recibo.numero}}
      </p>
    </div>

    <p style="margin: 26px 0 14px;">
      Recebemos de <strong>{{paciente.nome}}</strong>, CPF {{paciente.cpf}},
      a importância de <strong>{{recibo.valor}}</strong>
      ({{recibo.valor_extenso}}).
    </p>

    <p style="margin: 0 0 14px;">
      Referente a: <strong>{{recibo.referente_a}}</strong>.
    </p>

    <p style="margin: 0 0 14px;">
      Forma de pagamento: {{recibo.forma_pagamento}}<br />
      Data do pagamento: {{recibo.data_pagamento}}
    </p>

    <p style="margin: 42px 0 0; text-align: right;">
      {{documento.data_extenso}}
    </p>

    <div style="margin: 64px auto 0; max-width: 320px; text-align: center;">
      <div style="border-top: 1px solid #5e5851; padding-top: 8px;">
        <strong>{{profissional.nome}}</strong>
      </div>

      <p style="margin: 3px 0 0; font-size: 11px; color: #6f685f;">
        {{profissional.registro}}
      </p>
    </div>

    <div style="margin-top: 70px; padding-top: 10px; border-top: 1px solid #e5dfd5; font-size: 9px; color: #8b8378; text-align: center;">
      Emitido por {{clinica.nome}} • {{recibo.numero}} •
      Este documento é um recibo de pagamento e não é NFS-e.
    </div>
  </div>
`;

const PARAMETROS_MODELO_RECIBO = [
  "clinica.nome",
  "documento.data_extenso",
  "paciente.cpf",
  "paciente.nome",
  "profissional.nome",
  "profissional.registro",
  "recibo.data_pagamento",
  "recibo.forma_pagamento",
  "recibo.numero",
  "recibo.referente_a",
  "recibo.valor",
  "recibo.valor_extenso",
].sort();

const MARGENS_MODELO_RECIBO = {
  superior: 20,
  direita: 20,
  inferior: 20,
  esquerda: 20,
};

function dadosModeloRecibo(tipoDocumentoId, areaSistema) {
  return {
    areaSistema,
    nome: NOME_MODELO_RECIBO,
    descricao: DESCRICAO_MODELO_RECIBO,
    tipoDocumentoId,
    conteudoHtml: CONTEUDO_HTML_MODELO_RECIBO,
    parametros: PARAMETROS_MODELO_RECIBO,
    cabecalhoHtml: null,
    rodapeHtml: null,
    orientacao: "RETRATO",
    tamanhoPapel: "A4",
    margens: MARGENS_MODELO_RECIBO,
    exigeAssinaturaPaciente: false,
    exigeAssinaturaProfissional: true,
    ativo: true,
  };
}

function ehConflitoUnico(erro) {
  return erro?.code === "P2002";
}

async function garantirTipoRecibo(clientePrisma) {
  // Procura também pelo nome: `nome` e `codigo` são únicos, e uma
  // clínica pode ter o tipo criado manualmente sem o código (ou
  // inativo/excluído) — criar outro estouraria a unicidade.
  let tipo = await clientePrisma.tipoDocumento.findFirst({
    where: {
      OR: [
        { codigo: CODIGO_TIPO_RECIBO },
        { nome: DADOS_TIPO_RECIBO.nome },
      ],
    },
  });

  if (!tipo) {
    try {
      tipo = await clientePrisma.tipoDocumento.create({
        data: DADOS_TIPO_RECIBO,
      });
    } catch (erro) {
      // Emissão simultânea de dois recibos: o outro processo criou.
      if (!ehConflitoUnico(erro)) throw erro;
      tipo = await clientePrisma.tipoDocumento.findFirst({
        where: { codigo: CODIGO_TIPO_RECIBO },
      });
      if (!tipo) throw erro;
    }
  }

  if (
    tipo.codigo !== CODIGO_TIPO_RECIBO ||
    tipo.ativo !== true ||
    tipo.deletedAt !== null
  ) {
    tipo = await clientePrisma.tipoDocumento.update({
      where: { id: tipo.id },
      data: {
        codigo: CODIGO_TIPO_RECIBO,
        ativo: true,
        deletedAt: null,
      },
    });
  }

  return tipo;
}

async function garantirModeloRecibo(clientePrisma, tipoDocumentoId, areaSistema) {
  const modeloAtivo = await clientePrisma.modeloDocumento.findFirst({
    where: {
      // Padrão Ambas (null, varredura 12) também serve às duas áreas:
      // não duplicar um por área por cima dele.
      OR: [{ areaSistema }, { areaSistema: null }],
      tipoDocumentoId,
      ativo: true,
      deletedAt: null,
    },
    orderBy: [{ versaoAtual: "desc" }, { updatedAt: "desc" }],
  });

  if (modeloAtivo) return modeloAtivo;

  // Sem modelo ativo do tipo: pode existir o modelo padrão inativo ou
  // excluído (nome + área é único) — reativa em vez de duplicar.
  const modeloPadrao = await clientePrisma.modeloDocumento.findFirst({
    where: { nome: NOME_MODELO_RECIBO, areaSistema },
  });

  if (modeloPadrao) {
    return clientePrisma.modeloDocumento.update({
      where: { id: modeloPadrao.id },
      data: {
        tipoDocumentoId,
        ativo: true,
        deletedAt: null,
      },
    });
  }

  try {
    return await clientePrisma.$transaction(async (transaction) => {
      const criado = await transaction.modeloDocumento.create({
        data: {
          ...dadosModeloRecibo(tipoDocumentoId, areaSistema),
          versaoAtual: 1,
          criadoPorId: null,
        },
      });
      await transaction.modeloDocumentoVersao.create({
        data: {
          modeloId: criado.id,
          numero: 1,
          conteudoHtml: CONTEUDO_HTML_MODELO_RECIBO,
          parametros: PARAMETROS_MODELO_RECIBO,
          cabecalhoHtml: null,
          rodapeHtml: null,
          criadoPorId: null,
        },
      });
      return criado;
    });
  } catch (erro) {
    // Emissão simultânea na mesma área: o outro processo criou.
    if (!ehConflitoUnico(erro)) throw erro;
    const existente = await clientePrisma.modeloDocumento.findFirst({
      where: { nome: NOME_MODELO_RECIBO, areaSistema },
    });
    if (!existente) throw erro;
    return existente;
  }
}

// Garante tipo + modelo padrão do recibo no banco da clínica passada.
// Recebe um cliente Prisma (o da clínica) e as áreas a cobrir: na
// emissão sob demanda, só a área ativa da requisição (o cliente
// multi-área força a área ativa em modeloDocumento); no
// provisionamento, as duas áreas.
export async function garantirEstruturaRecibo(
  clientePrisma,
  areas = AREAS_RECIBO,
) {
  const tipo = await garantirTipoRecibo(clientePrisma);

  const modelos = {};
  for (const areaSistema of areas) {
    modelos[areaSistema] = await garantirModeloRecibo(
      clientePrisma,
      tipo.id,
      areaSistema,
    );
  }

  return { tipoId: tipo.id, tipo, modelos };
}
