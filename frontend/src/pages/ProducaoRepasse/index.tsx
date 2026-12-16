import axios from "axios";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  FiAlertTriangle,
  FiBarChart2,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiFilter,
  FiRefreshCw,
  FiSearch,
  FiUser,
  FiXCircle,
} from "react-icons/fi";

import {
  useAuth,
} from "../../contexts/AuthContext";
import { contagemLegivel } from "../../utils/rotulos-clinica";

import {
  liberarProducaoProfissional,
  listarOpcoesProducoesProfissionais,
  listarProducoesProfissionais,
} from "../../services/producao-profissional";

import type {
  FiltrosConsultaProducao,
} from "../../services/producao-profissional";

import type {
  OpcoesProducaoProfissional,
  OrigemProducaoProfissional,
  ProducaoProfissional,
  RespostaListaProducaoProfissional,
  StatusRepasseProfissional,
} from "../../types/producao-profissional";

import {
  avisarInterno,
  confirmarInterno,
} from "../../utils/dialogo-interno";

import "./producao-repasse.css";

import FechamentosRepasseAdmin from "./FechamentosRepasseAdmin";
import { formatarCentavos, paraCentavos } from "../../utils/moeda-centavos";

interface FiltrosTela {
  busca:
    string;

  profissionalId:
    string;

  status:
    StatusRepasseProfissional | "";

  origem:
    OrigemProducaoProfissional | "";

  dataInicio:
    string;

  dataFim:
    string;
}

const nomesStatus:
  Record<
    StatusRepasseProfissional,
    string
  > = {
    PREVISTO:
      "Previsto",

    LIBERADO:
      "Liberado",

    EM_FECHAMENTO:
      "Em fechamento",

    COMPENSADO:
      "Compensado",

    PAGO:
      "Pago",

    CANCELADO:
      "Cancelado",
  };

const nomesOrigem:
  Record<
    OrigemProducaoProfissional,
    string
  > = {
    HARMONIZACAO_EVOLUCAO:
      "Harmonização",

    ODONTOLOGIA_EVOLUCAO:
      "Evolução odontológica",

    ODONTOLOGIA_PLANO_ITEM:
      "Plano odontológico",

    MANUAL:
      "Manual",
  };

function dataLocalTexto(
  data:
    Date,
) {
  const local =
    new Date(
      data.getTime() -
      data.getTimezoneOffset() *
        60000,
    );

  return local
    .toISOString()
    .slice(
      0,
      10,
    );
}

function criarFiltrosIniciais():
  FiltrosTela {
  const hoje =
    new Date();

  const inicio =
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      1,
    );

  return {
    busca:
      "",

    profissionalId:
      "",

    status:
      "",

    origem:
      "",

    dataInicio:
      dataLocalTexto(
        inicio,
      ),

    dataFim:
      dataLocalTexto(
        hoje,
      ),
  };
}

function formatarMoeda(
  valor:
    number,
) {
  return formatarCentavos(paraCentavos(valor) ?? 0);
}

function formatarDataHora(
  valor:
    string,
) {
  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "-";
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

function mensagemErro(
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
      erro.message
    );
  }

  if (
    erro instanceof
    Error
  ) {
    return erro.message;
  }

  return "Não foi possível carregar a produção.";
}

function descricaoRegraRepasse(
  producao:
    ProducaoProfissional,
) {
  if (
    producao.tipoRepasseAplicado ===
    "PERCENTUAL"
  ) {
    return `${Number(
      producao.percentualRepasseAplicado ?? 0,
    ).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}% sobre ${
      producao.baseCalculoRepasseAplicada ===
      "VALOR_TABELA"
        ? "valor de tabela"
        : "valor cobrado"
    }`;
  }

  if (
    producao.tipoRepasseAplicado ===
    "VALOR_FIXO"
  ) {
    return `Valor fixo de ${formatarMoeda(
      producao.valorFixoRepasseAplicado ||
      0,
    )}`;
  }

  return "Sem repasse";
}

