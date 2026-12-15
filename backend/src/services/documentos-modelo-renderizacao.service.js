// Renderização única de modelo de documento (varredura 13, parte 1).
//
// Causa raiz dos defeitos de prévia/emissão: existiam dois motores —
// a prévia preenchia o HTML do modelo selecionado (com placeholder
// no lugar do conteúdo estruturado da Odontologia) e a emissão
// estruturada montava HTML por código, ignorando o modelo. Prévia,
// conteúdo emitido e PDF divergiam, e modelo editado não refletia.
//
// Contrato único a partir daqui: o documento emitido é o
// `conteudoHtml` do modelo SELECIONADO com as variáveis automáticas
// e os campos estruturados compostos de forma canônica (a mesma
// composição na prévia do frontend, em documentos-unificados.ts).
// Modelo clínico sem o marcador estruturado do tipo (ex.:
// receituário antigo com texto genérico de declaração) é erro
// claro — nunca cai em texto genérico silencioso nem em outro
// modelo. Variável essencial sem valor (nome da clínica,
// profissional, registro) bloqueia a emissão nomeando o que falta.

import { montarRegistroProfissional } from "../utils/registro-profissional.js";
import {
  NOME_SISTEMA_GENERICO,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";

export const MARCADOR_POR_TIPO_CLINICO = Object.freeze({
  RECEITA: "receituario.prescricao",
  FORMULA: "formula.composicao",
  EXAME_CIRURGIA: "solicitacao.itens",
  ATESTADO: "atestado.texto",
});

const ROTULOS_TIPO_CLINICO = {
  RECEITA: "receita",
  FORMULA: "fórmula",
  EXAME_CIRURGIA: "solicitação de exames",
  ATESTADO: "atestado",
};

const CODIGOS_TIPO_CLINICO = {
  RECEITUARIO_ODONTOLOGICO: "RECEITA",
  RECEITUARIO_HARMONIZACAO: "RECEITA",
  FORMULA_ODONTOLOGICA: "FORMULA",
  FORMULA_HARMONIZACAO: "FORMULA",
  SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS: "EXAME_CIRURGIA",
  SOLICITACAO_EXAMES_CIRURGIAS_HARMONIZACAO: "EXAME_CIRURGIA",
  SOLICITACAO_EXAMES_HARMONIZACAO: "EXAME_CIRURGIA",
  ATESTADO_ODONTOLOGICO: "ATESTADO",
  ATESTADO_HARMONIZACAO: "ATESTADO",
};

export function tipoClinicoDoModeloDocumento(modelo) {
  if (!modelo) return null;
  const codigo = String(modelo.tipoDocumento?.codigo || "")
    .trim()
    .toUpperCase();
  if (codigo && CODIGOS_TIPO_CLINICO[codigo]) {
    return CODIGOS_TIPO_CLINICO[codigo];
  }
  const marcadores = new Set(extrairMarcadoresModelo(modelo.conteudoHtml));
  const parametros = new Set(
    Array.isArray(modelo.parametros) ? modelo.parametros : [],
  );
  for (const [tipo, marcador] of Object.entries(MARCADOR_POR_TIPO_CLINICO)) {
    if (marcadores.has(marcador) || parametros.has(marcador)) return tipo;
  }
  // Categoria clínica sem marcador: continua clínica (modelo antigo
  // com texto genérico) — a validação abaixo aponta o erro em vez
  // de emitir declaração no lugar da receita/atestado/exames.
  const categoria = String(modelo.tipoDocumento?.categoriaDocumento || "")
    .trim()
    .toLowerCase();
  if (categoria === "receita") return "RECEITA";
  if (categoria === "atestado") return "ATESTADO";
  if (categoria === "exame") return "EXAME_CIRURGIA";
  return null;
}

export function extrairMarcadoresModelo(conteudoHtml) {
  const encontrados = String(conteudoHtml || "").match(
    /\{\{([a-zA-Z0-9_.-]+)\}\}/g,
  );
  if (!encontrados) return [];
  return [
    ...new Set(encontrados.map((marcador) => marcador.slice(2, -2))),
  ].sort();
}

function criarErroModelo(mensagem, codigo) {
  const erro = new Error(mensagem);
  erro.status = 422;
  erro.statusCode = 422;
  erro.codigo = codigo;
  return erro;
}

// Modelo clínico precisa carregar o campo estruturado do tipo no
// próprio HTML. Sem ele, o conteúdo digitado no editor não teria
// onde entrar e a prévia mostraria texto de outro documento.
export function validarConteudoModeloClinico(modelo, tipoClinico = null) {
  const tipo = tipoClinico || tipoClinicoDoModeloDocumento(modelo);
  if (!tipo) return null;
  const marcador = MARCADOR_POR_TIPO_CLINICO[tipo];
  const conteudo = String(modelo?.conteudoHtml || "");
  if (!conteudo.trim()) {
    throw criarErroModelo(
      `O modelo "${modelo?.nome || "selecionado"}" está sem conteúdo. Edite o modelo em Modelos de Documentos antes de emitir.`,
      "MODELO_SEM_CONTEUDO",
    );
  }
  // Fórmula tem categoria Receita: aceita o marcador dela.
  const marcadoresAceitos =
    tipo === "RECEITA"
      ? [marcador, MARCADOR_POR_TIPO_CLINICO.FORMULA]
      : [marcador];
  if (!marcadoresAceitos.some((item) => conteudo.includes(`{{${item}}}`))) {
    throw criarErroModelo(
      `O modelo "${modelo?.nome || "selecionado"}" é de ${ROTULOS_TIPO_CLINICO[tipo]}, mas o conteúdo dele não tem o campo {{${marcador}}} onde o texto do editor entra. Edite o modelo em Modelos de Documentos e insira {{${marcador}}} no corpo, ou selecione o modelo padrão de ${ROTULOS_TIPO_CLINICO[tipo]}. Nada foi emitido com texto de outro documento.`,
      "MODELO_CLINICO_SEM_CAMPO_ESTRUTURADO",
    );
  }
  return tipo;
}

function texto(valor, padrao = "Não informado") {
  const resultado = String(valor ?? "").trim();
  return resultado || padrao;
}

function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/\r?\n/g, "<br>");
}

