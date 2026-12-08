import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FiChevronLeft,
  FiMoreHorizontal,
  FiMic,
  FiSquare,
  FiSend,
  FiTrash2,
} from "react-icons/fi";

import {
  useLocation,
} from "react-router-dom";

import {
  useAuth,
} from "../../contexts/AuthContext";

import api from "../../services/api";

import {
  NOME_SISTEMA_GENERICO,
  nomeClinicaExibicao,
} from "../../services/tenant-contexto";

import "./assistente-marcella-erp.css";

type Role =
  | "user"
  | "assistant";

interface Mensagem {
  id: string;
  role: Role;
  content: string;
  hora: string;
  inicial?: boolean;
  erro?: boolean;
}

interface RespostaIa {
  resposta: string;
  provider: string;
  modelo: string;
}

interface RespostaSecretariaMa {
  tratada: boolean;

  resposta?: string;

  acaoPendente?: {
    id: string;
    estado: string;
  } | null;
}


function criarId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()}`;
}

function horaAtual() {
  return new Date().toLocaleTimeString(
    "pt-BR",
    {
      hour: "2-digit",
      minute: "2-digit",
    },
  );
}

function primeiroNome(
  nome?: string,
) {
  const limpo =
    String(nome || "").trim();

  if (!limpo) {
    return "";
  }

  const primeiro =
    limpo.split(/\s+/)[0];

  return (
    primeiro.charAt(0).toUpperCase() +
    primeiro.slice(1).toLowerCase()
  );
}

function nomeArea(
  area: string,
) {
  return area === "ODONTOLOGIA"
    ? "Odontologia"
    : "Harmonização";
}

function limparMarkdown(
  texto: string,
) {
  return String(
    texto || "",
  )
    .replace(
      /\*\*(.*?)\*\*/g,
      "$1",
    )
    .replace(
      /__(.*?)__/g,
      "$1",
    )
    .replace(
      /`([^`]+)`/g,
      "$1",
    )
    .replace(
      /^#{1,6}\s+/gm,
      "",
    )
    .trim();
}

function removerSaudacaoInicial(
  texto: string,
  nome: string,
) {
  let resultado =
    limparMarkdown(texto);

  resultado =
    resultado.replace(
      /^(oi|olá|ola|bom dia|boa tarde|boa noite)[,!.\s:;-]*/i,
      "",
    );

  if (nome) {
    const nomeSeguro =
      nome.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&",
      );

    resultado =
      resultado.replace(
        new RegExp(
          `^${nomeSeguro}[!,.:\\s;-]*`,
          "i",
        ),
        "",
      );
  }

  return resultado.trim();
}

function respostaDaMa(
  texto: string,
  nome: string,
  primeiraResposta: boolean,
) {
  const limpo =
    removerSaudacaoInicial(
      texto,
      nome,
    );

  if (
    !primeiraResposta ||
    !nome
  ) {
    return limpo;
  }

  return (
    `Oi, ${nome}! ` +
    limpo
  ).trim();
}

function boasVindas(
  _nome: string,
  area: string,
  nomeClinica: string,
): Mensagem {
  return {
    id: criarId(),

    role: "assistant",

    hora: horaAtual(),

    inicial: true,

    content:
      `Estou por aqui para te ajudar no ambiente de ${nomeArea(
        area,
      )}. ` +
      `Pode me perguntar o que você precisa fazer ${
        nomeClinica === NOME_SISTEMA_GENERICO
          ? "no sistema"
          : `na ${nomeClinica}`
      }. ✨`,
  };
}

function extrairErro(
  erro: unknown,
) {
  if (
    typeof erro ===
      "object" &&
    erro !== null
  ) {
    const valor =
      erro as {
        code?: string;

        response?: {
          data?: {
            erro?: unknown;
          };
        };
      };

    if (
      valor.code ===
      "ECONNABORTED"
    ) {
      return "Estou demorando um pouquinho mais que o normal. Tente novamente.";
    }

    const mensagem =
      valor.response
        ?.data?.erro;

    if (
      typeof mensagem === "string" &&
      mensagem.trim()
    ) {
      return mensagem;
    }
  }

  return "Não consegui responder agora. Tente novamente em instantes.";
}

function AvatarMa({
  pequeno = false,
}: {
  pequeno?: boolean;
}) {
  const [
    imagemFalhou,
    setImagemFalhou,
  ] =
    useState(false);

  return (
    <span
      className={
        pequeno
          ? "ma-avatar ma-avatar--pequeno"
          : "ma-avatar"
      }
    >
      {!imagemFalhou ? (
        <img
          src="/ma-avatar.webp"
          alt="Ma"
          draggable={false}
          onError={() =>
            setImagemFalhou(
              true,
            )
          }
        />
      ) : (
        <span
          className="ma-avatar__fallback"
          aria-label="Ma"
        >
          Ma
        </span>
      )}

      <i
        className="ma-avatar__online"
        aria-hidden="true"
      />
    </span>
  );
}


