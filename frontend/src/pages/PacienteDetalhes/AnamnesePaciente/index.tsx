import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import axios from "axios";

import {
  confirmarInterno, escolherOpcaoInterna, pedirMotivoInterno } from "../../../utils/dialogo-interno";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  identidadeClinicaExibicao,
  nomeClinicaExibicao,
} from "../../../services/tenant-contexto";
import { montarRegistroProfissional } from "../../../utils/identidade-clinica";

import {
  assinarPdfNoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  verificarAssinadorWindows,
} from "../../../services/documentos-pacientes";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "../../../services/documentos-pacientes";

import {
  FiAlertCircle,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiEdit2,
  FiEye,
  FiFileText,
  FiLock,
  FiPenTool,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSlash,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import {
  atualizarAnamnesePaciente,
  baixarPdfAssinadoAnamnese,
  cancelarAnamnesePaciente,
  criarAnamnesePaciente,
  excluirRascunhoAnamnese,
  finalizarAnamnesePaciente,
  listarAnamnesesPaciente,
  registrarAssinaturaAnamneseWindows,
} from "../../../services/anamneses";

import type {
  Anamnese,
  AnamneseFormData,
  CampoBooleanoAnamnese,
  StatusAnamnese,
} from "../../../types/anamnese";

import type {
  Paciente,
} from "../../../types/paciente";

import {
  baixarBlobAnamnese,
  criarNomeArquivoAnamnese,
  gerarPdfAnamnese,
} from "./gerar-pdf-anamnese";

import "./anamnese-paciente.css";

interface AnamnesePacienteProps {
  paciente: Paciente;

  onAnamnesesAtualizadas?: (
    anamneses: Anamnese[],
  ) => void;
}

interface OpcaoBooleana {
  campo: CampoBooleanoAnamnese;
  nome: string;
}

const condicoesSaude: OpcaoBooleana[] = [
  {
    campo: "diabetes",
    nome: "Diabetes",
  },
  {
    campo: "hipertensao",
    nome: "Hipertensão",
  },
  {
    campo: "cardiopatias",
    nome: "Cardiopatias",
  },
  {
    campo: "gestante",
    nome: "Gestante",
  },
  {
    campo: "lactante",
    nome: "Lactante",
  },
  {
    campo: "alergias",
    nome: "Alergias",
  },
  {
    campo: "epilepsia",
    nome: "Epilepsia",
  },
  {
    campo: "autoimunes",
    nome: "Doenças autoimunes",
  },
  {
    campo: "herpes",
    nome: "Herpes",
  },
  {
    campo: "hiv",
    nome: "HIV",
  },
  {
    campo: "hepatite",
    nome: "Hepatite",
  },
  {
    campo: "cancer",
    nome: "Câncer",
  },
  {
    campo: "tabagismo",
    nome: "Tabagismo",
  },
  {
    campo: "consumoAlcool",
    nome: "Consumo de álcool",
  },
];

const regioesFaciais: OpcaoBooleana[] = [
  {
    campo: "frontal",
    nome: "Frontal",
  },
  {
    campo: "glabela",
    nome: "Glabela",
  },
  {
    campo: "olheiras",
    nome: "Olheiras",
  },
  {
    campo: "nariz",
    nome: "Nariz",
  },
  {
    campo: "malar",
    nome: "Malar",
  },
  {
    campo: "bigodeChines",
    nome: "Bigode chinês",
  },
  {
    campo: "mandibula",
    nome: "Mandíbula",
  },
  {
    campo: "queixo",
    nome: "Queixo",
  },
  {
    campo: "labios",
    nome: "Lábios",
  },
  {
    campo: "mento",
    nome: "Mento",
  },
  {
    campo: "pescoco",
    nome: "Pescoço",
  },
  {
    campo: "papada",
    nome: "Papada",
  },
  {
    campo: "pele",
    nome: "Pele",
  },
  {
    campo: "flacidez",
    nome: "Flacidez",
  },
  {
    campo: "assimetria",
    nome: "Assimetria",
  },
];

const nomesStatus: Record<
  StatusAnamnese,
  string
> = {
  RASCUNHO:
    "Rascunho",

  FINALIZADA:
    "Finalizada",

  ASSINADA:
    "Assinada",

  CANCELADA:
    "Cancelada",
};

function obterDataLocalAtual() {
  const agora =
    new Date();

  const horarioLocal =
    new Date(
      agora.getTime() -
        agora.getTimezoneOffset() *
          60 *
          1000,
    );

  return horarioLocal
    .toISOString()
    .slice(
      0,
      10,
    );
}

function criarFormularioVazio():
  AnamneseFormData {
  return {
    dataPreenchimento:
      obterDataLocalAtual(),

    diabetes:
      false,

    hipertensao:
      false,

    cardiopatias:
      false,

    gestante:
      false,

    lactante:
      false,

    alergias:
      false,

    epilepsia:
      false,

    autoimunes:
      false,

    herpes:
      false,

    hiv:
      false,

    hepatite:
      false,

    cancer:
      false,

    tabagismo:
      false,

    consumoAlcool:
      false,

    medicamentosUso:
      "",

    cirurgiasAnteriores:
      "",

    procedimentosEsteticos:
      "",

    alergiasDescricao:
      "",

    observacoes:
      "",

    frontal:
      false,

    glabela:
      false,

    olheiras:
      false,

    nariz:
      false,

    malar:
      false,

    bigodeChines:
      false,

    mandibula:
      false,

    queixo:
      false,

    labios:
      false,

    mento:
      false,

    pescoco:
      false,

    papada:
      false,

    pele:
      false,

    flacidez:
      false,

    assimetria:
      false,

    fototipo:
      "",

    classificacaoGlogau:
      "",
  };
}

function montarFormulario(
  anamnese: Anamnese,
): AnamneseFormData {
  return {
    dataPreenchimento:
      anamnese
        .dataPreenchimento
        .slice(
          0,
          10,
        ),

    diabetes:
      anamnese.diabetes,

    hipertensao:
      anamnese.hipertensao,

    cardiopatias:
      anamnese.cardiopatias,

    gestante:
      anamnese.gestante,

    lactante:
      anamnese.lactante,

    alergias:
      anamnese.alergias,

    epilepsia:
      anamnese.epilepsia,

    autoimunes:
      anamnese.autoimunes,

    herpes:
      anamnese.herpes,

    hiv:
      anamnese.hiv,

    hepatite:
      anamnese.hepatite,

    cancer:
      anamnese.cancer,

    tabagismo:
      anamnese.tabagismo,

    consumoAlcool:
      anamnese.consumoAlcool,

    medicamentosUso:
      anamnese
        .medicamentosUso ??
      "",

    cirurgiasAnteriores:
      anamnese
        .cirurgiasAnteriores ??
      "",

    procedimentosEsteticos:
      anamnese
        .procedimentosEsteticos ??
      "",

    alergiasDescricao:
      anamnese
        .alergiasDescricao ??
      "",

    observacoes:
      anamnese
        .observacoes ??
      "",

    frontal:
      anamnese.frontal,

    glabela:
      anamnese.glabela,

    olheiras:
      anamnese.olheiras,

    nariz:
      anamnese.nariz,

    malar:
      anamnese.malar,

    bigodeChines:
      anamnese.bigodeChines,

    mandibula:
      anamnese.mandibula,

    queixo:
      anamnese.queixo,

    labios:
      anamnese.labios,

    mento:
      anamnese.mento,

    pescoco:
      anamnese.pescoco,

    papada:
      anamnese.papada,

    pele:
      anamnese.pele,

    flacidez:
      anamnese.flacidez,

    assimetria:
      anamnese.assimetria,

    fototipo:
      anamnese
        .fototipo ??
      "",

    classificacaoGlogau:
      anamnese
        .classificacaoGlogau ??
      "",
  };
}

function formatarData(
  valor: string | null,
) {
  if (!valor) {
    return "Não informada";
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
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeZone:
        "UTC",
    },
  ).format(
    data,
  );
}

