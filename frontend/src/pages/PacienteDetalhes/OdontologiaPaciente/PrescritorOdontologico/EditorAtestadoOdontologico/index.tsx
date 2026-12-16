import axios from "axios";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FiCheckCircle,
  FiEdit3,
  FiSave,
  FiShield,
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

import "./editor-atestado-odontologico.css";

const finalidadesAtestado = [
  "Comparecimento ao atendimento odontológico",
  "Afastamento de atividades",
  "Acompanhamento de paciente",
  "Atendimento e procedimento odontológico",
  "Outra finalidade",
] as const;

interface EditorAtestadoOdontologicoProps {
  pacienteId:
    string;

  // Prescritor selecionado na tela (varredura 11): sem ele o
  // atestado não salva rascunho incompleto em silêncio.
  profissionalPrescritorId?: string;

  prescricaoInicial?:
    PrescricaoOdontologica |
    null;

  aoCancelarEdicao?:
    () => void;

  // Reporta o payload a cada alteração: a prévia de Documentos
  // mostra o conteúdo real e a emissão direta usa o mesmo payload
  // (varredura 13, sem desvio pelo rascunho).
  aoAlterar?: (dados: CriarPrescricaoOdontologicaInput) => void;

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
      "Não foi possível salvar o atestado."
    );
  }

  if (
    erro instanceof Error
  ) {
    return erro.message;
  }

  return "Não foi possível salvar o atestado.";
}

