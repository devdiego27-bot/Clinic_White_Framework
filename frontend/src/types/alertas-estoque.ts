export interface ResumoAlertasEstoque {
  estoqueBaixo: { quantidade: number; itens: unknown[] };
  validade: {
    vencidos: unknown[];
    ate30Dias: unknown[];
    de31a60Dias: unknown[];
    normal: unknown[];
    semValidade: unknown[];
  };
}
