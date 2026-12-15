import { criarControladorAvisos } from "../../utils/avisos";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";

import FullCalendar from "@fullcalendar/react";

import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import timeGridPlugin from "@fullcalendar/timegrid";

import ptBrLocale from "@fullcalendar/core/locales/pt-br";

import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiLock,
  FiPlus,
  FiRefreshCw,
  FiTrash2,
  FiUser,
  FiUserCheck,
  FiUserX,
  FiX,
} from "react-icons/fi";

import {
  Link,
  useSearchParams,
} from "react-router-dom";
import SeletorProcedimento from "../../components/FluxoModulos/SeletorProcedimento";
import AvisoSemProfissionais from "../../components/AvisoSemProfissionais";
import SeletorBuscavel from "../../components/SeletorBuscavel";
import ProximoPasso from "../../components/FluxoModulos/ProximoPasso";
import {
  buscarProcedimentosArea,
  type ProcedimentoBusca,
} from "../../services/fluxo-modulos";
import {
  lerContextoFluxo,
  urlEvolucaoPaciente,
} from "../../utils/contexto-fluxo";

import api from "../../services/api";
import { listarSalasAtendimento } from "../../services/salas-atendimento";
import type { SalaAtendimento } from "../../types/salas-atendimento";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  obterProfissionalPadraoId,
  profissionalVisivelNaArea,
} from "../../utils/profissional-padrao";

import WhatsAppAgendaActions from "../../components/WhatsAppAgendaActions";
import { obterResumoConfirmacoes } from "../../services/whatsapp";
import type { ResumoConfirmacoes } from "../../types/whatsapp";

import type {
  AgendaResposta,
  Agendamento,
  BloqueioAgenda,
  OrigemAgendamento,
  PacienteAgenda,
  ProfissionalAgenda,
  StatusAgendamento,
  TipoAgendamento,
} from "../../types/agenda";

import {
  confirmarInterno,
  pedirMotivoInterno,
} from "../../utils/dialogo-interno";
import { exemplosPorArea } from "../../utils/area-sistema";
import {
  confirmarDescartarAlteracoes,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";
import { dataHoraInputValida } from "../../utils/busca-e-datas";
import "./agenda.css";
import { registroAgendaDaArea } from "../../services/area-e-forma-pagamento";

type TipoModal =
  | "AGENDAMENTO"
  | "BLOQUEIO"
  | null;

type FiltroStatus =
  | "TODOS"
  | StatusAgendamento;

interface PeriodoAgenda {
  inicio: string;
  fim: string;
}

interface FormularioAgendamento {
  pacienteId: string;
  profissionalId: string;

  titulo: string;
  procedimento: string;
  procedimentoId: string;
  duracaoMinutos: number;

  // "" = ainda não escolhido (sem tipo/status/origem presumidos).
  tipo: TipoAgendamento | "";
  status: StatusAgendamento | "";
  origem: OrigemAgendamento | "";

  inicio: string;
  fim: string;

  sala: string;
  observacoes: string;

  cor: string;
  motivoCancelamento: string;
}

interface FormularioBloqueio {
  profissionalId: string;
  titulo: string;

  inicio: string;
  fim: string;

  diaInteiro: boolean;

  motivo: string;
  cor: string;
}

interface SelecaoCalendario {
  start: Date;
  end: Date;
  allDay: boolean;

  view: {
    calendar: {
      unselect: () => void;
    };
  };
}

interface PeriodoCalendario {
  start: Date;
  end: Date;
}

interface CliqueEventoCalendario {
  event: {
    extendedProps: {
      tipoRegistro?: string;
      agendamento?: Agendamento;
      bloqueio?: BloqueioAgenda;
    };
  };
}

interface AlteracaoEventoCalendario {
  event: {
    start: Date | null;
    end: Date | null;

    extendedProps: {
      tipoRegistro?: string;
      agendamento?: Agendamento;
      bloqueio?: BloqueioAgenda;
    };
  };

  revert: () => void;
}

type RespostaPacientes =
  | PacienteAgenda[]
  | {
      pacientes?: PacienteAgenda[];
      data?: PacienteAgenda[];
    };

const nomesTipo: Record<
  TipoAgendamento,
  string
> = {
  AVALIACAO: "Avaliação",
  PROCEDIMENTO: "Procedimento",
  RETORNO: "Retorno",
  CONSULTA: "Consulta",
  MANUTENCAO: "Manutenção",
  OUTRO: "Outro",
};

const nomesStatus: Record<
  StatusAgendamento,
  string
> = {
  AGENDADO: "Agendado",
  CONFIRMADO: "Confirmado",
  EM_ATENDIMENTO: "Em atendimento",
  ATENDIDO: "Atendido",
  FALTOU: "Faltou",
  CANCELADO: "Cancelado",
};

const nomesOrigem: Record<
  OrigemAgendamento,
  string
> = {
  MANUAL: "Manual",
  WHATSAPP: "WhatsApp",
  TELEFONE: "Telefone",
  INSTAGRAM: "Instagram",
  SITE: "Site",
  GOOGLE_CALENDAR: "Google Calendar",
  OUTRO: "Outro",
};

const coresTipo: Record<
  TipoAgendamento,
  string
> = {
  AVALIACAO: "#B38B49",
  PROCEDIMENTO: "#8265A8",
  RETORNO: "#4D9368",
  CONSULTA: "#4D7F9E",
  MANUTENCAO: "#C27B48",
  OUTRO: "#6F7885",
};

const tiposAgendamento: TipoAgendamento[] = [
  "AVALIACAO",
  "PROCEDIMENTO",
  "RETORNO",
  "CONSULTA",
  "MANUTENCAO",
  "OUTRO",
];

const statusAgendamento: StatusAgendamento[] = [
  "AGENDADO",
  "CONFIRMADO",
  "EM_ATENDIMENTO",
  "ATENDIDO",
  "FALTOU",
  "CANCELADO",
];

const origensAgendamento: OrigemAgendamento[] = [
  "MANUAL",
  "WHATSAPP",
  "TELEFONE",
  "INSTAGRAM",
  "SITE",
  "GOOGLE_CALENDAR",
  "OUTRO",
];

function obterProximoHorario() {
  const data =
    new Date();

  data.setSeconds(
    0,
    0,
  );

  const minutos =
    data.getMinutes();

  if (
    minutos === 0 ||
    minutos === 30
  ) {
    data.setMinutes(
      minutos + 30,
    );
  } else if (
    minutos < 30
  ) {
    data.setMinutes(
      30,
    );
  } else {
    data.setHours(
      data.getHours() + 1,
      0,
      0,
      0,
    );
  }

  return data;
}

function converterParaInputDataHora(
  valor: Date | string,
) {
  const data =
    valor instanceof Date
      ? valor
      : new Date(valor);

  const dataLocal =
    new Date(
      data.getTime() -
        data.getTimezoneOffset() *
          60 *
          1000,
    );

  return dataLocal
    .toISOString()
    .slice(
      0,
      16,
    );
}

function converterInputParaIso(
  valor: string,
) {
  return new Date(
    valor,
  ).toISOString();
}

function criarFormularioAgendamento(
  inicioInformado?: Date,
  fimInformado?: Date,
  profissionalPadraoId = "",
): FormularioAgendamento {
  const inicio =
    inicioInformado ||
    obterProximoHorario();

  const fim =
    fimInformado ||
    new Date(
      inicio.getTime() +
        30 *
          60 *
          1000,
    );

  return {
    pacienteId: "",
    profissionalId: profissionalPadraoId,

    titulo: "",
    procedimento: "",
    procedimentoId: "",
    duracaoMinutos: 30,

    tipo: "",
    status: "",
    origem: "",

    inicio:
      converterParaInputDataHora(
        inicio,
      ),

    fim:
      converterParaInputDataHora(
        fim,
      ),

    sala: "", // sem sala legada pré-selecionada: escolha uma sala ativa cadastrada
    observacoes: "",

    // Cor neutra até o tipo ser escolhido (segue o tipo depois).
    cor: "#7B746A",

    motivoCancelamento: "",
  };
}

function criarFormularioBloqueio(
  inicioInformado?: Date,
  fimInformado?: Date,
  profissionalPadraoId = "",
): FormularioBloqueio {
  const inicio =
    inicioInformado ||
    obterProximoHorario();

  const fim =
    fimInformado ||
    new Date(
      inicio.getTime() +
        60 *
          60 *
          1000,
    );

  return {
    profissionalId: profissionalPadraoId,
    titulo: "",

    inicio:
      converterParaInputDataHora(
        inicio,
      ),

    fim:
      converterParaInputDataHora(
        fim,
      ),

    diaInteiro: false,

    motivo: "",
    cor: "#7B746A",
  };
}

function formatarDataHora(
  valor: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle: "short",
      timeStyle: "short",
    },
  ).format(
    new Date(valor),
  );
}

function formatarHorario(
  valor: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(
    new Date(valor),
  );
}

function obterDataLocalTexto(
  valor: string,
) {
  const data =
    new Date(valor);

  return [
    data.getFullYear(),
    String(
      data.getMonth() + 1,
    ).padStart(
      2,
      "0",
    ),
    String(
      data.getDate(),
    ).padStart(
      2,
      "0",
    ),
  ].join("-");
}

function obterNomePaciente(
  paciente:
    | PacienteAgenda
    | null
    | undefined,
) {
  return (
    paciente?.nome ||
    "Paciente sem nome"
  );
}

interface SugestaoHorarioLivre {
  inicio: string;
  fim: string;
  inicioLocal: string;
  fimLocal: string;
}

interface ErroModalAgenda {
  mensagem: string;
  sugestoes: SugestaoHorarioLivre[];
}

