// Regras puras da tela única de Documentos do paciente (unificação
// 2026-12-15: "tudo só em Documentos do paciente, tira o Prescritor").
//
// Contrato com o backend: a listagem de modelos já vem filtrada por
// área (ModeloDocumento.areaSistema null = Ambas). O frontend NÃO
// refiltra modelo por nome/área/regex — aqui só se classifica o TIPO
// clínico pelo código do tipo ou pelos parâmetros estruturais do
// modelo, para decidir editor estruturado × editor por modelo.

export type TipoClinicoDocumento =
  | "RECEITA"
  | "FORMULA"
  | "EXAME_CIRURGIA"
  | "ATESTADO";

export interface ModeloClassificavel {
  nome?: string | null;
  conteudoHtml?: string | null;
  parametros?: string[] | null;
  tipoDocumento?: {
    codigo?: string | null;
    categoriaDocumento?: string | null;
  } | null;
}

const CODIGOS_TIPO_CLINICO: Record<string, TipoClinicoDocumento> = {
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

// Parâmetros livres dos modelos padrão: é a estrutura do modelo que
// diz o tipo clínico, nunca o nome digitado pela clínica.
const PARAMETRO_TIPO_CLINICO: Array<[string, TipoClinicoDocumento]> = [
  ["receituario.prescricao", "RECEITA"],
  ["formula.composicao", "FORMULA"],
  ["solicitacao.itens", "EXAME_CIRURGIA"],
  ["atestado.texto", "ATESTADO"],
  ["atestado.finalidade", "ATESTADO"],
  ["atestado.periodo", "ATESTADO"],
];

export function tipoClinicoDoModelo(
  modelo: ModeloClassificavel | null | undefined,
): TipoClinicoDocumento | null {
  if (!modelo) return null;
  const codigo = String(modelo.tipoDocumento?.codigo || "")
    .trim()
    .toUpperCase();
  if (codigo && CODIGOS_TIPO_CLINICO[codigo]) {
    return CODIGOS_TIPO_CLINICO[codigo];
  }
  const parametros = new Set(modelo.parametros || []);
  for (const [parametro, tipo] of PARAMETRO_TIPO_CLINICO) {
    if (parametros.has(parametro)) return tipo;
  }
  // Categoria clínica sem marcador (modelo antigo com texto
  // genérico): continua clínica para a tela apontar o erro, em vez
  // de emitir declaração no lugar da receita/atestado/exames.
  const categoria = String(modelo.tipoDocumento?.categoriaDocumento || "")
    .trim()
    .toLowerCase();
  if (categoria === "receita") return "RECEITA";
  if (categoria === "atestado") return "ATESTADO";
  if (categoria === "exame") return "EXAME_CIRURGIA";
  return null;
}

export const MARCADOR_POR_TIPO_CLINICO: Record<TipoClinicoDocumento, string> = {
  RECEITA: "receituario.prescricao",
  FORMULA: "formula.composicao",
  EXAME_CIRURGIA: "solicitacao.itens",
  ATESTADO: "atestado.texto",
};

// Erro claro do modelo clínico antigo sem o campo estruturado:
// conteúdo real do modelo ou este erro — nunca prévia genérica de
// outro documento (varredura 13). Espelha a validação do backend.
export function erroModeloClinicoSemCampo(
  modelo: ModeloClassificavel | null | undefined,
): string | null {
  const tipo = tipoClinicoDoModelo(modelo);
  if (!tipo || !modelo) return null;
  const conteudo = String(modelo.conteudoHtml || "");
  if (!conteudo.trim()) {
    return `O modelo "${modelo.nome || "selecionado"}" está sem conteúdo. Edite o modelo em Modelos de Documentos antes de emitir.`;
  }
  const marcador = MARCADOR_POR_TIPO_CLINICO[tipo];
  const aceitos =
    tipo === "RECEITA" ? [marcador, MARCADOR_POR_TIPO_CLINICO.FORMULA] : [marcador];
  if (aceitos.some((item) => conteudo.includes(`{{${item}}}`))) return null;
  return `O modelo "${modelo.nome || "selecionado"}" é de ${ROTULOS_TIPO_CLINICO[tipo].toLowerCase()}, mas o conteúdo dele não tem o campo {{${marcador}}} onde o texto do editor entra. Edite o modelo em Modelos de Documentos e insira {{${marcador}}} no corpo, ou selecione o modelo padrão. Nada será emitido com texto de outro documento.`;
}

export function extrairMarcadoresModelo(conteudoHtml: string | null | undefined): string[] {
  const encontrados = String(conteudoHtml || "").match(/\{\{([a-zA-Z0-9_.-]+)\}\}/g);
  if (!encontrados) return [];
  return [...new Set(encontrados.map((marcador) => marcador.slice(2, -2)))].sort();
}

const ROTULOS_VARIAVEL: Record<string, string> = {
  "clinica.nome": "nome da clínica (cadastre no painel do dono)",
  "profissional.nome": "profissional responsável",
  "profissional.registro": "conselho e número de registro do profissional",
  "profissional.cro": "conselho e número de registro do profissional",
  "paciente.nome": "nome do paciente",
};

export function rotuloVariavelDocumento(chave: string): string {
  return ROTULOS_VARIAVEL[chave] || chave;
}

// Variáveis do modelo que não resolvem (espelha o backend):
// marcador sem valor nem campo, ou essencial vazia/genérica.
// Período do atestado é opcional; linha de contato/subtítulo/
// especialidade vazios são omissão de propósito.
export function variaveisNaoResolvidasDocumento({
  modelo,
  valoresAutomaticos,
  camposAdicionais = {},
}: {
  modelo: ModeloClassificavel | null | undefined;
  valoresAutomaticos: Record<string, string>;
  camposAdicionais?: Record<string, string>;
}): string[] {
  if (!modelo) return [];
  const marcadores = extrairMarcadoresModelo(modelo.conteudoHtml);
  const exigidas = [...new Set([...marcadores, ...(modelo.parametros || [])])];
  const faltantes: string[] = [];
  for (const chave of exigidas) {
    if (!Object.prototype.hasOwnProperty.call(valoresAutomaticos, chave)) {
      if (chave === "atestado.periodo") continue;
      if (!String(camposAdicionais[chave] ?? "").trim()) faltantes.push(chave);
      continue;
    }
    if (!marcadores.includes(chave)) continue;
    const valor = String(valoresAutomaticos[chave] ?? "").trim();
    if (chave === "clinica.nome") {
      if (!valor || valor.toLowerCase() === "sistema da clínica") faltantes.push(chave);
    } else if (
      (chave === "profissional.nome" || chave === "paciente.nome") &&
      (!valor || valor === "Não informado" || valor.startsWith("Selecione o profissional"))
    ) {
      faltantes.push(chave);
    } else if (
      (chave === "profissional.registro" || chave === "profissional.cro") &&
      !valor
    ) {
      faltantes.push(chave);
    }
  }
  return faltantes;
}

export const ROTULOS_TIPO_CLINICO: Record<TipoClinicoDocumento, string> = {
  RECEITA: "Receita",
  FORMULA: "Fórmula",
  EXAME_CIRURGIA: "Exames e cirurgias",
  ATESTADO: "Atestado",
};

// Selo de área consistente: null/AMBAS/ausente = Ambas (contrato).
export function seloAreaModelo(
  areaSistema: string | null | undefined,
): "Odontologia" | "Harmonização" | "Ambas" {
  const area = String(areaSistema || "").trim().toUpperCase();
  if (area === "ODONTOLOGIA") return "Odontologia";
  if (area === "HARMONIZACAO") return "Harmonização";
  return "Ambas";
}

export function rotuloModeloComArea(nome: string, areaSistema: string | null | undefined) {
  return `${nome} · ${seloAreaModelo(areaSistema)}`;
}

export interface ProfissionalPrescritorLike {
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  registroCompleto?: boolean;
}

// Regra dura do prescritor: seleção explícita de profissional com
// conselho + número de registro completos.
export function prescritorComRegistroCompleto(
  profissional: ProfissionalPrescritorLike | null | undefined,
): boolean {
  if (!profissional) return false;
  if (profissional.registroCompleto === false) return false;
  return Boolean(
    String(profissional.conselhoProfissional || "").trim() &&
      String(profissional.numeroRegistroProfissional || "").trim(),
  );
}

export function rotuloStatusDocumento(status: string | null | undefined): string {
  const valor = String(status || "").trim().toUpperCase();
  if (valor === "ASSINADO" || valor === "ASSINADA") return "Assinado";
  if (valor === "CANCELADO" || valor === "CANCELADA") return "Cancelado";
  if (valor === "RASCUNHO") return "Rascunho";
  return "Emitido";
}

export function classeStatusDocumento(status: string | null | undefined): string {
  const valor = String(status || "").trim().toUpperCase();
  if (valor === "ASSINADO" || valor === "ASSINADA") return "assinado";
  if (valor === "CANCELADO" || valor === "CANCELADA") return "cancelado";
  if (valor === "RASCUNHO") return "rascunho";
  return "emitido";
}

export interface DocumentoHistoricoLike {
  id: string;
  titulo?: string | null;
  status?: string | null;
  modeloId?: string | null;
  modelo?: { id?: string; nome?: string | null } | null;
  tipoDocumento?: { nome?: string | null; categoriaDocumento?: string | null } | null;
  profissional?: { nome?: string | null } | null;
}

function normalizarBusca(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export interface FiltroHistorico {
  busca?: string;
  tipo?: string; // nome do tipo ou "" (todos)
  status?: string; // status bruto ou "" (todos)
}

export function filtrarHistoricoDocumentos<T extends DocumentoHistoricoLike>(
  documentos: T[],
  filtro: FiltroHistorico,
): T[] {
  const termo = normalizarBusca(filtro.busca || "");
  return documentos.filter((documento) => {
    if (filtro.tipo && documento.tipoDocumento?.nome !== filtro.tipo) return false;
    if (
      filtro.status &&
      String(documento.status || "").toUpperCase() !== filtro.status.toUpperCase()
    ) {
      return false;
    }
    if (!termo) return true;
    const texto = normalizarBusca(
      [
        documento.titulo,
        documento.tipoDocumento?.nome,
        documento.tipoDocumento?.categoriaDocumento,
        documento.modelo?.nome,
        documento.profissional?.nome,
        rotuloStatusDocumento(documento.status),
      ]
        .filter(Boolean)
        .join(" "),
    );
    return texto.includes(termo);
  });
}

export function contadoresHistorico(documentos: DocumentoHistoricoLike[]) {
  const porStatus: Record<string, number> = {};
  const porTipo: Record<string, number> = {};
  for (const documento of documentos) {
    const status = String(documento.status || "EMITIDO").toUpperCase();
    porStatus[status] = (porStatus[status] || 0) + 1;
    const tipo = documento.tipoDocumento?.nome || "Sem tipo";
    porTipo[tipo] = (porTipo[tipo] || 0) + 1;
  }
  return { total: documentos.length, porStatus, porTipo };
}

// Nunca "Modelo removido" para modelo que existe na listagem atual:
// resolve pelo modeloId na lista carregada antes de desistir.
export function nomeModeloHistorico(
  documento: DocumentoHistoricoLike,
  modelos: Array<{ id: string; nome: string }>,
): string {
  if (documento.modelo?.nome) return documento.modelo.nome;
  if (documento.modeloId) {
    const encontrado = modelos.find((modelo) => modelo.id === documento.modeloId);
    if (encontrado) return encontrado.nome;
    return "Modelo não localizado no cadastro atual";
  }
  return "Emissão clínica estruturada";
}

// Prescritor do histórico: documento, senão a prescrição ligada.
// Nunca exibe "SEM PRESCRITOR".
export function nomeProfissionalHistorico(
  documento: DocumentoHistoricoLike,
  prescricoes: Array<{
    documentoEmitidoId?: string | null;
    profissional?: { nome?: string | null } | null;
  }> = [],
): string {
  if (documento.profissional?.nome) return documento.profissional.nome;
  const ligada = prescricoes.find(
    (prescricao) => prescricao.documentoEmitidoId === documento.id,
  );
  if (ligada?.profissional?.nome) return ligada.profissional.nome;
  return "Não informado";
}

// --- Harmonização: itens estruturados compostos no parâmetro do modelo ---

export interface ItemReceitaEstruturado {
  nome: string;
  posologia: string;
  quantidade?: string;
  medicamentoCatalogoId?: string | null;
  nomeComercial?: string;
  principioAtivo?: string;
  apresentacao?: string;
  concentracao?: string;
  formaFarmaceutica?: string;
  fabricante?: string;
  viaAdministracao?: string;
  frequencia?: string;
  duracao?: string;
  unidade?: string;
  instrucoes?: string;
  observacoes?: string;
}

export interface ItemExameEstruturado {
  nome: string;
  instrucoes?: string;
  tipo?: string;
  observacoes?: string;
}

function textoCampo(valor: unknown): string {
  return String(valor ?? "").trim();
}

// Composição canônica (varredura 13): MESMO texto no backend
// (documentos-modelo-renderizacao.service.js). A prévia mostra
// exatamente o que a emissão grava no modelo — nas duas áreas.
export function comporTextoReceita(
  itens: ItemReceitaEstruturado[],
  observacoesGerais?: string | null,
): string {
  const blocos = itens
    .filter((item) => textoCampo(item.nome) || textoCampo(item.posologia))
    .map((item, indice) => {
      const linhas = [`${indice + 1}. ${textoCampo(item.nome)}`];
      const detalhes = [
        textoCampo(item.nomeComercial) ? `Nome comercial: ${textoCampo(item.nomeComercial)}` : "",
        textoCampo(item.principioAtivo) ? `Princípio ativo: ${textoCampo(item.principioAtivo)}` : "",
        textoCampo(item.concentracao) ? `Concentração: ${textoCampo(item.concentracao)}` : "",
        textoCampo(item.formaFarmaceutica) ? `Forma: ${textoCampo(item.formaFarmaceutica)}` : "",
        textoCampo(item.apresentacao) ? `Apresentação: ${textoCampo(item.apresentacao)}` : "",
        textoCampo(item.fabricante) ? `Fabricante: ${textoCampo(item.fabricante)}` : "",
      ]
        .filter(Boolean)
        .join(" • ");
      if (detalhes) linhas.push(detalhes);
      const quantidade = [textoCampo(item.quantidade), textoCampo(item.unidade)]
        .filter(Boolean)
        .join(" ");
      const tratamento = [
        textoCampo(item.viaAdministracao) ? `Via: ${textoCampo(item.viaAdministracao)}` : "",
        textoCampo(item.frequencia) ? `Frequência: ${textoCampo(item.frequencia)}` : "",
        textoCampo(item.duracao) ? `Duração: ${textoCampo(item.duracao)}` : "",
        quantidade ? `Quantidade: ${quantidade}` : "",
      ]
        .filter(Boolean)
        .join(" • ");
      if (tratamento) linhas.push(tratamento);
      if (textoCampo(item.posologia)) linhas.push(textoCampo(item.posologia));
      if (textoCampo(item.instrucoes)) linhas.push(`Orientações: ${textoCampo(item.instrucoes)}`);
      if (textoCampo(item.observacoes)) linhas.push(`Observações: ${textoCampo(item.observacoes)}`);
      return linhas.join("\n");
    });
  if (textoCampo(observacoesGerais)) {
    blocos.push(`Observações gerais: ${textoCampo(observacoesGerais)}`);
  }
  return blocos.join("\n\n");
}

export function comporTextoExames(
  itens: ItemExameEstruturado[],
  orientacoes?: string | null,
  observacoes?: string | null,
): string {
  const linhas = itens
    .filter((item) => textoCampo(item.nome))
    .map((item, indice) => {
      const tipo = item.tipo === "CIRURGIA" ? "Procedimento cirúrgico" : "Exame";
      const partes = [`${indice + 1}. ${tipo}: ${textoCampo(item.nome)}`];
      if (textoCampo(item.instrucoes)) partes.push(`Instruções: ${textoCampo(item.instrucoes)}`);
      if (textoCampo(item.observacoes)) partes.push(`Observações: ${textoCampo(item.observacoes)}`);
      return partes.join(" — ");
    });
  if (textoCampo(orientacoes)) linhas.push(`Orientações gerais: ${textoCampo(orientacoes)}`);
  if (textoCampo(observacoes)) linhas.push(`Observações gerais: ${textoCampo(observacoes)}`);
  return linhas.join("\n");
}

export function comporTextoFormula({
  nome,
  composicao,
  modoUso,
  observacoes,
}: {
  nome?: string | null;
  composicao?: string | null;
  modoUso?: string | null;
  observacoes?: string | null;
}): string {
  const linhas: string[] = [];
  if (textoCampo(nome)) linhas.push(textoCampo(nome));
  if (textoCampo(composicao)) linhas.push(textoCampo(composicao));
  if (textoCampo(modoUso)) linhas.push(`Modo de usar: ${textoCampo(modoUso)}`);
  if (textoCampo(observacoes)) linhas.push(`Observações: ${textoCampo(observacoes)}`);
  return linhas.join("\n\n");
}

// Payload estruturado reportado pelos editores da Odontologia:
// a prévia compõe os campos do modelo a partir dele, e a emissão
// direta salva/emite o mesmo payload no motor de prescrição.
export interface PayloadEstruturadoDocumento {
  tipo: TipoClinicoDocumento;
  titulo?: string | null;
  conteudoLivre?: string | null;
  observacoes?: string | null;
  itens?: Array<Record<string, any>>;
}

export function comporCamposEstruturados(
  payload: PayloadEstruturadoDocumento | null | undefined,
): Record<string, string> {
  if (!payload) return {};
  const itens = (payload.itens || []) as Array<Record<string, any>>;
  if (payload.tipo === "RECEITA") {
    return {
      "receituario.prescricao": comporTextoReceita(
        itens as ItemReceitaEstruturado[],
        payload.observacoes,
      ),
    };
  }
  if (payload.tipo === "FORMULA") {
    const item = itens.find((atual) => atual.tipo === "FORMULA") ?? itens[0];
    return {
      "formula.composicao": comporTextoFormula({
        nome: item?.nome,
        composicao: payload.conteudoLivre,
        modoUso: item?.instrucoes,
        observacoes: payload.observacoes || item?.observacoes,
      }),
    };
  }
  if (payload.tipo === "EXAME_CIRURGIA") {
    return {
      "solicitacao.itens": comporTextoExames(
        itens as ItemExameEstruturado[],
        payload.conteudoLivre,
        payload.observacoes,
      ),
    };
  }
  const item = itens.find((atual) => atual.tipo === "ATESTADO") ?? itens[0];
  const observacoes = textoCampo(payload.observacoes) || textoCampo(item?.observacoes);
  return {
    "atestado.finalidade": textoCampo(item?.nome),
    "atestado.periodo": textoCampo(item?.instrucoes),
    "atestado.texto": [
      textoCampo(payload.conteudoLivre),
      observacoes ? `Observações: ${observacoes}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

// Rascunho local antigo (Harmonização) só tinha o texto composto:
// reconstruir os itens estruturados dele para reabrir com os
// campos preenchidos, sem perder o texto ao editar.
export function itensReceitaDoTextoComposto(texto: string): ItemReceitaEstruturado[] {
  const blocos = String(texto || "")
    .split(/\n\s*\n/)
    .map((bloco) => bloco.trim())
    .filter((bloco) => bloco && !/^Observações gerais:/i.test(bloco));
  const itens = blocos.map((bloco) => {
    const linhas = bloco.split("\n").map((linha) => linha.trim()).filter(Boolean);
    const nome = (linhas[0] || "").replace(/^\d+\.\s*/, "");
    let quantidade = "";
    const posologiaLinhas: string[] = [];
    for (const linha of linhas.slice(1)) {
      const qtd = linha.match(/^Quantidade:\s*(.+)$/i);
      if (qtd) quantidade = qtd[1].trim();
      else posologiaLinhas.push(linha);
    }
    return { nome, quantidade, posologia: posologiaLinhas.join("\n") };
  });
  return itens.length ? itens : [{ nome: "", posologia: "", quantidade: "" }];
}

export function itensExameDoTextoComposto(texto: string): ItemExameEstruturado[] {
  const linhas = String(texto || "")
    .split("\n")
    .map((linha) => linha.trim())
    .filter(
      (linha) =>
        linha &&
        !/^Orientações gerais:/i.test(linha) &&
        !/^Observações gerais:/i.test(linha),
    );
  const itens = linhas.map((linha) => {
    const semNumero = linha.replace(/^\d+\.\s*/, "");
    const [cabecalho, ...resto] = semNumero.split(" — ");
    const nome = cabecalho.replace(/^(Exame|Procedimento cirúrgico):\s*/i, "").trim();
    const instrucoes = resto
      .join(" — ")
      .replace(/^Instruções:\s*/i, "")
      .trim();
    return { nome, instrucoes };
  });
  return itens.length ? itens : [{ nome: "", instrucoes: "" }];
}

// Paginação sem teto silencioso: há próxima página enquanto o total
// conhecido não foi alcançado.
export function temProximaPagina(
  paginaAtual: number,
  totalPaginas: number | undefined,
  carregados: number,
  total: number | undefined,
): boolean {
  if (typeof totalPaginas === "number" && totalPaginas > 0) {
    return paginaAtual < totalPaginas;
  }
  if (typeof total === "number" && total > 0) {
    return carregados < total;
  }
  return false;
}

export function mesclarPorId<T extends { id: string }>(atuais: T[], novos: T[]): T[] {
  const vistos = new Set(atuais.map((item) => item.id));
  return [...atuais, ...novos.filter((item) => !vistos.has(item.id))];
}

// Rascunho recém-salvo entra/atualiza na lista NA HORA (varredura
// 14), sem depender do refetch nem do botão Atualizar: salvar de
// novo o mesmo rascunho substitui o item pelo id — nunca duplica —
// e o item salvo vai para o topo da seção Rascunhos.
export function inserirOuAtualizarPorId<T extends { id: string }>(
  atuais: T[],
  item: T,
): T[] {
  return [item, ...atuais.filter((atual) => atual.id !== item.id)];
}

// Resposta de carregamento só vale se for a mais recente pedida
// (varredura 14): carga antiga que resolve depois da nova — ex.:
// foco na janela antes de salvar o rascunho/criar o profissional —
// não apaga o que a carga nova (ou o salvamento) já mostrou.
export function respostaEhMaisRecente(
  sequenciaResposta: number,
  sequenciaAtual: number,
): boolean {
  return sequenciaResposta === sequenciaAtual;
}

// Impressão digital estável do payload de emissão por modelo:
// mesma emissão (retry) = mesma impressão, independente da ordem
// das chaves; qualquer campo alterado = emissão nova de propósito.
export function impressaoDigitalEmissao(valor: unknown): string {
  if (Array.isArray(valor)) {
    return `[${valor.map((item) => impressaoDigitalEmissao(item)).join(",")}]`;
  }
  if (valor && typeof valor === "object") {
    const entradas = Object.entries(valor as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entradas
      .map(([chave, item]) => `${JSON.stringify(chave)}:${impressaoDigitalEmissao(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(valor ?? null);
}

export interface EstadoChaveEmissao {
  impressao: string;
  chave: string;
}

// Chave de idempotência da emissão por modelo (varredura 14):
// retry do MESMO payload (resposta perdida, PDF que falhou depois
// de emitir) reusa a chave e o backend devolve o documento já
// emitido em vez de criar outro; payload alterado gera chave nova.
export function resolverChaveEmissao(
  atual: EstadoChaveEmissao | null,
  impressao: string,
  gerarChave: () => string,
): EstadoChaveEmissao {
  if (atual && atual.impressao === impressao && atual.chave) return atual;
  return { impressao, chave: gerarChave() };
}

// Retry de emissão estruturada cujo documento JÁ foi emitido
// (resposta da primeira emissão se perdeu): o backend barra com
// 409 nomeado — a tela reconhece, recarrega e aponta o histórico,
// em vez de travar num erro ou emitir duplicado. Rascunho
// cancelado não é "já emitido".
export function erroEhDocumentoJaEmitido(erro: unknown): boolean {
  const resposta = (
    erro as {
      response?: {
        status?: number;
        data?: { codigo?: string; detalhes?: { status?: string } };
      };
    } | null
  )?.response;
  if (!resposta || resposta.status !== 409) return false;
  const codigo = String(resposta.data?.codigo || "");
  if (
    codigo === "PRESCRICAO_JA_EMITIDA" ||
    codigo === "PRESCRICAO_JA_PROCESSADA" ||
    codigo === "CONFLITO_EMISSAO_PRESCRICAO"
  ) {
    return true;
  }
  const status = String(resposta.data?.detalhes?.status || "").toUpperCase();
  return status === "EMITIDA" || status === "ASSINADA";
}

// Aba legada (?aba=receituario/prescritor) cai em Documentos.
export function abaLegadaEhDocumentos(aba: string | null | undefined): boolean {
  return aba === "documentos" || aba === "receituario" || aba === "prescritor";
}

// Modelo clínico padrão (seed) usa o motor estruturado de prescrição;
// modelo clínico customizado pela clínica emite pelo próprio HTML,
// com os mesmos campos estruturados compondo o parâmetro. Renomear o
// padrão o trata como customizado — emite igual, pelo modelo.
const NOMES_MODELOS_CLINICOS_PADRAO = new Set([
  "Receituário Odontológico Padrão",
  "Fórmula Odontológica Padrão",
  "Solicitação de Exames e Cirurgias Odontológicas Padrão",
  "Atestado Odontológico Padrão",
  "Receituário de Harmonização Facial Padrão",
  "Atestado de Harmonização Facial Padrão",
  "Fórmula de Harmonização Facial Padrão",
  "Solicitação de Exames de Harmonização Facial Padrão",
]);

export function ehModeloClinicoPadrao(
  modelo: { nome?: string | null } | null | undefined,
): boolean {
  return NOMES_MODELOS_CLINICOS_PADRAO.has(String(modelo?.nome || "").trim());
}

// --- Prévia = PDF de verdade (varredura 15) ---
//
// Causa raiz da prévia sem finalidade/texto (atestado), sem
// posologia (receita Harmonização) e sem procedimento (termo), com
// o PDF correto: existiam DOIS caminhos de montagem e DOIS
// renderizadores. O backend tinha o renderizador único provado na
// varredura 13, mas a tela nunca chamava a prévia dele: montava a
// própria cópia dos campos (texto composto sincronizado à mão em
// camposAdicionais na Harmonização, payload via efeito na
// Odontologia, campos do termo derivados só da lista `parametros`
// gravada) e preenchia o modelo com função própria. Qualquer
// caminho que mexia no estado estruturado sem passar pela
// sincronização manual (reabrir rascunho, trocar de modelo,
// parâmetros gravados velhos) deixava a prévia atrás do conteúdo
// que a emissão compunha.
//
// Contrato único a partir daqui: os campos do documento são
// DERIVADOS do estado estruturado vivo a cada render
// (montarCamposDocumento) — a mesma derivação alimenta prévia,
// validação, rascunho local e payload de emissão — e a prévia é
// renderizada pela função espelho do renderizador do backend
// (renderizarPreviaDocumento × renderizarModeloDocumento), com
// igualdade de conteúdo provada em teste nos 5 tipos × 2 áreas.

export const PARAMETROS_ESTRUTURADOS_DOCUMENTO = new Set([
  "receituario.prescricao",
  "formula.composicao",
  "solicitacao.itens",
  "atestado.finalidade",
  "atestado.periodo",
  "atestado.texto",
]);

const PREFIXOS_CLINICOS_DOCUMENTO = [
  "receituario.",
  "formula.",
  "solicitacao.",
  "atestado.",
];

// Parâmetros reais do modelo: marcadores do HTML ∪ lista gravada.
// Lista gravada velha/incompleta (modelo editado, legado) nunca
// esconde campo que o corpo do documento pede — era assim que o
// termo abria sem campo de procedimento para preencher.
export function parametrosDocumento(
  modelo: ModeloClassificavel | null | undefined,
): string[] {
  if (!modelo) return [];
  return [
    ...new Set([
      ...extrairMarcadoresModelo(modelo.conteudoHtml),
      ...(modelo.parametros || []),
    ]),
  ].sort();
}

// Campos que a tela pede em "Informações adicionais": todo
// parâmetro não automático que o editor estruturado não preenche.
export function parametrosPendentesDocumento({
  modelo,
  valoresAutomaticos,
  tipoClinico,
}: {
  modelo: ModeloClassificavel | null | undefined;
  valoresAutomaticos: Record<string, string>;
  tipoClinico: TipoClinicoDocumento | null;
}): string[] {
  if (!modelo) return [];
  return parametrosDocumento(modelo).filter(
    (chave) =>
      !Object.prototype.hasOwnProperty.call(valoresAutomaticos, chave) &&
      !(tipoClinico && PARAMETROS_ESTRUTURADOS_DOCUMENTO.has(chave)),
  );
}

const ROTULOS_PARAMETRO_DOCUMENTO: Record<string, string> = {
  "procedimento.nome": "Nome do procedimento",
  "procedimento.descricao": "Descrição do procedimento",
  "procedimento.valor": "Valor do procedimento",
  "consentimento.procedimento": "Procedimento do termo de consentimento",
  "orcamento.titulo": "Título do orçamento",
  "orcamento.valor_total": "Valor total do orçamento",
  "orcamento.entrada": "Valor de entrada",
  "orcamento.parcelas": "Número de parcelas",
  "orcamento.forma_pagamento": "Forma de pagamento",
  "campo.regiao_tratada": "Região tratada",
  "campo.produto_utilizado": "Produto utilizado",
  "campo.lote": "Lote do produto",
  "campo.quantidade_sessoes": "Quantidade de sessões",
};

export function rotuloParametroDocumento(chave: string): string {
  if (ROTULOS_PARAMETRO_DOCUMENTO[chave]) {
    return ROTULOS_PARAMETRO_DOCUMENTO[chave];
  }
  return chave
    .replace(/\./g, " — ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

// Montagem única dos campos que entram no modelo, derivada do
// estado vivo — nunca de cópia sincronizada à mão:
// - Odontologia estruturada: campos compostos do payload do
//   editor; chave clínica velha/vazia de camposAdicionais (ex.:
//   atestado.finalidade="" inicializada ao selecionar o modelo)
//   nunca compete nem entra como complemento.
// - Harmonização receita/exames: texto composto derivado dos
//   itens na hora (nome, posologia, frequência, duração,
//   quantidade e identificação do catálogo); reabrir rascunho,
//   escolher do catálogo ou remover item reflete na prévia e na
//   emissão sem depender de sincronização. Rascunho antigo só com
//   texto composto (sem itens) preserva o texto gravado.
// - Atestado/fórmula Harmonização, declaração, termo e
//   customizados: campos adicionais da tela.
// Variável automática nunca entra como campo adicional.
export function montarCamposDocumento({
  tipoClinico,
  usaEditorEstruturadoServidor,
  dadosEditorEstruturado,
  itensReceita = [],
  itensExame = [],
  camposAdicionais = {},
  valoresAutomaticos = {},
}: {
  tipoClinico: TipoClinicoDocumento | null;
  usaEditorEstruturadoServidor: boolean;
  dadosEditorEstruturado?: PayloadEstruturadoDocumento | null;
  itensReceita?: ItemReceitaEstruturado[];
  itensExame?: ItemExameEstruturado[];
  camposAdicionais?: Record<string, string>;
  valoresAutomaticos?: Record<string, string>;
}): Record<string, string> {
  const automaticas = new Set(Object.keys(valoresAutomaticos));
  const adicionais = Object.fromEntries(
    Object.entries(camposAdicionais).filter(
      ([chave]) => chave && !automaticas.has(chave),
    ),
  );
  if (usaEditorEstruturadoServidor && tipoClinico) {
    const semClinicos = Object.fromEntries(
      Object.entries(adicionais).filter(
        ([chave]) =>
          !PREFIXOS_CLINICOS_DOCUMENTO.some((prefixo) =>
            chave.startsWith(prefixo),
          ),
      ),
    );
    const estruturados =
      dadosEditorEstruturado?.tipo === tipoClinico
        ? comporCamposEstruturados(dadosEditorEstruturado)
        : {};
    return { ...semClinicos, ...estruturados };
  }
  if (tipoClinico === "RECEITA") {
    const composto = comporTextoReceita(itensReceita);
    return {
      ...adicionais,
      "receituario.prescricao":
        composto.trim() || adicionais["receituario.prescricao"] || "",
    };
  }
  if (tipoClinico === "EXAME_CIRURGIA") {
    const composto = comporTextoExames(itensExame);
    return {
      ...adicionais,
      "solicitacao.itens":
        composto.trim() || adicionais["solicitacao.itens"] || "",
    };
  }
  return adicionais;
}

function escaparHtmlDocumento(valor: unknown): string {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/\r?\n/g, "<br>");
}

// Mesmo saneamento do backend (sanitizarHtmlDocumento): a tela
// ainda passa o resultado pelo DOMParser, sem mudar o texto.
function sanitizarHtmlDocumentoEspelho(html: string): string {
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

function rotuloComplementoDocumento(chave: string): string {
  return chave
    .replace(/\./g, " — ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

// Renderizador da prévia: espelho exato de
// renderizarModeloDocumento do backend — mesmo preenchimento,
// mesmo período opcional omitido, mesmo complemento "Texto
// informado" para campo preenchido sem marcador no modelo.
// Igualdade de conteúdo provada em teste (varredura 15).
export function renderizarPreviaDocumento({
  modelo,
  valoresAutomaticos,
  camposAdicionais = {},
}: {
  modelo: ModeloClassificavel | null | undefined;
  valoresAutomaticos: Record<string, string>;
  camposAdicionais?: Record<string, string>;
}): string {
  const automaticas = new Set(Object.keys(valoresAutomaticos));
  const adicionais: Record<string, string> = Object.fromEntries(
    Object.entries(camposAdicionais)
      .map(([chave, valor]) => [String(chave).trim(), String(valor ?? "").trim()])
      .filter(([chave]) => chave && !automaticas.has(chave)),
  );
  const valores = { ...adicionais, ...valoresAutomaticos };
  const preenchido = sanitizarHtmlDocumentoEspelho(
    String(modelo?.conteudoHtml || ""),
  ).replace(/\{\{([a-zA-Z0-9_.-]+)\}\}/g, (marcador, chave: string) => {
    if (Object.prototype.hasOwnProperty.call(valores, chave)) {
      return escaparHtmlDocumento(valores[chave]);
    }
    return chave === "atestado.periodo" ? "" : marcador;
  });
  const naoExibidos = Object.entries(adicionais).filter(
    ([chave, valor]) =>
      valor.trim() &&
      !String(modelo?.conteudoHtml || "").includes(`{{${chave}}}`),
  );
  const complemento = naoExibidos.length
    ? `<hr><p><strong>Texto informado:</strong></p>${naoExibidos
        .map(
          ([chave, valor]) =>
            `<p><strong>${escaparHtmlDocumento(rotuloComplementoDocumento(chave))}:</strong> ${escaparHtmlDocumento(valor)}</p>`,
        )
        .join("")}`
    : "";
  return preenchido + complemento;
}
