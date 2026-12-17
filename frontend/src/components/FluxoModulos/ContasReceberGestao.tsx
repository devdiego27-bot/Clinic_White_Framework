import { criarControladorAvisos } from "../../utils/avisos";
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
import MensagemAcao from "../MensagemAcao";
import { aoAtualizarFinanceiro, notificarAtualizacaoFinanceira, saldoExibidoContaCancelada } from "../../utils/atualizacao-financeira";
import BaixaParcelaReceberModal, {
  type DadosBaixaParcela,
} from "./BaixaParcelaReceberModal";
import "./fluxo-modulos.css";

const NOMES_STATUS: Record<string, string> = {
  PENDENTE: "Pendente",
  PARCIAL: "Parcial",
  PAGA: "Paga",
  ATRASADA: "Atrasada",
  CANCELADA: "Cancelada",
};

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
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso: mostrarMensagem, mostrarErro } =
    criarControladorAvisos(setMensagem, setErro);
  const [busca, setBusca] = useState(contexto.pacienteNome || "");
  const [status, setStatus] = useState("");
  const [vencimentoDe, setVencimentoDe] = useState("");
  const [vencimentoAte, setVencimentoAte] = useState("");
  const [baixa, setBaixa] = useState<BaixaSelecionada | null>(null);
  const [formaInicialBaixa, setFormaInicialBaixa] = useState("");
  const [formas, setFormas] = useState<FormaPagamentoCadastrada[]>([]);
  const [salvando, setSalvando] = useState(false);
  const sequenciaCargaRef = useRef(0);
  const carregar = useCallback(async () => {
    const sequencia = ++sequenciaCargaRef.current;
    try {
      setCarregando(true);
      mostrarErro("");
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
      mostrarErro(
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

  useEffect(
    () => aoAtualizarFinanceiro(() => void carregar()),
    [carregar],
  );

  // Mensagem junto à ação (varredura 13): MensagemAcao acima da
  // tabela de contas, mesmo padrão da ficha do paciente.

  useEffect(() => {
    listarFormasPagamentoCadastradas(areaAtiva)
      .then(setFormas)
      .catch(() => setFormas([]));
  }, [areaAtiva]);

  function abrirBaixa(conta: ContaReceberGestao, parcela: ParcelaReceberGestao) {
    // Recebimento pré-seleciona a forma combinada no orçamento/
    // conta (varredura 10): o select já abre nela, e só troca se o
    // recebimento foi diferente. Nome cadastrado casa sem acento/
    // caixa; sem cadastro correspondente, a combinada entra como
    // opção própria no modal único de baixa.
    const combinada = String(conta.formaPagamento ?? "").trim();
    const cadastrada = formas.find(
      (forma) => forma.nome.trim().toLowerCase() === combinada.toLowerCase(),
    );
    setFormaInicialBaixa(cadastrada?.nome || combinada);
    setBaixa({ conta, parcela });
    mostrarErro("");
    mostrarMensagem("");
  }

  async function confirmarBaixa(dados: DadosBaixaParcela) {
    if (!baixa) return;
    const valor = dados.valor;
    try {
      setSalvando(true);
      mostrarErro("");
      const baixaFeita = baixa;
      await baixarParcelaReceber(baixa.parcela.id, {
        valor,
        formaPagamento: dados.formaPagamento || undefined,
        dataPagamento: dados.dataPagamento || undefined,
        numeroDocumento: dados.numeroDocumento || undefined,
        observacoes: dados.observacoes || undefined,
      });
      // Varredura 9: parcela paga sai de pendente/atrasada na hora,
      // com resumo local; a recarga abaixo reconcilia. Antes a tela
      // só mudava depois da recarga (atrasada/falha = lista velha).
      // Cards na hora (varredura 17): calcula fora do updater de
      // estado — efeito colateral dentro do updater (avisar o pai)
      // pode ser descartado/duplicado pelo React e o card do topo
      // ficava velho até recarregar.
      if (resposta) {
        const saldoParcela = Math.max(
          0,
          baixaFeita.parcela.valor - (baixaFeita.parcela.valorPago || 0) - valor,
        );
        const itens = resposta.itens.map((conta) =>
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
          ...resposta.resumo,
          totalRecebido: resposta.resumo.totalRecebido + valor,
          totalPendente: Math.max(0, resposta.resumo.totalPendente - valor),
          totalVencido:
            baixaFeita.parcela.status === "ATRASADA"
              ? Math.max(0, resposta.resumo.totalVencido - valor)
              : resposta.resumo.totalVencido,
        };
        setResposta({ ...resposta, itens, resumo: resumoAtualizado });
        aoAtualizarResumo?.(resumoAtualizado);
      }
      notificarAtualizacaoFinanceira("receber");
      mostrarMensagem(
        `Recebimento registrado para ${baixa.conta.paciente?.nome || "o paciente"}.`,
      );
      setBaixa(null);
      await carregar();
    } catch (erroBaixa) {
      mostrarErro(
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

      <MensagemAcao erro={baixa ? "" : erro} sucesso={mensagem} />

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
                      <small>{`Saldo ${saldoExibidoContaCancelada(conta.status, formatarMoedaFluxo(conta.saldo))}`}</small>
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
        <BaixaParcelaReceberModal
          key={baixa.parcela.id}
          descricaoConta={baixa.conta.descricao}
          pacienteNome={baixa.conta.paciente?.nome || "Paciente"}
          parcelaNumero={baixa.parcela.numero}
          parcelaValor={baixa.parcela.valor}
          parcelaValorPago={baixa.parcela.valorPago || 0}
          vencimento={baixa.parcela.vencimento}
          opcoesFormaPagamento={formas.map((forma) => ({
            valor: forma.nome,
            rotulo: rotuloFormaComArea(forma.nome, forma.areaSistema),
          }))}
          formaInicial={formaInicialBaixa}
          salvando={salvando}
          erroExterno={erro}
          onFechar={() => setBaixa(null)}
          onConfirmar={confirmarBaixa}
        />
      )}
    </section>
  );
}

export default ContasReceberGestao;
