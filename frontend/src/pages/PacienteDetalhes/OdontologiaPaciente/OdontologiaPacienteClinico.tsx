import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  atualizarOdontogramaPaciente,
  atualizarDentePaciente,
  buscarOdontogramaPaciente,
  criarOdontogramaPaciente,
  criarProntuarioOdontologico,
  listarHistoricoOdontograma,
  listarOdontogramasPaciente,
  obterProntuarioOdontologico,
  salvarFacePaciente,
} from "../../../services/odontologia";

import type {
  DenteOdontograma,
  FaceDentaria,
  HistoricoOdontograma,
  OdontogramaDetalhado,
  OdontogramaResumo,
  ProntuarioOdontologico,
  TipoDenticaoOdontograma,
} from "../../../types/odontologia";

import OdontogramaAnatomico from "./OdontogramaAnatomico";

import "./odontologia-paciente.css";

interface OdontologiaPacienteProps {
  pacienteId: string;
  pacienteNome?: string | null;
}

interface FormularioDente {
  condicaoGeral: string;
  ausente: boolean;
  diagnostico: string;
  tratamentoIndicado: string;
  tratamentoRealizado: string;
  statusTratamento: string;
  observacoes: string;
}

interface FormularioFace {
  condicao: string;
  diagnostico: string;
  tratamentoIndicado: string;
  tratamentoRealizado: string;
  statusTratamento: string;
  observacoes: string;
}

const condicoesDentarias = [
  {
    valor:
      "SAUDAVEL",

    nome:
      "Saudável",
  },
  {
    valor:
      "CARIE",

    nome:
      "Cárie",
  },
  {
    valor:
      "RESTAURACAO",

    nome:
      "Restauração",
  },
  {
    valor:
      "COROA",

    nome:
      "Coroa",
  },
  {
    valor:
      "FRATURA",

    nome:
      "Fratura",
  },
  {
    valor:
      "DESGASTE",

    nome:
      "Desgaste",
  },
  {
    valor:
      "MANCHA",

    nome:
      "Mancha",
  },
  {
    valor:
      "TRATAMENTO_ENDODONTICO",

    nome:
      "Tratamento endodôntico",
  },
  {
    valor:
      "IMPLANTE",

    nome:
      "Implante",
  },
  {
    valor:
      "PROTESE",

    nome:
      "Prótese",
  },
  {
    valor:
      "EXTRACAO_INDICADA",

    nome:
      "Extração indicada",
  },
  {
    valor:
      "AUSENTE",

    nome:
      "Ausente",
  },
];

const statusTratamentos = [
  {
    valor:
      "NAO_INICIADO",

    nome:
      "Não iniciado",
  },
  {
    valor:
      "PLANEJADO",

    nome:
      "Planejado",
  },
  {
    valor:
      "EM_ANDAMENTO",

    nome:
      "Em andamento",
  },
  {
    valor:
      "CONCLUIDO",

    nome:
      "Concluído",
  },
  {
    valor:
      "CANCELADO",

    nome:
      "Cancelado",
  },
];

const nomesTipoDenticao:
  Record<
    TipoDenticaoOdontograma,
    string
  > = {
    PERMANENTE:
      "Permanente",

    DECIDUA:
      "Decídua",

    MISTA:
      "Mista",
  };

const nomesFaces:
  Record<
    FaceDentaria,
    string
  > = {
    VESTIBULAR:
      "Vestibular",

    LINGUAL:
      "Lingual",

    PALATINA:
      "Palatina",

    MESIAL:
      "Mesial",

    DISTAL:
      "Distal",

    OCLUSAL:
      "Oclusal",

    INCISAL:
      "Incisal",

    CERVICAL:
      "Cervical",

    RAIZ:
      "Raiz",
  };

function formularioDenteVazio():
  FormularioDente {
  return {
    condicaoGeral:
      "SAUDAVEL",

    ausente:
      false,

    diagnostico:
      "",

    tratamentoIndicado:
      "",

    tratamentoRealizado:
      "",

    statusTratamento:
      "NAO_INICIADO",

    observacoes:
      "",
  };
}

function formularioFaceVazio():
  FormularioFace {
  return {
    condicao:
      "SAUDAVEL",

    diagnostico:
      "",

    tratamentoIndicado:
      "",

    tratamentoRealizado:
      "",

    statusTratamento:
      "NAO_INICIADO",

    observacoes:
      "",
  };
}

function obterMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const mensagem =
      error.response
        ?.data
        ?.erro;

    if (
      typeof mensagem ===
      "string" &&
      mensagem.trim()
    ) {
      return mensagem;
    }
  }

  if (
    error instanceof
    Error
  ) {
    return error.message;
  }

  return "Não foi possível concluir a operação.";
}

function formatarData(
  data:
    | string
    | null
    | undefined,
) {
  if (!data) {
    return "Não informado";
  }

  const valor =
    new Date(
      data,
    );

  if (
    Number.isNaN(
      valor.getTime(),
    )
  ) {
    return data;
  }

  return valor.toLocaleDateString(
    "pt-BR",
    {
      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  );
}

function obterFacesPermitidas(
  dente: DenteOdontograma,
): FaceDentaria[] {
  const posicao =
    Number(
      dente.numero
        .slice(
          1,
        ),
    );

  const facesBase:
    FaceDentaria[] = [
      "VESTIBULAR",
      dente.arcada ===
      "SUPERIOR"
        ? "PALATINA"
        : "LINGUAL",
      "MESIAL",
      "DISTAL",
      "CERVICAL",
      "RAIZ",
    ];

  const anterior =
    posicao >=
      1 &&
    posicao <=
      3;

  if (anterior) {
    facesBase.splice(
      4,
      0,
      "INCISAL",
    );
  }
  else {
    facesBase.splice(
      4,
      0,
      "OCLUSAL",
    );
  }

  return facesBase;
}

const nomesStatusOdontograma = {
  RASCUNHO:
    "Rascunho",

  ATIVO:
    "Ativo",

  FINALIZADO:
    "Finalizado",

  ARQUIVADO:
    "Arquivado",
} as const;

function OdontologiaPaciente({
  pacienteId,
  pacienteNome,
}: OdontologiaPacienteProps) {
  const [
    prontuario,
    setProntuario,
  ] =
    useState<ProntuarioOdontologico | null>(
      null,
    );

  const [
    odontogramas,
    setOdontogramas,
  ] =
    useState<OdontogramaResumo[]>(
      [],
    );

  const [
    odontograma,
    setOdontograma,
  ] =
    useState<OdontogramaDetalhado | null>(
      null,
    );

  const [
    historico,
    setHistorico,
  ] =
    useState<HistoricoOdontograma[]>(
      [],
    );

  const [
    denteSelecionadoId,
    setDenteSelecionadoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    faceSelecionada,
    setFaceSelecionada,
  ] =
    useState<FaceDentaria | null>(
      null,
    );

  const [
    tipoDenticaoNovo,
    setTipoDenticaoNovo,
  ] =
    useState<TipoDenticaoOdontograma>(
      "PERMANENTE",
    );

  const [
    tituloNovo,
    setTituloNovo,
  ] =
    useState(
      "",
    );

  const [
    formularioDente,
    setFormularioDente,
  ] =
    useState<FormularioDente>(
      formularioDenteVazio(),
    );

  const [
    formularioFace,
    setFormularioFace,
  ] =
    useState<FormularioFace>(
      formularioFaceVazio(),
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    carregandoOdontograma,
    setCarregandoOdontograma,
  ] =
    useState(
      false,
    );

  const [
    processando,
    setProcessando,
  ] =
    useState(
      false,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );

  const denteSelecionado =
    useMemo(
      () =>
        odontograma
          ?.dentes
          .find(
            (
              dente,
            ) =>
              dente.id ===
              denteSelecionadoId,
          ) ??
        null,
      [
        odontograma,
        denteSelecionadoId,
      ],
    );

const odontogramaSomenteLeitura =
    odontograma?.status ===
      "FINALIZADO" ||
    odontograma?.status ===
      "ARQUIVADO";

  async function carregarOdontograma(
    odontogramaId: string,
    mostrarCarregamento = true,
  ) {
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregandoOdontograma(
          true,
        );
      }

      setErro(
        "",
      );

      const [
        detalhe,
        registrosHistorico,
      ] =
        await Promise.all([
          buscarOdontogramaPaciente(
            pacienteId,
            odontogramaId,
          ),

          listarHistoricoOdontograma(
            pacienteId,
            odontogramaId,
          ),
        ]);

      setOdontograma(
        detalhe,
      );

      setHistorico(
        registrosHistorico,
      );

      setDenteSelecionadoId(
        (
          atual,
        ) => {
          if (
            atual &&
            detalhe.dentes
              .some(
                (
                  dente,
                ) =>
                  dente.id ===
                  atual,
              )
          ) {
            return atual;
          }

          return null;
        },
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      if (
        mostrarCarregamento
      ) {
        setCarregandoOdontograma(
          false,
        );
      }
    }
  }

  async function carregarBase() {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const [
        prontuarioCarregado,
        odontogramasCarregados,
      ] =
        await Promise.all([
          obterProntuarioOdontologico(
            pacienteId,
          ),

          listarOdontogramasPaciente(
            pacienteId,
          ),
        ]);

      setProntuario(
        prontuarioCarregado,
      );

      setOdontogramas(
        odontogramasCarregados,
      );

      if (
        odontogramasCarregados
          .length >
        0
      ) {
        await carregarOdontograma(
          odontogramasCarregados[
            0
          ].id,
          false,
        );
      }
      else {
        setOdontograma(
          null,
        );

        setHistorico(
          [],
        );
      }
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void carregarBase();
    },
    [
      pacienteId,
    ],
  );

  useEffect(
    () => {
      if (
        !denteSelecionado
      ) {
        setFormularioDente(
          formularioDenteVazio(),
        );

        setFaceSelecionada(
          null,
        );

        setFormularioFace(
          formularioFaceVazio(),
        );

        return;
      }

      setFormularioDente({
        condicaoGeral:
          denteSelecionado
            .condicaoGeral,

        ausente:
          denteSelecionado
            .ausente,

        diagnostico:
          denteSelecionado
            .diagnostico ??
          "",

        tratamentoIndicado:
          denteSelecionado
            .tratamentoIndicado ??
          "",

        tratamentoRealizado:
          denteSelecionado
            .tratamentoRealizado ??
          "",

        statusTratamento:
          denteSelecionado
            .statusTratamento,

        observacoes:
          denteSelecionado
            .observacoes ??
          "",
      });

      setFaceSelecionada(
        null,
      );

      setFormularioFace(
        formularioFaceVazio(),
      );
    },
    [
      denteSelecionado,
    ],
  );

  async function criarProntuario() {
    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const novo =
        await criarProntuarioOdontologico(
          pacienteId,
        );

      setProntuario(
        novo,
      );

      setSucesso(
        "Prontuário odontológico criado.",
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  async function criarOdontograma(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const novo =
        await criarOdontogramaPaciente(
          pacienteId,
          {
            tipoDenticao:
              tipoDenticaoNovo,

            titulo:
              tituloNovo.trim() ||
              undefined,
          },
        );

      const lista =
        await listarOdontogramasPaciente(
          pacienteId,
        );

      setProntuario(
        (
          atual,
        ) =>
          atual ??
          null,
      );

      setOdontogramas(
        lista,
      );

      setOdontograma(
        novo,
      );

      setHistorico(
        novo.historicos ??
        [],
      );

      setDenteSelecionadoId(
        null,
      );

      setTituloNovo(
        "",
      );

      setSucesso(
        "Odontograma criado com sucesso.",
      );

      const prontuarioCarregado =
        await obterProntuarioOdontologico(
          pacienteId,
        );

      setProntuario(
        prontuarioCarregado,
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

async function alterarStatusOdontograma(
    status:
      | "FINALIZADO"
      | "ARQUIVADO",
  ) {
    if (
      !pacienteId ||
      !odontograma ||
      processando
    ) {
      return;
    }

    const finalizando =
      status ===
      "FINALIZADO";

    const confirmado =
      window.confirm(
        finalizando
          ? "Finalizar este odontograma? Depois da finalização, ele ficará somente para leitura."
          : "Arquivar este odontograma finalizado? O documento continuará preservado no histórico.",
      );

    if (!confirmado) {
      return;
    }

    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const atualizado =
        await atualizarOdontogramaPaciente(
          pacienteId,
          odontograma.id,
          {
            status,
          },
        );

      const lista =
        await listarOdontogramasPaciente(
          pacienteId,
        );

      setOdontogramas(
        lista,
      );

      setOdontograma(
        atualizado,
      );

      setHistorico(
        atualizado.historicos ??
          [],
      );

      setSucesso(
        finalizando
          ? "Odontograma finalizado e bloqueado para alterações."
          : "Odontograma arquivado com sucesso.",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  async function criarNovaVersaoOdontograma() {
    if (
      !pacienteId ||
      !odontograma ||
      !odontogramaSomenteLeitura ||
      processando
    ) {
      return;
    }

    const confirmado =
      window.confirm(
        "Criar uma nova versão em branco com a mesma dentição? A versão atual continuará preservada.",
      );

    if (!confirmado) {
      return;
    }

    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const novo =
        await criarOdontogramaPaciente(
          pacienteId,
          {
            tipoDenticao:
              odontograma.tipoDenticao,

            titulo:
              "Continuidade do odontograma " +
              odontograma.versao,
          },
        );

      const lista =
        await listarOdontogramasPaciente(
          pacienteId,
        );

      setOdontogramas(
        lista,
      );

      setOdontograma(
        novo,
      );

      setHistorico(
        novo.historicos ??
          [],
      );

      setDenteSelecionadoId(
        null,
      );

      setFaceSelecionada(
        null,
      );

      setSucesso(
        "Nova versão " +
          novo.versao +
          " criada com sucesso.",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  async function salvarDente(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (odontogramaSomenteLeitura) {
      setErro(
        "Este odontograma está finalizado ou arquivado e não permite alterações.",
      );

      return;
    }

    if (
      !odontograma ||
      !denteSelecionado
    ) {
      return;
    }

    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      await atualizarDentePaciente(
        pacienteId,
        odontograma.id,
        denteSelecionado.id,
        formularioDente,
      );

      await carregarOdontograma(
        odontograma.id,
        false,
      );

      setSucesso(
        `Dente ${denteSelecionado.numero} atualizado.`,
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  function selecionarFace(
    face:
      FaceDentaria,
  ) {
    setFaceSelecionada(
      face,
    );

    const existente =
      denteSelecionado
        ?.faces
        .find(
          (
            item,
          ) =>
            item.face ===
            face,
        );

    if (
      !existente
    ) {
      setFormularioFace(
        formularioFaceVazio(),
      );

      return;
    }

    setFormularioFace({
      condicao:
        existente.condicao,

      diagnostico:
        existente
          .diagnostico ??
        "",

      tratamentoIndicado:
        existente
          .tratamentoIndicado ??
        "",

      tratamentoRealizado:
        existente
          .tratamentoRealizado ??
        "",

      statusTratamento:
        existente
          .statusTratamento,

      observacoes:
        existente
          .observacoes ??
        "",
    });
  }

  async function salvarFace(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (odontogramaSomenteLeitura) {
      setErro(
        "Este odontograma está finalizado ou arquivado e não permite alterações.",
      );

      return;
    }

    if (
      !odontograma ||
      !denteSelecionado ||
      !faceSelecionada
    ) {
      return;
    }

    try {
      setProcessando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      await salvarFacePaciente(
        pacienteId,
        odontograma.id,
        denteSelecionado.id,
        faceSelecionada,
        formularioFace,
      );

      await carregarOdontograma(
        odontograma.id,
        false,
      );

      setSucesso(
        `Face ${
          nomesFaces[
            faceSelecionada
          ]
        } atualizada.`,
      );
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setProcessando(
        false,
      );
    }
  }

  if (
    carregando
  ) {
    return (
      <section className="odontologia-paciente odontologia-paciente--carregando">
        <div className="odontologia-carregamento" />

        <strong>
          Carregando prontuário odontológico...
        </strong>
      </section>
    );
  }

  return (
    <section className="odontologia-paciente">
      <header className="odontologia-cabecalho">
        <div>
          <span className="odontologia-sobretitulo">
            Ambiente odontológico
          </span>

          <h2>
            Prontuário e odontograma
          </h2>

          <p>
            Avaliação dentária de{" "}
            <strong>
              {pacienteNome ||
                "paciente"}
            </strong>
            , com histórico clínico e tratamentos.
          </p>
        </div>

        <div className="odontologia-cabecalho-status">
          <span
            className={
              prontuario
                ? "ativo"
                : "pendente"
            }
          />

          <div>
            <small>
              Prontuário
            </small>

            <strong>
              {prontuario
                ? "Ativo"
                : "Ainda não criado"}
            </strong>
          </div>
        </div>
      </header>

      {erro && (
        <div className="odontologia-alerta odontologia-alerta--erro">
          {erro}
        </div>
      )}

      {sucesso && (
        <div className="odontologia-alerta odontologia-alerta--sucesso">
          {sucesso}
        </div>
      )}

      {!prontuario ? (
        <section className="odontologia-vazio">
          <div className="odontologia-vazio-icone">
            +
          </div>

          <h3>
            Iniciar prontuário odontológico
          </h3>

          <p>
            O prontuário será vinculado ao paciente e ficará
            disponível somente no ambiente de Odontologia.
          </p>

          <button
            type="button"
            onClick={
              () =>
                void criarProntuario()
            }
            disabled={
              processando
            }
          >
            {processando
              ? "Criando..."
              : "Criar prontuário"}
          </button>
        </section>
      ) : (
        <>
          <section className="odontologia-resumo">
            <article>
              <span>
                Prontuário
              </span>

              <strong>
                {prontuario.status ===
                "ATIVO"
                  ? "Ativo"
                  : "Arquivado"}
              </strong>

              <small>
                Aberto em{" "}
                {formatarData(
                  prontuario.dataAbertura,
                )}
              </small>
            </article>

            <article>
              <span>
                Odontogramas
              </span>

              <strong>
                {odontogramas.length}
              </strong>

              <small>
                Versões clínicas registradas
              </small>
            </article>

            <article>
              <span>
                Odontograma atual
              </span>

              <strong>
                {odontograma
                  ? `Versão ${odontograma.versao}`
                  : "Não criado"}
              </strong>

              <small>
                {odontograma
                  ? nomesTipoDenticao[
                      odontograma
                        .tipoDenticao
                    ]
                  : "Selecione ou crie uma versão"}
              </small>
            </article>

            <article>
              <span>
                Histórico
              </span>

              <strong>
                {historico.length}
              </strong>

              <small>
                Alterações carregadas
              </small>
            </article>
          </section>

          <section className="odontologia-controles">
            <div className="odontologia-seletor">
              <label htmlFor="odontograma-atual">
                Odontograma selecionado
              </label>

              <select
                id="odontograma-atual"
                value={
                  odontograma
                    ?.id ??
                  ""
                }
                onChange={
                  (
                    event,
                  ) => {
                    const id =
                      event.target
                        .value;

                    if (id) {
                      void carregarOdontograma(
                        id,
                      );
                    }
                  }
                }
                disabled={
                  carregandoOdontograma ||
                  odontogramas.length ===
                    0
                }
              >
                {odontogramas.length ===
                  0 && (
                  <option value="">
                    Nenhum odontograma
                  </option>
                )}

                {odontogramas.map(
                  (
                    item,
                  ) => (
                    <option
                      key={item.id}
                      value={item.id}
                    >
                      Versão {item.versao} —{" "}
                      {
                        nomesTipoDenticao[
                          item.tipoDenticao
                        ]
                      }
                    </option>
                  ),
                )}
              </select>
            </div>

            <form
              className="odontologia-novo"
              onSubmit={
                criarOdontograma
              }
            >
              <label>
                <span>
                  Dentição
                </span>

                <select
                  value={
                    tipoDenticaoNovo
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setTipoDenticaoNovo(
                        event.target
                          .value as
                          TipoDenticaoOdontograma,
                      )
                  }
                >
                  <option value="PERMANENTE">
                    Permanente — 32 dentes
                  </option>

                  <option value="DECIDUA">
                    Decídua — 20 dentes
                  </option>

                  <option value="MISTA">
                    Mista — 52 dentes
                  </option>
                </select>
              </label>

              <label>
                <span>
                  Título opcional
                </span>

                <input
                  type="text"
                  value={
                    tituloNovo
                  }
                  onChange={
                    (
                      event,
                    ) =>
                      setTituloNovo(
                        event.target
                          .value,
                      )
                  }
                  placeholder="Ex.: Avaliação inicial"
                />
              </label>

              <button
                type="submit"
                disabled={
                  processando
                }
              >
                {processando
                  ? "Criando..."
                  : "Novo odontograma"}
              </button>
            </form>
          </section>

          {carregandoOdontograma ? (
            <section className="odontologia-vazio">
              <div className="odontologia-carregamento" />

              <p>
                Carregando odontograma...
              </p>
            </section>
          ) : odontograma ? (
            <>
              <section className="odontologia-documento">
                <header>
                  <div>
                    <span>
                      {odontograma.titulo ||
                        `Odontograma ${odontograma.versao}`}
                    </span>

                    <strong>
                      {
                        nomesTipoDenticao[
                          odontograma.tipoDenticao
                        ]
                      }
                    </strong>
                  </div>

                  <div>
                    <span>
                      Avaliação
                    </span>

                    <strong>
                      {formatarData(
                        odontograma.dataAvaliacao,
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Dentes
                    </span>

                    <strong>
                      {odontograma.dentes.length}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Status
                    </span>

                    <strong>
                      {nomesStatusOdontograma[odontograma.status]}
                    </strong>
                  </div>
                </header>

{odontogramaSomenteLeitura && (
                  <div
                    className="odontologia-aviso-leitura"
                    role="status"
                  >
                    <strong>
                      Odontograma somente para leitura
                    </strong>

                    <span>
                      Este registro clínico está preservado. Crie uma nova versão para continuar as alterações.
                    </span>
                  </div>
                )}

                <div className="odontologia-acoes-documento">
                  {(
                    odontograma.status ===
                      "RASCUNHO" ||
                    odontograma.status ===
                      "ATIVO"
                  ) && (
                    <button
                      type="button"
                      className="odontologia-acao-documento odontologia-acao-documento--finalizar"
                      disabled={processando}
                      onClick={() =>
                        void alterarStatusOdontograma(
                          "FINALIZADO",
                        )
                      }
                    >
                      {processando
                        ? "Processando..."
                        : "Finalizar odontograma"}
                    </button>
                  )}

                  {odontograma.status ===
                    "FINALIZADO" && (
                    <button
                      type="button"
                      className="odontologia-acao-documento odontologia-acao-documento--arquivar"
                      disabled={processando}
                      onClick={() =>
                        void alterarStatusOdontograma(
                          "ARQUIVADO",
                        )
                      }
                    >
                      {processando
                        ? "Processando..."
                        : "Arquivar odontograma"}
                    </button>
                  )}

                  {odontogramaSomenteLeitura && (
                    <button
                      type="button"
                      className="odontologia-acao-documento odontologia-acao-documento--nova-versao"
                      disabled={processando}
                      onClick={() =>
                        void criarNovaVersaoOdontograma()
                      }
                    >
                      {processando
                        ? "Criando..."
                        : "Criar nova versão"}
                    </button>
                  )}
                </div>

<OdontogramaAnatomico
                  odontograma={odontograma}
                  denteSelecionadoId={
                    denteSelecionadoId
                  }
                  onSelecionarDente={
                    setDenteSelecionadoId
                  }
                />
              </section>

              <div className="odontologia-grade-clinica">
                <section className="odontologia-editor">
                  {!denteSelecionado ? (
                    <div className="odontologia-editor-vazio">
                      <span>
                        Selecione um dente
                      </span>

                      <p>
                        Clique em um dente no odontograma para
                        registrar condição, diagnóstico e tratamento.
                      </p>
                    </div>
                  ) : (
                    <>
                      <header className="odontologia-editor-cabecalho">
                        <div>
                          <span>
                            Dente selecionado
                          </span>

                          <h3>
                            {denteSelecionado.numero}
                          </h3>
                        </div>

                        <div>
                          <strong>
                            {denteSelecionado.nome}
                          </strong>

                          <small>
                            {denteSelecionado.arcada ===
                            "SUPERIOR"
                              ? "Arcada superior"
                              : "Arcada inferior"}
                            {" • "}
                            {denteSelecionado.lado ===
                            "DIREITO"
                              ? "Lado direito"
                              : "Lado esquerdo"}
                          </small>
                        </div>
                      </header>

                      <form
                        className={[
                          "odontologia-formulario",
                          odontogramaSomenteLeitura
                            ? "odontologia-formulario--bloqueado"
                            : "",
                        ]
                          .filter(
                            Boolean,
                          )
                          .join(
                            " ",
                          )}
                        onSubmit={
                          salvarDente
                        }
                      >
                        <div className="odontologia-form-grid">
                          <label>
                            <span>
                              Condição geral
                            </span>

                            <select
                              value={
                                formularioDente
                                  .condicaoGeral
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      condicaoGeral:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                            >
                              {condicoesDentarias.map(
                                (
                                  item,
                                ) => (
                                  <option
                                    key={item.valor}
                                    value={item.valor}
                                  >
                                    {item.nome}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>

                          <label>
                            <span>
                              Status do tratamento
                            </span>

                            <select
                              value={
                                formularioDente
                                  .statusTratamento
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      statusTratamento:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                            >
                              {statusTratamentos.map(
                                (
                                  item,
                                ) => (
                                  <option
                                    key={item.valor}
                                    value={item.valor}
                                  >
                                    {item.nome}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>

                          <label className="odontologia-check">
                            <input
                              type="checkbox"
                              checked={
                                formularioDente
                                  .ausente
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      ausente:
                                        event
                                          .target
                                          .checked,
                                    }),
                                  )
                              }
                            />

                            <span>
                              Marcar dente como ausente
                            </span>
                          </label>

                          <label className="odontologia-campo-largo">
                            <span>
                              Diagnóstico
                            </span>

                            <textarea
                              value={
                                formularioDente
                                  .diagnostico
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      diagnostico:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                              rows={3}
                            />
                          </label>

                          <label className="odontologia-campo-largo">
                            <span>
                              Tratamento indicado
                            </span>

                            <textarea
                              value={
                                formularioDente
                                  .tratamentoIndicado
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      tratamentoIndicado:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                              rows={3}
                            />
                          </label>

                          <label className="odontologia-campo-largo">
                            <span>
                              Tratamento realizado
                            </span>

                            <textarea
                              value={
                                formularioDente
                                  .tratamentoRealizado
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      tratamentoRealizado:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                              rows={3}
                            />
                          </label>

                          <label className="odontologia-campo-largo">
                            <span>
                              Observações
                            </span>

                            <textarea
                              value={
                                formularioDente
                                  .observacoes
                              }
                              onChange={
                                (
                                  event,
                                ) =>
                                  setFormularioDente(
                                    (
                                      atual,
                                    ) => ({
                                      ...atual,

                                      observacoes:
                                        event
                                          .target
                                          .value,
                                    }),
                                  )
                              }
                              rows={3}
                            />
                          </label>
                        </div>

                        <footer>
                          <button
                            type="submit"
                            disabled={
                              processando
                            }
                          >
                            {processando
                              ? "Salvando..."
                              : "Salvar dente"}
                          </button>
                        </footer>
                      </form>

                      <section className="odontologia-faces">
                        <header>
                          <div>
                            <span>
                              Faces dentárias
                            </span>

                            <strong>
                              Selecione uma face
                            </strong>
                          </div>

                          <small>
                            {
                              denteSelecionado
                                .faces
                                .length
                            }{" "}
                            face(s) registrada(s)
                          </small>
                        </header>

                        <div className="odontologia-faces-botoes">
                          {obterFacesPermitidas(
                            denteSelecionado,
                          ).map(
                            (
                              face,
                            ) => {
                              const existente =
                                denteSelecionado
                                  .faces
                                  .find(
                                    (
                                      item,
                                    ) =>
                                      item.face ===
                                      face,
                                  );

                              return (
                                <button
                                  type="button"
                                  key={face}
                                  className={[
                                    faceSelecionada ===
                                    face
                                      ? "selecionada"
                                      : "",
                                    existente
                                      ? "preenchida"
                                      : "",
                                  ]
                                    .filter(
                                      Boolean,
                                    )
                                    .join(
                                      " ",
                                    )}
                                  onClick={
                                    () =>
                                      selecionarFace(
                                        face,
                                      )
                                  }
                                >
                                  <span>
                                    {
                                      nomesFaces[
                                        face
                                      ]
                                    }
                                  </span>

                                  <small>
                                    {existente
                                      ? existente
                                          .condicao
                                          .replaceAll(
                                            "_",
                                            " ",
                                          )
                                      : "Sem registro"}
                                  </small>
                                </button>
                              );
                            },
                          )}
                        </div>

                        {faceSelecionada && (
                          <form
                            className={[
                              "odontologia-formulario",
                              "odontologia-formulario-face",
                              odontogramaSomenteLeitura
                                ? "odontologia-formulario--bloqueado"
                                : "",
                            ]
                              .filter(
                                Boolean,
                              )
                              .join(
                                " ",
                              )}
                            onSubmit={
                              salvarFace
                            }
                          >
                            <h4>
                              Face{" "}
                              {
                                nomesFaces[
                                  faceSelecionada
                                ]
                              }
                            </h4>

                            <div className="odontologia-form-grid">
                              <label>
                                <span>
                                  Condição
                                </span>

                                <select
                                  value={
                                    formularioFace
                                      .condicao
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          condicao:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                >
                                  {condicoesDentarias.map(
                                    (
                                      item,
                                    ) => (
                                      <option
                                        key={item.valor}
                                        value={item.valor}
                                      >
                                        {item.nome}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>

                              <label>
                                <span>
                                  Status do tratamento
                                </span>

                                <select
                                  value={
                                    formularioFace
                                      .statusTratamento
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          statusTratamento:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                >
                                  {statusTratamentos.map(
                                    (
                                      item,
                                    ) => (
                                      <option
                                        key={item.valor}
                                        value={item.valor}
                                      >
                                        {item.nome}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>

                              <label className="odontologia-campo-largo">
                                <span>
                                  Diagnóstico
                                </span>

                                <textarea
                                  value={
                                    formularioFace
                                      .diagnostico
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          diagnostico:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                  rows={2}
                                />
                              </label>

                              <label className="odontologia-campo-largo">
                                <span>
                                  Tratamento indicado
                                </span>

                                <textarea
                                  value={
                                    formularioFace
                                      .tratamentoIndicado
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          tratamentoIndicado:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                  rows={2}
                                />
                              </label>

                              <label className="odontologia-campo-largo">
                                <span>
                                  Tratamento realizado
                                </span>

                                <textarea
                                  value={
                                    formularioFace
                                      .tratamentoRealizado
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          tratamentoRealizado:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                  rows={2}
                                />
                              </label>

                              <label className="odontologia-campo-largo">
                                <span>
                                  Observações
                                </span>

                                <textarea
                                  value={
                                    formularioFace
                                      .observacoes
                                  }
                                  onChange={
                                    (
                                      event,
                                    ) =>
                                      setFormularioFace(
                                        (
                                          atual,
                                        ) => ({
                                          ...atual,

                                          observacoes:
                                            event
                                              .target
                                              .value,
                                        }),
                                      )
                                  }
                                  rows={2}
                                />
                              </label>
                            </div>

                            <footer>
                              <button
                                type="submit"
                                disabled={
                                  processando
                                }
                              >
                                {processando
                                  ? "Salvando..."
                                  : "Salvar face"}
                              </button>
                            </footer>
                          </form>
                        )}
                      </section>
                    </>
                  )}
                </section>

                <aside className="odontologia-historico">
                  <header>
                    <div>
                      <span>
                        Linha do tempo
                      </span>

                      <h3>
                        Histórico do odontograma
                      </h3>
                    </div>

                    <strong>
                      {historico.length}
                    </strong>
                  </header>

                  {historico.length ===
                  0 ? (
                    <div className="odontologia-historico-vazio">
                      Nenhuma alteração registrada.
                    </div>
                  ) : (
                    <div className="odontologia-historico-lista">
                      {historico.map(
                        (
                          item,
                        ) => (
                          <article
                            key={item.id}
                          >
                            <span className="odontologia-historico-marcador" />

                            <div>
                              <header>
                                <strong>
                                  {item.entidade}
                                </strong>

                                <small>
                                  {formatarData(
                                    item.createdAt,
                                  )}
                                </small>
                              </header>

                              <p>
                                {item.tipoAlteracao}
                                {item.dente
                                  ? ` — Dente ${item.dente.numero}`
                                  : ""}
                                {item.face
                                  ? ` — ${
                                      nomesFaces[
                                        item.face
                                          .face
                                      ]
                                    }`
                                  : ""}
                              </p>

                              <footer>
                                {item.usuarioNome ||
                                  item.usuario?.nome ||
                                  "Sistema"}
                              </footer>
                            </div>
                          </article>
                        ),
                      )}
                    </div>
                  )}
                </aside>
              </div>
            </>
          ) : (
            <section className="odontologia-vazio">
              <h3>
                Nenhum odontograma criado
              </h3>

              <p>
                Escolha o tipo de dentição acima para criar a
                primeira avaliação odontológica.
              </p>
            </section>
          )}
        </>
      )}
    </section>
  );
}

export default OdontologiaPaciente;