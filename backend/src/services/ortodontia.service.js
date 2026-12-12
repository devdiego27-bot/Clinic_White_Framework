// Lógica do módulo Acompanhamento Ortodôntico (framework multi-clínica).
//
// Regras de negócio puras (sem acesso a banco): o controller usa estas
// funções para validar transições e calcular o próximo retorno, e o Prisma
// só entra para buscar/gravar os registros. Manter as regras aqui permite
// testá-las sem banco real, como no whatsapp.service.js.

function criarErroServico(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

export const TIPOS_TRATAMENTO_ORTODONTICO = [
  "APARELHO_FIXO",
  "ALINHADORES",
];

export const STATUS_TRATAMENTO_ORTODONTICO = [
  "ATIVO",
  "PAUSADO",
  "FINALIZADO",
];

export const STATUS_MANUTENCAO_ORTODONTICA = [
  "AGENDADA",
  "REALIZADA",
  "FALTOU",
];

// Status que contam como "tratamento em aberto": no máximo um por paciente.
export const STATUS_TRATAMENTO_ABERTO = ["ATIVO", "PAUSADO"];

// Data pura (AAAA-MM-DD) de um instante no fuso de Brasília.
export function dataPuraBrasilia(instante = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante);
}

// Próximo retorno: a menor manutenção AGENDADA de hoje em diante.
// A data da manutenção é data pura (meio-dia UTC): comparar com o
// instante "agora" fazia a manutenção DO DIA sumir do próximo retorno
// depois das 09:00 de Brasília. Compara a parte literal da data com
// hoje em Brasília.
export function calcularProximoRetorno(manutencoes, agora = new Date()) {
  const lista = Array.isArray(manutencoes) ? manutencoes : [];
  const hoje = dataPuraBrasilia(agora);

  const futuras = lista
    .filter((manutencao) => manutencao?.status === "AGENDADA")
    .map((manutencao) => new Date(manutencao.data))
    .filter(
      (data) =>
        !Number.isNaN(data.getTime()) &&
        data.toISOString().slice(0, 10) >= hoje,
    )
    .sort((a, b) => a.getTime() - b.getTime());

  return futuras[0] || null;
}

// Um paciente só pode ter um tratamento em aberto (ATIVO ou PAUSADO).
// `tratamentos` é a lista de tratamentos existentes do paciente (com
// `status`). Lança 400 quando já existe um em aberto.
export function validarPodeCriarTratamento(tratamentos) {
  const lista = Array.isArray(tratamentos) ? tratamentos : [];

  const aberto = lista.find((tratamento) =>
    STATUS_TRATAMENTO_ABERTO.includes(tratamento?.status),
  );

  if (aberto) {
    throw criarErroServico(
      "O paciente já possui um tratamento ortodôntico ativo ou pausado. Finalize o tratamento atual antes de iniciar outro.",
    );
  }
}

// O paciente precisa estar na área de Odontologia para iniciar um
// tratamento ortodôntico. `paciente` vem com `areasAtendimento` (lista de
// { areaSistema }) — quando a lista está vazia, o paciente ainda não foi
// classificado por área e o tratamento é permitido.
export function validarPacienteOdontologia(paciente) {
  if (!paciente) {
    throw criarErroServico("Paciente não encontrado.", 404);
  }

  const areas = Array.isArray(paciente.areasAtendimento)
    ? paciente.areasAtendimento.map((area) => area?.areaSistema)
    : [];

  if (areas.length > 0 && !areas.includes("ODONTOLOGIA")) {
    throw criarErroServico(
      "O paciente não está na área de Odontologia e não pode iniciar um tratamento ortodôntico.",
    );
  }
}

// Troca de tipo: ir para APARELHO_FIXO com trocas de alinhador registradas
// não faz sentido — as trocas pertencem a um tratamento com alinhadores.
export function validarTrocaTipo(tipoAtual, tipoNovo, totalTrocasAlinhador) {
  if (
    tipoNovo === "APARELHO_FIXO" &&
    tipoAtual !== "APARELHO_FIXO" &&
    Number(totalTrocasAlinhador) > 0
  ) {
    throw criarErroServico(
      "Não é possível mudar o tratamento para aparelho fixo porque já existem trocas de alinhador registradas.",
    );
  }
}

