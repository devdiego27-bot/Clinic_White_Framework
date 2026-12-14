import axios from "axios";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  IconType,
} from "react-icons";

import {
  FiActivity,
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiEdit3,
  FiFileText,
  FiRefreshCw,
  FiSearch,
  FiSend,
  FiShield,
  FiTrash2,
  FiUser,
} from "react-icons/fi";

import {
  baixarPdfReceitaOdontologica,
  gerarPdfReceitaOdontologica,
} from "./gerar-pdf-receita-odontologica";
import {
  emitirPrescricaoOdontologica,
  excluirRascunhoPrescricaoOdontologica,
  listarPrescricoesOdontologicas,
  obterContextoPrescritorOdontologico,
} from "../../../../services/prescritor-odontologico";

import {
  useAuth,
} from "../../../../contexts/AuthContext";

import {
  assinarPdfNoWindows,
  baixarPdfAssinadoWindows,
  listarCertificadosWindows,
  obterConfiguracaoAssinadorWindows,
  registrarAssinaturaWindows,
  verificarAssinadorWindows,
} from "../../../../services/documentos-pacientes";

import {
  nomeClinicaExibicao,
} from "../../../../services/tenant-contexto";
import { nomeProfissionalExibicao } from "../../../../utils/profissional-padrao";
import AvisoSemProfissionais from "../../../../components/AvisoSemProfissionais";

import type {
  ContextoPrescritorOdontologico,
  PrescricaoOdontologica,
  StatusPrescricaoOdontologica,
  TipoPrescricaoOdontologica,
} from "../../../../types/prescritor-odontologico";

import EditorAtestadoOdontologico
  from "./EditorAtestadoOdontologico";

import EditorExamesCirurgiasOdontologicos
  from "./EditorExamesCirurgiasOdontologicos";

import EditorFormulaOdontologica
  from "./EditorFormulaOdontologica";

import EditorReceitaOdontologica
  from "./EditorReceitaOdontologica";

import { confirmarInterno } from "../../../../utils/dialogo-interno";
import "./prescritor-odontologico.css";

interface PrescritorOdontologicoProps {
  pacienteId:
    string;

  pacienteNome?:
    string | null;
}

interface TipoPrescricaoVisual {
  valor:
    TipoPrescricaoOdontologica;

  titulo:
    string;

  descricao:
    string;

  rotulo:
    string;

  Icone:
    IconType;
}

const tiposPrescricao: TipoPrescricaoVisual[] = [
  {
    valor:
      "RECEITA",

    titulo:
      "Receita",

    descricao:
      "Medicamentos, posologia e orientações ao paciente.",

    rotulo:
      "Prescrição medicamentosa",

    Icone:
      FiFileText,
  },

  {
    valor:
      "FORMULA",

    titulo:
      "Fórmula",

    descricao:
      "Composições manipuladas e fórmulas individualizadas.",

    rotulo:
      "Fórmula personalizada",

    Icone:
      FiEdit3,
  },

  {
    valor:
      "EXAME_CIRURGIA",

    titulo:
      "Exames e cirurgias",

    descricao:
      "Solicitações de exames e indicações cirúrgicas.",

    rotulo:
      "Solicitação clínica",

    Icone:
      FiActivity,
  },

  {
    valor:
      "ATESTADO",

    titulo:
      "Atestado",

    descricao:
      "Declarações clínicas e períodos de afastamento.",

    rotulo:
      "Documento clínico",

    Icone:
      FiShield,
  },
];

const nomesStatus: Record<
  StatusPrescricaoOdontologica,
  string
> = {
  RASCUNHO:
    "Rascunho",

  EMITIDA:
    "Emitida",

  ASSINADA:
    "Assinada",

  CANCELADA:
    "Cancelada",
};

const nomesTipos: Record<
  TipoPrescricaoOdontologica,
  string
> = {
  RECEITA:
    "Receita",

  FORMULA:
    "Fórmula",

  EXAME_CIRURGIA:
    "Exames e cirurgias",

  ATESTADO:
    "Atestado",
};

function obterMensagemErro(
  erro:
    unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const dados =
      erro.response?.data as
        | {
            erro?:
              string;

            mensagem?:
              string;
          }
        | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível carregar o Prescritor Odontológico.";
}

