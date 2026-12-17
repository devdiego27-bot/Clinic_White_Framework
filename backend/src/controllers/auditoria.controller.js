import prisma from "../lib/prisma.js";
import { normalizarTextoComparacao } from "../utils/normalizacao-texto.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  normalizarModuloAuditoria,
  rotuloModuloAuditoria,
  sanitizarDescricaoAuditoria,
} from "../utils/auditoria.js";
import { identificarRotaAuditoria } from "../middlewares/auditoria-geral.middleware.js";
import { inferirAreaInequivocaPorTexto } from "../lib/escopo-area.js";

// Módulos exclusivos de uma área (varredura 5): Laboratório/Ortodontia
// não aparecem na Harmonização. O filtro usa a coluna areaSistema
// (varredura 5), o módulo exclusivo e o legado em dadosNovos.
export const MODULOS_EXCLUSIVOS_AREA = {
  // Exclusivos da Odontologia (varredura 11): prontuário/odontograma,
  // plano de tratamento e prescrição odontológica não aparecem na
  // Harmonização. Documento do paciente NÃO é exclusivo (atestado
  // da Harmonização precisa aparecer).
  ODONTOLOGIA: [
    "LABORATORIO_PROTESE", "ORTODONTIA", "PRONTUARIOS",
    "PLANOS_TRATAMENTO", "PRESCRICOES",
  ],
  HARMONIZACAO: [],
};
export const ROTULOS_AREA_AUDITORIA = {
  ODONTOLOGIA: "Odontologia",
  HARMONIZACAO: "Harmonização",
};
export const MODULOS_AUDITORIA = [
  "AGENDA", "PACIENTES", "CLINICA", "FINANCEIRO", "ORCAMENTOS",
  "ESTOQUE", "CADASTROS", "MARKETING", "LABORATORIO_PROTESE",
  "ORTODONTIA", "USUARIOS", "AUTENTICACAO", "ANAMNESES",
  "EVOLUCOES", "FOTOS", "WHATSAPP",
  // Módulos específicos (varredura 7); os genéricos acima seguem
  // para o legado e como filtro pai.
  "RECIBOS", "CONTAS_RECEBER", "CONTAS_PAGAR", "PRODUCAO_REPASSE",
  "FECHAMENTO_PROCEDIMENTO", "PRODUTOS", "MOVIMENTACOES_ESTOQUE",
  "ESTOQUE_PRODUTOS", "COMPRAS", "PROCEDIMENTOS", "CONVENIOS",
  "CATEGORIAS_PRODUTOS", "MARCAS_PRODUTOS", "UNIDADES_MEDIDA",
  "ORIGENS_PACIENTES", "SALAS_ATENDIMENTO", "EQUIPAMENTOS",
  "TIPOS_DOCUMENTOS", "MODELOS_DOCUMENTOS", "FORMAS_PAGAMENTO",
  // Gravados pelo middleware/controllers e ausentes do filtro
  // (varredura 11): filtrar por eles retornava vazio e a auditoria
  // "sumia" da tela.
  "PLANOS_TRATAMENTO", "PRESCRICOES", "DOCUMENTOS_PACIENTE",
  "PRONTUARIOS", "FICHA_INSUMOS",
];
export const MODULOS_PAI_AUDITORIA = {
  FINANCEIRO: [
    "FINANCEIRO", "RECIBOS", "CONTAS_RECEBER", "CONTAS_PAGAR",
    "PRODUCAO_REPASSE", "FECHAMENTO_PROCEDIMENTO",
  ],
  ESTOQUE: [
    "ESTOQUE", "PRODUTOS", "MOVIMENTACOES_ESTOQUE",
    "ESTOQUE_PRODUTOS", "COMPRAS",
  ],
  CADASTROS: [
    "CADASTROS", "PROCEDIMENTOS", "CONVENIOS", "CATEGORIAS_PRODUTOS",
    "MARCAS_PRODUTOS", "UNIDADES_MEDIDA", "ORIGENS_PACIENTES",
    "SALAS_ATENDIMENTO", "EQUIPAMENTOS", "TIPOS_DOCUMENTOS",
    "MODELOS_DOCUMENTOS", "FORMAS_PAGAMENTO", "FICHA_INSUMOS",
  ],
};
export function modulosFiltroAuditoria(modulo) {
  const normalizado = normalizarModuloAuditoria(modulo) || "";
  return MODULOS_PAI_AUDITORIA[normalizado] || [normalizado];
}

