import { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  aprovarOrcamento,
  formatarDataCalendario,
  formatarMoedaFluxo,
  listarFormasPagamentoCadastradas,
  type AprovacaoOrcamentoResultado,
  type FormaPagamentoCadastrada,
} from "../../services/fluxo-modulos";
import { urlReceberGestao } from "../../utils/contexto-fluxo";
import {
  resolverFormaSelecionadaId,
  rotuloFormaComArea,
} from "../../services/area-e-forma-pagamento";
import { formatarValorClinica } from "../../utils/rotulos-clinica";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  normalizarTextoCampoMoeda,
  textoInputMoedaPtBr,
  previaParcelasCentavos,
  rotuloParcelamento,
} from "../../utils/moeda-centavos";
import MensagemAcao from "../MensagemAcao";
import "./fluxo-modulos.css";

export interface OrcamentoParaAprovar {
  id: string;
  titulo: string | null;
  total: number;
  parcelas: number;
  formaPagamento: string | null;
  primeiroVencimento?: string | null;
  origem?: string | null;
  pacienteId: string;
  pacienteNome?: string | null;
  contaReceber?: { id: string } | null;
}

interface AprovacaoOrcamentoModalProps {
  orcamento: OrcamentoParaAprovar | null;
  onFechar: () => void;
  onAprovado: (resultado: AprovacaoOrcamentoResultado) => void;
}

function hojeLocal() {
  const agora = new Date();
  const local = new Date(
    agora.getTime() - agora.getTimezoneOffset() * 60 * 1000,
  );
  return local.toISOString().slice(0, 10);
}