export function sanitizarHtmlDocumento(html) {
  return String(html ?? "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/(href|src)\s*=\s*["']javascript:[^"']*["']/gi, '$1="#"');
}

function formatarData(data) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(data);
}

function formatarDataExtenso(data, cidade = null) {
  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(data);
  return cidade ? `${cidade}, ${dataFormatada}` : dataFormatada;
}

function calcularIdade(dataNascimento) {
  if (!dataNascimento) return "Não informado";
  const nascimento = new Date(dataNascimento);
  if (Number.isNaN(nascimento.getTime())) return "Não informado";
  const hoje = new Date();
  let idade = hoje.getFullYear() - nascimento.getFullYear();
  const aniversarioPendente =
    hoje.getMonth() < nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() &&
      hoje.getDate() < nascimento.getDate());
  if (aniversarioPendente) idade -= 1;
  return `${Math.max(idade, 0)} anos`;
}

function montarEndereco(paciente) {
  const ruaNumero = [paciente?.rua, paciente?.numero]
    .filter(Boolean)
    .join(", ");
  return (
    [
      ruaNumero,
      paciente?.bairro,
      paciente?.cidade,
      paciente?.estado,
      paciente?.cep,
      paciente?.complemento,
    ]
      .filter(Boolean)
      .join(" - ") || "Não informado"
  );
}

export function identidadeClinicaExibicaoDocumento(identidade) {
  const resolvida =
    identidade && typeof identidade === "object"
      ? identidade
      : resolverIdentidadeClinica({
          configuracaoClinica: { nomeSistema: identidade },
        });
  return {
    nome: resolvida.nome,
    cnpj: resolvida.cnpj || "",
    endereco:
      resolvida.endereco ||
      [resolvida.cidade, resolvida.estado].filter(Boolean).join(" - "),
    telefone: resolvida.telefone || "",
    cidade: resolvida.cidade || "",
    estado: resolvida.estado || "",
    subtituloArea: resolvida.subtituloArea || "",
    linhaContato: resolvida.linhaContato || "",
    enderecoCompleto: resolvida.enderecoCompleto || "",
  };
}

