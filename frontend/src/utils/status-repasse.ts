// Status de produção/repasse — fonte única de rótulo (varredura 18).
//
// Contrato esperado do backend para produção de CORTESIA concluída:
// statusRepasse = "CORTESIA" (não "CANCELADO"). O frontend já
// exibe "Cortesia" com badge próprio em produção/fechamento/
// relatórios/exportação; aliases defensivos abaixo cobrem grafias
// equivalentes caso o backend feche outro nome, sem nunca cair no
// rótulo "Cancelado" para cortesia.
export const STATUS_REPASSE = [
  "PREVISTO",
  "LIBERADO",
  "EM_FECHAMENTO",
  "COMPENSADO",
  "PAGO",
  "CORTESIA",
  "CANCELADO",
] as const;

export type StatusRepasse = (typeof STATUS_REPASSE)[number];

const NOMES_STATUS_REPASSE: Record<string, string> = {
  PREVISTO: "Previsto",
  LIBERADO: "Liberado",
  EM_FECHAMENTO: "Em fechamento",
  COMPENSADO: "Compensado",
  PAGO: "Pago",
  CORTESIA: "Cortesia",
  CORTESIA_CONCLUIDA: "Cortesia",
  CONCLUIDO_CORTESIA: "Cortesia",
  CANCELADO: "Cancelado",
};

export function ehStatusCortesia(
  status: string | null | undefined,
): boolean {
  return (
    status === "CORTESIA" ||
    status === "CORTESIA_CONCLUIDA" ||
    status === "CONCLUIDO_CORTESIA"
  );
}

export function nomeStatusRepasse(
  status: string | null | undefined,
): string {
  if (!status) {
    return "—";
  }

  return (
    NOMES_STATUS_REPASSE[status] ||
    status
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/^./, (letra) => letra.toUpperCase())
  );
}

// Classe do badge padronizado: cortesia nunca usa a classe de
// cancelado, mesmo se vier com alias.
export function classeStatusRepasse(
  status: string | null | undefined,
): string {
  if (ehStatusCortesia(status)) {
    return "status-cortesia";
  }

  return `status-${String(status || "")
    .toLowerCase()
    .replaceAll("_", "-")}`;
}
