/**
 * Formas aceitas pelo banco (enum FormaPagamento). Uma opção fora desta lista seria recusada no
 * registro; incluir outra exige migration e decisão comercial.
 */
export const FORMAS_PAGAMENTO = ["PIX", "DINHEIRO", "TRANSFERENCIA", "CHEQUE", "BOLETO"] as const;

export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];

export function formaPagamentoValida(valor: string): valor is FormaPagamento {
  return FORMAS_PAGAMENTO.some((forma) => forma === valor);
}
