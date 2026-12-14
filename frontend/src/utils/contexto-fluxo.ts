// Contexto que acompanha o paciente entre as telas dos módulos
// (paciente → agenda → evolução → orçamento → conta → receber).
// Sempre pré-preenchido e editável na tela de destino — nenhuma
// tela única de atendimento.
//
// Varredura 6: IDs internos (pacienteId, procedimentoId...) não
// viajam mais na query da URL. O contexto fica no sessionStorage
// da aba e a URL carrega só um código opaco de referência
// (?aba=orcamentos&novo=1&ctx=...), além do código público do
// paciente no caminho (/pacientes/123). Link antigo com IDs na
// query continua sendo lido (compatibilidade), mas nenhum link
// novo expõe ID interno. Se o contexto se perder (link aberto em
// outra aba/sessão), a tela de destino abre normal, só sem o
// pré-preenchimento — nada quebra.

export interface ContextoFluxo {
  pacienteId?: string;
  pacienteNome?: string;
  procedimentoId?: string;
  procedimentoNome?: string;
  valor?: string;
  data?: string;
  profissionalId?: string;
  agendamentoId?: string;
  orcamentoId?: string;
  contaId?: string;
}

const CHAVES: Array<keyof ContextoFluxo> = [
  "pacienteId",
  "pacienteNome",
  "procedimentoId",
  "procedimentoNome",
  "valor",
  "data",
  "profissionalId",
  "agendamentoId",
  "orcamentoId",
  "contaId",
];

const CHAVE_ARMAZENAMENTO = "dm-clinic:contexto-fluxo";
const VALIDADE_MS = 60 * 60 * 1000;
const MAXIMO_ENTRADAS = 24;

interface EntradaContexto {
  contexto: ContextoFluxo;
  criadoEm: number;
}

type MapaContextos = Record<string, EntradaContexto>;

function lerMapa(): MapaContextos {
  try {
    const bruto = window.sessionStorage.getItem(CHAVE_ARMAZENAMENTO);
    if (!bruto) return {};
    const mapa = JSON.parse(bruto) as MapaContextos;
    return mapa && typeof mapa === "object" ? mapa : {};
  } catch {
    return {};
  }
}

function gravarMapa(mapa: MapaContextos) {
  try {
    window.sessionStorage.setItem(
      CHAVE_ARMAZENAMENTO,
      JSON.stringify(mapa),
    );
  } catch {
    // Sem sessionStorage (modo restrito): a navegação segue sem o
    // pré-preenchimento, como um link limpo comum.
  }
}

// Código de referência determinístico do contexto+destino: o mesmo
// link gerado em renders repetidos aponta para a mesma entrada, e
// links diferentes (linhas de uma lista) não se sobrescrevem.
function codigoReferencia(destino: string, contexto: ContextoFluxo): string {
  const texto = `${destino}|${JSON.stringify(contexto)}`;
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    h1 = ((h1 * 33) ^ codigo) >>> 0;
    h2 = ((h2 * 31) + codigo) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

function guardarContexto(
  destino: string,
  contexto: ContextoFluxo,
): string | null {
  const limpo: ContextoFluxo = {};
  for (const chave of CHAVES) {
    const valor = contexto[chave];
    if (valor) limpo[chave] = String(valor);
  }
  if (!Object.keys(limpo).length) return null;

  const referencia = codigoReferencia(destino, limpo);
  const agora = Date.now();
  const mapa = lerMapa();
  mapa[referencia] = { contexto: limpo, criadoEm: agora };

  // Poda: vencidos fora e no máximo as entradas mais recentes.
  const entradas = Object.entries(mapa)
    .filter(([, entrada]) => agora - entrada.criadoEm < VALIDADE_MS)
    .sort((a, b) => b[1].criadoEm - a[1].criadoEm)
    .slice(0, MAXIMO_ENTRADAS);
  gravarMapa(Object.fromEntries(entradas));
  return referencia;
}

export function lerContextoFluxo(
  parametros: URLSearchParams,
): ContextoFluxo {
  const contexto: ContextoFluxo = {};

  // Contexto guardado na aba (links novos, URL limpa).
  const referencia = parametros.get("ctx");
  if (referencia) {
    const entrada = lerMapa()[referencia];
    if (entrada && Date.now() - entrada.criadoEm < VALIDADE_MS) {
      Object.assign(contexto, entrada.contexto);
    }
  }

  // Compatibilidade: link antigo com o contexto na query continua
  // funcionando (e tem prioridade, pois foi o que o link pediu).
  for (const chave of CHAVES) {
    const valor = parametros.get(chave);
    if (valor) contexto[chave] = valor;
  }
  return contexto;
}

export function montarUrlFluxo(
  caminho: string,
  contexto: ContextoFluxo & { aba?: string; novo?: boolean },
): string {
  const { aba, novo, ...resto } = contexto;
  const parametros = new URLSearchParams();
  if (aba) parametros.set("aba", aba);
  if (novo) parametros.set("novo", "1");
  const referencia = guardarContexto(caminho, resto);
  if (referencia) parametros.set("ctx", referencia);
  const consulta = parametros.toString();
  return consulta ? `${caminho}?${consulta}` : caminho;
}

// `identificadorPaciente` é o que vai no caminho: código público
// quando a tela já tem o paciente carregado; o id interno também é
// aceito (link antigo) e a ficha troca a URL pelo código ao abrir.
export function urlAgendaPaciente(contexto: ContextoFluxo) {
  return montarUrlFluxo("/agenda", { ...contexto, novo: true });
}

export function urlEvolucaoPaciente(
  identificadorPaciente: string,
  contexto: ContextoFluxo = {},
) {
  // Aba da ficha: harmonização usa "prontuario"; odontologia aceita
  // "evolucao" e "prontuario" (mapeados na tela do paciente).
  return montarUrlFluxo(`/pacientes/${identificadorPaciente}`, {
    ...contexto,
    aba: "prontuario",
    novo: true,
  });
}

export function urlOrcamentoPaciente(
  identificadorPaciente: string,
  contexto: ContextoFluxo = {},
) {
  return montarUrlFluxo(`/pacientes/${identificadorPaciente}`, {
    ...contexto,
    aba: "orcamentos",
    novo: true,
  });
}

export function urlFinanceiroPaciente(
  identificadorPaciente: string,
  contexto: ContextoFluxo = {},
) {
  return montarUrlFluxo(`/pacientes/${identificadorPaciente}`, {
    ...contexto,
    aba: "financeiro",
  });
}

export function urlReceberGestao(contexto: ContextoFluxo = {}) {
  return montarUrlFluxo("/financeiro", { ...contexto, aba: "receber" });
}