// Reversão de produção/repasse ao cancelar conta (varredura 15):
// a ação é UMA entrada, gravada no módulo da conta
// (CONTAS_RECEBER/FINANCEIRO) com o detalhe completo na descrição
// e em dadosNovos.producoesRevertidas. Filtrar por
// PRODUCAO_REPASSE precisa encontrar essa entrada — antes a busca
// por módulo retornava 0 e a reversão parecia não auditada.
export function registroAuditoriaTemReversaoProducaoRepasse(registro) {
  const revertidas = registro?.dadosNovos?.producoesRevertidas
    || registro?.dadosNovos?.producoesRevertidasCortesia;
  if (revertidas && Number(revertidas.quantidade) > 0) return true;
  return /produ[cç][aã]o\/repasse revertidos/i.test(
    String(registro?.descricao || ""),
  );
}

// Módulo EFETIVO único da entrada (varredura 17): cada registro
// pertence a UM módulo. Antes candidatos múltiplos (código gravado
// + rota + entidade + reversão) faziam a mesma entrada aparecer em
// "Produção repasse", "Contas receber" e "Financeiro" — filtro
// específico não isolava. Resolução, nesta ordem:
// 1) código gravado específico (não genérico) manda;
// 2) legado genérico (FINANCEIRO/ESTOQUE/CADASTROS) ou ausente:
//    a rota que gerou a entrada resolve o específico (legado
//    FINANCEIRO em /api/financeiro/contas-pagar é Contas pagar);
// 3) sem rota conhecida, a entidade em linguagem da clínica;
// 4) reversão de produção/repasse NÃO muda o módulo: cancelar a
//    conta é Contas receber com detalhe 450/180 nomeado e buscável
//    por texto, sem vazar para o filtro Produção repasse.
const MODULOS_GENERICOS_AUDITORIA = new Set(Object.keys(MODULOS_PAI_AUDITORIA));
export function moduloEfetivoAuditoria(registro) {
  const gravado = normalizarModuloAuditoria(registro?.modulo);
  if (gravado && !MODULOS_GENERICOS_AUDITORIA.has(gravado)) return gravado;
  const daRota = identificarRotaAuditoria(
    String(registro?.rota || "").split("?")[0],
  )?.modulo || null;
  if (daRota && daRota !== gravado) {
    // Rota específica dentro do genérico gravado (ou sem código):
    // ela é o módulo real. Rota de outro ramo não reclassifica.
    if (!gravado || (MODULOS_PAI_AUDITORIA[gravado] || []).includes(daRota)) {
      return daRota;
    }
  }
  if (gravado) return gravado;
  return normalizarModuloAuditoria(registro?.entidade) || daRota || null;
}

export function registroAuditoriaCorrespondeModulo(registro, modulo) {
  const normalizado = normalizarModuloAuditoria(modulo);
  if (!normalizado) return true;
  const efetivo = moduloEfetivoAuditoria(registro);
  if (!efetivo) return false;
  // Específico isola exatamente (varredura 17). Só os pais
  // FINANCEIRO/ESTOQUE/CADASTROS agregam os filhos — é o rótulo
  // guarda-chuva da tela, não um módulo específico.
  return modulosFiltroAuditoria(normalizado).includes(efetivo);
}