function formatarDataHora(
  valor: string | null,
) {
  if (!valor) {
    return "Não informada";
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
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  ).format(
    data,
  );
}

function extrairMensagemErro(
  error: unknown,
  mensagemPadrao: string,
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

  return mensagemPadrao;
}

function obterCondicoesMarcadas(
  anamnese: Anamnese,
) {
  return condicoesSaude
    .filter(
      (
        item,
      ) =>
        anamnese[
          item.campo
        ],
    )
    .map(
      (
        item,
      ) =>
        item.nome,
    );
}

function obterRegioesMarcadas(
  anamnese: Anamnese,
) {
  return regioesFaciais
    .filter(
      (
        item,
      ) =>
        anamnese[
          item.campo
        ],
    )
    .map(
      (
        item,
      ) =>
        item.nome,
    );
}

function AnamnesePaciente({
  paciente,
  onAnamnesesAtualizadas,
}: AnamnesePacienteProps) {
  /* INTEGRACAO_PDF_ASSINATURA_ANAMNESE_V1 */
  const {
    usuario,
    contextoTenant,
  } =
    useAuth();

  const podeAssinarDigitalmente =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "PROFISSIONAL";

  const [
    anamneses,
    setAnamneses,
  ] =
    useState<Anamnese[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<AnamneseFormData>(
      criarFormularioVazio(),
    );

  const [
    anamneseEmEdicao,
    setAnamneseEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    anamneseSelecionada,
    setAnamneseSelecionada,
  ] =
    useState<Anamnese | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    processandoId,
    setProcessandoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    processandoPdfId,
    setProcessandoPdfId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (erro || mensagem) {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [erro, mensagem]);

  function formularioPreenchido() {
    return Object.entries(formulario).some(([campo, valor]) =>
      campo !== "dataPreenchimento"
      && (valor === true || (typeof valor === "string" && valor.trim())));
  }

  function limparAvisos() {
    setMensagem(
      "",
    );

    setErro(
      "",
    );
  }

  // Varredura 9: lista/contador atualizam na hora com o registro
  // devolvido pela ação (antes dependiam só da recarga seguinte —
  // se ela atrasava/falhava, ou uma carga antiga resolvia depois,
  // a tela ficava com a lista velha). A recarga continua e
  // reconcilia; a sequência impede resposta antiga de sobrescrever.
  const sequenciaCargaRef = useRef(0);

  function aplicarAnamneseLocal(item: Anamnese) {
    atualizarLista([
      item,
      ...anamneses.filter((atual) => atual.id !== item.id),
    ]);
  }

  function atualizarLista(
    itens: Anamnese[],
  ) {
    setAnamneses(
      itens,
    );

    onAnamnesesAtualizadas?.(
      itens,
    );

    setAnamneseSelecionada(
      (
        selecionadaAtual,
      ) => {
        if (
          !selecionadaAtual
        ) {
          return null;
        }

        return (
          itens.find(
            (
              item,
            ) =>
              item.id ===
              selecionadaAtual.id,
          ) ??
          null
        );
      },
    );
  }

  async function carregarAnamneses(
    mostrarCarregamento =
      true,
  ) {
    const sequencia = ++sequenciaCargaRef.current;
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregando(
          true,
        );
      }

      setErro(
        "",
      );

      const itens =
        await listarAnamnesesPaciente(
          paciente.id,
        );

      if (sequencia !== sequenciaCargaRef.current) return;
      atualizarLista(
        itens,
      );
    }
    catch (error) {
      if (sequencia !== sequenciaCargaRef.current) return;
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível carregar as anamneses.",
        ),
      );
    }
    finally {
      if (
        mostrarCarregamento &&
        sequencia === sequenciaCargaRef.current
      ) {
        setCarregando(
          false,
        );
      }
    }
  }

  useEffect(
    () => {
      setFormulario(
        criarFormularioVazio(),
      );

      setAnamneseEmEdicao(
        null,
      );

      setAnamneseSelecionada(
        null,
      );

      void carregarAnamneses();
    },
    [
      paciente.id,
    ],
  );

  function alterarTexto(
    campo: keyof AnamneseFormData,
    valor: string,
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function alterarBooleano(
    campo: CampoBooleanoAnamnese,
    valor: boolean,
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function limparFormulario() {
    setFormulario(
      criarFormularioVazio(),
    );

    setAnamneseEmEdicao(
      null,
    );

    limparAvisos();
  }

  async function salvarAnamnese(
    event: FormEvent,
  ) {
    event.preventDefault();
    try {
      setSalvando(true);
      limparAvisos();
      const salva = anamneseEmEdicao
        ? await atualizarAnamnesePaciente(anamneseEmEdicao, formulario)
        : await criarAnamnesePaciente(paciente.id, formulario);
      // Mantém os dados na tela (antes o formulário era limpo após
      // salvar e parecia que tudo tinha sido perdido): o rascunho
      // salvo continua em edição, pronto para finalizar.
      aplicarAnamneseLocal(salva);
      setAnamneseEmEdicao(salva.id);
      setFormulario(montarFormulario(salva));
      setMensagem(
        "Anamnese salva como rascunho. Os dados foram mantidos na tela; use Finalizar anamnese para concluir.",
      );
      await carregarAnamneses(false);
    } catch (error) {
      console.error(error);
      setErro(
        extrairMensagemErro(error, "Não foi possível salvar a anamnese."),
      );
    } finally {
      setSalvando(false);
    }
  }

  async function finalizarFormularioAtual() {
    if (!formularioPreenchido()) {
      setMensagem("");
      setErro(
        "Não foi possível finalizar: falta preencher pelo menos um campo clínico (texto ou marcação) da anamnese.",
      );
      return;
    }
    const confirmou = await confirmarInterno({
      titulo: "Finalizar esta anamnese?",
      texto:
        "Os dados atuais da tela serão salvos, mantidos no registro e o conteúdo ficará bloqueado para edição.",
      confirmar: "Finalizar anamnese",
    });
    if (!confirmou) {
      setErro("");
      setMensagem("Finalização cancelada; a anamnese continua em rascunho.");
      return;
    }
    try {
      setSalvando(true);
      limparAvisos();
      const rascunho = anamneseEmEdicao
        ? { id: anamneseEmEdicao }
        : await criarAnamnesePaciente(paciente.id, formulario);
      const finalizada = await finalizarAnamnesePaciente(rascunho.id, formulario);
      aplicarAnamneseLocal(finalizada);
      setFormulario(montarFormulario(finalizada));
      setAnamneseEmEdicao(null);
      setAnamneseSelecionada(finalizada);
      setMensagem(
        `Anamnese finalizada com sucesso${finalizada.finalizadaEm ? ` em ${new Date(finalizada.finalizadaEm).toLocaleString("pt-BR")}` : ""}. Os dados foram mantidos no registro.`,
      );
      await carregarAnamneses(false);
    } catch (error) {
      console.error(error);
      setErro(
        extrairMensagemErro(error, "Não foi possível finalizar a anamnese."),
      );
    } finally {
      setSalvando(false);
    }
  }

  function editarAnamnese(
    anamnese: Anamnese,
  ) {
    limparAvisos();

    if (
      anamnese.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente anamneses em rascunho podem ser editadas.",
      );

      return;
    }

    setAnamneseEmEdicao(
      anamnese.id,
    );

    setFormulario(
      montarFormulario(
        anamnese,
      ),
    );

    window.scrollTo({
      top:
        0,

      behavior:
        "smooth",
    });
  }

  async function excluirAnamnese(
    anamnese: Anamnese,
  ) {
    if (
      anamnese.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente anamneses em rascunho podem ser excluídas.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir este rascunho?",
      texto: "O rascunho de anamnese será excluído definitivamente.",
      confirmar: "Excluir rascunho",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoId(
        anamnese.id,
      );

      limparAvisos();

      await excluirRascunhoAnamnese(
        anamnese.id,
      );

      atualizarLista(
        anamneses.filter((atual) => atual.id !== anamnese.id),
      );

      if (
        anamneseEmEdicao ===
        anamnese.id
      ) {
        setFormulario(
          criarFormularioVazio(),
        );

        setAnamneseEmEdicao(
          null,
        );
      }

      setMensagem(
        "Rascunho excluído com sucesso.",
      );

      await carregarAnamneses(
        false,
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível excluir o rascunho.",
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function finalizarAnamnese(
    anamnese: Anamnese,
  ) {
    if (anamnese.status !== "RASCUNHO") {
      setMensagem("");
      setErro("Somente anamneses em rascunho podem ser finalizadas.");
      return;
    }
    // Se este rascunho está em edição, finaliza com os dados atuais
    // da tela; senão, com os dados já salvos dele.
    const emEdicao = anamneseEmEdicao === anamnese.id;
    if (emEdicao && !formularioPreenchido()) {
      setMensagem("");
      setErro(
        "Não foi possível finalizar: falta preencher pelo menos um campo clínico (texto ou marcação) da anamnese.",
      );
      return;
    }
    const confirmou = await confirmarInterno({
      titulo: "Finalizar esta anamnese?",
      texto:
        "Os dados serão mantidos no registro e, depois da finalização, o conteúdo ficará bloqueado para edição.",
      confirmar: "Finalizar anamnese",
    });
    if (!confirmou) {
      setErro("");
      setMensagem("Finalização cancelada; a anamnese continua em rascunho.");
      return;
    }
    try {
      setProcessandoId(anamnese.id);
      limparAvisos();
      const finalizada = await finalizarAnamnesePaciente(
        anamnese.id,
        emEdicao ? formulario : undefined,
      );
      aplicarAnamneseLocal(finalizada);
      setFormulario(montarFormulario(finalizada));
      if (emEdicao) setAnamneseEmEdicao(null);
      setAnamneseSelecionada(finalizada);
      setMensagem(
        `Anamnese finalizada com sucesso${finalizada.finalizadaEm ? ` em ${new Date(finalizada.finalizadaEm).toLocaleString("pt-BR")}` : ""}. Os dados foram mantidos no registro.`,
      );
      await carregarAnamneses(false);
    } catch (error) {
      console.error(error);
      setErro(
        extrairMensagemErro(error, "Não foi possível finalizar a anamnese."),
      );
    } finally {
      setProcessandoId(null);
    }
  }

  async function cancelarAnamnese(
    anamnese: Anamnese,
  ) {
    const motivo =
      await pedirMotivoInterno({ titulo: "Cancelar esta anamnese?", rotuloMotivo: "Motivo do cancelamento", confirmar: "Continuar" });

    if (
      motivo ===
      null
    ) {
      return;
    }

    const motivoNormalizado =
      motivo.trim();

    if (
      motivoNormalizado.length <
        5
    ) {
      setErro(
        "O motivo do cancelamento deve possuir pelo menos 5 caracteres.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Cancelar esta anamnese?",
      texto: "O cancelamento será registrado com o motivo informado.",
      confirmar: "Cancelar anamnese",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoId(
        anamnese.id,
      );

      limparAvisos();

      const cancelada = await cancelarAnamnesePaciente(
        anamnese.id,
        motivoNormalizado,
      );

      if (cancelada && typeof cancelada === "object" && "id" in cancelada) {
        aplicarAnamneseLocal(cancelada as Anamnese);
      }

      if (
        anamneseEmEdicao ===
        anamnese.id
      ) {
        setFormulario(
          criarFormularioVazio(),
        );

        setAnamneseEmEdicao(
          null,
        );
      }

      setMensagem(
        "Anamnese cancelada. O histórico foi preservado.",
      );

      await carregarAnamneses(
        false,
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível cancelar a anamnese.",
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function escolherCertificado(
    certificados:
      CertificadoWindows[],
  ) {
    const disponiveis =
      certificados.filter(
        (
          certificado,
        ) =>
          certificado
            .possuiChavePrivada &&
          certificado
            .permiteAssinatura,
      );

    if (
      disponiveis.length ===
        0
    ) {
      throw new Error(
        "Nenhum certificado apto para assinatura foi encontrado.",
      );
    }

    if (
      disponiveis.length ===
        1
    ) {
      return disponiveis[0];
    }

    const opcoes =
      disponiveis
        .map(
          (
            certificado,
            indice,
          ) =>
            `${indice + 1} - ${certificado.titular} | válido até ${formatarData(certificado.validoAte)}`,
        )
        .join(
          "\n",
        );

    const escolha =
      await escolherOpcaoInterna({ titulo: "Escolha o certificado", opcoes: opcoes.split("\n").map((linha) => ({ valor: linha.split(" - ")[0].trim(), rotulo: linha })) });

    if (
      escolha ===
        null
    ) {
      return null;
    }

    const indice =
      Number.parseInt(
        escolha,
        10,
      ) -
      1;

    if (
      !Number.isInteger(
        indice,
      ) ||
      indice <
        0 ||
      indice >=
        disponiveis.length
    ) {
      throw new Error(
        "A opção de certificado informada é inválida.",
      );
    }

    return disponiveis[
      indice
    ];
  }

  async function escolherMetodoAssinatura(): Promise<MetodoAssinaturaWindows | null> {
    const escolha =
      await escolherOpcaoInterna({ titulo: "Informe o tipo do certificado", opcoes: [{ valor: "1", rotulo: "A1 instalado no Windows" }, { valor: "3", rotulo: "A3 em token ou cartão" }] });

    if (
      escolha ===
        null
    ) {
      return null;
    }

    return escolha.trim() ===
      "3"
      ? "A3"
      : "A1_INSTALADO";
  }

  async function emitirPdfSemAssinatura(
    anamnese:
      Anamnese,
  ) {
    if (
      anamnese.status !==
        "FINALIZADA"
    ) {
      setErro(
        "A anamnese precisa estar finalizada para emitir o PDF sem assinatura.",
      );

      return;
    }

    try {
      setProcessandoPdfId(
        anamnese.id,
      );

      limparAvisos();

      const pdf =
        await gerarPdfAnamnese({
          anamnese,
          paciente,

          nomeProfissional:
            paciente.responsavelAtendimento?.nome ||
            usuario?.nome ||
            "Profissional responsável",

          registroProfissional: montarRegistroProfissional(
            paciente.responsavelAtendimento || usuario,
          ),

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),

          identidadeClinica: identidadeClinicaExibicao(contextoTenant),
        });

      baixarBlobAnamnese(
        pdf,
        criarNomeArquivoAnamnese(
          anamnese,
          paciente,
          "sem-assinatura",
        ),
      );

      setMensagem(
        "PDF sem assinatura emitido com sucesso.",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível gerar o PDF da anamnese.",
        ),
      );
    }
    finally {
      setProcessandoPdfId(
        null,
      );
    }
  }

  async function assinarAnamneseDigitalmente(
    anamnese:
      Anamnese,
  ) {
    if (
      !podeAssinarDigitalmente
    ) {
      setErro(
        "Seu perfil não possui permissão para assinar anamneses.",
      );

      return;
    }

    if (
      anamnese.status !==
        "FINALIZADA"
    ) {
      setErro(
        "Somente anamneses finalizadas podem ser assinadas.",
      );

      return;
    }

    try {
      setProcessandoPdfId(
        anamnese.id,
      );

      limparAvisos();

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      if (
        !configuracao.disponivel
      ) {
        throw new Error(
          "O Assinador Local não está configurado neste computador.",
        );
      }

      const status =
        await verificarAssinadorWindows(
          configuracao,
        );

      if (
        status.status !==
          "ONLINE" ||
        status.assinatura !==
          "DISPONIVEL"
      ) {
        throw new Error(
          "O Assinador Local não está pronto para assinar.",
        );
      }

      const certificados =
        await listarCertificadosWindows(
          configuracao,
        );

      const certificado =
        await escolherCertificado(
          certificados,
        );

      if (
        !certificado
      ) {
        return;
      }

      const metodo =
        await escolherMetodoAssinatura();

      if (
        !metodo
      ) {
        return;
      }

      const confirmou = await confirmarInterno({
        titulo: "Assinar esta anamnese digitalmente?",
        texto: `Certificado: ${certificado.titular}. Depois da assinatura, será armazenado o PDF assinado definitivo.`,
        confirmar: "Assinar anamnese",
      });

      if (
        !confirmou
      ) {
        return;
      }

      const dataAssinatura =
        new Date();

      const pdfOriginal =
        await gerarPdfAnamnese({
          anamnese,
          paciente,

          nomeProfissional:
            certificado.titular,

          registroProfissional: montarRegistroProfissional(usuario),

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),

          identidadeClinica: identidadeClinicaExibicao(contextoTenant),

          certificado,

          dataAssinatura,

          padraoAssinatura:
            status.padrao,
        });

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          "Anamnese clínica assinada digitalmente",
        );

      const pdfAssinado =
        assinatura.pdf;

      if (
        !(
          pdfAssinado instanceof
            Blob
        ) ||
        pdfAssinado.size <
          5
      ) {
        throw new Error(
          "O Assinador Local não retornou um PDF assinado válido.",
        );
      }

      const certificadoRetornado =
        assinatura.certificado;

      const padrao =
        assinatura
          .certificado
          .padrao ||
        status.padrao ||
        "PAdES_BASELINE_B";

      const provedor =
        assinatura
          .certificado
          .provedor ||
        status.provedor ||
        "WINDOWS_MSCAPI";

      const registro =
        await registrarAssinaturaAnamneseWindows(
          anamnese.id,
          pdfOriginal,
          pdfAssinado,
          metodo,
          {
            ...certificado,
            ...certificadoRetornado,
            padrao,
            provedor,
          },
        );

      baixarBlobAnamnese(
        pdfAssinado,
        registro.nomeArquivo ||
          criarNomeArquivoAnamnese(
            anamnese,
            paciente,
            "assinada",
          ),
      );

      setMensagem(
        "Anamnese assinada, registrada e baixada com sucesso.",
      );

      await carregarAnamneses(
        false,
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          error instanceof Error
            ? error.message
            : "Não foi possível assinar a anamnese.",
        ),
      );
    }
    finally {
      setProcessandoPdfId(
        null,
      );
    }
  }

  async function baixarPdfAssinado(
    anamnese:
      Anamnese,
  ) {
    if (
      anamnese.status !==
        "ASSINADA"
    ) {
      setErro(
        "Esta anamnese ainda não possui um PDF assinado.",
      );

      return;
    }

    try {
      setProcessandoPdfId(
        anamnese.id,
      );

      limparAvisos();

      const pdf =
        await baixarPdfAssinadoAnamnese(
          anamnese.id,
        );

      baixarBlobAnamnese(
        pdf,
        anamnese.nomeArquivo ||
          criarNomeArquivoAnamnese(
            anamnese,
            paciente,
            "assinada",
          ),
      );

      setMensagem(
        "PDF assinado baixado com sucesso.",
      );
    }
    catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
          "Não foi possível baixar o PDF assinado.",
        ),
      );
    }
    finally {
      setProcessandoPdfId(
        null,
      );
    }
  }

  function alternarVisualizacao(
    anamnese: Anamnese,
  ) {
    setAnamneseSelecionada(
      (
        atual,
      ) =>
        atual?.id ===
        anamnese.id
          ? null
          : anamnese,
    );
  }

  const anamneseEditada =
    anamneses.find(
      (
        item,
      ) =>
        item.id ===
        anamneseEmEdicao,
    ) ??
    null;

  return (
    <section className="anamnese-v2">
      <header className="anamnese-v2__cabecalho">
        <div>
          <span className="anamnese-v2__subtitulo">
            Prontuário clínico
          </span>

          <h2>
            Anamnese Clínica
          </h2>

          <p>
            Registre as condições de saúde e a avaliação facial do paciente.
          </p>
        </div>

        <div className="anamnese-v2__resumo">
          <div>
            <strong>
              {anamneses.length}
            </strong>

            <span>
              Registros
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              void carregarAnamneses()
            }
            disabled={
              carregando
            }
          >
            <FiRefreshCw />

            Atualizar
          </button>
        </div>
      </header>

      <div ref={feedbackRef}>
      {mensagem && (
        <div role="status" className="anamnese-v2__alerta anamnese-v2__alerta--sucesso">
          <FiCheckCircle />

          <span>
            {mensagem}
          </span>
        </div>
      )}

      {erro && (
        <div role="alert" className="anamnese-v2__alerta anamnese-v2__alerta--erro">
          <FiAlertCircle />

          <span>
            {erro}
          </span>

          <button
            type="button"
            title="Fechar"
            onClick={() =>
              setErro(
                "",
              )
            }
          >
            <FiX />
          </button>
        </div>
      )}

      </div>

      <div className="anamnese-v2__layout">
        <section className="anamnese-v2__formulario">
          <header>
            <div className="anamnese-v2__icone-titulo">
              {anamneseEmEdicao ? (
                <FiEdit2 />
              ) : (
                <FiPlus />
              )}
            </div>

            <div>
              <h3>
                {anamneseEmEdicao
                  ? "Editar rascunho"
                  : "Nova anamnese"}
              </h3>

              <p>
                O registro será salvo inicialmente como rascunho.
              </p>
            </div>

            {anamneseEditada && (
              <span className="anamnese-v2__status anamnese-v2__status--rascunho">
                <FiClock />

                Rascunho
              </span>
            )}
          </header>

          <form
            onSubmit={
              salvarAnamnese
            }
          >
            <label className="anamnese-v2__campo anamnese-v2__campo--data">
              <span>
                Data do preenchimento
              </span>

              <input
                type="date"
                value={
                  formulario.dataPreenchimento
                }
                onChange={(event) =>
                  alterarTexto(
                    "dataPreenchimento",
                    event.target.value,
                  )
                }
              />
            </label>

            <fieldset>
              <legend>
                Condições de saúde
              </legend>

              <p>
                Marque todas as condições relatadas pelo paciente.
              </p>

              <div className="anamnese-v2__opcoes">
                {condicoesSaude.map(
                  (
                    condicao,
                  ) => (
                    <label
                      key={
                        condicao.campo
                      }
                      className={
                        formulario[
                          condicao.campo
                        ]
                          ? "anamnese-v2__opcao anamnese-v2__opcao--selecionada"
                          : "anamnese-v2__opcao"
                      }
                    >
                      <input
                        type="checkbox"
                        checked={
                          formulario[
                            condicao.campo
                          ]
                        }
                        onChange={(event) =>
                          alterarBooleano(
                            condicao.campo,
                            event.target.checked,
                          )
                        }
                      />

                      <span>
                        {condicao.nome}
                      </span>
                    </label>
                  ),
                )}
              </div>
            </fieldset>

            <div className="anamnese-v2__grade-textos">
              <label className="anamnese-v2__campo">
                <span>
                  Medicamentos em uso
                </span>

                <textarea
                  rows={3}
                  value={
                    formulario.medicamentosUso
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "medicamentosUso",
                      event.target.value,
                    )
                  }
                  placeholder="Nome, dose e frequência dos medicamentos."
                />
              </label>

              <label className="anamnese-v2__campo">
                <span>
                  Cirurgias anteriores
                </span>

                <textarea
                  rows={3}
                  value={
                    formulario.cirurgiasAnteriores
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "cirurgiasAnteriores",
                      event.target.value,
                    )
                  }
                  placeholder="Cirurgias realizadas e datas aproximadas."
                />
              </label>

              <label className="anamnese-v2__campo">
                <span>
                  Procedimentos estéticos realizados
                </span>

                <textarea
                  rows={3}
                  value={
                    formulario.procedimentosEsteticos
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "procedimentosEsteticos",
                      event.target.value,
                    )
                  }
                  placeholder="Procedimentos, produtos e datas aproximadas."
                />
              </label>

              <label className="anamnese-v2__campo">
                <span>
                  Descrição das alergias
                </span>

                <textarea
                  rows={3}
                  value={
                    formulario.alergiasDescricao
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "alergiasDescricao",
                      event.target.value,
                    )
                  }
                  placeholder="Substâncias, medicamentos ou produtos."
                />
              </label>
            </div>

            <fieldset>
              <legend>
                Avaliação facial
              </legend>

              <p>
                Selecione as regiões avaliadas ou com indicação de tratamento.
              </p>

              <div className="anamnese-v2__opcoes">
                {regioesFaciais.map(
                  (
                    regiao,
                  ) => (
                    <label
                      key={
                        regiao.campo
                      }
                      className={
                        formulario[
                          regiao.campo
                        ]
                          ? "anamnese-v2__opcao anamnese-v2__opcao--selecionada"
                          : "anamnese-v2__opcao"
                      }
                    >
                      <input
                        type="checkbox"
                        checked={
                          formulario[
                            regiao.campo
                          ]
                        }
                        onChange={(event) =>
                          alterarBooleano(
                            regiao.campo,
                            event.target.checked,
                          )
                        }
                      />

                      <span>
                        {regiao.nome}
                      </span>
                    </label>
                  ),
                )}
              </div>
            </fieldset>

            <div className="anamnese-v2__grade-selects">
              <label className="anamnese-v2__campo">
                <span>
                  Fototipo
                </span>

                <select
                  value={
                    formulario.fototipo
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "fototipo",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Não informado
                  </option>

                  <option value="I">
                    Fototipo I
                  </option>

                  <option value="II">
                    Fototipo II
                  </option>

                  <option value="III">
                    Fototipo III
                  </option>

                  <option value="IV">
                    Fototipo IV
                  </option>

                  <option value="V">
                    Fototipo V
                  </option>

                  <option value="VI">
                    Fototipo VI
                  </option>
                </select>
              </label>

              <label className="anamnese-v2__campo">
                <span>
                  Classificação Glogau
                </span>

                <select
                  value={
                    formulario.classificacaoGlogau
                  }
                  onChange={(event) =>
                    alterarTexto(
                      "classificacaoGlogau",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Não informada
                  </option>

                  <option value="I">
                    Glogau I
                  </option>

                  <option value="II">
                    Glogau II
                  </option>

                  <option value="III">
                    Glogau III
                  </option>

                  <option value="IV">
                    Glogau IV
                  </option>
                </select>
              </label>
            </div>

            <label className="anamnese-v2__campo">
              <span>
                Observações clínicas
              </span>

              <textarea
                rows={5}
                value={
                  formulario.observacoes
                }
                onChange={(event) =>
                  alterarTexto(
                    "observacoes",
                    event.target.value,
                  )
                }
                placeholder="Informações adicionais relevantes para o atendimento."
              />
            </label>

            {erro && (
              <div className="anamnese-v2__alerta anamnese-v2__alerta--erro" role="alert">
                <FiAlertCircle />
                <span>{erro}</span>
              </div>
            )}
            {mensagem && (
              <div className="anamnese-v2__alerta anamnese-v2__alerta--sucesso" role="status">
                <FiCheckCircle />
                <span>{mensagem}</span>
              </div>
            )}

            <footer className="anamnese-v2__acoes-formulario">
              <button
                type="button"
                className="anamnese-v2__botao-secundario"
                onClick={
                  limparFormulario
                }
                disabled={
                  salvando
                }
              >
                <FiX />

                {anamneseEmEdicao
                  ? "Cancelar edição"
                  : "Limpar"}
              </button>

              <button
                type="submit"
                className="anamnese-v2__botao-principal"
                disabled={
                  salvando
                }
              >
                <FiSave />

                {salvando
                  ? "Salvando..."
                  : anamneseEmEdicao
                    ? "Atualizar rascunho"
                    : "Salvar rascunho"}
              </button>

              <button
                type="button"
                className="anamnese-v2__botao-principal"
                onClick={() => void finalizarFormularioAtual()}
                disabled={salvando}
              >
                <FiCheckCircle />
                {salvando ? "Finalizando..." : "Finalizar anamnese"}
              </button>
            </footer>
          </form>
        </section>

        <aside className="anamnese-v2__historico">
          <header>
            <div>
              <FiFileText />

              <div>
                <h3>
                  Histórico
                </h3>

                <p>
                  Registros preservados no prontuário.
                </p>
              </div>
            </div>
          </header>

          {carregando ? (
            <div className="anamnese-v2__vazio">
              Carregando anamneses...
            </div>
          ) : anamneses.length ===
            0 ? (
            <div className="anamnese-v2__vazio">
              <FiFileText />

              <strong>
                Nenhuma anamnese cadastrada
              </strong>

              <span>
                O primeiro registro aparecerá aqui.
              </span>
            </div>
          ) : (
            <div className="anamnese-v2__lista">
              {anamneses.map(
                (
                  anamnese,
                ) => {
                  const processando =
                    processandoId ===
                      anamnese.id ||
                    processandoPdfId ===
                      anamnese.id;

                  const podeEditar =
                    anamnese.status ===
                    "RASCUNHO";

                  const podeFinalizar =
                    anamnese.status ===
                    "RASCUNHO";

                  const podeCancelar =
                    anamnese.status ===
                      "FINALIZADA" ||
                    anamnese.status ===
                      "ASSINADA";

                  return (
                    <article
                      key={
                        anamnese.id
                      }
                      className={`anamnese-v2__registro anamnese-v2__registro--${anamnese.status.toLowerCase()}`}
                    >
                      <header>
                        <div>
                          <span>
                            Anamnese
                          </span>

                          <strong>
                            {formatarData(
                              anamnese.dataPreenchimento,
                            )}
                          </strong>
                        </div>

                        <span
                          className={`anamnese-v2__status anamnese-v2__status--${anamnese.status.toLowerCase()}`}
                        >
                          {anamnese.status ===
                          "RASCUNHO" ? (
                            <FiClock />
                          ) : anamnese.status ===
                            "CANCELADA" ? (
                            <FiSlash />
                          ) : (
                            <FiLock />
                          )}

                          {nomesStatus[
                            anamnese.status
                          ]}
                        </span>
                      </header>

                      <p>
                        {anamnese.observacoes ||
                          "Sem observações registradas."}
                      </p>

                      {anamnese.hashDocumento && (
                        <div className="anamnese-v2__hash">
                          <span>
                            Hash do conteúdo
                          </span>

                          <code>
                            {anamnese
                              .hashDocumento
                              .slice(
                                0,
                                20,
                              )}
                            ...
                          </code>
                        </div>
                      )}

                      {anamnese.status ===
                        "CANCELADA" &&
                        anamnese.motivoCancelamento && (
                          <div className="anamnese-v2__motivo-cancelamento">
                            <strong>
                              Motivo do cancelamento
                            </strong>

                            <span>
                              {anamnese.motivoCancelamento}
                            </span>
                          </div>
                        )}

                      <footer>
                        <button
                          type="button"
                          onClick={() =>
                            alternarVisualizacao(
                              anamnese,
                            )
                          }
                        >
                          <FiEye />

                          {anamneseSelecionada?.id ===
                          anamnese.id
                            ? "Fechar"
                            : "Visualizar"}
                        </button>

                        {anamnese.status ===
                          "FINALIZADA" && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-pdf"
                            onClick={() =>
                              void emitirPdfSemAssinatura(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiDownload />

                            PDF sem assinatura
                          </button>
                        )}

                        {anamnese.status ===
                          "FINALIZADA" &&
                          podeAssinarDigitalmente && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-assinar"
                            onClick={() =>
                              void assinarAnamneseDigitalmente(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiPenTool />

                            Assinar com certificado
                          </button>
                        )}

                        {anamnese.status ===
                          "ASSINADA" && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-pdf-assinado"
                            onClick={() =>
                              void baixarPdfAssinado(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiDownload />

                            Baixar PDF assinado
                          </button>
                        )}

                        {podeEditar && (
                          <button
                            type="button"
                            onClick={() =>
                              editarAnamnese(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiEdit2 />

                            Editar
                          </button>
                        )}

                        {podeFinalizar && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-finalizar"
                            onClick={() =>
                              void finalizarAnamnese(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiLock />

                            Finalizar
                          </button>
                        )}

                        {podeEditar && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-excluir"
                            onClick={() =>
                              void excluirAnamnese(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiTrash2 />

                            Excluir
                          </button>
                        )}

                        {podeCancelar && (
                          <button
                            type="button"
                            className="anamnese-v2__acao-cancelar"
                            onClick={() =>
                              void cancelarAnamnese(
                                anamnese,
                              )
                            }
                            disabled={
                              processando
                            }
                          >
                            <FiSlash />

                            Cancelar
                          </button>
                        )}
                      </footer>

                      {processando && (
                        <span className="anamnese-v2__processando">
                          Processando...
                        </span>
                      )}
                    </article>
                  );
                },
              )}
            </div>
          )}
        </aside>
      </div>

      {anamneseSelecionada && (
        <section className="anamnese-v2__visualizacao">
          <header>
            <div>
              <FiFileText />

              <div>
                <h3>
                  Anamnese de{" "}
                  {formatarData(
                    anamneseSelecionada.dataPreenchimento,
                  )}
                </h3>

                <p>
                  Conteúdo completo do registro selecionado.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setAnamneseSelecionada(
                  null,
                )
              }
            >
              <FiX />
            </button>
          </header>

          <div className="anamnese-v2__dados-resumo">
            <div>
              <span>
                Paciente
              </span>

              <strong>
                {paciente.nome ||
                  "Não informado"}
              </strong>
            </div>

            <div>
              <span>
                Status
              </span>

              <strong>
                {nomesStatus[
                  anamneseSelecionada.status
                ]}
              </strong>
            </div>

            <div>
              <span>
                Finalizada em
              </span>

              <strong>
                {formatarDataHora(
                  anamneseSelecionada.finalizadaEm,
                )}
              </strong>
            </div>

            <div>
              <span>
                Assinada em
              </span>

              <strong>
                {formatarDataHora(
                  anamneseSelecionada
                    .assinadoProfissionalEm,
                )}
              </strong>
            </div>
          </div>

          <div className="anamnese-v2__visualizacao-grade">
            <section>
              <h4>
                Condições de saúde
              </h4>

              <div className="anamnese-v2__etiquetas">
                {obterCondicoesMarcadas(
                  anamneseSelecionada,
                ).length >
                0 ? (
                  obterCondicoesMarcadas(
                    anamneseSelecionada,
                  ).map(
                    (
                      item,
                    ) => (
                      <span
                        key={
                          item
                        }
                      >
                        {item}
                      </span>
                    ),
                  )
                ) : (
                  <em>
                    Nenhuma condição marcada.
                  </em>
                )}
              </div>
            </section>

            <section>
              <h4>
                Regiões avaliadas
              </h4>

              <div className="anamnese-v2__etiquetas">
                {obterRegioesMarcadas(
                  anamneseSelecionada,
                ).length >
                0 ? (
                  obterRegioesMarcadas(
                    anamneseSelecionada,
                  ).map(
                    (
                      item,
                    ) => (
                      <span
                        key={
                          item
                        }
                      >
                        {item}
                      </span>
                    ),
                  )
                ) : (
                  <em>
                    Nenhuma região marcada.
                  </em>
                )}
              </div>
            </section>
          </div>

          <div className="anamnese-v2__detalhes-textuais">
            <div>
              <span>
                Medicamentos em uso
              </span>

              <p>
                {anamneseSelecionada.medicamentosUso ||
                  "Não informado."}
              </p>
            </div>

            <div>
              <span>
                Cirurgias anteriores
              </span>

              <p>
                {anamneseSelecionada.cirurgiasAnteriores ||
                  "Não informado."}
              </p>
            </div>

            <div>
              <span>
                Procedimentos estéticos realizados
              </span>

              <p>
                {anamneseSelecionada.procedimentosEsteticos ||
                  "Não informado."}
              </p>
            </div>

            <div>
              <span>
                Alergias
              </span>

              <p>
                {anamneseSelecionada.alergiasDescricao ||
                  "Não informado."}
              </p>
            </div>

            <div>
              <span>
                Fototipo
              </span>

              <p>
                {anamneseSelecionada.fototipo
                  ? `Fototipo ${anamneseSelecionada.fototipo}`
                  : "Não informado."}
              </p>
            </div>

            <div>
              <span>
                Classificação Glogau
              </span>

              <p>
                {anamneseSelecionada.classificacaoGlogau
                  ? `Glogau ${anamneseSelecionada.classificacaoGlogau}`
                  : "Não informada."}
              </p>
            </div>

            <div className="anamnese-v2__detalhe-amplo">
              <span>
                Observações clínicas
              </span>

              <p>
                {anamneseSelecionada.observacoes ||
                  "Sem observações registradas."}
              </p>
            </div>
          </div>

          {anamneseSelecionada.status !==
            "RASCUNHO" && (
            <div className="anamnese-v2__bloqueio">
              <FiLock />

              <div>
                <strong>
                  Conteúdo protegido
                </strong>

                <span>
                  Esta anamnese não pode mais ser alterada.
                </span>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  );
}

export default AnamnesePaciente;