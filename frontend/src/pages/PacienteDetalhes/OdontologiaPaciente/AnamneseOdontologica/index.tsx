import axios from "axios";

import {
  confirmarInterno, escolherOpcaoInterna, pedirMotivoInterno } from "../../../../utils/dialogo-interno";

import {
  useAuth,
} from "../../../../contexts/AuthContext";

import {
  assinarPdfNoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  verificarAssinadorWindows,
} from "../../../../services/documentos-pacientes";

import {
  identidadeClinicaExibicao,
  nomeClinicaExibicao,
} from "../../../../services/tenant-contexto";
import { montarRegistroProfissional } from "../../../../utils/identidade-clinica";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "../../../../services/documentos-pacientes";

import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FiAlertCircle,
  FiCheckCircle,
  FiClipboard,
  FiDownload,
  FiEdit3,
  FiLoader,
  FiPenTool,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiTrash2,
  FiXCircle,
} from "react-icons/fi";

import {
  atualizarAnamneseOdontologicaPaciente,
  baixarPdfAssinadoAnamneseOdontologica,
  cancelarAnamneseOdontologicaPaciente,
  criarAnamneseOdontologicaPaciente,
  excluirAnamneseOdontologicaPaciente,
  finalizarAnamneseOdontologicaPaciente,
  reabrirAnamneseOdontologicaPaciente,
  listarAnamnesesOdontologicasPaciente,
  listarVersoesAnamneseOdontologicaPaciente,
  registrarAssinaturaAnamneseOdontologicaWindows,
} from "../../../../services/anamnese-odontologica";

import type {
  AnamneseOdontologica,
  CamposAnamneseOdontologica,
  DadosAnamneseOdontologica,
  StatusAnamneseOdontologica,
  VersaoAnamneseOdontologica,
} from "../../../../types/anamnese-odontologica";

import {
  baixarBlobAnamneseOdontologica,
  criarNomeArquivoAnamneseOdontologica,
  gerarPdfAnamneseOdontologica,
} from "./gerar-pdf-anamnese-odontologica";

import "./anamnese-odontologica.css";

interface AnamneseOdontologicaPacienteProps {
  pacienteId: string;
  pacienteNome?: string | null;
}

type FormularioAnamnese = {
  [Campo in keyof CamposAnamneseOdontologica]:
    CamposAnamneseOdontologica[Campo] extends boolean
      ? boolean
      : string;
};

type CampoBooleano = {
  [Campo in keyof FormularioAnamnese]:
    FormularioAnamnese[Campo] extends boolean
      ? Campo
      : never;
}[keyof FormularioAnamnese];

interface CampoBooleanoConfiguracao {
  campo: CampoBooleano;
  rotulo: string;
}

interface SecaoBooleanos {
  titulo: string;
  descricao: string;
  campos: CampoBooleanoConfiguracao[];
}

const nomesStatus:
  Record<StatusAnamneseOdontologica, string> = {
    RASCUNHO: "Rascunho",
    FINALIZADA: "Finalizada",
    ASSINADA: "Assinada",
    CANCELADA: "Cancelada",
  };

const secoesBooleanas: SecaoBooleanos[] = [
  {
    titulo: "Condições sistêmicas",
    descricao:
      "Condições que podem influenciar o planejamento e a segurança do atendimento.",
    campos: [
      {
        campo: "diabetes",
        rotulo: "Diabetes",
      },
      {
        campo: "hipertensao",
        rotulo: "Hipertensão",
      },
      {
        campo: "cardiopatias",
        rotulo: "Cardiopatias",
      },
      {
        campo: "gestante",
        rotulo: "Gestante",
      },
      {
        campo: "lactante",
        rotulo: "Lactante",
      },
      {
        campo: "epilepsia",
        rotulo: "Epilepsia",
      },
      {
        campo: "autoimunes",
        rotulo: "Doença autoimune",
      },
      {
        campo: "hiv",
        rotulo: "HIV",
      },
      {
        campo: "hepatite",
        rotulo: "Hepatite",
      },
      {
        campo: "cancer",
        rotulo: "Câncer",
      },
      {
        campo: "tabagismo",
        rotulo: "Tabagismo",
      },
      {
        campo: "consumoAlcool",
        rotulo: "Consumo de álcool",
      },
    ],
  },
  {
    titulo: "Segurança clínica",
    descricao:
      "Informações importantes para anestesia, cirurgias e controle de sangramento.",
    campos: [
      {
        campo: "usaAnticoagulante",
        rotulo: "Usa anticoagulante",
      },
      {
        campo: "possuiAlergias",
        rotulo: "Possui alergias",
      },
      {
        campo: "sangramentoExcessivo",
        rotulo: "Sangramento excessivo",
      },
      {
        campo: "reacaoAnestesia",
        rotulo: "Já teve reação à anestesia",
      },
    ],
  },
  {
    titulo: "Higiene e sintomas bucais",
    descricao:
      "Hábitos de higiene, desconfortos e sinais relatados pelo paciente.",
    campos: [
      {
        campo: "usaFioDental",
        rotulo: "Usa fio dental",
      },
      {
        campo: "sangramentoGengival",
        rotulo: "Sangramento gengival",
      },
      {
        campo: "sensibilidadeDentaria",
        rotulo: "Sensibilidade dentária",
      },
      {
        campo: "dorDentaria",
        rotulo: "Dor dentária",
      },
      {
        campo: "mauHalito",
        rotulo: "Mau hálito",
      },
      {
        campo: "bocaSeca",
        rotulo: "Boca seca",
      },
      {
        campo: "feridasBucais",
        rotulo: "Feridas ou lesões bucais",
      },
    ],
  },
  {
    titulo: "Hábitos e condições funcionais",
    descricao:
      "Hábitos parafuncionais, uso de dispositivos e alterações mastigatórias.",
    campos: [
      {
        campo: "bruxismo",
        rotulo: "Bruxismo",
      },
      {
        campo: "apertamentoDentario",
        rotulo: "Apertamento dentário",
      },
      {
        campo: "usaProteseDentaria",
        rotulo: "Usa prótese dentária",
      },
      {
        campo: "usaAparelhoOrtodontico",
        rotulo: "Usa aparelho ortodôntico",
      },
      {
        campo: "respiracaoBucal",
        rotulo: "Respiração bucal",
      },
      {
        campo: "estalosAtm",
        rotulo: "Estalos na ATM",
      },
      {
        campo: "dorAtm",
        rotulo: "Dor na ATM",
      },
      {
        campo: "dificuldadeMastigacao",
        rotulo: "Dificuldade para mastigar",
      },
      {
        campo: "dificuldadeAberturaBoca",
        rotulo: "Dificuldade para abrir a boca",
      },
    ],
  },
];

