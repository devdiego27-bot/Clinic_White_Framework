// Seed sob demanda dos modelos padrão de documentos das DUAS áreas
// (varredura 12): atestado, receituário, solicitação de exames, termo
// de consentimento e declaração de comparecimento em Odontologia e
// Harmonização, fórmula só na Odontologia e recibo (seed próprio,
// incluído em garantirModelosPadraoArea/garantirEstruturasDocumentosClinica).
// Textos de receituário/exames/consentimento/declaração seguem os
// modelos padrão aprovados (modelos-padrao-documentos.md), adaptados
// à casca padrão (cabeçalho da clínica, paciente, assinatura).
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

import { garantirEstruturaRecibo } from "./seed-documentos-recibo.js";
import { garantirCatalogoMedicamentos } from "./seed-catalogo-medicamentos.js";
import {
  extrairMarcadoresModelo,
  tipoClinicoDoModeloDocumento,
  MARCADOR_POR_TIPO_CLINICO,
} from "./documentos-modelo-renderizacao.service.js";

export const CODIGO_TIPO_RECEITUARIO = "RECEITUARIO_ODONTOLOGICO";
export const NOME_MODELO_RECEITUARIO = "Receituário Odontológico Padrão";
export const CODIGO_TIPO_ATESTADO_ODONTOLOGICO = "ATESTADO_ODONTOLOGICO";
export const CODIGO_TIPO_ATESTADO_HARMONIZACAO = "ATESTADO_HARMONIZACAO";
export const CODIGO_TIPO_RECEITUARIO_HARMONIZACAO = "RECEITUARIO_HARMONIZACAO";
export const CODIGO_TIPO_EXAMES_HARMONIZACAO = "SOLICITACAO_EXAMES_HARMONIZACAO";
export const CODIGO_TIPO_CONSENTIMENTO_ODONTOLOGICO = "TERMO_CONSENTIMENTO_ODONTOLOGICO";
export const CODIGO_TIPO_CONSENTIMENTO_HARMONIZACAO = "TERMO_CONSENTIMENTO_HARMONIZACAO";
export const CODIGO_TIPO_DECLARACAO_ODONTOLOGICA = "DECLARACAO_COMPARECIMENTO_ODONTOLOGICA";
export const CODIGO_TIPO_DECLARACAO_HARMONIZACAO = "DECLARACAO_COMPARECIMENTO_HARMONIZACAO";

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
  "assinatura.paciente",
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
  assinaturaPaciente = false,
  obrigatorioNoProntuario = true,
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
      assinaturaPaciente,
      assinaturaProfissional: true,
      obrigatorioNoProntuario,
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
      exigeAssinaturaPaciente: assinaturaPaciente,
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

const CORPO_EXAMES = `
    <p style="margin: 26px 0 0;">Solicito os exames abaixo para avaliação e planejamento do tratamento:</p>
    <div style="min-height: 240px; margin-top: 12px; padding: 18px 4px; white-space: pre-line; font-size: 15px;">{{solicitacao.itens}}</div>`;

// Base genérica de propósito: riscos/cuidados específicos de cada
// procedimento entram como modelo próprio da clínica a partir desta
// base, revisado pelo profissional responsável.
const CORPO_CONSENTIMENTO = `
    <div style="margin-top: 26px; font-size: 15px;">
      <p>Eu, <strong>{{paciente.nome}}</strong>, inscrito(a) no CPF {{paciente.cpf}}, declaro que fui informado(a), em linguagem clara, sobre o procedimento <strong>{{consentimento.procedimento}}</strong>, seus objetivos, benefícios esperados, riscos e possíveis complicações, alternativas de tratamento e cuidados necessários antes e depois do procedimento.</p>
      <p>Declaro ainda que tive oportunidade de fazer perguntas, que todas foram respondidas e que compreendi as orientações recebidas, incluindo a necessidade de seguir as recomendações pós-procedimento e de comunicar à clínica qualquer sintoma incomum.</p>
      <p>Estando de acordo, autorizo a realização do procedimento por <strong>{{profissional.nome}}</strong> ({{profissional.registro}}), na <strong>{{clinica.nome}}</strong>.</p>
      <div style="margin: 52px auto 0; max-width: 430px; text-align: center;">
        <div style="margin-bottom: 8px;">{{assinatura.paciente}}</div>
        <p style="margin: 0;"><strong>{{paciente.nome}}</strong></p>
        <p style="margin: 3px 0 0;">Paciente ou responsável legal</p>
      </div>
    </div>`;

