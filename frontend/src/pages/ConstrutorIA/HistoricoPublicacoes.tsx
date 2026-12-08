import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  listarHistoricoPublicacoes,
} from "../../services/publicacao-automatica";

import type {
  ItemHistoricoPublicacao,
} from "../../services/publicacao-automatica";

import "./historico-publicacoes.css";

const estados = [
  "",
  "PUBLICADO",
  "PUBLICADO_REINICIO_FALHOU",
  "FALHA",
  "FALHA_REINICIO_BACKEND",
  "INTERROMPIDA",
  "EXECUTANDO_PUBLICACAO",
  "REINICIANDO_BACKEND",
];

function formatarData(
  valor: string | null,
) {
  if (!valor) {
    return "Não informado";
  }

  const data =
    new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return valor;
  }

  return data.toLocaleString("pt-BR");
}

function rotuloEstado(
  estado: string,
) {
  const rotulos: Record<string, string> = {
    PUBLICADO:
      "Publicado",

    PUBLICADO_REINICIO_FALHOU:
      "Publicado com alerta",

    FALHA:
      "Falha",

    FALHA_REINICIO_BACKEND:
      "Falha no reinício",

    INTERROMPIDA:
      "Interrompida",

    EXECUTANDO_PUBLICACAO:
      "Em execução",

    REINICIANDO_BACKEND:
      "Reiniciando backend",

    AGUARDANDO_ENCERRAMENTO_BACKEND:
      "Preparando publicação",

    REINICIANDO_BACKEND_APOS_FALHA:
      "Restaurando backend",
  };

  return rotulos[estado] ?? estado;
}

function classeEstado(
  estado: string,
) {
  if (estado === "PUBLICADO") {
    return "historico-publicacoes__estado--sucesso";
  }

  if (estado === "PUBLICADO_REINICIO_FALHOU") {
    return "historico-publicacoes__estado--alerta";
  }

  if (
    estado.includes("FALHA") ||
    estado === "INTERROMPIDA"
  ) {
    return "historico-publicacoes__estado--erro";
  }

  return "historico-publicacoes__estado--andamento";
}

