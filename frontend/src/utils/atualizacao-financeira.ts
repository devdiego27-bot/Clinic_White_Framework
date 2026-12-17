// Varredura 17: cards/contagens desatualizados até recarregar.
// Toda ação de dinheiro (receber, estornar, cancelar conta,
// fechar/desfazer repasse, pagar/estornar repasse, recibo) avisa
// aqui; as telas financeiras montadas (financeiro do paciente,
// Gestão Financeira, Produção/Repasse, Dashboard) recarregam os
// agregados na hora, sem reload da página. O aviso também vai
// para outras abas do mesmo navegador via storage.
export const EVENTO_ATUALIZACAO_FINANCEIRA = "clinica:financeiro-atualizado";
const CHAVE_STORAGE = "clinica:financeiro-atualizado-em";

export function notificarAtualizacaoFinanceira(origem: string): void {
  try {
    window.dispatchEvent(
      new CustomEvent(EVENTO_ATUALIZACAO_FINANCEIRA, { detail: { origem } }),
    );
    window.localStorage.setItem(
      CHAVE_STORAGE,
      JSON.stringify({ origem, em: Date.now() }),
    );
  } catch {
    // Sem window/storage (teste/SSR): a recarga local da tela que
    // executou a ação continua valendo.
  }
}

export function aoAtualizarFinanceiro(
  recarregar: () => void,
): () => void {
  const tratar = () => recarregar();
  const tratarStorage = (evento: StorageEvent) => {
    if (evento.key === CHAVE_STORAGE) recarregar();
  };
  window.addEventListener(EVENTO_ATUALIZACAO_FINANCEIRA, tratar);
  window.addEventListener("storage", tratarStorage);
  return () => {
    window.removeEventListener(EVENTO_ATUALIZACAO_FINANCEIRA, tratar);
    window.removeEventListener("storage", tratarStorage);
  };
}

// Saldo de conta/parcela cancelada não é dívida: exibe "—"
// (varredura 17), nunca o saldo que restava antes do cancelamento.
export function saldoExibidoContaCancelada(
  status: string | null | undefined,
  saldoFormatado: string,
): string {
  return status === "CANCELADA" || status === "CANCELADO"
    ? "—"
    : saldoFormatado;
}
