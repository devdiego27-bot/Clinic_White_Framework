import { useState } from "react";
import type { FormEvent } from "react";
import {
  centavosOuZero,
  centavosParaNumero,
  formatarCentavos,
  paraCentavos,
  saldoRestanteCentavos,
  textoInputSaldo,
} from "../../utils/moeda-centavos";
import { formatarDataPura } from "../../utils/busca-e-datas";
import { validarBaixaParcela } from "../../utils/baixa-parcela";
import "./fluxo-modulos.css";

// Baixa de parcela a receber em UM componente só (varredura 12,
// duplicidade 3.5): a aba Financeiro do paciente e a Gestão
// Financeira (aba Receber) usam este mesmo modal, com as mesmas
// capacidades e validações — valor (com "Saldo total"), forma de
// pagamento cadastrada, data, documento/autorização e observações.
// Antes eram dois modais separados e o da Gestão era capado (sem
// documento/observações e sem travar valor acima do saldo na tela).
// O backend continua sendo o mesmo registrarPagamento; quem chama
// decide o endpoint e o que fazer depois (recarga/resumo local).

export interface DadosBaixaParcela {
  valor: number;
  formaPagamento: string;
  dataPagamento: string;
  numeroDocumento: string;
  observacoes: string;
}

export interface OpcaoFormaBaixa {
  valor: string;
  rotulo: string;
}

interface BaixaParcelaReceberModalProps {
  descricaoConta: string;
  pacienteNome?: string | null;
  parcelaNumero: number;
  parcelaValor: number;
  parcelaValorPago: number;
  vencimento?: string | null;
  opcoesFormaPagamento: OpcaoFormaBaixa[];
  formaInicial?: string;
  salvando?: boolean;
  erroExterno?: string;
  onFechar: () => void;
  onConfirmar: (dados: DadosBaixaParcela) => void | Promise<void>;
}

function hojeLocal() {
  const agora = new Date();
  const local = new Date(
    agora.getTime() - agora.getTimezoneOffset() * 60 * 1000,
  );
  return local.toISOString().slice(0, 10);
}

function BaixaParcelaReceberModal({
  descricaoConta,
  pacienteNome,
  parcelaNumero,
  parcelaValor,
  parcelaValorPago,
  vencimento,
  opcoesFormaPagamento,
  formaInicial = "",
  salvando = false,
  erroExterno = "",
  onFechar,
  onConfirmar,
}: BaixaParcelaReceberModalProps) {
  const saldoCentavos = saldoRestanteCentavos(
    parcelaValor,
    parcelaValorPago,
  );
  const [valor, setValor] = useState(() =>
    textoInputSaldo(centavosParaNumero(saldoCentavos)),
  );
  const [formaPagamento, setFormaPagamento] = useState(formaInicial);
  const [dataPagamento, setDataPagamento] = useState(hojeLocal());
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState("");
  const erroExibido = erro || erroExterno;

  function confirmar(evento: FormEvent) {
    evento.preventDefault();
    const erroValidacao = validarBaixaParcela({
      valorTexto: valor,
      formaPagamento,
      dataPagamento,
      saldoCentavos,
      temFormasCadastradas: opcoesFormaPagamento.length > 0,
    });
    if (erroValidacao) {
      setErro(erroValidacao);
      return;
    }
    setErro("");
    void onConfirmar({
      valor: centavosParaNumero(centavosOuZero(valor)),
      formaPagamento,
      dataPagamento,
      numeroDocumento: numeroDocumento.trim(),
      observacoes: observacoes.trim(),
    });
  }

  return (
    <div
      className="fluxo-modal-fundo"
      role="dialog"
      aria-modal="true"
      aria-label="Registrar recebimento"
      onClick={() => {
        if (!salvando) onFechar();
      }}
    >
      <div
        className="fluxo-modal"
        onClick={(evento) => evento.stopPropagation()}
      >
        <h3>Registrar recebimento</h3>
        <p>
          {pacienteNome ? `${pacienteNome} — ` : ""}
          {descricaoConta} · parcela {parcelaNumero}
          {vencimento
            ? `, vencimento em ${formatarDataPura(vencimento)}`
            : ""}
          .
        </p>
        <div className="fluxo-baixa-resumo">
          <div>
            <span>Valor original</span>
            <strong>
              {formatarCentavos(paraCentavos(parcelaValor) ?? 0)}
            </strong>
          </div>
          <div>
            <span>Já recebido</span>
            <strong>
              {formatarCentavos(paraCentavos(parcelaValorPago) ?? 0)}
            </strong>
          </div>
          <div>
            <span>Saldo atual</span>
            <strong>{formatarCentavos(saldoCentavos)}</strong>
          </div>
        </div>
        {erroExibido && (
          <div className="fluxo-modal-erro" role="alert">
            {erroExibido}
          </div>
        )}
        <form noValidate onSubmit={confirmar}>
          <div className="fluxo-modal-grade">
            <label>
              Valor recebido (R$) *
              <span className="fluxo-baixa-valor">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={valor}
                  onChange={(evento) => setValor(evento.target.value)}
                />
                <button
                  type="button"
                  className="fluxo-botao"
                  onClick={() =>
                    setValor(
                      textoInputSaldo(centavosParaNumero(saldoCentavos)),
                    )
                  }
                >
                  Saldo total
                </button>
              </span>
              <small>
                Para pagamento parcial, informe somente o valor recebido
                agora.
              </small>
            </label>
            <label>
              Forma de pagamento *
              <select
                value={formaPagamento}
                onChange={(evento) =>
                  setFormaPagamento(evento.target.value)
                }
                required
              >
                <option value="">Selecione a forma cadastrada</option>
                {opcoesFormaPagamento.map((forma) => (
                  <option key={forma.valor} value={forma.valor}>
                    {forma.rotulo}
                  </option>
                ))}
                {formaPagamento &&
                !opcoesFormaPagamento.some(
                  (forma) => forma.valor === formaPagamento,
                ) ? (
                  <option value={formaPagamento}>{formaPagamento}</option>
                ) : null}
              </select>
              {opcoesFormaPagamento.length === 0 && (
                <small>
                  Nenhuma forma ativa cadastrada — cadastre em Formas de
                  Pagamento.
                </small>
              )}
            </label>
            <label>
              Data do pagamento *
              <input
                type="date"
                required
                value={dataPagamento}
                onChange={(evento) =>
                  setDataPagamento(evento.target.value)
                }
              />
            </label>
            <label>
              Documento ou autorização
              <input
                value={numeroDocumento}
                onChange={(evento) =>
                  setNumeroDocumento(evento.target.value)
                }
                placeholder="Ex.: código Pix ou autorização"
              />
            </label>
            <label className="fluxo-baixa-observacoes">
              Observações
              <textarea
                rows={3}
                value={observacoes}
                onChange={(evento) => setObservacoes(evento.target.value)}
                placeholder="Informações adicionais sobre o recebimento."
              />
            </label>
          </div>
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
              type="submit"
              className="fluxo-botao fluxo-botao--principal"
              disabled={salvando}
            >
              {salvando ? "Registrando..." : "Confirmar recebimento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default BaixaParcelaReceberModal;