// Comparecimento NÃO é afastamento: modelo distinto do atestado,
// nomeado como declaração para nunca carregar no lugar dele.
const CORPO_DECLARACAO_COMPARECIMENTO = `
    <div style="min-height: 180px; margin-top: 26px; padding: 18px 4px; font-size: 15px;">
      <p>Declaro, para os devidos fins, que <strong>{{paciente.nome}}</strong>, inscrito(a) no CPF {{paciente.cpf}}, compareceu à <strong>{{clinica.nome}}</strong> nesta data para atendimento com <strong>{{profissional.nome}}</strong> ({{profissional.registro}}).</p>
    </div>`;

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
    corpoHtml: CORPO_EXAMES,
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
  // Exames também na Harmonização (varredura 12): antes só existia a
  // solicitação odontológica; na Harmonização não havia como pedir exame.
  EXAME_HARMONIZACAO: definicaoDocumento({
    areaSistema: "HARMONIZACAO",
    codigo: CODIGO_TIPO_EXAMES_HARMONIZACAO,
    nomeTipo: "Solicitação de Exames de Harmonização Facial",
    categoriaDocumento: "Exame",
    nomeModelo: "Solicitação de Exames de Harmonização Facial Padrão",
    descricao: "Solicitação de exames para avaliação e planejamento do tratamento de harmonização facial.",
    titulo: "SOLICITAÇÃO DE EXAMES",
    corpoHtml: CORPO_EXAMES,
    parametrosExtra: ["solicitacao.itens"],
  }),
  CONSENTIMENTO: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: CODIGO_TIPO_CONSENTIMENTO_ODONTOLOGICO,
    nomeTipo: "Termo de Consentimento Odontológico",
    categoriaDocumento: "Termo de consentimento",
    nomeModelo: "Termo de Consentimento Odontológico Padrão",
    descricao: "Termo de consentimento livre e esclarecido (base) para procedimento odontológico. Riscos e cuidados específicos de cada procedimento devem entrar em modelo próprio revisado pelo profissional responsável.",
    titulo: "TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO",
    corpoHtml: CORPO_CONSENTIMENTO,
    parametrosExtra: ["consentimento.procedimento"],
    assinaturaPaciente: true,
  }),
  CONSENTIMENTO_HARMONIZACAO: definicaoDocumento({
    areaSistema: "HARMONIZACAO",
    codigo: CODIGO_TIPO_CONSENTIMENTO_HARMONIZACAO,
    nomeTipo: "Termo de Consentimento de Harmonização Facial",
    categoriaDocumento: "Termo de consentimento",
    nomeModelo: "Termo de Consentimento de Harmonização Facial Padrão",
    descricao: "Termo de consentimento livre e esclarecido (base) para procedimento de harmonização facial. Riscos e cuidados específicos de cada procedimento devem entrar em modelo próprio revisado pelo profissional responsável.",
    titulo: "TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO",
    corpoHtml: CORPO_CONSENTIMENTO,
    parametrosExtra: ["consentimento.procedimento"],
    assinaturaPaciente: true,
  }),
  DECLARACAO_COMPARECIMENTO: definicaoDocumento({
    areaSistema: "ODONTOLOGIA",
    codigo: CODIGO_TIPO_DECLARACAO_ODONTOLOGICA,
    nomeTipo: "Declaração de Comparecimento Odontológica",
    categoriaDocumento: "Comprovante",
    nomeModelo: "Declaração de Comparecimento Odontológica Padrão",
    descricao: "Declaração de comparecimento ao atendimento odontológico. Não é atestado de afastamento.",
    titulo: "DECLARAÇÃO DE COMPARECIMENTO",
    corpoHtml: CORPO_DECLARACAO_COMPARECIMENTO,
    obrigatorioNoProntuario: false,
  }),
  DECLARACAO_COMPARECIMENTO_HARMONIZACAO: definicaoDocumento({
    areaSistema: "HARMONIZACAO",
    codigo: CODIGO_TIPO_DECLARACAO_HARMONIZACAO,
    nomeTipo: "Declaração de Comparecimento de Harmonização Facial",
    categoriaDocumento: "Comprovante",
    nomeModelo: "Declaração de Comparecimento de Harmonização Facial Padrão",
    descricao: "Declaração de comparecimento ao atendimento de harmonização facial. Não é atestado de afastamento.",
    titulo: "DECLARAÇÃO DE COMPARECIMENTO",
    corpoHtml: CORPO_DECLARACAO_COMPARECIMENTO,
    obrigatorioNoProntuario: false,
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

// Modelo padrão é identificado pelo código do tipo + nome padrão
// (varredura 12): clínica existente recebe o que falta sem duplicar e
// sem sobrescrever edição da clínica. Modelo customizado da clínica
// (outro nome, mesmo tipo) NÃO substitui o padrão nem é tocado — antes
// qualquer modelo ativo do tipo fazia o seed pular o padrão, e o
// padrão "sumia" da emissão. Conteúdo só é reparado no padrão antigo
// nunca editado (versão 1, sem o cabeçalho completo da varredura 9);
// padrão editado pela clínica (versão > 1) nunca é sobrescrito.
async function garantirModelo(clientePrisma, definicao, tipo) {
  const nomePadrao = definicao.dadosModelo(tipo.id).nome;
  let modelo = await clientePrisma.modeloDocumento.findFirst({
    where: { nome: nomePadrao, tipoDocumentoId: tipo.id },
    orderBy: [{ versaoAtual: "desc" }, { updatedAt: "desc" }],
  });
  if (!modelo) {
    // Padrão legado ligado a tipo duplicado/sem código: reconhece pelo
    // nome padrão para não duplicar (nome+área é único).
    modelo = await clientePrisma.modeloDocumento.findFirst({
      where: { nome: nomePadrao },
      orderBy: [{ versaoAtual: "desc" }, { updatedAt: "desc" }],
    });
  }

  if (modelo) {
    const reparos = {};
    if (modelo.tipoDocumentoId !== tipo.id) {
      reparos.tipoDocumentoId = tipo.id;
    }
    // Área errada (legado default) é reparada; Ambas (null) escolhido
    // para o padrão é respeitado — aparece nas duas áreas.
    if (modelo.areaSistema && modelo.areaSistema !== definicao.areaSistema) {
      reparos.areaSistema = definicao.areaSistema;
    }
    if (modelo.ativo === false || modelo.deletedAt) {
      reparos.ativo = true;
      reparos.deletedAt = null;
    }
    // Padrão antigo nunca editado (versão 1) sem cabeçalho completo
    // ou sem o marcador estruturado do tipo (ex.: receituário com
    // texto genérico de declaração) é reparado para o texto padrão
    // atual. Padrão editado pela clínica (versão > 1) NUNCA é
    // sobrescrito: se faltar o marcador, a emissão aponta o erro
    // claro em vez de emitir texto de outro documento (varredura 13).
    const tipoClinicoDefinicao = tipoClinicoDoModeloDocumento({
      conteudoHtml: definicao.conteudoHtml,
      parametros: definicao.parametros,
      tipoDocumento: { codigo: definicao.codigo },
    });
    const marcadorDefinicao = tipoClinicoDefinicao
      ? MARCADOR_POR_TIPO_CLINICO[tipoClinicoDefinicao]
      : null;
    const conteudoAtual = String(modelo.conteudoHtml || "");
    const ehPadraoAntigoNaoEditado =
      (modelo.versaoAtual || 1) <= 1 &&
      (!conteudoAtual.includes("{{clinica.subtitulo}}") ||
        (marcadorDefinicao &&
          !conteudoAtual.includes(`{{${marcadorDefinicao}}}`)));
    // Parâmetros são derivados do conteúdo: lista velha/incompleta é
    // reparada sem tocar no conteúdo (editado ou não).
    const marcadoresConteudo = extrairMarcadoresModelo(conteudoAtual);
    const parametrosAtuais = Array.isArray(modelo.parametros)
      ? [...modelo.parametros].sort()
      : [];
    if (
      !ehPadraoAntigoNaoEditado &&
      JSON.stringify(parametrosAtuais) !== JSON.stringify(marcadoresConteudo)
    ) {
      reparos.parametros = marcadoresConteudo;
    }
    if (!ehPadraoAntigoNaoEditado && Object.keys(reparos).length === 0) {
      return modelo;
    }
    const atualizar = async (cliente) => {
      const dados = { ...reparos };
      let proximaVersao = null;
      if (ehPadraoAntigoNaoEditado) {
        proximaVersao = (modelo.versaoAtual || 1) + 1;
        dados.conteudoHtml = definicao.conteudoHtml;
        dados.parametros = definicao.parametros;
        dados.versaoAtual = proximaVersao;
      }
      const atualizado = await cliente.modeloDocumento.update({
        where: { id: modelo.id },
        data: dados,
      });
      if (proximaVersao) {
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
      }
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

  try {
    return await (clientePrisma.$transaction
      ? clientePrisma.$transaction(criar)
      : criar(clientePrisma));
  } catch (erro) {
    // Criação simultânea (duas listagens ao mesmo tempo): o outro
    // processo criou o padrão; devolve o existente em vez de falhar.
    if (erro?.code !== "P2002") throw erro;
    const existente = await clientePrisma.modeloDocumento.findFirst({
      where: { nome: nomePadrao, tipoDocumentoId: tipo.id },
    });
    if (!existente) throw erro;
    return existente;
  }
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

// Modelos padrão completos de UMA área (varredura 12): atestado,
// receituário, exames, consentimento, declaração e recibo da área
// (+ fórmula na Odontologia). É o seed sob demanda das listagens de
// Modelos/Documentos na área ativa — falha aqui é erro visível para
// quem chama, nunca lista vazia silenciosa.
export async function garantirModelosPadraoArea(clientePrisma, areaSistema) {
  const area = areaSistema === "ODONTOLOGIA" ? "ODONTOLOGIA" : "HARMONIZACAO";
  try {
    return await garantirModelosPadraoAreaInterno(clientePrisma, area);
  } catch (erro) {
    // Falha de seed NUNCA vira lista vazia silenciosa (varredura 12):
    // log + erro visível para a tela, com a causa preservada.
    console.error("Falha ao preparar modelos padrão de documentos:", erro);
    const visivel = new Error(
      "Não foi possível preparar os modelos padrão de documentos desta área. Tente novamente; se continuar, avise o suporte.",
    );
    visivel.status = 500;
    visivel.codigo = "SEED_MODELOS_PADRAO_FALHOU";
    visivel.cause = erro;
    throw visivel;
  }
}

async function garantirModelosPadraoAreaInterno(clientePrisma, area) {
  const resultado = {};
  for (const [chave, definicao] of Object.entries(DEFINICOES_DOCUMENTOS_PRESCRITOR)) {
    if (definicao.areaSistema !== area) continue;
    resultado[chave] = await garantirEstruturaDocumentoPrescritor(
      clientePrisma,
      chave,
    );
  }
  resultado.RECIBO = await garantirEstruturaRecibo(clientePrisma, [area]);
  // Catálogo de medicamentos da área (varredura 13): clínica
  // existente recebe o padrão sob demanda, sem duplicar.
  resultado.CATALOGO_MEDICAMENTOS = await garantirCatalogoMedicamentos(
    clientePrisma,
    area,
  );
  return resultado;
}

// Todos os modelos padrão das duas áreas + recibo (provisionamento de
// clínica nova e reparo de clínica migrada, fora de contexto de área).
export async function garantirEstruturasDocumentosClinica(clientePrisma) {
  const resultado = {};
  for (const chave of Object.keys(DEFINICOES_DOCUMENTOS_PRESCRITOR)) {
    resultado[chave] = await garantirEstruturaDocumentoPrescritor(
      clientePrisma,
      chave,
    );
  }
  resultado.RECIBO = await garantirEstruturaRecibo(clientePrisma);
  // Catálogo nas duas áreas no provisionamento (clínica nova).
  resultado.CATALOGO_MEDICAMENTOS = {
    ODONTOLOGIA: await garantirCatalogoMedicamentos(
      clientePrisma,
      "ODONTOLOGIA",
    ),
    HARMONIZACAO: await garantirCatalogoMedicamentos(
      clientePrisma,
      "HARMONIZACAO",
    ),
  };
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
