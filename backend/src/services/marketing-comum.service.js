// Base comum do módulo Marketing (primeira entrega da configuração):
// erros sempre em pt-BR legível com codigo/mensagem/acao, subpermissões
// reaproveitando Usuario.modulosPermitidos e máscara de valores/leads.
//
// Regras fechadas com Diego:
// - sincronização só manual (nenhum agendamento automático aqui);
// - janela de atribuição de 30 dias, declarada na configuração;
// - o sistema nunca cria nem edita campanha na Meta (só leitura);
// - token nunca aparece em resposta, erro ou log.

export const ATRIBUICAO_DIAS = 30;

export const SUBPERMISSOES_MARKETING = {
  visao: "MARKETING_VISAO",
  investimento: "MARKETING_INVESTIMENTO",
  leads: "MARKETING_LEADS",
  configuracao: "MARKETING_CONFIGURACAO",
};

// Erro do módulo já traduzido para a clínica. `mensagem` diz o que
// aconteceu, `acao` diz o que fazer; `codigo` é estável para a tela.
// Nunca carrega token nem a mensagem crua (em inglês) da Meta.
export class ErroMarketing extends Error {
  constructor({ codigo, mensagem, acao, status = 400 }) {
    super(mensagem);
    this.name = "ErroMarketing";
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.acao = acao;
    this.status = status;
  }

  paraResposta() {
    return {
      // `erro` mantido para compatibilidade com a tela atual.
      erro: this.mensagem,
      codigo: this.codigo,
      mensagem: this.mensagem,
      acao: this.acao,
    };
  }

  paraRegistro(quando = new Date()) {
    return {
      codigo: this.codigo,
      mensagem: this.mensagem,
      acao: this.acao,
      quando: new Date(quando).toISOString(),
    };
  }
}

export const ERROS_MARKETING = {
  tokenIlegivel: () =>
    new ErroMarketing({
      codigo: "TOKEN_ILEGIVEL",
      mensagem:
        "O token salvo da Meta não pôde ser lido. A conexão está pausada e nenhum dado foi apagado.",
      acao:
        "Reconecte a conta colando um novo token de usuário de sistema gerado na Meta.",
    }),

  tokenInvalido: () =>
    new ErroMarketing({
      codigo: "TOKEN_INVALIDO",
      mensagem: "Token da Meta expirado ou inválido.",
      acao:
        "Gere um novo token de usuário de sistema na Meta e reconecte a conta de anúncios.",
    }),

  naoConectado: () =>
    new ErroMarketing({
      codigo: "NAO_CONECTADO",
      mensagem: "A Meta ainda não foi conectada nesta clínica.",
      acao:
        "Na configuração do Marketing, cole o token de usuário de sistema e conecte a conta de anúncios.",
    }),

  contaNaoSelecionada: () =>
    new ErroMarketing({
      codigo: "CONTA_NAO_SELECIONADA",
      mensagem: "Conta de anúncios da Meta ainda não selecionada.",
      acao: "Selecione a conta de anúncios na configuração do Marketing.",
    }),

  contaNaoEncontrada: () =>
    new ErroMarketing({
      codigo: "CONTA_NAO_ENCONTRADA",
      mensagem: "A Meta não encontrou essa conta de anúncios.",
      acao:
        "Confira se o ID está certo (só números, sem o act_) e se é a conta da clínica.",
    }),

  semPermissaoMeta: () =>
    new ErroMarketing({
      codigo: "SEM_PERMISSAO_META",
      mensagem: "Sem permissão na conta de anúncios da Meta.",
      acao:
        "Confira se o usuário de sistema tem acesso à conta e às permissões ads_read e leads_retrieval.",
    }),

  limiteMeta: () =>
    new ErroMarketing({
      codigo: "LIMITE_META",
      mensagem: "A Meta limitou as consultas por alguns minutos.",
      acao: "Aguarde alguns minutos e tente de novo; nada foi apagado.",
      status: 429,
    }),

  metaRecusou: () =>
    new ErroMarketing({
      codigo: "META_RECUSOU",
      mensagem: "A Meta recusou a consulta.",
      acao:
        "Confira a conta de anúncios e as permissões do usuário de sistema e tente de novo.",
    }),

  redeMeta: () =>
    new ErroMarketing({
      codigo: "REDE_META",
      mensagem: "Não foi possível falar com a Meta agora (rede).",
      acao: "Tente de novo em alguns minutos; nada foi salvo nem apagado.",
      status: 502,
    }),

  chaveCriptografiaAusente: () =>
    new ErroMarketing({
      codigo: "CHAVE_CRIPTOGRAFIA_AUSENTE",
      mensagem:
        "A chave de proteção dos tokens não está configurada no servidor.",
      acao:
        "Peça ao responsável pelo servidor para configurar a chave de proteção e tente conectar de novo.",
      status: 500,
    }),

  dadosConexaoInvalidos: (mensagem, acao) =>
    new ErroMarketing({
      codigo: "DADOS_CONEXAO_INVALIDOS",
      mensagem,
      acao,
    }),

  oauthNaoConfigurado: () =>
    new ErroMarketing({
      codigo: "OAUTH_NAO_CONFIGURADO",
      mensagem:
        "A conexão pelo botão do Facebook não está configurada no servidor.",
      acao: "Use a conexão por token de usuário de sistema.",
    }),

  oauthInvalido: () =>
    new ErroMarketing({
      codigo: "OAUTH_INVALIDO",
      mensagem: "A autorização da Meta não pôde ser confirmada.",
      acao: "Tente conectar de novo ou use o token de usuário de sistema.",
    }),

  semPermissao: (detalhe) =>
    new ErroMarketing({
      codigo: "SEM_PERMISSAO",
      mensagem: "Você não possui permissão para esta parte do Marketing.",
      acao: detalhe
        ? `Peça ao administrador da clínica a permissão ${detalhe}.`
        : "Peça ao administrador da clínica para liberar o Marketing no seu usuário.",
      status: 403,
    }),

  naoEncontrado: (mensagem) =>
    new ErroMarketing({
      codigo: "NAO_ENCONTRADO",
      mensagem,
      acao: "Atualize a tela e tente de novo.",
      status: 404,
    }),

  interno: () =>
    new ErroMarketing({
      codigo: "ERRO_INTERNO_MARKETING",
      mensagem: "Não foi possível concluir a operação no Marketing.",
      acao: "Tente de novo em alguns minutos; nenhum dado foi apagado.",
      status: 500,
    }),
};