function HistoricoPublicacoes() {
  const [itens, setItens] =
    useState<ItemHistoricoPublicacao[]>([]);

  const [busca, setBusca] =
    useState("");

  const [estado, setEstado] =
    useState("");

  const [carregando, setCarregando] =
    useState(true);

  const [erro, setErro] =
    useState("");

  const [detalheAberto, setDetalheAberto] =
    useState<string | null>(null);

  async function carregarHistorico() {
    setCarregando(true);
    setErro("");

    try {
      const resposta =
        await listarHistoricoPublicacoes();

      setItens(resposta.itens);
    } catch (error) {
      console.error(
        "Erro ao carregar o histórico:",
        error,
      );

      setErro(
        "Não foi possível carregar o histórico de publicações.",
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(
    () => {
      void carregarHistorico();
    },
    [],
  );

  const itensFiltrados =
    useMemo(
      () => {
        const pesquisa =
          busca
            .trim()
            .toLocaleLowerCase("pt-BR");

        return itens.filter(
          (item) => {
            if (
              estado &&
              item.estado !== estado
            ) {
              return false;
            }

            if (!pesquisa) {
              return true;
            }

            const texto =
              [
                item.modulo.titulo,
                item.modulo.nome,
                item.execucaoId,
                item.preparacaoId,
                item.publicacaoId,
                item.migration,
                item.responsavel,
              ]
                .filter(Boolean)
                .join(" ")
                .toLocaleLowerCase("pt-BR");

            return texto.includes(pesquisa);
          },
        );
      },
      [
        busca,
        estado,
        itens,
      ],
    );

  return (
    <section className="historico-publicacoes">
      <header className="historico-publicacoes__cabecalho">
        <div>
          <span className="historico-publicacoes__etiqueta">
            Auditoria do construtor
          </span>

          <h2>
            Histórico de publicações
          </h2>

          <p>
            Consulte as execuções automáticas, migrations e resultados das publicações.
          </p>
        </div>

        <button
          type="button"
          className="botao-secundario"
          disabled={carregando}
          onClick={() => {
            void carregarHistorico();
          }}
        >
          {carregando
            ? "Atualizando..."
            : "Atualizar histórico"}
        </button>
      </header>

      <div className="historico-publicacoes__filtros">
        <label>
          <span>Pesquisar</span>

          <input
            type="search"
            value={busca}
            placeholder="Módulo, migration ou execução"
            onChange={(evento) =>
              setBusca(evento.target.value)
            }
          />
        </label>

        <label>
          <span>Estado</span>

          <select
            value={estado}
            onChange={(evento) =>
              setEstado(evento.target.value)
            }
          >
            {estados.map((item) => (
              <option
                key={item || "todos"}
                value={item}
              >
                {item
                  ? rotuloEstado(item)
                  : "Todos os estados"}
              </option>
            ))}
          </select>
        </label>

        <div className="historico-publicacoes__contador">
          <span>Registros</span>
          <strong>{itensFiltrados.length}</strong>
        </div>
      </div>

      {erro && (
        <div
          className="historico-publicacoes__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      {carregando && (
        <div className="historico-publicacoes__vazio">
          Carregando histórico...
        </div>
      )}

      {!carregando &&
        !erro &&
        itensFiltrados.length === 0 && (
          <div className="historico-publicacoes__vazio">
            Nenhuma publicação encontrada.
          </div>
        )}

      {!carregando &&
        itensFiltrados.length > 0 && (
          <div className="historico-publicacoes__lista">
            {itensFiltrados.map((item) => {
              const aberto =
                detalheAberto === item.execucaoId;

              const data =
                item.finalizadoEm ??
                item.atualizadoEm ??
                item.iniciadoEm;

              return (
                <article
                  key={item.execucaoId}
                  className="historico-publicacoes__item"
                >
                  <div className="historico-publicacoes__resumo">
                    <div>
                      <span>Módulo</span>

                      <strong>
                        {item.modulo.titulo}
                      </strong>

                      <code>
                        {item.execucaoId}
                      </code>
                    </div>

                    <div>
                      <span>Estado</span>

                      <strong
                        className={`historico-publicacoes__estado ${classeEstado(
                          item.estado,
                        )}`}
                      >
                        {rotuloEstado(item.estado)}
                      </strong>
                    </div>

                    <div>
                      <span>Migration</span>

                      <code>
                        {item.migration ?? "Sem migration"}
                      </code>
                    </div>

                    <div>
                      <span>Data</span>

                      <strong>
                        {formatarData(data)}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="botao-secundario"
                      onClick={() =>
                        setDetalheAberto(
                          aberto
                            ? null
                            : item.execucaoId,
                        )
                      }
                    >
                      {aberto
                        ? "Ocultar detalhes"
                        : "Ver detalhes"}
                    </button>
                  </div>

                  {aberto && (
                    <div className="historico-publicacoes__detalhes">
                      <div>
                        <span>Preparação</span>

                        <code>
                          {item.preparacaoId ??
                            "Não informada"}
                        </code>
                      </div>

                      <div>
                        <span>Publicação</span>

                        <code>
                          {item.publicacaoId ??
                            "Não informada"}
                        </code>
                      </div>

                      <div>
                        <span>Responsável</span>

                        <strong>
                          {item.responsavel}
                        </strong>
                      </div>

                      <div>
                        <span>Início</span>

                        <strong>
                          {formatarData(item.iniciadoEm)}
                        </strong>
                      </div>

                      <div>
                        <span>Finalização</span>

                        <strong>
                          {formatarData(item.finalizadoEm)}
                        </strong>
                      </div>

                      {item.erro && (
                        <div className="historico-publicacoes__detalhe-erro">
                          <span>Erro</span>

                          <strong>
                            {item.erro.codigo ??
                              "Erro não identificado"}
                          </strong>

                          <p>
                            {item.erro.mensagem ??
                              "Sem mensagem detalhada."}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
    </section>
  );
}

export default HistoricoPublicacoes;