function criarFormularioVazio():
  FormularioAnamnese {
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

function normalizarDataFormulario(
  valor: string | null,
) {
  if (!valor) {
    return "";
  }

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return valor.slice(0, 10);
  }

  return data
    .toISOString()
    .slice(0, 10);
}

function criarFormularioDaAnamnese(
  anamnese: AnamneseOdontologica,
): FormularioAnamnese {
  const formulario =
    criarFormularioVazio();

  const destino =
    formulario as unknown as Record<
      string,
      string | boolean
    >;

  const origem =
    anamnese as unknown as Record<
      string,
      unknown
    >;

  Object.keys(destino).forEach(
    (campo) => {
      const valor =
        origem[campo];

      if (
        typeof destino[campo] ===
        "boolean"
      ) {
        destino[campo] =
          Boolean(valor);

        return;
      }

      destino[campo] =
        valor === null ||
        valor === undefined
          ? ""
          : String(valor);
    },
  );

  destino.ultimaConsultaOdontologica =
    normalizarDataFormulario(
      anamnese
        .ultimaConsultaOdontologica,
    );

  return formulario;
}

function criarDadosFormulario(
  formulario: FormularioAnamnese,
): DadosAnamneseOdontologica {
  const dados =
    {
      ...formulario,

      dorIntensidade:
        formulario.dorIntensidade
          ? Number(
              formulario
                .dorIntensidade,
            )
          : null,
    } as unknown as Record<
      string,
      unknown
    >;

  Object.keys(dados).forEach(
    (campo) => {
      const valor =
        dados[campo];

      if (
        typeof valor ===
        "string"
      ) {
        dados[campo] =
          valor.trim() ||
          null;
      }
    },
  );

  return dados as DadosAnamneseOdontologica;
}

function formatarData(
  valor: string | null,
) {
  if (!valor) {
    return "Data não informada";
  }

  const data = new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
  );
}

function obterMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const dados =
      error.response
        ?.data as
        | {
            erro?: unknown;
            mensagem?: unknown;
          }
        | undefined;

    if (
      typeof dados?.erro ===
      "string"
    ) {
      return dados.erro;
    }

    if (
      typeof dados?.mensagem ===
      "string"
    ) {
      return dados.mensagem;
    }
  }

  return "Não foi possível concluir a operação da anamnese odontológica.";
}