function ProducaoRepasse() {
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosTela>(
      criarFiltrosIniciais(),
    );

  const [
    resposta,
    setResposta,
  ] =
    useState<RespostaListaProducaoProfissional | null>(
      null,
    );

  const [
    opcoes,
    setOpcoes,
  ] =
    useState<OpcoesProducaoProfissional>({
      profissionais:
        [],

      status: [
        "PREVISTO",
        "LIBERADO",
        "EM_FECHAMENTO",
        "COMPENSADO",
        "PAGO",
        "CANCELADO",
      ],

      origens: [
        "HARMONIZACAO_EVOLUCAO",
        "ODONTOLOGIA_PLANO_ITEM",
        "MANUAL",
      ],
    });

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


  /* LIBERACAO_REPASSE_FRONTEND */
  const [
    liberandoId,
    setLiberandoId,
  ] =
    useState(
      "",
    );

  const [
    mensagemSucesso,
    setMensagemSucesso,
  ] =
    useState(
      "",
    );

  const avisoRef =
    useRef<HTMLDivElement | null>(null);

  // Sucesso/erro rola para a vista: o aviso fica no topo e o
  // clique em "Liberar repasse" (linha da tabela) parecia mudo.
  useEffect(
    () => {
      if (erro || mensagemSucesso) {
        avisoRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    },
    [erro, mensagemSucesso],
  );

  const podeGerenciarRepasse =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "FINANCEIRO";

  const ehProfissional =
    usuario?.perfil ===
    "PROFISSIONAL";

  function filtrosParaApi(
    estado:
      FiltrosTela,

    pagina:
      number,
  ):
    FiltrosConsultaProducao {
    return {
      pagina,

      limite:
        30,

      busca:
        estado.busca,

      profissionalId:
        ehProfissional
          ? ""
          : estado.profissionalId,

      status:
        estado.status,

      // Origem da outra área não vai para a API ao trocar de ambiente.
      origem:
        estado.origem &&
        (opcoes.origens.length === 0 || opcoes.origens.includes(estado.origem))
          ? estado.origem
          : "",

      dataInicio:
        estado.dataInicio,

      dataFim:
        estado.dataFim,
    };
  }

  async function carregarDados(
    pagina:
      number,

    estadoFiltros:
      FiltrosTela,

    carregamentoInicial =
      false,
  ) {
    try {
      if (
        carregamentoInicial
      ) {
        setCarregando(
          true,
        );
      }
      else {
        setAtualizando(
          true,
        );
      }

      setErro(
        "",
      );

      const dados =
        await listarProducoesProfissionais(
          filtrosParaApi(
            estadoFiltros,
            pagina,
          ),
        );

      setResposta(
        dados,
      );

      return true;
    }
    catch (
      erroConsulta
    ) {
      console.error(
        erroConsulta,
      );

      setErro(
        mensagemErro(
          erroConsulta,
        ),
      );

      return false;
    }
    finally {
      setCarregando(
        false,
      );

      setAtualizando(
        false,
      );
    }
  }

  useEffect(
    () => {
      if (
        !usuario
      ) {
        return;
      }

      const filtrosIniciais =
        criarFiltrosIniciais();

      setFiltros(
        filtrosIniciais,
      );

      async function iniciar() {
        try {
          setCarregando(
            true,
          );

          setErro(
            "",
          );

          const [
            opcoesRecebidas,
            producoesRecebidas,
          ] =
            await Promise.all([
              listarOpcoesProducoesProfissionais(),

              listarProducoesProfissionais(
                filtrosParaApi(
                  filtrosIniciais,
                  1,
                ),
              ),
            ]);

          setOpcoes(
            opcoesRecebidas,
          );

          setResposta(
            producoesRecebidas,
          );
        }
        catch (
          erroInicial
        ) {
          console.error(
            erroInicial,
          );

          setErro(
            mensagemErro(
              erroInicial,
            ),
          );
        }
        finally {
          setCarregando(
            false,
          );
        }
      }

      void iniciar();
    },
    [
      usuario?.id,
      usuario?.perfil,
      areaAtiva,
    ],
  );

  function alterarFiltro(
    campo:
      keyof FiltrosTela,

    valor:
      string,
  ) {
    setFiltros(
      (
        atual,
      ) => ({
        ...atual,

        [campo]:
          valor,
      }),
    );
  }

  function aplicarFiltros(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    void carregarDados(
      1,
      filtros,
    );
  }

  function limparFiltros() {
    const novos =
      criarFiltrosIniciais();

    setFiltros(
      novos,
    );

    void carregarDados(
      1,
      novos,
    );
  }


  async function liberarRepasse(
    producao:
      ProducaoProfissional,
  ) {
    if (liberandoId) {
      setErro(
        "Aguarde a liberação em andamento terminar.",
      );
      return;
    }

    if (!podeGerenciarRepasse) {
      setErro(
        "Seu perfil não possui permissão para liberar repasses.",
      );
      return;
    }

    if (
      !producao
        .liberacaoRepasse
        ?.podeLiberar
    ) {
      setErro(
        producao.liberacaoRepasse?.bloqueio ===
          "SEM_CONTA_RECEBER"
          ? "Este repasse não pode ser liberado: não há conta a receber vinculada ao procedimento."
          : "Este repasse ainda não pode ser liberado: o paciente não quitou integralmente a conta vinculada.",
      );
      return;
    }

    const avisoNegativo =
      producao
        .valorRepasseLiquido <
      0
        ? " Este procedimento possui repasse líquido negativo: o valor compõe o saldo do profissional e poderá compensar produções positivas."
        : "";

    const confirmado = await confirmarInterno({
      titulo: "Liberar repasse?",
      texto:
        `Liberar ${formatarMoeda(producao.valorRepasseLiquido)} para ` +
        `${producao.profissionalNome}, referente a ${producao.procedimentoNome} ` +
        `de ${producao.pacienteNome} (${descricaoRegraRepasse(producao)}; ` +
        `conta do paciente quitada). Depois de liberado, o valor entra ` +
        `no próximo fechamento do profissional.` +
        avisoNegativo,
      confirmar: "Liberar repasse",
    });

    if (!confirmado) {
      return;
    }

    try {
      setLiberandoId(
        producao.id,
      );

      setErro(
        "",
      );

      setMensagemSucesso(
        "",
      );

      await liberarProducaoProfissional(
        producao.id,
      );

      const atualizou =
        await carregarDados(
          resposta
            ?.paginacao
            .pagina ??
            1,
          filtros,
        );

      const mensagemLiberacao =
        `Repasse de ${formatarMoeda(producao.valorRepasseLiquido)} de ` +
        `${producao.profissionalNome} liberado com sucesso.` +
        (atualizou
          ? " Ele já aparece como Liberado e entra no próximo fechamento."
          : " A lista não atualizou automaticamente; use Aplicar nos filtros para conferir.");
      setMensagemSucesso(mensagemLiberacao);
      await avisarInterno({
        titulo: "Repasse liberado",
        texto: mensagemLiberacao,
      });
    }
    catch (
      erroLiberacao
    ) {
      console.error(
        erroLiberacao,
      );

      setErro(
        mensagemErro(
          erroLiberacao,
        ),
      );
    }
    finally {
      setLiberandoId(
        "",
      );
    }
  }

  function mudarPagina(
    pagina:
      number,
  ) {
    if (
      !resposta ||
      pagina <
        1 ||
      pagina >
        resposta
          .paginacao
          .totalPaginas
    ) {
      return;
    }

    void carregarDados(
      pagina,
      filtros,
    );
  }

  if (
    carregando
  ) {
    return (
      <main className="producao-repasse-page">
        <div className="producao-repasse-loading">
          <FiRefreshCw />

          <span>
            Carregando produção e repasses...
          </span>
        </div>
      </main>
    );
  }

  const resumo =
    resposta?.resumo;

  const previsto =
    resumo
      ?.porStatus
      .PREVISTO;

  const liberado =
    resumo
      ?.porStatus
      .LIBERADO;

  const pago =
    resumo
      ?.porStatus
      .PAGO;

  const emFechamento = resumo?.porStatus.EM_FECHAMENTO;
  const compensado = resumo?.porStatus.COMPENSADO;
  const cancelado = resumo?.porStatus.CANCELADO;

  return (
    <main className="producao-repasse-page">
      <header className="producao-repasse-header">
        <div>
          <span className="producao-repasse-eyebrow">
            {ehProfissional
              ? "MINHA PRODUÇÃO"
              : "GESTÃO DE REPASSES"}
          </span>

          <h1>
            {ehProfissional
              ? "Minha produção e repasses"
              : "Produção e repasses"}
          </h1>

          <p>
            {ehProfissional
              ? "Acompanhe os procedimentos produzidos por você e os respectivos repasses."
              : "Acompanhe a produção clínica e os repasses dos profissionais por período."}
          </p>
        </div>

        <div className="producao-repasse-contexto">
          <FiBarChart2 />

          <div>
            <span>
              Ambiente
            </span>

            <strong>
              {areaAtiva ===
              "ODONTOLOGIA"
                ? "Odontologia"
                : "Harmonização"}
            </strong>
          </div>
        </div>
      </header>

      <form
        className="producao-repasse-filtros"
        onSubmit={
          aplicarFiltros
        }
      >
        <div className="producao-repasse-filtros-titulo">
          <FiFilter />

          <span>
            Filtros
          </span>
        </div>

        <label className="producao-repasse-busca">
          <span>
            Buscar
          </span>

          <div>
            <FiSearch />

            <input
              type="search"
              value={
                filtros.busca
              }
              onChange={(
                evento,
              ) =>
                alterarFiltro(
                  "busca",
                  evento
                    .target
                    .value,
                )
              }
              placeholder="Paciente, profissional ou procedimento"
            />
          </div>
        </label>

        {!ehProfissional && (
          <label>
            <span>
              Profissional
            </span>

            <select
              data-cadastro-rapido-ignorar="true"
              value={
                filtros.profissionalId
              }
              onChange={(
                evento,
              ) =>
                alterarFiltro(
                  "profissionalId",
                  evento
                    .target
                    .value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              {opcoes.profissionais.map(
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
        )}

        <label>
          <span>
            Status
          </span>

          <select
            data-cadastro-rapido-ignorar="true"
            value={
              filtros.status
            }
            onChange={(
              evento,
            ) =>
              alterarFiltro(
                "status",
                evento
                  .target
                  .value,
              )
            }
          >
            <option value="">
              Todos
            </option>

            {opcoes.status.map(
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
                  {
                    nomesStatus[
                      status
                    ]
                  }
                </option>
              ),
            )}
          </select>
        </label>

        <label>
          <span>
            Origem
          </span>

          <select
            data-cadastro-rapido-ignorar="true"
            value={
              filtros.origem
            }
            onChange={(
              evento,
            ) =>
              alterarFiltro(
                "origem",
                evento
                  .target
                  .value,
              )
            }
          >
            <option value="">
              Todas
            </option>

            {opcoes.origens.map(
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
                  {
                    nomesOrigem[
                      origem
                    ]
                  }
                </option>
              ),
            )}
          </select>
        </label>

        <label>
          <span>
            Data inicial
          </span>

          <input
            type="date"
            value={
              filtros.dataInicio
            }
            onChange={(
              evento,
            ) =>
              alterarFiltro(
                "dataInicio",
                evento
                  .target
                  .value,
              )
            }
          />
        </label>

        <label>
          <span>
            Data final
          </span>

          <input
            type="date"
            value={
              filtros.dataFim
            }
            onChange={(
              evento,
            ) =>
              alterarFiltro(
                "dataFim",
                evento
                  .target
                  .value,
              )
            }
          />
        </label>

        <div className="producao-repasse-filtros-acoes">
          <button
            type="submit"
            disabled={
              atualizando
            }
          >
            <FiRefreshCw
              className={
                atualizando
                  ? "is-spinning"
                  : ""
              }
            />

            {atualizando
              ? "Atualizando"
              : "Aplicar"}
          </button>

          <button
            type="button"
            className="secundario"
            onClick={
              limparFiltros
            }
            disabled={
              atualizando
            }
          >
            Limpar
          </button>
        </div>
      </form>

      <div ref={avisoRef}>
      {erro && (
        <div
          className="producao-repasse-erro"
          role="alert"
        >
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}
      {mensagemSucesso && (
        <div
          className="producao-repasse-sucesso"
          role="status"
        >
          <FiCheckCircle />

          <span>
            {mensagemSucesso}
          </span>
        </div>
      )}
      </div>

      {/* MINHA_PRODUCAO_REPASSE_LIQUIDO_UI */}
      <section className="producao-repasse-kpis">
        <article>
          <span className="icone produzido">
            <FiCheckCircle />
          </span>

          <div>
            <small>
              Produções
            </small>

            <strong>
              {resposta
                ?.resumo
                .quantidade ||
                0}
            </strong>

            <p>
              procedimentos produzidos (sem canceladas
              {(cancelado?.quantidade || 0) > 0
                ? `; ${contagemLegivel(cancelado?.quantidade, "cancelada fora", "canceladas fora")} dos totais`
                : ""}
              )
            </p>
          </div>
        </article>

        <article>
          <span className="icone valor">
            <FiDollarSign />
          </span>

          <div>
            <small>
              Valor produzido
            </small>

            <strong>
              {formatarMoeda(
                resposta
                  ?.resumo
                  .valorCobrado ||
                0,
              )}
            </strong>

            <p>
              valor cobrado dos procedimentos válidos (sem canceladas)
            </p>
          </div>
        </article>

        <article>
          <span className="icone repasse">
            <FiDollarSign />
          </span>

          <div>
            <small>
              Repasse bruto
            </small>

            <strong>
              {formatarMoeda(
                resposta
                  ?.resumo
                  .valorRepasse ||
                0,
              )}
            </strong>

            <p>
              antes dos custos profissionais
            </p>
          </div>
        </article>

        <article>
          <span className="icone custos">
            <FiDollarSign />
          </span>

          <div>
            <small>
              Custos profissionais
            </small>

            <strong>
              {formatarMoeda(
                resposta
                  ?.resumo
                  .valorCustosProfissionais ||
                0,
              )}
            </strong>

            <p>
              protético, laboratório e outros
            </p>
          </div>
        </article>

        <article>
          <span className="icone liquido">
            <FiDollarSign />
          </span>

          <div>
            <small>
              Repasse líquido
            </small>

            <strong
              className={
                (
                  resposta
                    ?.resumo
                    .valorRepasseLiquido ||
                  0
                ) < 0
                  ? "valor-negativo"
                  : undefined
              }
            >
              {formatarMoeda(
                resposta
                  ?.resumo
                  .valorRepasseLiquido ||
                0,
              )}
            </strong>

            <p>
              bruto menos custos profissionais
            </p>
          </div>
        </article>

        <article>
          <span className="icone previsto">
            <FiClock />
          </span>

          <div>
            <small>
              Previsto líquido
            </small>

            <strong
              className={
                (
                  previsto
                    ?.valorRepasseLiquido ||
                  0
                ) < 0
                  ? "valor-negativo"
                  : undefined
              }
            >
              {formatarMoeda(
                previsto
                  ?.valorRepasseLiquido ||
                0,
              )}
            </strong>

            <p>
              {contagemLegivel(previsto?.quantidade, "produção", "produções")}
            </p>
          </div>
        </article>

        <article>
          <span className="icone liberado">
            <FiCheckCircle />
          </span>

          <div>
            <small>
              Liberado líquido
            </small>

            <strong
              className={
                (
                  liberado
                    ?.valorRepasseLiquido ||
                  0
                ) < 0
                  ? "valor-negativo"
                  : undefined
              }
            >
              {formatarMoeda(
                liberado
                  ?.valorRepasseLiquido ||
                0,
              )}
            </strong>

            <p>
              {contagemLegivel(liberado?.quantidade, "produção", "produções")}
            </p>
          </div>
        </article>

        <article>
          <span className="icone liberado">
            <FiClock />
          </span>

          <div>
            <small>Em fechamento líquido</small>

            <strong
              className={
                (emFechamento?.valorRepasseLiquido || 0) < 0
                  ? "valor-negativo"
                  : undefined
              }
            >
              {formatarMoeda(emFechamento?.valorRepasseLiquido || 0)}
            </strong>

            <p>
              {contagemLegivel(emFechamento?.quantidade, "produção", "produções")}
              {" "}já incluída(s) em fechamento, ainda não paga(s)
            </p>
          </div>
        </article>

        <article>
          <span className="icone pago">
            <FiDollarSign />
          </span>

          <div>
            <small>
              Pago líquido
            </small>

            <strong
              className={
                (
                  pago
                    ?.valorRepasseLiquido ||
                  0
                ) < 0
                  ? "valor-negativo"
                  : undefined
              }
            >
              {formatarMoeda(
                pago
                  ?.valorRepasseLiquido ||
                0,
              )}
            </strong>

            <p>
              {contagemLegivel(pago?.quantidade, "produção", "produções")}
            </p>
          </div>
        </article>
        <article>
          <span className="icone cancelado">
            <FiXCircle />
          </span>

          <div>
            <small>Canceladas (fora dos totais)</small>

            <strong>
              {formatarMoeda(cancelado?.valorRepasseLiquido || 0)}
            </strong>

            <p>
              {contagemLegivel(cancelado?.quantidade, "produção cancelada", "produções canceladas")}
              {" "}· produzido {formatarMoeda(cancelado?.valorCobrado || 0)} não entra
              em Produções, Valor produzido nem no repasse
            </p>
          </div>
        </article>
      </section>
      <p className="producao-repasse-definicao-contadores">
        Como os cards somam: Previsto + Liberado + Em fechamento + Pago
        {(compensado?.quantidade || 0) > 0
          ? ` + Compensado (${formatarMoeda(compensado?.valorRepasseLiquido || 0)})`
          : ""}
        = Repasse líquido de {formatarMoeda(resumo?.valorRepasseLiquido || 0)}{" "}
        em {contagemLegivel(resumo?.quantidade, "produção válida", "produções válidas")} no
        período e filtros atuais.
        {(cancelado?.quantidade || 0) > 0
          ? ` Canceladas (${contagemLegivel(cancelado?.quantidade, "produção", "produções")}, repasse líquido ${formatarMoeda(cancelado?.valorRepasseLiquido || 0)}) ficam fora de todos os totais e aparecem separadas no cartão Canceladas.`
          : " Nenhuma produção cancelada no período/filtros."}{" "}
        “Em fechamento” já entrou num fechamento
        e ainda não foi pago — por isso não está em Liberado nem em Pago.
      </p>
      {podeGerenciarRepasse && (
        <FechamentosRepasseAdmin
          onFechamentoCriado={async () => {
            await carregarDados(
              resposta?.paginacao.pagina ?? 1,
              filtros,
            );
          }}
        />
      )}

      <section className="producao-repasse-card">
        <header>
          <div>
            <span>
              DETALHAMENTO
            </span>

            <h2>
              Produções do período
            </h2>

            <p>
              Produções previstas acompanham a regra atual do procedimento; depois de liberado, o repasse preserva o valor da liberação.
            </p>
          </div>

          <div className="producao-repasse-total-registros">
            {contagemLegivel(resposta?.paginacao.total, "registro", "registros")}
          </div>
        </header>

        {!resposta ||
        resposta.producoes.length ===
          0 ? (
          <div className="producao-repasse-vazio">
            <FiXCircle />

            <strong>
              Nenhuma produção encontrada
            </strong>

            <p>
              Ajuste os filtros ou selecione outro período.
            </p>
          </div>
        ) : (
          <div className="producao-repasse-tabela-wrapper">
            <table className="producao-repasse-tabela">
              <thead>
                <tr>
                  <th>
                    Produzido em
                  </th>

                  {!ehProfissional && (
                    <th>
                      Profissional
                    </th>
                  )}

                  <th>
                    Paciente
                  </th>

                  <th>
                    Procedimento
                  </th>

                  <th>
                    Origem
                  </th>

                  <th>
                    Valor produzido
                  </th>

                  <th>
                    Regra de repasse
                  </th>

                  <th>
                    Repasse bruto
                  </th>

                  <th>
                    Custos profissionais
                  </th>

                  <th>
                    Repasse líquido
                  </th>

                  <th>
                    Status
                  </th>

                  {podeGerenciarRepasse && (
                    <th>
                      Ação
                    </th>
                  )}
                </tr>
              </thead>

              <tbody>
                {resposta.producoes.map(
                  (
                    producao,
                  ) => (
                    <tr
                      key={
                        producao.id
                      }
                    >
                      <td>
                        <div className="producao-repasse-data">
                          <FiClock />

                          <span>
                            {formatarDataHora(
                              producao.produzidoEm,
                            )}
                          </span>
                        </div>
                      </td>

                      {!ehProfissional && (
                        <td>
                          <div className="producao-repasse-pessoa">
                            <span>
                              <FiUser />
                            </span>

                            <strong>
                              {producao.profissionalNome}
                            </strong>
                          </div>
                        </td>
                      )}

                      <td>
                        <strong className="producao-repasse-paciente">
                          {producao.pacienteNome}
                        </strong>
                      </td>

                      <td>
                        <div className="producao-repasse-procedimento">
                          <strong>
                            {producao.procedimentoNome}
                          </strong>

                          <small>
                            {producao.origem ===
                            "HARMONIZACAO_EVOLUCAO"
                              ? "Evolução clínica"
                              : producao.origem ===
                                  "ODONTOLOGIA_EVOLUCAO"
                                ? "Evolução odontológica"
                                : producao.origem ===
                                    "ODONTOLOGIA_PLANO_ITEM"
                                  ? "Item do plano odontológico"
                                  : producao.origem === "MANUAL"
                                    ? "Lançamento manual"
                                    : "Origem não registrada"}
                            {producao.liberacaoRepasse
                              ?.contaReceberId
                              ? ` • Conta do paciente: ${formatarMoeda(
                                  producao.liberacaoRepasse
                                    .valorRecebido,
                                )} recebido de ${formatarMoeda(
                                  producao.liberacaoRepasse
                                    .valorContaReceber,
                                )}${producao.liberacaoRepasse.contaQuitada ? " (quitada)" : ""}`
                              : Number(producao.valorCobrado) === 0
                                ? " • Cortesia (valor zero) — sem conta a receber"
                                : " • Sem conta vinculada"}
                          </small>

                          {producao.denteNumero && (
                            <small>
                              Dente{" "}
                              {
                                producao.denteNumero
                              }

                              {producao.faceDentaria
                                ? ` • ${producao.faceDentaria}`
                                : ""}
                            </small>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className="producao-repasse-origem">
                          {
                            nomesOrigem[
                              producao.origem
                            ]
                          }
                        </span>
                      </td>

                      <td>
                        <strong className="producao-repasse-valor">
                          {formatarMoeda(
                            producao.valorCobrado,
                          )}
                        </strong>
                      </td>

                      <td>
                        <span className="producao-repasse-regra">
                          {descricaoRegraRepasse(
                            producao,
                          )}
                        </span>
                      </td>

                      <td>
                        <strong className="producao-repasse-valor destaque">
                          {formatarMoeda(
                            producao.valorRepasse,
                          )}
                        </strong>
                      </td>

                      <td>
                        <strong className="producao-repasse-valor custo">
                          {formatarMoeda(
                            producao
                              .valorCustosProfissionais,
                          )}
                        </strong>
                      </td>

                      <td>
                        <strong
                          className={`producao-repasse-valor liquido${
                            producao
                              .valorRepasseLiquido <
                            0
                              ? " negativo"
                              : ""
                          }`}
                        >
                          {formatarMoeda(
                            producao
                              .valorRepasseLiquido,
                          )}
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`producao-repasse-status status-${producao.statusRepasse.toLowerCase()}`}
                        >
                          {
                            nomesStatus[
                              producao.statusRepasse
                            ]
                          }
                        </span>
                      </td>

                      {podeGerenciarRepasse && (
                        <td>
                          <div className="producao-repasse-acao">
                            {producao.statusRepasse ===
                            "PREVISTO" ? (
                              producao
                                .liberacaoRepasse
                                ?.podeLiberar ? (
                                <button
                                  type="button"
                                  className="liberar"
                                  disabled={
                                    Boolean(
                                      liberandoId,
                                    )
                                  }
                                  onClick={() =>
                                    void liberarRepasse(
                                      producao,
                                    )
                                  }
                                >
                                  {liberandoId ===
                                  producao.id ? (
                                    <>
                                      <FiRefreshCw className="is-spinning" />
                                      Liberando...
                                    </>
                                  ) : (
                                    <>
                                      <FiCheckCircle />
                                      Liberar repasse
                                    </>
                                  )}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="aguardando"
                                  title="Toque para ver por que o repasse ainda não libera"
                                  onClick={() =>
                                    void liberarRepasse(
                                      producao,
                                    )
                                  }
                                >
                                  <FiClock />

                                  {producao
                                    .liberacaoRepasse
                                    ?.bloqueio ===
                                  "SEM_CONTA_RECEBER"
                                    ? "Sem conta vinculada"
                                    : "Aguardando pagamento"}
                                </button>
                              )
                            ) : producao.statusRepasse ===
                              "LIBERADO" ? (
                              <span className="concluida">
                                <FiCheckCircle />
                                Liberado
                              </span>
                            ) : producao.statusRepasse ===
                              "EM_FECHAMENTO" ? (
                              <span className="aguardando">
                                <FiClock />
                                Em fechamento
                              </span>
                            ) : producao.statusRepasse ===
                              "COMPENSADO" ? (
                              <span className="concluida">
                                <FiCheckCircle />
                                Compensado
                              </span>
                            ) : producao.statusRepasse ===
                              "PAGO" ? (
                              <span className="concluida">
                                <FiDollarSign />
                                Pago
                              </span>
                            ) : (
                              <span className="cancelada">
                                <FiXCircle />
                                Cancelado
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}

        {resposta &&
          resposta
            .paginacao
            .totalPaginas >
            1 && (
          <footer className="producao-repasse-paginacao">
            <button
              type="button"
              onClick={() =>
                mudarPagina(
                  resposta
                    .paginacao
                    .pagina -
                    1,
                )
              }
              disabled={
                atualizando ||
                resposta
                  .paginacao
                  .pagina <=
                  1
              }
            >
              Anterior
            </button>

            <span>
              {`Página ${resposta.paginacao.pagina} de ${resposta.paginacao.totalPaginas}`}
            </span>

            <button
              type="button"
              onClick={() =>
                mudarPagina(
                  resposta
                    .paginacao
                    .pagina +
                    1,
                )
              }
              disabled={
                atualizando ||
                resposta
                  .paginacao
                  .pagina >=
                  resposta
                    .paginacao
                    .totalPaginas
              }
            >
              Próxima
            </button>
          </footer>
        )}
      </section>
    </main>
  );
}

export default ProducaoRepasse;