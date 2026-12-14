// Seed sob demanda da estrutura de documentos do Prescritor Odontológico.
// Garante que toda clínica (nova ou já provisionada) tenha o tipo e o
// modelo do Receituário Odontológico, sem os quais a emissão de receitas
// falha com 422 TIPO_RECEITUARIO_NAO_CONFIGURADO /
// MODELO_RECEITUARIO_NAO_CONFIGURADO.
//
// Os dados são os mesmos dos scripts standalone
// `scripts/garantir-tipo-receituario-odontologico.js` e
// `scripts/garantir-modelo-receituario-odontologico.js` (que continuam
// existindo para reparo manual de um banco); este módulo é a fonte usada
// em tempo de execução (emissão e provisionamento). Se o conteúdo do
// modelo mudar, atualize os dois lugares.
//
// Idempotente: cria o que falta e corrige o escopo legado do tipo
// (código inequívoco de Odontologia); não altera conteúdo existente.

export const CODIGO_TIPO_RECEITUARIO = "RECEITUARIO_ODONTOLOGICO";
export const NOME_MODELO_RECEITUARIO = "Receituário Odontológico Padrão";

const DADOS_TIPO_RECEITUARIO = {
  areaSistema: "ODONTOLOGIA",

  nome:
    "Receituário Odontológico",

  codigo:
    "RECEITUARIO_ODONTOLOGICO",

  categoriaDocumento:
    "Receita",

  aplicacao:
    "Prontuário",

  exigeAssinatura:
    true,

  assinaturaPaciente:
    false,

  assinaturaProfissional:
    true,

  obrigatorioNoProntuario:
    true,

  permiteMultiplosArquivos:
    false,

  possuiValidade:
    false,

  validadePadraoDias:
    null,

  formatosPermitidos:
    "PDF",

  descricao:
    "Receituário clínico emitido por profissional da área odontológica e vinculado ao prontuário do paciente.",

  ativo:
    true,
};

const DESCRICAO_MODELO_RECEITUARIO = "Modelo inicial para prescrições odontológicas comuns. Não utilizar para medicamentos sujeitos a controle especial ou para formulários que exijam modelo sanitário específico.";

const CONTEUDO_HTML_MODELO_RECEITUARIO = `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; font-size: 14px; line-height: 1.55;">
    <div style="text-align: center; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1;">
      <h2 style="margin: 0 0 6px; font-size: 20px;">
        {{clinica.nome}}
      </h2>

      <p style="margin: 0;">
        {{clinica.endereco}}
      </p>

      <p style="margin: 2px 0 0;">
        Telefone: {{clinica.telefone}} | CNPJ: {{clinica.cnpj}}
      </p>
    </div>

    <h1 style="margin: 28px 0 24px; text-align: center; font-size: 22px; letter-spacing: 0.04em;">
      RECEITUÁRIO ODONTOLÓGICO
    </h1>

    <div style="padding: 14px 16px; border: 1px solid #cbd5e1; border-radius: 6px;">
      <p style="margin: 0 0 6px;">
        <strong>Paciente:</strong>
        {{paciente.nome}}
      </p>

      <p style="margin: 0;">
        <strong>CPF:</strong>
        {{paciente.cpf}}
      </p>
    </div>

    <div style="min-height: 330px; margin-top: 26px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">
      {{receituario.prescricao}}
    </div>

    <p style="margin: 26px 0 0; text-align: right;">
      {{documento.data_extenso}}
    </p>

    <div style="margin: 52px auto 0; max-width: 430px; text-align: center;">
      <div style="margin-bottom: 8px;">
        {{assinatura.profissional}}
      </div>

      <p style="margin: 0;">
        <strong>{{profissional.nome}}</strong>
      </p>

      <p style="margin: 3px 0 0;">
        {{profissional.especialidade}}
      </p>

      <p style="margin: 3px 0 0;">
        {{profissional.registro}}
      </p>
    </div>

    <div style="margin-top: 42px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
      Documento: {{documento.codigo}}
    </div>
  </div>
`;

const PARAMETROS_MODELO_RECEITUARIO = [
  "assinatura.profissional",
  "clinica.cnpj",
  "clinica.endereco",
  "clinica.nome",
  "clinica.telefone",
  "documento.codigo",
  "documento.data_extenso",
  "paciente.cpf",
  "paciente.nome",
  "profissional.especialidade",
  "profissional.nome",
  "profissional.registro",
  "receituario.prescricao",
].sort();

const MARGENS_MODELO_RECEITUARIO = {
  superior: 20,
  direita: 20,
  inferior: 20,
  esquerda: 20,
};

function dadosModeloReceituario(tipoDocumentoId) {
  return {
    areaSistema: "ODONTOLOGIA",
    nome: NOME_MODELO_RECEITUARIO,
    descricao: DESCRICAO_MODELO_RECEITUARIO,
    tipoDocumentoId,
    conteudoHtml: CONTEUDO_HTML_MODELO_RECEITUARIO,
    parametros: PARAMETROS_MODELO_RECEITUARIO,
    cabecalhoHtml: null,
    rodapeHtml: null,
    orientacao: "RETRATO",
    tamanhoPapel: "A4",
    margens: MARGENS_MODELO_RECEITUARIO,
    exigeAssinaturaPaciente: false,
    exigeAssinaturaProfissional: true,
    ativo: true,
  };
}

// Garante tipo + modelo do receituário no banco da clínica passada.
// Recebe um cliente Prisma (o da clínica). Não altera registros
// existentes: se o tipo ou o modelo já existe (mesmo que divergente),
// mantém como está — a correção de divergência continua sendo papel
// dos scripts standalone.
export async function garantirEstruturaReceituario(clientePrisma) {
  let tipo = await clientePrisma.tipoDocumento.findFirst({
    where: { codigo: CODIGO_TIPO_RECEITUARIO, deletedAt: null },
  });

  if (!tipo) {
    tipo = await clientePrisma.tipoDocumento.create({
      data: DADOS_TIPO_RECEITUARIO,
    });
  } else if (tipo.areaSistema !== "ODONTOLOGIA") {
    // Legado Ambas/errado: o código prova a área (varredura 5) —
    // Receituário Odontológico não aparece na Harmonização.
    tipo = await clientePrisma.tipoDocumento.update({
      where: { id: tipo.id },
      data: { areaSistema: "ODONTOLOGIA" },
    });
  }

  const modelo = await clientePrisma.modeloDocumento.findFirst({
    where: {
      areaSistema: "ODONTOLOGIA",
      tipoDocumentoId: tipo.id,
      ativo: true,
      deletedAt: null,
    },
    orderBy: [{ versaoAtual: "desc" }, { updatedAt: "desc" }],
  });

  if (!modelo) {
    await clientePrisma.$transaction(async (transaction) => {
      const criado = await transaction.modeloDocumento.create({
        data: { ...dadosModeloReceituario(tipo.id), versaoAtual: 1, criadoPorId: null },
      });
      await transaction.modeloDocumentoVersao.create({
        data: {
          modeloId: criado.id,
          numero: 1,
          conteudoHtml: CONTEUDO_HTML_MODELO_RECEITUARIO,
          parametros: PARAMETROS_MODELO_RECEITUARIO,
          cabecalhoHtml: null,
          rodapeHtml: null,
          criadoPorId: null,
        },
      });
    });
  }

  return { tipoId: tipo.id };
}
