import { useEffect, useRef, useState } from "react";
import axios from "axios";
import api from "../../services/api";
import SeletorBuscavel from "../SeletorBuscavel";
import { useAuth } from "../../contexts/AuthContext";
import SeletorProcedimento from "./SeletorProcedimento";
import {
  formatarMoedaFluxo,
  listarFormasPagamentoCadastradas,
  listarProfissionaisReais,
  type FormaPagamentoCadastrada,
  type ProcedimentoBusca,
  type ProfissionalReal,
} from "../../services/fluxo-modulos";
import type { Orcamento } from "../../types/orcamento";
import "./fluxo-modulos.css";

interface PacienteOpcao {
  id: string;
  nome: string | null;
  telefone?: string | null;
}

interface ItemNovo {
  localId: string;
  procedimento: ProcedimentoBusca | null;
  quantidade: string;
  valorUnitario: string;
}

function hojeLocal() {
  const agora = new Date();
  const local = new Date(
    agora.getTime() - agora.getTimezoneOffset() * 60 * 1000,
  );
  return local.toISOString().slice(0, 10);
}

interface NovoOrcamentoModalProps {
  aberto: boolean;
  pacienteInicial?: { id: string; nome: string } | null;
  onFechar: () => void;
  onCriado: (orcamento: Orcamento) => void;
}

