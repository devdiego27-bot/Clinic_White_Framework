import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  baixarParcelaReceber,
  formatarDataCalendario,
  formatarMoedaFluxo,
  listarContasReceberGestao,
  listarFormasPagamentoCadastradas,
  type ContaReceberGestao,
  type FormaPagamentoCadastrada,
  type ParcelaReceberGestao,
  type RespostaContasReceberGestao,
} from "../../services/fluxo-modulos";
import { lerContextoFluxo, urlFinanceiroPaciente } from "../../utils/contexto-fluxo";
import { formatarValorClinica } from "../../utils/rotulos-clinica";
import { rotuloFormaComArea } from "../../services/area-e-forma-pagamento";
import {
  centavosOuZero,
  centavosParaNumero,
  centavosParaTextoInput,
  paraCentavos,
} from "../../utils/moeda-centavos";
import "./fluxo-modulos.css";

const NOMES_STATUS: Record<string, string> = {
  PENDENTE: "Pendente",
  PARCIAL: "Parcial",
  PAGA: "Paga",
  ATRASADA: "Atrasada",
  CANCELADA: "Cancelada",
};

function hojeLocal() {
  const agora = new Date();
  const local = new Date(
    agora.getTime() - agora.getTimezoneOffset() * 60 * 1000,
  );
  return local.toISOString().slice(0, 10);
}

interface BaixaSelecionada {
  conta: ContaReceberGestao;
  parcela: ParcelaReceberGestao;
}

