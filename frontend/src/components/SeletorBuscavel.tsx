import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filtrarOpcoesSeletor } from "../utils/busca-e-datas";
import { rotuloAreaSistema } from "../utils/area-sistema";

// Seletor com busca digitável (2026-12-12; varredura 5): substitui o
// <select> puro em paciente/profissional/produto. Regras:
// - A busca digitada é respeitada: focar/sair e voltar não apaga o
//   termo nem troca o texto pelo rótulo selecionado no meio da busca.
// - Enter escolhe a opção destacada (ou a única restante) sem exigir
//   clique; sem opção segura, Enter não submete o formulário.
// - A lista abre para cima quando não há espaço embaixo, para não
//   cobrir validade/campos seguintes nem sair da tela.
// - Fecha com Escape, Tab, clique fora ou seleção; acessível
//   (combobox/listbox, aria-activedescendant, setas/Home/End).
// O valor guardado continua sendo o id; texto sem seleção não vale.

export interface OpcaoSeletorBuscavel {
  valor: string;
  rotulo: string;
  detalhe?: string;
  // Selo de área quando a API devolve areaSistema.
  areaSistema?: string | null;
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
  const [busca, setBusca] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(0);
  const [paraCima, setParaCima] = useState(false);
  const [paraEsquerda, setParaEsquerda] = useState(false);
  const caixaRef = useRef<HTMLDivElement>(null);
  // Após selecionar, o clique no <label> que envolve o seletor
  // (modal de agendamento) refocava o campo e reabria a lista
  // vazia/branca de ~260px (varredura 10). Ignora a reabertura
  // imediata pós-seleção; clicar de novo depois abre normalmente.
  const ignorarAberturaAteRef = useRef(0);
  const entradaRef = useRef<HTMLInputElement>(null);
  // Valor vindo de fora (trocar de paciente/agendamento com o
  // seletor montado): busca digitada da seleção anterior não pode
  // filtrar/misturar com a nova (varredura 12).
  const valorAnteriorRef = useRef(valor);
  useEffect(() => {
    if (valorAnteriorRef.current !== valor) {
      valorAnteriorRef.current = valor;
      setBusca(null);
      setDestacado(0);
    }
  }, [valor]);
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const idLista = `${idBase}-lista`;

  // Sem duplicar (ex.: fornecedor devolvido duas vezes pela API).
  const opcoesUnicas = useMemo(() => {
    const vistas = new Set<string>();
    return opcoes.filter((opcao) => {
      if (vistas.has(opcao.valor)) return false;
      vistas.add(opcao.valor);
      return true;
    });
  }, [opcoes]);

  const filtradas = useMemo(
    () =>
      filtrarOpcoesSeletor(
        opcoesUnicas,
        busca ?? "",
        (opcao) =>
          `${opcao.rotulo} ${opcao.detalhe ?? ""} ${rotuloAreaSistema(opcao.areaSistema) ?? ""}`,
      ),
    [busca, opcoesUnicas],
  );

