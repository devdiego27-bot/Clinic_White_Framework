import { useEffect, useRef, useState } from "react";
import axios from "axios";
import api from "../../services/api";
import SeletorBuscavel from "../SeletorBuscavel";
import { useAuth } from "../../contexts/AuthContext";
import SeletorProcedimento from "./SeletorProcedimento";
import AvisoSemProfissionais from "../AvisoSemProfissionais";
import {
  listarFormasPagamentoCadastradas,
  listarProfissionaisReais,
  type FormaPagamentoCadastrada,
  type ProcedimentoBusca,
  type ProfissionalReal,
} from "../../services/fluxo-modulos";
import type { Orcamento } from "../../types/orcamento";
import { profissionalVisivelNaArea } from "../../utils/profissional-padrao";
import { rotuloFormaComArea } from "../../services/area-e-forma-pagamento";
import { exemplosPorArea } from "../../utils/area-sistema";
import {
  filtrarOpcoesSeletor,
  normalizarTextoBusca,
} from "../../utils/busca-e-datas";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  previaParcelasCentavos,
  rotuloParcelamento,
  normalizarTextoCampoMoeda,
  paraCentavos,
  totalItemCentavos,
  textoInputMoedaPtBr,
} from "../../utils/moeda-centavos";
import {
  confirmarDescartarAlteracoes,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";
import "./fluxo-modulos.css";

interface PacienteOpcao {
  id: string;
  nome: string | null;
  telefone?: string | null;
}

interface ItemNovo {
  localId: string;
  procedimento: ProcedimentoBusca | null;
  // Item livre (varredura 8): nome digitado sem vincular procedimento
  // cadastrado. Antes a linha sem procedimento era descartada em
  // silêncio no salvar, mesmo contando no total exibido (R$ 300 no
  // formulário virava orçamento de R$ 188,88).
  nomeLivre: string;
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
// fechada, profissional escolhido explicitamente.
function NovoOrcamentoModal({
  aberto,
  pacienteInicial,
  onFechar,
  onCriado,
}: NovoOrcamentoModalProps) {
  const [paciente, setPaciente] = useState<PacienteOpcao | null>(null);
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientes, setPacientes] = useState<PacienteOpcao[]>([]);
  // Termo que produziu a lista atual + busca em andamento
  // (varredura 12): resultado da busca anterior nunca é exibido
  // como se fosse da busca atual enquanto a nova não volta.
  const [termoPacientesBuscado, setTermoPacientesBuscado] =
    useState<string | null>(null);
  const [buscandoPacientes, setBuscandoPacientes] = useState(false);
  const [listaPacientesAberta, setListaPacientesAberta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [itens, setItens] = useState<ItemNovo[]>([
    {
      localId: "1",
      procedimento: null,
      nomeLivre: "",
      quantidade: "1",
      valorUnitario: "",
    },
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
  const sequenciaBuscaPaciente = useRef(0);
  const { areaAtiva } = useAuth();

  useEffect(() => {
    if (!aberto) {
      // Fechar invalida busca pendente: resposta tardia não
      // repovoa a lista da próxima abertura.
      sequenciaBuscaPaciente.current += 1;
      if (temporizador.current) window.clearTimeout(temporizador.current);
      setBuscandoPacientes(false);
      setListaPacientesAberta(false);
      return;
    }
    setErro("");
    // Abrir de novo não herda paciente/busca/resultados da abertura
    // anterior (varredura 12).
    sequenciaBuscaPaciente.current += 1;
    setPacientes([]);
    setTermoPacientesBuscado(null);
    setBuscandoPacientes(false);
    setListaPacientesAberta(false);
    if (pacienteInicial) {
      setPaciente(pacienteInicial);
      setBuscaPaciente(pacienteInicial.nome);
    } else {
      setPaciente(null);
      setBuscaPaciente("");
    }
    // Sem pré-seleção (varredura 7): forma não nasce Boleto nem a
    // primeira da lista; só formas da área ativa + Ambas.
    listarFormasPagamentoCadastradas(areaAtiva)
      .then((lista) => setFormas(lista))
      .catch(() => setFormas([]));
    // Sem profissional presumido (varredura 8): nem o logado nem o
    // padrão da API entram sozinhos; demo/Outro e só da outra área
    // nem aparecem. A escolha é explícita e obrigatória no salvar.
    listarProfissionaisReais()
      .then(({ itens: lista }) => {
        setProfissionais(
          lista.filter((profissional) =>
            profissionalVisivelNaArea(profissional, areaAtiva),
          ),
        );
      })
      .catch(() => setProfissionais([]));
  }, [aberto, pacienteInicial?.id]);

  const sujo =
    aberto &&
    Boolean(
      titulo.trim() ||
        formaPagamento ||
        profissionalId ||
        itens.some(
          (item) =>
            item.procedimento || item.nomeLivre.trim() || item.valorUnitario,
        ),
    );
  useAlteracoesNaoSalvas(sujo && !salvando);

  if (!aberto) return null;

  const valorItemCentavos = (item: ItemNovo) =>
    totalItemCentavos(item.quantidade, item.valorUnitario);
  // Linha que entra no orçamento: procedimento cadastrado OU nome
  // livre. Linha totalmente vazia é ignorada; linha com valor/
  // quantidade mas sem nome nem procedimento bloqueia no salvar —
  // nunca é descartada em silêncio nem entra no total exibido.
  const itemEntra = (item: ItemNovo) =>
    Boolean(item.procedimento || item.nomeLivre.trim());
  const itemVazio = (item: ItemNovo) =>
    !itemEntra(item) &&
    !centavosOuZero(item.valorUnitario) &&
    (item.quantidade.trim() === "" || Number(item.quantidade) === 1);
  const totalCentavos = itens
    .filter(itemEntra)
    .reduce((soma, item) => soma + valorItemCentavos(item), 0);

  function buscarPacientes(texto: string) {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    const sequencia = ++sequenciaBuscaPaciente.current;
    // Enquanto a busca atual não volta, a lista anterior sai de
    // cena (mostra "Buscando..."), sem misturar resultados.
    setBuscandoPacientes(true);
    setListaPacientesAberta(true);
    temporizador.current = window.setTimeout(() => {
      api
        .get<PacienteOpcao[] | { pacientes?: PacienteOpcao[] }>("/pacientes", {
          params: texto.trim() ? { pesquisa: texto.trim() } : {},
        })
        .then((resposta) => {
          // Resposta fora de ordem não sobrescreve a busca atual
          // (varredura 11: parecia que digitar só reordenava).
          if (sequencia !== sequenciaBuscaPaciente.current) return;
          const lista = Array.isArray(resposta.data)
            ? resposta.data
            : resposta.data.pacientes ?? [];
          setPacientes(lista);
          setTermoPacientesBuscado(normalizarTextoBusca(texto));
          setBuscandoPacientes(false);
          setListaPacientesAberta(true);
        })
        .catch(() => {
          if (sequencia !== sequenciaBuscaPaciente.current) return;
          setPacientes([]);
          setTermoPacientesBuscado(normalizarTextoBusca(texto));
          setBuscandoPacientes(false);
          setListaPacientesAberta(true);
        });
    }, 250);
  }
  // Lista exibida: só resultados DO TERMO ATUAL, filtrados de
  // forma síncrona. Termo diferente do buscado (digitando, debounce
  // ou resposta a caminho) = nenhum resultado anterior exibido.
  const termoAtualPacientes = normalizarTextoBusca(
    paciente ? "" : buscaPaciente,
  );
  const pacientesDoTermoAtual =
    !buscandoPacientes && termoPacientesBuscado === termoAtualPacientes
      ? pacientes
      : [];
  const pacientesVisiveis = filtrarOpcoesSeletor(
    pacientesDoTermoAtual,
    paciente ? "" : buscaPaciente,
    (opcao) => `${opcao.nome ?? ""} ${opcao.telefone ?? ""}`,
  );

  async function salvar() {
    if (!paciente) {
      setErro("Selecione o paciente do orçamento.");
      return;
    }
    if (!profissionalId) {
      setErro("Selecione o profissional responsável pelo orçamento.");
      return;
    }
    const incompleto = itens.findIndex(
      (item) => !itemEntra(item) && !itemVazio(item),
    );
    if (incompleto >= 0) {
      setErro(
        `Item ${incompleto + 1} tem valor/quantidade mas nenhum procedimento nem nome livre: ` +
          "selecione um procedimento do cadastro ou informe o nome livre do item. " +
          "Nada foi salvo para não descartar esse valor.",
      );
      return;
    }
    const itensValidos = itens.filter(itemEntra);
    if (itensValidos.length === 0) {
      setErro(
        "Adicione pelo menos um item: procedimento do cadastro ou nome livre.",
      );
      return;
    }
    const semQuantidade = itensValidos.findIndex(
      (item) => !(Number(String(item.quantidade).replace(",", ".")) > 0),
    );
    if (semQuantidade >= 0) {
      setErro(`Informe uma quantidade válida no item ${semQuantidade + 1}.`);
      return;
    }
    const semValor = itensValidos.findIndex(
      (item) =>
        (paraCentavos(item.valorUnitario) ?? -1) < 0 ||
        item.valorUnitario.trim() === "",
    );
    if (semValor >= 0 && !itensValidos[semValor].procedimento) {
      setErro(
        `Informe quantidade e valor unitário do item livre "${itensValidos[semValor].nomeLivre.trim()}".`,
      );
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
          itens: itensValidos.map((item) =>
            item.procedimento
              ? {
                  procedimentoId: item.procedimento.id,
                  procedimento: item.procedimento.nome,
                  quantidade:
                    Number(String(item.quantidade).replace(",", ".")) || 1,
                  valorUnitario:
                    centavosParaNumero(centavosOuZero(item.valorUnitario)) ||
                    item.procedimento.valorPadrao,
                }
              : {
                  // Item livre entra completo: nome, quantidade e
                  // valor no orçamento, no total e na cobrança.
                  procedimento: item.nomeLivre.trim(),
                  quantidade:
                    Number(String(item.quantidade).replace(",", ".")) || 1,
                  valorUnitario: centavosParaNumero(
                    centavosOuZero(item.valorUnitario),
                  ),
                },
          ),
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
              onFocus={() => {
                if (!paciente) buscarPacientes(buscaPaciente);
              }}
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
                    setPacientes([]);
                    setTermoPacientesBuscado(null);
                    setListaPacientesAberta(false);
                  }}
                >
                  Trocar
                </button>
              </div>
            )}
            {listaPacientesAberta && (
              <div className="fluxo-seletor-lista" role="listbox">
                {buscandoPacientes ? (
                  <div className="fluxo-seletor-vazio" role="status">
                    Buscando pacientes...
                  </div>
                ) : pacientesVisiveis.length === 0 ? (
                  <div className="fluxo-seletor-vazio">
                    Nenhum paciente encontrado.
                  </div>
                ) : (
                  pacientesVisiveis.map((opcao) => (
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
              placeholder={exemplosPorArea.tituloOrcamento(areaAtiva)}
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
                            ? textoInputMoedaPtBr(procedimento.valorPadrao)
                            : linha.valorUnitario,
                        }
                      : linha,
                  ),
                )
              }
            />
            {!item.procedimento && (
              <label>
                Nome livre do item (sem vincular procedimento)
                <input
                  value={item.nomeLivre}
                  placeholder={exemplosPorArea.nomeLivreItemOrcamento(areaAtiva)}
                  onChange={(evento) =>
                    setItens((atuais) =>
                      atuais.map((linha) =>
                        linha.localId === item.localId
                          ? { ...linha, nomeLivre: evento.target.value }
                          : linha,
                      ),
                    )
                  }
                />
              </label>
            )}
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
                type="text"
                inputMode="decimal"
                placeholder="0,00"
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
                onBlur={(evento) =>
                  setItens((atuais) =>
                    atuais.map((linha) =>
                      linha.localId === item.localId
                        ? {
                            ...linha,
                            valorUnitario: normalizarTextoCampoMoeda(
                              evento.target.value,
                            ),
                          }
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
                nomeLivre: "",
                quantidade: "1",
                valorUnitario: "",
              },
            ])
          }
        >
          + Adicionar item (procedimento ou nome livre)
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
                <option
                  key={forma.id}
                  value={forma.id}
                  title={rotuloFormaComArea(forma.nome, forma.areaSistema)}
                >
                  {rotuloFormaComArea(forma.nome, forma.areaSistema)}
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
              placeholder="Selecione o profissional responsável"
              required
              valor={profissionalId}
              opcoes={profissionais.map((profissional) => ({
                valor: profissional.id,
                rotulo: profissional.nome + (profissional.usuarioLogado ? " (você)" : ""),
              }))}
              onChange={setProfissionalId}
            />
            {profissionais.length === 0 && <AvisoSemProfissionais />}
          </label>
        </div>

        <p>
          Total: <strong>{formatarCentavos(totalCentavos)}</strong>
          {totalCentavos > 0 && (
            <>
              {" — "}
              <strong>
                {rotuloParcelamento(
                  totalCentavos,
                  Math.max(1, Math.trunc(Number(parcelas) || 1)),
                )}
              </strong>{" "}
              (
              {previaParcelasCentavos(
                totalCentavos,
                Math.max(1, Math.trunc(Number(parcelas) || 1)),
              )
                .map((valor) => formatarCentavos(valor))
                .join(" + ")}
              )
            </>
          )}
        </p>
        <div className="fluxo-modal-acoes">
          <button
            type="button"
            className="fluxo-botao"
            onClick={() => {
              void confirmarDescartarAlteracoes("fechar este orçamento").then(
                (descartar) => {
                  if (descartar) onFechar();
                },
              );
            }}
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
