import { useEffect, useRef, useState } from "react";
import {
  buscarProcedimentosArea,
  formatarMoedaFluxo,
  type ProcedimentoBusca,
} from "../../services/fluxo-modulos";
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

  useEffect(() => {
    if (procedimentoSelecionado) {
      setBusca(procedimentoSelecionado.nome);
    } else if (nomeInicial) {
      setBusca(nomeInicial);
    }
  }, [procedimentoSelecionado?.id, nomeInicial]);

  function buscar(texto: string) {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => {
      setCarregando(true);
      buscarProcedimentosArea(texto)
        .then((itens) => {
          setOpcoes(itens);
          setAberto(true);
        })
        .catch(() => {
          setOpcoes([]);
          setAberto(true);
        })
        .finally(() => setCarregando(false));
    }, 250);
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
          ) : opcoes.length === 0 ? (
            <div className="fluxo-seletor-vazio">
              Nenhum procedimento cadastrado nesta área com essa busca.
            </div>
          ) : (
            opcoes.map((procedimento) => (
              <button
                key={procedimento.id}
                type="button"
                role="option"
                aria-selected={procedimentoSelecionado?.id === procedimento.id}
                className="fluxo-seletor-item"
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => {
                  onSelecionar(procedimento);
                  setBusca(procedimento.nome);
                  setAberto(false);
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