// Qualquer erro que chegue à rota vira ErroMarketing: erro já traduzido
// passa intacto; erro com status/mensagem pt-BR conhecida do próprio
// módulo (ex.: anúncio não encontrado) é embrulhado; o resto (erro cru
// de biblioteca, inglês da Meta, falha de banco) vira mensagem genérica
// pt-BR — nunca vaza texto cru nem token para a tela ou para o log.
export function normalizarErroMarketing(error) {
  if (error instanceof ErroMarketing) return error;

  if (error instanceof TypeError) {
    // fetch sem rede lança TypeError ("fetch failed").
    return ERROS_MARKETING.redeMeta();
  }

  const status = Number(error?.status || 0);
  if (status === 404 && error?.message) {
    return ERROS_MARKETING.naoEncontrado(String(error.message));
  }

  return ERROS_MARKETING.interno();
}

// ---------------------------------------------------------------------
// Subpermissões do Marketing sobre Usuario.modulosPermitidos.
//
// - ADMIN: tudo.
// - Legado "MARKETING": visão + investimento + leads (não configuração).
// - Subpermissões individuais somam com o legado.
// - Sem "MARKETING" e sem nenhuma subpermissão: sem acesso.
// ---------------------------------------------------------------------
export function permissoesMarketingUsuario(usuario) {
  if (usuario?.perfil === "ADMIN") {
    return {
      visao: true,
      investimento: true,
      leads: true,
      configuracao: true,
    };
  }

  const modulos = new Set(
    (Array.isArray(usuario?.modulosPermitidos)
      ? usuario.modulosPermitidos
      : []
    )
      .map((item) => String(item || "").trim().toUpperCase())
      .filter(Boolean),
  );

  const legado = modulos.has("MARKETING");

  return {
    visao: legado || modulos.has(SUBPERMISSOES_MARKETING.visao),
    investimento:
      legado || modulos.has(SUBPERMISSOES_MARKETING.investimento),
    leads: legado || modulos.has(SUBPERMISSOES_MARKETING.leads),
    configuracao: modulos.has(SUBPERMISSOES_MARKETING.configuracao),
  };
}