// Finalização: FINALIZADO preenche finalizadoEm com agora; voltar para
// ATIVO ou PAUSADO limpa finalizadoEm. Devolve o valor a gravar (Date,
// null ou undefined quando nada muda).
export function resolverFinalizadoEm(statusAtual, statusNovo, agora = new Date()) {
  if (statusNovo === "FINALIZADO" && statusAtual !== "FINALIZADO") {
    return agora;
  }

  if (
    (statusNovo === "ATIVO" || statusNovo === "PAUSADO") &&
    statusAtual === "FINALIZADO"
  ) {
    return null;
  }

  return undefined;
}

// Só tratamentos com alinhadores aceitam trocas de alinhador.
export function validarTrocaAlinhadorPermitida(tipoTratamento) {
  if (tipoTratamento !== "ALINHADORES") {
    throw criarErroServico(
      "Trocas de alinhador só podem ser registradas em tratamentos com alinhadores.",
    );
  }
}

// Manutenções, retornos e trocas não podem ser criados em tratamento
// finalizado.
export function validarTratamentoNaoFinalizado(tratamento) {
  if (!tratamento) {
    throw criarErroServico("Tratamento não encontrado.", 404);
  }

  if (tratamento.status === "FINALIZADO") {
    throw criarErroServico(
      "O tratamento ortodôntico já foi finalizado.",
    );
  }
}

// Monta os dados do agendamento de retorno e da manutenção vinculada.
// `fim` = data + duracaoMinutos (padrão 30).
export function montarDadosRetorno({
  data,
  duracaoMinutos = 30,
  profissionalId = null,
  observacoes = null,
}) {
  const inicio = new Date(data);

  if (Number.isNaN(inicio.getTime())) {
    throw criarErroServico("Data do retorno inválida.");
  }

  const duracao = Number(duracaoMinutos);

  if (!Number.isInteger(duracao) || duracao <= 0) {
    throw criarErroServico(
      "A duração do retorno precisa ser um número inteiro maior que zero.",
    );
  }

  const fim = new Date(inicio.getTime() + duracao * 60 * 1000);

  return {
    inicio,
    fim,
    duracaoMinutos: duracao,
    profissionalId: profissionalId || null,
    observacoes: observacoes || null,
  };
}

// Converte uma data de calendário ("2027-12-12", como os campos
// type="date" do frontend enviam: dataInicio, previsaoAlta, manutenção e
// troca de alinhador) para Date sem deslocamento de fuso: meio-dia UTC.
// Antes era `new Date("2027-12-12")` = meia-noite UTC, que no horário de
// Brasília ainda é 11/12 às 21h — o tratamento "de hoje" aparecia desde
// ontem e a previsão 12/12/2027 gravava/exibia 11/12/2027. Valores com
// hora (ISO completo, ex.: retorno) são interpretados como instante, sem
// mudança. Data de calendário inexistente (30/02) é recusada em vez de
// rolar para o mês seguinte.
export function converterDataCalendario(valor, mensagem = "Data inválida.") {
  if (valor === null || valor === undefined || valor === "") {
    return null;
  }

  const texto = String(valor).trim();
  const calendario = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);

  if (calendario) {
    const [, ano, mes, dia] = calendario;
    const data = new Date(`${texto}T12:00:00.000Z`);

    if (
      Number.isNaN(data.getTime()) ||
      data.getUTCFullYear() !== Number(ano) ||
      data.getUTCMonth() + 1 !== Number(mes) ||
      data.getUTCDate() !== Number(dia)
    ) {
      throw criarErroServico(mensagem);
    }

    return data;
  }

  const data = new Date(texto);

  if (Number.isNaN(data.getTime())) {
    throw criarErroServico(mensagem);
  }

  return data;
}

// Título do agendamento de retorno, com o nome do paciente.
export function montarTituloRetorno(nomePaciente) {
  return `Retorno ortodôntico — ${String(nomePaciente || "paciente").trim()}`;
}