// Aprovação com conferência editável: valor, parcelas, forma de
// pagamento (lista fechada das cadastradas) e primeiro vencimento
// antes de confirmar. Reaprovar sincroniza a mesma conta, sem
// duplicar; depois de gerar, o formulário fecha (não fica vazio
// ativo duplicando conta).
function AprovacaoOrcamentoModal({
  orcamento,
  onFechar,
  onAprovado,
}: AprovacaoOrcamentoModalProps) {
  const { areaAtiva } = useAuth();
  const [valorTotal, setValorTotal] = useState("");
  const [parcelas, setParcelas] = useState("1");
  const [formaPagamento, setFormaPagamento] = useState("");
  const [primeiroVencimento, setPrimeiroVencimento] = useState(hojeLocal());
  const [formas, setFormas] = useState<FormaPagamentoCadastrada[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [conflitoDuplicada, setConflitoDuplicada] = useState(false);
  const [resultado, setResultado] =
    useState<AprovacaoOrcamentoResultado | null>(null);

  useEffect(() => {
    if (!orcamento) return;
    const totalSeguro = Number(orcamento.total);
    setValorTotal(
      Number.isFinite(totalSeguro) && totalSeguro >= 0
        ? textoInputMoedaPtBr(totalSeguro, { zero: true })
        : "",
    );
    const parcelasSeguras = Math.trunc(Number(orcamento.parcelas));
    setParcelas(
      String(
        Number.isFinite(parcelasSeguras) && parcelasSeguras > 0
          ? parcelasSeguras
          : 1,
      ),
    );
    setFormaPagamento(orcamento.formaPagamento || "");
    setPrimeiroVencimento(
      orcamento.primeiroVencimento?.slice(0, 10) || hojeLocal(),
    );
    setErro("");
    setConflitoDuplicada(false);
    setResultado(null);
    listarFormasPagamentoCadastradas(areaAtiva)
      .then((itens) => {
        setFormas(itens);
        // Forma combinada (nome gravado) resolve para o ID estável;
        // sem forma combinada, nenhuma pré-seleção (varredura 9).
        setFormaPagamento((atual) =>
          atual
            ? resolverFormaSelecionadaId(itens, atual, areaAtiva) || atual
            : atual,
        );
      })
      .catch(() => setFormas([]));
  }, [orcamento?.id, areaAtiva]);

  if (!orcamento) return null;

  const conta = resultado?.contaReceberGerada;

  async function confirmar(confirmarCobrancaDistinta = false) {
    if (!orcamento) return;
    const valorNumerico = centavosParaNumero(centavosOuZero(valorTotal));
    // Zero é cortesia (desconto de 100%): aprova sem conta.
    // Negativo nunca aprova.
    if (!Number.isFinite(valorNumerico) || valorNumerico < 0 || valorTotal.trim() === "") {
      setErro(
        "Informe um valor total válido (zero para cortesia) para aprovar o orçamento.",
      );
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      const resposta = await aprovarOrcamento(
        orcamento.id,
        {
          valorTotal: valorNumerico,
          numeroParcelas: Math.max(1, Math.trunc(Number(parcelas) || 1)),
          primeiroVencimento: primeiroVencimento || undefined,
          formaPagamento: formaPagamento || undefined,
          ...(confirmarCobrancaDistinta ? { confirmarCobrancaDistinta: true } : {}),
        },
        orcamento.origem,
      );
      setResultado(resposta);
      onAprovado(resposta);
    } catch (erroAprovacao) {
      const dadosErro = axios.isAxiosError(erroAprovacao)
        ? erroAprovacao.response?.data
        : null;
      setConflitoDuplicada(
        dadosErro?.codigo === "COBRANCA_POSSIVEL_DUPLICADA" ||
          dadosErro?.codigo === "CONTA_POSSIVEL_DUPLICADA",
      );
      setErro(
        dadosErro?.erro || "Não foi possível aprovar o orçamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fluxo-modal-fundo" role="dialog" aria-modal="true" aria-label="Aprovar orçamento e gerar conta">
      <div className="fluxo-modal">
        <h3>Aprovar orçamento e gerar conta</h3>
        <p>
          {orcamento.titulo || "Orçamento"}
          {orcamento.pacienteNome ? ` — ${orcamento.pacienteNome}` : ""}
        </p>


        {resultado && !conta ? (
          <>
            <MensagemAcao sucesso="Orçamento aprovado como cortesia (valor zero): nenhuma conta a receber foi gerada." />
            <div className="fluxo-modal-acoes">
              <button type="button" className="fluxo-botao fluxo-botao--principal" onClick={onFechar}>
                Fechar
              </button>
            </div>
          </>
        ) : conta ? (
          <>
            <div className="fluxo-modal-sucesso" role="status">
              <strong>
                {conta.contaReutilizada || conta.adotada
                  ? "Conta existente reutilizada — cobrança única, sem duplicar."
                  : conta.criada
                    ? "Conta a receber gerada."
                    : "Conta a receber sincronizada, sem duplicar."}
              </strong>
              {conta.avisoCobrancaUnica ? <div>{conta.avisoCobrancaUnica}</div> : null}
              <div>
                {conta.descricao} — {formatarMoedaFluxo(conta.valorTotal)} em{" "}
                {conta.numeroParcelas}x
                {conta.formaPagamento ? ` via ${formatarValorClinica(conta.formaPagamento)}` : ""}.
              </div>
              {conta.parcelas?.length ? (
                <ul>
                  {conta.parcelas.map((parcela) => (
                    <li key={parcela.id}>
                      Parcela {parcela.numero}:{" "}
                      {formatarMoedaFluxo(parcela.valor)} — vence em{" "}
                      {formatarDataCalendario(parcela.vencimento)} (
                      {formatarValorClinica(parcela.status)})
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="fluxo-modal-acoes">
              <button type="button" className="fluxo-botao" onClick={onFechar}>
                Fechar
              </button>
              <Link
                className="fluxo-botao fluxo-botao--principal"
                to={urlReceberGestao({
                  pacienteId: orcamento.pacienteId,
                  pacienteNome: orcamento.pacienteNome || undefined,
                  contaId: conta.id,
                  orcamentoId: orcamento.id,
                })}
              >
                Ir para Receber
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="fluxo-modal-grade">
              <label>
                Valor total (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={valorTotal}
                  onChange={(evento) => setValorTotal(evento.target.value)}
                  onBlur={(evento) =>
                    setValorTotal(normalizarTextoCampoMoeda(evento.target.value))
                  }
                />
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
                  {formaPagamento &&
                  !formas.some(
                    (forma) =>
                      forma.id === formaPagamento ||
                      forma.nome === formaPagamento,
                  ) ? (
                    <option value={formaPagamento}>
                      {rotuloFormaComArea(formaPagamento, null)}
                    </option>
                  ) : null}
                </select>
                {formas.length === 0 && !formaPagamento ? (
                  <small>
                    Nenhuma forma cadastrada ativa encontrada; cadastre em
                    Formas de Pagamento.
                  </small>
                ) : null}
              </label>
              <label>
                Primeiro vencimento
                <input
                  type="date"
                  value={primeiroVencimento}
                  onChange={(evento) =>
                    setPrimeiroVencimento(evento.target.value)
                  }
                />
              </label>
            </div>
            <p>
              Total a aprovar:{" "}
              <strong>{formatarCentavos(centavosOuZero(valorTotal))}</strong>
              {" — "}
              <strong>
                {rotuloParcelamento(
                  centavosOuZero(valorTotal),
                  Math.max(1, Math.trunc(Number(parcelas) || 1)),
                )}
              </strong>
              {" — "}
              {previaParcelasCentavos(
                centavosOuZero(valorTotal),
                Math.max(1, Math.trunc(Number(parcelas) || 1)),
              )
                .map((valor) => formatarCentavos(valor))
                .join(" + ")}{" "}
              = {formatarCentavos(centavosOuZero(valorTotal))}
            </p>
            {conflitoDuplicada ? (
              <div className="fluxo-modal-erro" role="alert">
                <p>
                  A aprovação foi bloqueada para não duplicar a cobrança.
                  Só confirme abaixo se tiver certeza de que é outra
                  cobrança, distinta da já existente.
                </p>
                <button
                  type="button"
                  className="fluxo-botao"
                  onClick={() => void confirmar(true)}
                  disabled={salvando}
                >
                  Confirmo: é uma cobrança distinta, gerar outra conta
                </button>
              </div>
            ) : null}
            <MensagemAcao erro={erro} />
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
                onClick={() => void confirmar()}
                disabled={salvando}
              >
                {salvando ? "Gerando conta..." : "Confirmar aprovação"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default AprovacaoOrcamentoModal;