// Criar orçamento pela tela de Orçamentos (duas áreas): paciente
// buscado, item do cadastro (nome+valor+duração), forma da lista
// fechada, profissional padrão = logado.
function NovoOrcamentoModal({
  aberto,
  pacienteInicial,
  onFechar,
  onCriado,
}: NovoOrcamentoModalProps) {
  const [paciente, setPaciente] = useState<PacienteOpcao | null>(null);
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientes, setPacientes] = useState<PacienteOpcao[]>([]);
  const [listaPacientesAberta, setListaPacientesAberta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [itens, setItens] = useState<ItemNovo[]>([
    { localId: "1", procedimento: null, quantidade: "1", valorUnitario: "" },
  ]);
  const [formaPagamento, setFormaPagamento] = useState("");
  const [formas, setFormas] = useState<FormaPagamentoCadastrada[]>([]);
  const [parcelas, setParcelas] = useState("1");
  const [primeiroVencimento, setPrimeiroVencimento] = useState(hojeLocal());
  const [profissionais, setProfissionais] = useState<ProfissionalReal[]>([]);
  const [profissionalId, setProfissionalId] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const temporizador = useRef<number | null>(null);
  const { areaAtiva } = useAuth();

  useEffect(() => {
    if (!aberto) return;
    setErro("");
    if (pacienteInicial) {
      setPaciente(pacienteInicial);
      setBuscaPaciente(pacienteInicial.nome);
    }
    // Sem pré-seleção (varredura 7): forma não nasce Boleto nem a
    // primeira da lista; só formas da área ativa + Ambas.
    listarFormasPagamentoCadastradas(areaAtiva)
      .then((lista) => setFormas(lista))
      .catch(() => setFormas([]));
    listarProfissionaisReais()
      .then(({ itens: lista, profissionalPadraoId }) => {
        setProfissionais(lista);
        setProfissionalId((atual) => atual || profissionalPadraoId || "");
      })
      .catch(() => setProfissionais([]));
  }, [aberto, pacienteInicial?.id]);

  if (!aberto) return null;

  const total = itens.reduce(
    (soma, item) =>
      soma +
      (Number(item.quantidade) || 0) *
        (Number(String(item.valorUnitario).replace(",", ".")) || 0),
    0,
  );

  function buscarPacientes(texto: string) {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => {
      api
        .get<PacienteOpcao[] | { pacientes?: PacienteOpcao[] }>("/pacientes", {
          params: texto.trim() ? { pesquisa: texto.trim() } : {},
        })
        .then((resposta) => {
          const lista = Array.isArray(resposta.data)
            ? resposta.data
            : resposta.data.pacientes ?? [];
          setPacientes(lista.slice(0, 30));
          setListaPacientesAberta(true);
        })
        .catch(() => {
          setPacientes([]);
          setListaPacientesAberta(true);
        });
    }, 250);
  }

  async function salvar() {
    if (!paciente) {
      setErro("Selecione o paciente do orçamento.");
      return;
    }
    const itensValidos = itens.filter((item) => item.procedimento);
    if (itensValidos.length === 0) {
      setErro("Selecione pelo menos um procedimento do cadastro.");
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      const resposta = await api.post<Orcamento>(
        `/pacientes/${paciente.id}/orcamentos`,
        {
          titulo: titulo.trim() || "Orçamento",
          data: hojeLocal(),
          status: "RASCUNHO",
          desconto: 0,
          acrescimo: 0,
          formaPagamento: formaPagamento || null,
          parcelas: Math.max(1, Math.trunc(Number(parcelas) || 1)),
          primeiroVencimento: primeiroVencimento || undefined,
          profissionalId: profissionalId || undefined,
          itens: itensValidos.map((item) => ({
            procedimentoId: item.procedimento?.id,
            quantidade: Number(item.quantidade) || 1,
            valorUnitario:
              Number(String(item.valorUnitario).replace(",", ".")) ||
              item.procedimento?.valorPadrao,
          })),
          pontosAplicacao: [],
        },
      );
      onCriado(resposta.data);
      onFechar();
    } catch (erroSalvar) {
      setErro(
        axios.isAxiosError(erroSalvar)
          ? erroSalvar.response?.data?.erro ||
              "Não foi possível criar o orçamento."
          : "Não foi possível criar o orçamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="fluxo-modal-fundo"
      role="dialog"
      aria-modal="true"
      aria-label="Novo orçamento"
    >
      <div className="fluxo-modal" style={{ width: "min(720px, 100%)" }}>
        <h3>Novo orçamento</h3>
        <p>
          Orçamento unificado da área ativa, com item do cadastro e
          profissional escolhido por você, sem padrão presumido.
        </p>
        {erro && (
          <div className="fluxo-modal-erro" role="alert">
            {erro}
          </div>
        )}
        <div className="fluxo-modal-grade">
          <div className="fluxo-seletor">
            <span>Paciente *</span>
            <input
              type="search"
              value={buscaPaciente}
              placeholder="Digite para buscar o paciente"
              aria-label="Paciente"
              onFocus={() => buscarPacientes(paciente ? "" : buscaPaciente)}
              onChange={(evento) => {
                const texto = evento.target.value;
                setBuscaPaciente(texto);
                if (paciente && texto !== paciente.nome) setPaciente(null);
                buscarPacientes(texto);
              }}
              onBlur={() =>
                window.setTimeout(() => setListaPacientesAberta(false), 180)
              }
            />
            {paciente && (
              <div className="fluxo-seletor-selecionado">
                <span>
                  <strong>{paciente.nome}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPaciente(null);
                    setBuscaPaciente("");
                  }}
                >
                  Trocar
                </button>
              </div>
            )}
            {listaPacientesAberta && (
              <div className="fluxo-seletor-lista" role="listbox">
                {pacientes.length === 0 ? (
                  <div className="fluxo-seletor-vazio">
                    Nenhum paciente encontrado.
                  </div>
                ) : (
                  pacientes.map((opcao) => (
                    <button
                      key={opcao.id}
                      type="button"
                      role="option"
                      aria-selected={paciente?.id === opcao.id}
                      className="fluxo-seletor-item"
                      onMouseDown={(evento) => evento.preventDefault()}
                      onClick={() => {
                        setPaciente(opcao);
                        setBuscaPaciente(opcao.nome || "");
                        setListaPacientesAberta(false);
                      }}
                    >
                      <span>
                        <strong>{opcao.nome || "Paciente"}</strong>
                      </span>
                      <small>{opcao.telefone || ""}</small>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <label>
            Título
            <input
              value={titulo}
              placeholder="Ex.: Plano de tratamento"
              onChange={(evento) => setTitulo(evento.target.value)}
            />
          </label>
        </div>

        {itens.map((item, indice) => (
          <div key={item.localId} className="fluxo-modal-grade" style={{ marginTop: 12 }}>
            <SeletorProcedimento
              rotulo={`Procedimento ${indice + 1} *`}
              procedimentoSelecionado={item.procedimento}
              onSelecionar={(procedimento) =>
                setItens((atuais) =>
                  atuais.map((linha) =>
                    linha.localId === item.localId
                      ? {
                          ...linha,
                          procedimento,
                          valorUnitario: procedimento
                            ? String(procedimento.valorPadrao)
                            : linha.valorUnitario,
                        }
                      : linha,
                  ),
                )
              }
            />
            <label>
              Quantidade
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={item.quantidade}
                onChange={(evento) =>
                  setItens((atuais) =>
                    atuais.map((linha) =>
                      linha.localId === item.localId
                        ? { ...linha, quantidade: evento.target.value }
                        : linha,
                    ),
                  )
                }
              />
            </label>
            <label>
              Valor unitário (R$)
              <input
                type="number"
                min="0"
                step="0.01"
                value={item.valorUnitario}
                onChange={(evento) =>
                  setItens((atuais) =>
                    atuais.map((linha) =>
                      linha.localId === item.localId
                        ? { ...linha, valorUnitario: evento.target.value }
                        : linha,
                    ),
                  )
                }
              />
            </label>
          </div>
        ))}
        <button
          type="button"
          className="fluxo-botao"
          style={{ marginTop: 10 }}
          onClick={() =>
            setItens((atuais) => [
              ...atuais,
              {
                localId: String(Date.now()),
                procedimento: null,
                quantidade: "1",
                valorUnitario: "",
              },
            ])
          }
        >
          + Adicionar procedimento
        </button>

        <div className="fluxo-modal-grade" style={{ marginTop: 14 }}>
          <label>
            Forma de pagamento
            <select
              value={formaPagamento}
              onChange={(evento) => setFormaPagamento(evento.target.value)}
            >
              <option value="">Selecione a forma cadastrada</option>
              {formas.map((forma) => (
                <option key={forma.id} value={forma.nome}>
                  {forma.nome}
                  {!forma.areaSistema || forma.areaSistema === "AMBAS"
                    ? " · Ambas"
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Parcelas
            <input
              type="number"
              min="1"
              step="1"
              value={parcelas}
              onChange={(evento) => setParcelas(evento.target.value)}
            />
          </label>
          <label>
            Primeiro vencimento
            <input
              type="date"
              value={primeiroVencimento}
              onChange={(evento) => setPrimeiroVencimento(evento.target.value)}
            />
          </label>
          <label>
            Profissional responsável
            <SeletorBuscavel
              ariaLabel="Profissional responsável"
              placeholder="Digite o nome do profissional..."
              rotuloVazio="Usuário logado (padrão)"
              valor={profissionalId}
              opcoes={profissionais.map((profissional) => ({
                valor: profissional.id,
                rotulo: profissional.nome + (profissional.usuarioLogado ? " (você)" : ""),
              }))}
              onChange={setProfissionalId}
            />
          </label>
        </div>

        <p>
          Total: <strong>{formatarMoedaFluxo(total)}</strong>
        </p>
        <div className="fluxo-modal-acoes">
          <button
            type="button"
            className="fluxo-botao"
            onClick={onFechar}
            disabled={salvando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="fluxo-botao fluxo-botao--principal"
            onClick={() => void salvar()}
            disabled={salvando}
          >
            {salvando ? "Criando..." : "Criar orçamento"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default NovoOrcamentoModal;