export default function EditorAtestadoOdontologico({
  pacienteId,
  profissionalPrescritorId = "",
  prescricaoInicial =
    null,
  aoCancelarEdicao,
  aoAlterar,
  aoSalvar,
}: EditorAtestadoOdontologicoProps) {
  const [
    titulo,
    setTitulo,
  ] =
    useState(
      "",
    );

  const [
    finalidade,
    setFinalidade,
  ] =
    useState<string>(
      finalidadesAtestado[0],
    );

  const [
    periodo,
    setPeriodo,
  ] =
    useState(
      "",
    );

  const [
    textoAtestado,
    setTextoAtestado,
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
  // Clique duplo ao salvar não cria dois rascunhos (varredura 14).
  const salvandoRef = useRef(false);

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
        "ATESTADO";

  useEffect(
    () => {
      const itemAtestado =
        prescricaoInicial
          ?.itens
          ?.find(
            (
              item,
            ) =>
              item.tipo ===
              "ATESTADO",
          ) ??
        prescricaoInicial
          ?.itens?.[0];

      setTitulo(
        textoInicial(
          prescricaoInicial
            ?.titulo,
        ),
      );

      setFinalidade(
        textoInicial(
          itemAtestado
            ?.nome,
        ) ||
        finalidadesAtestado[0],
      );

      setPeriodo(
        textoInicial(
          itemAtestado
            ?.instrucoes,
        ),
      );

      setTextoAtestado(
        textoInicial(
          prescricaoInicial
            ?.conteudoLivre,
        ),
      );

      setObservacoes(
        textoInicial(
          prescricaoInicial
            ?.observacoes,
        ) ||
        textoInicial(
          itemAtestado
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

  function montarDados(): CriarPrescricaoOdontologicaInput {
    return {
      tipo: "ATESTADO",
      profissionalId:
        profissionalPrescritorId || prescricaoInicial?.profissionalId || null,
      titulo: titulo.trim() || "Atestado odontológico",
      conteudoLivre: textoAtestado.trim(),
      observacoes: observacoes.trim() || null,
      itens: [
        {
          tipo: "ATESTADO",
          ordem: 0,
          nome: finalidade.trim(),
          instrucoes: periodo.trim() || null,
          observacoes: observacoes.trim() || null,
        },
      ],
    };
  }

  useEffect(() => {
    aoAlterar?.(montarDados());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titulo, finalidade, periodo, textoAtestado, observacoes, profissionalPrescritorId]);

  async function salvarAtestado() {
    const profissionalId =
      profissionalPrescritorId || prescricaoInicial?.profissionalId || "";
    if (!profissionalId) {
      setErro(
        "Selecione o profissional prescritor responsável (no topo do prescritor) antes de salvar o atestado. Rascunho sem prescritor não é salvo, para não gerar documento incompleto.",
      );
      return;
    }
    if (
      !finalidade.trim()
    ) {
      setErro(
        "Informe a finalidade do atestado.",
      );

      return;
    }

    if (
      !textoAtestado.trim()
    ) {
      setErro(
        "Informe o texto que deverá constar no atestado.",
      );

      return;
    }

    const dados = montarDados();

    if (salvandoRef.current) return;
    salvandoRef.current = true;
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
            ? "Atestado atualizado com sucesso."
            : "Atestado salvo como rascunho com sucesso."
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
      salvandoRef.current = false;
      setSalvando(
        false,
      );
    }
  }

  return (
    <section className="editor-atestado-odontologico">
      <header className="editor-atestado-cabecalho">
        <div className="editor-atestado-icone">
          {editando ? (
            <FiEdit3 />
          ) : (
            <FiShield />
          )}
        </div>

        <div>
          <span>
            Documento clínico
          </span>

          <h3>
            {editando
              ? "Editar Atestado"
              : "Cadastrar Atestado"}
          </h3>

          <p>
            Registre a finalidade, o período informado e o conteúdo que será apresentado no documento.
          </p>
        </div>
      </header>

      {!profissionalPrescritorId && !prescricaoInicial?.profissionalId && (
        <div role="alert" className="editor-atestado-mensagem editor-atestado-mensagem--erro">
          Selecione o profissional prescritor responsável no topo do
          prescritor para poder salvar este atestado.
        </div>
      )}

      {erro && (
        <div role="alert" className="editor-atestado-mensagem editor-atestado-mensagem--erro">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="editor-atestado-mensagem editor-atestado-mensagem--sucesso">
          <FiCheckCircle />

          {sucesso}
        </div>
      )}

      <div className="editor-atestado-grid">
        <label className="editor-atestado-campo">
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
            placeholder="Ex.: Atestado odontológico"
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

        <label className="editor-atestado-campo">
          <span>
            Finalidade do atestado *
          </span>

          <select
            data-cadastro-rapido-ignorar="true"
            value={
              finalidade
            }
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setFinalidade(
                evento.target
                  .value,
              )
            }
          >
            {finalidadesAtestado.map(
              (
                opcao,
              ) => (
                <option
                  key={
                    opcao
                  }
                  value={
                    opcao
                  }
                >
                  {opcao}
                </option>
              ),
            )}
          </select>
        </label>

        <label className="editor-atestado-campo editor-atestado-campo--amplo">
          <span>
            Período, horário ou afastamento
          </span>

          <input
            type="text"
            value={
              periodo
            }
            maxLength={
              500
            }
            placeholder="Ex.: Compareceu das 09h às 11h ou deverá permanecer afastado por 2 dias."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setPeriodo(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-atestado-campo editor-atestado-campo--amplo">
          <span>
            Texto do atestado *
          </span>

          <textarea
            value={
              textoAtestado
            }
            rows={
              8
            }
            placeholder="Digite o texto completo que deverá constar no atestado."
            disabled={
              salvando
            }
            onChange={(
              evento,
            ) =>
              setTextoAtestado(
                evento.target
                  .value,
              )
            }
          />
        </label>

        <label className="editor-atestado-campo editor-atestado-campo--amplo">
          <span>
            Observações clínicas adicionais
          </span>

          <textarea
            value={
              observacoes
            }
            rows={
              3
            }
            placeholder="Inclua informações complementares relevantes para o documento."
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

      <aside className="editor-atestado-aviso">
        <FiShield />

        <div>
          <strong>
            Revise o conteúdo antes da emissão
          </strong>

          <span>
            Após a emissão definitiva, o documento não poderá mais ser editado ou excluído.
          </span>
        </div>
      </aside>

      <footer className="editor-atestado-acoes">
        {editando && (
          <button
            type="button"
            className="editor-atestado-cancelar"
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
          className="editor-atestado-salvar"
          disabled={
            salvando
          }
          onClick={() =>
            void salvarAtestado()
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