function AnamneseOdontologicaPaciente({
  pacienteId,
  pacienteNome,
}: AnamneseOdontologicaPacienteProps) {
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
    useState<
      AnamneseOdontologica[]
    >([]);

  const [
    anamneseSelecionada,
    setAnamneseSelecionada,
  ] =
    useState<
      AnamneseOdontologica | null
    >(null);

  const [
    versoes,
    setVersoes,
  ] =
    useState<
      VersaoAnamneseOdontologica[]
    >([]);

  const [
    carregandoVersoes,
    setCarregandoVersoes,
  ] =
    useState(false);

  const [
    erroVersoes,
    setErroVersoes,
  ] =
    useState("");

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioAnamnese>(
      criarFormularioVazio,
    );

  const [
    modoNovo,
    setModoNovo,
  ] =
    useState(false);

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    operacao,
    setOperacao,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");

  const [
    sucesso,
    setSucesso,
  ] =
    useState("");

  const ocupado =
    operacao !== "";

  const somenteLeitura =
    Boolean(
      anamneseSelecionada &&
      anamneseSelecionada
        .status !==
        "RASCUNHO",
    );

  // Feedback visível: as mensagens ficam no topo e o botão Finalizar
  // no rodapé de um formulário longo; sem rolar até a mensagem, o
  // clique parecia não fazer nada.
  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (erro || sucesso) {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [erro, sucesso]);

  async function carregarVersoesSelecionadas(
    anamneseId: string,
  ) {
    try {
      setCarregandoVersoes(true);
      setErroVersoes("");

      const itens =
        await listarVersoesAnamneseOdontologicaPaciente(
          pacienteId,
          anamneseId,
        );

      setVersoes(
        itens,
      );
    } catch (error) {
      console.error(
        error,
      );

      setVersoes([]);
      setErroVersoes(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setCarregandoVersoes(false);
    }
  }

  useEffect(
    () => {
      if (
        !anamneseSelecionada ||
        modoNovo
      ) {
        setVersoes([]);
        setErroVersoes("");
        setCarregandoVersoes(false);
        return;
      }

      void carregarVersoesSelecionadas(
        anamneseSelecionada.id,
      );
    },
    [
      pacienteId,
      modoNovo,
      anamneseSelecionada?.id,
      anamneseSelecionada?.versao,
    ],
  );

  function selecionarAnamnese(
    anamnese: AnamneseOdontologica,
  ) {
    setAnamneseSelecionada(
      anamnese,
    );

    setFormulario(
      criarFormularioDaAnamnese(
        anamnese,
      ),
    );

    setModoNovo(false);
    setErro("");
    setSucesso("");
  }

  function iniciarNovaAnamnese() {
    setAnamneseSelecionada(
      null,
    );

    setFormulario(
      criarFormularioVazio(),
    );

    setModoNovo(true);
    setErro("");
    setSucesso("");
  }

  function atualizarItemLocal(
    item: AnamneseOdontologica,
  ) {
    setAnamneses(
      (itensAtuais) =>
        [
          item,
          ...itensAtuais.filter(
            (anamnese) =>
              anamnese.id !==
              item.id,
          ),
        ].sort(
          (
            primeiro,
            segundo,
          ) =>
            new Date(
              segundo
                .dataPreenchimento,
            ).getTime() -
            new Date(
              primeiro
                .dataPreenchimento,
            ).getTime(),
        ),
    );

    setAnamneseSelecionada(
      item,
    );

    setFormulario(
      criarFormularioDaAnamnese(
        item,
      ),
    );

    setModoNovo(false);
  }

  async function carregarAnamneses() {
    try {
      setCarregando(true);
      setErro("");
      setSucesso("");

      const itens =
        await listarAnamnesesOdontologicasPaciente(
          pacienteId,
        );

      setAnamneses(
        itens,
      );

      if (
        itens.length >
        0
      ) {
        selecionarAnamnese(
          itens[0],
        );
      } else {
        iniciarNovaAnamnese();
      }
    } catch (error) {
      console.error(error);

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void carregarAnamneses();
    },
    [
      pacienteId,
    ],
  );

  function alterarCampo<
    Campo extends keyof FormularioAnamnese,
  >(
    campo: Campo,
    valor:
      FormularioAnamnese[Campo],
  ) {
    setFormulario(
      (formularioAtual) => ({
        ...formularioAtual,
        [campo]:
          valor,
      }),
    );
  }

  async function escolherCertificado(
    certificados:
      CertificadoWindows[],
  ) {
    const disponiveis =
      certificados.filter(
        (certificado) =>
          certificado.possuiChavePrivada &&
          certificado.permiteAssinatura,
      );

    if (disponiveis.length === 0) {
      throw new Error(
        "Nenhum certificado apto para assinatura foi encontrado.",
      );
    }

    if (disponiveis.length === 1) {
      return disponiveis[0];
    }

    const opcoes =
      disponiveis
        .map(
          (certificado, indice) =>
            `${indice + 1} - ${certificado.titular} | válido até ${formatarData(certificado.validoAte)}`,
        )
        .join("\n");

    const escolha =
      await escolherOpcaoInterna({ titulo: "Escolha o certificado", opcoes: opcoes.split("\n").map((linha) => ({ valor: linha.split(" - ")[0].trim(), rotulo: linha })) });

    if (escolha === null) {
      return null;
    }

    const indice =
      Number.parseInt(
        escolha,
        10,
      ) - 1;

    if (
      !Number.isInteger(indice) ||
      indice < 0 ||
      indice >= disponiveis.length
    ) {
      throw new Error(
        "A opção de certificado informada é inválida.",
      );
    }

    return disponiveis[indice];
  }

  async function escolherMetodoAssinatura(): Promise<MetodoAssinaturaWindows | null> {
    const escolha =
      await escolherOpcaoInterna({ titulo: "Informe o tipo do certificado", opcoes: [{ valor: "1", rotulo: "A1 instalado no Windows" }, { valor: "3", rotulo: "A3 em token ou cartão" }] });

    if (escolha === null) {
      return null;
    }

    return escolha.trim() === "3"
      ? "A3"
      : "A1_INSTALADO";
  }

  async function emitirPdfAnamneseOdontologica() {
    if (
      !anamneseSelecionada ||
      anamneseSelecionada.status !==
        "FINALIZADA"
    ) {
      setErro(
        "A anamnese precisa estar finalizada para emitir o PDF.",
      );

      return;
    }

    try {
      setOperacao(
        "pdf-sem-assinatura",
      );

      setErro("");
      setSucesso("");

      const pdf =
        await gerarPdfAnamneseOdontologica({
          anamnese:
            anamneseSelecionada,

          nomeProfissional:
            anamneseSelecionada.profissionalNome ||
            usuario?.nome ||
            "Profissional responsável",

          registroProfissional:
            anamneseSelecionada.profissionalNome &&
            anamneseSelecionada.profissionalNome !== usuario?.nome
              ? ""
              : montarRegistroProfissional(usuario),

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),

          identidadeClinica: identidadeClinicaExibicao(contextoTenant),
        });

      baixarBlobAnamneseOdontologica(
        pdf,
        criarNomeArquivoAnamneseOdontologica(
          anamneseSelecionada,
          "sem-assinatura",
        ),
      );

      setSucesso(
        "PDF da anamnese odontológica emitido com sucesso.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        axios.isAxiosError(error)
          ? obterMensagemErro(error)
          : error instanceof Error
            ? error.message
            : "Não foi possível gerar o PDF da anamnese odontológica.",
      );
    } finally {
      setOperacao("");
    }
  }

  async function assinarAnamneseOdontologicaDigitalmente() {
    if (!podeAssinarDigitalmente) {
      setErro(
        "Seu perfil não possui permissão para assinar anamneses odontológicas.",
      );

      return;
    }

    if (
      !anamneseSelecionada ||
      anamneseSelecionada.status !==
        "FINALIZADA"
    ) {
      setErro(
        "Somente anamneses finalizadas podem ser assinadas.",
      );

      return;
    }

    try {
      setOperacao(
        "assinar",
      );

      setErro("");
      setSucesso("");

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      if (!configuracao.disponivel) {
        throw new Error(
          "O Assinador Local não está configurado neste computador.",
        );
      }

      const statusAssinador =
        await verificarAssinadorWindows(
          configuracao,
        );

      if (
        statusAssinador.status !==
          "ONLINE" ||
        statusAssinador.assinatura !==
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

      if (!certificado) {
        return;
      }

      const metodo =
        await escolherMetodoAssinatura();

      if (!metodo) {
        return;
      }

      const confirmou = await confirmarInterno({
        titulo: "Assinar esta anamnese odontológica digitalmente?",
        texto: `Certificado: ${certificado.titular}. Depois da assinatura, o PDF definitivo será armazenado no prontuário.`,
        confirmar: "Assinar anamnese",
      });

      if (!confirmou) {
        return;
      }

      const dataAssinatura =
        new Date();

      const pdfOriginal =
        await gerarPdfAnamneseOdontologica({
          anamnese:
            anamneseSelecionada,

          nomeProfissional:
            certificado.titular,

          registroProfissional: montarRegistroProfissional(usuario),

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),

          identidadeClinica: identidadeClinicaExibicao(contextoTenant),

          certificado,
          dataAssinatura,

          padraoAssinatura:
            statusAssinador.padrao,
        });

      const assinatura =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          "Anamnese odontológica assinada digitalmente",
        );

      const pdfAssinado =
        assinatura.pdf;

      if (
        !(pdfAssinado instanceof Blob) ||
        pdfAssinado.size < 5
      ) {
        throw new Error(
          "O Assinador Local não retornou um PDF assinado válido.",
        );
      }

      const certificadoRetornado =
        assinatura.certificado;

      const padrao =
        certificadoRetornado.padrao ||
        statusAssinador.padrao ||
        "PAdES_BASELINE_B";

      const provedor =
        certificadoRetornado.provedor ||
        statusAssinador.provedor ||
        "WINDOWS_MSCAPI";

      const registro =
        await registrarAssinaturaAnamneseOdontologicaWindows(
          pacienteId,
          anamneseSelecionada.id,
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

      atualizarItemLocal(
        registro.anamnese,
      );

      baixarBlobAnamneseOdontologica(
        pdfAssinado,
        registro.nomeArquivo ||
          criarNomeArquivoAnamneseOdontologica(
            anamneseSelecionada,
            "assinada",
          ),
      );

      setSucesso(
        "Anamnese odontológica assinada, registrada e baixada com sucesso.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        axios.isAxiosError(error)
          ? obterMensagemErro(error)
          : error instanceof Error
            ? error.message
            : "Não foi possível assinar a anamnese odontológica.",
      );
    } finally {
      setOperacao("");
    }
  }

  async function baixarPdfAssinadoOdontologico() {
    if (
      !anamneseSelecionada ||
      anamneseSelecionada.status !==
        "ASSINADA"
    ) {
      setErro(
        "Esta anamnese ainda não possui um PDF assinado.",
      );

      return;
    }

    try {
      setOperacao(
        "baixar-pdf-assinado",
      );

      setErro("");
      setSucesso("");

      const pdf =
        await baixarPdfAssinadoAnamneseOdontologica(
          pacienteId,
          anamneseSelecionada.id,
        );

      baixarBlobAnamneseOdontologica(
        pdf,
        anamneseSelecionada.nomeArquivo ||
          criarNomeArquivoAnamneseOdontologica(
            anamneseSelecionada,
            "assinada",
          ),
      );

      setSucesso(
        "PDF assinado baixado com sucesso.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        axios.isAxiosError(error)
          ? obterMensagemErro(error)
          : error instanceof Error
            ? error.message
            : "Não foi possível baixar o PDF assinado.",
      );
    } finally {
      setOperacao("");
    }
  }

  async function salvarAnamnese(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !formulario
        .queixaPrincipal
        .trim()
    ) {
      setErro(
        "Informe a queixa principal do paciente.",
      );

      return;
    }

    try {
      setOperacao(
        "salvar",
      );

      setErro("");
      setSucesso("");

      const dados =
        criarDadosFormulario(
          formulario,
        );

      const item =
        modoNovo ||
        !anamneseSelecionada
          ? await criarAnamneseOdontologicaPaciente(
              pacienteId,
              dados,
            )
          : await atualizarAnamneseOdontologicaPaciente(
              pacienteId,
              anamneseSelecionada.id,
              dados,
            );

      atualizarItemLocal(
        item,
      );

      setSucesso(
        modoNovo
          ? "Anamnese criada como rascunho."
          : "Anamnese atualizada com sucesso.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setOperacao("");
    }
  }

  async function finalizarAnamnese() {
    // Validação visível antes de qualquer chamada: sem queixa
    // principal a anamnese não finaliza (e o erro aparece na tela).
    if (!formulario.queixaPrincipal.trim()) {
      setSucesso("");
      setErro(
        "Não foi possível finalizar: falta preencher a queixa principal do paciente.",
      );
      return;
    }
    if (
      !modoNovo &&
      (!anamneseSelecionada ||
        anamneseSelecionada.status !== "RASCUNHO")
    ) {
      setSucesso("");
      setErro(
        anamneseSelecionada
          ? `Esta anamnese está ${nomesStatus[anamneseSelecionada.status].toLowerCase()} e não pode ser finalizada novamente.`
          : "Salve a anamnese como rascunho antes de finalizar.",
      );
      return;
    }

    const confirmado = await confirmarInterno({
      titulo: "Finalizar esta anamnese?",
      texto:
        "Os dados atuais da tela serão salvos, mantidos no registro e, depois de finalizada, ela ficará somente para leitura.",
      confirmar: "Finalizar anamnese",
    });
    if (!confirmado) {
      setErro("");
      setSucesso("Finalização cancelada; a anamnese continua em rascunho.");
      return;
    }

    try {
      setOperacao("finalizar");
      setErro("");
      setSucesso("");

      const dados = criarDadosFormulario(formulario);
      // Nova anamnese: cria o rascunho e finaliza em seguida, sem
      // obrigar o usuário a salvar antes em outro botão.
      const rascunho =
        modoNovo || !anamneseSelecionada
          ? await criarAnamneseOdontologicaPaciente(pacienteId, dados)
          : anamneseSelecionada;
      const item = await finalizarAnamneseOdontologicaPaciente(
        pacienteId,
        rascunho.id,
        dados,
      );

      atualizarItemLocal(item);
      setSucesso(
        `Anamnese finalizada com sucesso${item.finalizadaEm ? ` em ${formatarData(item.finalizadaEm)}` : ""}. Os dados foram mantidos e o registro está somente para leitura.`,
      );
    } catch (error) {
      console.error(error);
      setErro(obterMensagemErro(error));
    } finally {
      setOperacao("");
    }
  }

  async function reabrirAnamnese() {
    if (
      !anamneseSelecionada ||
      anamneseSelecionada
        .status !==
        "FINALIZADA"
    ) {
      return;
    }

    const motivo =
      await pedirMotivoInterno({ titulo: "Reabrir esta anamnese?", rotuloMotivo: "Motivo da reabertura", confirmar: "Continuar" });

    if (motivo === null) {
      return;
    }

    const motivoNormalizado =
      motivo.trim();

    if (
      motivoNormalizado.length <
      5
    ) {
      setErro(
        "O motivo da reabertura deve possuir pelo menos 5 caracteres.",
      );

      return;
    }

    const confirmado = await confirmarInterno({
      titulo: "Reabrir esta anamnese?",
      texto:
        "A versão finalizada atual será preservada no histórico e uma nova versão será liberada para correção.",
      confirmar: "Reabrir anamnese",
    });

    if (!confirmado) {
      return;
    }

    try {
      setOperacao(
        "reabrir",
      );

      setErro("");
      setSucesso("");

      const item =
        await reabrirAnamneseOdontologicaPaciente(
          pacienteId,
          anamneseSelecionada.id,
          {
            motivo:
              motivoNormalizado,
          },
        );

      atualizarItemLocal(
        item,
      );

      setSucesso(
        "Anamnese reaberta para correção. Versão " +
          item.versao +
          " criada com sucesso.",
      );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setOperacao("");
    }
  }
  async function cancelarAnamnese() {
    if (
      !anamneseSelecionada
    ) {
      return;
    }

    const motivo = await pedirMotivoInterno({
      titulo: "Cancelar esta anamnese?",
      rotuloMotivo: "Motivo do cancelamento",
      confirmar: "Cancelar anamnese",
    });

    if (!motivo) {
      return;
    }

    try {
      setOperacao(
        "cancelar",
      );

      setErro("");
      setSucesso("");

      const item =
        await cancelarAnamneseOdontologicaPaciente(
          pacienteId,
          anamneseSelecionada.id,
          {
            motivo,
          },
        );

      atualizarItemLocal(
        item,
      );

      setSucesso(
        "Anamnese cancelada.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setOperacao("");
    }
  }

  async function excluirAnamnese() {
    if (
      !anamneseSelecionada ||
      anamneseSelecionada
        .status !==
        "RASCUNHO"
    ) {
      return;
    }

    const confirmado = await confirmarInterno({
      titulo: "Excluir este rascunho?",
      texto: "O rascunho de anamnese odontológica será excluído definitivamente.",
      confirmar: "Excluir rascunho",
      perigo: true,
    });

    if (!confirmado) {
      return;
    }

    try {
      setOperacao(
        "excluir",
      );

      setErro("");
      setSucesso("");

      await excluirAnamneseOdontologicaPaciente(
        pacienteId,
        anamneseSelecionada.id,
      );

      const itensRestantes =
        anamneses.filter(
          (anamnese) =>
            anamnese.id !==
            anamneseSelecionada.id,
        );

      setAnamneses(
        itensRestantes,
      );

      if (
        itensRestantes.length >
        0
      ) {
        selecionarAnamnese(
          itensRestantes[0],
        );
      } else {
        iniciarNovaAnamnese();
      }

      setSucesso(
        "Rascunho excluído com sucesso.",
      );
    } catch (error) {
      console.error(error);

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setOperacao("");
    }
  }

  return (
    <section className="anamnese-odontologica">
      <header className="anamnese-odontologica__topo">
        <div className="anamnese-odontologica__titulo">
          <span className="anamnese-odontologica__titulo-icone">
            <FiClipboard />
          </span>

          <div>
            <h2>
              Anamnese odontológica
            </h2>

            <p>
              {pacienteNome
                ? `Avaliação clínica e histórico de ${pacienteNome}`
                : "Avaliação clínica e histórico odontológico do paciente"}
            </p>
          </div>
        </div>

        <div className="anamnese-odontologica__topo-acoes">
          <button
            type="button"
            className="anamnese-odontologica__botao-secundario"
            disabled={
              carregando ||
              ocupado
            }
            onClick={() =>
              void carregarAnamneses()
            }
          >
            {carregando ? (
              <FiLoader className="anamnese-odontologica__girando" />
            ) : (
              <FiRefreshCw />
            )}

            Atualizar
          </button>

          <button
            type="button"
            className="anamnese-odontologica__botao-principal"
            disabled={ocupado}
            onClick={
              iniciarNovaAnamnese
            }
          >
            <FiPlus />
            Nova anamnese
          </button>
        </div>
      </header>

      <div ref={feedbackRef}>
        {erro ? (
          <div
            className="anamnese-odontologica__mensagem anamnese-odontologica__mensagem--erro"
            role="alert"
          >
            <FiAlertCircle />
            <span>{erro}</span>
          </div>
        ) : null}

        {sucesso ? (
          <div
            className="anamnese-odontologica__mensagem anamnese-odontologica__mensagem--sucesso"
            role="status"
          >
            <FiCheckCircle />
            <span>{sucesso}</span>
          </div>
        ) : null}
      </div>

      <div className="anamnese-odontologica__layout">
        <aside className="anamnese-odontologica__historico">
          <header>
            <div>
              <strong>
                Histórico
              </strong>

              <span>
                {anamneses.length} registros
              </span>
            </div>
          </header>

          {carregando ? (
            <div className="anamnese-odontologica__estado-lateral">
              <FiLoader className="anamnese-odontologica__girando" />
              <span>
                Carregando...
              </span>
            </div>
          ) : null}

          {!carregando &&
          anamneses.length === 0 ? (
            <div className="anamnese-odontologica__estado-lateral">
              <FiClipboard />
              <span>
                Nenhuma anamnese cadastrada.
              </span>
            </div>
          ) : null}

          {!carregando ? (
            <div className="anamnese-odontologica__historico-lista">
              {anamneses.map(
                (anamnese) => (
                  <button
                    key={anamnese.id}
                    type="button"
                    className={
                      anamneseSelecionada
                        ?.id ===
                      anamnese.id
                        ? "anamnese-odontologica__historico-item anamnese-odontologica__historico-item--ativo"
                        : "anamnese-odontologica__historico-item"
                    }
                    aria-pressed={
                      anamneseSelecionada
                        ?.id ===
                      anamnese.id
                    }
                    disabled={ocupado}
                    onClick={() =>
                      selecionarAnamnese(
                        anamnese,
                      )
                    }
                  >
                    <div>
                      <span
                        className={`anamnese-odontologica__status anamnese-odontologica__status--${anamnese.status.toLowerCase()}`}
                      >
                        {
                          nomesStatus[
                            anamnese
                              .status
                          ]
                        }
                      </span>

                      <time>
                        {formatarData(
                          anamnese
                            .dataPreenchimento,
                        )}
                      </time>
                    </div>

                    <strong>
                      {anamnese
                        .queixaPrincipal ||
                        "Sem queixa principal"}
                    </strong>

                    <small>
                      {anamnese
                        .profissionalNome ||
                        "Profissional não informado"}
                    </small>
                  </button>
                ),
              )}
            </div>
          ) : null}
          {anamneseSelecionada &&
          !modoNovo ? (
            <section className="anamnese-odontologica__versoes">
              <header className="anamnese-odontologica__versoes-cabecalho">
                <div>
                  <strong>
                    Versões preservadas
                  </strong>

                  <span>
                    Versão atual{" "}
                    {anamneseSelecionada.versao}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={
                    carregandoVersoes ||
                    ocupado
                  }
                  title="Atualizar versões"
                  onClick={() =>
                    void carregarVersoesSelecionadas(
                      anamneseSelecionada.id,
                    )
                  }
                >
                  {carregandoVersoes ? (
                    <FiLoader className="anamnese-odontologica__girando" />
                  ) : (
                    <FiRefreshCw />
                  )}
                </button>
              </header>

              {anamneseSelecionada
                .reabertaEm ? (
                <div className="anamnese-odontologica__reabertura-atual">
                  <strong>
                    Registro reaberto
                  </strong>

                  <span>
                    {formatarData(
                      anamneseSelecionada
                        .reabertaEm,
                    )}
                  </span>

                  <p>
                    {anamneseSelecionada
                      .motivoReabertura ||
                      "Motivo não informado."}
                  </p>

                  <small>
                    Por{" "}
                    {anamneseSelecionada
                      .reabertaPorNome ||
                      "usuário não informado"}
                  </small>
                </div>
              ) : null}

              {carregandoVersoes ? (
                <div className="anamnese-odontologica__versoes-estado">
                  <FiLoader className="anamnese-odontologica__girando" />
                  <span>
                    Carregando versões...
                  </span>
                </div>
              ) : null}

              {!carregandoVersoes &&
              erroVersoes ? (
                <div role="alert" className="anamnese-odontologica__versoes-erro">
                  <FiAlertCircle />
                  <span>
                    {erroVersoes}
                  </span>
                </div>
              ) : null}

              {!carregandoVersoes &&
              !erroVersoes &&
              versoes.length === 0 ? (
                <div className="anamnese-odontologica__versoes-estado">
                  <FiClipboard />
                  <span>
                    Nenhuma versão anterior preservada.
                  </span>
                </div>
              ) : null}

              {!carregandoVersoes &&
              versoes.length > 0 ? (
                <div className="anamnese-odontologica__versoes-lista">
                  {versoes.map(
                    (versao) => (
                      <article
                        key={versao.id}
                        className="anamnese-odontologica__versao-item"
                      >
                        <div className="anamnese-odontologica__versao-topo">
                          <strong>
                            {`Versão ${versao.numero}`}
                          </strong>

                          <span>
                            {
                              nomesStatus[
                                versao
                                  .statusOriginal
                              ]
                            }
                          </span>
                        </div>

                        <time>
                          Preservada em{" "}
                          {formatarData(
                            versao.createdAt,
                          )}
                        </time>

                        <p>
                          {versao
                            .motivoReabertura ||
                            "Motivo da reabertura não informado."}
                        </p>

                        <small>
                          Reaberta por{" "}
                          {versao
                            .reabertaPorNome ||
                            "usuário não informado"}
                        </small>

                        {versao.hashDocumento ? (
                          <code>
                            Hash:{" "}
                            {versao.hashDocumento.slice(
                              0,
                              12,
                            )}
                            ...
                          </code>
                        ) : null}
                      </article>
                    ),
                  )}
                </div>
              ) : null}
            </section>
          ) : null}
        </aside>

        <main className="anamnese-odontologica__conteudo">
          {carregando ? (
            <div className="anamnese-odontologica__carregamento">
              <FiLoader className="anamnese-odontologica__girando" />

              <strong>
                Carregando anamnese odontológica...
              </strong>
            </div>
          ) : (
            <form
              className="anamnese-odontologica__formulario"
              onSubmit={
                salvarAnamnese
              }
            >
              <header className="anamnese-odontologica__formulario-topo">
                <div>
                  <span>
                    {modoNovo
                      ? "Novo registro"
                      : nomesStatus[
                          anamneseSelecionada
                            ?.status ||
                            "RASCUNHO"
                        ]}
                  </span>

                  <h3>
                    {modoNovo
                      ? "Nova anamnese odontológica"
                      : anamneseSelecionada
                          ?.queixaPrincipal ||
                        "Anamnese odontológica"}
                  </h3>

                  {!modoNovo &&
                  anamneseSelecionada ? (
                    <p>
                      Preenchida em{" "}
                      {formatarData(
                        anamneseSelecionada
                          .dataPreenchimento,
                      )}
                    </p>
                  ) : (
                    <p>
                      Preencha os dados clínicos e salve inicialmente como rascunho.
                    </p>
                  )}
                </div>

                {somenteLeitura ? (
                  <span className="anamnese-odontologica__somente-leitura">
                    Somente leitura
                  </span>
                ) : null}
              </header>

              <fieldset
                disabled={
                  somenteLeitura ||
                  ocupado
                }
              >
                <section className="anamnese-odontologica__secao">
                  <header>
                    <h4>
                      Queixa e histórico odontológico
                    </h4>

                    <p>
                      Motivo da consulta, atendimentos anteriores e histórico relatado.
                    </p>
                  </header>

                  <div className="anamnese-odontologica__campos">
                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Queixa principal *
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .queixaPrincipal
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "queixaPrincipal",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Descreva o principal motivo da consulta"
                      />
                    </label>

                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Histórico odontológico
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .historicoOdontologico
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "historicoOdontologico",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Histórico de saúde bucal, intercorrências e tratamentos"
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Última consulta odontológica
                      </span>

                      <input
                        type="date"
                        value={
                          formulario
                            .ultimaConsultaOdontologica
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "ultimaConsultaOdontologica",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Frequência de escovação
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .frequenciaEscovacao
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "frequenciaEscovacao",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Ex.: 3 vezes ao dia"
                      />
                    </label>

                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Tratamentos odontológicos anteriores
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .tratamentosOdontologicosAnteriores
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "tratamentosOdontologicosAnteriores",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Cirurgias, endodontia, ortodontia, implantes, próteses e outros"
                      />
                    </label>
                  </div>
                </section>

                {secoesBooleanas.map(
                  (secao) => (
                    <section
                      key={
                        secao.titulo
                      }
                      className="anamnese-odontologica__secao"
                    >
                      <header>
                        <h4>
                          {secao.titulo}
                        </h4>

                        <p>
                          {secao.descricao}
                        </p>
                      </header>

                      <div className="anamnese-odontologica__checkboxes">
                        {secao.campos.map(
                          ({
                            campo,
                            rotulo,
                          }) => (
                            <label
                              key={
                                campo
                              }
                              className={
                                formulario[
                                  campo
                                ]
                                  ? "anamnese-odontologica__checkbox anamnese-odontologica__checkbox--ativo"
                                  : "anamnese-odontologica__checkbox"
                              }
                            >
                              <input
                                type="checkbox"
                                checked={
                                  formulario[
                                    campo
                                  ]
                                }
                                onChange={(
                                  event,
                                ) =>
                                  alterarCampo(
                                    campo,
                                    event
                                      .target
                                      .checked,
                                  )
                                }
                              />

                              <span>
                                {rotulo}
                              </span>
                            </label>
                          ),
                        )}
                      </div>
                    </section>
                  ),
                )}

                <section className="anamnese-odontologica__secao">
                  <header>
                    <h4>
                      Informações complementares de saúde
                    </h4>

                    <p>
                      Detalhes sobre medicamentos, cirurgias, alergias e anestesia.
                    </p>
                  </header>

                  <div className="anamnese-odontologica__campos">
                    <label className="anamnese-odontologica__campo">
                      <span>
                        Medicamentos em uso
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .medicamentosUso
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "medicamentosUso",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Cirurgias anteriores
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .cirurgiasAnteriores
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "cirurgiasAnteriores",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Descrição das alergias
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .alergiasDescricao
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "alergiasDescricao",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Reação anterior à anestesia
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .reacaoAnestesiaDescricao
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "reacaoAnestesiaDescricao",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Observações de saúde
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .observacoesSaude
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "observacoesSaude",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="anamnese-odontologica__secao">
                  <header>
                    <h4>
                      Dor, hábitos e ATM
                    </h4>

                    <p>
                      Localização e intensidade da dor, hábitos bucais e função articular.
                    </p>
                  </header>

                  <div className="anamnese-odontologica__campos">
                    <label className="anamnese-odontologica__campo">
                      <span>
                        Localização da dor
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .dorLocalizacao
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "dorLocalizacao",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Região, dente ou lado"
                      />
                    </label>

                    <label className="anamnese-odontologica__campo">
                      <span>
                        Intensidade da dor — 0 a 10
                      </span>

                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={
                          formulario
                            .dorIntensidade
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "dorIntensidade",
                            event.target
                              .value,
                          )
                        }
                      />
                    </label>

                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Hábitos bucais
                      </span>

                      <textarea
                        rows={3}
                        value={
                          formulario
                            .habitosBucais
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "habitosBucais",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Roer unhas, morder objetos, sucção, entre outros"
                      />
                    </label>

                    <label className="anamnese-odontologica__campo anamnese-odontologica__campo--largo">
                      <span>
                        Observações gerais
                      </span>

                      <textarea
                        rows={4}
                        value={
                          formulario
                            .observacoes
                        }
                        onChange={(
                          event,
                        ) =>
                          alterarCampo(
                            "observacoes",
                            event.target
                              .value,
                          )
                        }
                        placeholder="Informações adicionais relevantes para o atendimento"
                      />
                    </label>
                  </div>
                </section>
              </fieldset>

              {erro ? (
                <div className="anamnese-odontologica__mensagem anamnese-odontologica__mensagem--erro" role="alert">
                  <FiAlertCircle />
                  <span>{erro}</span>
                </div>
              ) : null}
              {sucesso ? (
                <div className="anamnese-odontologica__mensagem anamnese-odontologica__mensagem--sucesso" role="status">
                  <FiCheckCircle />
                  <span>{sucesso}</span>
                </div>
              ) : null}

              <footer className="anamnese-odontologica__rodape">
                {!somenteLeitura ? (
                  <button
                    type="submit"
                    className="anamnese-odontologica__botao-principal"
                    disabled={ocupado}
                  >
                    {operacao ===
                    "salvar" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : modoNovo ? (
                      <FiPlus />
                    ) : (
                      <FiSave />
                    )}

                    {modoNovo
                      ? "Criar rascunho"
                      : "Salvar alterações"}
                  </button>
                ) : null}

                {modoNovo ||
                anamneseSelecionada
                  ?.status ===
                  "RASCUNHO" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-finalizar"
                    disabled={ocupado}
                    onClick={() =>
                      void finalizarAnamnese()
                    }
                  >
                    {operacao ===
                    "finalizar" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiCheckCircle />
                    )}

                    Finalizar anamnese
                  </button>
                ) : null}

                {!modoNovo &&
                anamneseSelecionada
                  ?.status ===
                  "FINALIZADA" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-secundario"
                    disabled={ocupado}
                    onClick={() =>
                      void reabrirAnamnese()
                    }
                  >
                    {operacao ===
                    "reabrir" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiEdit3 />
                    )}

                    Reabrir para correção
                  </button>
                ) : null}
                {!modoNovo &&
                anamneseSelecionada
                  ?.status ===
                  "FINALIZADA" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-pdf"
                    disabled={ocupado}
                    onClick={() =>
                      void emitirPdfAnamneseOdontologica()
                    }
                  >
                    {operacao ===
                    "pdf-sem-assinatura" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiDownload />
                    )}

                    PDF sem assinatura
                  </button>
                ) : null}

                {!modoNovo &&
                anamneseSelecionada
                  ?.status ===
                  "FINALIZADA" &&
                podeAssinarDigitalmente ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-assinar"
                    disabled={ocupado}
                    onClick={() =>
                      void assinarAnamneseOdontologicaDigitalmente()
                    }
                  >
                    {operacao ===
                    "assinar" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiPenTool />
                    )}

                    Assinar com certificado
                  </button>
                ) : null}

                {!modoNovo &&
                anamneseSelecionada
                  ?.status ===
                  "ASSINADA" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-pdf-assinado"
                    disabled={ocupado}
                    onClick={() =>
                      void baixarPdfAssinadoOdontologico()
                    }
                  >
                    {operacao ===
                    "baixar-pdf-assinado" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiDownload />
                    )}

                    Baixar PDF assinado
                  </button>
                ) : null}

                {!modoNovo &&
                anamneseSelecionada &&
                anamneseSelecionada
                  .status !==
                  "CANCELADA" &&
                anamneseSelecionada
                  .status !==
                  "ASSINADA" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-cancelar"
                    disabled={ocupado}
                    onClick={() =>
                      void cancelarAnamnese()
                    }
                  >
                    <FiXCircle />
                    Cancelar
                  </button>
                ) : null}

                {!modoNovo &&
                anamneseSelecionada
                  ?.status ===
                  "RASCUNHO" ? (
                  <button
                    type="button"
                    className="anamnese-odontologica__botao-excluir"
                    disabled={ocupado}
                    onClick={() =>
                      void excluirAnamnese()
                    }
                  >
                    {operacao ===
                    "excluir" ? (
                      <FiLoader className="anamnese-odontologica__girando" />
                    ) : (
                      <FiTrash2 />
                    )}

                    Excluir rascunho
                  </button>
                ) : null}

                {somenteLeitura ? (
                  <span className="anamnese-odontologica__registro-bloqueado">
                    <FiEdit3 />
                    {anamneseSelecionada?.status ===
  "CANCELADA"
  ? "Registro clínico cancelado"
  : anamneseSelecionada?.status ===
      "ASSINADA"
    ? "Registro clínico assinado"
    : anamneseSelecionada?.status ===
        "RASCUNHO"
      ? "Registro clínico em rascunho"
      : "Registro clínico finalizado"}
                  </span>
                ) : null}
              </footer>
            </form>
          )}
        </main>
      </div>
    </section>
  );
}

export default AnamneseOdontologicaPaciente;