/*
 * MARCELLA_DEMO_MA_DRAG_V2
 * Posicao persistente e arrastavel da Ma.
 */
const CHAVE_POSICAO_MA =
  "marcellaerp.ma.posicao.v2";

interface PosicaoMa {
  x: number;
  y: number;
}

function tamanhoLauncherMa() {
  if (
    typeof window ===
    "undefined"
  ) {
    return 64;
  }

  return window.innerWidth <= 768
    ? 58
    : 64;
}

function margemLauncherMa() {
  if (
    typeof window ===
    "undefined"
  ) {
    return 24;
  }

  return window.innerWidth <= 768
    ? 14
    : 24;
}

function limitarPosicaoMa(
  posicao: PosicaoMa,
): PosicaoMa {
  if (
    typeof window ===
    "undefined"
  ) {
    return posicao;
  }

  const tamanho =
    tamanhoLauncherMa();

  const margem =
    margemLauncherMa();

  const maxX =
    Math.max(
      margem,
      window.innerWidth -
        tamanho -
        margem,
    );

  const maxY =
    Math.max(
      margem,
      window.innerHeight -
        tamanho -
        margem,
    );

  return {
    x:
      Math.min(
        maxX,
        Math.max(
          margem,
          posicao.x,
        ),
      ),

    y:
      Math.min(
        maxY,
        Math.max(
          margem,
          posicao.y,
        ),
      ),
  };
}

function posicaoInicialMa():
  PosicaoMa {
  if (
    typeof window ===
    "undefined"
  ) {
    return {
      x: 24,
      y: 24,
    };
  }

  try {
    const salvo =
      window.localStorage.getItem(
        CHAVE_POSICAO_MA,
      );

    if (salvo) {
      const valor =
        JSON.parse(
          salvo,
        ) as Partial<PosicaoMa>;

      if (
        Number.isFinite(
          valor.x,
        ) &&
        Number.isFinite(
          valor.y,
        )
      ) {
        return limitarPosicaoMa({
          x:
            Number(
              valor.x,
            ),

          y:
            Number(
              valor.y,
            ),
        });
      }
    }
  }
  catch {
    // Usa a posicao padrao.
  }

  const tamanho =
    tamanhoLauncherMa();

  const margem =
    margemLauncherMa();

  return {
    x:
      window.innerWidth -
      tamanho -
      margem,

    y:
      window.innerHeight -
      tamanho -
      margem,
  };
}