// Variáveis automáticas: as MESMAS na prévia, na emissão por modelo
// e na emissão estruturada. Campo adicional nunca sobrescreve
// automática (rascunho antigo com "clinica.nome" vazio apagava a
// clínica da declaração: "compareceu à nesta data").
export function construirValoresAutomaticosDocumento({
  paciente,
  profissional,
  codigo,
  data,
  nomeClinica,
  identidadeClinica = null,
}) {
  const clinica = identidadeClinicaExibicaoDocumento(
    identidadeClinica || nomeClinica,
  );
  return {
    "paciente.nome": texto(paciente?.nome),
    "paciente.primeiro_nome": texto(paciente?.nome).split(/\s+/)[0],
    "paciente.cpf": texto(paciente?.cpf),
    "paciente.rg": texto(paciente?.rg),
    "paciente.data_nascimento": paciente?.dataNascimento
      ? formatarData(new Date(paciente.dataNascimento))
      : "Não informado",
    "paciente.idade": calcularIdade(paciente?.dataNascimento),
    "paciente.telefone": texto(paciente?.telefone),
    "paciente.whatsapp": texto(paciente?.whatsapp),
    "paciente.email": texto(paciente?.email),
    "paciente.endereco": montarEndereco(paciente),
    "paciente.cidade": texto(paciente?.cidade),
    "paciente.estado": texto(paciente?.estado),
    "profissional.nome": texto(profissional?.nome),
    "profissional.email": texto(profissional?.email),
    "profissional.conselho": texto(profissional?.conselhoProfissional, ""),
    "profissional.numero_registro": texto(
      profissional?.numeroRegistroProfissional,
      "",
    ),
    "profissional.uf_registro": texto(
      profissional?.ufRegistroProfissional,
      "",
    ),
    "profissional.especialidade": texto(
      profissional?.especialidadeProfissional,
      "",
    ),
    "profissional.registro": montarRegistroProfissional(profissional),
    "profissional.cro": montarRegistroProfissional(profissional),
    "clinica.nome": clinica.nome,
    "clinica.cnpj": clinica.cnpj,
    "clinica.endereco": clinica.endereco,
    "clinica.telefone": clinica.telefone,
    "clinica.cidade": clinica.cidade,
    "clinica.estado": clinica.estado,
    "clinica.subtitulo": clinica.subtituloArea,
    "clinica.linha_contato": clinica.linhaContato,
    "clinica.endereco_completo": clinica.enderecoCompleto,
    "documento.data": formatarData(data),
    "documento.data_extenso": formatarDataExtenso(
      data,
      clinica.cidade || null,
    ),
    "documento.codigo": codigo,
    "assinatura.paciente": "________________________________________",
    "assinatura.profissional": "________________________________________",
  };
}

export const VARIAVEIS_AUTOMATICAS_DOCUMENTO = Object.freeze(
  Object.keys(
    construirValoresAutomaticosDocumento({
      paciente: {},
      profissional: null,
      codigo: "",
      data: new Date(0),
      nomeClinica: "",
    }),
  ),
);

const ROTULOS_VARIAVEL = {
  "clinica.nome": "nome da clínica (cadastre no painel do dono)",
  "profissional.nome": "profissional responsável",
  "profissional.registro": "conselho e número de registro do profissional",
  "profissional.cro": "conselho e número de registro do profissional",
  "paciente.nome": "nome do paciente",
};

// Variáveis do modelo que não resolvem: marcador sem valor
// automático nem campo preenchido, ou variável essencial vazia /
// genérica. Linha de contato, subtítulo e especialidade vazios são
// omissão de propósito (sem cadastro, o documento omite a linha).
export function variaveisNaoResolvidasDocumento({
  modelo,
  valoresAutomaticos,
  camposAdicionais = {},
}) {
  const marcadores = extrairMarcadoresModelo(modelo?.conteudoHtml);
  const parametros = Array.isArray(modelo?.parametros)
    ? modelo.parametros
    : [];
  const exigidas = [...new Set([...marcadores, ...parametros])];
  const faltantes = [];
  for (const chave of exigidas) {
    const automatico = Object.prototype.hasOwnProperty.call(
      valoresAutomaticos,
      chave,
    );
    if (!automatico) {
      // Período do atestado é opcional no editor estruturado das
      // duas áreas: vazio omite, não bloqueia (antes a tela dizia
      // opcional e o backend exigia pelo parâmetro do modelo).
      if (chave === "atestado.periodo") continue;
      if (!String(camposAdicionais[chave] ?? "").trim()) {
        faltantes.push(chave);
      }
      continue;
    }
    if (!marcadores.includes(chave)) continue;
    const valor = String(valoresAutomaticos[chave] ?? "").trim();
    if (chave === "clinica.nome") {
      if (!valor || valor.toLowerCase() === NOME_SISTEMA_GENERICO.toLowerCase()) {
        faltantes.push(chave);
      }
    } else if (
      ["profissional.nome", "paciente.nome"].includes(chave) &&
      (!valor || valor === "Não informado")
    ) {
      faltantes.push(chave);
    } else if (
      ["profissional.registro", "profissional.cro"].includes(chave) &&
      !valor
    ) {
      faltantes.push(chave);
    }
  }
  return faltantes;
}