// Detalhe nomeado da entrada (varredura 16): descrição + valores e
// motivo dos campos planos gravados, para a tela nunca mostrar só
// detalhe genérico sem valor/motivo. Legado com descrição genérica
// mas valor/motivo em dadosNovos também nomeia aqui.
const ROTULOS_VALOR_AUDITORIA = {
  valorProducao: "produção",
  valorProducaoRevertida: "produção revertida",
  valorRepasse: "repasse",
  valorRepasseRevertido: "repasse revertido",
  valorPagar: "a pagar",
  valorConta: "conta",
  valorContaPagarCancelada: "conta a pagar cancelada",
  valorPagamento: "pagamento",
  valorEstorno: "estorno",
  valorTotal: "total",
  valor: "valor",
  quantidadeProducoes: "produções",
  quantidadeProducoesRevertidas: "produções revertidas",
  fechamentoNumero: "fechamento nº",
};
export function montarDetalheAuditoria(registro) {
  const descricao = sanitizarDescricaoAuditoria(
    registro?.descricao,
    registro?.entidadeId,
  );
  const dados = registro?.dadosNovos && typeof registro.dadosNovos === "object"
    ? registro.dadosNovos
    : {};
  const planos = {
    ...dados,
    ...(dados.producoesRevertidas && typeof dados.producoesRevertidas === "object"
      ? {
        quantidadeProducoesRevertidas: dados.producoesRevertidas.quantidade,
        valorProducaoRevertida: dados.producoesRevertidas.valorProducao,
        valorRepasseRevertido: dados.producoesRevertidas.valorRepasse,
      }
      : {}),
    ...(dados.desfazimentoFechamentoRepasse
      && typeof dados.desfazimentoFechamentoRepasse === "object"
      ? dados.desfazimentoFechamentoRepasse
      : {}),
  };
  const partes = [];
  for (const [chave, rotulo] of Object.entries(ROTULOS_VALOR_AUDITORIA)) {
    const valor = planos[chave];
    if (valor === null || valor === undefined || valor === "") continue;
    const numero = Number(valor);
    if (!Number.isFinite(numero)) continue;
    const texto = chave.startsWith("quantidade") || chave === "fechamentoNumero"
      ? `${rotulo} ${numero}`
      : `${rotulo} ${numero.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      })}`;
    if (!descricao.includes(texto.split(" ").slice(-1)[0])) partes.push(texto);
  }
  const motivoBruto = planos.motivo || planos.motivoEstorno
    || planos.motivoCancelamento || planos.justificativa;
  // Motivo genérico gravado sem o usuário informar (varredura 17)
  // não vira "motivo:" no detalhe: a ação já está nomeada.
  const motivo = planos.motivoInformado === false
    || /^Fechamento de repasse desfeito pela gestão/i.test(String(motivoBruto || ""))
    ? null
    : motivoBruto;
  if (motivo && !descricao.includes(String(motivo))) {
    partes.push(`motivo: ${String(motivo).slice(0, 300)}`);
  }
  const profissional = planos.profissionalNome;
  if (profissional && !descricao.includes(String(profissional))) {
    partes.push(`profissional: ${profissional}`);
  }
  return partes.length
    ? `${descricao} Detalhe: ${partes.join("; ")}.`
    : descricao;
}

// Busca precisa da auditoria (varredura 17). Antes todos os
// escalares de dadosNovos (chaves, datas, ids parciais, números
// soltos) viravam um texto só e o termo casava por substring —
// "450" achava 4500/1450/telefone/data concatenada e termos
// curtos achavam registros alheios. Agora:
// - campos relevantes nomeados (descrição/detalhe, módulo efetivo,
//   entidade, nome do registro, usuário, profissional, paciente,
//   motivo, status, forma de pagamento);
// - termo de texto casa palavra inteira ou prefixo de palavra
//   (sem acento), nunca substring no meio da palavra;
// - termo numérico/monetário casa só valor EXATO de campo de
//   valor/quantidade/número (450 acha R$ 450,00; não acha 4500,
//   1450, 45, data, telefone nem id);
// - vários termos = AND; conectivos (de/a/o/e...) são ignorados.
const CAMPOS_TEXTO_BUSCA_AUDITORIA = [
  "nomeRegistro", "titulo", "profissionalNome", "pacienteNome",
  "procedimentoNome", "produtoNome", "modeloNome", "tipoDocumento",
  "referenteA", "nome", "descricao", "motivo", "motivoEstorno",
  "motivoCancelamento", "justificativa", "status", "statusConta",
  "statusFechamento", "formaPagamento", "origemConta", "entidade",
];
const CAMPOS_VALOR_BUSCA_AUDITORIA = [
  "valorProducao", "valorProducaoRevertida", "valorRepasse",
  "valorRepasseRevertido", "valorPagar", "valorConta",
  "valorContaPagarCancelada", "valorPagamento", "valorEstorno",
  "valorTotal", "valor", "valorRecebido", "recebido", "saldo",
];
const CAMPOS_NUMERO_BUSCA_AUDITORIA = [
  "quantidadeProducoes", "quantidadeProducoesRevertidas",
  "fechamentoNumero", "numero", "numeroRecibo", "quantidade",
];
const CONECTIVOS_BUSCA = new Set([
  "de", "a", "o", "e", "da", "do", "das", "dos", "em", "para", "com", "ao", "as", "os",
]);

