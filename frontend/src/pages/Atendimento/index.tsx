import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  FocusEvent as EventoFoco,
  FormEvent,
  KeyboardEvent as EventoTeclado,
  ReactNode,
} from "react";

import axios from "axios";

import {
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClipboard,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiMessageCircle,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiUser,
  FiUserPlus,
  FiX,
} from "react-icons/fi";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  moduloTenantHabilitado,
  obterContextoTenant,
} from "../../services/tenant-contexto";

import type {
  ContextoTenant,
} from "../../services/tenant-contexto";

import {
  aplicarTema,
} from "../../utils/tema";

import {
  criarEvolucaoPaciente,
  finalizarEvolucaoPaciente,
  listarEvolucoesPaciente,
} from "../../services/evolucoes";

import {
  listarProcedimentos,
} from "../../services/procedimentos";

import {
  listarSalasAtendimento,
} from "../../services/salas-atendimento";

import {
  criarAnamneseOdontologicaPaciente,
  listarAnamnesesOdontologicasPaciente,
} from "../../services/anamnese-odontologica";

import {
  criarAnamnesePaciente,
  listarAnamnesesPaciente,
} from "../../services/anamneses";

import {
  listarFormasPagamento,
} from "../../services/formas-pagamento";

import type {
  AreaSistemaPaciente,
  Paciente,
  PacienteFormData,
} from "../../types/paciente";

import type {
  Agendamento,
  ProfissionalAgenda,
  StatusAgendamento,
  TipoAgendamento,
} from "../../types/agenda";

import type {
  EvolucaoClinica,
  EvolucaoFormData,
  TipoEvolucaoClinica,
} from "../../types/evolucao";

import type {
  Procedimento,
} from "../../types/procedimentos";

import type {
  SalaAtendimento,
} from "../../types/salas-atendimento";

import type {
  AnamneseOdontologica,
  CamposAnamneseOdontologica,
  DadosAnamneseOdontologica,
} from "../../types/anamnese-odontologica";

import type {
  Anamnese,
  AnamneseFormData,
} from "../../types/anamnese";

import type {
  Orcamento,
  StatusOrcamento,
} from "../../types/orcamento";

import type {
  ContaReceber,
  FormaPagamentoFinanceiro,
  ParcelaReceber,
} from "../../types/financeiro";

import type {
  FormaPagamento,
} from "../../types/formas-pagamento";

import type {
  MensagemWhatsAppAgenda,
  RegistroMensagemWhatsAppAgenda,
  TipoMensagemWhatsAppAgenda,
} from "../../types/whatsapp-agenda";

import "./atendimento.css";

/*
 * ATENDIMENTO_FLUXO_LIVRE_V1
 * Página "Atendimento": tela única com as 6 etapas do fluxo natural de
 * atendimento (recepção -> agenda -> confirmação -> prontuário ->
 * orçamento -> pagamento) como seções na mesma página. As etapas são
 * apenas a ordem sugerida: nenhuma seção é bloqueada e tudo pode ser
 * feito fora de ordem (atender sem agendamento, orçar antes de
 * confirmar, pagar depois). O sistema SUGERE o próximo passo — a
 * primeira seção incompleta na ordem natural — e mostra o estado de
 * cada seção (concluída / falta fazer / opcional), sem impedir nada.
 * Não substitui as páginas atuais (Pacientes, Agenda,
 * CentralConfirmacoes, PacienteDetalhes, GestaoFinanceira).
 */

function extrairErro(
  error: unknown,
  mensagemPadrao: string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const erroResposta =
      error.response?.data
        ?.erro;

    if (
      typeof erroResposta ===
      "string" &&
      erroResposta.trim()
    ) {
      return erroResposta;
    }
  }

  return mensagemPadrao;
}

function formatarMoeda(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(
    Number(valor || 0),
  );
}

function formatarDataHora(
  valor: string | null,
) {
  if (!valor) {
    return "—";
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  );
}

