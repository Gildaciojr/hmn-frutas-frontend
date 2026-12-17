/** Rótulos em português para os enums retornados pela API (somente exibição). */
const LABELS: Record<string, string> = {
  ABERTA: "Aberta",
  FECHADA: "Fechada",
  FATURADA: "Faturada",
  ENTREGUE: "Entregue",
  CANCELADA: "Cancelada",
  CANCELADO: "Cancelado",
  BAIXADO: "Saldo encerrado",
  PENDENTE: "Pendente",
  PARCIAL: "Parcial",
  NEGOCIADO: "Negociado em acordo",
  PAGO: "Pago",
  ATRASADO: "Atrasado",
  VENCIDO: "Vencido",
  PIX: "Pix",
  DINHEIRO: "Dinheiro",
  TRANSFERENCIA: "Transferência",
  BOLETO: "Boleto",
  CARTAO: "Cartão",
  CHEQUE: "Cheque",
  PROMISSORIA: "Promissória",
  OUTRO: "Outro",
  TRUCK: "Truck",
  BITRUCK: "Bitruck",
  CARRETA: "Carreta",
};

export function enumLabel(value: string): string {
  return LABELS[value] ?? value;
}

/** Título coberto por acordo não é "pendente": o saldo está na obrigação consolidada. */
export function statusDoTitulo(titulo: {
  statusFinanceiro?: string | null;
  situacaoAcordo?: string | null;
  substituidaPorAcordoId?: string | null;
}): string {
  if (titulo.situacaoAcordo) return titulo.situacaoAcordo;
  return titulo.substituidaPorAcordoId
    ? "NEGOCIADO"
    : (titulo.statusFinanceiro ?? "PENDENTE");
}