function planosAuditoria(registro) {
  const dados = registro?.dadosNovos && typeof registro.dadosNovos === "object"
    && !Array.isArray(registro.dadosNovos)
    ? registro.dadosNovos
    : {};
  return {
    ...dados,
    ...(dados.producoesRevertidas && typeof dados.producoesRevertidas === "object"
      ? {
        quantidadeProducoesRevertidas: dados.producoesRevertidas.quantidade,
        valorProducaoRevertida: dados.producoesRevertidas.valorProducao,
        valorRepasseRevertido: dados.producoesRevertidas.valorRepasse,
      }
      : {}),
    ...(dados.desfazimentoFechamentoRepasse
      && typeof dados.desfazimentoFechamentoRepasse === "object"
      ? dados.desfazimentoFechamentoRepasse
      : {}),
  };
}

function palavrasBusca(texto) {
  return normalizarTextoComparacao(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function camposBuscaAuditoria(registro) {
  const planos = planosAuditoria(registro);
  const textos = [
    montarDetalheAuditoria(registro),
    rotuloModuloAuditoria(moduloEfetivoAuditoria(registro)) || "",
    registro?.entidade || "",
    registro?.usuarioNome || "",
    extrairNomeRegistroAuditoria(registro) || "",
    registroAuditoriaTemReversaoProducaoRepasse(registro)
      ? "producao repasse revertidos"
      : "",
    ...CAMPOS_TEXTO_BUSCA_AUDITORIA.map((campo) => planos[campo]),
  ].filter((valor) => typeof valor === "string" && valor.trim());
  const valoresCentavos = new Set();
  for (const campo of CAMPOS_VALOR_BUSCA_AUDITORIA) {
    const numero = Number(planos[campo]);
    if (planos[campo] !== null && planos[campo] !== undefined
      && planos[campo] !== "" && Number.isFinite(numero)) {
      valoresCentavos.add(Math.round(numero * 100));
    }
  }
  // Valores monetários nomeados na descrição/detalhe (legado sem
  // campo plano): "R$ 450,00" entra como 45000 centavos exatos.
  for (const texto of textos) {
    for (const achado of String(texto).matchAll(/R\$\s*([\d.]+,\d{2})/g)) {
      const numero = Number(achado[1].replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(numero)) valoresCentavos.add(Math.round(numero * 100));
    }
  }
  const numeros = new Set();
  for (const campo of CAMPOS_NUMERO_BUSCA_AUDITORIA) {
    const numero = Number(planos[campo]);
    if (planos[campo] !== null && planos[campo] !== undefined
      && planos[campo] !== "" && Number.isFinite(numero)) {
      numeros.add(numero);
    }
  }
  return {
    palavras: [...new Set(textos.flatMap(palavrasBusca))],
    valoresCentavos,
    numeros,
  };
}

function termoNumericoBusca(termo) {
  const limpo = termo.replace(/^r\$/, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(limpo)) return null;
  const numero = Number(limpo.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

export function registroCorrespondeBuscaAuditoria(registro, busca) {
  const termos = normalizarTextoComparacao(busca)
    .split(/\s+/)
    .filter((termo) => termo && !CONECTIVOS_BUSCA.has(termo));
  if (!termos.length) return true;
  const { palavras, valoresCentavos, numeros } = camposBuscaAuditoria(registro);
  return termos.every((termo) => {
    const numerico = termoNumericoBusca(termo);
    if (numerico !== null) {
      return valoresCentavos.has(Math.round(numerico * 100))
        || numeros.has(numerico);
    }
    const partes = palavrasBusca(termo);
    return partes.length > 0 && partes.every(
      (parte) => palavras.some(
        (palavra) => palavra === parte || palavra.startsWith(parte),
      ),
    );
  });
}

// Texto de busca mantido por compatibilidade, agora só com os
// campos relevantes (sem escalares soltos de dadosNovos).
export function textoBuscaAuditoria(registro) {
  const planos = planosAuditoria(registro);
  return [
    montarDetalheAuditoria(registro),
    rotuloModuloAuditoria(moduloEfetivoAuditoria(registro)) || "",
    registro?.entidade || "",
    extrairNomeRegistroAuditoria(registro) || "",
    ...CAMPOS_TEXTO_BUSCA_AUDITORIA.map((campo) => planos[campo] || ""),
    registroAuditoriaTemReversaoProducaoRepasse(registro)
      ? "producao repasse revertidos"
      : "",
  ].join(" ");
}

export function modulosAuditoriaDaArea(areaSistema) {
  const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  return MODULOS_AUDITORIA.filter((modulo) => !exclusivosOutra.includes(modulo));
}
export function auditoriaVisivelNaArea(registro, areaSistema) {
  if (!areaSistema) return true;
  const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  if (exclusivosOutra.includes(String(registro?.modulo || "").toUpperCase())) return false;
  const dados = registro?.dadosNovos && typeof registro.dadosNovos === "object"
    ? registro.dadosNovos
    : {};
  const areaGravada = registro?.areaSistema || dados.areaSistema;
  if (areaGravada && areaGravada !== areaSistema && areaGravada !== "AMBAS") return false;
  if (!areaGravada) {
    // Legado sem área gravada (varredura 12): se a descrição/entidade/
    // objeto prova inequivocamente a outra área (ex.: "Atestado
    // Odontológico emitido" na Harmonização), não vaza. Genérico sem
    // prova continua visível como legado Ambas.
    const inferida = inferirAreaInequivocaPorTexto(
      registro?.descricao,
      registro?.entidade,
      dados.tipoDocumento,
      dados.modeloNome,
      dados.nomeRegistro,
      dados.titulo,
    );
    if (inferida && inferida !== areaSistema) return false;
  }
  return true;
}
// Comparação útil antes/depois (varredura 17): a tela montava o
// diff cru de dadosAnteriores/dadosNovos e objeto aninhado virava
// "Em branco -> Detalhe registrado". O backend entrega linhas
// planas nomeadas (campo, rótulo, antes, depois já legíveis);
// objeto/array nunca vira linha genérica — os campos planos
// conhecidos (reversão, desfazimento) são expandidos.
const ROTULOS_CAMPO_AUDITORIA = {
  nome: "Nome", email: "E-mail", perfil: "Perfil", profissao: "Profissão",
  ativo: "Ativo", acessoSistema: "Acesso ao sistema",
  areasPermitidas: "Áreas permitidas", areaInicial: "Área inicial",
  modulosPermitidos: "Módulos permitidos",
  conselhoProfissional: "Conselho", numeroRegistroProfissional: "Registro",
  ufRegistroProfissional: "UF do registro",
  especialidadeProfissional: "Especialidade",
  status: "Status", statusConta: "Status da conta",
  statusFechamento: "Status do fechamento",
  descricao: "Descrição", motivo: "Motivo",
  motivoCancelamento: "Motivo do cancelamento",
  motivoEstorno: "Motivo do estorno", justificativa: "Justificativa",
  profissionalNome: "Profissional", pacienteNome: "Paciente",
  procedimentoNome: "Procedimento", formaPagamento: "Forma de pagamento",
  fechamentoNumero: "Fechamento nº",
  quantidadeProducoes: "Produções",
  quantidadeProducoesRevertidas: "Produções revertidas",
};
const CAMPOS_COMPARACAO_OCULTOS = /(^id$|Id$|_id$|token|senha|password|hash|secret|areaSistema|consolidada|motivoInformado|createdAt|updatedAt)/i;

function valorLegivelComparacao(campo, valor) {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (Array.isArray(valor)) {
    const itens = valor.filter((item) => ["string", "number"].includes(typeof item));
    return itens.length ? itens.join(", ") : null;
  }
  if (typeof valor === "object") return null;
  if (typeof valor === "number" && CAMPOS_VALOR_BUSCA_AUDITORIA.includes(campo)) {
    return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }
  const texto = String(valor).trim();
  if (!texto || /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(texto)
    || /^c[a-z0-9]{20,}$/i.test(texto)) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(texto)) {
    const data = new Date(texto);
    if (!Number.isNaN(data.getTime())) {
      return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short", timeStyle: "short",
      }).format(data);
    }
  }
  return texto.slice(0, 300);
}

export function montarComparacaoAuditoria(registro) {
  const antes = registro?.dadosAnteriores
    && typeof registro.dadosAnteriores === "object"
    && !Array.isArray(registro.dadosAnteriores)
    ? registro.dadosAnteriores
    : {};
  const depois = planosAuditoria(registro);
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
    .filter((campo) => !CAMPOS_COMPARACAO_OCULTOS.test(campo));
  const linhas = [];
  for (const campo of campos) {
    const rotulo = ROTULOS_CAMPO_AUDITORIA[campo]
      || ROTULOS_VALOR_AUDITORIA[campo]
      || null;
    // Sem rótulo conhecido e sem valor legível dos dois lados, a
    // linha só poluiria: campo interno não vira comparação.
    const antesLegivel = valorLegivelComparacao(campo, antes[campo]);
    const depoisLegivel = valorLegivelComparacao(campo, depois[campo]);
    if (antesLegivel === null && depoisLegivel === null) continue;
    if (antesLegivel === depoisLegivel) continue;
    if (!rotulo && antesLegivel === null) continue;
    linhas.push({
      campo,
      rotulo: rotulo
        ? rotulo.charAt(0).toUpperCase() + rotulo.slice(1)
        : campo,
      antes: antesLegivel,
      depois: depoisLegivel,
    });
  }
  return linhas;
}

function sanitizarDadosAuditoria(dados) {
  if (!dados || typeof dados !== "object") return dados ?? null;
  if (Array.isArray(dados)) return dados.map(sanitizarDadosAuditoria);
  const saida = {};
  for (const [chave, valor] of Object.entries(dados)) {
    const normalizada = chave.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      ["hash", "hashdocumento", "hashconteudo", "codigoverificacao", "senha", "token"].includes(normalizada) &&
      typeof valor === "string" && valor.length > 12
    ) {
      saida[chave] = `${valor.slice(0, 8)}…[protegido]`;
    } else {
      saida[chave] = sanitizarDadosAuditoria(valor);
    }
  }
  return saida;
}

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function normalizarTexto(
  valor,
) {
  const texto =
    String(
      valor || "",
    ).trim();

  return texto || null;
}