// Erro para exibir DENTRO do modal (varredura 3): o alerta da página fica
// atrás do modal e o usuário não via o motivo do conflito. A lista de
// horários livres sai da mensagem e vira botões clicáveis no modal.
function extrairErroModal(
  error: unknown,
  mensagemPadrao: string,
): ErroModalAgenda {
  if (axios.isAxiosError(error)) {
    const dados = error.response?.data;
    const sugestoesBrutas = dados?.detalhes?.sugestoesHorariosLivres;
    const sugestoes: SugestaoHorarioLivre[] = Array.isArray(sugestoesBrutas)
      ? sugestoesBrutas.filter(
          (item: SugestaoHorarioLivre) => item?.inicio && item?.fim,
        )
      : [];
    let mensagem = String(dados?.erro || mensagemPadrao).replace(
      /\s*Horários livres próximos[^.]*\./,
      "",
    );
    // Conflito claro (varredura 7): profissional, horário e motivo
    // quando a API os informa em detalhes — sem inventar o que falta.
    const detalhes = dados?.detalhes ?? {};
    const partes: string[] = [];
    const profissional =
      detalhes.profissionalNome || detalhes.profissional?.nome;
    if (profissional && !mensagem.includes(String(profissional))) {
      partes.push(`Profissional: ${profissional}`);
    }
    const horario =
      detalhes.horarioConflitante ||
      (detalhes.inicioLocal && detalhes.fimLocal
        ? `${detalhes.inicioLocal} às ${detalhes.fimLocal}`
        : null);
    if (horario && !mensagem.includes(String(horario))) {
      partes.push(`Horário ocupado: ${horario}`);
    }
    const motivo = detalhes.motivo || detalhes.razao;
    if (motivo && !mensagem.includes(String(motivo))) {
      partes.push(`Motivo: ${motivo}`);
    }
    if (partes.length) mensagem = `${mensagem} ${partes.join(" · ")}.`;
    return { mensagem, sugestoes };
  }
  return { mensagem: mensagemPadrao, sugestoes: [] };
}

function extrairErro(
  error: unknown,
  mensagemPadrao: string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const dados = error.response?.data;
    const mensagem = dados?.erro || mensagemPadrao;
    const sugestoes = dados?.detalhes?.sugestoesHorariosLivres;
    if (
      Array.isArray(sugestoes) &&
      sugestoes.length > 0 &&
      !mensagem.includes("Horários livres")
    ) {
      return `${mensagem} Horários livres próximos: ${sugestoes
        .map((sugestao: { inicioLocal: string; fimLocal: string }) =>
          `${sugestao.inicioLocal} às ${sugestao.fimLocal}`)
        .join("; ")}.`;
    }
    return mensagem;
  }

  return mensagemPadrao;
}

function extrairPacientes(
  dados: RespostaPacientes,
) {
  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados;
  }

  if (
    Array.isArray(
      dados.pacientes,
    )
  ) {
    return dados.pacientes;
  }

  if (
    Array.isArray(
      dados.data,
    )
  ) {
    return dados.data;
  }

  return [];
}