function AssistenteMarcellaERP() {
  const location =
    useLocation();

  const {
    usuario,
    areaAtiva,
    contextoTenant,
  } =
    useAuth();

  const areaEfetiva =
    areaAtiva ||
    usuario?.areaInicialEfetiva ||
    "HARMONIZACAO";

  const nome =
    primeiroNome(
      usuario?.nome,
    );

  const [
    aberto,
    setAberto,
  ] =
    useState(false);

  const [
    posicaoMa,
    setPosicaoMa,
  ] =
    useState<PosicaoMa>(
      () =>
        posicaoInicialMa(),
    );

  const [
    arrastandoMa,
    setArrastandoMa,
  ] =
    useState(false);

  const posicaoMaRef =
    useRef<PosicaoMa>(
      posicaoMa,
    );

  const arrasteMaRef =
    useRef<{
      pointerId: number;
      inicioX: number;
      inicioY: number;
      origemX: number;
      origemY: number;
      moveu: boolean;
    } | null>(
      null,
    );

  const ignorarCliqueMaRef =
    useRef(false);


  const [
    entrada,
    setEntrada,
  ] =
    useState("");

  const [
    carregando,
    setCarregando,
  ] =
    useState(false);

  const [
    menuAberto,
    setMenuAberto,
  ] =
    useState(false);

  const [
    mensagens,
    setMensagens,
  ] =
    useState<Mensagem[]>(
      () => [
        boasVindas(
          nome,
          areaEfetiva,
          nomeClinicaExibicao(contextoTenant),
        ),
      ],
    );

  const contextoAnterior =
    useRef(
      `${areaEfetiva}:${nome}`,
    );

  const fimRef =
    useRef<HTMLDivElement | null>(
      null,
    );

  /*
   * Controla a saudacao da abertura atual.
   * O historico continua preservado.
   */
  const primeiraRespostaSessao =
    useRef(true);

  useEffect(
    () => {
      const contextoAtual =
        `${areaEfetiva}:${nome}`;

      if (
        contextoAnterior.current ===
        contextoAtual
      ) {
        return;
      }

      contextoAnterior.current =
        contextoAtual;

      setMensagens([
        boasVindas(
          nome,
          areaEfetiva,
          nomeClinicaExibicao(contextoTenant),
        ),
      ]);

      setEntrada("");

      primeiraRespostaSessao.current =
        true;
    },
    [
      areaEfetiva,
      nome,
    ],
  );

  useEffect(
    () => {
      if (!aberto) {
        return;
      }

      fimRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    },
    [
      aberto,
      mensagens,
      carregando,
    ],
  );


  const [
    gravandoVoz,
    setGravandoVoz,
  ] = useState(false);

  const [
    processandoVoz,
    setProcessandoVoz,
  ] = useState(false);

  const [
    segundosVoz,
    setSegundosVoz,
  ] = useState(0);

  const gravadorVozRef =
    useRef<MediaRecorder | null>(
      null,
    );

  const streamVozRef =
    useRef<MediaStream | null>(
      null,
    );

  const partesVozRef =
    useRef<Blob[]>([]);

  const timerVozRef =
    useRef<number | null>(
      null,
    );


  function formatarTempoVoz(
    total: number,
  ) {
    const minutos =
      Math.floor(total / 60);

    const segundos =
      total % 60;

    return (
      String(minutos)
        .padStart(2, "0") +
      ":" +
      String(segundos)
        .padStart(2, "0")
    );
  }


  function pararTimerVoz() {
    if (
      timerVozRef.current !==
      null
    ) {
      window.clearInterval(
        timerVozRef.current,
      );

      timerVozRef.current =
        null;
    }
  }


  function liberarMicrofoneVoz() {
    streamVozRef.current
      ?.getTracks()
      .forEach(
        (track) =>
          track.stop(),
      );

    streamVozRef.current =
      null;
  }


  function mensagemErroVoz(
    texto: string,
  ) {
    setMensagens(
      (atual) => [
        ...atual,
        {
          id:
            criarId(),

          role:
            "assistant",

          content:
            texto,

          hora:
            horaAtual(),

          erro:
            true,
        },
      ],
    );
  }


  function obterMimeVoz() {
    const tipos = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus",
    ];

    for (
      const tipo of tipos
    ) {
      if (
        MediaRecorder
          .isTypeSupported(
            tipo,
          )
      ) {
        return tipo;
      }
    }

    return "";
  }


  async function iniciarVoice() {
    if (
      gravandoVoz ||
      processandoVoz
    ) {
      return;
    }

    if (
      !true
    ) {
      mensagemErroVoz(
        "Abra um paciente para iniciar a gravação clínica.",
      );

      return;
    }

    if (
      !navigator.mediaDevices
        ?.getUserMedia ||
      typeof MediaRecorder ===
        "undefined"
    ) {
      mensagemErroVoz(
        "Este navegador não permite gravação de áudio.",
      );

      return;
    }

    try {
      partesVozRef.current =
        [];

      setSegundosVoz(0);

      const stream =
        await navigator
          .mediaDevices
          .getUserMedia({
            audio: {
              echoCancellation:
                true,

              noiseSuppression:
                true,

              autoGainControl:
                true,
            },
          });

      streamVozRef.current =
        stream;

      const mime =
        obterMimeVoz();

      const gravador =
        mime
          ? new MediaRecorder(
              stream,
              {
                mimeType:
                  mime,
              },
            )
          : new MediaRecorder(
              stream,
            );

      gravadorVozRef.current =
        gravador;

      gravador.ondataavailable =
        (evento) => {
          if (
            evento.data &&
            evento.data.size > 0
          ) {
            partesVozRef.current
              .push(
                evento.data,
              );
          }
        };

      gravador.onstop =
        async () => {
          pararTimerVoz();
          liberarMicrofoneVoz();

          setGravandoVoz(false);

          const audio =
            new Blob(
              partesVozRef.current,
              {
                type:
                  gravador.mimeType ||
                  mime ||
                  "application/octet-stream",
              },
            );

          partesVozRef.current =
            [];

          if (!audio.size) {
            mensagemErroVoz(
              "Nenhum áudio foi capturado.",
            );

            return;
          }

          if (
            audio.size >
            40 * 1024 * 1024
          ) {
            mensagemErroVoz(
              "A gravação ultrapassou o limite permitido.",
            );

            return;
          }

          try {
            setProcessandoVoz(true);

            const resposta =
              await api.post<{
                transcricao?: {
                  texto?: string;
                };
              }>(
                "/ma/voice/transcrever",

                audio,

                {
                  headers: {
                    "Content-Type":
                      audio.type ||
                      "application/octet-stream",
                  },

                  timeout:
                    910000,
                },
              );

            const texto =
              String(
                resposta.data
                  ?.transcricao
                  ?.texto ||
                "",
              ).trim();

            if (!texto) {
              mensagemErroVoz(
                "A Ma não identificou fala nessa gravação.",
              );

              return;
            }

            /*
             * Coloca a transcricao no proprio
             * campo de conversa.
             *
             * Nao envia automaticamente.
             */
            setEntrada(texto);

          } catch (
            error: any
          ) {
            const mensagem =
              error?.response
                ?.data
                ?.erro;

            mensagemErroVoz(
              typeof mensagem ===
                "string"
                ? mensagem
                : "Não foi possível transcrever a gravação.",
            );

          } finally {
            setProcessandoVoz(false);
          }
        };

      gravador.start(1000);

      setGravandoVoz(true);

      timerVozRef.current =
        window.setInterval(
          () => {
            setSegundosVoz(
              (atual) =>
                atual + 1,
            );
          },
          1000,
        );

    } catch (
      error: any
    ) {
      liberarMicrofoneVoz();

      setGravandoVoz(false);

      if (
        error?.name ===
        "NotAllowedError"
      ) {
        mensagemErroVoz(
          "Permita o acesso ao microfone para falar com a Ma.",
        );
      } else {
        mensagemErroVoz(
          "Não foi possível iniciar o microfone.",
        );
      }
    }
  }


  function finalizarVoice() {
    if (
      gravadorVozRef.current
        ?.state ===
      "recording"
    ) {
      gravadorVozRef.current
        .stop();
    }
  }



  /*
   * ==========================================================
   * MA - AGENDA REAL
   *
   * Perguntas de agenda nao passam pelo LLM.
   * A Ma consulta o proprio endpoint oficial do ERP.
   * ==========================================================
   */

  function normalizarTextoMa(
    valor: string,
  ) {
    return String(
      valor || "",
    )
      .normalize("NFD")
      .replace(
        /[\u0300-\u036f]/g,
        "",
      )
      .toLowerCase()
      .trim();
  }


  function intencaoAgendaMa(
    texto: string,
  ) {
    const normalizado =
      normalizarTextoMa(
        texto,
      );

    const falaDeAgenda =
      /\b(agenda|agendamentos?)\b/.test(
        normalizado,
      );

    const consulta =
      /\b(minha|meus|meu|tenho|quais|qual|ver|mostrar|mostra|consulte|consultar)\b/.test(
        normalizado,
      );

    return (
      falaDeAgenda &&
      consulta
    );
  }


  function inicioDoDia(
    data: Date,
  ) {
    const resultado =
      new Date(data);

    resultado.setHours(
      0,
      0,
      0,
      0,
    );

    return resultado;
  }


  function fimDoDia(
    data: Date,
  ) {
    const resultado =
      new Date(data);

    resultado.setHours(
      23,
      59,
      59,
      999,
    );

    return resultado;
  }


  function periodoAgendaMa(
    texto: string,
  ) {
    const normalizado =
      normalizarTextoMa(
        texto,
      );

    const agora =
      new Date();

    if (
      /\bamanha\b/.test(
        normalizado,
      )
    ) {
      const amanha =
        new Date(agora);

      amanha.setDate(
        amanha.getDate() + 1,
      );

      return {
        inicio:
          inicioDoDia(
            amanha,
          ),

        fim:
          fimDoDia(
            amanha,
          ),

        titulo:
          "amanhã",
      };
    }

    if (
      /\bhoje\b/.test(
        normalizado,
      )
    ) {
      return {
        inicio:
          inicioDoDia(
            agora,
          ),

        fim:
          fimDoDia(
            agora,
          ),

        titulo:
          "hoje",
      };
    }

    /*
     * Padrao: semana atual.
     * Segunda a domingo.
     */
    const dia =
      agora.getDay();

    const deslocamento =
      dia === 0
        ? -6
        : 1 - dia;

    const segunda =
      new Date(agora);

    segunda.setDate(
      agora.getDate() +
      deslocamento,
    );

    const domingo =
      new Date(segunda);

    domingo.setDate(
      segunda.getDate() + 6,
    );

    return {
      inicio:
        inicioDoDia(
          segunda,
        ),

      fim:
        fimDoDia(
          domingo,
        ),

      titulo:
        "esta semana",
    };
  }


  function nomeDiaMa(
    data: Date,
  ) {
    const nome =
      data.toLocaleDateString(
        "pt-BR",
        {
          weekday:
            "long",

          day:
            "2-digit",

          month:
            "2-digit",
        },
      );

    return (
      nome.charAt(0)
        .toUpperCase() +
      nome.slice(1)
    );
  }


  function horaMa(
    data: Date,
  ) {
    return data
      .toLocaleTimeString(
        "pt-BR",
        {
          hour:
            "2-digit",

          minute:
            "2-digit",
        },
      );
  }


  async function consultarAgendaRealMa(
    texto: string,
  ) {
    const periodo =
      periodoAgendaMa(
        texto,
      );

    const resposta =
      await api.get<any>(
        "/agenda",
        {
          params: {
            inicio:
              periodo.inicio
                .toISOString(),

            fim:
              periodo.fim
                .toISOString(),
          },

          timeout:
            20000,
        },
      );

    const dados =
      resposta.data;

    /*
     * Formato oficial atual esperado:
     * { agendamentos: [...], bloqueios: [...] }
     *
     * Os fallbacks abaixo deixam a Ma tolerante
     * a respostas antigas sem inventar dados.
     */
    const agendamentos =
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos

        : Array.isArray(
            dados?.itens,
          )
          ? dados.itens

          : Array.isArray(
              dados,
            )
            ? dados

            : [];

    const validos =
      agendamentos
        .filter(
          (item: any) => {
            const valor =
              item?.inicio ||
              item?.dataInicio ||
              item?.dataHora;

            if (!valor) {
              return false;
            }

            const data =
              new Date(valor);

            return (
              !Number.isNaN(
                data.getTime(),
              ) &&
              data >=
                periodo.inicio &&
              data <=
                periodo.fim
            );
          },
        )
        .sort(
          (
            a: any,
            b: any,
          ) => {
            const dataA =
              new Date(
                a?.inicio ||
                a?.dataInicio ||
                a?.dataHora,
              ).getTime();

            const dataB =
              new Date(
                b?.inicio ||
                b?.dataInicio ||
                b?.dataHora,
              ).getTime();

            return (
              dataA -
              dataB
            );
          },
        );

    if (
      validos.length === 0
    ) {
      return (
        `Você não tem agendamentos ` +
        `${periodo.titulo}.`
      );
    }

    const grupos =
      new Map<
        string,
        string[]
      >();

    for (
      const item of validos
    ) {
      const inicio =
        new Date(
          item?.inicio ||
          item?.dataInicio ||
          item?.dataHora,
        );

      const chave =
        nomeDiaMa(
          inicio,
        );

      const paciente =
        String(
          item?.paciente?.nome ||
          item?.pacienteNome ||
          item?.nomePaciente ||
          item?.titulo ||
          "Paciente",
        ).trim();

      const status =
        String(
          item?.status ||
          "",
        )
          .trim()
          .replace(
            /_/g,
            " ",
          );

      const procedimento =
        String(
          item?.procedimento ||
          item?.tipo ||
          "",
        ).trim();

      let linha =
        `${horaMa(inicio)} — ${paciente}`;

      if (procedimento) {
        linha +=
          ` — ${procedimento}`;
      }

      if (status) {
        linha +=
          ` (${status})`;
      }

      const atual =
        grupos.get(chave) ||
        [];

      atual.push(
        linha,
      );

      grupos.set(
        chave,
        atual,
      );
    }

    const partes: string[] =
      [];

    partes.push(
      `Sua agenda de ${periodo.titulo}:`,
    );

    for (
      const [
        dia,
        itens,
      ] of grupos
    ) {
      partes.push(
        "",
        dia,
      );

      for (
        const item of itens
      ) {
        partes.push(
          `• ${item}`,
        );
      }
    }

    partes.push(
      "",
      `${validos.length} agendamento${
        validos.length === 1
          ? ""
          : "s"
      } no total.`,
    );

    return partes.join(
      "\n",
    );
  }


  const [
    acaoPendenteMaId,
    setAcaoPendenteMaId,
  ] = useState<string | null>(
    null,
  );


  async function enviar() {
    const texto =
      entrada.trim();

    if (
      !texto ||
      carregando
    ) {
      return;
    }

    const primeiraResposta =
      primeiraRespostaSessao.current;

    const historico =
      mensagens
        .filter(
          (item) =>
            !item.inicial &&
            !item.erro,
        )
        .map(
          (item) => ({
            role:
              item.role,

            content:
              item.content,
          }),
        );

    setMensagens(
      (atual) => [
        ...atual,

        {
          id:
            criarId(),

          role:
            "user",

          content:
            texto,

          hora:
            horaAtual(),
        },
      ],
    );

    setEntrada("");
    setCarregando(true);

    try {

      /*
       * Primeiro a Ma tenta agir como secretaria.
       * Se nao reconhecer a intencao, continua
       * para o fluxo atual da IA de suporte.
       */
      try {
        const secretaria =
          await api.post<
            RespostaSecretariaMa
          >(
            "/ma/assistente/interpretar",

            {
              mensagem:
                texto,

              acaoPendenteId:
                acaoPendenteMaId,

              rota:
                location.pathname,

              historico,
            },

            {
              timeout:
                190000,
            },
          );

        if (
          secretaria.data
            ?.tratada
        ) {
          setAcaoPendenteMaId(
            secretaria.data
              .acaoPendente
              ?.id ||
            null,
          );

          primeiraRespostaSessao.current =
            false;

          setMensagens(
            (atual) => [
              ...atual,

              {
                id:
                  criarId(),

                role:
                  "assistant",

                content:
                  String(
                    secretaria.data
                      .resposta ||
                    "Solicitação processada.",
                  ),

                hora:
                  horaAtual(),
              },
            ],
          );

          return;
        }

      } catch (
        erroSecretaria
      ) {
        console.warn(
          "[MA_SECRETARIA]",
          erroSecretaria,
        );
      }

      /*
       * Consultas operacionais conhecidas
       * usam dados reais do ERP.
       */
      if (
        intencaoAgendaMa(
          texto,
        )
      ) {
        const respostaAgenda =
          await consultarAgendaRealMa(
            texto,
          );

        primeiraRespostaSessao.current =
          false;

        setMensagens(
          (atual) => [
            ...atual,

            {
              id:
                criarId(),

              role:
                "assistant",

              content:
                respostaAgenda,

              hora:
                horaAtual(),
            },
          ],
        );

        return;
      }

      const resposta =
        await api.post<
          RespostaIa
        >(
          "/ia-suporte/chat",

          {
            mensagem:
              texto,

            rota:
              location.pathname,

            historico,
          },

          {
            timeout:
              190000,
          },
        );

      const respostaTexto =
        String(
          resposta.data
            ?.resposta || "",
        ).trim();

      if (!respostaTexto) {
        throw new Error(
          "RESPOSTA_VAZIA",
        );
      }

      primeiraRespostaSessao.current =
        false;

      setMensagens(
        (atual) => [
          ...atual,

          {
            id:
              criarId(),

            role:
              "assistant",

            content:
              respostaDaMa(
                respostaTexto,
                nome,
                primeiraResposta,
              ),

            hora:
              horaAtual(),
          },
        ],
      );
    } catch (erro) {
      setMensagens(
        (atual) => [
          ...atual,

          {
            id:
              criarId(),

            role:
              "assistant",

            content:
              extrairErro(
                erro,
              ),

            hora:
              horaAtual(),

            erro:
              true,
          },
        ],
      );
    } finally {
      setCarregando(false);
    }
  }

  function limpar() {
    if (carregando) {
      return;
    }

    setMensagens([
      boasVindas(
        nome,
        areaEfetiva,
        nomeClinicaExibicao(contextoTenant),
      ),
    ]);

    setEntrada("");

    primeiraRespostaSessao.current =
      true;
    setMenuAberto(false);
  }

  function tecla(
    event:
      React.KeyboardEvent<
        HTMLTextAreaElement
      >,
  ) {
    if (
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();
      void enviar();
    }
  }


  function aplicarPosicaoMa(
    nova: PosicaoMa,
  ) {
    const limitada =
      limitarPosicaoMa(
        nova,
      );

    posicaoMaRef.current =
      limitada;

    setPosicaoMa(
      limitada,
    );
  }

  function salvarPosicaoMa() {
    try {
      window.localStorage.setItem(
        CHAVE_POSICAO_MA,
        JSON.stringify(
          posicaoMaRef.current,
        ),
      );
    }
    catch {
      // Mantem somente durante a sessao.
    }
  }

  useEffect(
    () => {
      function aoRedimensionar() {
        aplicarPosicaoMa(
          posicaoMaRef.current,
        );

        salvarPosicaoMa();
      }

      window.addEventListener(
        "resize",
        aoRedimensionar,
      );

      return () => {
        window.removeEventListener(
          "resize",
          aoRedimensionar,
        );
      };
    },
    [],
  );

  /*
   * MARCELLA_DEMO_MA_DRAG_CONTINUO_V3
   *
   * O pointerdown comeca no launcher,
   * mas pointermove/pointerup sao monitorados
   * pela janela inteira. Assim a Ma continua
   * seguindo o ponteiro mesmo quando o cursor
   * sai de cima da bolinha.
   */
  function iniciarArrasteMa(
    event:
      React.PointerEvent<
        HTMLButtonElement
      >,
  ) {
    if (
      event.pointerType ===
        "mouse" &&
      event.button !== 0
    ) {
      return;
    }

    event.preventDefault();

    arrasteMaRef.current = {
      pointerId:
        event.pointerId,

      inicioX:
        event.clientX,

      inicioY:
        event.clientY,

      origemX:
        posicaoMaRef
          .current.x,

      origemY:
        posicaoMaRef
          .current.y,

      moveu:
        false,
    };

    ignorarCliqueMaRef.current =
      false;

    setArrastandoMa(
      true,
    );
  }

  useEffect(
    () => {
      if (
        !arrastandoMa
      ) {
        return;
      }

      function moverGlobal(
        event:
          PointerEvent,
      ) {
        const estado =
          arrasteMaRef.current;

        if (
          !estado ||
          estado.pointerId !==
            event.pointerId
        ) {
          return;
        }

        const deltaX =
          event.clientX -
          estado.inicioX;

        const deltaY =
          event.clientY -
          estado.inicioY;

        if (
          !estado.moveu &&
          (
            Math.abs(
              deltaX,
            ) > 3 ||
            Math.abs(
              deltaY,
            ) > 3
          )
        ) {
          estado.moveu =
            true;

          ignorarCliqueMaRef.current =
            true;
        }

        if (
          !estado.moveu
        ) {
          return;
        }

        event.preventDefault();

        aplicarPosicaoMa({
          x:
            estado.origemX +
            deltaX,

          y:
            estado.origemY +
            deltaY,
        });
      }

      function finalizarGlobal(
        event:
          PointerEvent,
      ) {
        const estado =
          arrasteMaRef.current;

        if (
          !estado ||
          estado.pointerId !==
            event.pointerId
        ) {
          return;
        }

        if (
          estado.moveu
        ) {
          salvarPosicaoMa();
        }

        arrasteMaRef.current =
          null;

        setArrastandoMa(
          false,
        );
      }

      function cancelarGlobal(
        event:
          PointerEvent,
      ) {
        const estado =
          arrasteMaRef.current;

        if (
          !estado ||
          estado.pointerId !==
            event.pointerId
        ) {
          return;
        }

        arrasteMaRef.current =
          null;

        setArrastandoMa(
          false,
        );
      }

      function bloquearSelecao(
        event:
          Event,
      ) {
        event.preventDefault();
      }

      window.addEventListener(
        "pointermove",
        moverGlobal,
        {
          passive:
            false,
        },
      );

      window.addEventListener(
        "pointerup",
        finalizarGlobal,
      );

      window.addEventListener(
        "pointercancel",
        cancelarGlobal,
      );

      document.addEventListener(
        "selectstart",
        bloquearSelecao,
      );

      return () => {
        window.removeEventListener(
          "pointermove",
          moverGlobal,
        );

        window.removeEventListener(
          "pointerup",
          finalizarGlobal,
        );

        window.removeEventListener(
          "pointercancel",
          cancelarGlobal,
        );

        document.removeEventListener(
          "selectstart",
          bloquearSelecao,
        );
      };
    },
    [
      arrastandoMa,
    ],
  );

  function clicarMa() {
    if (
      ignorarCliqueMaRef.current
    ) {
      ignorarCliqueMaRef.current =
        false;

      return;
    }

    primeiraRespostaSessao.current =
      true;

    setAberto(
      true,
    );
  }

  const painelLargura =
    typeof window !==
      "undefined"
      ? Math.min(
          390,
          Math.max(
            280,
            window.innerWidth -
              48,
          ),
        )
      : 390;

  const painelAltura =
    typeof window !==
      "undefined"
      ? Math.min(
          620,
          Math.max(
            320,
            window.innerHeight -
              124,
          ),
        )
      : 620;

  const painelParaEsquerda =
    typeof window !==
      "undefined" &&
    posicaoMa.x +
      painelLargura >
      window.innerWidth -
        12;

  const painelParaCima =
    typeof window !==
      "undefined" &&
    posicaoMa.y +
      76 +
      painelAltura >
      window.innerHeight -
        12;

  return (
    <div
      className={
        `ma-chat ma-chat--arrastavel ${
          painelParaEsquerda
            ? "ma-chat--painel-esquerda"
            : "ma-chat--painel-direita"
        } ${
          painelParaCima
            ? "ma-chat--painel-acima"
            : "ma-chat--painel-abaixo"
        }`
      }
      style={{
        left:
          `${posicaoMa.x}px`,

        top:
          `${posicaoMa.y}px`,
      }}
    >
      {aberto && (
        <section className="ma-chat__painel">
          <header className="ma-chat__header">
            <button
              type="button"
              className="ma-chat__voltar"
              aria-label="Fechar conversa"
              onClick={() => {
                setAberto(false);
                setMenuAberto(false);
              }}
            >
              <FiChevronLeft />
            </button>

            <AvatarMa />

            <div className="ma-chat__identidade">
              <strong>
                Ma
              </strong>

              <span>
                IA do sistema
              </span>
            </div>

            <div className="ma-chat__menu-wrap">
              <button
                type="button"
                className="ma-chat__mais"
                aria-label="Mais opções"
                onClick={() =>
                  setMenuAberto(
                    (valor) =>
                      !valor,
                  )
                }
              >
                <FiMoreHorizontal />
              </button>

              {menuAberto && (
                <div className="ma-chat__menu">
                  <button
                    type="button"
                    onClick={
                      limpar
                    }
                    disabled={
                      carregando
                    }
                  >
                    <FiTrash2 />
                    Limpar conversa
                  </button>
                </div>
              )}
            </div>
          </header>

          <main className="ma-chat__conversa">
            {mensagens.map(
              (
                mensagem,
                indice,
              ) => (
                <div
                  key={
                    mensagem.id
                  }
                >
                  <div
                    className={
                      `ma-chat__linha ma-chat__linha--${mensagem.role}`
                    }
                  >
                    {mensagem.role ===
                      "assistant" && (
                      <AvatarMa
                        pequeno
                      />
                    )}

                    <div className="ma-chat__mensagem-wrap">
                      <div
                        className={
                          `ma-chat__balao ma-chat__balao--${mensagem.role}` +
                          (
                            mensagem.erro
                              ? " ma-chat__balao--erro"
                              : ""
                          )
                        }
                      >
                        {
                          mensagem.content
                        }
                      </div>

                      <div
                        className={
                          `ma-chat__hora ma-chat__hora--${mensagem.role}`
                        }
                      >
                        {
                          mensagem.hora
                        }

                        {mensagem.role ===
                          "user" && (
                          <span className="ma-chat__check">
                            ✓✓
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {indice === 0 && (
                    <div className="ma-chat__presenca">
                      <span>
                        ✨
                      </span>

                      <p>
                        Estou por aqui para te ajudar
                      </p>

                      <span>
                        ✦
                      </span>
                    </div>
                  )}
                </div>
              ),
            )}

            {carregando && (
              <div className="ma-chat__linha ma-chat__linha--assistant">
                <AvatarMa
                  pequeno
                />

                <div className="ma-chat__digitando">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}

            <div ref={fimRef} />
          </main>

          <footer className="ma-chat__footer">
            <div className="ma-chat__entrada">
              <span
                className="ma-chat__sparkle"
                aria-hidden="true"
              >
                ✦
              </span>

              <span
                className="ma-chat__separador"
                aria-hidden="true"
              />

              <textarea
                rows={1}
                maxLength={2000}
                value={entrada}
                placeholder="Digite sua mensagem..."
                disabled={carregando}
                onChange={(
                  event,
                ) =>
                  setEntrada(
                    event.target.value,
                  )
                }
                onKeyDown={tecla}
              />


              
          {
            true && (
              <button
                type="button"
                className={
                  gravandoVoz
                    ? "ma-chat__voz gravando"
                    : processandoVoz
                      ? "ma-chat__voz processando"
                      : "ma-chat__voz"
                }
                onClick={
                  gravandoVoz
                    ? finalizarVoice
                    : iniciarVoice
                }
                disabled={
                  processandoVoz ||
                  carregando
                }
                title={
                  gravandoVoz
                    ? "Finalizar gravação"
                    : "Falar com a Ma"
                }
                aria-label={
                  gravandoVoz
                    ? "Finalizar gravação"
                    : "Falar com a Ma"
                }
              >
                {
                  gravandoVoz
                    ? <FiSquare />
                    : <FiMic />
                }

                {
                  gravandoVoz && (
                    <span
                      className="ma-chat__voz-tempo"
                    >
                      {
                        formatarTempoVoz(
                          segundosVoz,
                        )
                      }
                    </span>
                  )
                }
              </button>
            )
          }

<button
                type="button"
                className="ma-chat__enviar"
                aria-label="Enviar"
                disabled={
                  carregando ||
                  !entrada.trim()
                }
                onClick={() =>
                  void enviar()
                }
              >
                <FiSend />
              </button>
            </div>
          </footer>
        </section>
      )}

      {!aberto && (
        <button
          type="button"
          className={
            arrastandoMa
              ? "ma-chat__launcher ma-chat__launcher--arrastando"
              : "ma-chat__launcher"
          }
          aria-label="Abrir ou mover Ma"
          title="Clique para abrir ou arraste para mover"
          onPointerDown={
            iniciarArrasteMa
          }
          onClick={
            clicarMa
          }
        >
          <AvatarMa />

          <span>
            Ma
          </span>
        </button>
      )}
    </div>
  );
}

export default AssistenteMarcellaERP;