export function rotuloVariavelDocumento(chave) {
  return ROTULOS_VARIAVEL[chave] || chave;
}

export function normalizarCamposAdicionaisDocumento(entrada) {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return {};
  }
  const automaticas = new Set(VARIAVEIS_AUTOMATICAS_DOCUMENTO);
  return Object.fromEntries(
    Object.entries(entrada)
      .map(([chave, valor]) => [
        String(chave).trim(),
        String(valor ?? "").trim(),
      ])
      // Automática nunca entra como campo adicional: valor velho de
      // rascunho não pode apagar clínica/profissional resolvidos.
      .filter(([chave]) => chave && !automaticas.has(chave)),
  );
}

function rotuloParametroComplemento(chave) {
  return chave
    .replace(/\./g, " — ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

// Renderiza o modelo selecionado. Campo preenchido que o modelo não
// traz como marcador entra ao final identificado — igual na prévia
// e no PDF, nada digitado some em silêncio.
export function renderizarModeloDocumento({
  modelo,
  valoresAutomaticos,
  camposAdicionais = {},
}) {
  const adicionais = normalizarCamposAdicionaisDocumento(camposAdicionais);
  const valores = { ...adicionais, ...valoresAutomaticos };
  const preenchido = sanitizarHtmlDocumento(modelo?.conteudoHtml).replace(
    /\{\{([a-zA-Z0-9_.-]+)\}\}/g,
    (marcador, chave) => {
      if (Object.prototype.hasOwnProperty.call(valores, chave)) {
        return escaparHtml(valores[chave]);
      }
      // Opcional vazio (período do atestado) some do documento;
      // nunca sai marcador {{...}} impresso no PDF.
      return chave === "atestado.periodo" ? "" : marcador;
    },
  );
  const naoExibidos = Object.entries(adicionais).filter(
    ([chave, valor]) =>
      valor.trim() &&
      !String(modelo?.conteudoHtml || "").includes(`{{${chave}}}`),
  );
  const complemento = naoExibidos.length
    ? `<hr><p><strong>Texto informado:</strong></p>${naoExibidos
        .map(
          ([chave, valor]) =>
            `<p><strong>${escaparHtml(rotuloParametroComplemento(chave))}:</strong> ${escaparHtml(valor)}</p>`,
        )
        .join("")}`
    : "";
  return preenchido + complemento;
}

// --- Composição canônica dos campos estruturados ---
// Mesma composição no frontend (documentos-unificados.ts): a prévia
// mostra exatamente o texto que a emissão grava no modelo.

function linhaDetalhes(partes) {
  return partes.filter(Boolean).join(" • ");
}

export function comporTextoReceitaEstruturada(itens, observacoesGerais) {
  const blocos = (itens || [])
    .filter((item) => texto(item?.nome, "") || texto(item?.posologia, ""))
    .map((item, indice) => {
      const linhas = [`${indice + 1}. ${texto(item.nome, "")}`];
      const detalhes = linhaDetalhes([
        texto(item.nomeComercial, "")
          ? `Nome comercial: ${texto(item.nomeComercial, "")}`
          : "",
        texto(item.principioAtivo, "")
          ? `Princípio ativo: ${texto(item.principioAtivo, "")}`
          : "",
        texto(item.concentracao, "")
          ? `Concentração: ${texto(item.concentracao, "")}`
          : "",
        texto(item.formaFarmaceutica, "")
          ? `Forma: ${texto(item.formaFarmaceutica, "")}`
          : "",
        texto(item.apresentacao, "")
          ? `Apresentação: ${texto(item.apresentacao, "")}`
          : "",
        texto(item.fabricante, "")
          ? `Fabricante: ${texto(item.fabricante, "")}`
          : "",
      ]);
      if (detalhes) linhas.push(detalhes);
      const quantidade = [texto(item.quantidade, ""), texto(item.unidade, "")]
        .filter(Boolean)
        .join(" ");
      const tratamento = linhaDetalhes([
        texto(item.viaAdministracao, "")
          ? `Via: ${texto(item.viaAdministracao, "")}`
          : "",
        texto(item.frequencia, "")
          ? `Frequência: ${texto(item.frequencia, "")}`
          : "",
        texto(item.duracao, "") ? `Duração: ${texto(item.duracao, "")}` : "",
        quantidade ? `Quantidade: ${quantidade}` : "",
      ]);
      if (tratamento) linhas.push(tratamento);
      if (texto(item.posologia, "")) linhas.push(texto(item.posologia, ""));
      if (texto(item.instrucoes, "")) {
        linhas.push(`Orientações: ${texto(item.instrucoes, "")}`);
      }
      if (texto(item.observacoes, "")) {
        linhas.push(`Observações: ${texto(item.observacoes, "")}`);
      }
      return linhas.join("\n");
    });
  if (texto(observacoesGerais, "")) {
    blocos.push(`Observações gerais: ${texto(observacoesGerais, "")}`);
  }
  return blocos.join("\n\n");
}

export function comporTextoExamesEstruturado(itens, orientacoes, observacoes) {
  const linhas = (itens || [])
    .filter((item) => texto(item?.nome, ""))
    .map((item, indice) => {
      const tipo = item.tipo === "CIRURGIA" ? "Procedimento cirúrgico" : "Exame";
      const partes = [`${indice + 1}. ${tipo}: ${texto(item.nome, "")}`];
      if (texto(item.instrucoes, "")) {
        partes.push(`Instruções: ${texto(item.instrucoes, "")}`);
      }
      if (texto(item.observacoes, "")) {
        partes.push(`Observações: ${texto(item.observacoes, "")}`);
      }
      return partes.join(" — ");
    });
  if (texto(orientacoes, "")) {
    linhas.push(`Orientações gerais: ${texto(orientacoes, "")}`);
  }
  if (texto(observacoes, "")) {
    linhas.push(`Observações gerais: ${texto(observacoes, "")}`);
  }
  return linhas.join("\n");
}

export function comporTextoFormulaEstruturada({
  nome,
  composicao,
  modoUso,
  observacoes,
}) {
  const linhas = [];
  if (texto(nome, "")) linhas.push(texto(nome, ""));
  if (texto(composicao, "")) linhas.push(texto(composicao, ""));
  if (texto(modoUso, "")) linhas.push(`Modo de usar: ${texto(modoUso, "")}`);
  if (texto(observacoes, "")) {
    linhas.push(`Observações: ${texto(observacoes, "")}`);
  }
  return linhas.join("\n\n");
}

// Campos do modelo a partir da prescrição estruturada persistida
// (rascunho legado inclusive): a emissão deriva do registro
// estruturado, nunca de texto livre mandado pela tela.
export function camposEstruturadosDaPrescricao(prescricao) {
  const itens = [...(prescricao?.itens || [])].sort(
    (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0),
  );
  if (prescricao?.tipo === "RECEITA") {
    return {
      "receituario.prescricao": comporTextoReceitaEstruturada(
        itens,
        prescricao.observacoes,
      ),
    };
  }
  if (prescricao?.tipo === "FORMULA") {
    const item = itens.find((atual) => atual.tipo === "FORMULA") ?? itens[0];
    return {
      "formula.composicao": comporTextoFormulaEstruturada({
        nome: item?.nome,
        composicao: prescricao.conteudoLivre,
        modoUso: item?.instrucoes,
        observacoes: prescricao.observacoes || item?.observacoes,
      }),
    };
  }
  if (prescricao?.tipo === "EXAME_CIRURGIA") {
    return {
      "solicitacao.itens": comporTextoExamesEstruturado(
        itens,
        prescricao.conteudoLivre,
        prescricao.observacoes,
      ),
    };
  }
  if (prescricao?.tipo === "ATESTADO") {
    const item = itens.find((atual) => atual.tipo === "ATESTADO") ?? itens[0];
    const observacoes =
      texto(prescricao.observacoes, "") || texto(item?.observacoes, "");
    return {
      "atestado.finalidade": texto(item?.nome, ""),
      "atestado.periodo": texto(item?.instrucoes, ""),
      "atestado.texto": [
        texto(prescricao.conteudoLivre, ""),
        observacoes ? `Observações: ${observacoes}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
  }
  return {};
}