function formatarDataHora(
  valor:
    string | null | undefined,
) {
  if (!valor) {
    return "Data não informada";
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
    return "Data não informada";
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

function obterRegistroProfissional(
  contexto:
    ContextoPrescritorOdontologico | null,
) {
  const profissional =
    contexto?.profissional;

  if (
    !profissional ||
    nomeProfissionalExibicao(profissional, "") === ""
  ) {
    return "Selecione o profissional responsável";
  }

  const conselho =
    [
      profissional
        .conselhoProfissional,
      profissional
        .ufRegistroProfissional,
    ]
      .filter(
        Boolean,
      )
      .join("-");

  const registro =
    [
      conselho,
      profissional
        .numeroRegistroProfissional,
    ]
      .filter(
        Boolean,
      )
      .join(" ");

  // Profissão crua (OUTRO/DENTISTA) nunca é o "registro" exibido.
  return registro || "Registro profissional não informado";
}

function PrescritorOdontologico({
  pacienteId,
  pacienteNome,
}: PrescritorOdontologicoProps) {
  const {
    contextoTenant,
  } =
    useAuth();

  const [
    contexto,
    setContexto,
  ] =
    useState<
      ContextoPrescritorOdontologico |
      null
    >(
      null,
    );

  const [
    profissionalPrescritorId,
    setProfissionalPrescritorId,
  ] = useState("");

  const [
    prescricoes,
    setPrescricoes,
  ] =
    useState<
      PrescricaoOdontologica[]
    >(
      [],
    );

  const [
    tipoSelecionado,
    setTipoSelecionado,
  ] =
    useState<
      TipoPrescricaoOdontologica
    >(
      "RECEITA",
    );

  const [
    rascunhoEmEdicao,
    setRascunhoEmEdicao,
  ] =
    useState<
      PrescricaoOdontologica |
      null
    >(
      null,
    );

  const [
    baixandoPdfId,
    setBaixandoPdfId,
  ] =
    useState<
      string |
      null
    >(
      null,
    );
  const [
    emitindoId,
    setEmitindoId,
  ] =
    useState<
      string |
      null
    >(
      null,
    );

  const [
    excluindoId,
    setExcluindoId,
  ] =
    useState<
      string |
      null
    >(
      null,
    );

  const [
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );

  const [
    buscaHistorico,
    setBuscaHistorico,
  ] =
    useState(
      "",
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    atualizando,
    setAtualizando,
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

  const carregarDados =
    useCallback(
      async (
        silencioso =
          false,
      ) => {
        try {
          if (silencioso) {
            setAtualizando(
              true,
            );
          }
          else {
            setCarregando(
              true,
            );
          }

          setErro(
            "",
          );

          const [
            novoContexto,
            respostaPrescricoes,
          ] =
            await Promise.all([
              obterContextoPrescritorOdontologico(
                pacienteId,
              ),

              listarPrescricoesOdontologicas(
                pacienteId,
              ),
            ]);

          setContexto(
            novoContexto,
          );

          // Prescritor selecionável (varredura 8): padrão é o
          // profissional do contexto quando ele é dentista da lista,
          // ou o único dentista com registro completo.
          setProfissionalPrescritorId((atual) => {
            const lista = novoContexto.profissionais ?? [];
            if (atual && lista.some((item) => item.id === atual)) {
              return atual;
            }
            if (
              novoContexto.profissional &&
              lista.some(
                (item) => item.id === novoContexto.profissional?.id,
              )
            ) {
              return novoContexto.profissional.id;
            }
            const comRegistro = lista.filter(
              (item) => item.registroCompleto,
            );
            return comRegistro.length === 1 ? comRegistro[0].id : "";
          });

          // Histórico do receituário não zera após salvar:
          // recarga vazia tendo registros é resposta parcial.
          setPrescricoes((atuais) =>
            respostaPrescricoes.prescricoes.length === 0 &&
            atuais.length > 0
              ? atuais
              : respostaPrescricoes.prescricoes,
          );
        }
        catch (
          erroCarregamento
        ) {
          console.error(
            erroCarregamento,
          );

          setErro(
            obterMensagemErro(
              erroCarregamento,
            ),
          );
        }
        finally {
          setCarregando(
            false,
          );

          setAtualizando(
            false,
          );
        }
      },
      [
        pacienteId,
      ],
    );

  useEffect(
    () => {
      void carregarDados();
    },
    [
      carregarDados,
    ],
  );

  const prescricoesDoTipo =
    useMemo(
      () =>
        prescricoes.filter(
          (
            prescricao,
          ) =>
            prescricao.tipo ===
            tipoSelecionado,
        ),
      [
        prescricoes,
        tipoSelecionado,
      ],
    );
  const resumo =
    useMemo(
      () => {
        const quantidadePorStatus = (
          status:
            StatusPrescricaoOdontologica,
        ) =>
          prescricoesDoTipo.filter(
            (
              prescricao,
            ) =>
              prescricao.status ===
              status,
          ).length;

        return {
          total:
            prescricoesDoTipo.length,

          rascunhos:
            quantidadePorStatus(
              "RASCUNHO",
            ),

          emitidas:
            quantidadePorStatus(
              "EMITIDA",
            ),

          assinadas:
            quantidadePorStatus(
              "ASSINADA",
            ),
        };
      },
      [
        prescricoesDoTipo,
      ],
    );

  const prescricoesFiltradas =
    useMemo(
      () => {
        const termo =
          buscaHistorico
            .trim()
            .toLocaleLowerCase(
              "pt-BR",
            );

        if (!termo) {
          return prescricoesDoTipo;
        }

        return prescricoesDoTipo.filter(
          (
            prescricao,
          ) => {
            const textoPesquisa =
              [
                prescricao
                  .titulo,
                nomesTipos[
                  prescricao.tipo
                ],
                nomesStatus[
                  prescricao.status
                ],
                prescricao
                  .profissional
                  ?.nome,
                prescricao
                  .itens
                  .map(
                    (
                      item,
                    ) =>
                      item.nome,
                  )
                  .join(
                    " ",
                  ),
              ]
                .filter(
                  Boolean,
                )
                .join(
                  " ",
                )
                .toLocaleLowerCase(
                  "pt-BR",
                );

            return textoPesquisa.includes(
              termo,
            );
          },
        );
      },
      [
        buscaHistorico,
        prescricoesDoTipo,
      ],
    );

  const [
    assinandoId,
    setAssinandoId,
  ] =
    useState<string | null>(
      null,
    );

  async function assinarDocumentoPrescritor(
    prescricao:
      PrescricaoOdontologica,
  ) {
    const documento =
      prescricao.documentoEmitido;

    if (
      prescricao.status !== "EMITIDA" ||
      !documento?.id ||
      !documento.conteudoHtml
    ) {
      setErro(
        "Somente um documento emitido pode ser assinado.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Assinar digitalmente este documento?",
      texto: `${documento.titulo || prescricao.titulo || nomesTipos[prescricao.tipo]}. O certificado digital do profissional será utilizado. Após a assinatura, o documento será considerado definitivo.`,
      confirmar: "Assinar documento",
    });

    if (!confirmou) {
      return;
    }

    try {
      setAssinandoId(
        prescricao.id,
      );

      setErro("");
      setSucesso("");

      const configuracao =
        await obterConfiguracaoAssinadorWindows();

      await verificarAssinadorWindows(
        configuracao,
      );

      const certificados =
        await listarCertificadosWindows(
          configuracao,
        );

      if (!certificados.length) {
        throw new Error(
          "Nenhum certificado digital disponível foi encontrado.",
        );
      }

      let certificado =
        certificados[0];

      if (!certificado) {
        throw new Error(
          "Nenhum certificado digital válido foi encontrado.",
        );
      }

      if (certificados.length > 1) {
        const opcoes =
          certificados
            .map(
              (
                item,
                indice,
              ) =>
                `${indice + 1} - ${
                  item.titular ||
                  "Certificado digital"
                }`,
            )
            .join(
              "\n",
            );

        const escolha =
          window.prompt(
            [
              "Selecione o certificado:",
              "",
              opcoes,
            ].join(
              "\n",
            ),
            "1",
          );

        if (escolha === null) {
          return;
        }

        const indice =
          Number.parseInt(
            escolha,
            10,
          ) - 1;

        if (
          !Number.isInteger(indice) ||
          indice < 0 ||
          indice >= certificados.length
        ) {
          throw new Error(
            "Certificado selecionado inválido.",
          );
        }

        certificado = certificados[indice];

        if (!certificado) {
          throw new Error(
            "Certificado selecionado inválido.",
          );
        }
      }

      if (!certificado.thumbprint) {
        throw new Error(
          "O certificado não possui thumbprint.",
        );
      }

      const pdfOriginal =
        await gerarPdfReceitaOdontologica({
          conteudoHtml:
            documento.conteudoHtml,

          titulo:
            documento.titulo ||
            prescricao.titulo ||
            nomesTipos[prescricao.tipo],

          assinaturaVisual: {
            titular:
              certificado.titular,

            dataAssinatura:
              new Date(),
          },

          nomeClinica:
            nomeClinicaExibicao(contextoTenant),
        });

      const resultado =
        await assinarPdfNoWindows(
          configuracao,
          pdfOriginal,
          certificado.thumbprint,
          `${nomeClinicaExibicao(contextoTenant)} - ${
            documento.titulo ||
            nomesTipos[prescricao.tipo]
          }`,
        );

      const tipoCertificado =
        String(
          (
            certificado as {
              tipo?: string;
            }
          ).tipo || "",
        )
          .trim()
          .toUpperCase();

      const metodo =
        tipoCertificado.includes("A3")
          ? "A3" as const
          : "A1_INSTALADO" as const;

      const registro =
        await registrarAssinaturaWindows(
          documento.id,
          pdfOriginal,
          resultado.pdf,
          metodo,
          {
            ...certificado,
            ...resultado.certificado,
          },
        );

      await carregarDados();

      setSucesso(
        registro.mensagem ||
        "Documento assinado digitalmente com sucesso.",
      );
    }
    catch (erroAssinatura) {
      console.error(
        erroAssinatura,
      );

      setErro(
        obterMensagemErro(
          erroAssinatura,
        ),
      );
    }
    finally {
      setAssinandoId(
        null,
      );
    }
  }

  async function baixarPdfAssinadoPrescritor(
    prescricao:
      PrescricaoOdontologica,
  ) {
    const documento =
      prescricao.documentoEmitido;

    if (
      prescricao.status !== "ASSINADA" ||
      !documento?.id
    ) {
      setErro(
        "O PDF assinado ainda não está disponível.",
      );

      return;
    }

    try {
      setBaixandoPdfId(
        prescricao.id,
      );

      setErro("");
      setSucesso("");

      const blob =
        await baixarPdfAssinadoWindows(
          documento.id,
        );

      const url =
        URL.createObjectURL(
          blob,
        );

      const link =
        document.createElement(
          "a",
        );

      try {
        link.href = url;

        link.download =
          `${
            prescricao.tipo
              .toLocaleLowerCase(
                "pt-BR",
              )
          }-assinado.pdf`;

        link.style.display =
          "none";

        document.body.appendChild(
          link,
        );

        link.click();
      }
      finally {
        link.remove();

        window.setTimeout(
          () => {
            URL.revokeObjectURL(
              url,
            );
          },
          1000,
        );
      }

      setSucesso(
        "PDF assinado baixado com sucesso.",
      );
    }
    catch (erroPdf) {
      console.error(
        erroPdf,
      );

      setErro(
        obterMensagemErro(
          erroPdf,
        ),
      );
    }
    finally {
      setBaixandoPdfId(
        null,
      );
    }
  }

  async function baixarPdfDocumento(
    prescricao:
      PrescricaoOdontologica,
  ) {
    const documento =
      prescricao.documentoEmitido;

    if (
      prescricao.status !==
        "EMITIDA" ||
      !documento
        ?.conteudoHtml
    ) {
      setErro(
        "O PDF está disponível somente para um documento odontológico emitido.",
      );

      return;
    }

    try {
      setBaixandoPdfId(
        prescricao.id,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      await baixarPdfReceitaOdontologica({
        conteudoHtml:
          documento.conteudoHtml,

        titulo:
          documento.titulo ||
          prescricao.titulo ||
          nomesTipos[
            prescricao.tipo
          ],

        nomeClinica:
          nomeClinicaExibicao(contextoTenant),
      });

      setSucesso(
        "PDF da Receita Odontológica gerado com sucesso.",
      );
    }
    catch (
      erroPdf
    ) {
      console.error(
        erroPdf,
      );

      setErro(
        obterMensagemErro(
          erroPdf,
        ),
      );
    }
    finally {
      setBaixandoPdfId(
        null,
      );
    }
  }
  async function emitirDocumento(
    prescricao:
      PrescricaoOdontologica,
  ) {
    const tipoEmitivel =
      prescricao.tipo ===
        "RECEITA" ||
      prescricao.tipo ===
        "FORMULA" ||
      prescricao.tipo ===
        "EXAME_CIRURGIA" ||
      prescricao.tipo ===
        "ATESTADO";

    if (
      prescricao.status !==
        "RASCUNHO" ||
      !tipoEmitivel
    ) {
      setErro(
        "Somente rascunhos de Receita, Fórmula, Exames e Cirurgias ou Atestado podem ser emitidos.",
      );

      return;
    }

    const nomeDocumento =
      nomesTipos[
        prescricao.tipo
      ];

    const confirmou = await confirmarInterno({
      titulo: `Emitir ${nomeDocumento.toLocaleLowerCase("pt-BR")}?`,
      texto: `${prescricao.titulo || nomeDocumento}. Após a emissão, o conteúdo não poderá mais ser editado ou excluído.`,
      confirmar: "Emitir documento",
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setEmitindoId(
        prescricao.id,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resposta =
        await emitirPrescricaoOdontologica(
          pacienteId,
          prescricao.id,
          profissionalPrescritorId || null,
        );

      setPrescricoes(
        (
          prescricoesAtuais,
        ) =>
          prescricoesAtuais.map(
            (
              item,
            ) =>
              item.id ===
              resposta.prescricao.id
                ? resposta.prescricao
                : item,
          ),
      );

      if (
        rascunhoEmEdicao?.id ===
        prescricao.id
      ) {
        setRascunhoEmEdicao(
          null,
        );
      }

      setSucesso(
        resposta.mensagem ||
          "Documento odontológico emitido com sucesso.",
      );
    }
    catch (
      erroEmissao
    ) {
      console.error(
        erroEmissao,
      );

      setErro(
        obterMensagemErro(
          erroEmissao,
        ),
      );
    }
    finally {
      setEmitindoId(
        null,
      );
    }
  }

  async function excluirRascunho(
    prescricao:
      PrescricaoOdontologica,
  ) {
    if (
      prescricao.status !==
      "RASCUNHO"
    ) {
      setErro(
        "Somente prescrições em rascunho podem ser excluídas.",
      );

      return;
    }

    const confirmou = await confirmarInterno({
      titulo: "Excluir definitivamente este rascunho?",
      texto: "Esta operação não poderá ser desfeita.",
      confirmar: "Excluir rascunho",
      perigo: true,
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setExcluindoId(
        prescricao.id,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      await excluirRascunhoPrescricaoOdontologica(
        pacienteId,
        prescricao.id,
      );

      setPrescricoes(
        (
          prescricoesAtuais,
        ) =>
          prescricoesAtuais.filter(
            (
              item,
            ) =>
              item.id !==
              prescricao.id,
          ),
      );

      if (
        rascunhoEmEdicao?.id ===
        prescricao.id
      ) {
        setRascunhoEmEdicao(
          null,
        );
      }

      setSucesso(
        "Rascunho excluído com sucesso.",
      );
    }
    catch (
      erroExclusao
    ) {
      console.error(
        erroExclusao,
      );

      setErro(
        obterMensagemErro(
          erroExclusao,
        ),
      );
    }
    finally {
      setExcluindoId(
        null,
      );
    }
  }

  function selecionarTipo(
    tipo:
      TipoPrescricaoOdontologica,
  ) {
    setTipoSelecionado(
      tipo,
    );

    setRascunhoEmEdicao(
      null,
    );

    setBuscaHistorico(
      "",
    );

    setErro(
      "",
    );

    setSucesso(
      "",
    );
  }
  function abrirRascunhoParaEdicao(
    prescricao:
      PrescricaoOdontologica,
  ) {
    const tipoEditavel =
      prescricao.tipo ===
        "RECEITA" ||
      prescricao.tipo ===
        "FORMULA" ||
      prescricao.tipo ===
        "EXAME_CIRURGIA" ||
      prescricao.tipo ===
        "ATESTADO";

    if (
      prescricao.status !==
        "RASCUNHO" ||
      !tipoEditavel
    ) {
      return;
    }

    setTipoSelecionado(
      prescricao.tipo,
    );

    setRascunhoEmEdicao(
      prescricao,
    );

    const seletorEditor =
      prescricao.tipo ===
        "FORMULA"
        ? ".editor-formula-odontologica"
        : prescricao.tipo ===
            "EXAME_CIRURGIA"
          ? ".editor-exames-cirurgias-odontologicos"
          : prescricao.tipo ===
              "ATESTADO"
            ? ".editor-atestado-odontologico"
            : ".editor-receita-odontologica";

    window.setTimeout(
      () => {
        document
          .querySelector(
            seletorEditor,
          )
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
      },
      0,
    );
  }

  const alertas =
    contexto
      ?.alertasClinicos
      .alertas ??
    [];

  const tipoAtivo =
    tiposPrescricao.find(
      (
        tipo,
      ) =>
        tipo.valor ===
        tipoSelecionado,
    ) ??
    tiposPrescricao[0];

  const nomePaciente =
    contexto
      ?.paciente
      .nome ||
    pacienteNome ||
    "Paciente";

  if (carregando) {
    return (
      <section className="prescritor-odontologico prescritor-odontologico--carregando">
        <FiRefreshCw className="prescritor-icone-girando" />

        <strong>
          Carregando Prescritor Odontológico
        </strong>

        <span>
          Consultando dados clínicos, alertas e histórico.
        </span>
      </section>
    );
  }

  if (
    erro &&
    !contexto
  ) {
    return (
      <section className="prescritor-odontologico prescritor-odontologico--erro">
        <FiAlertTriangle />

        <h2>
          Não foi possível abrir o prescritor
        </h2>

        <p>
          {erro}
        </p>

        <button
          type="button"
          onClick={() =>
            void carregarDados()
          }
        >
          <FiRefreshCw />
          Tentar novamente
        </button>
      </section>
    );
  }

  return (
    <section className="prescritor-odontologico">
      <header className="prescritor-cabecalho">
        <div className="prescritor-cabecalho-conteudo">
          <span className="prescritor-etiqueta">
            Prescritor clínico
          </span>

          <h2>
            Prescrições odontológicas
          </h2>

          <p>
            Emita receitas, fórmulas, solicitações e atestados
            com os dados clínicos de {nomePaciente}.
          </p>
        </div>

        <button
          type="button"
          className="prescritor-atualizar"
          disabled={
            atualizando
          }
          onClick={() =>
            void carregarDados(
              true,
            )
          }
        >
          <FiRefreshCw
            className={
              atualizando
                ? "prescritor-icone-girando"
                : ""
            }
          />

          {atualizando
            ? "Atualizando"
            : "Atualizar"}
        </button>
      </header>

      {erro && (
        <div className="prescritor-aviso-erro">
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}

      {sucesso && (
        <div className="prescritor-aviso-sucesso">
          <FiCheckCircle />

          <span>
            {sucesso}
          </span>
        </div>
      )}

      <section className="prescritor-contexto-grid">
        <article className="prescritor-contexto-card">
          <span className="prescritor-contexto-icone">
            <FiUser />
          </span>

          <div>
            <small>
              Paciente
            </small>

            <strong>
              {nomePaciente}
            </strong>

            <p>
              {contexto
                ?.paciente
                .cpf ||
                "CPF não informado"}
            </p>
          </div>
        </article>

        <article className="prescritor-contexto-card">
          <span className="prescritor-contexto-icone">
            <FiShield />
          </span>

          <div>
            <small>
              Profissional responsável
            </small>

            <strong>
              {nomeProfissionalExibicao(
                (contexto?.profissionais ?? []).find(
                  (item) => item.id === profissionalPrescritorId,
                ) || contexto?.profissional,
              )}
            </strong>

            <p>
              {obterRegistroProfissional(
                contexto,
              )}
            </p>

            <label>
              <span>Profissional prescritor</span>
              <select
                value={profissionalPrescritorId}
                onChange={(evento) =>
                  setProfissionalPrescritorId(evento.target.value)
                }
              >
                <option value="">
                  Selecione o profissional prescritor
                </option>
                {(contexto?.profissionais ?? []).map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                    {profissional.semLogin ? " (sem login)" : ""}
                    {profissional.registroCompleto === false
                      ? " — registro incompleto"
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            {(contexto?.profissionais ?? []).length === 0 && (
              <AvisoSemProfissionais
                mensagem={contexto?.mensagemProfissionaisVazio}
                areaRotulo="Odontologia"
              />
            )}
          </div>
        </article>

        <article className="prescritor-contexto-card">
          <span className="prescritor-contexto-icone">
            {contexto
              ?.alertasClinicos
              .anamneseDisponivel ? (
              <FiCheckCircle />
            ) : (
              <FiAlertTriangle />
            )}
          </span>

          <div>
            <small>
              Anamnese odontológica
            </small>

            <strong>
              {contexto
                ?.alertasClinicos
                .anamneseDisponivel
                ? "Disponível"
                : "Não localizada"}
            </strong>

            <p>
              {contexto
                ?.alertasClinicos
                .anamneseDisponivel
                ? `Versão ${
                    contexto
                      .alertasClinicos
                      .versaoAnamnese ??
                    "-"
                  }`
                : "Revise antes de emitir"}
            </p>
          </div>
        </article>
      </section>

      {alertas.length > 0 && (
        <section className="prescritor-alertas">
          <header>
            <div>
              <FiAlertTriangle />

              <span>
                Alertas clínicos
              </span>
            </div>

            <strong>
              {alertas.length}
            </strong>
          </header>

          <div className="prescritor-alertas-lista">
            {alertas.map(
              (
                alerta,
              ) => (
                <article
                  key={
                    alerta.codigo
                  }
                  className={
                    `prescritor-alerta prescritor-alerta--${
                      alerta.nivel
                        .toLocaleLowerCase(
                          "pt-BR",
                        )
                    }`
                  }
                >
                  <span>
                    {alerta.nivel}
                  </span>

                  <div>
                    <strong>
                      {alerta.titulo}
                    </strong>

                    {alerta.descricao && (
                      <p>
                        {alerta.descricao}
                      </p>
                    )}
                  </div>
                </article>
              ),
            )}
          </div>
        </section>
      )}

      <section className="prescritor-emissao">
        <header className="prescritor-secao-cabecalho">
          <div>
            <span>
              Nova emissão
            </span>

            <h3>
              O que deseja preparar?
            </h3>

            <p>
              Selecione o tipo de documento clínico para iniciar.
            </p>
          </div>
        </header>

        <div className="prescritor-tipos-grid">
          {tiposPrescricao.map(
            (
              tipo,
            ) => {
              const ativo =
                tipoSelecionado ===
                tipo.valor;

              const Icone =
                tipo.Icone;

              return (
                <button
                  key={
                    tipo.valor
                  }
                  type="button"
                  className={
                    ativo
                      ? "prescritor-tipo-card prescritor-tipo-card--ativo"
                      : "prescritor-tipo-card"
                  }
                  aria-pressed={
                    ativo
                  }
                  onClick={() =>
                    selecionarTipo(
                      tipo.valor,
                    )
                  }
                >
                  <span className="prescritor-tipo-icone">
                    <Icone />
                  </span>

                  <span className="prescritor-tipo-conteudo">
                    <small>
                      {tipo.rotulo}
                    </small>

                    <strong>
                      {tipo.titulo}
                    </strong>

                    <p>
                      {tipo.descricao}
                    </p>
                  </span>

                  <span className="prescritor-tipo-indicador">
                    {ativo
                      ? "Selecionado"
                      : "Selecionar"}
                  </span>
                </button>
              );
            },
          )}
        </div>

        {tipoSelecionado === "RECEITA" ? (
          <EditorReceitaOdontologica
            key={
              rascunhoEmEdicao?.id ||
              "nova-receita"
            }
            pacienteId={
              pacienteId
            }
            prescricaoInicial={
              rascunhoEmEdicao
            }
            aoCancelarEdicao={() =>
              setRascunhoEmEdicao(
                null,
              )
            }
            aoSalvar={() => {
              setRascunhoEmEdicao(
                null,
              );

              void carregarDados(
                true,
              );
            }}
          />
        ) : tipoSelecionado === "FORMULA" ? (
          <EditorFormulaOdontologica
            key={
              rascunhoEmEdicao?.id ||
              "nova-formula"
            }
            pacienteId={
              pacienteId
            }
            prescricaoInicial={
              rascunhoEmEdicao
            }
            aoCancelarEdicao={() =>
              setRascunhoEmEdicao(
                null,
              )
            }
            aoSalvar={() => {
              setRascunhoEmEdicao(
                null,
              );

              void carregarDados(
                true,
              );
            }}
          />
        ) : tipoSelecionado === "EXAME_CIRURGIA" ? (
          <EditorExamesCirurgiasOdontologicos
            key={
              rascunhoEmEdicao?.id ||
              "nova-solicitacao-exames-cirurgias"
            }
            pacienteId={
              pacienteId
            }
            prescricaoInicial={
              rascunhoEmEdicao
            }
            aoCancelarEdicao={() =>
              setRascunhoEmEdicao(
                null,
              )
            }
            aoSalvar={() => {
              setRascunhoEmEdicao(
                null,
              );

              void carregarDados(
                true,
              );
            }}
          />
        ) : tipoSelecionado === "ATESTADO" ? (
          <EditorAtestadoOdontologico
            key={
              rascunhoEmEdicao?.id ||
              "novo-atestado"
            }
            pacienteId={
              pacienteId
            }
            prescricaoInicial={
              rascunhoEmEdicao
            }
            aoCancelarEdicao={() =>
              setRascunhoEmEdicao(
                null,
              )
            }
            aoSalvar={() => {
              setRascunhoEmEdicao(
                null,
              );

              void carregarDados(
                true,
              );
            }}
          />
        ) : (
          <div className="prescritor-selecao-atual">
            <div>
              <tipoAtivo.Icone />

              <span>
                Tipo selecionado
              </span>

              <strong>
                {tipoAtivo.titulo}
              </strong>
            </div>

            <p>
              O editor estruturado de {tipoAtivo.titulo.toLocaleLowerCase(
                "pt-BR",
              )} será conectado em uma próxima etapa.
            </p>
          </div>
        )}
      </section>

      <section className="prescritor-resumo-grid">
        <article>
          <span>
            Total
          </span>

          <strong>
            {resumo.total}
          </strong>

          <small>
            prescrições registradas
          </small>
        </article>

        <article>
          <span>
            Rascunhos
          </span>

          <strong>
            {resumo.rascunhos}
          </strong>

          <small>
            aguardando conclusão
          </small>
        </article>

        <article>
          <span>
            Emitidas
          </span>

          <strong>
            {resumo.emitidas}
          </strong>

          <small>
            documentos emitidos
          </small>
        </article>

        <article>
          <span>
            Assinadas
          </span>

          <strong>
            {resumo.assinadas}
          </strong>

          <small>
            assinaturas concluídas
          </small>
        </article>
      </section>

      <section className="prescritor-historico">
        <header className="prescritor-secao-cabecalho prescritor-secao-cabecalho--historico">
          <div>
            <span>
              Histórico clínico
            </span>

            <h3>
              {nomesTipos[
                tipoSelecionado
              ]} do paciente
            </h3>

            <p>
              Consulte rascunhos, emissões e documentos assinados.
            </p>
          </div>

          <label className="prescritor-busca">
            <FiSearch />

            <input
              type="search"
              value={
                buscaHistorico
              }
              onChange={(
                evento,
              ) =>
                setBuscaHistorico(
                  evento.target
                    .value,
                )
              }
              placeholder="Buscar no histórico"
            />
          </label>
        </header>

        {prescricoesFiltradas.length ===
        0 ? (
          <div className="prescritor-historico-vazio">
            <FiFileText />

            <strong>
              {prescricoesDoTipo.length ===
              0
                ? "Nenhuma prescrição registrada"
                : "Nenhum resultado encontrado"}
            </strong>

            <p>
              {prescricoesDoTipo.length ===
              0
                ? "As novas prescrições aparecerão aqui com status e histórico."
                : "Altere o termo utilizado na busca."}
            </p>
          </div>
        ) : (
          <div className="prescritor-historico-lista">
            {prescricoesFiltradas.map(
              (
                prescricao,
              ) => (
                <article
                  key={
                    prescricao.id
                  }
                  className="prescritor-historico-item"
                >
                  <div className="prescritor-historico-icone">
                    <FiFileText />
                  </div>

                  <div className="prescritor-historico-conteudo">
                    <div>
                      <span>
                        {nomesTipos[
                          prescricao.tipo
                        ]}
                      </span>

                      <strong>
                        {prescricao.titulo ||
                          nomesTipos[
                            prescricao.tipo
                          ]}
                      </strong>
                    </div>

                    <p>
                      {`${prescricao.itens.length} ${prescricao.itens.length === 1 ? "item" : "itens"}`}
                      {" • "}
                      Atualizada em{" "}
                      {formatarDataHora(
                        prescricao.updatedAt,
                      )}
                    </p>
                    {prescricao.status ===
                      "RASCUNHO" && (
                      <div className="prescritor-historico-acoes">
                        {(prescricao.tipo ===
                          "RECEITA" ||
                          prescricao.tipo ===
                            "FORMULA" ||
                          prescricao.tipo ===
                            "EXAME_CIRURGIA" ||
                          prescricao.tipo ===
                            "ATESTADO") && (
                          <button
                            type="button"
                            className="prescritor-historico-editar"
                            disabled={
                              excluindoId ===
                              prescricao.id
                            }
                            onClick={() =>
                              abrirRascunhoParaEdicao(
                                prescricao,
                              )
                            }
                          >
                            <FiEdit3 />
                            Abrir e editar
                          </button>
                        )}

                        {(prescricao.tipo ===
                          "RECEITA" ||
                          prescricao.tipo ===
                            "FORMULA" ||
                          prescricao.tipo ===
                            "EXAME_CIRURGIA" ||
                          prescricao.tipo ===
                            "ATESTADO") && (
                          <button
                            type="button"
                            className="prescritor-historico-editar prescritor-historico-emitir"
                            disabled={
                              emitindoId ===
                                prescricao.id ||
                              excluindoId ===
                                prescricao.id
                            }
                            onClick={() =>
                              void emitirDocumento(
                                prescricao,
                              )
                            }
                          >
                            <FiSend />

                            {emitindoId ===
                            prescricao.id
                              ? "Emitindo..."
                              : prescricao.tipo ===
                                  "RECEITA"
                                ? "Emitir receita"
                                : prescricao.tipo ===
                                    "FORMULA"
                                  ? "Emitir fórmula"
                                  : prescricao.tipo ===
                                      "EXAME_CIRURGIA"
                                    ? "Emitir solicitação"
                                    : "Emitir atestado"}
                          </button>
                        )}

                        <button
                          type="button"
                          className="prescritor-historico-excluir"
                          disabled={
                            excluindoId ===
                            prescricao.id
                          }
                          onClick={() =>
                            void excluirRascunho(
                              prescricao,
                            )
                          }
                        >
                          <FiTrash2 />

                          {excluindoId ===
                          prescricao.id
                            ? "Excluindo..."
                            : "Excluir"}
                        </button>
                      </div>
                    )}
                    {prescricao.status ===
                      "EMITIDA" &&
                      prescricao.documentoEmitido
                        ?.conteudoHtml && (
                        <div className="prescritor-historico-acoes">
                          <button
                            type="button"
                            className="prescritor-historico-editar prescritor-historico-emitir"
                            disabled={
                              assinandoId ===
                                prescricao.id ||
                              baixandoPdfId ===
                                prescricao.id
                            }
                            onClick={() =>
                              void assinarDocumentoPrescritor(
                                prescricao,
                              )
                            }
                          >
                            <FiShield />

                            {assinandoId ===
                            prescricao.id
                              ? "Assinando..."
                              : "Assinar digitalmente"}
                          </button>

                          <button
                            type="button"
                            className="prescritor-historico-editar prescritor-historico-pdf"
                            disabled={
                              baixandoPdfId ===
                                prescricao.id ||
                              assinandoId ===
                                prescricao.id
                            }
                            onClick={() =>
                              void baixarPdfDocumento(
                                prescricao,
                              )
                            }
                          >
                            <FiDownload />

                            {baixandoPdfId ===
                            prescricao.id
                              ? "Gerando PDF..."
                              : "Baixar PDF"}
                          </button>
                        </div>
                      )}

                    {prescricao.status ===
                      "ASSINADA" &&
                      prescricao.documentoEmitido && (
                        <div className="prescritor-historico-acoes">
                          <button
                            type="button"
                            className="prescritor-historico-editar prescritor-historico-pdf"
                            disabled={
                              baixandoPdfId ===
                              prescricao.id
                            }
                            onClick={() =>
                              void baixarPdfAssinadoPrescritor(
                                prescricao,
                              )
                            }
                          >
                            <FiDownload />

                            {baixandoPdfId ===
                            prescricao.id
                              ? "Baixando..."
                              : "Baixar PDF assinado"}
                          </button>
                        </div>
                      )}
                  </div>

                  <span

                    className={
                      `prescritor-status prescritor-status--${
                        prescricao.status
                          .toLocaleLowerCase(
                            "pt-BR",
                          )
                      }`
                    }
                  >
                    <FiClock />

                    {nomesStatus[
                      prescricao.status
                    ]}
                  </span>
                </article>
              ),
            )}
          </div>
        )}
      </section>
    </section>
  );
}

export default PrescritorOdontologico;