export type StatusPacienteDashboard =
  | "ATIVO"
  | "INATIVO"
  | "PERDIDO";

export type ClassificacaoPacienteDashboard =
  | "PADRAO"
  | "BRONZE"
  | "PRATA"
  | "OURO"
  | "VIP";

export interface OrigemPacienteDashboard {
  id: string;
  nome: string;
  grupo: string;
  canal: string | null;
}

export interface PacienteResumoDashboard {
  id: string;
  nome: string;

  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cidade: string | null;

  statusPaciente:
    StatusPacienteDashboard;

  classificacaoPaciente:
    ClassificacaoPacienteDashboard;

  origemPaciente:
    OrigemPacienteDashboard | null;
}

export interface ItemGraficoDashboardPaciente {
  nome: string;
  quantidade: number;
}

export interface MesDashboardPaciente {
  chave: string;
  mes: string;
  quantidade: number;
}

export interface AniversarianteDashboardPaciente {
  id: string;
  nome: string;

  telefone: string | null;
  whatsapp: string | null;

  dataNascimento: string;
  proximoAniversario: string;
  dias: number;
}

export interface RetornoDashboardPaciente {
  paciente:
    PacienteResumoDashboard;

  dataPrevistaRetorno: string;
  diasAtraso?: number;
}

export interface RankingDashboardPaciente {
  paciente:
    PacienteResumoDashboard;

  valor: number;
  pagamentos: number;
}

export interface NovoPacienteDashboard {
  paciente:
    PacienteResumoDashboard;

  criadoEm: string;
}

export interface DashboardPacientes {
  periodo: {
    dataInicio: string;
    dataFim: string;
  };

  resumo: {
    totalPacientes: number;

    pacientesAtivos: number;
    pacientesInativos: number;
    pacientesPerdidos: number;

    novosPacientes: number;

    crescimentoNovosPacientes:
      number;

    npsMedio:
      number | null;

    avaliacoesNps:
      number;

    receitaPeriodo:
      number;

    ticketMedioPaciente:
      number;

    taxaComparecimento:
      number;

    taxaRetorno:
      number;
  };

  agenda: {
    total: number;
    agendados: number;
    confirmados: number;
    emAtendimento: number;
    atendidos: number;
    faltas: number;
    cancelados: number;
  };

  orcamentos: {
    total: number;
    rascunhos: number;
    enviados: number;
    aprovados: number;
    recusados: number;
    cancelados: number;
    taxaConversao: number;
  };

  graficos: {
    novosPacientes:
      MesDashboardPaciente[];

    status:
      ItemGraficoDashboardPaciente[];

    classificacao:
      ItemGraficoDashboardPaciente[];

    origens:
      ItemGraficoDashboardPaciente[];

    cidades:
      ItemGraficoDashboardPaciente[];

    procedimentos:
      ItemGraficoDashboardPaciente[];
  };

  listas: {
    aniversariantes:
      AniversarianteDashboardPaciente[];

    retornosProximos:
      RetornoDashboardPaciente[];

    retornosAtrasados:
      RetornoDashboardPaciente[];

    rankingPacientes:
      RankingDashboardPaciente[];

    novosPacientes:
      NovoPacienteDashboard[];
  };
}