import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import axios from "axios";
import api from "../../../services/api";

import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiEdit2,
  FiFileText,
  FiLock,
  FiRefreshCw,
  FiSave,
  FiShield,
  FiSlash,
  FiTrash2,
  FiX,
} from "react-icons/fi";

import {
  atualizarEvolucaoPaciente,
  cancelarEvolucaoPaciente,
  criarEvolucaoPaciente,
  excluirRascunhoEvolucao,
  finalizarEvolucaoPaciente,
  listarEvolucoesPaciente,
} from "../../../services/evolucoes";

import type {
  EvolucaoClinica,
  EvolucaoFormData,
  StatusEvolucaoClinica,
  TipoEvolucaoClinica,
} from "../../../types/evolucao";

import type {
  Paciente,
} from "../../../types/paciente";

import AcoesPdfEvolucao from "./AcoesPdfEvolucao";
import "./prontuario-paciente.css";

interface ProntuarioPacienteProps {
  paciente: Paciente;

  onEvolucoesAtualizadas?: (
    evolucoes: EvolucaoClinica[],
  ) => void;
}

const nomesTipo: Record<
  TipoEvolucaoClinica,
  string
> = {
  AVALIACAO: "Avaliação",
  PROCEDIMENTO: "Procedimento",
  RETORNO: "Retorno",
  INTERCORRENCIA: "Intercorrência",
  OBSERVACAO: "Observação",
};

const nomesStatus: Record<
  StatusEvolucaoClinica,
  string
> = {
  RASCUNHO: "Rascunho",
  FINALIZADA: "Finalizada",
  ASSINADA: "Assinada",
  CANCELADA: "Cancelada",
};

function obterDataAtual() {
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
    .slice(
      0,
      10,
    );
}

function criarFormularioVazio():
  EvolucaoFormData {
  return {
    data:
      obterDataAtual(),

    tipo:
      "AVALIACAO",

    procedimentoId:
      "",

    quantidadeRealizada:
      "1.000",

    titulo:
      "",

    descricao:
      "",

    produtosUtilizados:
      "",

    fotos:
      "",

    observacoes:
      "",

    proximoRetorno:
      "",
  };
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return valor;
  }

  return data.toLocaleDateString(
    "pt-BR",
  );
}

function formatarDataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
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
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
  );
}

function extrairMensagemErro(
  erro: unknown,
  mensagemPadrao: string,
) {
  if (
    axios.isAxiosError<{
      erro?: string;
      mensagem?: string;
      message?: string;
    }>(
      erro,
    )
  ) {
    return (
      erro.response
        ?.data
        ?.erro ||
      erro.response
        ?.data
        ?.mensagem ||
      erro.response
        ?.data
        ?.message ||
      mensagemPadrao
    );
  }

  if (
    erro instanceof Error &&
    erro.message
  ) {
    return erro.message;
  }

  return mensagemPadrao;
}