function formatarData(
  valor: string | null,
) {
  if (!valor) {
    return "—";
  }

  const data =
    new Date(
      `${valor.slice(0, 10)}T12:00:00`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return valor.slice(0, 10);
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function obterDataLocalAtual() {
  const agora =
    new Date();

  const dataLocal =
    new Date(
      agora.getTime() -
        agora.getTimezoneOffset() *
          60 *
          1000,
    );

  return dataLocal
    .toISOString()
    .slice(0, 10);
}

function obterDataHoraLocalAtual(
  horasAdiante = 0,
) {
  const agora =
    new Date(
      Date.now() +
        horasAdiante *
          60 *
          60 *
          1000,
    );

  const dataLocal =
    new Date(
      agora.getTime() -
        agora.getTimezoneOffset() *
          60 *
          1000,
    );

  return dataLocal
    .toISOString()
    .slice(0, 16);
}

function converterInputParaIso(
  valor: string,
) {
  return new Date(
    valor,
  ).toISOString();
}

function converterNumero(
  valor: string,
) {
  const texto =
    String(valor ?? "")
      .trim()
      .replace(",", ".");

  const numero =
    Number(texto);

  return Number.isFinite(numero)
    ? numero
    : 0;
}

function criarPacienteFormInicial(
  areaInicial?: AreaSistemaPaciente,
): PacienteFormData {
  return {
    nome: "",
    cpf: "",
    rg: "",
    dataNascimento: "",
    sexo: "",
    telefone: "",
    whatsapp: "",
    email: "",
    instagram: "",
    profissao: "",
    estadoCivil: "",
    cep: "",
    rua: "",
    numero: "",
    bairro: "",
    cidade: "",
    estado: "",
    complemento: "",
    statusPaciente: "ATIVO",
    classificacaoPaciente: "PADRAO",
    dataUltimoContato: "",
    dataPrevistaRetorno: "",
    autorizaContato: true,
    preferenciaContato: "WHATSAPP",
    origemPacienteId: "",
    indicadorNome: "",
    campanhaOrigem: "",
    observacaoOrigem: "",
    responsavelAtendimentoId: "",
    nps: "",
    motivoInatividade: "",
    motivoPerda: "",
    observacoes: "",
    /*
     * O formulário já nasce com a área efetiva marcada, para o cadastro
     * nascer válido. Sem área inicial, o backend usa o ambiente atual.
     */
    areasAtendimento:
      areaInicial
        ? [areaInicial]
        : [],
  };
}

function criarAgendamentoFormInicial(
  profissionalId = "",
) {
  return {
    profissionalId,
    titulo: "Avaliação",
    procedimento: "",
    tipo: "AVALIACAO" as TipoAgendamento,
    inicio: obterDataHoraLocalAtual(1),
    fim: obterDataHoraLocalAtual(1.5),
    sala: "",
    observacoes: "",
  };
}

function criarEvolucaoFormInicial(
  dataBase = obterDataLocalAtual(),
): EvolucaoFormData {
  return {
    data: dataBase,
    tipo: "AVALIACAO",
    procedimentoId: "",
    quantidadeRealizada: "1.000",
    titulo: "",
    descricao: "",
    produtosUtilizados: "",
    fotos: "",
    observacoes: "",
    proximoRetorno: "",
  };
}

// Formulário da anamnese odontológica: mesmos campos da tela de anamnese
// (CamposAnamneseOdontologica), com strings vazias e booleanos falsos.
// Só um subconjunto é exibido no wizard; o restante vai com o padrão.
type FormularioAnamneseOdonto = {
  [Campo in keyof CamposAnamneseOdontologica]:
    CamposAnamneseOdontologica[Campo] extends boolean
      ? boolean
      : string;
};

function criarAnamneseOdontoInicial(): FormularioAnamneseOdonto {
  return {
    queixaPrincipal: "",
    historicoOdontologico: "",
    ultimaConsultaOdontologica: "",
    tratamentosOdontologicosAnteriores: "",
    diabetes: false,
    hipertensao: false,
    cardiopatias: false,
    gestante: false,
    lactante: false,
    epilepsia: false,
    autoimunes: false,
    hiv: false,
    hepatite: false,
    cancer: false,
    tabagismo: false,
    consumoAlcool: false,
    usaAnticoagulante: false,
    possuiAlergias: false,
    sangramentoExcessivo: false,
    reacaoAnestesia: false,
    medicamentosUso: "",
    cirurgiasAnteriores: "",
    alergiasDescricao: "",
    reacaoAnestesiaDescricao: "",
    observacoesSaude: "",
    frequenciaEscovacao: "",
    usaFioDental: false,
    sangramentoGengival: false,
    sensibilidadeDentaria: false,
    dorDentaria: false,
    dorLocalizacao: "",
    dorIntensidade: "",
    mauHalito: false,
    bocaSeca: false,
    feridasBucais: false,
    bruxismo: false,
    apertamentoDentario: false,
    usaProteseDentaria: false,
    usaAparelhoOrtodontico: false,
    respiracaoBucal: false,
    habitosBucais: "",
    estalosAtm: false,
    dorAtm: false,
    dificuldadeMastigacao: false,
    dificuldadeAberturaBoca: false,
    observacoes: "",
  };
}

function converterAnamneseOdonto(
  formulario: FormularioAnamneseOdonto,
): DadosAnamneseOdontologica {
  const dados: Record<string, unknown> = {
    ...formulario,
    dorIntensidade: formulario.dorIntensidade
      ? Number(formulario.dorIntensidade)
      : null,
  };

  Object.keys(dados).forEach((campo) => {
    const valor = dados[campo];

    if (typeof valor === "string") {
      dados[campo] = valor.trim() || null;
    }
  });

  return dados as DadosAnamneseOdontologica;
}

function criarAnamneseHarmonizacaoInicial(): AnamneseFormData {
  return {
    dataPreenchimento: obterDataLocalAtual(),
    diabetes: false,
    hipertensao: false,
    cardiopatias: false,
    gestante: false,
    lactante: false,
    alergias: false,
    epilepsia: false,
    autoimunes: false,
    herpes: false,
    hiv: false,
    hepatite: false,
    cancer: false,
    tabagismo: false,
    consumoAlcool: false,
    medicamentosUso: "",
    cirurgiasAnteriores: "",
    procedimentosEsteticos: "",
    alergiasDescricao: "",
    observacoes: "",
    frontal: false,
    glabela: false,
    olheiras: false,
    nariz: false,
    malar: false,
    bigodeChines: false,
    mandibula: false,
    queixo: false,
    labios: false,
    mento: false,
    pescoco: false,
    papada: false,
    pele: false,
    flacidez: false,
    assimetria: false,
    fototipo: "",
    classificacaoGlogau: "",
  };
}

interface ItemOrcamentoLocal {
  localId: string;
  procedimento: string;
  descricao: string;
  quantidade: string;
  valorUnitario: string;
}

function criarItemOrcamento(
  localId: string,
): ItemOrcamentoLocal {
  return {
    localId,
    procedimento: "",
    descricao: "",
    quantidade: "1",
    valorUnitario: "",
  };
}

function somarDiasData(
  data: string,
  dias: number,
) {
  const resultado = new Date(
    `${data.slice(0, 10)}T12:00:00`,
  );

  resultado.setDate(
    resultado.getDate() + dias,
  );

  return resultado
    .toISOString()
    .slice(0, 10);
}

function criarOrcamentoFormInicial(
  dataBase = obterDataLocalAtual(),
) {
  return {
    titulo: "Planejamento de tratamento",
    data: dataBase,
    validade: somarDiasData(dataBase, 15),
    desconto: "0",
    acrescimo: "0",
    formaPagamento: "Cartão de crédito",
    parcelas: "1",
    observacoes:
      "Planejamento sujeito à avaliação clínica no dia do procedimento.",
    itens: [criarItemOrcamento("item-1")],
  };
}

function criarContaFormInicial(
  dataBase = obterDataLocalAtual(),
) {
  return {
    orcamentoId: "",
    descricao: "",
    dataCompetencia: dataBase,
    valorTotal: "",
    numeroParcelas: "1",
    primeiroVencimento: dataBase,
    // A conta a receber não tem campo de forma de pagamento no
    // backend: a forma prevista fica no formulário e pré-preenche
    // o registro de pagamento da parcela.
    formaPagamento: "PIX" as FormaPagamentoFinanceiro,
    observacoes: "",
  };
}

function criarPagamentoFormInicial(
  saldo: number,
  formaPagamento: FormaPagamentoFinanceiro = "PIX",
  dataPagamento = obterDataLocalAtual(),
) {
  return {
    valor:
      saldo > 0
        ? saldo.toFixed(2)
        : "",
    formaPagamento,
    dataPagamento,
    numeroDocumento: "",
    observacoes: "",
  };
}

const nomesTipoAgendamento: Record<TipoAgendamento, string> = {
  AVALIACAO: "Avaliação",
  PROCEDIMENTO: "Procedimento",
  RETORNO: "Retorno",
  CONSULTA: "Consulta",
  MANUTENCAO: "Manutenção",
  OUTRO: "Outro",
};

const nomesStatusAgendamento: Record<StatusAgendamento, string> = {
  AGENDADO: "Agendado",
  CONFIRMADO: "Confirmado",
  EM_ATENDIMENTO: "Em atendimento",
  ATENDIDO: "Atendido",
  FALTOU: "Faltou",
  CANCELADO: "Cancelado",
};

const nomesTipoEvolucao: Record<TipoEvolucaoClinica, string> = {
  AVALIACAO: "Avaliação",
  PROCEDIMENTO: "Procedimento",
  RETORNO: "Retorno",
  INTERCORRENCIA: "Intercorrência",
  OBSERVACAO: "Observação",
};

const nomesFormaPagamentoFinanceiro: Record<FormaPagamentoFinanceiro, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Misto",
  OUTRO: "Outro",
};

const nomesStatusOrcamento: Record<StatusOrcamento, string> = {
  RASCUNHO: "Rascunho",
  ENVIADO: "Enviado",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  CONCLUIDO: "Concluído",
};

// Rótulo do orçamento no resumo: status real e, quando a conta
// vinculada está quitada, o indicativo de pago.
function rotuloStatusOrcamento(
  orcamento: Orcamento,
  conta: ContaReceber | null,
) {
  const rotulo =
    nomesStatusOrcamento[orcamento.status] ??
    orcamento.status;

  const quitado =
    conta !== null &&
    conta.orcamentoId === orcamento.id &&
    conta.saldo <= 0;

  return quitado ? `${rotulo} · Pago` : rotulo;
}

// Busca sem acento e sem diferenciar maiúsculas (autocomplete).
function normalizarTextoBusca(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// A forma de pagamento do orçamento é texto livre ("Cartão de
// crédito"); aqui ela vira a forma financeira da conta/pagamento.
function mapearFormaPagamentoFinanceiro(
  texto: string | null,
): FormaPagamentoFinanceiro | null {
  if (!texto) {
    return null;
  }

  const normalizado = normalizarTextoBusca(texto);

  if (normalizado.includes("pix")) return "PIX";
  if (normalizado.includes("credito")) return "CARTAO_CREDITO";
  if (normalizado.includes("debito")) return "CARTAO_DEBITO";
  if (
    normalizado.includes("dinheiro") ||
    normalizado.includes("especie")
  ) {
    return "DINHEIRO";
  }
  if (normalizado.includes("boleto")) return "BOLETO";
  if (
    normalizado.includes("transferencia") ||
    normalizado.includes("ted") ||
    normalizado.includes("doc")
  ) {
    return "TRANSFERENCIA";
  }
  if (normalizado.includes("cheque")) return "CHEQUE";
  if (normalizado.includes("misto")) return "MISTO";

  return null;
}

// Data local (aaaa-mm-dd) de um instante ISO, sem deslocar o dia
// pelo fuso: é a data do agendamento que as etapas herdam.
function dataLocalDeIso(valor: string) {
  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return valor.slice(0, 10);
  }

  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${data.getFullYear()}-${mes}-${dia}`;
}

// Fim do agendamento = início + duração cadastrada do procedimento,
// no formato do campo datetime-local.
function somarMinutosInputLocal(
  inicioLocal: string,
  minutos: number,
) {
  const inicio = new Date(inicioLocal);

  if (Number.isNaN(inicio.getTime())) {
    return inicioLocal;
  }

  const fim = new Date(
    inicio.getTime() + minutos * 60 * 1000,
  );

  const local = new Date(
    fim.getTime() -
      fim.getTimezoneOffset() * 60 * 1000,
  );

  return local.toISOString().slice(0, 16);
}

// Ao focar um campo numérico, o conteúdo fica selecionado: digitar
// substitui o valor (o "1" das parcelas não vira "13").
function selecionarConteudoAoFocar(
  event: EventoFoco<HTMLInputElement>,
) {
  event.currentTarget.select();
}

function rotuloProcedimento(procedimento: Procedimento) {
  return `${procedimento.nome} — ${formatarMoeda(
    procedimento.valorPadrao,
  )}`;
}

/*
 * Seleção de procedimento com busca: digitar filtra por nome ou
 * categoria (sem acento), cada opção mostra nome e valor formatado
 * e a escolha é explícita (clique ou Enter na opção destacada) —
 * nada muda só de navegar com as setas, ao contrário da lista
 * nativa que trocava o procedimento e gerava orçamento errado.
 * Focar limpa o texto para buscar; sair sem escolher volta ao
 * procedimento que já estava selecionado.
 */
function SeletorProcedimento({
  procedimentos,
  selecionado,
  aoSelecionar,
  aoLimpar,
  placeholder,
}: {
  procedimentos: Procedimento[];
  selecionado: Procedimento | null;
  aoSelecionar: (procedimento: Procedimento) => void;
  aoLimpar?: () => void;
  placeholder: string;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);

  const filtrados = useMemo(() => {
    const termo = normalizarTextoBusca(texto ?? "");

    if (!termo) {
      return procedimentos;
    }

    return procedimentos.filter(
      (procedimento) =>
        normalizarTextoBusca(procedimento.nome).includes(
          termo,
        ) ||
        normalizarTextoBusca(
          procedimento.categoria ?? "",
        ).includes(termo),
    );
  }, [procedimentos, texto]);

  function escolher(procedimento: Procedimento) {
    aoSelecionar(procedimento);
    setTexto(null);
    setAberto(false);
  }

  function aoTeclar(
    event: EventoTeclado<HTMLInputElement>,
  ) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setAberto(true);
      setDestaque((atual) =>
        filtrados.length === 0
          ? 0
          : (atual + 1) % filtrados.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setAberto(true);
      setDestaque((atual) =>
        filtrados.length === 0
          ? 0
          : (atual - 1 + filtrados.length) %
            filtrados.length,
      );
    } else if (event.key === "Enter") {
      if (aberto && filtrados[destaque]) {
        event.preventDefault();
        escolher(filtrados[destaque]);
      }
    } else if (event.key === "Escape") {
      setAberto(false);
      setTexto(null);
    }
  }

  return (
    <div className="atendimento-autocomplete">
      <input
        type="text"
        role="combobox"
        aria-expanded={aberto}
        aria-label="Buscar procedimento pelo nome"
        autoComplete="off"
        value={
          texto ??
          (selecionado
            ? rotuloProcedimento(selecionado)
            : "")
        }
        placeholder={
          selecionado
            ? rotuloProcedimento(selecionado)
            : placeholder
        }
        onFocus={() => {
          setTexto("");
          setDestaque(0);
          setAberto(true);
        }}
        onChange={(event) => {
          setTexto(event.target.value);
          setDestaque(0);
          setAberto(true);
        }}
        onKeyDown={aoTeclar}
        onBlur={() => {
          setAberto(false);
          setTexto(null);
        }}
      />

      {selecionado && aoLimpar && (
        <button
          type="button"
          className="atendimento-autocomplete-limpar"
          aria-label="Limpar procedimento selecionado"
          onMouseDown={(event) => {
            event.preventDefault();
            aoLimpar();
            setTexto(null);
            setAberto(false);
          }}
        >
          <FiX />
        </button>
      )}

      {aberto && (
        <ul
          className="atendimento-autocomplete-lista"
          role="listbox"
        >
          {filtrados.length === 0 ? (
            <li className="atendimento-autocomplete-vazio">
              Nenhum procedimento encontrado para essa busca.
            </li>
          ) : (
            filtrados.slice(0, 50).map((procedimento, indice) => (
              <li key={procedimento.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={indice === destaque}
                  className={
                    indice === destaque
                      ? "atendimento-autocomplete-opcao atendimento-autocomplete-opcao--destaque"
                      : "atendimento-autocomplete-opcao"
                  }
                  onMouseDown={(event) => {
                    event.preventDefault();
                    escolher(procedimento);
                  }}
                  onMouseEnter={() => setDestaque(indice)}
                >
                  <span>{procedimento.nome}</span>
                  <strong>
                    {formatarMoeda(
                      procedimento.valorPadrao,
                    )}
                  </strong>
                  {procedimento.duracaoMinutos > 0 && (
                    <small>
                      {procedimento.duracaoMinutos} min
                    </small>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

interface PassoFluxo {
  id: number;
  titulo: string;
  descricao: string;
  // Slug do catálogo de módulos do tenant; null = sempre visível.
  modulo: string | null;
  // Etapas 3, 4 e 5 são opcionais: podem ficar para depois sem quebrar o fluxo.
  podePular: boolean;
}

const PASSOS_FLUXO: PassoFluxo[] = [
  {
    id: 1,
    titulo: "Recepção",
    descricao:
      "Encontre o paciente pelo nome, CPF ou telefone. Se for a primeira visita, cadastre-o aqui mesmo antes de continuar.",
    modulo: "PACIENTES",
    podePular: false,
  },
  {
    id: 2,
    titulo: "Agenda",
    descricao:
      "Agende a consulta: escolha a data e a hora, o profissional, a sala e o procedimento. Você também pode aproveitar um agendamento já existente.",
    modulo: "AGENDA",
    podePular: false,
  },
  {
    id: 3,
    titulo: "Confirmação",
    descricao:
      "Envie a confirmação ou o lembrete pelo WhatsApp e registre o envio. Quando o paciente confirmar, marque a consulta como confirmada.",
    modulo: "CONFIRMACOES",
    podePular: true,
  },
  {
    id: 4,
    titulo: "Atendimento / Prontuário",
    descricao:
      "Registre a evolução do atendimento e a anamnese do paciente. A evolução fica salva como rascunho e pode ser finalizada depois.",
    modulo: "PRONTUARIO",
    podePular: true,
  },
  {
    id: 5,
    titulo: "Orçamento",
    descricao:
      "Monte o orçamento com os procedimentos, valores, desconto e número de parcelas. Depois de criado, ele pode ser aprovado e usado no pagamento.",
    modulo: "ORCAMENTOS",
    podePular: true,
  },
  {
    id: 6,
    titulo: "Pagamento",
    descricao:
      "Crie a conta a receber (a partir do orçamento ou avulsa) e registre o pagamento da parcela, com forma de pagamento e data.",
    modulo: "FINANCEIRO",
    podePular: false,
  },
];

const ICONES_PASSO = [
  FiUser,
  FiCalendar,
  FiMessageCircle,
  FiClipboard,
  FiFileText,
  FiDollarSign,
];

// Texto da sugestão de próximo passo, por seção.
const SUGESTOES_SECAO: Record<number, string> = {
  1: "Selecione ou cadastre o paciente para começar o atendimento.",
  2: "Agende a consulta deste paciente — ou aproveite um agendamento já marcado.",
  3: "Envie a confirmação pelo WhatsApp ou marque a consulta como confirmada.",
  4: "Registre a evolução do atendimento e a anamnese do paciente.",
  5: "Monte o orçamento com os procedimentos, valores e parcelas.",
  6: "Crie a conta a receber e registre o pagamento.",
};

function metaPasso(id: number): PassoFluxo {
  return (
    PASSOS_FLUXO.find((passo) => passo.id === id) ??
    PASSOS_FLUXO[0]
  );
}

// Cartão de uma seção da tela única de atendimento.
function SecaoAtendimento({
  id,
  icone: Icone,
  titulo,
  descricao,
  opcional,
  concluido,
  sugerido,
  estadoTexto,
  children,
}: {
  id: number;
  icone: typeof FiUser;
  titulo: string;
  descricao: string;
  opcional: boolean;
  concluido: boolean;
  sugerido: boolean;
  estadoTexto?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`atendimento-secao-${id}`}
      className={[
        "atendimento-secao",
        concluido ? "atendimento-secao--concluida" : "",
        sugerido ? "atendimento-secao--sugerida" : "",
      ]
        .join(" ")
        .trim()}
      aria-label={`Etapa ${id}: ${titulo}`}
    >
      <header className="atendimento-secao-header">
        <span className="atendimento-secao-icone">
          <Icone />
        </span>

        <div className="atendimento-secao-titulo">
          <span className="atendimento-secao-eyebrow">
            Etapa {id}
            {opcional ? " · Opcional" : ""}
          </span>

          <h2>{titulo}</h2>

          <p>{descricao}</p>
        </div>

        <span
          className={[
            "atendimento-secao-estado",
            concluido
              ? "atendimento-secao-estado--concluido"
              : sugerido
                ? "atendimento-secao-estado--sugerido"
                : "",
          ]
            .join(" ")
            .trim()}
        >
          {estadoTexto ??
            (concluido
              ? "Concluído"
              : sugerido
                ? "Sugerido"
                : "Falta fazer")}
        </span>
      </header>

      {children}
    </section>
  );
}

// Estado vazio de uma seção que precisa de um dado de outra seção
// (ex.: agendar sem paciente). Mostra o motivo e um atalho — nunca
// bloqueia a seção, que continua visível e alcançável.
function SecaoVazia({
  texto,
  rotulo,
  aoIr,
}: {
  texto: string;
  rotulo: string;
  aoIr: () => void;
}) {
  return (
    <div className="atendimento-secao-vazia">
      <p className="atendimento-vazio">{texto}</p>

      <button
        type="button"
        className="atendimento-button atendimento-button-secondary"
        onClick={aoIr}
      >
        {rotulo}
      </button>
    </div>
  );
}

/*
 * GUIA_PRIMEIRO_ACESSO_ATENDIMENTO_V1
 * Guia passo a passo do primeiro acesso à aba Atendimento: só explica
 * o que cada seção e cada campo faz. Não é um wizard e não bloqueia
 * nada — a tela fluida continua inteira por trás do guia, e fechar o
 * guia (concluir, pular, fechar ou Esc) nunca impede o uso de nenhuma
 * seção. A exibição é registrada por usuário no localStorage; depois
 * de dispensado, o guia só reabre pelo botão "Ver guia novamente".
 * Os textos descrevem os campos reais da página (labels e botões
 * existentes em cada seção), não campos inventados.
 */

const CHAVE_GUIA_ATENDIMENTO_VISTO =
  "atendimento-guia-visto";

function chaveGuiaAtendimentoVisto(
  usuarioId: string | null,
) {
  return `${CHAVE_GUIA_ATENDIMENTO_VISTO}:${
    usuarioId ?? "anonimo"
  }`;
}

function guiaAtendimentoJaVisto(
  usuarioId: string | null,
) {
  try {
    return (
      window.localStorage.getItem(
        chaveGuiaAtendimentoVisto(usuarioId),
      ) === "1"
    );
  } catch {
    return false;
  }
}

function marcarGuiaAtendimentoVisto(
  usuarioId: string | null,
) {
  try {
    window.localStorage.setItem(
      chaveGuiaAtendimentoVisto(usuarioId),
      "1",
    );
  } catch {
    // Armazenamento indisponível: o guia só não lembra que foi visto.
  }
}

interface CampoGuia {
  nome: string;
  descricao: string;
}

interface PassoGuiaAtendimento {
  // null = introdução; 1..6 = seção da página.
  secaoId: number | null;
  titulo: string;
  texto: string;
  campos: CampoGuia[];
}

const GUIA_INTRODUCAO: PassoGuiaAtendimento = {
  secaoId: null,
  titulo: "Como funciona o Atendimento",
  texto:
    "Esta tela reúne as 6 etapas do atendimento em uma só página, " +
    "na ordem natural: da recepção ao pagamento. Nada aqui é " +
    "bloqueado — você pode atender um paciente sem agendamento, " +
    "orçar antes de confirmar ou registrar o pagamento depois. O " +
    "sistema só sugere o próximo passo. Este guia explica o que " +
    "cada etapa e cada campo faz; no final, a tela fica livre para " +
    "você trabalhar.",
  campos: [
    {
      nome: "Etapas no topo",
      descricao:
        "Os 6 cartões mostram cada etapa e o estado dela: Concluído, " +
        "Sugerido ou Falta fazer. Clique em um cartão para rolar até " +
        "a seção.",
    },
    {
      nome: "Próximo passo sugerido",
      descricao:
        "A faixa escura abaixo dos cartões mostra a primeira etapa " +
        "incompleta e um botão para ir até ela. É só uma sugestão.",
    },
    {
      nome: "Resumo do atendimento",
      descricao:
        "Quando há um paciente selecionado, o quadro escuro no topo " +
        "mostra paciente, agendamento, orçamento e conta a receber.",
    },
  ],
};

const GUIA_SECOES: Record<
  number,
  { texto: string; campos: CampoGuia[] }
> = {
  1: {
    texto:
      "Tudo começa aqui: escolha quem será atendido. Busque um " +
      "paciente já cadastrado ou cadastre um novo na hora, sem sair " +
      "desta tela.",
    campos: [
      {
        nome: "Buscar paciente",
        descricao:
          "Digite nome, CPF ou telefone e clique em Buscar. Clique " +
          "no paciente na lista para selecionar.",
      },
      {
        nome: "Cadastrar novo paciente",
        descricao:
          "Abre o formulário de cadastro rápido, na mesma seção.",
      },
      {
        nome: "Nome completo",
        descricao:
          "Obrigatório. É o nome que aparece no agendamento, no " +
          "prontuário e no orçamento.",
      },
      {
        nome: "WhatsApp",
        descricao:
          "Número usado para enviar a confirmação e o lembrete na " +
          "etapa 3.",
      },
      {
        nome: "Telefone",
        descricao: "Telefone alternativo do paciente, quando houver.",
      },
      {
        nome: "CPF",
        descricao: "Documento do paciente, para identificar o cadastro.",
      },
      {
        nome: "Data de nascimento",
        descricao: "Usada na ficha do paciente e no prontuário.",
      },
      {
        nome: "E-mail",
        descricao: "E-mail de contato do paciente.",
      },
      {
        nome: "Observações",
        descricao: "Anotações livres sobre o paciente.",
      },
      {
        nome: "Áreas de atendimento",
        descricao:
          "Marque Odontologia e/ou Harmonização. O cadastro já nasce " +
          "com a área atual marcada.",
      },
      {
        nome: "Trocar paciente",
        descricao:
          "Limpa o paciente selecionado e volta para a busca.",
      },
    ],
  },
  2: {
    texto:
      "Marque a consulta do paciente — ou aproveite um agendamento " +
      "que já existe. A consulta marcada aqui é a que será " +
      "confirmada na próxima etapa.",
    campos: [
      {
        nome: "Profissional",
        descricao: "Quem vai atender o paciente.",
      },
      {
        nome: "Tipo",
        descricao: "Tipo do agendamento, por exemplo Avaliação.",
      },
      {
        nome: "Título",
        descricao: "Nome que aparece na agenda para esta consulta.",
      },
      {
        nome: "Procedimento",
        descricao: "Procedimento previsto para a consulta.",
      },
      {
        nome: "Início / Fim",
        descricao:
          "Data e hora de início e fim da consulta. São obrigatórios.",
      },
      {
        nome: "Sala",
        descricao: "Sala onde o atendimento vai acontecer.",
      },
      {
        nome: "Observações",
        descricao: "Notas do agendamento, visíveis na agenda.",
      },
    ],
  },
  3: {
    texto:
      "Avise o paciente da consulta pelo WhatsApp e registre o " +
      "envio. O quadro no topo da seção mostra o paciente, o " +
      "horário, o status da consulta e se a confirmação e o " +
      "lembrete já foram enviados.",
    campos: [
      {
        nome: "Enviar confirmação no WhatsApp",
        descricao:
          "Abre o WhatsApp com a mensagem de confirmação pronta " +
          "para enviar. O envio fica registrado no agendamento.",
      },
      {
        nome: "Enviar lembrete no WhatsApp",
        descricao: "O mesmo, com a mensagem de lembrete da consulta.",
      },
      {
        nome: "Copiar mensagem de confirmação",
        descricao:
          "Copia o texto da confirmação para colar onde você quiser.",
      },
      {
        nome: "Marcar como confirmada",
        descricao:
          "Quando o paciente confirmou por telefone, pessoalmente " +
          "ou por outro canal, marca a consulta como confirmada sem " +
          "enviar a mensagem.",
      },
    ],
  },
  4: {
    texto:
      "Registre o que foi feito na consulta. A evolução nasce como " +
      "rascunho e pode ser finalizada depois; a anamnese resumida " +
      "registra as informações de saúde do paciente.",
    campos: [
      {
        nome: "Data",
        descricao: "Data do atendimento registrado na evolução.",
      },
      {
        nome: "Tipo",
        descricao: "Tipo da evolução, por exemplo Avaliação.",
      },
      {
        nome: "Procedimento realizado",
        descricao: "Procedimento executado neste atendimento.",
      },
      {
        nome: "Título",
        descricao: "Título curto da evolução.",
      },
      {
        nome: "Descrição clínica",
        descricao:
          "Obrigatória. O que foi feito e observado no atendimento.",
      },
      {
        nome: "Produtos utilizados",
        descricao: "Materiais ou produtos usados no atendimento.",
      },
      {
        nome: "Próximo retorno",
        descricao: "Data sugerida para o paciente voltar.",
      },
      {
        nome: "Observações",
        descricao: "Anotações livres da evolução.",
      },
      {
        nome: "Anamnese resumida",
        descricao:
          "Queixa principal, condições de saúde (diabetes, " +
          "hipertensão, alergias e outras), medicamentos em uso e, " +
          "em Harmonização, procedimentos estéticos anteriores. A " +
          "ficha completa fica no prontuário do paciente.",
      },
    ],
  },
  5: {
    texto:
      "Monte o valor do tratamento. O orçamento pode ser criado " +
      "antes ou depois do atendimento e, depois de aprovado, é " +
      "usado para criar a conta a receber no pagamento.",
    campos: [
      {
        nome: "Título",
        descricao:
          "Nome do orçamento, por exemplo o plano de tratamento.",
      },
      {
        nome: "Data",
        descricao: "Data de criação do orçamento.",
      },
      {
        nome: "Validade",
        descricao: "Até quando o orçamento vale.",
      },
      {
        nome: "Forma de pagamento",
        descricao: "Forma prevista para o pagamento deste orçamento.",
      },
      {
        nome: "Parcelas",
        descricao: "Em quantas vezes o valor será dividido.",
      },
      {
        nome: "Desconto (R$) / Acréscimo (R$)",
        descricao: "Valores abatidos ou somados ao total.",
      },
      {
        nome: "Procedimento / Qtd. / Valor unitário (R$)",
        descricao:
          "Cada item do orçamento: o procedimento, a quantidade e o " +
          "valor de cada unidade. O botão Adicionar procedimento " +
          "inclui o item na lista.",
      },
      {
        nome: "Subtotal, Desconto, Acréscimo e Total",
        descricao:
          "Resumo dos valores do orçamento, atualizado com os itens.",
      },
      {
        nome: "Observações",
        descricao: "Anotações livres do orçamento.",
      },
      {
        nome: "Aprovar",
        descricao:
          "Aprova um orçamento da lista para usar no pagamento.",
      },
      {
        nome: "Criar orçamento e ir para o pagamento",
        descricao:
          "Salva o orçamento e leva você para a etapa de pagamento.",
      },
    ],
  },
  6: {
    texto:
      "Crie a conta a receber e registre o pagamento. A conta pode " +
      "nascer do orçamento aprovado ou ser criada avulsa; o " +
      "pagamento é registrado por parcela.",
    campos: [
      {
        nome: "Contas a receber deste paciente",
        descricao:
          "Lista as contas do paciente, com o saldo em aberto de " +
          "cada uma.",
      },
      {
        nome: "Nova conta a receber",
        descricao:
          "Cria uma conta avulsa: Descrição (obrigatória), Valor " +
          "total (R$), Número de parcelas, Data de competência, " +
          "Primeiro vencimento e Observações.",
      },
      {
        nome: "Registrar pagamento",
        descricao:
          "Registra o pagamento de uma parcela: Valor (R$) " +
          "(obrigatório, até o saldo da parcela), Forma de " +
          "pagamento, Data do pagamento, Nº do documento e " +
          "Observações.",
      },
      {
        nome: "Saldo em aberto",
        descricao: "Quanto ainda falta receber da conta.",
      },
    ],
  },
};

// Modal do guia de primeiro acesso: só explica, nunca bloqueia.
// Fechar (concluir, pular, X, Esc ou clicar fora) dispensa o guia e
// volta para a tela fluida, com todas as seções utilizáveis.
function GuiaAtendimento({
  passoAtual,
  indice,
  total,
  icone: Icone,
  aoVoltar,
  aoAvancar,
  aoPular,
  aoConcluir,
  aoIrParaSecao,
}: {
  passoAtual: PassoGuiaAtendimento;
  indice: number;
  total: number;
  icone: typeof FiUser;
  aoVoltar: () => void;
  aoAvancar: () => void;
  aoPular: () => void;
  aoConcluir: () => void;
  aoIrParaSecao: (secaoId: number) => void;
}) {
  const referenciaDialogo =
    useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    referenciaDialogo.current?.focus();
  }, []);

  const ehUltimo = indice === total - 1;

  return (
    <div
      className="atendimento-guia-overlay"
      onClick={aoPular}
    >
      <div
        className="atendimento-guia"
        role="dialog"
        aria-modal="true"
        aria-labelledby="atendimento-guia-titulo"
        onClick={(event) => event.stopPropagation()}
        ref={referenciaDialogo}
        tabIndex={-1}
      >
        <header className="atendimento-guia-header">
          <span className="atendimento-guia-icone">
            <Icone />
          </span>

          <div className="atendimento-guia-titulo">
            <span className="atendimento-guia-eyebrow">
              Guia de primeiro acesso · Passo {indice + 1} de{" "}
              {total}
            </span>

            <h2 id="atendimento-guia-titulo">
              {passoAtual.titulo}
            </h2>
          </div>

          <button
            type="button"
            className="atendimento-guia-fechar"
            onClick={aoPular}
            aria-label="Fechar guia"
          >
            <FiX />
          </button>
        </header>

        <div className="atendimento-guia-corpo">
          <p className="atendimento-guia-texto">
            {passoAtual.texto}
          </p>

          {passoAtual.campos.length > 0 && (
            <ul className="atendimento-guia-campos">
              {passoAtual.campos.map((campo) => (
                <li key={campo.nome}>
                  <strong>{campo.nome}</strong>
                  <span>{campo.descricao}</span>
                </li>
              ))}
            </ul>
          )}

          <div
            className="atendimento-guia-progresso"
            aria-label={`Passo ${indice + 1} de ${total}`}
          >
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={[
                  "atendimento-guia-ponto",
                  i === indice
                    ? "atendimento-guia-ponto--ativo"
                    : "",
                ]
                  .join(" ")
                  .trim()}
              />
            ))}
          </div>
        </div>

        <footer className="atendimento-guia-acoes">
          <button
            type="button"
            className="atendimento-button atendimento-button-secondary"
            onClick={aoPular}
          >
            Pular guia
          </button>

          {passoAtual.secaoId !== null && (
            <button
              type="button"
              className="atendimento-button atendimento-button-secondary"
              onClick={() =>
                aoIrParaSecao(passoAtual.secaoId as number)
              }
            >
              Ver esta seção
            </button>
          )}

          <span className="atendimento-guia-espaco" />

          <button
            type="button"
            className="atendimento-button atendimento-button-secondary"
            onClick={aoVoltar}
            disabled={indice === 0}
          >
            Voltar
          </button>

          {ehUltimo ? (
            <button
              type="button"
              className="atendimento-button atendimento-button-primary"
              onClick={aoConcluir}
            >
              Concluir guia
            </button>
          ) : (
            <button
              type="button"
              className="atendimento-button atendimento-button-primary"
              onClick={aoAvancar}
            >
              Avançar
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function Atendimento() {
  const {
    usuario,
    areaAtiva,
    contextoTenant,
  } = useAuth();

  const areaEfetiva =
    areaAtiva ||
    usuario?.areaInicialEfetiva ||
    "HARMONIZACAO";

  const ehOdontologia =
    areaEfetiva === "ODONTOLOGIA";

  // Contexto do tenant (tema + módulos): o AuthContext já carrega via
  // obterContextoTenant() e aplica o tema com aplicarTema(); aqui usamos o
  // contexto dele e, se ainda não estiver disponível, buscamos direto.
  const [
    contextoTenantLocal,
    setContextoTenantLocal,
  ] = useState<ContextoTenant | null>(null);

  useEffect(() => {
    if (contextoTenant) {
      return;
    }

    let cancelado = false;

    void obterContextoTenant().then((contexto) => {
      if (cancelado) {
        return;
      }

      setContextoTenantLocal(contexto);
      aplicarTema(contexto.tema.corPrimaria);
    });

    return () => {
      cancelado = true;
    };
  }, [contextoTenant]);

  const modulosTenant =
    contextoTenant?.modulos ??
    contextoTenantLocal?.modulos ??
    null;

  const passosVisiveis = useMemo(
    () =>
      PASSOS_FLUXO.filter(
        (passo) =>
          !passo.modulo ||
          moduloTenantHabilitado(
            modulosTenant,
            passo.modulo,
          ),
      ),
    [modulosTenant],
  );

  const passosOcultos = useMemo(
    () =>
      PASSOS_FLUXO.filter(
        (passo) =>
          passo.modulo &&
          !moduloTenantHabilitado(
            modulosTenant,
            passo.modulo,
          ),
      ),
    [modulosTenant],
  );

  const [
    erro,
    setErro,
  ] = useState("");

  const [
    mensagem,
    setMensagem,
  ] = useState("");

  const [
    salvando,
    setSalvando,
  ] = useState(false);

  const [
    carregandoCadastros,
    setCarregandoCadastros,
  ] = useState(false);

  // ---- Estado compartilhado do fluxo ----
  const [
    paciente,
    setPaciente,
  ] = useState<Paciente | null>(null);

  const [
    agendamento,
    setAgendamento,
  ] = useState<Agendamento | null>(null);

  const [
    orcamentoSelecionado,
    setOrcamentoSelecionado,
  ] = useState<Orcamento | null>(null);

  const [
    contaSelecionada,
    setContaSelecionada,
  ] = useState<ContaReceber | null>(null);

  // ---- Cadastros de apoio ----
  const [
    profissionais,
    setProfissionais,
  ] = useState<ProfissionalAgenda[]>([]);

  const [
    procedimentos,
    setProcedimentos,
  ] = useState<Procedimento[]>([]);

  const [
    salas,
    setSalas,
  ] = useState<SalaAtendimento[]>([]);

  const [
    formasPagamento,
    setFormasPagamento,
  ] = useState<FormaPagamento[]>([]);

  // ---- Passo 1: recepção ----
  const [
    buscaPaciente,
    setBuscaPaciente,
  ] = useState("");

  const [
    resultadosBusca,
    setResultadosBusca,
  ] = useState<Paciente[]>([]);

  const [
    buscandoPacientes,
    setBuscandoPacientes,
  ] = useState(false);

  const [
    buscaFeita,
    setBuscaFeita,
  ] = useState(false);

  const [
    mostrarFormNovoPaciente,
    setMostrarFormNovoPaciente,
  ] = useState(false);

  const [
    formNovoPaciente,
    setFormNovoPaciente,
  ] = useState<PacienteFormData>(
    () => criarPacienteFormInicial(areaEfetiva),
  );

  // ---- Passo 2: agenda ----
  const [
    agendamentosPaciente,
    setAgendamentosPaciente,
  ] = useState<Agendamento[]>([]);

  const [
    carregandoAgendamentosPaciente,
    setCarregandoAgendamentosPaciente,
  ] = useState(false);

  const [
    formAgendamento,
    setFormAgendamento,
  ] = useState(criarAgendamentoFormInicial);

  // ---- Passo 3: confirmação ----
  const [
    processandoWhatsApp,
    setProcessandoWhatsApp,
  ] = useState("");

  // ---- Passo 4: prontuário ----
  const [
    evolucoes,
    setEvolucoes,
  ] = useState<EvolucaoClinica[]>([]);

  const [
    anamnesesOdonto,
    setAnamnesesOdonto,
  ] = useState<AnamneseOdontologica[]>([]);

  const [
    anamnesesHarmonizacao,
    setAnamnesesHarmonizacao,
  ] = useState<Anamnese[]>([]);

  const [
    carregandoProntuario,
    setCarregandoProntuario,
  ] = useState(false);

  const [
    evolucaoCriada,
    setEvolucaoCriada,
  ] = useState(false);

  const [
    anamneseRegistrada,
    setAnamneseRegistrada,
  ] = useState(false);

  const [
    formEvolucao,
    setFormEvolucao,
  ] = useState<EvolucaoFormData>(
    criarEvolucaoFormInicial,
  );

  const [
    formAnamneseOdonto,
    setFormAnamneseOdonto,
  ] = useState<FormularioAnamneseOdonto>(
    criarAnamneseOdontoInicial,
  );

  const [
    formAnamneseHarmonizacao,
    setFormAnamneseHarmonizacao,
  ] = useState<AnamneseFormData>(
    criarAnamneseHarmonizacaoInicial,
  );

  // ---- Passo 5: orçamento ----
  const [
    orcamentos,
    setOrcamentos,
  ] = useState<Orcamento[]>([]);

  const [
    carregandoOrcamentos,
    setCarregandoOrcamentos,
  ] = useState(false);

  const [
    formOrcamento,
    setFormOrcamento,
  ] = useState(criarOrcamentoFormInicial);

  const [
    contadorItemOrcamento,
    setContadorItemOrcamento,
  ] = useState(2);

  // ---- Passo 6: pagamento ----
  const [
    contas,
    setContas,
  ] = useState<ContaReceber[]>([]);

  const [
    carregandoContas,
    setCarregandoContas,
  ] = useState(false);

  const [
    formConta,
    setFormConta,
  ] = useState(criarContaFormInicial);

  const [
    parcelaSelecionada,
    setParcelaSelecionada,
  ] = useState<ParcelaReceber | null>(null);

  const [
    formPagamento,
    setFormPagamento,
  ] = useState(() =>
    criarPagamentoFormInicial(0),
  );

  // Títulos e descrição são gerados automaticamente a partir do
  // paciente/procedimento, mas só até o usuário editar o campo à
  // mão: depois disso o texto dele não é sobrescrito.
  const [
    tituloAgendamentoManual,
    setTituloAgendamentoManual,
  ] = useState(false);

  const [
    tituloOrcamentoManual,
    setTituloOrcamentoManual,
  ] = useState(false);

  const [
    descricaoContaManual,
    setDescricaoContaManual,
  ] = useState(false);

  const [
    fimAgendamentoManual,
    setFimAgendamentoManual,
  ] = useState(false);

  // Assinatura da última sincronização da conta com o orçamento,
  // para recarregar a lista não sobrescrever edições do formulário.
  const ultimaSincronizacaoContaRef =
    useRef<string | null>(null);

  function limparAvisos() {
    setMensagem("");
    setErro("");
  }

  // Data que as etapas herdam: a do agendamento selecionado (ou
  // hoje, quando ainda não há agendamento). Sempre editável.
  function dataBaseAtendimento() {
    return agendamento
      ? dataLocalDeIso(agendamento.inicio)
      : obterDataLocalAtual();
  }

  function tituloAgendamentoAutomatico(
    procedimentoNome: string,
  ) {
    const base = procedimentoNome || "Avaliação";

    return paciente?.nome
      ? `${base} — ${paciente.nome}`
      : base;
  }

  function tituloOrcamentoAutomatico(
    itens: ItemOrcamentoLocal[],
  ) {
    const nomes = itens
      .map((item) => item.procedimento.trim())
      .filter(Boolean);

    const base =
      nomes.length === 0
        ? "Planejamento de tratamento"
        : nomes.length === 1
          ? nomes[0]
          : `${nomes[0]} e outros procedimentos`;

    return paciente?.nome
      ? `${base} — ${paciente.nome}`
      : base;
  }

  function descricaoContaAutomatica(orcamento: Orcamento) {
    const nomes = Array.from(
      new Set(
        (orcamento.itens ?? [])
          .map((item) => item.procedimento.trim())
          .filter(Boolean),
      ),
    );

    const base =
      nomes.length > 0
        ? nomes.join(", ")
        : orcamento.titulo?.trim() || "Tratamento";

    return paciente?.nome
      ? `${base} — ${paciente.nome}`
      : base;
  }

  // Ao escolher/criar o agendamento, evolução, anamnese, orçamento,
  // competência/vencimento da conta e pagamento já abrem na data
  // dele (editável em cada formulário).
  function aplicarDataDoAgendamento(
    agendamentoEscolhido: Agendamento,
  ) {
    const dataAgendamento = dataLocalDeIso(
      agendamentoEscolhido.inicio,
    );

    setFormEvolucao((atual) => ({
      ...atual,
      data: dataAgendamento,
    }));

    setFormAnamneseHarmonizacao((atual) => ({
      ...atual,
      dataPreenchimento: dataAgendamento,
    }));

    setFormOrcamento((atual) => ({
      ...atual,
      data: dataAgendamento,
      validade: somarDiasData(dataAgendamento, 15),
    }));

    setFormConta((atual) => ({
      ...atual,
      dataCompetencia: dataAgendamento,
      primeiroVencimento: orcamentoSelecionado
        ? atual.primeiroVencimento
        : dataAgendamento,
    }));

    setFormPagamento((atual) => ({
      ...atual,
      dataPagamento: dataAgendamento,
    }));
  }

  // A nova conta nasce sincronizada com o orçamento selecionado:
  // valor, descrição, parcelas, forma de pagamento e vencimento
  // vêm dele (o parcelamento definido no orçamento flui para a
  // conta). Só a descrição editada à mão é preservada.
  function sincronizarContaComOrcamento(
    orcamento: Orcamento,
  ) {
    const forma =
      mapearFormaPagamentoFinanceiro(
        orcamento.formaPagamento,
      );

    setFormConta((atual) => ({
      ...atual,
      orcamentoId: orcamento.id,
      descricao: descricaoContaManual
        ? atual.descricao
        : descricaoContaAutomatica(orcamento),
      valorTotal: String(orcamento.total),
      numeroParcelas: String(
        Math.max(1, orcamento.parcelas || 1),
      ),
      formaPagamento: forma ?? atual.formaPagamento,
      dataCompetencia: agendamento
        ? dataLocalDeIso(agendamento.inicio)
        : orcamento.data.slice(0, 10),
      primeiroVencimento: orcamento.data.slice(0, 10),
    }));

    if (!descricaoContaManual) {
      setDescricaoContaManual(false);
    }
  }

  async function carregarCadastros() {
    try {
      setCarregandoCadastros(true);

      const [
        profissionaisResponse,
        procedimentosResponse,
        salasResponse,
        formasResponse,
      ] = await Promise.all([
        api.get<ProfissionalAgenda[]>(
          "/agenda/profissionais",
        ),
        listarProcedimentos({
          pagina: 1,
          limite: 100,
        }),
        listarSalasAtendimento(),
        listarFormasPagamento(),
      ]);

      setProfissionais(
        profissionaisResponse.data,
      );

      setProcedimentos(
        procedimentosResponse.itens.filter(
          (procedimento) =>
            procedimento.ativo,
        ),
      );

      setSalas(
        salasResponse.itens.filter(
          (sala) =>
            sala.ativo &&
            sala.permiteAgendamento,
        ),
      );

      setFormasPagamento(
        formasResponse.itens.filter(
          (forma) => forma.ativo,
        ),
      );
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível carregar profissionais, procedimentos, salas e formas de pagamento.",
        ),
      );
    } finally {
      setCarregandoCadastros(false);
    }
  }

  useEffect(() => {
    void carregarCadastros();
  }, []);

  // Profissional padrão = usuário logado (editável no formulário).
  // Só preenche se ele estiver na lista de profissionais da agenda
  // e o campo ainda estiver vazio.
  useEffect(() => {
    if (!usuario) {
      return;
    }

    setFormNovoPaciente((atual) =>
      atual.responsavelAtendimentoId
        ? atual
        : {
            ...atual,
            responsavelAtendimentoId: usuario.id,
          },
    );

    if (
      profissionais.some(
        (profissional) => profissional.id === usuario.id,
      )
    ) {
      setFormAgendamento((atual) =>
        atual.profissionalId
          ? atual
          : { ...atual, profissionalId: usuario.id },
      );
    }
  }, [profissionais, usuario]);

  // Título do agendamento e do orçamento já nascem com o paciente
  // (e o procedimento, quando escolhido), sem sobrescrever edição
  // manual.
  useEffect(() => {
    if (!paciente?.nome) {
      return;
    }

    if (!tituloAgendamentoManual) {
      setFormAgendamento((atual) => ({
        ...atual,
        titulo: tituloAgendamentoAutomatico(
          atual.procedimento,
        ),
      }));
    }

    if (!tituloOrcamentoManual) {
      setFormOrcamento((atual) => ({
        ...atual,
        titulo: tituloOrcamentoAutomatico(atual.itens),
      }));
    }
    // Só quando o paciente muda: os demais valores são lidos do
    // estado atual nesse momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente]);

  // ---- Conclusão de cada passo (derivada dos dados reais) ----
  const passosConcluidos = useMemo(() => {
    const concluidos = new Set<number>();

    if (paciente) {
      concluidos.add(1);
    }

    if (agendamento) {
      concluidos.add(2);
    }

    if (
      agendamento &&
      (agendamento.confirmacaoEnviadaEm ||
        agendamento.lembreteEnviadoEm ||
        agendamento.status === "CONFIRMADO" ||
        agendamento.status === "EM_ATENDIMENTO" ||
        agendamento.status === "ATENDIDO")
    ) {
      concluidos.add(3);
    }

    if (
      evolucaoCriada ||
      evolucoes.length > 0 ||
      anamneseRegistrada ||
      anamnesesOdonto.length > 0 ||
      anamnesesHarmonizacao.length > 0
    ) {
      concluidos.add(4);
    }

    if (orcamentoSelecionado) {
      concluidos.add(5);
    }

    // Pagamento parcial ou parcelado mantém a etapa em aberto:
    // ela só conclui com o saldo zerado.
    if (
      contaSelecionada &&
      contaSelecionada.saldo <= 0
    ) {
      concluidos.add(6);
    }

    return concluidos;
  }, [
    paciente,
    agendamento,
    evolucaoCriada,
    evolucoes,
    anamneseRegistrada,
    anamnesesOdonto,
    anamnesesHarmonizacao,
    orcamentoSelecionado,
    contaSelecionada,
  ]);

  // Sessão futura ainda não atendida impede o "Atendimento
  // completo", mesmo com todas as etapas atuais feitas.
  const sessaoFuturaNaoAtendida = useMemo(() => {
    const agora = Date.now();
    const candidatos = agendamento
      ? [
          agendamento,
          ...agendamentosPaciente.filter(
            (item) => item.id !== agendamento.id,
          ),
        ]
      : agendamentosPaciente;

    return candidatos.some(
      (item) =>
        new Date(item.inicio).getTime() > agora &&
        (item.status === "AGENDADO" ||
          item.status === "CONFIRMADO" ||
          item.status === "EM_ATENDIMENTO"),
    );
  }, [agendamento, agendamentosPaciente]);

  // Conta quitada vinculada ao orçamento (mesmo que não seja a
  // selecionada) para o resumo mostrar "Pago".
  function contaParaRotuloOrcamento(
    orcamento: Orcamento,
  ) {
    return (
      contas.find(
        (conta) =>
          conta.orcamentoId === orcamento.id &&
          conta.saldo <= 0,
      ) ?? contaSelecionada
    );
  }

  const estadoEtapaPagamento =
    contaSelecionada && contaSelecionada.saldo > 0
      ? `Em aberto — saldo de ${formatarMoeda(
          contaSelecionada.saldo,
        )}`
      : undefined;

  // ---- Sugestão de próximo passo (nunca bloqueia) ----
  // O próximo passo sugerido é a primeira seção incompleta na ordem
  // natural do atendimento, entre as seções visíveis para a clínica.
  // "Incompleto" já leva em conta os pré-requisitos reais (ex.: a
  // confirmação só conta como feita se houver agendamento), então a
  // sugestão sempre aponta para algo que já dá para fazer. É só uma
  // sugestão: todas as seções continuam alcançáveis em qualquer ordem.
  const secaoSugerida = useMemo(() => {
    const primeiraIncompleta = [1, 2, 3, 4, 5, 6].find(
      (id) => !passosConcluidos.has(id),
    );

    if (primeiraIncompleta === undefined) {
      return null;
    }

    if (
      !passosVisiveis.some(
        (passo) => passo.id === primeiraIncompleta,
      )
    ) {
      return (
        [1, 2, 3, 4, 5, 6].find(
          (id) =>
            !passosConcluidos.has(id) &&
            passosVisiveis.some(
              (passo) => passo.id === id,
            ),
        ) ?? null
      );
    }

    return primeiraIncompleta;
  }, [passosConcluidos, passosVisiveis]);

  // Rola até a seção sem trocar de tela: a página é uma só.
  function rolarParaSecao(secaoId: number) {
    const elemento = document.getElementById(
      `atendimento-secao-${secaoId}`,
    );

    if (elemento) {
      elemento.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }

  // ---- Guia de primeiro acesso (só explica, nunca bloqueia) ----
  // Passos do guia: introdução + uma explicação por seção visível
  // para a clínica (módulo desligado não aparece no guia).
  const passosGuia = useMemo<PassoGuiaAtendimento[]>(
    () => [
      GUIA_INTRODUCAO,
      ...passosVisiveis.map((passo) => ({
        secaoId: passo.id,
        titulo: `Etapa ${passo.id}: ${passo.titulo}`,
        texto: GUIA_SECOES[passo.id]?.texto ?? passo.descricao,
        campos: GUIA_SECOES[passo.id]?.campos ?? [],
      })),
    ],
    [passosVisiveis],
  );

  const usuarioIdGuia = usuario?.id ?? null;

  const [guiaAberto, setGuiaAberto] = useState(false);
  const [passoGuia, setPassoGuia] = useState(0);

  // Abre sozinho só no primeiro acesso de cada usuário. O ref guarda
  // para qual usuário a verificação já foi feita, porque o usuário
  // pode carregar depois da primeira renderização.
  const guiaVerificadoParaRef = useRef<string | null>(null);

  useEffect(() => {
    const chaveVerificacao = usuarioIdGuia ?? "anonimo";

    if (guiaVerificadoParaRef.current === chaveVerificacao) {
      return;
    }

    guiaVerificadoParaRef.current = chaveVerificacao;

    if (!guiaAtendimentoJaVisto(usuarioIdGuia)) {
      setPassoGuia(0);
      setGuiaAberto(true);
    }
  }, [usuarioIdGuia]);

  // Esc dispensa o guia, igual a "Pular guia".
  useEffect(() => {
    if (!guiaAberto) {
      return;
    }

    function aoTeclar(event: KeyboardEvent) {
      if (event.key === "Escape") {
        marcarGuiaAtendimentoVisto(usuarioIdGuia);
        setGuiaAberto(false);
      }
    }

    window.addEventListener("keydown", aoTeclar);

    return () => {
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [guiaAberto, usuarioIdGuia]);

  // Qualquer dispensa (concluir, pular, fechar, Esc ou "Ver esta
  // seção") registra que o usuário já viu o guia: ele não abre mais
  // sozinho. Reabrir é sempre possível pelo botão "Ver guia novamente".
  function dispensarGuia() {
    marcarGuiaAtendimentoVisto(usuarioIdGuia);
    setGuiaAberto(false);
  }

  function reabrirGuia() {
    setPassoGuia(0);
    setGuiaAberto(true);
  }

  function irParaSecaoDoGuia(secaoId: number) {
    dispensarGuia();
    rolarParaSecao(secaoId);
  }

  function reiniciarAtendimento() {
    setPaciente(null);
    setAgendamento(null);
    setOrcamentoSelecionado(null);
    setContaSelecionada(null);
    setResultadosBusca([]);
    setBuscaPaciente("");
    setBuscaFeita(false);
    setMostrarFormNovoPaciente(false);
    setFormNovoPaciente(criarPacienteFormInicial(areaEfetiva));
    setAgendamentosPaciente([]);
    ultimaSincronizacaoContaRef.current = null;
    setTituloAgendamentoManual(false);
    setTituloOrcamentoManual(false);
    setDescricaoContaManual(false);
    setFimAgendamentoManual(false);
    setFormAgendamento(
      criarAgendamentoFormInicial(
        usuario &&
          profissionais.some(
            (profissional) =>
              profissional.id === usuario.id,
          )
          ? usuario.id
          : "",
      ),
    );
    setEvolucoes([]);
    setAnamnesesOdonto([]);
    setAnamnesesHarmonizacao([]);
    setEvolucaoCriada(false);
    setAnamneseRegistrada(false);
    setFormEvolucao(criarEvolucaoFormInicial());
    setFormAnamneseOdonto(criarAnamneseOdontoInicial());
    setFormAnamneseHarmonizacao(
      criarAnamneseHarmonizacaoInicial(),
    );
    setOrcamentos([]);
    setFormOrcamento(criarOrcamentoFormInicial());
    setContas([]);
    setFormConta(criarContaFormInicial());
    setParcelaSelecionada(null);
    setFormPagamento(criarPagamentoFormInicial(0));
    limparAvisos();
    rolarParaSecao(1);
  }

  // ---- Passo 1: recepção ----
  async function buscarPacientes(
    termo: string,
  ) {
    const termoLimpo = termo.trim();

    if (!termoLimpo) {
      setResultadosBusca([]);
      setBuscaFeita(false);
      return;
    }

    try {
      setBuscandoPacientes(true);
      limparAvisos();

      const response =
        await api.get<Paciente[]>(
          "/pacientes",
          {
            params: {
              pesquisa: termoLimpo,
            },
          },
        );

      setResultadosBusca(response.data);
      setBuscaFeita(true);
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível buscar os pacientes.",
        ),
      );
    } finally {
      setBuscandoPacientes(false);
    }
  }

  async function carregarAgendamentosPaciente(
    pacienteId: string,
  ) {
    try {
      setCarregandoAgendamentosPaciente(true);

      const hoje = new Date();
      const fim = new Date(hoje);
      fim.setDate(fim.getDate() + 30);

      const response =
        await api.get<{
          agendamentos: Agendamento[];
        }>(
          "/agenda",
          {
            params: {
              inicio: hoje.toISOString(),
              fim: fim.toISOString(),
              status: "TODOS",
            },
          },
        );

      setAgendamentosPaciente(
        response.data.agendamentos.filter(
          (item) =>
            item.pacienteId === pacienteId &&
            item.status !== "CANCELADO",
        ),
      );
    } catch (error) {
      console.error(error);

      setAgendamentosPaciente([]);
    } finally {
      setCarregandoAgendamentosPaciente(false);
    }
  }

  function selecionarPaciente(
    pacienteSelecionado: Paciente,
  ) {
    setPaciente(pacienteSelecionado);
    setAgendamento(null);
    setOrcamentoSelecionado(null);
    setContaSelecionada(null);
    setOrcamentos([]);
    setContas([]);
    setParcelaSelecionada(null);
    ultimaSincronizacaoContaRef.current = null;
    setTituloAgendamentoManual(false);
    setTituloOrcamentoManual(false);
    setDescricaoContaManual(false);
    setFimAgendamentoManual(false);
    setFormEvolucao(criarEvolucaoFormInicial());
    setFormOrcamento(criarOrcamentoFormInicial());
    setFormConta(criarContaFormInicial());
    setMostrarFormNovoPaciente(false);
    limparAvisos();

    setMensagem(
      `Paciente ${pacienteSelecionado.nome || "sem nome"} selecionado. Próximo passo: agendar a consulta.`,
    );

    void carregarAgendamentosPaciente(
      pacienteSelecionado.id,
    );

    rolarParaSecao(2);
  }

  function alternarAreaNovoPaciente(
    area: AreaSistemaPaciente,
  ) {
    setFormNovoPaciente(
      (
        estadoAtual,
      ) => {
        const areasAtuais =
          estadoAtual
            .areasAtendimento ??
          [];

        const existe =
          areasAtuais.includes(
            area,
          );

        /*
         * Um paciente nunca pode
         * ficar sem área.
         */
        if (
          existe &&
          areasAtuais.length ===
            1
        ) {
          return estadoAtual;
        }

        return {
          ...estadoAtual,

          areasAtendimento:
            existe
              ? areasAtuais.filter(
                  (
                    item,
                  ) =>
                    item !==
                    area,
                )
              : [
                  ...areasAtuais,
                  area,
                ],
        };
      },
    );
  }

  async function salvarNovoPaciente(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!formNovoPaciente.nome.trim()) {
      setErro("Informe o nome do paciente.");
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const response =
        await api.post<Paciente>(
          "/pacientes",
          formNovoPaciente,
        );

      const criado = response.data;

      if (criado?.id) {
        selecionarPaciente(criado);
        return;
      }

      // Se a API não devolver o paciente criado, busca pelo nome.
      await buscarPacientes(formNovoPaciente.nome);

      setMensagem(
        "Paciente cadastrado. Selecione-o na lista para continuar.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível cadastrar o paciente.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  // ---- Passo 2: agenda ----
  async function salvarAgendamento(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!paciente) {
      setErro(
        "Selecione um paciente na seção Recepção antes de agendar.",
      );
      return;
    }

    if (!formAgendamento.inicio || !formAgendamento.fim) {
      setErro("Informe a data e a hora de início e fim.");
      return;
    }

    if (
      new Date(formAgendamento.fim).getTime() <=
      new Date(formAgendamento.inicio).getTime()
    ) {
      setErro(
        "O fim do agendamento precisa ser depois do início.",
      );
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const response =
        await api.post<Agendamento>(
          "/agendamentos",
          {
            pacienteId: paciente.id,
            profissionalId:
              formAgendamento.profissionalId || null,
            titulo: formAgendamento.titulo.trim(),
            procedimento:
              formAgendamento.procedimento.trim() || null,
            tipo: formAgendamento.tipo,
            status: "AGENDADO",
            origem: "MANUAL",
            inicio: converterInputParaIso(
              formAgendamento.inicio,
            ),
            fim: converterInputParaIso(
              formAgendamento.fim,
            ),
            sala: formAgendamento.sala || null,
            observacoes:
              formAgendamento.observacoes.trim() || null,
            cor: "#C6A96B",
            motivoCancelamento: null,
          },
        );

      const criado = response.data;

      if (criado?.id) {
        setAgendamento(criado);
        setAgendamentosPaciente((atual) => [
          criado,
          ...atual.filter(
            (item) => item.id !== criado.id,
          ),
        ]);
        aplicarDataDoAgendamento(criado);
      } else {
        await carregarAgendamentosPaciente(paciente.id);
      }

      setMensagem(
        "Agendamento criado com sucesso. Próximo passo: enviar a confirmação pelo WhatsApp.",
      );

      rolarParaSecao(3);
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível salvar o agendamento.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  function escolherProcedimentoAgendamento(
    procedimento: Procedimento,
  ) {
    setFimAgendamentoManual(false);
    setFormAgendamento((atual) => ({
      ...atual,
      procedimento: procedimento.nome,
      titulo: tituloAgendamentoManual
        ? atual.titulo
        : tituloAgendamentoAutomatico(procedimento.nome),
      // Fim = início + duração cadastrada (editável depois).
      fim: somarMinutosInputLocal(
        atual.inicio,
        procedimento.duracaoMinutos > 0
          ? procedimento.duracaoMinutos
          : 30,
      ),
    }));
  }

  function limparProcedimentoAgendamento() {
    setFormAgendamento((atual) => ({
      ...atual,
      procedimento: "",
      titulo: tituloAgendamentoManual
        ? atual.titulo
        : tituloAgendamentoAutomatico(""),
    }));
  }

  function alterarInicioAgendamento(inicio: string) {
    setFormAgendamento((atual) => {
      const procedimento = procedimentos.find(
        (item) => item.nome === atual.procedimento,
      );

      return {
        ...atual,
        inicio,
        fim:
          !fimAgendamentoManual && procedimento
            ? somarMinutosInputLocal(
                inicio,
                procedimento.duracaoMinutos > 0
                  ? procedimento.duracaoMinutos
                  : 30,
              )
            : atual.fim,
      };
    });
  }

  function selecionarAgendamentoExistente(
    agendamentoExistente: Agendamento,
  ) {
    setAgendamento(agendamentoExistente);
    aplicarDataDoAgendamento(agendamentoExistente);
    limparAvisos();

    setMensagem(
      `Agendamento de ${formatarDataHora(agendamentoExistente.inicio)} selecionado. Próximo passo: enviar a confirmação pelo WhatsApp.`,
    );

    rolarParaSecao(3);
  }

  // ---- Passo 3: confirmação via WhatsApp ----
  // Mesmo fluxo da Central de Confirmações: a API prepara a mensagem
  // (GET /agendamentos/:id/whatsapp?tipo=...), o WhatsApp abre com o texto
  // pronto e o envio é registrado (PATCH .../whatsapp/enviado).
  async function prepararMensagemWhatsApp(
    tipo: TipoMensagemWhatsAppAgenda,
  ) {
    if (!agendamento) {
      return null;
    }

    const response =
      await api.get<MensagemWhatsAppAgenda>(
        `/agendamentos/${agendamento.id}/whatsapp`,
        {
          params: { tipo },
        },
      );

    return response.data;
  }

  async function registrarEnvioWhatsApp(
    tipo: "CONFIRMACAO" | "LEMBRETE",
  ) {
    if (!agendamento) {
      return;
    }

    const response =
      await api.patch<RegistroMensagemWhatsAppAgenda>(
        `/agendamentos/${agendamento.id}/whatsapp/enviado`,
        { tipo },
      );

    const dataEnvio =
      tipo === "CONFIRMACAO"
        ? response.data.agendamento.confirmacaoEnviadaEm
        : response.data.agendamento.lembreteEnviadoEm;

    setAgendamento((atual) =>
      atual
        ? {
            ...atual,
            confirmacaoEnviadaEm:
              tipo === "CONFIRMACAO"
                ? dataEnvio
                : atual.confirmacaoEnviadaEm,
            lembreteEnviadoEm:
              tipo === "LEMBRETE"
                ? dataEnvio
                : atual.lembreteEnviadoEm,
          }
        : atual,
    );
  }

  async function abrirWhatsApp(
    tipo: "CONFIRMACAO" | "LEMBRETE",
  ) {
    if (!agendamento) {
      return;
    }

    const chaveProcessamento = `${agendamento.id}-${tipo}-WHATSAPP`;

    const janelaWhatsApp = window.open("", "_blank");

    if (!janelaWhatsApp) {
      setErro(
        "O navegador bloqueou a abertura do WhatsApp. Permita pop-ups para o sistema.",
      );
      return;
    }

    try {
      setProcessandoWhatsApp(chaveProcessamento);
      limparAvisos();

      janelaWhatsApp.document.title = "Abrindo WhatsApp...";
      janelaWhatsApp.document.body.innerHTML =
        '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif;color:#315d40;">Preparando mensagem do WhatsApp...</div>';

      const dados = await prepararMensagemWhatsApp(tipo);

      if (!dados) {
        janelaWhatsApp.close();
        return;
      }

      janelaWhatsApp.location.href = dados.url;

      try {
        await registrarEnvioWhatsApp(tipo);

        setMensagem(
          tipo === "CONFIRMACAO"
            ? "WhatsApp aberto e envio da confirmação registrado."
            : "WhatsApp aberto e envio do lembrete registrado.",
        );
      } catch (errorRegistro) {
        console.error(errorRegistro);

        setErro(
          "O WhatsApp foi aberto, mas não foi possível registrar o envio.",
        );
      }
    } catch (error) {
      console.error(error);

      janelaWhatsApp.close();

      setErro(
        extrairErro(
          error,
          "Não foi possível abrir o WhatsApp.",
        ),
      );
    } finally {
      setProcessandoWhatsApp("");
    }
  }

  async function copiarMensagemWhatsApp(
    tipo: "CONFIRMACAO" | "LEMBRETE",
  ) {
    if (!agendamento) {
      return;
    }

    const chaveProcessamento = `${agendamento.id}-${tipo}-COPIAR`;

    try {
      setProcessandoWhatsApp(chaveProcessamento);
      limparAvisos();

      const dados = await prepararMensagemWhatsApp(tipo);

      if (!dados) {
        return;
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(dados.mensagem);
      } else {
        const areaTexto = document.createElement("textarea");
        areaTexto.value = dados.mensagem;
        document.body.appendChild(areaTexto);
        areaTexto.select();
        document.execCommand("copy");
        document.body.removeChild(areaTexto);
      }

      setMensagem(
        tipo === "CONFIRMACAO"
          ? "Mensagem de confirmação copiada."
          : "Mensagem de lembrete copiada.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível copiar a mensagem.",
        ),
      );
    } finally {
      setProcessandoWhatsApp("");
    }
  }

  async function alterarStatusAgendamento(
    novoStatus: StatusAgendamento,
  ) {
    if (!agendamento) {
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const response =
        await api.patch<Agendamento>(
          `/agendamentos/${agendamento.id}/status`,
          { status: novoStatus },
        );

      setAgendamento(response.data);

      setMensagem(
        `Agendamento alterado para ${nomesStatusAgendamento[novoStatus].toLowerCase()}.`,
      );
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível alterar o status do agendamento.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  // ---- Passo 4: prontuário ----
  async function carregarProntuario() {
    if (!paciente) {
      return;
    }

    try {
      setCarregandoProntuario(true);

      const evolucoesCarregadas =
        await listarEvolucoesPaciente(paciente.id);

      setEvolucoes(evolucoesCarregadas);

      if (ehOdontologia) {
        const anamneses =
          await listarAnamnesesOdontologicasPaciente(
            paciente.id,
          );

        setAnamnesesOdonto(anamneses);
      } else {
        const anamneses =
          await listarAnamnesesPaciente(paciente.id);

        setAnamnesesHarmonizacao(anamneses);
      }
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível carregar o prontuário do paciente.",
        ),
      );
    } finally {
      setCarregandoProntuario(false);
    }
  }

  useEffect(() => {
    if (paciente) {
      void carregarProntuario();
    }
    // Carrega o prontuário quando há um paciente selecionado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente]);

  async function salvarEvolucao(
    event: FormEvent,
  ) {
    event.preventDefault();
    await processarSalvarEvolucao(false);
  }

  async function processarSalvarEvolucao(
    finalizarAposSalvar: boolean,
  ) {
    if (!paciente) {
      return;
    }

    if (formEvolucao.descricao.trim().length < 3) {
      setErro(
        "Informe uma descrição clínica com pelo menos 3 caracteres.",
      );
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const criada = await criarEvolucaoPaciente(
        paciente.id,
        formEvolucao,
      );

      if (finalizarAposSalvar && criada?.id) {
        try {
          await finalizarEvolucaoPaciente(criada.id);
          setMensagem("Evolução salva e finalizada.");
        } catch (errorFinalizar) {
          console.error(errorFinalizar);
          setErro(
            "A evolução foi salva como rascunho, mas não foi possível finalizá-la. Use o botão Finalizar na lista de evoluções.",
          );
        }
      } else {
        setMensagem("Evolução salva como rascunho.");
      }

      setEvolucaoCriada(true);
      setFormEvolucao(
        criarEvolucaoFormInicial(dataBaseAtendimento()),
      );

      await carregarProntuario();
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível salvar a evolução clínica.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  async function finalizarEvolucao(
    evolucaoId: string,
  ) {
    try {
      setSalvando(true);
      limparAvisos();

      await finalizarEvolucaoPaciente(evolucaoId);

      setMensagem("Evolução finalizada com sucesso.");

      await carregarProntuario();
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível finalizar a evolução.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  async function salvarAnamnese(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!paciente) {
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      if (ehOdontologia) {
        await criarAnamneseOdontologicaPaciente(
          paciente.id,
          converterAnamneseOdonto(formAnamneseOdonto),
        );

        setFormAnamneseOdonto(criarAnamneseOdontoInicial());
      } else {
        await criarAnamnesePaciente(
          paciente.id,
          formAnamneseHarmonizacao,
        );

        setFormAnamneseHarmonizacao(
          criarAnamneseHarmonizacaoInicial(),
        );
      }

      setMensagem("Anamnese criada como rascunho.");
      setAnamneseRegistrada(true);

      await carregarProntuario();
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível salvar a anamnese.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  // ---- Passo 5: orçamento ----
  async function carregarOrcamentos() {
    if (!paciente) {
      return;
    }

    try {
      setCarregandoOrcamentos(true);

      const response =
        await api.get<Orcamento[]>(
          `/pacientes/${paciente.id}/orcamentos`,
        );

      setOrcamentos(response.data);

      // O resumo do topo mostra o status real: o orçamento
      // selecionado é atualizado a partir da lista recarregada
      // (não fica preso em Rascunho após aprovar/pagar).
      setOrcamentoSelecionado((atual) =>
        atual
          ? (response.data.find(
              (orcamento) => orcamento.id === atual.id,
            ) ?? atual)
          : atual,
      );
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível carregar os orçamentos.",
        ),
      );
    } finally {
      setCarregandoOrcamentos(false);
    }
  }

  useEffect(() => {
    if (paciente) {
      void carregarOrcamentos();
    }
    // Carrega os orçamentos quando há um paciente selecionado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente]);

  const resumoOrcamento = useMemo(() => {
    const subtotal = formOrcamento.itens.reduce(
      (total, item) =>
        total +
        converterNumero(item.quantidade) *
          converterNumero(item.valorUnitario),
      0,
    );

    const desconto = Math.max(
      0,
      converterNumero(formOrcamento.desconto),
    );

    const acrescimo = Math.max(
      0,
      converterNumero(formOrcamento.acrescimo),
    );

    const total = Math.max(
      0,
      subtotal - desconto + acrescimo,
    );

    const parcelas = Math.max(
      1,
      Math.floor(
        converterNumero(formOrcamento.parcelas),
      ) || 1,
    );

    return {
      subtotal,
      desconto,
      acrescimo,
      total,
      parcelas,
      valorParcela: total / parcelas,
    };
  }, [formOrcamento]);

  function alterarItemOrcamento(
    localId: string,
    campo: keyof ItemOrcamentoLocal,
    valor: string,
  ) {
    setFormOrcamento((atual) => ({
      ...atual,
      itens: atual.itens.map((item) =>
        item.localId === localId
          ? { ...item, [campo]: valor }
          : item,
      ),
    }));
  }

  function escolherProcedimentoItem(
    localId: string,
    procedimentoId: string,
  ) {
    const procedimento = procedimentos.find(
      (item) => item.id === procedimentoId,
    );

    if (!procedimento) {
      return;
    }

    setFormOrcamento((atual) => {
      const itens = atual.itens.map((item) =>
        item.localId === localId
          ? {
              ...item,
              procedimento: procedimento.nome,
              valorUnitario: String(
                procedimento.valorPadrao,
              ),
            }
          : item,
      );

      return {
        ...atual,
        itens,
        titulo: tituloOrcamentoManual
          ? atual.titulo
          : tituloOrcamentoAutomatico(itens),
      };
    });
  }

  function adicionarItemOrcamento() {
    const proximoId = `item-${contadorItemOrcamento}`;

    setContadorItemOrcamento(
      (atual) => atual + 1,
    );

    setFormOrcamento((atual) => ({
      ...atual,
      itens: [
        ...atual.itens,
        criarItemOrcamento(proximoId),
      ],
    }));
  }

  function removerItemOrcamento(
    localId: string,
  ) {
    setFormOrcamento((atual) => {
      const itens =
        atual.itens.length > 1
          ? atual.itens.filter(
              (item) => item.localId !== localId,
            )
          : atual.itens;

      return {
        ...atual,
        itens,
        titulo: tituloOrcamentoManual
          ? atual.titulo
          : tituloOrcamentoAutomatico(itens),
      };
    });
  }

  async function salvarOrcamento(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!paciente) {
      return;
    }

    const itensValidos =
      formOrcamento.itens.filter(
        (item) =>
          item.procedimento.trim() &&
          converterNumero(item.valorUnitario) > 0,
      );

    if (itensValidos.length === 0) {
      setErro(
        "Adicione ao menos um procedimento com valor maior que zero.",
      );
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const dados = {
        titulo: formOrcamento.titulo.trim() || null,
        data: formOrcamento.data
          ? `${formOrcamento.data}T12:00:00`
          : undefined,
        validade: formOrcamento.validade
          ? `${formOrcamento.validade}T12:00:00`
          : null,
        status: "RASCUNHO",
        desconto: resumoOrcamento.desconto,
        acrescimo: resumoOrcamento.acrescimo,
        formaPagamento:
          formOrcamento.formaPagamento.trim() || null,
        parcelas: resumoOrcamento.parcelas,
        observacoes:
          formOrcamento.observacoes.trim() || null,
        itens: itensValidos.map((item, index) => ({
          ordem: index + 1,
          procedimento: item.procedimento.trim(),
          descricao: item.descricao.trim() || null,
          quantidade: converterNumero(item.quantidade),
          valorUnitario: converterNumero(
            item.valorUnitario,
          ),
        })),
        pontosAplicacao: [],
      };

      const response =
        await api.post<Orcamento>(
          `/pacientes/${paciente.id}/orcamentos`,
          dados,
        );

      const criado = response.data;

      setMensagem("Orçamento criado com sucesso.");
      setTituloOrcamentoManual(false);
      setFormOrcamento(
        criarOrcamentoFormInicial(dataBaseAtendimento()),
      );

      await carregarOrcamentos();

      if (criado?.id) {
        setOrcamentoSelecionado(criado);
      }

      rolarParaSecao(6);
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível salvar o orçamento.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  async function aprovarOrcamento(
    orcamento: Orcamento,
  ): Promise<Orcamento | null> {
    try {
      setSalvando(true);
      limparAvisos();

      const response = await api.patch<Orcamento>(
        `/orcamentos/${orcamento.id}/status`,
        { status: "APROVADO" },
      );

      const aprovado =
        response.data?.id === orcamento.id
          ? response.data
          : { ...orcamento, status: "APROVADO" as const };

      setOrcamentoSelecionado((atual) =>
        atual?.id === orcamento.id ? aprovado : atual,
      );

      setMensagem("Orçamento aprovado com sucesso.");

      await carregarOrcamentos();

      return aprovado;
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível aprovar o orçamento.",
        ),
      );

      return null;
    } finally {
      setSalvando(false);
    }
  }

  // Ação fundida: aprova (quando ainda é rascunho/enviado),
  // seleciona o orçamento e já gera a conta a receber sincronizada
  // com ele — sem duplicar se já houver conta vinculada ativa.
  async function aprovarEGerarConta(
    orcamento: Orcamento,
  ) {
    if (!paciente) {
      return;
    }

    let aprovado = orcamento;

    if (
      orcamento.status === "RASCUNHO" ||
      orcamento.status === "ENVIADO"
    ) {
      const resultado = await aprovarOrcamento(orcamento);

      if (!resultado) {
        return;
      }

      aprovado = resultado;
    }

    setOrcamentoSelecionado(aprovado);
    sincronizarContaComOrcamento(aprovado);

    const contaExistente = contas.find(
      (conta) =>
        conta.orcamentoId === aprovado.id &&
        conta.status !== "CANCELADA",
    );

    if (contaExistente) {
      setContaSelecionada(contaExistente);
      setMensagem(
        "Orçamento aprovado. Já existe uma conta a receber vinculada a ele, então nenhuma conta nova foi gerada.",
      );
      rolarParaSecao(6);
      return;
    }

    const forma =
      mapearFormaPagamentoFinanceiro(
        aprovado.formaPagamento,
      ) ?? formConta.formaPagamento;

    const criada = await criarContaComDados(
      {
        orcamentoId: aprovado.id,
        descricao: descricaoContaManual
          ? formConta.descricao.trim() ||
            descricaoContaAutomatica(aprovado)
          : descricaoContaAutomatica(aprovado),
        dataCompetencia: agendamento
          ? dataLocalDeIso(agendamento.inicio)
          : aprovado.data.slice(0, 10),
        valorTotal: aprovado.total,
        numeroParcelas: Math.max(
          1,
          aprovado.parcelas || 1,
        ),
        primeiroVencimento: aprovado.data.slice(0, 10),
        observacoes: null,
      },
      forma,
    );

    if (criada) {
      setMensagem(
        `Orçamento aprovado e conta a receber gerada: ${formatarMoeda(
          aprovado.total,
        )} em ${Math.max(1, aprovado.parcelas || 1)} parcela(s).`,
      );
      rolarParaSecao(6);
    }
  }

  // ---- Passo 6: pagamento ----
  async function carregarContas() {
    if (!paciente) {
      return;
    }

    try {
      setCarregandoContas(true);

      const response =
        await api.get<ContaReceber[]>(
          `/pacientes/${paciente.id}/contas-receber`,
        );

      setContas(response.data);

      setContaSelecionada((atual) => {
        if (!atual) {
          return atual;
        }

        return (
          response.data.find(
            (conta) => conta.id === atual.id,
          ) ?? atual
        );
      });
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível carregar as contas a receber.",
        ),
      );
    } finally {
      setCarregandoContas(false);
    }
  }

  useEffect(() => {
    if (paciente) {
      void carregarContas();
    }
    // Carrega as contas quando há um paciente selecionado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente]);

  // Trocar o orçamento selecionado sincroniza a nova conta com ele
  // (valor, descrição, parcelas, forma e vencimento), mesmo que o
  // formulário já tivesse valores de outro orçamento.
  useEffect(() => {
    if (!orcamentoSelecionado) {
      return;
    }

    const assinatura = [
      orcamentoSelecionado.id,
      orcamentoSelecionado.status,
      orcamentoSelecionado.total,
      orcamentoSelecionado.parcelas,
      orcamentoSelecionado.formaPagamento ?? "",
      orcamentoSelecionado.data,
    ].join("|");

    if (
      ultimaSincronizacaoContaRef.current === assinatura
    ) {
      return;
    }

    ultimaSincronizacaoContaRef.current = assinatura;
    sincronizarContaComOrcamento(orcamentoSelecionado);
    // A sincronização lê o estado atual (agendamento, descrição
    // manual) no momento em que o orçamento muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orcamentoSelecionado]);

  async function criarContaReceber(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!paciente) {
      return;
    }

    const valorTotal = converterNumero(formConta.valorTotal);
    const numeroParcelas = Math.max(
      1,
      Math.floor(converterNumero(formConta.numeroParcelas)) || 1,
    );

    if (!formConta.descricao.trim()) {
      setErro("Informe a descrição da conta a receber.");
      return;
    }

    if (valorTotal <= 0) {
      setErro("Informe um valor total maior que zero.");
      return;
    }

    const criada = await criarContaComDados(
      {
        orcamentoId: formConta.orcamentoId || null,
        descricao: formConta.descricao.trim(),
        dataCompetencia: formConta.dataCompetencia,
        valorTotal,
        numeroParcelas,
        primeiroVencimento: formConta.primeiroVencimento,
        observacoes: formConta.observacoes.trim() || null,
      },
      formConta.formaPagamento,
    );

    if (criada) {
      setMensagem("Conta a receber criada com sucesso.");
    }
  }

  async function criarContaComDados(
    dados: {
      orcamentoId: string | null;
      descricao: string;
      dataCompetencia: string;
      valorTotal: number;
      numeroParcelas: number;
      primeiroVencimento: string;
      observacoes: string | null;
    },
    formaPrevista: FormaPagamentoFinanceiro,
  ): Promise<ContaReceber | null> {
    if (!paciente) {
      return null;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const idsAnteriores = new Set(
        contas.map((conta) => conta.id),
      );

      const response =
        await api.post<ContaReceber>(
          `/pacientes/${paciente.id}/contas-receber`,
          dados,
        );

      const criada = response.data;

      setDescricaoContaManual(false);
      setFormConta({
        ...criarContaFormInicial(dataBaseAtendimento()),
        formaPagamento: formaPrevista,
      });

      const listaResponse =
        await api.get<ContaReceber[]>(
          `/pacientes/${paciente.id}/contas-receber`,
        );

      setContas(listaResponse.data);

      const selecionada = criada?.id
        ? (listaResponse.data.find(
            (conta) => conta.id === criada.id,
          ) ?? criada)
        : listaResponse.data.find(
            (conta) => !idsAnteriores.has(conta.id),
          );

      if (selecionada) {
        setContaSelecionada(selecionada);
        return selecionada;
      }

      return criada ?? null;
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível criar a conta a receber.",
        ),
      );

      return null;
    } finally {
      setSalvando(false);
    }
  }

  function selecionarParcelaParaPagamento(
    parcela: ParcelaReceber,
  ) {
    setParcelaSelecionada(parcela);
    setFormPagamento(
      criarPagamentoFormInicial(
        parcela.saldo,
        mapearFormaPagamentoFinanceiro(
          orcamentoSelecionado?.formaPagamento ?? null,
        ) ?? formConta.formaPagamento,
        dataBaseAtendimento(),
      ),
    );
  }

  async function registrarPagamento(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!parcelaSelecionada) {
      return;
    }

    const valor = converterNumero(formPagamento.valor);

    if (!Number.isFinite(valor) || valor <= 0) {
      setErro(
        "Informe um valor de pagamento maior que zero.",
      );
      return;
    }

    if (valor > parcelaSelecionada.saldo) {
      setErro(
        `O valor não pode ser maior que o saldo de ${formatarMoeda(parcelaSelecionada.saldo)}.`,
      );
      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      await api.post(
        `/parcelas-receber/${parcelaSelecionada.id}/pagamentos`,
        {
          valor,
          formaPagamento: formPagamento.formaPagamento,
          dataPagamento: formPagamento.dataPagamento,
          numeroDocumento:
            formPagamento.numeroDocumento.trim() || null,
          observacoes:
            formPagamento.observacoes.trim() || null,
        },
      );

      setMensagem("Pagamento registrado com sucesso.");
      setParcelaSelecionada(null);
      setFormPagamento(
        criarPagamentoFormInicial(
          0,
          formPagamento.formaPagamento,
          dataBaseAtendimento(),
        ),
      );

      await carregarContas();
      await carregarOrcamentos();
    } catch (error) {
      console.error(error);

      setErro(
        extrairErro(
          error,
          "Não foi possível registrar o pagamento.",
        ),
      );
    } finally {
      setSalvando(false);
    }
  }

  // ---- Render ----
  return (
    <main className="atendimento-page">
      <header className="atendimento-page-header">
        <div>
          <span className="atendimento-page-eyebrow">
            Fluxo de atendimento
          </span>

          <h1>Atendimento</h1>

          <p>
            Todas as etapas do atendimento em uma só tela, na ordem
            natural — da recepção ao pagamento. Nada aqui é bloqueado:
            você pode atender um paciente sem agendamento, orçar antes
            de confirmar ou registrar o pagamento depois. O sistema só
            sugere o próximo passo.
          </p>
        </div>

        <div className="atendimento-page-acoes">
          <button
            type="button"
            className="atendimento-button atendimento-button-secondary"
            onClick={reabrirGuia}
          >
            <FiClipboard />
            Ver guia novamente
          </button>

          <button
            type="button"
            className="atendimento-button atendimento-button-secondary"
            onClick={reiniciarAtendimento}
          >
            <FiRefreshCw />
            Novo atendimento
          </button>
        </div>
      </header>

      {passosOcultos.length > 0 && (
        <div className="atendimento-alert atendimento-alert-info">
          Algumas etapas deste fluxo estão desligadas para esta clínica
          e foram ocultadas:{" "}
          {passosOcultos
            .map((passo) => passo.titulo)
            .join(", ")}
          .
        </div>
      )}

      {paciente && (
        <section
          className="atendimento-contexto"
          aria-label="Resumo do atendimento em andamento"
        >
          <div className="atendimento-contexto-item">
            <span>Paciente</span>
            <strong>{paciente.nome || "Sem nome"}</strong>
            {paciente.whatsapp && (
              <small>{paciente.whatsapp}</small>
            )}
          </div>

          <div className="atendimento-contexto-item">
            <span>Agendamento</span>
            <strong>
              {agendamento
                ? formatarDataHora(agendamento.inicio)
                : "Não agendado"}
            </strong>
            {agendamento && (
              <small>
                {nomesStatusAgendamento[agendamento.status]}
                {agendamento.procedimento
                  ? ` · ${agendamento.procedimento}`
                  : ""}
              </small>
            )}
          </div>

          <div className="atendimento-contexto-item">
            <span>Orçamento</span>
            <strong>
              {orcamentoSelecionado
                ? formatarMoeda(orcamentoSelecionado.total)
                : "Sem orçamento"}
            </strong>
            {orcamentoSelecionado && (
              <small>
                {orcamentoSelecionado.titulo || "Orçamento"} ·{" "}
                {rotuloStatusOrcamento(
                  orcamentoSelecionado,
                  contaParaRotuloOrcamento(
                    orcamentoSelecionado,
                  ),
                )}
              </small>
            )}
          </div>

          <div className="atendimento-contexto-item">
            <span>Conta a receber</span>
            <strong>
              {contaSelecionada
                ? formatarMoeda(contaSelecionada.saldo)
                : "Sem conta"}
            </strong>
            {contaSelecionada && (
              <small>
                {contaSelecionada.saldo > 0
                  ? "Saldo em aberto"
                  : "Conta quitada"}{" "}
                · {contaSelecionada.numeroParcelas} parcela(s)
              </small>
            )}
          </div>

          <Link
            className="atendimento-button atendimento-button-secondary"
            to={`/pacientes/${paciente.id}`}
          >
            Ver ficha completa
          </Link>
        </section>
      )}


      <nav
        className="atendimento-stepper"
        aria-label="Etapas do atendimento — selecione uma para ir até ela"
      >
        {passosVisiveis.map((passo) => {
          const IconePasso =
            ICONES_PASSO[passo.id - 1] ?? FiClipboard;
          const concluido = passosConcluidos.has(passo.id);
          const sugerido = secaoSugerida === passo.id;

          return (
            <button
              key={passo.id}
              type="button"
              className={[
                "atendimento-step",
                concluido ? "atendimento-step--concluido" : "",
                sugerido ? "atendimento-step--sugerido" : "",
              ]
                .join(" ")
                .trim()}
              onClick={() => rolarParaSecao(passo.id)}
              aria-current={sugerido ? "step" : undefined}
            >
              <span className="atendimento-step-icone">
                {concluido ? <FiCheck /> : <IconePasso />}
              </span>

              <span className="atendimento-step-texto">
                <span className="atendimento-step-numero">
                  Etapa {passo.id}
                  {passo.podePular ? " · Opcional" : ""}
                </span>

                <span className="atendimento-step-titulo">
                  {passo.titulo}
                </span>

                <span className="atendimento-step-estado">
                  {passo.id === 6 && estadoEtapaPagamento
                    ? estadoEtapaPagamento
                    : concluido
                      ? "Concluído"
                      : sugerido
                        ? "Sugerido — próximo passo"
                        : "Falta fazer"}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {secaoSugerida !== null && (
        <div
          className="atendimento-sugestao"
          role="status"
        >
          <div>
            <strong>
              Próximo passo sugerido:{" "}
              {metaPasso(secaoSugerida).titulo}
            </strong>

            <span>{SUGESTOES_SECAO[secaoSugerida]}</span>
          </div>

          <button
            type="button"
            className="atendimento-button atendimento-button-primary"
            onClick={() => rolarParaSecao(secaoSugerida)}
          >
            Ir para a seção
          </button>
        </div>
      )}

      {secaoSugerida === null &&
        paciente &&
        !sessaoFuturaNaoAtendida && (
          <div
            className="atendimento-sugestao atendimento-sugestao--concluido"
            role="status"
          >
            <div>
              <strong>Atendimento completo</strong>

              <span>
                Todas as etapas foram feitas. Você pode revisar
                qualquer seção acima ou iniciar um novo atendimento.
              </span>
            </div>
          </div>
        )}

      {secaoSugerida === null &&
        paciente &&
        sessaoFuturaNaoAtendida && (
          <div
            className="atendimento-sugestao"
            role="status"
          >
            <div>
              <strong>
                Etapas atuais concluídas — há sessão futura
              </strong>

              <span>
                Este paciente tem uma sessão futura ainda não
                atendida, então o atendimento não está completo.
                Ela continua na agenda para o próximo retorno.
              </span>
            </div>
          </div>
        )}

      {erro && (
        <div
          className="atendimento-alert atendimento-alert-error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {mensagem && (
        <div
          className="atendimento-alert atendimento-alert-success"
          role="status"
        >
          {mensagem}
        </div>
      )}


      {passosVisiveis.some((passo) => passo.id === 1) && (
        <SecaoAtendimento
          id={1}
          icone={ICONES_PASSO[0]}
          titulo={metaPasso(1).titulo}
          descricao={metaPasso(1).descricao}
          opcional={metaPasso(1).podePular}
          concluido={passosConcluidos.has(1)}
          sugerido={secaoSugerida === 1}
        >
        <div className="atendimento-passo-conteudo">
          {paciente ? (
            <div className="atendimento-selecionado">
              <FiCheckCircle />

              <div>
                <strong>{paciente.nome || "Sem nome"}</strong>
                <span>
                  {[
                    paciente.cpf,
                    paciente.whatsapp || paciente.telefone,
                    paciente.email,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Sem contato cadastrado"}
                </span>
              </div>

              <button
                type="button"
                className="atendimento-button atendimento-button-secondary"
                onClick={() => {
                  setPaciente(null);
                  setAgendamento(null);
                  setOrcamentoSelecionado(null);
                  setContaSelecionada(null);
                  limparAvisos();
                }}
              >
                Trocar paciente
              </button>
            </div>
          ) : (
            <>
              <form
                className="atendimento-busca"
                onSubmit={(event) => {
                  event.preventDefault();
                  void buscarPacientes(buscaPaciente);
                }}
              >
                <label className="atendimento-field atendimento-field--flex">
                  <span>Buscar paciente</span>
                  <input
                    type="search"
                    value={buscaPaciente}
                    onChange={(event) =>
                      setBuscaPaciente(event.target.value)
                    }
                    placeholder="Nome, CPF ou telefone"
                  />
                </label>

                <button
                  type="submit"
                  className="atendimento-button atendimento-button-primary"
                  disabled={buscandoPacientes}
                >
                  <FiSearch />
                  {buscandoPacientes
                    ? "Buscando..."
                    : "Buscar"}
                </button>
              </form>

              {buscaFeita && resultadosBusca.length === 0 && (
                <p className="atendimento-vazio">
                  Nenhum paciente encontrado para essa busca. Confira
                  o termo ou cadastre um novo paciente abaixo.
                </p>
              )}

              {resultadosBusca.length > 0 && (
                <ul className="atendimento-lista">
                  {resultadosBusca.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => selecionarPaciente(item)}
                      >
                        <strong>
                          {item.nome || "Sem nome"}
                        </strong>
                        <span>
                          {[
                            item.cpf,
                            item.whatsapp || item.telefone,
                            item.email,
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                            "Sem contato cadastrado"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="atendimento-divisor">
                <button
                  type="button"
                  className="atendimento-button atendimento-button-secondary"
                  onClick={() =>
                    setMostrarFormNovoPaciente(
                      (atual) => !atual,
                    )
                  }
                >
                  <FiUserPlus />
                  {mostrarFormNovoPaciente
                    ? "Fechar cadastro"
                    : "Cadastrar novo paciente"}
                </button>
              </div>

              {mostrarFormNovoPaciente && (
                <form
                  className="atendimento-form"
                  onSubmit={salvarNovoPaciente}
                >
                  <div className="atendimento-form-grid">
                    <label className="atendimento-field atendimento-field--largo">
                      <span>Nome completo *</span>
                      <input
                        type="text"
                        value={formNovoPaciente.nome}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            nome: event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>WhatsApp</span>
                      <input
                        type="tel"
                        value={formNovoPaciente.whatsapp}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            whatsapp: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>Telefone</span>
                      <input
                        type="tel"
                        value={formNovoPaciente.telefone}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            telefone: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>CPF</span>
                      <input
                        type="text"
                        value={formNovoPaciente.cpf}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            cpf: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>Data de nascimento</span>
                      <input
                        type="date"
                        value={formNovoPaciente.dataNascimento}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            dataNascimento:
                              event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>E-mail</span>
                      <input
                        type="email"
                        value={formNovoPaciente.email}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            email: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Observações</span>
                      <textarea
                        value={formNovoPaciente.observacoes}
                        onChange={(event) =>
                          setFormNovoPaciente((atual) => ({
                            ...atual,
                            observacoes:
                              event.target.value,
                          }))
                        }
                        rows={2}
                      />
                    </label>

                    <fieldset className="atendimento-checks">
                      <legend>
                        Áreas de atendimento
                      </legend>

                      <label>
                        <input
                          type="checkbox"
                          checked={(
                            formNovoPaciente
                              .areasAtendimento ??
                            []
                          ).includes(
                            "ODONTOLOGIA",
                          )}
                          onChange={() =>
                            alternarAreaNovoPaciente(
                              "ODONTOLOGIA",
                            )
                          }
                        />

                        Odontologia
                      </label>

                      <label>
                        <input
                          type="checkbox"
                          checked={(
                            formNovoPaciente
                              .areasAtendimento ??
                            []
                          ).includes(
                            "HARMONIZACAO",
                          )}
                          onChange={() =>
                            alternarAreaNovoPaciente(
                              "HARMONIZACAO",
                            )
                          }
                        />

                        Harmonização
                      </label>
                    </fieldset>
                  </div>

                  <button
                    type="submit"
                    className="atendimento-button atendimento-button-primary"
                    disabled={salvando}
                  >
                    <FiPlus />
                    {salvando
                      ? "Cadastrando..."
                      : "Cadastrar e continuar"}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
        </SecaoAtendimento>
      )}

      {passosVisiveis.some((passo) => passo.id === 2) && (
        <SecaoAtendimento
          id={2}
          icone={ICONES_PASSO[1]}
          titulo={metaPasso(2).titulo}
          descricao={metaPasso(2).descricao}
          opcional={metaPasso(2).podePular}
          concluido={passosConcluidos.has(2)}
          sugerido={secaoSugerida === 2}
        >
          {!paciente ? (
          <SecaoVazia
            texto="Para agendar, primeiro selecione ou cadastre um paciente na seção Recepção."
            rotulo="Ir para a Recepção"
            aoIr={() => rolarParaSecao(1)}
          />
          ) : (

        <div className="atendimento-passo-conteudo">
          {carregandoAgendamentosPaciente ? (
            <p className="atendimento-vazio">
              Carregando agendamentos do paciente...
            </p>
          ) : (
            agendamentosPaciente.length > 0 && (
              <div className="atendimento-bloco">
                <h3>Agendamentos já marcados para este paciente</h3>

                <ul className="atendimento-lista">
                  {agendamentosPaciente.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() =>
                          selecionarAgendamentoExistente(item)
                        }
                      >
                        <strong>
                          {formatarDataHora(item.inicio)}
                        </strong>
                        <span>
                          {item.titulo}
                          {item.procedimento
                            ? ` · ${item.procedimento}`
                            : ""}
                          {item.profissional
                            ? ` · ${item.profissional.nome}`
                            : ""}
                          {` · ${nomesStatusAgendamento[item.status]}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}

          <form
            className="atendimento-form"
            onSubmit={salvarAgendamento}
          >
            <h3>Novo agendamento</h3>

            <div className="atendimento-form-grid">
              <label className="atendimento-field">
                <span>Profissional</span>
                <select
                  value={formAgendamento.profissionalId}
                  onChange={(event) =>
                    setFormAgendamento((atual) => ({
                      ...atual,
                      profissionalId: event.target.value,
                    }))
                  }
                >
                  <option value="">
                    Sem profissional definido
                  </option>
                  {profissionais.map((profissional) => (
                    <option
                      key={profissional.id}
                      value={profissional.id}
                    >
                      {profissional.nome}
                    </option>
                  ))}
                </select>
              </label>

              <label className="atendimento-field">
                <span>Tipo</span>
                <select
                  value={formAgendamento.tipo}
                  onChange={(event) =>
                    setFormAgendamento((atual) => ({
                      ...atual,
                      tipo: event.target
                        .value as TipoAgendamento,
                    }))
                  }
                >
                  {(
                    Object.keys(
                      nomesTipoAgendamento,
                    ) as TipoAgendamento[]
                  ).map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {nomesTipoAgendamento[tipo]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="atendimento-field">
                <span>Título</span>
                <input
                  type="text"
                  value={formAgendamento.titulo}
                  onChange={(event) => {
                    setTituloAgendamentoManual(true);
                    setFormAgendamento((atual) => ({
                      ...atual,
                      titulo: event.target.value,
                    }));
                  }}
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Procedimento</span>
                <SeletorProcedimento
                  procedimentos={procedimentos}
                  selecionado={
                    procedimentos.find(
                      (procedimento) =>
                        procedimento.nome ===
                        formAgendamento.procedimento,
                    ) ?? null
                  }
                  aoSelecionar={
                    escolherProcedimentoAgendamento
                  }
                  aoLimpar={limparProcedimentoAgendamento}
                  placeholder="Buscar procedimento pelo nome"
                />
              </label>

              <label className="atendimento-field">
                <span>Início *</span>
                <input
                  type="datetime-local"
                  value={formAgendamento.inicio}
                  onChange={(event) =>
                    alterarInicioAgendamento(
                      event.target.value,
                    )
                  }
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Fim *</span>
                <input
                  type="datetime-local"
                  value={formAgendamento.fim}
                  onChange={(event) => {
                    setFimAgendamentoManual(true);
                    setFormAgendamento((atual) => ({
                      ...atual,
                      fim: event.target.value,
                    }));
                  }}
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Sala</span>
                <select
                  value={formAgendamento.sala}
                  onChange={(event) =>
                    setFormAgendamento((atual) => ({
                      ...atual,
                      sala: event.target.value,
                    }))
                  }
                >
                  <option value="">
                    Sem sala definida
                  </option>
                  {salas.map((sala) => (
                    <option key={sala.id} value={sala.nome}>
                      {sala.nome}
                    </option>
                  ))}
                </select>
              </label>

              <label className="atendimento-field">
                <span>Observações</span>
                <input
                  type="text"
                  value={formAgendamento.observacoes}
                  onChange={(event) =>
                    setFormAgendamento((atual) => ({
                      ...atual,
                      observacoes: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <button
              type="submit"
              className="atendimento-button atendimento-button-primary"
              disabled={salvando || carregandoCadastros}
            >
              <FiCalendar />
              {salvando
                ? "Agendando..."
                : "Agendar e ir para a confirmação"}
            </button>
          </form>

          {carregandoCadastros && (
            <p className="atendimento-vazio">
              Carregando profissionais, procedimentos e salas...
            </p>
          )}
        </div>
          )}
        </SecaoAtendimento>
      )}

      {passosVisiveis.some((passo) => passo.id === 3) && (
        <SecaoAtendimento
          id={3}
          icone={ICONES_PASSO[2]}
          titulo={metaPasso(3).titulo}
          descricao={metaPasso(3).descricao}
          opcional={metaPasso(3).podePular}
          concluido={passosConcluidos.has(3)}
          sugerido={secaoSugerida === 3}
        >
          {!paciente ? (
          <SecaoVazia
            texto="Para confirmar pelo WhatsApp, primeiro selecione ou cadastre um paciente na seção Recepção."
            rotulo="Ir para a Recepção"
            aoIr={() => rolarParaSecao(1)}
          />
          ) : !agendamento ? (
          <SecaoVazia
            texto="Para confirmar, selecione um agendamento já marcado ou crie um novo na seção Agenda."
            rotulo="Ir para a Agenda"
            aoIr={() => rolarParaSecao(2)}
          />
          ) : (

        <div className="atendimento-passo-conteudo">
          <div className="atendimento-resumo-linha">
            <div>
              <span>Paciente</span>
              <strong>
                {agendamento.paciente?.nome ||
                  paciente?.nome ||
                  "Sem nome"}
              </strong>
            </div>

            <div>
              <span>Quando</span>
              <strong>
                {formatarDataHora(agendamento.inicio)}
              </strong>
            </div>

            <div>
              <span>Status</span>
              <strong>
                {nomesStatusAgendamento[agendamento.status]}
              </strong>
            </div>

            <div>
              <span>Confirmação enviada</span>
              <strong>
                {agendamento.confirmacaoEnviadaEm
                  ? formatarDataHora(
                      agendamento.confirmacaoEnviadaEm,
                    )
                  : "Ainda não"}
              </strong>
            </div>

            <div>
              <span>Lembrete enviado</span>
              <strong>
                {agendamento.lembreteEnviadoEm
                  ? formatarDataHora(
                      agendamento.lembreteEnviadoEm,
                    )
                  : "Ainda não"}
              </strong>
            </div>
          </div>

          <p className="atendimento-explicacao">
            A mensagem é preparada pela API com os dados do agendamento
            e o WhatsApp abre com o texto pronto para enviar. O envio
            fica registrado no agendamento.
          </p>

          <div className="atendimento-acoes">
            <button
              type="button"
              className="atendimento-button atendimento-button-primary"
              onClick={() => void abrirWhatsApp("CONFIRMACAO")}
              disabled={
                processandoWhatsApp ===
                `${agendamento.id}-CONFIRMACAO-WHATSAPP`
              }
            >
              <FiMessageCircle />
              Enviar confirmação no WhatsApp
            </button>

            <button
              type="button"
              className="atendimento-button atendimento-button-secondary"
              onClick={() => void abrirWhatsApp("LEMBRETE")}
              disabled={
                processandoWhatsApp ===
                `${agendamento.id}-LEMBRETE-WHATSAPP`
              }
            >
              <FiMessageCircle />
              Enviar lembrete no WhatsApp
            </button>

            <button
              type="button"
              className="atendimento-button atendimento-button-secondary"
              onClick={() =>
                void copiarMensagemWhatsApp("CONFIRMACAO")
              }
              disabled={
                processandoWhatsApp ===
                `${agendamento.id}-CONFIRMACAO-COPIAR`
              }
            >
              Copiar mensagem de confirmação
            </button>
          </div>

          {agendamento.status === "AGENDADO" && (
            <div className="atendimento-bloco">
              <h3>Paciente confirmou por outro canal?</h3>

              <p className="atendimento-explicacao">
                Se o paciente confirmou por telefone, pessoalmente ou
                por outro meio, marque a consulta como confirmada sem
                enviar a mensagem.
              </p>

              <button
                type="button"
                className="atendimento-button atendimento-button-secondary"
                onClick={() =>
                  void alterarStatusAgendamento("CONFIRMADO")
                }
                disabled={salvando}
              >
                <FiCheck />
                Marcar como confirmada
              </button>
            </div>
          )}
        </div>
          )}
        </SecaoAtendimento>
      )}

      {passosVisiveis.some((passo) => passo.id === 4) && (
        <SecaoAtendimento
          id={4}
          icone={ICONES_PASSO[3]}
          titulo={metaPasso(4).titulo}
          descricao={metaPasso(4).descricao}
          opcional={metaPasso(4).podePular}
          concluido={passosConcluidos.has(4)}
          sugerido={secaoSugerida === 4}
        >
          {!paciente ? (
          <SecaoVazia
            texto="Para registrar a evolução e a anamnese, primeiro selecione ou cadastre um paciente na seção Recepção."
            rotulo="Ir para a Recepção"
            aoIr={() => rolarParaSecao(1)}
          />
          ) : (

        <div className="atendimento-passo-conteudo">
          {carregandoProntuario ? (
            <p className="atendimento-vazio">
              Carregando prontuário do paciente...
            </p>
          ) : (
            <>
              <div className="atendimento-bloco">
                <h3>
                  Evoluções registradas ({evolucoes.length})
                </h3>

                {evolucoes.length === 0 ? (
                  <p className="atendimento-vazio">
                    Nenhuma evolução registrada ainda. Use o formulário
                    abaixo para registrar a primeira.
                  </p>
                ) : (
                  <ul className="atendimento-lista atendimento-lista--simples">
                    {evolucoes.slice(0, 5).map((evolucao) => (
                      <li key={evolucao.id}>
                        <div>
                          <strong>
                            {formatarData(evolucao.data)}
                            {" — "}
                            {nomesTipoEvolucao[evolucao.tipo]}
                            {evolucao.titulo
                              ? ` — ${evolucao.titulo}`
                              : ""}
                          </strong>
                          <span>{evolucao.descricao}</span>
                        </div>

                        {evolucao.status === "RASCUNHO" && (
                          <button
                            type="button"
                            className="atendimento-button atendimento-button-secondary"
                            onClick={() =>
                              void finalizarEvolucao(evolucao.id)
                            }
                            disabled={salvando}
                          >
                            Finalizar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form
                className="atendimento-form"
                onSubmit={salvarEvolucao}
              >
                <h3>Registrar evolução</h3>

                <div className="atendimento-form-grid">
                  <label className="atendimento-field">
                    <span>Data</span>
                    <input
                      type="date"
                      value={formEvolucao.data}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          data: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label className="atendimento-field">
                    <span>Tipo</span>
                    <select
                      value={formEvolucao.tipo}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          tipo: event.target
                            .value as TipoEvolucaoClinica,
                        }))
                      }
                    >
                      {(
                        Object.keys(
                          nomesTipoEvolucao,
                        ) as TipoEvolucaoClinica[]
                      ).map((tipo) => (
                        <option key={tipo} value={tipo}>
                          {nomesTipoEvolucao[tipo]}
                        </option>
                      ))}
                    </select>
                  </label>

                  {formEvolucao.tipo === "PROCEDIMENTO" && (
                    <label className="atendimento-field">
                      <span>Procedimento realizado</span>
                      <SeletorProcedimento
                        procedimentos={procedimentos}
                        selecionado={
                          procedimentos.find(
                            (procedimento) =>
                              procedimento.id ===
                              formEvolucao.procedimentoId,
                          ) ?? null
                        }
                        aoSelecionar={(procedimento) =>
                          setFormEvolucao((atual) => ({
                            ...atual,
                            procedimentoId: procedimento.id,
                          }))
                        }
                        aoLimpar={() =>
                          setFormEvolucao((atual) => ({
                            ...atual,
                            procedimentoId: "",
                          }))
                        }
                        placeholder="Buscar procedimento pelo nome"
                      />
                    </label>
                  )}

                  <label className="atendimento-field">
                    <span>Título</span>
                    <input
                      type="text"
                      value={formEvolucao.titulo}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          titulo: event.target.value,
                        }))
                      }
                      placeholder="Ex.: Avaliação inicial"
                    />
                  </label>

                  <label className="atendimento-field atendimento-field--largo">
                    <span>Descrição clínica *</span>
                    <textarea
                      value={formEvolucao.descricao}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          descricao: event.target.value,
                        }))
                      }
                      rows={3}
                      required
                    />
                  </label>

                  <label className="atendimento-field">
                    <span>Produtos utilizados</span>
                    <input
                      type="text"
                      value={formEvolucao.produtosUtilizados}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          produtosUtilizados:
                            event.target.value,
                        }))
                      }
                    />
                  </label>

                  <label className="atendimento-field">
                    <span>Próximo retorno</span>
                    <input
                      type="date"
                      value={formEvolucao.proximoRetorno}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          proximoRetorno:
                            event.target.value,
                        }))
                      }
                    />
                  </label>

                  <label className="atendimento-field atendimento-field--largo">
                    <span>Observações</span>
                    <textarea
                      value={formEvolucao.observacoes}
                      onChange={(event) =>
                        setFormEvolucao((atual) => ({
                          ...atual,
                          observacoes: event.target.value,
                        }))
                      }
                      rows={2}
                    />
                  </label>
                </div>

                <div className="atendimento-acoes">
                  <button
                    type="submit"
                    className="atendimento-button atendimento-button-primary"
                    disabled={salvando}
                  >
                    <FiClipboard />
                    {salvando
                      ? "Salvando..."
                      : "Salvar evolução"}
                  </button>

                  <button
                    type="button"
                    className="atendimento-button atendimento-button-secondary"
                    disabled={salvando}
                    onClick={() =>
                      void processarSalvarEvolucao(true)
                    }
                  >
                    <FiCheck />
                    Salvar e finalizar evolução
                  </button>
                </div>
              </form>

              <form
                className="atendimento-form"
                onSubmit={salvarAnamnese}
              >
                <h3>
                  Anamnese resumida (
                  {ehOdontologia
                    ? "Odontologia"
                    : "Harmonização"}
                  )
                </h3>

                <p className="atendimento-explicacao">
                  Anamnese resumida para o atendimento. A ficha
                  completa, com todos os campos, está no prontuário do
                  paciente.
                </p>

                {ehOdontologia ? (
                  <div className="atendimento-form-grid">
                    <label className="atendimento-field atendimento-field--largo">
                      <span>Queixa principal</span>
                      <input
                        type="text"
                        value={
                          formAnamneseOdonto.queixaPrincipal
                        }
                        onChange={(event) =>
                          setFormAnamneseOdonto((atual) => ({
                            ...atual,
                            queixaPrincipal:
                              event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Histórico odontológico</span>
                      <textarea
                        value={
                          formAnamneseOdonto.historicoOdontologico
                        }
                        onChange={(event) =>
                          setFormAnamneseOdonto((atual) => ({
                            ...atual,
                            historicoOdontologico:
                              event.target.value,
                          }))
                        }
                        rows={2}
                      />
                    </label>

                    <fieldset className="atendimento-checks">
                      <legend>Condições de saúde</legend>
                      {(
                        [
                          ["diabetes", "Diabetes"],
                          ["hipertensao", "Hipertensão"],
                          ["cardiopatias", "Cardiopatias"],
                          ["gestante", "Gestante"],
                          ["usaAnticoagulante", "Usa anticoagulante"],
                          ["possuiAlergias", "Possui alergias"],
                          ["tabagismo", "Tabagismo"],
                          ["consumoAlcool", "Consome álcool"],
                        ] as const
                      ).map(([campo, rotulo]) => (
                        <label key={campo}>
                          <input
                            type="checkbox"
                            checked={
                              formAnamneseOdonto[campo]
                            }
                            onChange={(event) =>
                              setFormAnamneseOdonto(
                                (atual) => ({
                                  ...atual,
                                  [campo]:
                                    event.target.checked,
                                }),
                              )
                            }
                          />
                          {rotulo}
                        </label>
                      ))}
                    </fieldset>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Medicamentos em uso</span>
                      <input
                        type="text"
                        value={
                          formAnamneseOdonto.medicamentosUso
                        }
                        onChange={(event) =>
                          setFormAnamneseOdonto((atual) => ({
                            ...atual,
                            medicamentosUso:
                              event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Descrição das alergias</span>
                      <input
                        type="text"
                        value={
                          formAnamneseOdonto.alergiasDescricao
                        }
                        onChange={(event) =>
                          setFormAnamneseOdonto((atual) => ({
                            ...atual,
                            alergiasDescricao:
                              event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Observações</span>
                      <textarea
                        value={formAnamneseOdonto.observacoes}
                        onChange={(event) =>
                          setFormAnamneseOdonto((atual) => ({
                            ...atual,
                            observacoes:
                              event.target.value,
                          }))
                        }
                        rows={2}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="atendimento-form-grid">
                    <fieldset className="atendimento-checks">
                      <legend>Condições de saúde</legend>
                      {(
                        [
                          ["diabetes", "Diabetes"],
                          ["hipertensao", "Hipertensão"],
                          ["cardiopatias", "Cardiopatias"],
                          ["gestante", "Gestante"],
                          ["alergias", "Alergias"],
                          ["epilepsia", "Epilepsia"],
                          ["autoimunes", "Doença autoimune"],
                          ["herpes", "Herpes"],
                          ["tabagismo", "Tabagismo"],
                          ["consumoAlcool", "Consome álcool"],
                        ] as const
                      ).map(([campo, rotulo]) => (
                        <label key={campo}>
                          <input
                            type="checkbox"
                            checked={
                              formAnamneseHarmonizacao[campo]
                            }
                            onChange={(event) =>
                              setFormAnamneseHarmonizacao(
                                (atual) => ({
                                  ...atual,
                                  [campo]:
                                    event.target.checked,
                                }),
                              )
                            }
                          />
                          {rotulo}
                        </label>
                      ))}
                    </fieldset>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Medicamentos em uso</span>
                      <input
                        type="text"
                        value={
                          formAnamneseHarmonizacao.medicamentosUso
                        }
                        onChange={(event) =>
                          setFormAnamneseHarmonizacao(
                            (atual) => ({
                              ...atual,
                              medicamentosUso:
                                event.target.value,
                            }),
                          )
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Procedimentos estéticos anteriores</span>
                      <input
                        type="text"
                        value={
                          formAnamneseHarmonizacao.procedimentosEsteticos
                        }
                        onChange={(event) =>
                          setFormAnamneseHarmonizacao(
                            (atual) => ({
                              ...atual,
                              procedimentosEsteticos:
                                event.target.value,
                            }),
                          )
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Descrição das alergias</span>
                      <input
                        type="text"
                        value={
                          formAnamneseHarmonizacao.alergiasDescricao
                        }
                        onChange={(event) =>
                          setFormAnamneseHarmonizacao(
                            (atual) => ({
                              ...atual,
                              alergiasDescricao:
                                event.target.value,
                            }),
                          )
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Observações</span>
                      <textarea
                        value={
                          formAnamneseHarmonizacao.observacoes
                        }
                        onChange={(event) =>
                          setFormAnamneseHarmonizacao(
                            (atual) => ({
                              ...atual,
                              observacoes:
                                event.target.value,
                            }),
                          )
                        }
                        rows={2}
                      />
                    </label>
                  </div>
                )}

                <button
                  type="submit"
                  className="atendimento-button atendimento-button-primary"
                  disabled={salvando}
                >
                  <FiClipboard />
                  {salvando
                    ? "Salvando..."
                    : "Salvar anamnese"}
                </button>
              </form>

              {(anamnesesOdonto.length > 0 ||
                anamnesesHarmonizacao.length > 0) && (
                <p className="atendimento-vazio">
                  {ehOdontologia
                    ? `${anamnesesOdonto.length} anamnese(s) odontológica(s) registrada(s) para este paciente.`
                    : `${anamnesesHarmonizacao.length} anamnese(s) registrada(s) para este paciente.`}{" "}
                  Veja o histórico completo na ficha do paciente.
                </p>
              )}

              {agendamento &&
                (agendamento.status === "CONFIRMADO" ||
                  agendamento.status === "EM_ATENDIMENTO") && (
                  <div className="atendimento-bloco">
                    <h3>Encerrar o atendimento</h3>

                    <p className="atendimento-explicacao">
                      Depois de registrar a evolução, marque a consulta
                      como atendida para fechar o atendimento na agenda.
                    </p>

                    <button
                      type="button"
                      className="atendimento-button atendimento-button-secondary"
                      onClick={() =>
                        void alterarStatusAgendamento("ATENDIDO")
                      }
                      disabled={salvando}
                    >
                      <FiCheck />
                      Marcar consulta como atendida
                    </button>
                  </div>
                )}
            </>
          )}
        </div>
          )}
        </SecaoAtendimento>
      )}

      {passosVisiveis.some((passo) => passo.id === 5) && (
        <SecaoAtendimento
          id={5}
          icone={ICONES_PASSO[4]}
          titulo={metaPasso(5).titulo}
          descricao={metaPasso(5).descricao}
          opcional={metaPasso(5).podePular}
          concluido={passosConcluidos.has(5)}
          sugerido={secaoSugerida === 5}
        >
          {!paciente ? (
          <SecaoVazia
            texto="Para montar um orçamento, primeiro selecione ou cadastre um paciente na seção Recepção."
            rotulo="Ir para a Recepção"
            aoIr={() => rolarParaSecao(1)}
          />
          ) : (

        <div className="atendimento-passo-conteudo">
          {carregandoOrcamentos ? (
            <p className="atendimento-vazio">
              Carregando orçamentos do paciente...
            </p>
          ) : (
            orcamentos.length > 0 && (
              <div className="atendimento-bloco">
                <h3>Orçamentos deste paciente</h3>

                <ul className="atendimento-lista">
                  {orcamentos.map((orcamento) => (
                    <li key={orcamento.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOrcamentoSelecionado(orcamento);
                          setMensagem(
                            `Orçamento de ${formatarMoeda(orcamento.total)} selecionado para o pagamento.`,
                          );
                          rolarParaSecao(6);
                        }}
                      >
                        <strong>
                          {orcamento.titulo || "Orçamento"}
                          {" — "}
                          {formatarMoeda(orcamento.total)}
                        </strong>
                        <span>
                          {formatarData(orcamento.data)}
                          {` · ${rotuloStatusOrcamento(
                            orcamento,
                            contaParaRotuloOrcamento(
                              orcamento,
                            ),
                          )}`}
                          {` · ${orcamento.parcelas} parcela(s)`}
                        </span>
                      </button>

                      {orcamento.status === "RASCUNHO" ||
                      orcamento.status === "ENVIADO" ? (
                        <>
                          <button
                            type="button"
                            className="atendimento-button atendimento-button-secondary"
                            onClick={() =>
                              void aprovarOrcamento(orcamento)
                            }
                            disabled={salvando}
                          >
                            Aprovar
                          </button>

                          <button
                            type="button"
                            className="atendimento-button atendimento-button-primary"
                            onClick={() =>
                              void aprovarEGerarConta(
                                orcamento,
                              )
                            }
                            disabled={salvando}
                          >
                            Aprovar e gerar conta
                          </button>
                        </>
                      ) : orcamento.status === "APROVADO" &&
                        !contas.some(
                          (conta) =>
                            conta.orcamentoId ===
                              orcamento.id &&
                            conta.status !== "CANCELADA",
                        ) ? (
                        <button
                          type="button"
                          className="atendimento-button atendimento-button-primary"
                          onClick={() =>
                            void aprovarEGerarConta(orcamento)
                          }
                          disabled={salvando}
                        >
                          Gerar conta
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}

          {paciente &&
            ehOdontologia &&
            orcamentoSelecionado &&
            (orcamentoSelecionado.status === "APROVADO" ||
              orcamentoSelecionado.status === "CONCLUIDO") &&
            (moduloTenantHabilitado(
              modulosTenant,
              "LABORATORIO_PROTESE",
            ) ||
              moduloTenantHabilitado(
                modulosTenant,
                "ORTODONTIA",
              )) && (
              <div className="atendimento-bloco">
                <h3>Próximos passos deste tratamento</h3>

                <p className="atendimento-explicacao">
                  Com o orçamento aprovado, você já pode enviar o
                  caso ao laboratório de prótese ou criar o
                  tratamento ortodôntico, com o paciente
                  pré-preenchido.
                </p>

                <div className="atendimento-acoes">
                  {moduloTenantHabilitado(
                    modulosTenant,
                    "LABORATORIO_PROTESE",
                  ) && (
                    <Link
                      className="atendimento-button atendimento-button-secondary"
                      to={`/laboratorio-protese?novo=1&pacienteId=${encodeURIComponent(
                        paciente.id,
                      )}&pacienteNome=${encodeURIComponent(
                        paciente.nome ?? "",
                      )}&procedimento=${encodeURIComponent(
                        orcamentoSelecionado.itens?.[0]
                          ?.procedimento ||
                          agendamento?.procedimento ||
                          "",
                      )}&valor=${encodeURIComponent(
                        String(
                          orcamentoSelecionado.itens?.[0]
                            ?.valorUnitario ??
                            orcamentoSelecionado.total,
                        ),
                      )}`}
                    >
                      Enviar ao laboratório de prótese
                    </Link>
                  )}

                  {moduloTenantHabilitado(
                    modulosTenant,
                    "ORTODONTIA",
                  ) && (
                    <Link
                      className="atendimento-button atendimento-button-secondary"
                      to={`/ortodontia?novo=1&pacienteId=${encodeURIComponent(
                        paciente.id,
                      )}&pacienteNome=${encodeURIComponent(
                        paciente.nome ?? "",
                      )}`}
                    >
                      Criar tratamento ortodôntico
                    </Link>
                  )}
                </div>
              </div>
            )}

          <form
            className="atendimento-form"
            onSubmit={salvarOrcamento}
          >
            <h3>Novo orçamento</h3>

            <div className="atendimento-form-grid">
              <label className="atendimento-field">
                <span>Título</span>
                <input
                  type="text"
                  value={formOrcamento.titulo}
                  onChange={(event) => {
                    setTituloOrcamentoManual(true);
                    setFormOrcamento((atual) => ({
                      ...atual,
                      titulo: event.target.value,
                    }));
                  }}
                />
              </label>

              <label className="atendimento-field">
                <span>Data</span>
                <input
                  type="date"
                  value={formOrcamento.data}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      data: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Validade</span>
                <input
                  type="date"
                  value={formOrcamento.validade}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      validade: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="atendimento-field">
                <span>Forma de pagamento</span>
                <input
                  type="text"
                  list="atendimento-formas-pagamento"
                  value={formOrcamento.formaPagamento}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      formaPagamento: event.target.value,
                    }))
                  }
                />
                <datalist id="atendimento-formas-pagamento">
                  {formasPagamento.map((forma) => (
                    <option
                      key={forma.id}
                      value={forma.nome}
                    />
                  ))}
                </datalist>
              </label>

              <label className="atendimento-field">
                <span>Parcelas</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={formOrcamento.parcelas}
                  onFocus={selecionarConteudoAoFocar}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      parcelas: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="atendimento-field">
                <span>Desconto (R$)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formOrcamento.desconto}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      desconto: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="atendimento-field">
                <span>Acréscimo (R$)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formOrcamento.acrescimo}
                  onChange={(event) =>
                    setFormOrcamento((atual) => ({
                      ...atual,
                      acrescimo: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <h3>Procedimentos do orçamento</h3>

            {formOrcamento.itens.map((item) => (
              <div
                key={item.localId}
                className="atendimento-item-orcamento"
              >
                <label className="atendimento-field">
                  <span>Procedimento *</span>
                  <SeletorProcedimento
                    procedimentos={procedimentos}
                    selecionado={
                      procedimentos.find(
                        (procedimento) =>
                          procedimento.nome ===
                          item.procedimento,
                      ) ?? null
                    }
                    aoSelecionar={(procedimento) =>
                      escolherProcedimentoItem(
                        item.localId,
                        procedimento.id,
                      )
                    }
                    placeholder="Buscar procedimento pelo nome"
                  />
                </label>

                <label className="atendimento-field">
                  <span>Qtd.</span>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={item.quantidade}
                    onFocus={selecionarConteudoAoFocar}
                    onChange={(event) =>
                      alterarItemOrcamento(
                        item.localId,
                        "quantidade",
                        event.target.value,
                      )
                    }
                  />
                </label>

                <label className="atendimento-field">
                  <span>Valor unitário (R$) *</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.valorUnitario}
                    onFocus={selecionarConteudoAoFocar}
                    onChange={(event) =>
                      alterarItemOrcamento(
                        item.localId,
                        "valorUnitario",
                        event.target.value,
                      )
                    }
                  />
                </label>

                <button
                  type="button"
                  className="atendimento-button atendimento-button-secondary"
                  onClick={() =>
                    removerItemOrcamento(item.localId)
                  }
                  disabled={formOrcamento.itens.length <= 1}
                  aria-label="Remover procedimento"
                >
                  <FiX />
                </button>
              </div>
            ))}

            <button
              type="button"
              className="atendimento-button atendimento-button-secondary"
              onClick={adicionarItemOrcamento}
            >
              <FiPlus />
              Adicionar procedimento
            </button>

            <div className="atendimento-resumo-valores">
              <div>
                <span>Subtotal</span>
                <strong>
                  {formatarMoeda(resumoOrcamento.subtotal)}
                </strong>
              </div>

              <div>
                <span>Desconto</span>
                <strong>
                  − {formatarMoeda(resumoOrcamento.desconto)}
                </strong>
              </div>

              <div>
                <span>Acréscimo</span>
                <strong>
                  + {formatarMoeda(resumoOrcamento.acrescimo)}
                </strong>
              </div>

              <div>
                <span>Total</span>
                <strong>
                  {formatarMoeda(resumoOrcamento.total)}
                </strong>
              </div>

              <div>
                <span>
                  {resumoOrcamento.parcelas} parcela(s) de
                </span>
                <strong>
                  {formatarMoeda(resumoOrcamento.valorParcela)}
                </strong>
              </div>
            </div>

            <label className="atendimento-field atendimento-field--largo">
              <span>Observações</span>
              <textarea
                value={formOrcamento.observacoes}
                onChange={(event) =>
                  setFormOrcamento((atual) => ({
                    ...atual,
                    observacoes: event.target.value,
                  }))
                }
                rows={2}
              />
            </label>

            <button
              type="submit"
              className="atendimento-button atendimento-button-primary"
              disabled={salvando}
            >
              <FiFileText />
              {salvando
                ? "Salvando..."
                : "Criar orçamento e ir para o pagamento"}
            </button>
          </form>
        </div>
          )}
        </SecaoAtendimento>
      )}

      {passosVisiveis.some((passo) => passo.id === 6) && (
        <SecaoAtendimento
          id={6}
          icone={ICONES_PASSO[5]}
          titulo={metaPasso(6).titulo}
          descricao={metaPasso(6).descricao}
          opcional={metaPasso(6).podePular}
          concluido={passosConcluidos.has(6)}
          sugerido={secaoSugerida === 6}
          estadoTexto={estadoEtapaPagamento}
        >
          {!paciente ? (
          <SecaoVazia
            texto="Para criar a conta a receber e registrar o pagamento, primeiro selecione ou cadastre um paciente na seção Recepção."
            rotulo="Ir para a Recepção"
            aoIr={() => rolarParaSecao(1)}
          />
          ) : (

        <div className="atendimento-passo-conteudo">
          {carregandoContas ? (
            <p className="atendimento-vazio">
              Carregando contas a receber do paciente...
            </p>
          ) : (
            contas.length > 0 && (
              <div className="atendimento-bloco">
                <h3>Contas a receber deste paciente</h3>

                <ul className="atendimento-lista">
                  {contas.map((conta) => (
                    <li key={conta.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setContaSelecionada(conta);
                          setParcelaSelecionada(null);
                          limparAvisos();
                        }}
                      >
                        <strong>
                          {conta.descricao}
                          {" — "}
                          {formatarMoeda(conta.valorTotal)}
                        </strong>
                        <span>
                          {`Saldo: ${formatarMoeda(conta.saldo)} · ${conta.status}`}
                          {` · ${conta.numeroParcelas} parcela(s)`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}

          {contaSelecionada && (
            <div className="atendimento-bloco">
              <h3>
                Parcelas — {contaSelecionada.descricao}
              </h3>

              <ul className="atendimento-lista atendimento-lista--simples">
                {contaSelecionada.parcelas.map((parcela) => (
                  <li key={parcela.id}>
                    <div>
                      <strong>
                        Parcela {parcela.numero}
                        {" — "}
                        {formatarMoeda(parcela.valor)}
                      </strong>
                      <span>
                        {`Vencimento: ${formatarData(parcela.vencimento)} · Saldo: ${formatarMoeda(parcela.saldo)} · ${parcela.status}`}
                      </span>
                    </div>

                    {parcela.saldo > 0 && (
                      <button
                        type="button"
                        className="atendimento-button atendimento-button-secondary"
                        onClick={() =>
                          selecionarParcelaParaPagamento(parcela)
                        }
                      >
                        <FiCreditCard />
                        Registrar pagamento
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              {parcelaSelecionada && (
                <form
                  className="atendimento-form"
                  onSubmit={registrarPagamento}
                >
                  <h3>
                    Pagamento — parcela{" "}
                    {parcelaSelecionada.numero} (
                    {formatarMoeda(parcelaSelecionada.saldo)}{" "}
                    em aberto)
                  </h3>

                  <div className="atendimento-form-grid">
                    <label className="atendimento-field">
                      <span>Valor (R$) *</span>
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={formPagamento.valor}
                        onFocus={selecionarConteudoAoFocar}
                        onChange={(event) =>
                          setFormPagamento((atual) => ({
                            ...atual,
                            valor: event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>Forma de pagamento</span>
                      <select
                        value={formPagamento.formaPagamento}
                        onChange={(event) =>
                          setFormPagamento((atual) => ({
                            ...atual,
                            formaPagamento:
                              event.target
                                .value as FormaPagamentoFinanceiro,
                          }))
                        }
                      >
                        {(
                          Object.keys(
                            nomesFormaPagamentoFinanceiro,
                          ) as FormaPagamentoFinanceiro[]
                        ).map((forma) => (
                          <option key={forma} value={forma}>
                            {
                              nomesFormaPagamentoFinanceiro[
                                forma
                              ]
                            }
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="atendimento-field">
                      <span>Data do pagamento</span>
                      <input
                        type="date"
                        value={formPagamento.dataPagamento}
                        onChange={(event) =>
                          setFormPagamento((atual) => ({
                            ...atual,
                            dataPagamento:
                              event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <label className="atendimento-field">
                      <span>Nº do documento</span>
                      <input
                        type="text"
                        value={formPagamento.numeroDocumento}
                        onChange={(event) =>
                          setFormPagamento((atual) => ({
                            ...atual,
                            numeroDocumento:
                              event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="atendimento-field atendimento-field--largo">
                      <span>Observações</span>
                      <input
                        type="text"
                        value={formPagamento.observacoes}
                        onChange={(event) =>
                          setFormPagamento((atual) => ({
                            ...atual,
                            observacoes:
                              event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <div className="atendimento-acoes">
                    <button
                      type="submit"
                      className="atendimento-button atendimento-button-primary"
                      disabled={salvando}
                    >
                      <FiCheck />
                      {salvando
                        ? "Registrando..."
                        : "Registrar pagamento"}
                    </button>

                    <button
                      type="button"
                      className="atendimento-button atendimento-button-secondary"
                      onClick={() =>
                        setParcelaSelecionada(null)
                      }
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <form
            className="atendimento-form"
            onSubmit={criarContaReceber}
          >
            <h3>Nova conta a receber</h3>

            <p className="atendimento-explicacao">
              {orcamentoSelecionado
                ? `Vinculada ao orçamento selecionado de ${formatarMoeda(orcamentoSelecionado.total)}: valor, descrição, parcelas, forma de pagamento e vencimento foram sincronizados com ele e podem ser ajustados.`
                : "Sem orçamento vinculado — a conta será avulsa. Para vincular, selecione um orçamento na seção Orçamento acima."}
            </p>

            <div className="atendimento-form-grid">
              <label className="atendimento-field atendimento-field--largo">
                <span>Descrição *</span>
                <input
                  type="text"
                  value={formConta.descricao}
                  onChange={(event) => {
                    setDescricaoContaManual(true);
                    setFormConta((atual) => ({
                      ...atual,
                      descricao: event.target.value,
                    }));
                  }}
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Valor total (R$) *</span>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={formConta.valorTotal}
                  onFocus={selecionarConteudoAoFocar}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      valorTotal: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Número de parcelas</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={formConta.numeroParcelas}
                  onFocus={selecionarConteudoAoFocar}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      numeroParcelas: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="atendimento-field">
                <span>Data de competência</span>
                <input
                  type="date"
                  value={formConta.dataCompetencia}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      dataCompetencia: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Primeiro vencimento</span>
                <input
                  type="date"
                  value={formConta.primeiroVencimento}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      primeiroVencimento:
                        event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="atendimento-field">
                <span>Forma de pagamento prevista</span>
                <select
                  value={formConta.formaPagamento}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      formaPagamento:
                        event.target
                          .value as FormaPagamentoFinanceiro,
                    }))
                  }
                >
                  {(
                    Object.keys(
                      nomesFormaPagamentoFinanceiro,
                    ) as FormaPagamentoFinanceiro[]
                  ).map((forma) => (
                    <option key={forma} value={forma}>
                      {nomesFormaPagamentoFinanceiro[forma]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="atendimento-field atendimento-field--largo">
                <span>Observações</span>
                <input
                  type="text"
                  value={formConta.observacoes}
                  onChange={(event) =>
                    setFormConta((atual) => ({
                      ...atual,
                      observacoes: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <button
              type="submit"
              className="atendimento-button atendimento-button-primary"
              disabled={salvando}
            >
              <FiDollarSign />
              {salvando
                ? "Criando..."
                : "Criar conta a receber"}
            </button>
          </form>

          {contaSelecionada &&
            contaSelecionada.saldo <= 0 && (
              <div className="atendimento-alert atendimento-alert-success">
                {sessaoFuturaNaoAtendida
                  ? "Conta quitada. Há uma sessão futura ainda não atendida para este paciente na agenda."
                  : "Conta quitada. Atendimento concluído — você pode iniciar um novo atendimento ou selecionar outro paciente na seção Recepção."}
              </div>
            )}
        </div>
          )}
        </SecaoAtendimento>
      )}

      {guiaAberto && passosGuia[passoGuia] && (
        <GuiaAtendimento
          passoAtual={passosGuia[passoGuia]}
          indice={passoGuia}
          total={passosGuia.length}
          icone={
            passosGuia[passoGuia].secaoId === null
              ? FiClipboard
              : (ICONES_PASSO[
                  (passosGuia[passoGuia].secaoId as number) - 1
                ] ?? FiClipboard)
          }
          aoVoltar={() =>
            setPassoGuia((atual) => Math.max(0, atual - 1))
          }
          aoAvancar={() =>
            setPassoGuia((atual) =>
              Math.min(passosGuia.length - 1, atual + 1),
            )
          }
          aoPular={dispensarGuia}
          aoConcluir={dispensarGuia}
          aoIrParaSecao={irParaSecaoDoGuia}
        />
      )}
    </main>
  );
}

export default Atendimento;
