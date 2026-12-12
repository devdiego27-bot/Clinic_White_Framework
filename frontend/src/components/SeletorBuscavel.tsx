import { useEffect, useMemo, useRef, useState } from "react";
import { textoCorrespondeBusca } from "../utils/busca-e-datas";

// Seletor com busca digitável (2026-12-12): substitui o <select> puro
// em paciente/profissional/produto, onde navegar por teclado escolhia
// a pessoa errada. Digite parte do nome, use ↑/↓ e Enter, ou clique.
// O valor guardado continua sendo o id; texto sem seleção não vale.

export interface OpcaoSeletorBuscavel {
  valor: string;
  rotulo: string;
  detalhe?: string;
}

interface SeletorBuscavelProps {
  valor: string;
  opcoes: OpcaoSeletorBuscavel[];
  onChange: (valor: string) => void;
  placeholder?: string;
  rotuloVazio?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export default function SeletorBuscavel({
  valor,
  opcoes,
  onChange,
  placeholder = "Digite para buscar...",
  rotuloVazio,
  required,
  disabled,
  ariaLabel,
}: SeletorBuscavelProps) {
  const selecionada = opcoes.find((opcao) => opcao.valor === valor);
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(0);
  const caixaRef = useRef<HTMLDivElement>(null);

  const filtradas = useMemo(() => {
    // Qualquer termo, em qualquer ordem, sem acento dos dois lados
    // ("silva maria" e "maria silva" acham "Maria da Silva").
    const lista = busca.trim()
      ? opcoes.filter((opcao) =>
          textoCorrespondeBusca(
            `${opcao.rotulo} ${opcao.detalhe ?? ""}`,
            busca,
          ),
        )
      : opcoes;
    return lista.slice(0, 30);
  }, [busca, opcoes]);

  useEffect(() => {
    function fechar(evento: MouseEvent) {
      if (!caixaRef.current?.contains(evento.target as Node)) {
        setAberto(false);
        setBusca("");
      }
    }
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, []);

  function escolher(opcao: OpcaoSeletorBuscavel) {
    onChange(opcao.valor);
    setBusca("");
    setAberto(false);
  }

  return (
    <div ref={caixaRef} style={{ position: "relative" }}>
      <input
        type="search"
        aria-label={ariaLabel}
        required={required && !valor}
        disabled={disabled}
        value={aberto ? busca : selecionada?.rotulo ?? ""}
        placeholder={selecionada ? selecionada.rotulo : placeholder}
        autoComplete="off"
        onFocus={() => {
          setAberto(true);
          setBusca("");
          setDestacado(0);
        }}
        onChange={(evento) => {
          setBusca(evento.target.value);
          setAberto(true);
          setDestacado(0);
          if (!evento.target.value) onChange("");
        }}
        onKeyDown={(evento) => {
          if (evento.key === "ArrowDown") {
            evento.preventDefault();
            setAberto(true);
            setDestacado((atual) =>
              Math.min(atual + 1, filtradas.length - 1),
            );
          } else if (evento.key === "ArrowUp") {
            evento.preventDefault();
            setDestacado((atual) => Math.max(atual - 1, 0));
          } else if (evento.key === "Enter" && aberto) {
            const opcao = filtradas[destacado];
            if (opcao) {
              evento.preventDefault();
              escolher(opcao);
            }
          } else if (evento.key === "Escape") {
            setAberto(false);
            setBusca("");
          }
        }}
      />
      {aberto && !disabled && (
        <div
          role="listbox"
          style={{
            position: "absolute",
            zIndex: 60,
            left: 0,
            right: 0,
            top: "calc(100% + 4px)",
            maxHeight: 260,
            overflowY: "auto",
            background: "#fff",
            border: "1px solid rgba(15,23,42,.16)",
            borderRadius: 10,
            boxShadow: "0 14px 34px rgba(15,23,42,.18)",
          }}
        >
          {rotuloVazio && (
            <button
              type="button"
              style={estiloOpcao(false)}
              onClick={() => escolher({ valor: "", rotulo: rotuloVazio })}
            >
              {rotuloVazio}
            </button>
          )}
          {filtradas.map((opcao, indice) => (
            <button
              key={opcao.valor}
              type="button"
              role="option"
              aria-selected={opcao.valor === valor}
              style={estiloOpcao(indice === destacado)}
              onMouseEnter={() => setDestacado(indice)}
              onClick={() => escolher(opcao)}
            >
              {opcao.rotulo}
              {opcao.detalhe ? (
                <small style={{ display: "block", color: "#64748b" }}>
                  {opcao.detalhe}
                </small>
              ) : null}
            </button>
          ))}
          {filtradas.length === 0 && (
            <div style={{ padding: "10px 12px", color: "#64748b" }}>
              Nenhum resultado para “{busca}”.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function estiloOpcao(destacado: boolean): React.CSSProperties {
  return {
    display: "block",
    width: "100%",
    textAlign: "left",
    padding: "9px 12px",
    border: "none",
    background: destacado ? "rgba(198,169,107,.18)" : "transparent",
    cursor: "pointer",
    font: "inherit",
    color: "#0f172a",
  };
}