function ProntuarioPaciente({
  paciente,
  onEvolucoesAtualizadas,
}: ProntuarioPacienteProps) {
  /*
   * EVOLUCAO_CLINICA_V2_COMPONENTE
   */

  const [
    evolucoes,
    setEvolucoes,
  ] =
    useState<EvolucaoClinica[]>(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<EvolucaoFormData>(
      criarFormularioVazio(),
    );

  const [procedimentos, setProcedimentos] = useState<Array<{ id: string; nome: string }>>([]);
  const [buscaProcedimento, setBuscaProcedimento] = useState("");

  useEffect(() => {
    if (
      formulario.tipo !== "PROCEDIMENTO"
    ) {
      setProcedimentos([]);
      return;
    }

    const abortController =
      new AbortController();
    const temporizador = window.setTimeout(
      () => {
        void api.get(
          "/procedimentos",
          {
            params: {
              pagina: 1,
              limite: 20,
              ...(buscaProcedimento.trim()
                ? { busca: buscaProcedimento.trim() }
                : {}),
            },
            signal: abortController.signal,
          },
        ).then((resposta) => {
          setProcedimentos(
            resposta.data.itens || resposta.data,
          );
        }).catch((erroBusca) => {
          if (!axios.isCancel(erroBusca)) {
            console.error(erroBusca);
            setProcedimentos([]);
          }
        });
      },
      300,
    );

    return () => {
      window.clearTimeout(temporizador);
      abortController.abort();
    };
  }, [buscaProcedimento, formulario.tipo]);

  useEffect(() => {
    if (formulario.tipo !== "PROCEDIMENTO") {
      return;
    }

    const procedimentoSelecionado =
      procedimentos.find(
        (item) =>
          item.nome === buscaProcedimento,
      );

    setFormulario((atual) => {
      const procedimentoId =
        procedimentoSelecionado?.id || "";

      return atual.procedimentoId === procedimentoId
        ? atual
        : {
            ...atual,
            procedimentoId,
          };
    });
  }, [buscaProcedimento, formulario.tipo, procedimentos]);

  const [
    evolucaoEmEdicao,
    setEvolucaoEmEdicao,
  ] =
    useState<string | null>(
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

  function atualizarLista(
    itens: EvolucaoClinica[],
  ) {
    setEvolucoes(
      itens,
    );

    onEvolucoesAtualizadas?.(
      itens,
    );
  }

  async function carregarEvolucoes(
    mostrarCarregamento =
      true,
  ) {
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
        await listarEvolucoesPaciente(
          paciente.id,
        );

      atualizarLista(
        itens,
      );
    }
    catch (erroCarregamento) {
      console.error(
        erroCarregamento,
      );

      setErro(
        extrairMensagemErro(
          erroCarregamento,
          "Não foi possível carregar o prontuário.",
        ),
      );
    }
    finally {
      if (
        mostrarCarregamento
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

      setEvolucaoEmEdicao(
        null,
      );

      void carregarEvolucoes();
    },
    [
      paciente.id,
    ],
  );

  function limparAvisos() {
    setMensagem(
      "",
    );

    setErro(
      "",
    );
  }

  function limparFormulario() {
    setBuscaProcedimento("");
    setFormulario(
      criarFormularioVazio(),
    );

    setEvolucaoEmEdicao(
      null,
    );

    limparAvisos();
  }

  function alterarCampo<
    Campo extends keyof EvolucaoFormData,
  >(
    campo: Campo,
    valor: EvolucaoFormData[Campo],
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

  async function salvarEvolucao(
    evento:
      FormEvent,
  ) {
    evento.preventDefault();

    if (
      formulario
        .descricao
        .trim()
        .length <
      3
    ) {
      setErro(
        "Informe uma descrição clínica com pelo menos 3 caracteres.",
      );

      return;
    }

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      if (
        evolucaoEmEdicao
      ) {
        await atualizarEvolucaoPaciente(
          evolucaoEmEdicao,
          formulario,
        );

        setMensagem(
          "Rascunho atualizado com sucesso.",
        );
      }
      else {
        await criarEvolucaoPaciente(
          paciente.id,
          formulario,
        );

        setMensagem(
          "Evolução salva como rascunho.",
        );
      }

      setFormulario(
        criarFormularioVazio(),
      );

      setEvolucaoEmEdicao(
        null,
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroSalvamento) {
      console.error(
        erroSalvamento,
      );

      setErro(
        extrairMensagemErro(
          erroSalvamento,
          "Não foi possível salvar a evolução clínica.",
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  function editarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser editadas.",
      );

      return;
    }

    limparAvisos();

    setEvolucaoEmEdicao(
      evolucao.id,
    );

    setBuscaProcedimento(
      procedimentos.find((item) => item.id === evolucao.procedimentoId)?.nome || "",
    );

    setFormulario({
      data:
        evolucao.data.slice(
          0,
          10,
        ),

      tipo:
        evolucao.tipo,

      procedimentoId:
        evolucao.procedimentoId || "",

      quantidadeRealizada:
        evolucao.quantidadeRealizada || "1.000",

      titulo:
        evolucao.titulo ||
        "",

      descricao:
        evolucao.descricao,

      produtosUtilizados:
        evolucao.produtosUtilizados ||
        "",

      fotos:
        evolucao.fotos ||
        "",

      observacoes:
        evolucao.observacoes ||
        "",

      proximoRetorno:
        evolucao.proximoRetorno
          ?.slice(
            0,
            10,
          ) ||
        "",
    });

    window.scrollTo({
      top:
        0,

      behavior:
        "smooth",
    });
  }

  async function excluirEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser excluídas.",
      );

      return;
    }

    const confirmou =
      window.confirm(
        [
          "Excluir este rascunho?",
          "",
          "Esta ação não poderá ser desfeita.",
        ].join(
          "\n",
        ),
      );

    if (!confirmou) {
      return;
    }

    try {
      setProcessandoId(
        evolucao.id,
      );

      limparAvisos();

      await excluirRascunhoEvolucao(
        evolucao.id,
      );

      if (
        evolucaoEmEdicao ===
        evolucao.id
      ) {
        setFormulario(
          criarFormularioVazio(),
        );

        setEvolucaoEmEdicao(
          null,
        );
      }

      setMensagem(
        "Rascunho excluído com sucesso.",
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroExclusao) {
      console.error(
        erroExclusao,
      );

      setErro(
        extrairMensagemErro(
          erroExclusao,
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

  async function finalizarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "RASCUNHO"
    ) {
      setErro(
        "Somente evoluções em rascunho podem ser finalizadas.",
      );

      return;
    }

    const confirmou =
      window.confirm(
        [
          "Finalizar esta evolução clínica?",
          "",
          "Após a finalização, ela não poderá mais ser editada ou excluída.",
        ].join(
          "\n",
        ),
      );

    if (!confirmou) {
      return;
    }

    try {
      setProcessandoId(
        evolucao.id,
      );

      limparAvisos();

      await finalizarEvolucaoPaciente(
        evolucao.id,
      );

      if (
        evolucaoEmEdicao ===
        evolucao.id
      ) {
        setFormulario(
          criarFormularioVazio(),
        );

        setEvolucaoEmEdicao(
          null,
        );
      }

      setMensagem(
        "Evolução finalizada e protegida.",
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroFinalizacao) {
      console.error(
        erroFinalizacao,
      );

      setErro(
        extrairMensagemErro(
          erroFinalizacao,
          "Não foi possível finalizar a evolução.",
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  async function cancelarEvolucao(
    evolucao:
      EvolucaoClinica,
  ) {
    if (
      evolucao.status !==
        "FINALIZADA" &&
      evolucao.status !==
        "ASSINADA"
    ) {
      setErro(
        "Somente evoluções finalizadas ou assinadas podem ser canceladas.",
      );

      return;
    }

    const motivo =
      window.prompt(
        "Informe o motivo do cancelamento:",
      );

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
        "Informe um motivo com pelo menos 5 caracteres.",
      );

      return;
    }

    const confirmou =
      window.confirm(
        [
          "Confirmar o cancelamento?",
          "",
          "O registro permanecerá preservado no histórico clínico.",
        ].join(
          "\n",
        ),
      );

    if (!confirmou) {
      return;
    }

    try {
      setProcessandoId(
        evolucao.id,
      );

      limparAvisos();

      await cancelarEvolucaoPaciente(
        evolucao.id,
        motivoNormalizado,
      );

      setMensagem(
        "Evolução cancelada e preservada no histórico.",
      );

      await carregarEvolucoes(
        false,
      );
    }
    catch (erroCancelamento) {
      console.error(
        erroCancelamento,
      );

      setErro(
        extrairMensagemErro(
          erroCancelamento,
          "Não foi possível cancelar a evolução.",
        ),
      );
    }
    finally {
      setProcessandoId(
        null,
      );
    }
  }

  return (
    <section className="evolucao-v2">
      <header className="evolucao-v2__cabecalho">
        <div>
          <span className="evolucao-v2__rotulo">
            Prontuário eletrônico
          </span>

          <h2>
            Evolução clínica
          </h2>

          <p>
            Histórico clínico de{" "}
            {paciente.nome ||
              "paciente não identificado"}.
          </p>
        </div>

        <button
          type="button"
          className="evolucao-v2__atualizar"
          onClick={() =>
            void carregarEvolucoes()
          }
          disabled={
            carregando
          }
        >
          <FiRefreshCw />

          Atualizar
        </button>
      </header>

      {mensagem && (
        <div className="evolucao-v2__aviso evolucao-v2__aviso--sucesso">
          <FiCheckCircle />

          <span>
            {mensagem}
          </span>

          <button
            type="button"
            aria-label="Fechar mensagem"
            onClick={() =>
              setMensagem("")
            }
          >
            <FiX />
          </button>
        </div>
      )}

      {erro && (
        <div className="evolucao-v2__aviso evolucao-v2__aviso--erro">
          <FiAlertCircle />

          <span>
            {erro}
          </span>

          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() =>
              setErro("")
            }
          >
            <FiX />
          </button>
        </div>
      )}

      <div className="evolucao-v2__layout">
        <section className="evolucao-v2__cartao">
          <div className="evolucao-v2__titulo-secao">
            <div>
              <span>
                {evolucaoEmEdicao
                  ? "Rascunho selecionado"
                  : "Novo registro"}
              </span>

              <h3>
                {evolucaoEmEdicao
                  ? "Editar evolução"
                  : "Nova evolução clínica"}
              </h3>
            </div>

            {evolucaoEmEdicao && (
              <button
                type="button"
                className="evolucao-v2__botao evolucao-v2__botao--secundario"
                onClick={
                  limparFormulario
                }
              >
                <FiX />

                Cancelar edição
              </button>
            )}
          </div>

          <form
            onSubmit={
              salvarEvolucao
            }
          >
            <div className="evolucao-v2__grade">
              <label>
                <span>
                  Data da evolução
                </span>

                <input
                  type="date"
                  required
                  value={
                    formulario.data
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "data",
                      evento.target.value,
                    )
                  }
                />
              </label>

              {formulario.tipo === "PROCEDIMENTO" && <>
                <label>
                  <span>Procedimento realizado *</span>
                  <input
                    required
                    list="evolucao-procedimentos-opcoes"
                    value={buscaProcedimento}
                    placeholder="Digite para buscar o procedimento"
                    onChange={(evento) => {
                      const nome = evento.target.value;
                      setBuscaProcedimento(nome);
                      alterarCampo("procedimentoId", procedimentos.find((item) => item.nome === nome)?.id || "");
                    }}
                  />
                  <datalist id="evolucao-procedimentos-opcoes">
                    {procedimentos.map((procedimento) => <option key={procedimento.id} value={procedimento.nome} />)}
                  </datalist>
                </label>
                <label>
                  <span>Quantidade realizada *</span>
                  <input type="number" required min="0.001" step="0.001" value={formulario.quantidadeRealizada} onChange={(evento) => alterarCampo("quantidadeRealizada", evento.target.value)} />
                </label>
              </>}

              <label>
                <span>
                  Tipo de registro
                </span>

                <select
                  value={
                    formulario.tipo
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "tipo",
                      evento.target
                        .value as TipoEvolucaoClinica,
                    )
                  }
                >
                  <option value="AVALIACAO">
                    Avaliação
                  </option>

                  <option value="PROCEDIMENTO">
                    Procedimento
                  </option>

                  <option value="RETORNO">
                    Retorno
                  </option>

                  <option value="INTERCORRENCIA">
                    Intercorrência
                  </option>

                  <option value="OBSERVACAO">
                    Observação
                  </option>
                </select>
              </label>

              <label>
                <span>
                  Título
                </span>

                <input
                  value={
                    formulario.titulo
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "titulo",
                      evento.target.value,
                    )
                  }
                  placeholder="Ex.: Avaliação inicial"
                />
              </label>

              <label>
                <span>
                  Próximo retorno
                </span>

                <input
                  type="date"
                  value={
                    formulario.proximoRetorno
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "proximoRetorno",
                      evento.target.value,
                    )
                  }
                />
              </label>
            </div>

            <label className="evolucao-v2__campo-completo">
              <span>
                Descrição clínica *
              </span>

              <textarea
                required
                rows={6}
                value={
                  formulario.descricao
                }
                onChange={(evento) =>
                  alterarCampo(
                    "descricao",
                    evento.target.value,
                  )
                }
                placeholder="Descreva a avaliação, o procedimento, a evolução apresentada e as condutas adotadas."
              />
            </label>

            <div className="evolucao-v2__grade">
              <label>
                <span>
                  Produtos utilizados
                </span>

                <textarea
                  rows={4}
                  value={
                    formulario.produtosUtilizados
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "produtosUtilizados",
                      evento.target.value,
                    )
                  }
                  placeholder="Produto, marca, lote, quantidade e região."
                />
              </label>

              <label>
                <span>
                  Referências das fotos
                </span>

                <textarea
                  rows={4}
                  value={
                    formulario.fotos
                  }
                  onChange={(evento) =>
                    alterarCampo(
                      "fotos",
                      evento.target.value,
                    )
                  }
                  placeholder="Informe as referências ou URLs das fotos."
                />
              </label>
            </div>

            <label className="evolucao-v2__campo-completo">
              <span>
                Observações adicionais
              </span>

              <textarea
                rows={4}
                value={
                  formulario.observacoes
                }
                onChange={(evento) =>
                  alterarCampo(
                    "observacoes",
                    evento.target.value,
                  )
                }
              />
            </label>

            <div className="evolucao-v2__seguranca">
              <FiShield />

              <span>
                Depois de finalizado, o registro recebe snapshot e hash de integridade.
              </span>
            </div>

            <div className="evolucao-v2__acoes-formulario">
              <button
                type="button"
                className="evolucao-v2__botao evolucao-v2__botao--secundario"
                onClick={
                  limparFormulario
                }
                disabled={
                  salvando
                }
              >
                Limpar
              </button>

              <button
                type="submit"
                className="evolucao-v2__botao evolucao-v2__botao--principal"
                disabled={
                  salvando
                }
              >
                <FiSave />

                {salvando
                  ? "Salvando..."
                  : evolucaoEmEdicao
                    ? "Atualizar rascunho"
                    : "Salvar rascunho"}
              </button>
            </div>
          </form>
        </section>

        <aside className="evolucao-v2__cartao">
          <div className="evolucao-v2__titulo-secao">
            <div>
              <span>
                Histórico
              </span>

              <h3>
                Evoluções clínicas
              </h3>
            </div>

            <strong className="evolucao-v2__contador">
              {evolucoes.length}
            </strong>
          </div>

          {carregando ? (
            <div className="evolucao-v2__vazio">
              <FiRefreshCw />

              <strong>
                Carregando prontuário...
              </strong>
            </div>
          ) : evolucoes.length === 0 ? (
            <div className="evolucao-v2__vazio">
              <FiFileText />

              <strong>
                Nenhuma evolução cadastrada
              </strong>

              <span>
                O primeiro registro clínico aparecerá aqui.
              </span>
            </div>
          ) : (
            <div className="evolucao-v2__historico">
              {evolucoes.map(
                (
                  evolucao,
                ) => {
                  const rascunho =
                    evolucao.status ===
                    "RASCUNHO";

                  const podeCancelar =
                    evolucao.status ===
                      "FINALIZADA" ||
                    evolucao.status ===
                      "ASSINADA";

                  const processando =
                    processandoId ===
                    evolucao.id;

                  return (
                    <article
                      className={[
                        "evolucao-v2__registro",
                        `evolucao-v2__registro--${evolucao.status.toLowerCase()}`,
                      ].join(
                        " ",
                      )}
                      key={
                        evolucao.id
                      }
                    >
                      <div className="evolucao-v2__registro-topo">
                        <div>
                          <span className="evolucao-v2__tipo">
                            {
                              nomesTipo[
                                evolucao.tipo
                              ]
                            }
                          </span>

                          <h4>
                            {evolucao.titulo ||
                              nomesTipo[
                                evolucao.tipo
                              ]}
                          </h4>
                        </div>

                        <span
                          className={`evolucao-v2__status evolucao-v2__status--${evolucao.status.toLowerCase()}`}
                        >
                          {evolucao.status ===
                            "RASCUNHO" && (
                            <FiClock />
                          )}

                          {evolucao.status ===
                            "FINALIZADA" && (
                            <FiLock />
                          )}

                          {evolucao.status ===
                            "ASSINADA" && (
                            <FiShield />
                          )}

                          {evolucao.status ===
                            "CANCELADA" && (
                            <FiSlash />
                          )}

                          {
                            nomesStatus[
                              evolucao.status
                            ]
                          }
                        </span>
                      </div>

                      <div className="evolucao-v2__metadados">
                        <span>
                          <FiCalendar />

                          {formatarData(
                            evolucao.data,
                          )}
                        </span>

                        {evolucao.profissionalNome && (
                          <span>
                            Profissional:{" "}
                            {
                              evolucao.profissionalNome
                            }
                          </span>
                        )}
                      </div>

                      <p className="evolucao-v2__descricao">
                        {evolucao.descricao}
                      </p>

                      {evolucao.produtosUtilizados && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Produtos utilizados
                          </span>

                          <strong>
                            {
                              evolucao.produtosUtilizados
                            }
                          </strong>
                        </div>
                      )}

                      {evolucao.observacoes && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Observações
                          </span>

                          <strong>
                            {
                              evolucao.observacoes
                            }
                          </strong>
                        </div>
                      )}

                      {evolucao.proximoRetorno && (
                        <div className="evolucao-v2__detalhe">
                          <span>
                            Próximo retorno
                          </span>

                          <strong>
                            {formatarData(
                              evolucao.proximoRetorno,
                            )}
                          </strong>
                        </div>
                      )}

                      {(evolucao.status ===
                        "FINALIZADA" ||
                        evolucao.status ===
                          "ASSINADA") && (
                        <div className="evolucao-v2__integridade">
                          <FiShield />

                          <div>
                            <strong>
                              Registro protegido
                            </strong>

                            <span>
                              Finalizado em{" "}
                              {formatarDataHora(
                                evolucao.finalizadaEm,
                              )}
                            </span>

                            {evolucao.hashDocumento && (
                              <code
                                title={
                                  evolucao.hashDocumento
                                }
                              >
                                Hash:{" "}
                                {evolucao.hashDocumento.slice(
                                  0,
                                  20,
                                )}
                                ...
                              </code>
                            )}
                          </div>
                        </div>
                      )}

                      {evolucao.status ===
                        "CANCELADA" && (
                        <div className="evolucao-v2__cancelamento">
                          <FiAlertCircle />

                          <div>
                            <strong>
                              Registro cancelado
                            </strong>

                            <span>
                              {evolucao.motivoCancelamento ||
                                "Motivo não informado"}
                            </span>

                            <small>
                              {formatarDataHora(
                                evolucao.canceladaEm,
                              )}
                            </small>
                          </div>
                        </div>
                      )}

                      <div className="evolucao-v2__acoes-registro">
                        {rascunho && (
                          <button
                            type="button"
                            onClick={() =>
                              editarEvolucao(
                                evolucao,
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

                        {rascunho && (
                          <button
                            type="button"
                            onClick={() =>
                              void finalizarEvolucao(
                                evolucao,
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

                        {rascunho && (
                          <button
                            type="button"
                            className="evolucao-v2__acao-perigo"
                            onClick={() =>
                              void excluirEvolucao(
                                evolucao,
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

                        {(evolucao.status ===
                          "FINALIZADA" ||
                          evolucao.status ===
                            "ASSINADA") && (
                          <AcoesPdfEvolucao
                            evolucao={
                              evolucao
                            }
                            paciente={
                              paciente
                            }
                            desabilitado={
                              processando
                            }
                            onAtualizar={
                              async () => {
                                await carregarEvolucoes();
                              }
                            }
                            onMensagem={(
                              texto,
                            ) => {
                              setErro(
                                "",
                              );

                              setMensagem(
                                texto,
                              );
                            }}
                            onErro={(
                              texto,
                            ) => {
                              setMensagem(
                                "",
                              );

                              setErro(
                                texto,
                              );
                            }}
                          />
                        )}
                        {podeCancelar && (
                          <button
                            type="button"
                            className="evolucao-v2__acao-perigo"
                            onClick={() =>
                              void cancelarEvolucao(
                                evolucao,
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
                      </div>

                      {processando && (
                        <span className="evolucao-v2__processando">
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
    </section>
  );
}

export default ProntuarioPaciente;