function converterInteiro({
  valor,
  padrao,
  minimo,
  maximo,
}) {
  const numero =
    Number.parseInt(
      String(
        valor || "",
      ),
      10,
    );

  if (
    Number.isNaN(
      numero,
    )
  ) {
    return padrao;
  }

  return Math.min(
    Math.max(
      numero,
      minimo,
    ),
    maximo,
  );
}

function converterData(
  valor,
  nomeCampo,
) {
  if (!valor) {
    return null;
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
    throw criarErro(
      `A data informada em ${nomeCampo} é inválida.`,
    );
  }

  return data;
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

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

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível consultar a auditoria.",
    });
}


// Nome do registro afetado em linguagem da clínica, extraído do que
// foi gravado (nomeRegistro/nome/pacienteNome/título/descrição ou o
// nome entre aspas na descrição). ID interno nunca vira nome.
export function extrairNomeRegistroAuditoria(registro) {
  const dados = registro?.dadosNovos;
  const candidatos = [
    dados?.nomeRegistro,
    dados?.titulo,
    dados?.procedimentoNome,
    dados?.produtoNome,
    dados?.modeloNome,
    dados?.tipoDocumento,
    dados?.referenteA,
    dados?.nome,
    dados?.pacienteNome,
  ];
  for (const candidato of candidatos) {
    if (typeof candidato === "string" && candidato.trim()) {
      return candidato.trim().slice(0, 160);
    }
  }
  const entreAspas = String(registro?.descricao || "").match(/[“"]([^”"]{2,160})[”"]/);
  return entreAspas ? entreAspas[1].trim() : null;
}

function enriquecerAuditoria(registro, areaSistemaAtiva = null) {
  const areaRegistro = registro.areaSistema ?? registro.dadosNovos?.areaSistema ?? null;
  const { entidadeId, ...resto } = registro;
  return {
    ...resto,
    // ID interno não vai para a tela; descrição sanitizada.
    entidadeId: null,
    descricao: sanitizarDescricaoAuditoria(registro.descricao, entidadeId),
    dadosAnteriores: sanitizarDadosAuditoria(registro.dadosAnteriores),
    dadosNovos: sanitizarDadosAuditoria(registro.dadosNovos),
    areaSistema: areaRegistro,
    areaSistemaRotulo: ROTULOS_AREA_AUDITORIA[areaRegistro] || null,
    pertenceAreaAtiva: areaSistemaAtiva
      ? auditoriaVisivelNaArea(registro, areaSistemaAtiva)
      : null,
    nomeRegistro: extrairNomeRegistroAuditoria(registro),
    // Módulo efetivo único (varredura 17): o exibido é o mesmo que
    // o filtro isola — legado FINANCEIRO em rota de contas exibe
    // "Contas pagar", não "Financeiro" dentro do filtro específico.
    modulo: moduloEfetivoAuditoria(registro) || registro.modulo,
    moduloGravado: registro.modulo || null,
    moduloRotulo: rotuloModuloAuditoria(moduloEfetivoAuditoria(registro)),
    detalhe: montarDetalheAuditoria(registro),
    detalheAuditoria: montarDetalheAuditoria(registro),
    comparacaoAuditoria: montarComparacaoAuditoria(registro),
    // Nome completo gravado na auditoria (nunca só o primeiro nome
    // quando o cadastro tem o nome completo).
    usuarioNomeCompleto: registro.usuarioNome || null,
  };
}

export function montarFiltroAreaAuditoria(areaSistema) {
  const ambas = areaSistema === "AMBAS";
  const exclusivosOutraArea = ambas ? [] : Object.entries(MODULOS_EXCLUSIVOS_AREA)
    .filter(([area]) => area !== areaSistema)
    .flatMap(([, modulos]) => modulos);
  return {
    areaSistema: areaSistema || null,
    rotulo: ambas ? "Ambas as áreas" : ROTULOS_AREA_AUDITORIA[areaSistema] || null,
    aplicado: Boolean(areaSistema),
    incluiLegadoSemArea: true,
    modulosExclusivosOutraArea: areaSistema && !ambas ? exclusivosOutraArea : [],
    mensagem: ambas
      ? "Mostrando auditoria de ambas as áreas."
      : areaSistema
        ? `Mostrando auditoria de ${ROTULOS_AREA_AUDITORIA[areaSistema]} (inclui registros antigos sem área).`
        : "Mostrando auditoria de todas as áreas.",
  };
}

// Filtro de área pedido na tela (varredura 11): honrado somente
// dentro das áreas permitidas do usuário (lista vazia = ambas);
// fora disso vale a área ativa do contexto, sem vazar outra área.
export function areaAuditoriaSolicitada(request) {
  const pedida = String(
    request?.query?.areaSistema ?? request?.query?.area ?? "",
  ).trim().toUpperCase();
  if (!["ODONTOLOGIA", "HARMONIZACAO", "AMBAS"].includes(pedida)) return null;
  const permitidas = request?.usuario?.areasPermitidas;
  const temAmbas = !Array.isArray(permitidas) || permitidas.length === 0
    || (permitidas.includes("ODONTOLOGIA") && permitidas.includes("HARMONIZACAO"));
  if (pedida === "AMBAS") return temAmbas ? "AMBAS" : null;
  if (Array.isArray(permitidas) && permitidas.length && !permitidas.includes(pedida)) return null;
  return pedida;
}

export async function listarAuditorias(
  request,
  response,
) {
  try {
    const pagina =
      converterInteiro({
        valor:
          request.query
            .pagina,

        padrao:
          1,

        minimo:
          1,

        maximo:
          100000,
      });

    const limite =
      converterInteiro({
        valor:
          request.query
            .limite,

        padrao:
          30,

        minimo:
          1,

        maximo:
          100,
      });

    const busca =
      normalizarTexto(
        request.query
          .busca,
      );

    const modulo =
      normalizarTexto(
        request.query
          .modulo,
      );

    const acao =
      normalizarTexto(
        request.query
          .acao,
      );

    const usuarioId =
      normalizarTexto(
        request.query
          .usuarioId,
      );

    const inicio =
      converterData(
        request.query
          .inicio,
        "inicio",
      );

    const fim =
      converterData(
        request.query
          .fim,
        "fim",
      );

    if (
      inicio &&
      fim &&
      inicio > fim
    ) {
      throw criarErro(
        "A data inicial não pode ser maior que a data final.",
      );
    }

    const areaPedida = areaAuditoriaSolicitada(request);
    const areaSistema = areaPedida === "AMBAS"
      ? null
      : areaPedida || obterAreaAtivaContexto();
    const where = {};
    const modulosPermitidos = modulosAuditoriaDaArea(areaSistema);
    if (areaSistema) {
      const exclusivosOutra = Object.entries(MODULOS_EXCLUSIVOS_AREA)
        .filter(([area]) => area !== areaSistema)
        .flatMap(([, modulos]) => modulos);
      if (exclusivosOutra.length) {
        where.modulo = { notIn: exclusivosOutra };
      }
      // Coluna areaSistema (varredura 5): área ativa + legado sem
      // área; o legado com área só em dadosNovos ainda é filtrado na
      // leitura por auditoriaVisivelNaArea.
      where.AND = [
        ...(where.AND || []),
        { OR: [{ areaSistema }, { areaSistema: null }] },
      ];
    }

    if (modulo) {
      // Código ou rótulo da tela ("Contas pagar") resolvem para o
      // mesmo módulo (varredura 16). Não restringe no banco: o
      // legado gravado como FINANCEIRO em rota específica e a
      // entrada única com reversão só casam na leitura em memória
      // (registroAuditoriaCorrespondeModulo, fonte única).
      const moduloNormalizado = normalizarModuloAuditoria(modulo);
      if (areaSistema && !modulosPermitidos.includes(moduloNormalizado)) {
        return response.json({
          auditorias: [],
          modulosDisponiveis: modulosPermitidos,
          modulosDisponiveisRotulos: modulosPermitidos.map((codigo) => ({
            valor: codigo,
            rotulo: rotuloModuloAuditoria(codigo) || codigo,
          })),
          areaSistema,
          filtroArea: montarFiltroAreaAuditoria(areaPedida || areaSistema),
          paginacao: { pagina, limite, total: 0, totalPaginas: 1 },
        });
      }
      delete where.modulo;
    }

    if (acao) {
      where.acao =
        acao.toUpperCase();
    }

    if (usuarioId) {
      where.usuarioId =
        usuarioId;
    }

    if (
      inicio ||
      fim
    ) {
      where.createdAt = {};

      if (inicio) {
        where.createdAt.gte =
          inicio;
      }

      if (fim) {
        where.createdAt.lte =
          fim;
      }
    }

    // Busca sem acento e legado com área só em dadosNovos são
    // filtrados em memória ANTES de paginar (varredura 11): antes
    // a página vinha curta e o total contava registro de outra
    // área que depois sumia da lista.
    const encontradas = await prisma.auditoria.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    let filtradas = encontradas.filter(
      (registro) => auditoriaVisivelNaArea(registro, areaSistema),
    );
    if (modulo) {
      filtradas = filtradas.filter(
        (registro) => registroAuditoriaCorrespondeModulo(registro, modulo),
      );
    }
    if (busca) {
      // Busca precisa (varredura 17): palavra/prefixo e valor
      // exato nos campos relevantes, sem substring numérica solta.
      filtradas = filtradas.filter(
        (registro) => registroCorrespondeBuscaAuditoria(registro, busca),
      );
    }
    const total = filtradas.length;
    const auditorias = filtradas.slice((pagina - 1) * limite, pagina * limite);

    return response.json({
      auditorias: auditorias.map(
        (registro) => enriquecerAuditoria(registro, areaSistema),
      ),
      modulosDisponiveis: modulosPermitidos,
      modulosDisponiveisRotulos: modulosPermitidos.map((codigo) => ({
        valor: codigo,
        rotulo: rotuloModuloAuditoria(codigo) || codigo,
      })),
      areaSistema,
      filtroArea: montarFiltroAreaAuditoria(areaPedida || areaSistema),

      paginacao: {
        pagina,
        limite,
        total,

        totalPaginas:
          Math.max(
            1,
            Math.ceil(
              total /
                limite,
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

export async function buscarAuditoria(
  request,
  response,
) {
  try {
    const auditoria =
      await prisma.auditoria.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!auditoria || !auditoriaVisivelNaArea(auditoria, obterAreaAtivaContexto())) {
      throw criarErro(
        "Registro de auditoria não encontrado.",
        404,
      );
    }

    return response.json({
      ...enriquecerAuditoria(auditoria, obterAreaAtivaContexto()),
      filtroArea: montarFiltroAreaAuditoria(obterAreaAtivaContexto()),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}