// Aba Receber da Gestão Financeira: mesmos dados da aba Financeiro
// do paciente, com filtro por paciente/vencimento/status e baixa
// de pagamento. Após a baixa, lista e resumo atualizam sem
// recarregar a página (parcela sai de "Atrasada").
function ContasReceberGestao({
  aoAtualizarResumo,
}: {
  aoAtualizarResumo?: (
    resumo: RespostaContasReceberGestao["resumo"],
  ) => void;
}) {
  const [parametros] = useSearchParams();
  const contexto = lerContextoFluxo(parametros);
  const [resposta, setResposta] =
    useState<RespostaContasReceberGestao | null>(null);
  const { areaAtiva } = useAuth();
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [busca, setBusca] = useState(contexto.pacienteNome || "");
  const [status, setStatus] = useState("");
  const [vencimentoDe, setVencimentoDe] = useState("");
  const [vencimentoAte, setVencimentoAte] = useState("");
  const [baixa, setBaixa] = useState<BaixaSelecionada | null>(null);
  const [valorBaixa, setValorBaixa] = useState("");
  const [formaBaixa, setFormaBaixa] = useState("");
  const [dataBaixa, setDataBaixa] = useState(hojeLocal());
  const [formas, setFormas] = useState<FormaPagamentoCadastrada[]>([]);
  const [salvando, setSalvando] = useState(false);
  const avisoRef = useRef<HTMLDivElement | null>(null);

  const sequenciaCargaRef = useRef(0);
  const carregar = useCallback(async () => {
    const sequencia = ++sequenciaCargaRef.current;
    try {
      setCarregando(true);
      setErro("");
      const dados = await listarContasReceberGestao({
        busca,
        status,
        vencimentoDe,
        vencimentoAte,
        limite: 100,
      });
      if (sequencia !== sequenciaCargaRef.current) return;
      setResposta(dados);
      // Cards do topo da Gestao acompanham esta aba (e recalculam
      // apos cada baixa, sem recarregar a pagina).
      aoAtualizarResumo?.(dados.resumo);
    } catch (erroCarregamento) {
      if (sequencia !== sequenciaCargaRef.current) return;
      setErro(
        axios.isAxiosError(erroCarregamento)
          ? erroCarregamento.response?.data?.erro ||
              "Não foi possível carregar as contas a receber."
          : "Não foi possível carregar as contas a receber.",
      );
    } finally {
      if (sequencia === sequenciaCargaRef.current) setCarregando(false);
    }
  }, [busca, status, vencimentoDe, vencimentoAte, aoAtualizarResumo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (mensagem || erro) {
      avisoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [mensagem, erro]);

  useEffect(() => {
    listarFormasPagamentoCadastradas(areaAtiva)
      .then(setFormas)
      .catch(() => setFormas([]));
  }, [areaAtiva]);

  function abrirBaixa(conta: ContaReceberGestao, parcela: ParcelaReceberGestao) {
    const saldoCentavos = Math.max(
      0,
      (paraCentavos(parcela.valor) ?? 0) -
        (paraCentavos(parcela.valorPago || 0) ?? 0),
    );
    setBaixa({ conta, parcela });
    setValorBaixa(centavosParaTextoInput(saldoCentavos));
    // Recebimento pré-seleciona a forma combinada no orçamento/
    // conta (varredura 10): o select já abre nela, e só troca se o
    // recebimento foi diferente. Nome cadastrado casa sem acento/
    // caixa; sem cadastro correspondente, a combinada entra como
    // opção própria com selo Ambas.
    const combinada = String(conta.formaPagamento ?? "").trim();
    const cadastrada = formas.find(
      (forma) => forma.nome.trim().toLowerCase() === combinada.toLowerCase(),
    );
    setFormaBaixa(cadastrada?.nome || combinada);
    setDataBaixa(hojeLocal());
    setErro("");
  }

  async function confirmarBaixa() {
    if (!baixa) return;
    const valor = centavosParaNumero(centavosOuZero(valorBaixa));
    if (!Number.isFinite(valor) || valor <= 0) {
      setErro("Informe um valor recebido maior que zero.");
      return;
    }
    if (!formaBaixa && !baixa.conta.formaPagamento) {
      setErro(
        "Esta conta não tem forma combinada: selecione a forma do recebimento.",
      );
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      const baixaFeita = baixa;
      await baixarParcelaReceber(baixa.parcela.id, {
        valor,
        formaPagamento: formaBaixa || undefined,
        dataPagamento: dataBaixa || undefined,
      });
      // Varredura 9: parcela paga sai de pendente/atrasada na hora,
      // com resumo local; a recarga abaixo reconcilia. Antes a tela
      // só mudava depois da recarga (atrasada/falha = lista velha).
      setResposta((atual) => {
        if (!atual) return atual;
        const saldoParcela = Math.max(
          0,
          baixaFeita.parcela.valor - (baixaFeita.parcela.valorPago || 0) - valor,
        );
        const itens = atual.itens.map((conta) =>
          conta.id !== baixaFeita.conta.id
            ? conta
            : {
                ...conta,
                saldo: Math.max(0, conta.saldo - valor),
                status:
                  Math.max(0, conta.saldo - valor) <= 0.005
                    ? "PAGA"
                    : conta.status === "PENDENTE"
                      ? "PARCIAL"
                      : conta.status,
                parcelas: conta.parcelas.map((parcela) =>
                  parcela.id !== baixaFeita.parcela.id
                    ? parcela
                    : {
                        ...parcela,
                        valorPago: (parcela.valorPago || 0) + valor,
                        status: saldoParcela <= 0.005 ? "PAGA" : parcela.status === "PENDENTE" ? "PARCIAL" : parcela.status,
                      },
                ),
              },
        );
        const resumoAtualizado = {
          ...atual.resumo,
          totalRecebido: atual.resumo.totalRecebido + valor,
          totalPendente: Math.max(0, atual.resumo.totalPendente - valor),
          totalVencido:
            baixaFeita.parcela.status === "ATRASADA"
              ? Math.max(0, atual.resumo.totalVencido - valor)
              : atual.resumo.totalVencido,
        };
        aoAtualizarResumo?.(resumoAtualizado);
        return { ...atual, itens, resumo: resumoAtualizado };
      });
      setMensagem(
        `Recebimento registrado para ${baixa.conta.paciente?.nome || "o paciente"}.`,
      );
      setBaixa(null);
      await carregar();
    } catch (erroBaixa) {
      setErro(
        axios.isAxiosError(erroBaixa)
          ? erroBaixa.response?.data?.erro ||
              "Não foi possível registrar o recebimento."
          : "Não foi possível registrar o recebimento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  const resumo = resposta?.resumo;

  return (
    <section aria-label="Contas a receber">
      {resumo && (
        <div className="fluxo-pontos-totais" aria-label="Resumo a receber">
          <span>Total contratado: {formatarMoedaFluxo(resumo.total)}</span>
          <span>Recebido: {formatarMoedaFluxo(resumo.totalRecebido)}</span>
          <span>Saldo em aberto: {formatarMoedaFluxo(resumo.totalPendente)}</span>
          <span>Parcelas vencidas: {formatarMoedaFluxo(resumo.totalVencido)}</span>
        </div>
      )}

      <form
        className="fluxo-receber-filtros"
        onSubmit={(evento) => {
          evento.preventDefault();
          void carregar();
        }}
      >
        <label>
          Paciente
          <input
            type="search"
            value={busca}
            placeholder="Buscar por paciente"
            onChange={(evento) => setBusca(evento.target.value)}
          />
        </label>
        <label>
          Status
          <select value={status} onChange={(evento) => setStatus(evento.target.value)}>
            <option value="">Todos</option>
            {Object.entries(NOMES_STATUS).map(([valor, nome]) => (
              <option key={valor} value={valor}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Vencimento de
          <input
            type="date"
            value={vencimentoDe}
            onChange={(evento) => setVencimentoDe(evento.target.value)}
          />
        </label>
        <label>
          Vencimento até
          <input
            type="date"
            value={vencimentoAte}
            onChange={(evento) => setVencimentoAte(evento.target.value)}
          />
        </label>
        <button type="submit" className="fluxo-botao">
          Filtrar
        </button>
      </form>

      <div ref={avisoRef}>
        {mensagem && (
          <div className="fluxo-modal-sucesso" role="status">{mensagem}</div>
        )}
        {erro && !baixa && (
          <div className="fluxo-modal-erro" role="alert">{erro}</div>
        )}
      </div>

      {carregando ? (
        <p>Carregando contas a receber...</p>
      ) : !resposta || resposta.itens.length === 0 ? (
        <p>Nenhuma conta a receber encontrada com esses filtros.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="fluxo-receber-tabela">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Conta</th>
                <th>Parcelas</th>
                <th>Total / saldo</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {resposta.itens.map((conta) => (
                <tr
                  key={conta.id}
                  style={
                    contexto.contaId === conta.id
                      ? { background: "#fbf6ea" }
                      : undefined
                  }
                >
                  <td>
                    <strong>{conta.paciente?.nome || "Paciente"}</strong>
                    <div>
                      <Link
                        to={urlFinanceiroPaciente(conta.pacienteId, {
                          contaId: conta.id,
                        })}
                      >
                        Ver no financeiro do paciente
                      </Link>
                    </div>
                  </td>
                  <td>
                    {conta.descricao}
                    {conta.formaPagamento ? (
                      <div><small>{formatarValorClinica(conta.formaPagamento)}</small></div>
                    ) : null}
                  </td>
                  <td>
                    {conta.parcelas.map((parcela) => (
                      <div key={parcela.id}>
                        {parcela.numero}x {formatarMoedaFluxo(parcela.valor)} —
                        vence {formatarDataCalendario(parcela.vencimento)}{" "}
                        <span
                          className={`fluxo-status fluxo-status--${parcela.status.toLowerCase()}`}
                        >
                          {NOMES_STATUS[parcela.status] || parcela.status}
                        </span>{" "}
                        {parcela.status !== "PAGA" &&
                        parcela.status !== "CANCELADA" ? (
                          <button
                            type="button"
                            className="fluxo-botao"
                            onClick={() => abrirBaixa(conta, parcela)}
                          >
                            Receber
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </td>
                  <td>
                    {formatarMoedaFluxo(conta.valorTotal)}
                    <div>
                      <small>{`Saldo ${formatarMoedaFluxo(conta.saldo)}`}</small>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`fluxo-status fluxo-status--${conta.status.toLowerCase()}`}
                    >
                      {NOMES_STATUS[conta.status] || conta.status}
                    </span>
                  </td>
                  <td>
                    <Link
                      className="fluxo-botao"
                      to={urlFinanceiroPaciente(conta.pacienteId, {
                        contaId: conta.id,
                      })}
                    >
                      Ver conta
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {baixa && (
        <div
          className="fluxo-modal-fundo"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar recebimento"
        >
          <div className="fluxo-modal">
            <h3>Registrar recebimento</h3>
            <p>
              {baixa.conta.paciente?.nome || "Paciente"} — parcela{" "}
              {baixa.parcela.numero} de {formatarMoedaFluxo(baixa.parcela.valor)},
              vencimento em {formatarDataCalendario(baixa.parcela.vencimento)}.
            </p>
            {erro && <div className="fluxo-modal-erro" role="alert">{erro}</div>}
            <div className="fluxo-modal-grade">
              <label>
                Valor recebido (R$)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={valorBaixa}
                  onChange={(evento) => setValorBaixa(evento.target.value)}
                />
              </label>
              <label>
                Forma de pagamento
                <select
                  value={formaBaixa}
                  onChange={(evento) => setFormaBaixa(evento.target.value)}
                >
                  <option value="">Selecione a forma do recebimento</option>
                  {formas.map((forma) => (
                    <option
                      key={forma.id}
                      value={forma.nome}
                      title={rotuloFormaComArea(forma.nome, forma.areaSistema)}
                    >
                      {rotuloFormaComArea(forma.nome, forma.areaSistema)}
                    </option>
                  ))}
                  {formaBaixa &&
                  !formas.some((forma) => forma.nome === formaBaixa) ? (
                    <option value={formaBaixa}>
                      {rotuloFormaComArea(formaBaixa, null)}
                    </option>
                  ) : null}
                </select>
              </label>
              <label>
                Data do pagamento
                <input
                  type="date"
                  value={dataBaixa}
                  onChange={(evento) => setDataBaixa(evento.target.value)}
                />
              </label>
            </div>
            <div className="fluxo-modal-acoes">
              <button
                type="button"
                className="fluxo-botao"
                onClick={() => setBaixa(null)}
                disabled={salvando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="fluxo-botao fluxo-botao--principal"
                onClick={() => void confirmarBaixa()}
                disabled={salvando}
              >
                {salvando ? "Registrando..." : "Confirmar recebimento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default ContasReceberGestao;
