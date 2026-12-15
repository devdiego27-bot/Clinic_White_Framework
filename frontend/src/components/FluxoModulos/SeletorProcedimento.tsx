import { useEffect, useRef, useState } from "react";
import {
  buscarProcedimentosArea,
  formatarMoedaFluxo,
  type ProcedimentoBusca,
} from "../../services/fluxo-modulos";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";
import "./fluxo-modulos.css";

interface SeletorProcedimentoProps {
  rotulo: string;
  procedimentoSelecionado: ProcedimentoBusca | null;
  nomeInicial?: string;
  placeholder?: string;
  onSelecionar: (procedimento: ProcedimentoBusca | null) => void;
}

// Busca/autocomplete nos procedimentos cadastrados da área ativa
// (nome + valor + duração). A seleção é explícita: digitar limpa o
// vínculo e só o clique numa opção vincula o procedimentoId.
function SeletorProcedimento({
  rotulo,
  procedimentoSelecionado,
  nomeInicial = "",
  placeholder = "Digite para buscar o procedimento",
  onSelecionar,
}: SeletorProcedimentoProps) {
  const [busca, setBusca] = useState(nomeInicial);
  const [opcoes, setOpcoes] = useState<ProcedimentoBusca[]>([]);
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const temporizador = useRef<number | null>(null);
  const sequenciaBusca = useRef(0);

  useEffect(() => {
    // Sem procedimento e sem nome inicial, o campo limpa: o modal
    // novo não retém o procedimento/título do agendamento anterior.
    setBusca(procedimentoSelecionado?.nome || nomeInicial || "");
    if (!procedimentoSelecionado && !nomeInicial) setAberto(false);
  }, [procedimentoSelecionado?.id, nomeInicial]);

  function buscar(texto: string) {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    const sequencia = ++sequenciaBusca.current;
    temporizador.current = window.setTimeout(() => {
      setCarregando(true);
      buscarProcedimentosArea(texto)
        .then((itens) => {
          // Resposta antiga não sobrescreve o filtro atual.
          if (sequencia !== sequenciaBusca.current) return;
          setOpcoes(
            texto.trim()
              ? itens.filter((item) =>
                  textoCorrespondeBusca(
                    `${item.nome} ${item.categoria || ""}`,
                    texto,
                  ),
                )
              : itens,
          );
          setAberto(true);
        })
        .catch(() => {
          if (sequencia !== sequenciaBusca.current) return;
          setOpcoes([]);
          setAberto(true);
        })
        .finally(() => {
          if (sequencia === sequenciaBusca.current) setCarregando(false);
        });
    }, 250);
  }

  // Filtro imediato do digitado sobre a lista já carregada
  // (varredura 10: a lista não filtrava enquanto digitava, só
  // depois da resposta da API — e resposta antiga/unfiltered
  // parecia ignorar o termo). A API continua sendo consultada e
  // o resultado dela passa pelo mesmo filtro.
  const termoDigitado =
    busca.trim() && busca !== procedimentoSelecionado?.nome
      ? busca.trim()
      : "";
  const opcoesExibidas = termoDigitado
    ? opcoes.filter((item) =>
        textoCorrespondeBusca(
          `${item.nome} ${item.categoria || ""}`,
          termoDigitado,
        ),
      )
    : opcoes;

  function fecharLista() {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    sequenciaBusca.current += 1;
    setAberto(false);
    setCarregando(false);
  }

  return (
    <div className="fluxo-seletor">
      <span>{rotulo}</span>
      <input
        type="search"
        value={busca}
        placeholder={placeholder}
        aria-label={rotulo}
        onFocus={() => buscar(busca === procedimentoSelecionado?.nome ? "" : busca)}
        onChange={(evento) => {
          const texto = evento.target.value;
          setBusca(texto);
          if (procedimentoSelecionado && texto !== procedimentoSelecionado.nome) {
            onSelecionar(null);
          }
          buscar(texto);
        }}
        onBlur={() => window.setTimeout(() => setAberto(false), 180)}
      />
      {procedimentoSelecionado ? (
        <div className="fluxo-seletor-selecionado">
          <span>
            <strong>{procedimentoSelecionado.nome}</strong> —{" "}
            {formatarMoedaFluxo(procedimentoSelecionado.valorPadrao)}
            {procedimentoSelecionado.duracaoMinutos
              ? ` • ${procedimentoSelecionado.duracaoMinutos} min`
              : ""}
          </span>
            <button
            type="button"
            onClick={() => {
              fecharLista();
              onSelecionar(null);
              setBusca("");
            }}
          >
            Trocar
          </button>
        </div>
      ) : (
        <small>Selecione um procedimento da lista para vincular.</small>
      )}
      {aberto && (
        <div className="fluxo-seletor-lista" role="listbox" aria-label={rotulo}>
          {carregando ? (
            <div className="fluxo-seletor-vazio">Buscando procedimentos...</div>
          ) : opcoesExibidas.length === 0 ? (
            <div className="fluxo-seletor-vazio">
              Nenhum procedimento cadastrado nesta área com essa busca.
            </div>
          ) : (
            opcoesExibidas.map((procedimento) => (
              <button
                key={procedimento.id}
                type="button"
                role="option"
                aria-selected={procedimentoSelecionado?.id === procedimento.id}
                className="fluxo-seletor-item"
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => {
                  fecharLista();
                  onSelecionar(procedimento);
                  setBusca(procedimento.nome);
                }}
              >
                <span>
                  <strong>{procedimento.nome}</strong>
                  {procedimento.categoria ? (
                    <small> {procedimento.categoria}</small>
                  ) : null}
                </span>
                <small>
                  {formatarMoedaFluxo(procedimento.valorPadrao)}
                  {procedimento.duracaoMinutos
                    ? ` • ${procedimento.duracaoMinutos} min`
                    : ""}
                </small>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default SeletorProcedimento;