  useEffect(() => {
    function fechar(evento: MouseEvent) {
      if (!caixaRef.current?.contains(evento.target as Node)) {
        setAberto(false);
      }
    }
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, []);

  function abrir() {
    if (disabled) return;
    if (Date.now() < ignorarAberturaAteRef.current) return;
    const caixa = caixaRef.current?.getBoundingClientRect();
    if (caixa) {
      const espacoAbaixo = window.innerHeight - caixa.bottom;
      setParaCima(espacoAbaixo < 280 && caixa.top > espacoAbaixo);
      // Dropdown largo (varredura 8): se não cabe à direita do campo,
      // alinha pela borda direita em vez de sair da tela/modal.
      const larguraLista = Math.min(448, window.innerWidth - 32);
      setParaEsquerda(caixa.left + larguraLista > window.innerWidth - 16);
    }
    setAberto(true);
  }

  function fechar() {
    setAberto(false);
    // Busca sem seleção não vale: volta ao rótulo selecionado.
    setBusca(null);
  }

  function escolher(opcao: OpcaoSeletorBuscavel) {
    ignorarAberturaAteRef.current = Date.now() + 350;
    valorAnteriorRef.current = opcao.valor;
    onChange(opcao.valor);
    setBusca(null);
    setAberto(false);
  }

  const textoExibido = busca ?? selecionada?.rotulo ?? "";
  // Destaque sempre dentro da lista ATUAL: resultado da busca
  // anterior nunca fica destacado/selecionável por Enter.
  const indiceDestacado = Math.min(
    destacado,
    Math.max(filtradas.length - 1, 0),
  );
  const opcaoDestacada = filtradas[indiceDestacado];

  return (
    <div ref={caixaRef} style={{ position: "relative", width: "100%", minWidth: 0 }}>
      <input
        ref={entradaRef}
        type="search"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={aberto}
        aria-controls={idLista}
        aria-activedescendant={
          aberto && opcaoDestacada
            ? `${idBase}-opcao-${indiceDestacado}`
            : undefined
        }
        aria-autocomplete="list"
        required={required && !valor}
        disabled={disabled}
        value={textoExibido}
        placeholder={selecionada ? selecionada.rotulo : placeholder}
        title={selecionada ? selecionada.rotulo : undefined}
        autoComplete="off"
        style={{ width: "100%", boxSizing: "border-box", minWidth: 0 }}
        onFocus={() => {
          // Respeita a busca digitada: focar não apaga o termo.
          abrir();
          if (busca === null) setDestacado(0);
        }}
        onChange={(evento) => {
          const texto = evento.target.value;
          setBusca(texto);
          abrir();
          setDestacado(0);
          // Digitar uma busca nova limpa a seleção anterior na hora
          // (varredura 12): texto digitado sem escolher não pode
          // salvar o paciente da busca anterior que continuava no
          // valor escondido.
          if (valor && texto !== (selecionada?.rotulo ?? "")) {
            valorAnteriorRef.current = "";
            onChange("");
          }
        }}
        onBlur={() => {
          // Clique numa opção dispara mousedown antes do blur; o
          // fechamento por clique fora já tratou. Aqui só fecha se o
          // foco saiu da caixa inteira.
          window.setTimeout(() => {
            if (!caixaRef.current?.contains(document.activeElement)) {
              fechar();
            }
          }, 0);
        }}
        onKeyDown={(evento) => {
          if (evento.key === "ArrowDown") {
            evento.preventDefault();
            abrir();
            setDestacado((atual) =>
              Math.min(atual + 1, Math.max(filtradas.length - 1, 0)),
            );
          } else if (evento.key === "ArrowUp") {
            evento.preventDefault();
            abrir();
            setDestacado((atual) => Math.max(atual - 1, 0));
          } else if (evento.key === "Home" && aberto) {
            evento.preventDefault();
            setDestacado(0);
          } else if (evento.key === "End" && aberto) {
            evento.preventDefault();
            setDestacado(Math.max(filtradas.length - 1, 0));
          } else if (evento.key === "Enter") {
            // Enter nunca submete com busca pendente: escolhe a
            // destacada/única quando seguro; senão, só impede o
            // envio acidental do formulário.
            if (aberto || busca !== null) {
              evento.preventDefault();
              const opcao =
                filtradas.length === 1 ? filtradas[0] : opcaoDestacada;
              if (opcao && (aberto || busca?.trim())) escolher(opcao);
            }
          } else if (evento.key === "Escape") {
            evento.preventDefault();
            fechar();
          } else if (evento.key === "Tab") {
            fechar();
          }
        }}
      />
      {aberto && !disabled && (
        <div
          id={idLista}
          className="seletor-buscavel-lista"
          role="listbox"
          aria-label={ariaLabel}
          style={{
            position: "absolute",
            zIndex: 60,
            ...(paraEsquerda ? { right: 0 } : { left: 0 }),
            width: "min(28rem, calc(100vw - 2rem))",
            minWidth: "min(100%, calc(100vw - 2rem))",
            maxWidth: "calc(100vw - 2rem)",
            ...(paraCima
              ? { bottom: "calc(100% + 4px)" }
              : { top: "calc(100% + 4px)" }),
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
              role="option"
              aria-selected={valor === ""}
              style={estiloOpcao(false)}
              onMouseDown={(evento) => evento.preventDefault()}
              onClick={() => escolher({ valor: "", rotulo: rotuloVazio })}
            >
              {rotuloVazio}
            </button>
          )}
          {filtradas.map((opcao, indice) => {
            const selo = "areaSistema" in opcao ? rotuloAreaSistema(opcao.areaSistema) : null;
            return (
              <button
                key={opcao.valor}
                id={`${idBase}-opcao-${indice}`}
                type="button"
                role="option"
                aria-selected={opcao.valor === valor}
                style={estiloOpcao(indice === indiceDestacado)}
                onMouseDown={(evento) => evento.preventDefault()}
                onMouseEnter={() => setDestacado(indice)}
                onClick={() => escolher(opcao)}
                title={selo ? `${opcao.rotulo} · ${selo}` : opcao.rotulo}
              >
                {opcao.rotulo}
                {selo ? (
                  <span
                    style={{
                      marginLeft: 8,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--primary-muted, rgba(198,169,107,.14))",
                      color: "var(--primary-active, #967f51)",
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {selo}
                  </span>
                ) : null}
                {opcao.detalhe ? (
                  <small style={{ display: "block", color: "#64748b" }}>
                    {opcao.detalhe}
                  </small>
                ) : null}
              </button>
            );
          })}
          {filtradas.length === 0 && (
            <div style={{ padding: "10px 12px", color: "#64748b" }}>
              Nenhum resultado para “{busca ?? ""}”.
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
    background: destacado
      ? "var(--primary-muted, rgba(198,169,107,.18))"
      : "transparent",
    cursor: "pointer",
    font: "inherit",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    color: "#0f172a",
  };
}
