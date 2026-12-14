import axios from "axios";

import {
  useEffect,
  useState,
} from "react";

import {
  FiCheckCircle,
  FiEdit3,
  FiFileText,
  FiSave,
  FiX,
} from "react-icons/fi";

import {
  atualizarRascunhoPrescricaoOdontologica,
  criarRascunhoPrescricaoOdontologica,
} from "../../../../../services/prescritor-odontologico";

import type {
  CriarPrescricaoOdontologicaInput,
  PrescricaoOdontologica,
} from "../../../../../types/prescritor-odontologico";

import "./editor-formula-odontologica.css";

interface EditorFormulaOdontologicaProps {
  pacienteId:
    string;

  prescricaoInicial?:
    PrescricaoOdontologica |
    null;

  aoCancelarEdicao?:
    () => void;

  aoSalvar?:
    (
      prescricao:
        PrescricaoOdontologica,
    ) => void;
}

function textoInicial(
  valor:
    string |
    null |
    undefined,
) {
  return String(
    valor ??
    "",
  );
}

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
      erro.response
        ?.data as
      | {
          erro?: string;
          mensagem?: string;
        }
      | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message ||
      "Não foi possível salvar a Fórmula Odontológica."
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível salvar a Fórmula Odontológica.";
}

export default function EditorFormulaOdontologica({
  pacienteId,
  prescricaoInicial =
    null,
  aoCancelarEdicao,
  aoSalvar,
}: EditorFormulaOdontologicaProps) {
  const [
    titulo,
    setTitulo,
  ] =
    useState(
      "",
    );

  const [
    nomeFormula,
    setNomeFormula,
  ] =
    useState(
      "",
    );

  const [
    composicao,
    setComposicao,
  ] =
    useState(
      "",
    );

  const [
    modoUso,
    setModoUso,
  ] =
    useState(
      "",
    );

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      "",
    );

  const [
    salvando,
    setSalvando,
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

  const editando =
    prescricaoInicial
      ?.status ===
        "RASCUNHO" &&
    prescricaoInicial
      ?.tipo ===
        "FORMULA";

  useEffect(
    () => {
      const itemFormula =
        prescricaoInicial
          ?.itens
          ?.find(
            (
              item,
            ) =>
              item.tipo ===
              "FORMULA",
          ) ??
        prescricaoInicial
          ?.itens
          ?.[0];

      setTitulo(
        textoInicial(
          prescricaoInicial
            ?.titulo,
        ),
      );

      setNomeFormula(
        textoInicial(
          itemFormula
            ?.nome,
        ),
      );

      setComposicao(
        textoInicial(
          prescricaoInicial
            ?.conteudoLivre,
        ),
      );

      setModoUso(
        textoInicial(
          itemFormula
            ?.instrucoes,
        ),
      );

      setObservacoes(
        textoInicial(
          prescricaoInicial
            ?.observacoes ??
          itemFormula
            ?.observacoes,
        ),
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );
    },
    [
      prescricaoInicial,
    ],
  );

  async function salvarFormula() {
    const nomeNormalizado =
      nomeFormula.trim();

    const composicaoNormalizada =
      composicao.trim();

    if (
      !nomeNormalizado
    ) {
      setErro(
        "Informe o nome ou a identificação da fórmula.",
      );

      return;
    }

    if (
      !composicaoNormalizada
    ) {
      setErro(
        "Informe a composição completa da fórmula.",
      );

      return;
    }

    const tituloNormalizado =
      titulo.trim() ||
      nomeNormalizado ||
      "Fórmula odontológica";

    const modoUsoNormalizado =
      modoUso.trim();

    const observacoesNormalizadas =
      observacoes.trim();

    const dados:
      CriarPrescricaoOdontologicaInput =
      {
        tipo:
          "FORMULA",

        titulo:
          tituloNormalizado,

        conteudoLivre:
          composicaoNormalizada,

        observacoes:
          observacoesNormalizadas ||
          null,

        itens: [
          {
            tipo:
              "FORMULA",

            ordem:
              0,

            nome:
              nomeNormalizado,

            instrucoes:
              modoUsoNormalizado ||
              null,

            observacoes:
              observacoesNormalizadas ||
              null,
          },
        ],
      };

    try {
      setSalvando(
        true,
      );

      setErro(
        "",
      );

      setSucesso(
        "",
      );

      const resposta =
        editando &&
        prescricaoInicial
          ? await atualizarRascunhoPrescricaoOdontologica(
              pacienteId,
              prescricaoInicial.id,
              dados,
            )
          : await criarRascunhoPrescricaoOdontologica(
              pacienteId,
              dados,
            );

      setSucesso(
        resposta.mensagem ||
        (
          editando
            ? "Rascunho da fórmula atualizado com sucesso."
            : "Fórmula salva como rascunho com sucesso."
        ),
      );

      aoSalvar?.(
        resposta.prescricao,
      );
    }
    catch (
      erroSalvar
    ) {
      console.error(
        erroSalvar,
      );

      setErro(
        obterMensagemErro(
          erroSalvar,
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  return (
    <section className="editor-formula-odontologica">
      <header className="editor-formula-cabecalho">
        <div className="editor-formula-icone">
          {editando ? (
            <FiEdit3 />
          ) : (
            <FiFileText />
          )}
        </div>

        <div>
          <span>
            Manipulação e composição
          </span>

          <h3>
            {editando
              ? "Editar Fórmula Odontológica"
              : "Cadastrar Fórmula Odontológica"}
          </h3>

          <p>
            Registre a composição, as orientações de uso e as observações clínicas.
          </p>
        </div>
      </header>

      {erro && (
        <div role="alert" className="editor-formula-mensagem editor-formula-mensagem--erro">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="editor-formula-mensagem editor-formula-mensagem--sucesso">
          <FiCheckCircle />

          {sucesso}
        </div>
      )}

      <div className="editor-formula-grid">
        <label className="editor-formula-campo editor-formula-campo--amplo">
          <span>
            Título do documento
          </span>

          <input
            type="text"
            value={
              titulo
            }
            maxLength={
              200
            }
            placeholder="Ex.: Fórmula para controle de sensibilidade"
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setTitulo(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-formula-campo editor-formula-campo--amplo">
          <span>
            Nome ou identificação da fórmula *
          </span>

          <input
            type="text"
            value={
              nomeFormula
            }
            maxLength={
              500
            }
            placeholder="Ex.: Gel dessensibilizante manipulado"
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setNomeFormula(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-formula-campo editor-formula-campo--amplo">
          <span>
            Composição completa *
          </span>

          <textarea
            value={
              composicao
            }
            rows={
              8
            }
            placeholder={
              [
                "Informe cada componente e sua concentração.",
                "",
                "Exemplo:",
                "Nitrato de potássio 5%",
                "Fluoreto de sódio 2%",
                "Gel base q.s.p. 30 g",
              ].join(
                "\n",
              )
            }
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setComposicao(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-formula-campo editor-formula-campo--amplo">
          <span>
            Modo de usar
          </span>

          <textarea
            value={
              modoUso
            }
            rows={
              4
            }
            placeholder="Descreva a frequência, duração e forma de aplicação."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setModoUso(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-formula-campo editor-formula-campo--amplo">
          <span>
            Observações clínicas
          </span>

          <textarea
            value={
              observacoes
            }
            rows={
              3
            }
            placeholder="Inclua orientações adicionais ou cuidados importantes."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setObservacoes(
                evento.target
                  .value,
              )
            }
          />
        </label>
      </div>

      <footer className="editor-formula-acoes">
        {editando && (
          <button
            type="button"
            className="editor-formula-cancelar"
            disabled={
              salvando
            }
            onClick={
              aoCancelarEdicao
            }
          >
            <FiX />

            Cancelar edição
          </button>
        )}

        <button
          type="button"
          className="editor-formula-salvar"
          disabled={
            salvando
          }
          onClick={() =>
            void salvarFormula()
          }
        >
          <FiSave />

          {salvando
            ? "Salvando..."
            : editando
              ? "Atualizar rascunho"
              : "Salvar como rascunho"}
        </button>
      </footer>
    </section>
  );
}