export function temAcessoMarketing(permissoes) {
  return Boolean(
    permissoes?.visao ||
      permissoes?.investimento ||
      permissoes?.leads ||
      permissoes?.configuracao,
  );
}

// Guard de rota: exige uma subpermissão específica (configuração, por
// exemplo). A resposta 403 segue o mesmo formato codigo/mensagem/acao.
export function exigirPermissaoMarketing(chave) {
  return (request, response, next) => {
    const permissoes = permissoesMarketingUsuario(request.usuario);
    request.permissoesMarketing = permissoes;

    if (!permissoes[chave]) {
      const erro = ERROS_MARKETING.semPermissao(
        SUBPERMISSOES_MARKETING[chave],
      );
      return response.status(erro.status).json(erro.paraResposta());
    }

    return next();
  };
}

// Guard das telas de dados: quem tem visão, investimento ou leads entra;
// o que falta é mascarado na resposta (ver mascararDadosMarketing).
// Só configuração, sem nenhuma das três, não vê dados.
export function exigirAcessoDadosMarketing(request, response, next) {
  const permissoes = permissoesMarketingUsuario(request.usuario);
  request.permissoesMarketing = permissoes;

  if (!permissoes.visao && !permissoes.investimento && !permissoes.leads) {
    const erro = ERROS_MARKETING.semPermissao(
      SUBPERMISSOES_MARKETING.visao,
    );
    return response.status(erro.status).json(erro.paraResposta());
  }

  return next();
}

// Guard do status da conexão: qualquer acesso ao Marketing pode saber
// se está conectado (sem valores e sem leads).
export function exigirAcessoMarketing(request, response, next) {
  const permissoes = permissoesMarketingUsuario(request.usuario);
  request.permissoesMarketing = permissoes;

  if (!temAcessoMarketing(permissoes)) {
    const erro = ERROS_MARKETING.semPermissao();
    return response.status(erro.status).json(erro.paraResposta());
  }

  return next();
}

// ---------------------------------------------------------------------
// Máscara de dados: sem MARKETING_INVESTIMENTO, nenhum valor monetário
// sai (investimento, CPL/CPC/CPM, orçamentos, receita, retorno); sem
// MARKETING_LEADS, nenhuma contagem de leads sai. A máscara é recursiva
// por nome de campo e troca o valor por null (a tela mostra "—").
// ---------------------------------------------------------------------
const PADRAO_CAMPO_INVESTIMENTO =
  /investimento|custo|cpl|cpc|cpm|orcamento|receita|retorno|roas|gasto|spend|ticket/i;
const PADRAO_CAMPO_LEADS = /lead/i;

export function mascararDadosMarketing(dados, permissoes) {
  if (permissoes?.investimento && permissoes?.leads) return dados;

  const mascarar = (valor) => {
    if (Array.isArray(valor)) return valor.map(mascarar);
    if (!valor || typeof valor !== "object") return valor;
    if (valor instanceof Date) return valor;

    const copia = {};
    for (const [chave, item] of Object.entries(valor)) {
      const mascarado =
        (!permissoes?.investimento &&
          PADRAO_CAMPO_INVESTIMENTO.test(chave)) ||
        (!permissoes?.leads &&
          // CPL também entrega a contagem (leads = investimento / CPL).
          (PADRAO_CAMPO_LEADS.test(chave) || /cpl/i.test(chave)));
      if (!mascarado) {
        copia[chave] = mascarar(item);
      } else if (
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        ("atual" in item || "anterior" in item)
      ) {
        // Comparativo: mantém o formato {atual, anterior,
        // variacaoPercentual}, tudo null (a tela mostra "—").
        copia[chave] = {
          ...mascarar(item),
          atual: null,
          anterior: null,
          variacaoPercentual: null,
        };
      } else {
        copia[chave] = null;
      }
    }
    return copia;
  };

  return mascarar(dados);
}

// ---------------------------------------------------------------------
// Catálogo atual × histórico (fase 2).
//
// A sincronização manual grava o snapshot dos IDs que a Meta
// devolveu (campanhas/conjuntos/anúncios). "Atual" = está no
// snapshot; "histórico" = está no banco e fora do snapshot
// (arquivado ou de conta anterior). Sem snapshot ainda, nada é
// histórico provado: o padrão é "todos" e pedir "atual" também
// mostra tudo (nunca esconde dado por falta de snapshot).
// ---------------------------------------------------------------------
export const FILTROS_CATALOGO = ["atual", "historico", "todos"];