function Agenda() {
  const { usuario, areaAtiva } = useAuth();

  // Resumo de confirmações hoje/amanhã da fonte única (varredura
  // 13): mesmos números da Central e do WhatsApp.
  const [resumoConfirmacoes, setResumoConfirmacoes] =
    useState<ResumoConfirmacoes | null>(null);

  const [
    agenda,
    setAgenda,
  ] =
    useState<AgendaResposta>({
      periodo: {
        inicio: "",
        fim: "",
      },

      agendamentos: [],
      bloqueios: [],
    });

  const [
    pacientes,
    setPacientes,
  ] =
    useState<PacienteAgenda[]>(
      [],
    );

  const [
    profissionais,
    setProfissionais,
  ] =
    useState<ProfissionalAgenda[]>(
      [],
    );

  const [
    periodoAtual,
    setPeriodoAtual,
  ] =
    useState<PeriodoAgenda | null>(
      null,
    );

  const [
    filtroProfissional,
    setFiltroProfissional,
  ] =
    useState("");

  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState<FiltroStatus>(
      "TODOS",
    );

  const [
    modalAberto,
    setModalAberto,
  ] =
    useState<TipoModal>(
      null,
    );

  const [
    agendamentoEmEdicao,
    setAgendamentoEmEdicao,
  ] =
    useState<Agendamento | null>(
      null,
    );

  const [
    bloqueioEmEdicao,
    setBloqueioEmEdicao,
  ] =
    useState<BloqueioAgenda | null>(
      null,
    );

  const [
    formularioAgendamento,
    setFormularioAgendamento,
  ] =
    useState<FormularioAgendamento>(
      criarFormularioAgendamento(),
    );

  const [
    formularioBloqueio,
    setFormularioBloqueio,
  ] =
    useState<FormularioBloqueio>(
      criarFormularioBloqueio(),
    );

  const [
    carregandoCadastros,
    setCarregandoCadastros,
  ] =
    useState(true);

  const [
    carregandoAgenda,
    setCarregandoAgenda,
  ] =
    useState(true);

  const [
    salvando,
    setSalvando,
  ] =
    useState(false);

  const [
    processandoAcao,
    setProcessandoAcao,
  ] =
    useState("");

  const [
    mensagem,
    setMensagem,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso: mostrarMensagem, mostrarErro } =
    criarControladorAvisos(setMensagem, setErro);

  const [
    erroModal,
    setErroModal,
  ] =
    useState<ErroModalAgenda | null>(
      null,
    );

  async function carregarCadastros() {
    try {
      setCarregandoCadastros(
        true,
      );

      const [
        pacientesResponse,
        profissionaisResponse,
      ] =
        await Promise.all([
          api.get<RespostaPacientes>(
            "/pacientes",
          ),

          api.get<ProfissionalAgenda[]>(
            "/agenda/profissionais",
          ),
        ]);

      const listaPacientes =
        extrairPacientes(
          pacientesResponse.data,
        )
          .slice()
          .sort(
            (
              pacienteA,
              pacienteB,
            ) =>
              obterNomePaciente(
                pacienteA,
              ).localeCompare(
                obterNomePaciente(
                  pacienteB,
                ),
                "pt-BR",
              ),
          );

      setPacientes(
        listaPacientes,
      );

      setProfissionais(
        (profissionaisResponse.data ?? []).filter((profissional) =>
          profissionalVisivelNaArea(profissional, areaAtiva),
        ),
      );
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairErro(
          error,
          "Não foi possível carregar pacientes e profissionais.",
        ),
      );
    } finally {
      setCarregandoCadastros(
        false,
      );
    }
  }

  const sequenciaAgendaRef = useRef(0);

  async function carregarAgenda(
    periodo:
      PeriodoAgenda,
  ) {
    const sequencia = ++sequenciaAgendaRef.current;
    try {
      setCarregandoAgenda(
        true,
      );

      mostrarErro("");

      const response =
        await api.get<AgendaResposta>(
          "/agenda",
          {
            params: {
              inicio:
                periodo.inicio,

              fim:
                periodo.fim,

              profissionalId:
                filtroProfissional ||
                undefined,

              status:
                filtroStatus,
            },
          },
        );

      // Resposta antiga (sync de 15s ou período anterior) não
      // sobrescreve a atual: contadores/próximos/bloqueios derivam
      // deste estado e ficavam desatualizados após salvar.
      if (sequencia !== sequenciaAgendaRef.current) return;
      // Separação de áreas na tela: bloqueio/agendamento só da outra
      // área nunca aparece aqui, mesmo se a API devolver tudo —
      // inclusive bloqueio legado sem areaSistema de profissional
      // só da outra área (profissão denuncia). Deduplica por id e
      // recorta pelo período exibido: grade e contadores contam
      // exatamente o mesmo conjunto (varredura 8).
      const inicioPeriodo = new Date(periodo.inicio).getTime();
      const fimPeriodo = new Date(periodo.fim).getTime();
      const noPeriodo = (item: { inicio: string; fim: string }) =>
        new Date(item.inicio).getTime() < fimPeriodo &&
        new Date(item.fim).getTime() > inicioPeriodo;
      const semDuplicar = <T extends { id: string }>(itens: T[]) => {
        const vistos = new Set<string>();
        return itens.filter((item) => {
          if (vistos.has(item.id)) return false;
          vistos.add(item.id);
          return true;
        });
      };
      setAgenda({
        ...response.data,
        agendamentos: semDuplicar(
          (response.data.agendamentos ?? []).filter(
            (item) =>
              registroAgendaDaArea(item, areaAtiva) && noPeriodo(item),
          ),
        ),
        bloqueios: semDuplicar(
          (response.data.bloqueios ?? []).filter(
            (item) =>
              registroAgendaDaArea(item, areaAtiva) && noPeriodo(item),
          ),
        ),
      });
      void obterResumoConfirmacoes()
        .then(setResumoConfirmacoes)
        .catch(() => undefined);
    } catch (error) {
      console.error(
        error,
      );

      mostrarErro(
        extrairErro(
          error,
          "Não foi possível carregar a agenda.",
        ),
      );
    } finally {
      if (sequencia === sequenciaAgendaRef.current) {
        setCarregandoAgenda(
          false,
        );
      }
    }
  }

  useEffect(() => {
    void carregarCadastros();
  }, []);

  useEffect(() => {
    if (
      periodoAtual
    ) {
      void carregarAgenda(
        periodoAtual,
      );
    }
  }, [
    periodoAtual,
    filtroProfissional,
    filtroStatus,
  ]);

  const eventos =
    useMemo(
      () => [
        ...agenda.agendamentos.map(
          (
            agendamento,
          ) => ({
            id:
              `agendamento-${agendamento.id}`,

            title: [
              obterNomePaciente(agendamento.paciente),
              (
                agendamento.procedimentoCadastro?.nome ||
                agendamento.procedimento ||
                agendamento.titulo ||
                ""
              ).trim(),
            ]
              .filter(
                (parte, indice, partes) =>
                  parte && partes.indexOf(parte) === indice,
              )
              .join(" — "),

            start:
              agendamento.inicio,

            end:
              agendamento.fim,

            backgroundColor:
              agendamento.cor,

            borderColor:
              agendamento.cor,

            textColor:
              "#FFFFFF",

            editable:
              ![
                "ATENDIDO",
                "FALTOU",
                "CANCELADO",
              ].includes(
                agendamento.status,
              ),

            classNames: [
              "agenda-calendar-event",
              `agenda-event-${agendamento.status.toLowerCase()}`,
            ],

            extendedProps: {
              tipoRegistro:
                "AGENDAMENTO",

              agendamento,
            },
          }),
        ),

        ...agenda.bloqueios.map(
          (
            bloqueio,
          ) => ({
            id:
              `bloqueio-${bloqueio.id}`,

            title: ["Bloqueado", (bloqueio.titulo || "").trim()]
              .filter(Boolean)
              .join(" — "),

            start:
              bloqueio.inicio,

            end:
              bloqueio.fim,

            backgroundColor:
              bloqueio.cor,

            borderColor:
              bloqueio.cor,

            textColor:
              "#FFFFFF",

            editable: true,

            classNames: [
              "agenda-calendar-event",
              "agenda-event-bloqueio",
            ],

            extendedProps: {
              tipoRegistro:
                "BLOQUEIO",

              bloqueio,
            },
          }),
        ),
      ],
      [
        agenda,
      ],
    );

  // Contadores fecham com a grade (varredura 8): total é só
  // agendamentos do período exibido (deduplicados, com os filtros
  // atuais); a abertura por situação soma o total; bloqueios são
  // itens à parte da grade; quem começa fora de 08h–20h não aparece
  // na grade semana/dia e é avisado, não escondido na conta.
  const estatisticas = useMemo(() => {
    const hoje = obterDataLocalTexto(new Date().toISOString());
    const contar = (status: string[]) =>
      agenda.agendamentos.filter((agendamento) =>
        status.includes(agendamento.status),
      ).length;
    const foraHorarioGrade = [
      ...agenda.agendamentos,
      ...agenda.bloqueios,
    ].filter((item) => {
      const hora = new Date(item.inicio).getHours();
      return hora < 8 || hora >= 20;
    }).length;
    return {
      total: agenda.agendamentos.length,
      hoje: agenda.agendamentos.filter(
        (agendamento) =>
          obterDataLocalTexto(agendamento.inicio) === hoje &&
          !["CANCELADO", "FALTOU"].includes(agendamento.status),
      ).length,
      confirmados: contar(["CONFIRMADO"]),
      agendados: contar(["AGENDADO", "EM_ATENDIMENTO"]),
      atendidos: contar(["ATENDIDO"]),
      canceladosFaltas: contar(["CANCELADO", "FALTOU"]),
      bloqueios: agenda.bloqueios.length,
      grade: agenda.agendamentos.length + agenda.bloqueios.length,
      foraHorarioGrade,
    };
  }, [agenda]);

  // Recorte exibido no calendário (semana/mês/dia visível): os
  // "próximos atendimentos" só consideram esse período e os
  // filtros atuais — a tela precisa deixar isso claro.
  const rotuloPeriodoExibido =
    useMemo(
      () => {
        if (
          !periodoAtual
        ) {
          return "";
        }

        const formatar =
          (
            valor: Date,
          ) =>
            new Intl.DateTimeFormat(
              "pt-BR",
              {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              },
            ).format(
              valor,
            );

        const inicio =
          new Date(
            periodoAtual.inicio,
          );

        // O fim do FullCalendar é exclusivo (meia-noite do dia
        // seguinte ao último dia visível).
        const fimVisivel =
          new Date(
            new Date(
              periodoAtual.fim,
            ).getTime() -
              1,
          );

        return `${formatar(inicio)} a ${formatar(fimVisivel)}`;
      },
      [
        periodoAtual,
      ],
    );

  const proximosTodos =
    useMemo(
      () => {
        const agora =
          new Date().getTime();

        return agenda.agendamentos
          .filter(
            (
              agendamento,
            ) =>
              new Date(
                agendamento.fim,
              ).getTime() >
                agora &&
              ![
                "CANCELADO",
                "FALTOU",
                "ATENDIDO",
              ].includes(
                agendamento.status,
              ),
          )
          .sort(
            (
              agendamentoA,
              agendamentoB,
            ) =>
              new Date(
                agendamentoA.inicio,
              ).getTime() -
              new Date(
                agendamentoB.inicio,
              ).getTime(),
          );
      },
      [
        agenda,
      ],
    );

  // Lista mostra os 8 primeiros; o contador do card é o total real
  // de próximos no período (antes mostrava 8 mesmo havendo mais).
  const proximosAgendamentos = proximosTodos.slice(0, 8);

  function limparAvisos() {
    mostrarMensagem("");
    mostrarErro("");
    setErroModal(null);
  }

  // Clique numa sugestão de horário livre: preenche início/término do
  // formulário aberto (agendamento ou bloqueio) e limpa o conflito.
  // Sugestão só é oferecida se estiver livre de verdade na agenda
  // carregada (agendamento/bloqueio do profissional escolhido).
  function sugestoesRealmenteLivres(
    sugestoes: SugestaoHorarioLivre[],
    profissionalId: string,
  ) {
    const ocupados = [
      ...agenda.agendamentos
        .filter(
          (item) =>
            item.status !== "CANCELADO" &&
            (!profissionalId || item.profissionalId === profissionalId),
        )
        .map((item) => ({ inicio: item.inicio, fim: item.fim })),
      ...agenda.bloqueios
        .filter(
          (item) =>
            !profissionalId ||
            !item.profissionalId ||
            item.profissionalId === profissionalId,
        )
        .map((item) => ({ inicio: item.inicio, fim: item.fim })),
    ];
    return sugestoes.filter((sugestao) => {
      const inicio = new Date(sugestao.inicio).getTime();
      const fim = new Date(sugestao.fim).getTime();
      if (!Number.isFinite(inicio) || !Number.isFinite(fim) || fim <= inicio) {
        return false;
      }
      return !ocupados.some(
        (ocupado) =>
          inicio < new Date(ocupado.fim).getTime() &&
          fim > new Date(ocupado.inicio).getTime(),
      );
    });
  }

  function aplicarSugestaoHorario(sugestao: SugestaoHorarioLivre) {
    const inicio = converterParaInputDataHora(sugestao.inicio);
    const fim = converterParaInputDataHora(sugestao.fim);
    if (modalAberto === "BLOQUEIO") {
      setFormularioBloqueio((atual) => ({ ...atual, inicio, fim }));
    } else {
      setFormularioAgendamento((atual) => ({ ...atual, inicio, fim }));
    }
    setErroModal(null);
  }

  function registrarPeriodo(
    info:
      PeriodoCalendario,
  ) {
    const novoPeriodo = {
      inicio:
        info.start.toISOString(),

      fim:
        info.end.toISOString(),
    };

    setPeriodoAtual(
      (
        periodoAnterior,
      ) => {
        if (
          periodoAnterior?.inicio ===
            novoPeriodo.inicio &&
          periodoAnterior?.fim ===
            novoPeriodo.fim
        ) {
          return periodoAnterior;
        }

        return novoPeriodo;
      },
    );
  }

  // Profissional padrão = usuário logado (editável no formulário).
  const profissionalPadraoId =
    obterProfissionalPadraoId(profissionais, usuario?.id, areaAtiva);

  const [parametrosBuscaAgenda] = useSearchParams();
  const contextoFluxoAgenda = lerContextoFluxo(parametrosBuscaAgenda);
  const [procedimentoAgenda, setProcedimentoAgenda] =
    useState<ProcedimentoBusca | null>(null);
  const [salas, setSalas] = useState<SalaAtendimento[]>([]);
  useEffect(() => {
    listarSalasAtendimento({ limite: 100 })
      .then((resposta) =>
        setSalas(
          (resposta.itens ?? []).filter(
            (sala) => sala.ativo && sala.permiteAgendamento,
          ),
        ),
      )
      .catch(() => setSalas([]));
  }, []);
  const [proximoPassoAgenda, setProximoPassoAgenda] = useState<{
    pacienteId: string;
    pacienteNome?: string;
    procedimentoId?: string;
    procedimentoNome?: string;
    valor?: string;
    data?: string;
    profissionalId?: string;
    agendamentoId: string;
  } | null>(null);

  // Contexto do próximo passo (paciente criado → Agendar): abre o
  // novo agendamento pré-preenchido uma única vez.
  const contextoAplicadoRef = useMemo(() => ({ aplicado: false }), []);
  useEffect(() => {
    if (contextoAplicadoRef.aplicado) return;
    if (parametrosBuscaAgenda.get("novo") !== "1") return;
    if (!contextoFluxoAgenda.pacienteId) return;
    contextoAplicadoRef.aplicado = true;
    abrirNovoAgendamento();
    setFormularioAgendamento((atual) => ({
      ...atual,
      pacienteId: contextoFluxoAgenda.pacienteId || atual.pacienteId,
      profissionalId:
        contextoFluxoAgenda.profissionalId || atual.profissionalId,
      procedimentoId:
        contextoFluxoAgenda.procedimentoId || atual.procedimentoId,
      procedimento:
        contextoFluxoAgenda.procedimentoNome || atual.procedimento,
      titulo: atual.titulo.trim() ? atual.titulo : contextoFluxoAgenda.procedimentoNome || atual.titulo,
    }));
    if (contextoFluxoAgenda.procedimentoId) {
      buscarProcedimentosArea(contextoFluxoAgenda.procedimentoNome || "")
        .then((itens) => {
          const encontrado = itens.find(
            (item) => item.id === contextoFluxoAgenda.procedimentoId,
          );
          if (encontrado) aplicarProcedimentoAgenda(encontrado);
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parametrosBuscaAgenda]);

  function aplicarProcedimentoAgenda(
    procedimento: ProcedimentoBusca | null,
  ) {
    setProcedimentoAgenda(procedimento);
    setFormularioAgendamento((atual) => {
      const duracao = procedimento
        ? procedimento.duracaoMinutos || 30
        : 30;
      const inicio = new Date(atual.inicio);
      const fim = Number.isNaN(inicio.getTime())
        ? atual.fim
        : converterParaInputDataHora(
            new Date(inicio.getTime() + duracao * 60 * 1000),
          );
      return {
        ...atual,
        procedimentoId: procedimento?.id || "",
        procedimento: procedimento?.nome || "",
        // Título digitado nunca é sobrescrito pelo procedimento
        // (varredura 9): o nome só entra como sugestão quando o
        // título está vazio ou era a sugestão do procedimento
        // anterior. Sem procedimento, a sugestão não fica retida.
        titulo:
          !atual.titulo.trim() || atual.titulo === atual.procedimento
            ? procedimento?.nome || ""
            : atual.titulo,
        tipo: procedimento ? "PROCEDIMENTO" : atual.tipo,
        duracaoMinutos: duracao,
        fim,
      };
    });
  }

  function abrirNovoAgendamento(
    inicio?: Date,
    fim?: Date,
  ) {
    limparAvisos();

    setAgendamentoEmEdicao(
      null,
    );

    setBloqueioEmEdicao(
      null,
    );

    setProcedimentoAgenda(null);
    setFormularioAgendamento(
      criarFormularioAgendamento(
        inicio,
        fim,
        profissionalPadraoId,
      ),
    );

    setModalAberto(
      "AGENDAMENTO",
    );
  }

  function abrirNovoBloqueio(
    inicio?: Date,
    fim?: Date,
  ) {
    limparAvisos();

    setAgendamentoEmEdicao(
      null,
    );

    setBloqueioEmEdicao(
      null,
    );

    setFormularioBloqueio(
      criarFormularioBloqueio(
        inicio,
        fim,
        profissionalPadraoId,
      ),
    );

    setModalAberto(
      "BLOQUEIO",
    );
  }

  function selecionarHorario(
    info:
      SelecaoCalendario,
  ) {
    let inicio =
      new Date(
        info.start,
      );

    let fim =
      new Date(
        info.end,
      );

    if (
      info.allDay
    ) {
      inicio.setHours(
        9,
        0,
        0,
        0,
      );

      fim =
        new Date(
          inicio.getTime() +
            30 *
              60 *
              1000,
        );
    }

    abrirNovoAgendamento(
      inicio,
      fim,
    );

    info.view.calendar.unselect();
  }

  function editarAgendamento(
    agendamento:
      Agendamento,
  ) {
    limparAvisos();

    setAgendamentoEmEdicao(
      agendamento,
    );

    setBloqueioEmEdicao(
      null,
    );

    setFormularioAgendamento({
      pacienteId:
        agendamento.pacienteId,

      profissionalId:
        agendamento.profissionalId ||
        "",

      titulo:
        agendamento.titulo,

      procedimento:
        agendamento.procedimento ||
        "",

      procedimentoId: agendamento.procedimentoId || "",
      duracaoMinutos:
        agendamento.procedimentoCadastro?.duracaoMinutos || 30,

      tipo:
        agendamento.tipo,

      status:
        agendamento.status,

      origem:
        agendamento.origem,

      inicio:
        converterParaInputDataHora(
          agendamento.inicio,
        ),

      fim:
        converterParaInputDataHora(
          agendamento.fim,
        ),

      sala:
        agendamento.sala ||
        "",

      observacoes:
        agendamento.observacoes ||
        "",

      cor:
        agendamento.cor,

      motivoCancelamento:
        agendamento.motivoCancelamento ||
        "",
    });

    setProcedimentoAgenda(
      agendamento.procedimentoCadastro
        ? {
            id: agendamento.procedimentoCadastro.id,
            nome: agendamento.procedimentoCadastro.nome,
            categoria: null,
            descricao: null,
            valorPadrao: agendamento.procedimentoCadastro.valorPadrao,
            duracaoMinutos: agendamento.procedimentoCadastro.duracaoMinutos,
            areaSistema: agendamento.procedimentoCadastro.areaSistema,
            controlaEstoque: true,
          }
        : null,
    );
    setModalAberto(
      "AGENDAMENTO",
    );
  }

  function editarBloqueio(
    bloqueio:
      BloqueioAgenda,
  ) {
    limparAvisos();

    setAgendamentoEmEdicao(
      null,
    );

    setBloqueioEmEdicao(
      bloqueio,
    );

    setFormularioBloqueio({
      profissionalId:
        bloqueio.profissionalId ||
        "",

      titulo:
        bloqueio.titulo,

      inicio:
        converterParaInputDataHora(
          bloqueio.inicio,
        ),

      fim:
        converterParaInputDataHora(
          bloqueio.fim,
        ),

      diaInteiro:
        bloqueio.diaInteiro,

      motivo:
        bloqueio.motivo ||
        "",

      cor:
        bloqueio.cor,
    });

    setModalAberto(
      "BLOQUEIO",
    );
  }

  function clicarEvento(
    info:
      CliqueEventoCalendario,
  ) {
    const tipoRegistro =
      info.event.extendedProps
        .tipoRegistro;

    if (
      tipoRegistro ===
        "AGENDAMENTO" &&
      info.event.extendedProps
        .agendamento
    ) {
      editarAgendamento(
        info.event.extendedProps
          .agendamento,
      );

      return;
    }

    if (
      tipoRegistro ===
        "BLOQUEIO" &&
      info.event.extendedProps
        .bloqueio
    ) {
      editarBloqueio(
        info.event.extendedProps
          .bloqueio,
      );
    }
  }

  const formularioAgendaSujo = Boolean(
    modalAberto &&
      !salvando &&
      (modalAberto === "AGENDAMENTO"
        ? agendamentoEmEdicao
          ? formularioAgendamento.titulo !== (agendamentoEmEdicao.titulo || "") ||
            formularioAgendamento.pacienteId !== agendamentoEmEdicao.pacienteId ||
            formularioAgendamento.observacoes !==
              (agendamentoEmEdicao.observacoes || "")
          : Boolean(
              formularioAgendamento.pacienteId ||
                formularioAgendamento.titulo.trim() ||
                formularioAgendamento.observacoes.trim(),
            )
        : Boolean(
            formularioBloqueio.titulo?.trim() ||
              formularioBloqueio.motivo?.trim(),
          )),
  );
  useAlteracoesNaoSalvas(formularioAgendaSujo);

  async function fecharModal() {
    if (salvando) {
      return;
    }
    if (!(await confirmarDescartarAlteracoes("fechar o agendamento"))) {
      return;
    }

    setModalAberto(
      null,
    );

    setErroModal(null);

    setAgendamentoEmEdicao(
      null,
    );

    setBloqueioEmEdicao(
      null,
    );

    setProcedimentoAgenda(null);
  }

  function alterarCampoAgendamento(
    campo:
      keyof FormularioAgendamento,
    valor:
      string |
      TipoAgendamento |
      StatusAgendamento |
      OrigemAgendamento,
  ) {
    setFormularioAgendamento(
      (
        estadoAtual,
      ) => {
        const novoEstado = {
          ...estadoAtual,
          [campo]: valor,
        };

        if (campo === "inicio" && estadoAtual.duracaoMinutos) {
          const inicio = new Date(valor as string);
          if (!Number.isNaN(inicio.getTime())) {
            novoEstado.fim = converterParaInputDataHora(
              new Date(
                inicio.getTime() +
                  estadoAtual.duracaoMinutos * 60 * 1000,
              ),
            );
          }
        }

        // Duração e término sempre consistentes: mudar o término
        // recalcula a duração; mudar a duração recalcula o término.
        if (campo === "fim") {
          const inicio = new Date(estadoAtual.inicio);
          const fim = new Date(valor as string);
          if (
            !Number.isNaN(inicio.getTime()) &&
            !Number.isNaN(fim.getTime()) &&
            fim > inicio
          ) {
            novoEstado.duracaoMinutos = Math.round(
              (fim.getTime() - inicio.getTime()) / 60000,
            );
          }
        }
        if (campo === "duracaoMinutos") {
          const duracao = Number(valor);
          novoEstado.duracaoMinutos = duracao;
          const inicio = new Date(estadoAtual.inicio);
          if (duracao > 0 && !Number.isNaN(inicio.getTime())) {
            novoEstado.fim = converterParaInputDataHora(
              new Date(inicio.getTime() + duracao * 60 * 1000),
            );
          }
        }

        if (
          campo ===
          "tipo"
        ) {
          const tipo =
            valor as
            TipoAgendamento;

          if (tipo) {
            novoEstado.cor = coresTipo[tipo];
          }
          // Título só é sugerido se estiver vazio — nunca sobrescreve
          // o que a pessoa digitou nem presume "Avaliação".
          if (!agendamentoEmEdicao && tipo && !estadoAtual.titulo.trim()) {
            novoEstado.titulo = nomesTipo[tipo];
          }
        }

        return novoEstado;
      },
    );
  }

  function alterarCampoBloqueio(
    campo:
      keyof FormularioBloqueio,
    valor:
      string |
      boolean,
  ) {
    setFormularioBloqueio(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        [campo]:
          valor,
      }),
    );
  }

  async function salvarAgendamento(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      if (
        !formularioAgendamento
          .pacienteId
      ) {
        setErroModal({
          mensagem: "Selecione o paciente.",
          sugestoes: [],
        });

        return;
      }

      if (
        !formularioAgendamento
          .titulo
          .trim()
      ) {
        setErroModal({
          mensagem: "Informe o título do agendamento.",
          sugestoes: [],
        });

        return;
      }

      if (
        !formularioAgendamento.tipo ||
        !formularioAgendamento.status ||
        !formularioAgendamento.origem
      ) {
        setErroModal({
          mensagem:
            "Escolha o tipo, o status e a origem do agendamento (nada é presumido).",
          sugestoes: [],
        });
        return;
      }

      if (
        !dataHoraInputValida(formularioAgendamento.inicio) ||
        !dataHoraInputValida(formularioAgendamento.fim)
      ) {
        setErroModal({
          mensagem:
            "Confira a data: informe dia, mês e ano válidos (ano com 4 dígitos).",
          sugestoes: [],
        });

        return;
      }

      if (
        new Date(formularioAgendamento.fim) <=
          new Date(formularioAgendamento.inicio)
      ) {
        setErroModal({
          mensagem:
            "Confira o horário: o término precisa ser depois do início.",
          sugestoes: [],
        });

        return;
      }

      if (
        formularioAgendamento
          .status ===
          "CANCELADO" &&
        !formularioAgendamento
          .motivoCancelamento
          .trim()
      ) {
        setErroModal({
          mensagem: "Informe o motivo do cancelamento.",
          sugestoes: [],
        });

        return;
      }

      const dados = {
        pacienteId:
          formularioAgendamento
            .pacienteId,

        profissionalId:
          formularioAgendamento
            .profissionalId ||
          null,

        titulo:
          formularioAgendamento
            .titulo,

        procedimento:
          formularioAgendamento
            .procedimento ||
          null,

        procedimentoId:
          formularioAgendamento.procedimentoId || null,

        tipo:
          formularioAgendamento
            .tipo,

        status:
          formularioAgendamento
            .status,

        origem:
          formularioAgendamento
            .origem,

        inicio:
          converterInputParaIso(
            formularioAgendamento
              .inicio,
          ),

        fim:
          converterInputParaIso(
            formularioAgendamento
              .fim,
          ),

        sala:
          salas.some((sala) => sala.nome === formularioAgendamento.sala)
            ? formularioAgendamento.sala
            : null,

        observacoes:
          formularioAgendamento
            .observacoes ||
          null,

        cor:
          formularioAgendamento
            .cor,

        motivoCancelamento:
          formularioAgendamento
            .motivoCancelamento ||
          null,
      };

      const respostaAgendamento = agendamentoEmEdicao
        ? await api.put<Agendamento>(
            `/agendamentos/${agendamentoEmEdicao.id}`,
            dados,
          )
        : await api.post<Agendamento>("/agendamentos", dados);

      mostrarMensagem(
        agendamentoEmEdicao
          ? "Agendamento atualizado com sucesso."
          : "Agendamento criado com sucesso.",
      );
      const salvo = respostaAgendamento.data;
      if (salvo?.id) {
        setAgenda((atual) => ({
          ...atual,
          agendamentos: [
            ...atual.agendamentos.filter((item) => item.id !== salvo.id),
            salvo,
          ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
        }));
      }
      if (salvo?.id) {
        setProximoPassoAgenda({
          pacienteId: salvo.pacienteId,
          pacienteNome: salvo.paciente?.nome || undefined,
          procedimentoId: salvo.procedimentoId || undefined,
          procedimentoNome:
            salvo.procedimentoCadastro?.nome ||
            salvo.procedimento ||
            undefined,
          valor:
            salvo.procedimentoCadastro?.valorPadrao != null
              ? String(salvo.procedimentoCadastro.valorPadrao)
              : undefined,
          data: salvo.inicio?.slice(0, 10),
          profissionalId: salvo.profissionalId || undefined,
          agendamentoId: salvo.id,
        });
      }

      setModalAberto(
        null,
      );

      setAgendamentoEmEdicao(
        null,
      );

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      setErroModal(
        extrairErroModal(
          error,
          "Não foi possível salvar o agendamento.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  async function salvarBloqueio(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      if (
        !formularioBloqueio
          .titulo
          .trim()
      ) {
        setErroModal({
          mensagem: "Informe o título do bloqueio.",
          sugestoes: [],
        });

        return;
      }

      if (
        !dataHoraInputValida(formularioBloqueio.inicio) ||
        !dataHoraInputValida(formularioBloqueio.fim)
      ) {
        setErroModal({
          mensagem:
            "Confira a data do bloqueio: informe dia, mês e ano válidos (ano com 4 dígitos).",
          sugestoes: [],
        });

        return;
      }

      if (
        new Date(formularioBloqueio.fim) <=
          new Date(formularioBloqueio.inicio)
      ) {
        setErroModal({
          mensagem:
            "Confira o horário do bloqueio: o término precisa ser depois do início.",
          sugestoes: [],
        });

        return;
      }

      const dados = {
        profissionalId:
          formularioBloqueio
            .profissionalId ||
          null,

        titulo:
          formularioBloqueio
            .titulo,

        inicio:
          converterInputParaIso(
            formularioBloqueio
              .inicio,
          ),

        fim:
          converterInputParaIso(
            formularioBloqueio
              .fim,
          ),

        diaInteiro:
          formularioBloqueio
            .diaInteiro,

        motivo:
          formularioBloqueio
            .motivo ||
          null,

        cor:
          formularioBloqueio
            .cor,
      };

      const respostaBloqueio = bloqueioEmEdicao
        ? await api.put(
            `/bloqueios-agenda/${bloqueioEmEdicao.id}`,
            dados,
          )
        : await api.post(
            "/bloqueios-agenda",
            dados,
          );

      mostrarMensagem(
        bloqueioEmEdicao
          ? "Bloqueio atualizado com sucesso."
          : "Horário bloqueado com sucesso.",
      );

      const bloqueioSalvo =
        respostaBloqueio.data?.bloqueio || respostaBloqueio.data;
      if (bloqueioSalvo?.id) {
        setAgenda((atual) => ({
          ...atual,
          bloqueios: [
            ...atual.bloqueios.filter((item) => item.id !== bloqueioSalvo.id),
            bloqueioSalvo,
          ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
        }));
      }

      setModalAberto(
        null,
      );

      setBloqueioEmEdicao(
        null,
      );

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      setErroModal(
        extrairErroModal(
          error,
          "Não foi possível salvar o bloqueio.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  async function atualizarStatus(
    agendamento:
      Agendamento,
    novoStatus:
      StatusAgendamento,
  ) {
    let motivoCancelamento:
      string |
      undefined;

    if (
      novoStatus ===
      "CANCELADO"
    ) {
      const motivo = await pedirMotivoInterno({
        titulo: "Cancelar este agendamento?",
        rotuloMotivo: "Motivo do cancelamento",
        confirmar: "Cancelar agendamento",
        minimoCaracteres: 3,
      });
      if (motivo === null) {
        return;
      }
      motivoCancelamento = motivo;
    }

    try {
      setProcessandoAcao(
        novoStatus,
      );

      limparAvisos();

      await api.patch(
        `/agendamentos/${agendamento.id}/status`,
        { status: novoStatus, motivoCancelamento },
      );
      setAgenda((atual) => ({
        ...atual,
        agendamentos: atual.agendamentos.map((item) =>
          item.id === agendamento.id ? { ...item, status: novoStatus } : item,
        ),
      }));

      mostrarMensagem(
        `Agendamento alterado para ${nomesStatus[
          novoStatus
        ].toLowerCase()}.`,
      );

      if (novoStatus === "ATENDIDO") {
        setProximoPassoAgenda({
          pacienteId: agendamento.pacienteId,
          pacienteNome: agendamento.paciente?.nome || undefined,
          procedimentoId: agendamento.procedimentoId || undefined,
          procedimentoNome:
            agendamento.procedimentoCadastro?.nome ||
            agendamento.procedimento ||
            undefined,
          valor:
            agendamento.procedimentoCadastro?.valorPadrao != null
              ? String(agendamento.procedimentoCadastro.valorPadrao)
              : undefined,
          data: agendamento.inicio?.slice(0, 10),
          profissionalId: agendamento.profissionalId || undefined,
          agendamentoId: agendamento.id,
        });
      }

      setModalAberto(
        null,
      );

      setAgendamentoEmEdicao(
        null,
      );

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      setErroModal(
        extrairErroModal(
          error,
          "Não foi possível atualizar o status.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function excluirAgendamento() {
    if (
      !agendamentoEmEdicao
    ) {
      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir este agendamento?",
      texto:
        "Tem certeza que deseja excluir definitivamente este agendamento?",
      confirmar: "Excluir agendamento",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoAcao(
        "EXCLUIR",
      );

      limparAvisos();

      await api.delete(
        `/agendamentos/${agendamentoEmEdicao.id}`,
      );

      mostrarMensagem(
        "Agendamento excluído com sucesso.",
      );

      setModalAberto(
        null,
      );

      setAgendamentoEmEdicao(
        null,
      );

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      setErroModal(
        extrairErroModal(
          error,
          "Não foi possível excluir o agendamento.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function excluirBloqueio() {
    if (
      !bloqueioEmEdicao
    ) {
      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir este bloqueio?",
      texto: "Tem certeza que deseja excluir este bloqueio?",
      confirmar: "Excluir bloqueio",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoAcao(
        "EXCLUIR",
      );

      limparAvisos();

      await api.delete(
        `/bloqueios-agenda/${bloqueioEmEdicao.id}`,
      );

      mostrarMensagem(
        "Bloqueio excluído com sucesso.",
      );

      setModalAberto(
        null,
      );

      setBloqueioEmEdicao(
        null,
      );

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      setErroModal(
        extrairErroModal(
          error,
          "Não foi possível excluir o bloqueio.",
        ),
      );
    } finally {
      setProcessandoAcao(
        "",
      );
    }
  }

  async function moverOuRedimensionarEvento(
    info:
      AlteracaoEventoCalendario,
  ) {
    const inicio =
      info.event.start;

    if (
      !inicio
    ) {
      info.revert();
      return;
    }

    const fim =
      info.event.end ||
      new Date(
        inicio.getTime() +
          30 *
            60 *
            1000,
      );

    try {
      const tipoRegistro =
        info.event.extendedProps
          .tipoRegistro;

      if (
        tipoRegistro ===
          "AGENDAMENTO"
      ) {
        const agendamento =
          info.event.extendedProps
            .agendamento;

        if (
          !agendamento
        ) {
          info.revert();
          return;
        }

        await api.put(
          `/agendamentos/${agendamento.id}`,
          {
            inicio:
              inicio.toISOString(),

            fim:
              fim.toISOString(),
          },
        );

        mostrarMensagem(
          "Agendamento reagendado com sucesso.",
        );
      } else {
        const bloqueio =
          info.event.extendedProps
            .bloqueio;

        if (
          !bloqueio
        ) {
          info.revert();
          return;
        }

        await api.put(
          `/bloqueios-agenda/${bloqueio.id}`,
          {
            inicio:
              inicio.toISOString(),

            fim:
              fim.toISOString(),
          },
        );

        mostrarMensagem(
          "Bloqueio alterado com sucesso.",
        );
      }

      if (
        periodoAtual
      ) {
        await carregarAgenda(
          periodoAtual,
        );
      }
    } catch (error) {
      console.error(
        error,
      );

      info.revert();

      mostrarErro(
        extrairErro(
          error,
          "Não foi possível alterar o horário.",
        ),
      );
    }
  }


  /*
   * SYNC_AUTOMATICO_AGENDA
   *
   * Mantem a Agenda desktop sincronizada com alteracoes
   * realizadas pelo app mobile ou por outra sessao.
   *
   * Atualiza:
   * - a cada 15 segundos;
   * - ao voltar para esta aba;
   * - ao voltar o foco para a janela.
   */
  useEffect(() => {
    if (!periodoAtual) {
      return;
    }

    let atualizando =
      false;

    const sincronizarAgenda =
      async () => {
        if (atualizando) {
          return;
        }

        atualizando =
          true;

        try {
          await carregarAgenda(
            periodoAtual,
          );
        } catch (error) {
          /*
           * A carga normal da tela ja possui
           * tratamento de erro.
           *
           * Na sincronizacao silenciosa,
           * evitamos interromper o usuario.
           */
          console.error(
            "Falha ao sincronizar agenda:",
            error,
          );
        } finally {
          atualizando =
            false;
        }
      };

    const aoFocarJanela =
      () => {
        void sincronizarAgenda();
      };

    const aoMudarVisibilidade =
      () => {
        if (
          document.visibilityState ===
          "visible"
        ) {
          void sincronizarAgenda();
        }
      };

    const intervalo =
      window.setInterval(
        () => {
          if (
            document.visibilityState ===
            "visible"
          ) {
            void sincronizarAgenda();
          }
        },
        15000,
      );

    window.addEventListener(
      "focus",
      aoFocarJanela,
    );

    document.addEventListener(
      "visibilitychange",
      aoMudarVisibilidade,
    );

    return () => {
      window.clearInterval(
        intervalo,
      );

      window.removeEventListener(
        "focus",
        aoFocarJanela,
      );

      document.removeEventListener(
        "visibilitychange",
        aoMudarVisibilidade,
      );
    };
  }, [periodoAtual]);


  return (
    <main className="agenda-page">
      <header className="agenda-header">
        <div>
          <span className="agenda-eyebrow">
            ORGANIZAÇÃO DA CLÍNICA
          </span>

          <h1>
            Agenda clínica
          </h1>

          <p>
            Gerencie avaliações, procedimentos, retornos e bloqueios de horário.
          </p>
        </div>

        <div className="agenda-header-actions">
          <button
            type="button"
            className="agenda-button secondary"
            onClick={() =>
              abrirNovoBloqueio()
            }
          >
            <FiLock />

            Bloquear horário
          </button>

          <button
            type="button"
            className="agenda-button primary"
            onClick={() =>
              abrirNovoAgendamento()
            }
            disabled={
              carregandoCadastros
            }
          >
            <FiPlus />

            Novo agendamento
          </button>
        </div>
      </header>

      {proximoPassoAgenda && (
        <ProximoPasso
          titulo="Próximo passo"
          descricao="Agendamento registrado. Ao concluir o atendimento, registre a evolução já pré-preenchida com paciente, procedimento e data."
          acoes={[
            {
              rotulo: "Registrar evolução",
              principal: true,
              href: urlEvolucaoPaciente(proximoPassoAgenda.pacienteId, {
                pacienteNome: proximoPassoAgenda.pacienteNome,
                procedimentoId: proximoPassoAgenda.procedimentoId,
                procedimentoNome: proximoPassoAgenda.procedimentoNome,
                valor: proximoPassoAgenda.valor,
                data: proximoPassoAgenda.data,
                profissionalId: proximoPassoAgenda.profissionalId,
                agendamentoId: proximoPassoAgenda.agendamentoId,
              }),
            },
          ]}
        />
      )}

      {mensagem && (
        <div role="status" className="agenda-alert success">
          <FiCheckCircle />

          <span>
            {mensagem}
          </span>
        </div>
      )}

      {erro && (
        <div role="alert" className="agenda-alert error">
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}

      <section className="agenda-summary-grid">
        <article className="agenda-summary-card total">
          <div>
            <FiCalendar />
          </div>

          <span>Agendamentos no período exibido</span>

          <strong>
            {estatisticas.total}
          </strong>

          <small>
            {`${estatisticas.confirmados} confirmados · ${estatisticas.agendados} agendados/em atendimento · ${estatisticas.atendidos} atendidos · ${estatisticas.canceladosFaltas} cancelados/faltas`}
          </small>
          <small>
            {`Na grade: ${estatisticas.grade} itens (${estatisticas.total} agendamentos + ${estatisticas.bloqueios} bloqueios)${estatisticas.foraHorarioGrade > 0 ? ` · ${estatisticas.foraHorarioGrade} começam fora de 08h–20h e não aparecem na grade semana/dia` : ""}`}
          </small>
        </article>

        <article className="agenda-summary-card today">
          <div>
            <FiClock />
          </div>

          <span>
            Atendimentos hoje (no período/filtros exibidos)
          </span>

          <strong>
            {estatisticas.hoje}
          </strong>
        </article>

        <article className="agenda-summary-card confirmed">
          <div>
            <FiUserCheck />
          </div>

          <span>Confirmados no período exibido</span>

          <strong>
            {estatisticas.confirmados}
          </strong>

          <small>
            {`de ${estatisticas.total} agendamentos no período, com os filtros atuais`}
          </small>
          {resumoConfirmacoes && (
            <small>
              {`Hoje e amanhã (mesma conta de Confirmações/WhatsApp): ${resumoConfirmacoes.confirmados} confirmados · ${resumoConfirmacoes.aguardando} aguardando confirmação · ${resumoConfirmacoes.semMensagem} sem mensagem`}
            </small>
          )}
        </article>

        <article className="agenda-summary-card attended">
          <div>
            <FiCheck />
          </div>

          <span>Atendidos no período exibido</span>

          <strong>
            {estatisticas.atendidos}
          </strong>
        </article>

        <article className="agenda-summary-card blocked">
          <div>
            <FiLock />
          </div>

          <span>Bloqueios no período exibido</span>

          <strong>
            {estatisticas.bloqueios}
          </strong>
        </article>
      </section>

      <section className="agenda-filter-card">
        <label>
          <span>
            Profissional
          </span>

          <select
            value={
              filtroProfissional
            }
            onChange={(
              event,
            ) =>
              setFiltroProfissional(
                event.target.value,
              )
            }
          >
            <option value="">
              Todos os profissionais
            </option>

            {profissionais.map(
              (
                profissional,
              ) => (
                <option
                  key={
                    profissional.id
                  }
                  value={
                    profissional.id
                  }
                >
                  {profissional.nome}
                  {profissional.areasPermitidas?.includes("AMBAS") ||
                  (profissional.areasPermitidas?.includes("ODONTOLOGIA") &&
                    profissional.areasPermitidas?.includes("HARMONIZACAO"))
                    ? " · Ambas"
                    : ""}
                </option>
              ),
            )}
          </select>
        </label>

        <label>
          <span>
            Situação
          </span>

          <select
            value={
              filtroStatus
            }
            onChange={(
              event,
            ) =>
              setFiltroStatus(
                event.target
                  .value as
                  FiltroStatus,
              )
            }
          >
            <option value="TODOS">
              Todas as situações
            </option>

            {statusAgendamento.map(
              (
                status,
              ) => (
                <option
                  key={
                    status
                  }
                  value={
                    status
                  }
                >
                  {nomesStatus[status]}
                </option>
              ),
            )}
          </select>
        </label>

        <button
          type="button"
          onClick={() => {
            if (
              periodoAtual
            ) {
              void carregarAgenda(
                periodoAtual,
              );
            }
          }}
          disabled={
            carregandoAgenda
          }
        >
          <FiRefreshCw
            className={
              carregandoAgenda
                ? "is-spinning"
                : ""
            }
          />

          Atualizar
        </button>

        <div className="agenda-filter-legend">
          <span>
            Clique em um horário vazio para agendar.
          </span>

          <small>
            Arraste um evento para reagendar.
          </small>
        </div>
      </section>

      <div className="agenda-main-layout">
        <section className="agenda-calendar-card">
          {carregandoAgenda && (
            <div className="agenda-calendar-loading">
              <FiRefreshCw />

              Atualizando agenda...
            </div>
          )}

          <FullCalendar
            plugins={[
              dayGridPlugin,
              timeGridPlugin,
              interactionPlugin,
            ]}
            locale={
              ptBrLocale
            }
            initialView="timeGridWeek"
            headerToolbar={{
              left:
                "prev,next today",

              center:
                "title",

              right:
                "dayGridMonth,timeGridWeek,timeGridDay",
            }}
            buttonText={{
              today:
                "Hoje",

              month:
                "Mês",

              week:
                "Semana",

              day:
                "Dia",
            }}
            buttonHints={{
              prev: (rotulo: string) =>
                rotulo === "Semana"
                  ? "Semana anterior"
                  : rotulo === "Mês"
                    ? "Mês anterior"
                    : "Dia anterior",
              next: (rotulo: string) =>
                rotulo === "Semana"
                  ? "Próxima semana"
                  : rotulo === "Mês"
                    ? "Próximo mês"
                    : "Próximo dia",
            }}
            events={
              eventos
            }
            selectable
            selectMirror
            editable
            eventResizableFromStart
            nowIndicator
            navLinks
            allDaySlot={
              false
            }
            firstDay={1}
            slotMinTime="08:00:00"
            slotMaxTime="20:00:00"
            slotDuration="00:30:00"
            snapDuration="00:15:00"
            scrollTime="08:00:00"
            dayMaxEvents={3}
            height="auto"
            businessHours={[
              {
                daysOfWeek: [
                  1,
                  2,
                  3,
                  4,
                  5,
                  6,
                ],

                startTime:
                  "08:00",

                endTime:
                  "19:30",
              },
            ]}
            eventTimeFormat={{
              hour:
                "2-digit",

              minute:
                "2-digit",

              hour12:
                false,
            }}
            slotLabelFormat={{
              hour:
                "2-digit",

              minute:
                "2-digit",

              hour12:
                false,
            }}
            datesSet={
              registrarPeriodo
            }
            select={
              selecionarHorario
            }
            eventClick={
              clicarEvento
            }
            eventDrop={
              moverOuRedimensionarEvento
            }
            eventResize={
              moverOuRedimensionarEvento
            }
          />
        </section>

        <aside className="agenda-upcoming-card">
          <div className="agenda-upcoming-header">
            <div>
              <span>
                PRÓXIMOS HORÁRIOS
              </span>

              <h2>
                Próximos atendimentos
              </h2>

              {rotuloPeriodoExibido && (
                <small>
                  No período exibido no calendário:{" "}
                  {
                    rotuloPeriodoExibido
                  }
                </small>
              )}
            </div>

            <strong>
              {proximosTodos.length}
            </strong>
          </div>

          {proximosAgendamentos.length ===
          0 ? (
            <div className="agenda-empty">
              <FiCalendar />

              <strong>
                Nenhum horário próximo neste recorte
              </strong>

              <p>
                Não há agendamentos futuros no período exibido no
                calendário
                {rotuloPeriodoExibido
                  ? ` (${rotuloPeriodoExibido})`
                  : ""}
                , com os filtros atuais. Agendamentos fora desse
                período não aparecem aqui — navegue para outra
                semana ou mês para vê-los.
              </p>
            </div>
          ) : (
            <div className="agenda-upcoming-list">
              {proximosAgendamentos.map(
                (
                  agendamento,
                ) => (
                  <button
                    type="button"
                    key={
                      agendamento.id
                    }
                    className="agenda-upcoming-item"
                    onClick={() =>
                      editarAgendamento(
                        agendamento,
                      )
                    }
                  >
                    <div
                      className="agenda-upcoming-time"
                      style={{
                        borderColor:
                          agendamento.cor,
                      }}
                    >
                      <strong>
                        {formatarHorario(
                          agendamento.inicio,
                        )}
                      </strong>

                      <span>
                        {new Intl.DateTimeFormat(
                          "pt-BR",
                          {
                            day: "2-digit",
                            month: "short",
                          },
                        ).format(
                          new Date(
                            agendamento.inicio,
                          ),
                        )}
                      </span>
                    </div>

                    <div className="agenda-upcoming-description">
                      <strong>
                        {obterNomePaciente(
                          agendamento.paciente,
                        )}
                      </strong>

                      {(agendamento.procedimentoCadastro?.nome ||
                        agendamento.procedimento ||
                        agendamento.titulo) && (
                        <span>
                          {agendamento.procedimentoCadastro?.nome ||
                            agendamento.procedimento ||
                            agendamento.titulo}
                        </span>
                      )}

                      <small>
                        {agendamento.sala ||
                          "Sala não informada"}
                      </small>
                    </div>

                    <span
                      className={`agenda-status agenda-status-${agendamento.status.toLowerCase()}`}
                    >
                      {nomesStatus[
                        agendamento.status
                      ]}
                    </span>
                  </button>
                ),
              )}
            </div>
          )}
        </aside>
      </div>

      {modalAberto && (
        <div
          className="agenda-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={
            fecharModal
          }
        >
          <div
            className="agenda-modal"
            onClick={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <div className="agenda-modal-header">
              <div>
                <span>
                  {modalAberto ===
                  "AGENDAMENTO"
                    ? agendamentoEmEdicao
                      ? "EDITAR HORÁRIO"
                      : "NOVO HORÁRIO"
                    : bloqueioEmEdicao
                      ? "EDITAR BLOQUEIO"
                      : "NOVO BLOQUEIO"}
                </span>

                <h2>
                  {modalAberto ===
                  "AGENDAMENTO"
                    ? agendamentoEmEdicao
                      ? "Editar agendamento"
                      : "Novo agendamento"
                    : bloqueioEmEdicao
                      ? "Editar bloqueio"
                      : "Bloquear horário"}
                </h2>
              </div>

              <button
                type="button"
                className="agenda-modal-close"
                onClick={
                  fecharModal
                }
              >
                <FiX />
              </button>
            </div>

            {modalAberto ===
            "AGENDAMENTO" ? (
              <form
                onSubmit={
                  salvarAgendamento
                }
              >
                {erroModal && (
                  <div
                    className="agenda-modal-erro"
                    role="alert"
                  >
                    <FiAlertTriangle />
                    <div>
                      <p>{erroModal.mensagem}</p>
                      {sugestoesRealmenteLivres(erroModal.sugestoes, formularioAgendamento.profissionalId || formularioBloqueio.profissionalId).length > 0 && (
                        <>
                          <span>
                            Horários livres próximos (horário de
                            Brasília) — clique para usar:
                          </span>
                          <div className="agenda-sugestoes-horarios">
                            {sugestoesRealmenteLivres(erroModal.sugestoes, formularioAgendamento.profissionalId || formularioBloqueio.profissionalId).map((sugestao) => (
                              <button
                                key={sugestao.inicio}
                                type="button"
                                onClick={() =>
                                  aplicarSugestaoHorario(sugestao)
                                }
                              >
                                {sugestao.inicioLocal} às{" "}
                                {sugestao.fimLocal}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="agenda-form-grid">
                  <label className="agenda-field agenda-full-field">
                    <span>
                      Paciente *
                    </span>

                    <SeletorBuscavel
                      required
                      ariaLabel="Paciente"
                      placeholder="Digite o nome do paciente..."
                      valor={
                        formularioAgendamento
                          .pacienteId
                      }
                      opcoes={pacientes.map((paciente) => ({
                        valor: paciente.id,
                        rotulo: obterNomePaciente(paciente),
                        detalhe: paciente.whatsapp || undefined,
                      }))}
                      onChange={(valor) => {
                        alterarCampoAgendamento("pacienteId", valor);
                        const paciente = pacientes.find((item) => item.id === valor);
                        const responsavel = obterProfissionalPadraoId(
                          profissionais,
                          null,
                          areaAtiva,
                          paciente?.responsavelAtendimentoId,
                        );
                        if (responsavel && !formularioAgendamento.profissionalId) {
                          alterarCampoAgendamento("profissionalId", responsavel);
                        }
                      }}
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Tipo
                    </span>

                    <select
                      value={
                        formularioAgendamento
                          .tipo
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "tipo",
                          event.target
                            .value as
                            TipoAgendamento,
                        )
                      }
                      required
                    >
                      <option value="">Selecione o tipo</option>
                      {tiposAgendamento.map(
                        (
                          tipo,
                        ) => (
                          <option
                            key={
                              tipo
                            }
                            value={
                              tipo
                            }
                          >
                            {nomesTipo[tipo]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="agenda-field">
                    <span>
                      Status
                    </span>

                    <select
                      value={
                        formularioAgendamento
                          .status
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "status",
                          event.target
                            .value as
                            StatusAgendamento,
                        )
                      }
                      required
                    >
                      <option value="">Selecione o status</option>
                      {statusAgendamento.map(
                        (
                          status,
                        ) => (
                          <option
                            key={
                              status
                            }
                            value={
                              status
                            }
                          >
                            {nomesStatus[status]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="agenda-field agenda-full-field">
                    <span>
                      Título *
                    </span>

                    <input
                      required
                      value={
                        formularioAgendamento
                          .titulo
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "titulo",
                          event.target
                            .value,
                        )
                      }
                      placeholder={exemplosPorArea.tituloAgendamento(areaAtiva)}
                    />
                  </label>

                  <div className="agenda-field agenda-full-field">
                    <SeletorProcedimento
                      rotulo="Procedimento (cadastro da área)"
                      procedimentoSelecionado={procedimentoAgenda}
                      nomeInicial={formularioAgendamento.procedimento}
                      placeholder="Digite para buscar — define título, duração e término"
                      onSelecionar={aplicarProcedimentoAgenda}
                    />
                    <label>
                      <span>Duração (minutos)</span>
                      <input
                        type="number"
                        min={5}
                        step={5}
                        value={formularioAgendamento.duracaoMinutos || ""}
                        onChange={(event) =>
                          alterarCampoAgendamento(
                            "duracaoMinutos",
                            event.target.value as never,
                          )
                        }
                      />
                      <small>
                        Vem do cadastro do procedimento; mudar aqui
                        recalcula o término.
                      </small>
                    </label>
                  </div>

                  <label className="agenda-field">
                    <span>
                      Início *
                    </span>

                    <input
                      type="datetime-local"
                      min="2000-01-01T00:00"
                      max="2100-12-31T23:59"
                      required
                      value={
                        formularioAgendamento
                          .inicio
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "inicio",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Término *
                    </span>

                    <input
                      type="datetime-local"
                      min="2000-01-01T00:00"
                      max="2100-12-31T23:59"
                      required
                      value={
                        formularioAgendamento
                          .fim
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "fim",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Profissional
                    </span>

                    <SeletorBuscavel
                      ariaLabel="Profissional"
                      placeholder="Digite o nome do profissional..."
                      rotuloVazio="Sem profissional definido"
                      valor={
                        formularioAgendamento
                          .profissionalId
                      }
                      opcoes={profissionais.map((profissional) => ({
                        valor: profissional.id,
                        rotulo: profissional.nome,
                      }))}
                      onChange={(valor) =>
                        alterarCampoAgendamento(
                          "profissionalId",
                          valor,
                        )
                      }
                    />
                    {profissionais.length === 0 && (
                      <AvisoSemProfissionais />
                    )}
                  </label>

                  <label className="agenda-field">
                    <span>
                      Sala
                    </span>

                    <select
                      value={formularioAgendamento.sala}
                      onChange={(event) =>
                        alterarCampoAgendamento("sala", event.target.value)
                      }
                    >
                      <option value="">Sem sala definida</option>
                      {salas.map((sala) => (
                        <option key={sala.id} value={sala.nome}>
                          {sala.nome}
                          {sala.localizacao ? ` — ${sala.localizacao}` : ""}
                        </option>
                      ))}
                      {/* Sala legada/indisponível não é opção válida:
                          o aviso abaixo pede uma sala ativa. */}
                    </select>
                    {salas.length === 0 && (
                      <small>
                        Nenhuma sala ativa no cadastro de salas de
                        atendimento.
                      </small>
                    )}
                    {formularioAgendamento.sala &&
                      salas.length > 0 &&
                      !salas.some((sala) => sala.nome === formularioAgendamento.sala) && (
                        <small role="alert">
                          A sala anterior (“{formularioAgendamento.sala}”) não está
                          ativa no cadastro. Escolha uma sala ativa ou deixe sem sala.
                        </small>
                      )}
                  </label>

                  <label className="agenda-field">
                    <span>
                      Origem
                    </span>

                    <select
                      value={
                        formularioAgendamento
                          .origem
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "origem",
                          event.target
                            .value as
                            OrigemAgendamento,
                        )
                      }
                      required
                    >
                      <option value="">Selecione a origem</option>
                      {origensAgendamento.map(
                        (
                          origem,
                        ) => (
                          <option
                            key={
                              origem
                            }
                            value={
                              origem
                            }
                          >
                            {nomesOrigem[origem]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="agenda-field">
                    <span>
                      Cor do evento
                    </span>

                    <input
                      type="color"
                      value={
                        formularioAgendamento
                          .cor
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "cor",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  {formularioAgendamento.status ===
                    "CANCELADO" && (
                    <label className="agenda-field agenda-full-field">
                      <span>
                        Motivo do cancelamento *
                      </span>

                      <textarea
                        required
                        rows={3}
                        value={
                          formularioAgendamento
                            .motivoCancelamento
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampoAgendamento(
                            "motivoCancelamento",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>
                  )}

                  <label className="agenda-field agenda-full-field">
                    <span>
                      Observações
                    </span>

                    <textarea
                      rows={4}
                      value={
                        formularioAgendamento
                          .observacoes
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoAgendamento(
                          "observacoes",
                          event.target
                            .value,
                        )
                      }
                      placeholder="Orientações, informações do atendimento ou observações internas."
                    />
                  </label>
                </div>

                {agendamentoEmEdicao && (
                  <div className="agenda-record-summary">
                    <div>
                      <span>
                        Paciente
                      </span>

                      <strong>
                        {obterNomePaciente(
                          agendamentoEmEdicao
                            .paciente,
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Horário atual
                      </span>

                      <strong>
                        {formatarDataHora(
                          agendamentoEmEdicao
                            .inicio,
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Status
                      </span>

                      <strong>
                        {nomesStatus[
                          agendamentoEmEdicao
                            .status
                        ]}
                      </strong>
                    </div>
                  </div>
                )}

                {agendamentoEmEdicao && (
                  <WhatsAppAgendaActions
                    agendamento={
                      agendamentoEmEdicao
                    }
                  />
                )}

                {agendamentoEmEdicao && (
                  <div className="agenda-quick-actions">
                    <span>
                      Ações rápidas
                    </span>

                    <div>
                      {agendamentoEmEdicao.status !==
                        "CONFIRMADO" && (
                        <button
                          type="button"
                          className="confirm"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void atualizarStatus(
                              agendamentoEmEdicao,
                              "CONFIRMADO",
                            )
                          }
                        >
                          <FiUserCheck />

                          Confirmar
                        </button>
                      )}

                      {agendamentoEmEdicao.status !==
                        "EM_ATENDIMENTO" && (
                        <button
                          type="button"
                          className="attendance"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void atualizarStatus(
                              agendamentoEmEdicao,
                              "EM_ATENDIMENTO",
                            )
                          }
                        >
                          <FiClock />

                          Iniciar
                        </button>
                      )}

                      {agendamentoEmEdicao.status !==
                        "ATENDIDO" && (
                        <button
                          type="button"
                          className="complete"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void atualizarStatus(
                              agendamentoEmEdicao,
                              "ATENDIDO",
                            )
                          }
                        >
                          <FiCheckCircle />

                          Concluir
                        </button>
                      )}

                      {agendamentoEmEdicao.status !==
                        "FALTOU" && (
                        <button
                          type="button"
                          className="missed"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void atualizarStatus(
                              agendamentoEmEdicao,
                              "FALTOU",
                            )
                          }
                        >
                          <FiUserX />

                          Faltou
                        </button>
                      )}

                      {agendamentoEmEdicao.status !==
                        "CANCELADO" && (
                        <button
                          type="button"
                          className="cancel"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void atualizarStatus(
                              agendamentoEmEdicao,
                              "CANCELADO",
                            )
                          }
                        >
                          <FiX />

                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="agenda-modal-actions">
                  <div>
                    {agendamentoEmEdicao && (
                      <>
                        <Link
                          to={`/pacientes/${agendamentoEmEdicao.pacienteId}`}
                          className="agenda-patient-link"
                        >
                          <FiUser />

                          Abrir paciente
                        </Link>

                        <button
                          type="button"
                          className="agenda-delete-button"
                          disabled={
                            Boolean(
                              processandoAcao,
                            )
                          }
                          onClick={() =>
                            void excluirAgendamento()
                          }
                        >
                          <FiTrash2 />

                          Excluir
                        </button>
                      </>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      className="agenda-button secondary"
                      onClick={
                        fecharModal
                      }
                      disabled={
                        salvando
                      }
                    >
                      Fechar
                    </button>

                    <button
                      type="submit"
                      className="agenda-button primary"
                      disabled={
                        salvando
                      }
                    >
                      <FiCheck />

                      {salvando
                        ? "Salvando..."
                        : agendamentoEmEdicao
                          ? "Atualizar"
                          : "Agendar"}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <form
                onSubmit={
                  salvarBloqueio
                }
              >
                {erroModal && (
                  <div
                    className="agenda-modal-erro"
                    role="alert"
                  >
                    <FiAlertTriangle />
                    <div>
                      <p>{erroModal.mensagem}</p>
                      {sugestoesRealmenteLivres(erroModal.sugestoes, formularioAgendamento.profissionalId || formularioBloqueio.profissionalId).length > 0 && (
                        <>
                          <span>
                            Horários livres próximos (horário de
                            Brasília) — clique para usar:
                          </span>
                          <div className="agenda-sugestoes-horarios">
                            {sugestoesRealmenteLivres(erroModal.sugestoes, formularioAgendamento.profissionalId || formularioBloqueio.profissionalId).map((sugestao) => (
                              <button
                                key={sugestao.inicio}
                                type="button"
                                onClick={() =>
                                  aplicarSugestaoHorario(sugestao)
                                }
                              >
                                {sugestao.inicioLocal} às{" "}
                                {sugestao.fimLocal}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="agenda-form-grid">
                  <label className="agenda-field agenda-full-field">
                    <span>
                      Título do bloqueio *
                    </span>

                    <input
                      required
                      value={
                        formularioBloqueio
                          .titulo
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "titulo",
                          event.target
                            .value,
                        )
                      }
                      placeholder="Ex.: Horário de almoço, reunião ou ausência"
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Início *
                    </span>

                    <input
                      type="datetime-local"
                      min="2000-01-01T00:00"
                      max="2100-12-31T23:59"
                      required
                      value={
                        formularioBloqueio
                          .inicio
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "inicio",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Término *
                    </span>

                    <input
                      type="datetime-local"
                      min="2000-01-01T00:00"
                      max="2100-12-31T23:59"
                      required
                      value={
                        formularioBloqueio
                          .fim
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "fim",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="agenda-field">
                    <span>
                      Profissional
                    </span>

                    <select
                      value={
                        formularioBloqueio
                          .profissionalId
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "profissionalId",
                          event.target
                            .value,
                        )
                      }
                    >
                      <option value="">
                        Bloqueio geral da clínica
                      </option>

                      {profissionais.map(
                        (
                          profissional,
                        ) => (
                          <option
                            key={
                              profissional.id
                            }
                            value={
                              profissional.id
                            }
                          >
                            {profissional.nome}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="agenda-field">
                    <span>
                      Cor
                    </span>

                    <input
                      type="color"
                      value={
                        formularioBloqueio
                          .cor
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "cor",
                          event.target
                            .value,
                        )
                      }
                    />
                  </label>

                  <label className="agenda-checkbox agenda-full-field">
                    <input
                      type="checkbox"
                      checked={
                        formularioBloqueio
                          .diaInteiro
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "diaInteiro",
                          event.target
                            .checked,
                        )
                      }
                    />

                    <span>
                      Este bloqueio ocupa o dia inteiro
                    </span>
                  </label>

                  <label className="agenda-field agenda-full-field">
                    <span>
                      Motivo
                    </span>

                    <textarea
                      rows={4}
                      value={
                        formularioBloqueio
                          .motivo
                      }
                      onChange={(
                        event,
                      ) =>
                        alterarCampoBloqueio(
                          "motivo",
                          event.target
                            .value,
                        )
                      }
                      placeholder="Explique o motivo do bloqueio."
                    />
                  </label>
                </div>

                <div className="agenda-modal-actions">
                  <div>
                    {bloqueioEmEdicao && (
                      <button
                        type="button"
                        className="agenda-delete-button"
                        disabled={
                          Boolean(
                            processandoAcao,
                          )
                        }
                        onClick={() =>
                          void excluirBloqueio()
                        }
                      >
                        <FiTrash2 />

                        Excluir bloqueio
                      </button>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      className="agenda-button secondary"
                      onClick={
                        fecharModal
                      }
                      disabled={
                        salvando
                      }
                    >
                      Fechar
                    </button>

                    <button
                      type="submit"
                      className="agenda-button primary"
                      disabled={
                        salvando
                      }
                    >
                      <FiLock />

                      {salvando
                        ? "Salvando..."
                        : bloqueioEmEdicao
                          ? "Atualizar bloqueio"
                          : "Bloquear horário"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default Agenda;