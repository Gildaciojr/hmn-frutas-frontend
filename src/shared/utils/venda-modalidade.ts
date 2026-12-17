import { previewMoneyDifference } from "./decimal-preview";

/** Modalidade comercial do preço da venda (não é CIF/FOB). O servidor é a autoridade sobre o total. */
export type ModalidadeVenda = "VENDA_COLOCADA" | "VENDA_MAIS_FRETE";

export const MODALIDADES_VENDA: readonly { value: ModalidadeVenda; label: string }[] = [
  { value: "VENDA_COLOCADA", label: "Venda colocada" },
  { value: "VENDA_MAIS_FRETE", label: "Venda + frete" },
];

export function isModalidadeVenda(value: unknown): value is ModalidadeVenda {
  return value === "VENDA_COLOCADA" || value === "VENDA_MAIS_FRETE";
}

/** Persistida ou, em registros antigos/sem o campo, a modalidade original (colocada). */
export function modalidadeOuPadrao(value: unknown): ModalidadeVenda {
  return isModalidadeVenda(value) ? value : "VENDA_COLOCADA";
}

/**
 * Prévia espelhando o backend:
 * colocada = mercadoria − frete − adiantamento; mais frete = mercadoria + frete − adiantamento.
 */
export function previewTotalVenda(modalidade: ModalidadeVenda, mercadoria: number, frete: number, adiantamento: number): number {
  return modalidade === "VENDA_MAIS_FRETE"
    ? previewMoneyDifference(mercadoria, -frete, adiantamento)
    : previewMoneyDifference(mercadoria, frete, adiantamento);
}

export function descricaoFrete(modalidade: ModalidadeVenda): string {
  return modalidade === "VENDA_MAIS_FRETE"
    ? "O frete será somado ao valor da mercadoria e fica no a receber da HMN."
    : "O frete será descontado do valor colocado para chegar ao valor da mercadoria.";
}