export function temSnapshotCatalogo(integracao) {
  return Boolean(integracao?.snapshotCatalogoMetaEm);
}

export function resolverFiltroCatalogo(integracao, filtroPedido) {
  const pedido = String(filtroPedido || "").trim().toLowerCase();
  if (FILTROS_CATALOGO.includes(pedido)) return pedido;
  return temSnapshotCatalogo(integracao) ? "atual" : "todos";
}

function conjuntoIds(valor) {
  return new Set(
    (Array.isArray(valor) ? valor : []).map((item) => String(item)),
  );
}

export function idsAtuaisCatalogo(integracao) {
  return {
    campanhas: conjuntoIds(integracao?.campanhasAtuaisMetaIds),
    conjuntos: conjuntoIds(integracao?.conjuntosAtuaisMetaIds),
    anuncios: conjuntoIds(integracao?.anunciosAtuaisMetaIds),
  };
}

// Um objeto (pelo metaId) pertence ao filtro? Sem snapshot, "atual"
// e "todos" incluem tudo e "historico" não inclui nada.
export function pertenceAoCatalogo(metaId, idsAtuais, filtro, snapshotExiste) {
  if (filtro === "todos") return true;
  if (!snapshotExiste) return filtro === "atual";
  const atual = metaId != null && idsAtuais.has(String(metaId));
  return filtro === "atual" ? atual : !atual;
}

export function filtrarPorCatalogo(itens, idsAtuais, filtro, snapshotExiste) {
  return (itens || []).filter((item) =>
    pertenceAoCatalogo(item?.metaId, idsAtuais, filtro, snapshotExiste),
  );
}

// Bloco `catalogo` das respostas: filtro aplicado, quando o
// snapshot foi tirado e os totais de campanhas atual × histórico
// (contagens por nível vão em `contagens`, para a tela montar os
// rótulos das três tabelas sem nova consulta).
export function montarRespostaCatalogo({ integracao, filtro, estrutura }) {
  const snapshotExiste = temSnapshotCatalogo(integracao);
  const ids = idsAtuaisCatalogo(integracao);
  const contar = (itens, conjunto) => {
    const atual = filtrarPorCatalogo(itens, conjunto, "atual", snapshotExiste)
      .length;
    return { atual, historico: (itens || []).length - atual };
  };
  const campanhas = contar(estrutura?.campanhas, ids.campanhas);
  const conjuntos = contar(estrutura?.conjuntos, ids.conjuntos);
  const anuncios = contar(estrutura?.anuncios, ids.anuncios);

  return {
    filtro,
    snapshotEm: integracao?.snapshotCatalogoMetaEm
      ? new Date(integracao.snapshotCatalogoMetaEm).toISOString()
      : null,
    totais: { atual: campanhas.atual, historico: campanhas.historico },
    contagens: {
      atual: {
        campanhas: campanhas.atual,
        conjuntos: conjuntos.atual,
        anuncios: anuncios.atual,
      },
      historico: {
        campanhas: campanhas.historico,
        conjuntos: conjuntos.historico,
        anuncios: anuncios.historico,
      },
    },
  };
}

// Dinheiro da fase 2 sai em centavos inteiros (sem quebrar os
// campos antigos em reais). Sem dado ou divisão por zero: null,
// nunca 0 inventado (a tela mostra "—").
export function paraCentavos(valorReais) {
  const numero = Number(valorReais ?? 0);
  return Number.isFinite(numero) ? Math.round(numero * 100) : null;
}

export function centavosPorUnidade(totalCentavos, quantidade) {
  if (totalCentavos == null || !quantidade) return null;
  return Math.round(totalCentavos / quantidade);
}

export function variacaoPercentual(atual, anterior) {
  if (atual == null || anterior == null || anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 10000) / 100;
}

export function montarComparativoKpi(atual, anterior) {
  return {
    atual: atual ?? null,
    anterior: anterior ?? null,
    variacaoPercentual: variacaoPercentual(atual, anterior),
  };
}
