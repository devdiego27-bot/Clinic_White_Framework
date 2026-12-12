import {
  extrairDataPuraISO,
  hojeSaoPauloISO,
} from "../utils/data-calendario.js";

// Lógica do módulo Laboratório de Prótese (framework multi-clínica).
//
// Regras de negócio puras (sem acesso a banco): o controller usa estas
// funções para validar transições de status, calcular atraso e resolver as
// datas automáticas, e o Prisma só entra para buscar/gravar os registros.
// Manter as regras aqui permite testá-las sem banco real, como no
// ortodontia.service.js.

function criarErroServico(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

export const TIPOS_TRABALHO_PROTESE = [
  "COROA",
  "PONTE_FIXA",
  "PROTESE_TOTAL",
  "PROTESE_PARCIAL_REMOVIVEL",
  "PROTESE_SOBRE_IMPLANTE",
  "FACETA_LENTE",
  "APARELHO",
  "OUTRO",
];

export const STATUS_PEDIDO_PROTESE = [
  "AGUARDANDO_ENVIO",
  "ENVIADO",
  "EM_PRODUCAO",
  "RECEBIDO",
  "INSTALADO",
  "REFEITO",
  "CANCELADO",
];

// Transições permitidas por status atual. CANCELADO é terminal; INSTALADO
// só pode voltar para REFEITO (retrabalho depois da entrega ao paciente).
// Reenviar o mesmo status é tratado como "sem mudança" pelo controller e
// não entra nesta tabela.
export const TRANSICOES_STATUS_PEDIDO = {
  AGUARDANDO_ENVIO: ["ENVIADO", "CANCELADO"],
  ENVIADO: ["EM_PRODUCAO", "RECEBIDO", "CANCELADO"],
  EM_PRODUCAO: ["RECEBIDO", "CANCELADO"],
  RECEBIDO: ["INSTALADO", "REFEITO", "CANCELADO"],
  INSTALADO: ["REFEITO"],
  REFEITO: ["ENVIADO", "EM_PRODUCAO", "CANCELADO"],
  CANCELADO: [],
};

// Status em que o trabalho ainda está com o laboratório (ou a caminho):
// são os que podem ficar atrasados em relação ao prazo prometido.
export const STATUS_AGUARDANDO_LABORATORIO = [
  "AGUARDANDO_ENVIO",
  "ENVIADO",
  "EM_PRODUCAO",
  "REFEITO",
];

const ROTULOS_STATUS = {
  AGUARDANDO_ENVIO: "Aguardando envio",
  ENVIADO: "Enviado ao laboratório",
  EM_PRODUCAO: "Em produção",
  RECEBIDO: "Recebido",
  INSTALADO: "Instalado",
  REFEITO: "Refeito (retrabalho)",
  CANCELADO: "Cancelado",
};

export function rotuloStatusPedido(status) {
  return ROTULOS_STATUS[status] || status;
}

// Valida a transição de status. Mesmo status = sem mudança (permitido,
// sem gerar histórico). Qualquer outra fora da tabela lança 400 com a
// explicação em português.
export function validarTransicaoStatus(statusAtual, statusNovo) {
  if (statusNovo === statusAtual) {
    return;
  }

  const permitidas = TRANSICOES_STATUS_PEDIDO[statusAtual] || [];

  if (!permitidas.includes(statusNovo)) {
    throw criarErroServico(
      `Não é possível mudar o pedido de "${rotuloStatusPedido(statusAtual)}" para "${rotuloStatusPedido(statusNovo)}".`,
    );
  }
}

// Pedido cancelado não aceita edição de campos; instalado também não
// (só a transição para REFEITO, validada à parte).
export function validarPedidoEditavel(pedido) {
  if (!pedido) {
    throw criarErroServico("Pedido de prótese não encontrado.", 404);
  }

  if (pedido.status === "CANCELADO") {
    throw criarErroServico(
      "O pedido de prótese está cancelado e não pode ser alterado.",
    );
  }

  if (pedido.status === "INSTALADO") {
    throw criarErroServico(
      "O pedido de prótese já foi instalado e não pode ser alterado. Para retrabalho, mude o status para refeito.",
    );
  }
}

// O paciente precisa estar na área de Odontologia para ter pedido de
// prótese. `paciente` vem com `areasAtendimento` (lista de
// { areaSistema }) — quando a lista está vazia, o paciente ainda não foi
// classificado por área e o pedido é permitido (mesma regra da ortodontia).
export function validarPacienteOdontologiaProtese(paciente) {
  if (!paciente) {
    throw criarErroServico("Paciente não encontrado.", 404);
  }

  const areas = Array.isArray(paciente.areasAtendimento)
    ? paciente.areasAtendimento.map((area) => area?.areaSistema)
    : [];

  if (areas.length > 0 && !areas.includes("ODONTOLOGIA")) {
    throw criarErroServico(
      "O paciente não está na área de Odontologia e não pode ter pedido de prótese.",
    );
  }
}

// Atrasado: prazo prometido já passou (dia anterior a hoje) e o trabalho
// ainda não foi recebido. Prazo de hoje não é atraso. O prazo é data
// pura (parte AAAA-MM-DD do valor gravado) e "hoje" é o dia em
// America/Sao_Paulo — comparar em UTC marcava atraso na noite anterior
// (22h em Brasília já é o dia seguinte em UTC).
export function pedidoEstaAtrasado(pedido, agora = new Date()) {
  if (!pedido?.prazoEntrega) {
    return false;
  }

  if (!STATUS_AGUARDANDO_LABORATORIO.includes(pedido.status)) {
    return false;
  }

  const prazo = extrairDataPuraISO(pedido.prazoEntrega);
  if (!prazo) {
    return false;
  }

  return prazo < hojeSaoPauloISO(agora);
}

// Datas automáticas da transição de status. Devolve só os campos que
// mudam (Date ou null); campo ausente = não mexer.
// - ENVIADO: preenche dataEnvio se ainda não houver (reenvio após
//   retrabalho atualiza a data de envio).
// - RECEBIDO: preenche dataRecebimento.
// - INSTALADO: preenche dataInstalacao.
// - REFEITO: limpa recebimento e instalação (o trabalho voltou ao lab).
export function resolverDatasTransicao(pedido, statusNovo, agora = new Date()) {
  const datas = {};

  if (statusNovo === "ENVIADO") {
    datas.dataEnvio = agora;
  }

  if (statusNovo === "RECEBIDO") {
    datas.dataRecebimento = agora;
  }

  if (statusNovo === "INSTALADO") {
    datas.dataInstalacao = agora;
  }

  if (statusNovo === "REFEITO") {
    datas.dataRecebimento = null;
    datas.dataInstalacao = null;
  }

  return datas;
}
