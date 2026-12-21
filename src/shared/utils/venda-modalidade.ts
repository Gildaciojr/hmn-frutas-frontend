import { previewMoneyDifference } from "./decimal-preview";

/** Modalidade comercial do preço da venda (não é CIF/FOB). O servidor é a autoridade sobre o total. */
export type ModalidadeVenda = "VENDA_COLOCADA" | "VENDA_MAIS_FRETE";

export const MODALIDADES_VENDA: readonly { value: ModalidadeVenda; label: string }[] = [
  { value: "VENDA_COLOCADA", label: "Colocado" },
  { value: "VENDA_MAIS_FRETE", label: "+ Frete" },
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

/** Marca das vendas na regra 06IJ.14: o cliente paga o frete direto ao motorista. */
export const REGRA_FRETE_ATUAL = 2;

/** Composição comercial da regra atual. `devido` é o título da HMN; o frete abatido não é caixa nem recebimento. */
export function composicaoRegraAtual(modalidade: ModalidadeVenda, mercadoria: number, frete: number, adiantamento: number) {
  const maisFrete = modalidade === "VENDA_MAIS_FRETE";
  return {
    valorVenda: maisFrete ? previewMoneyDifference(mercadoria, -frete, 0) : mercadoria,
    frete,
    devido: previewMoneyDifference(mercadoria, maisFrete ? 0 : frete, adiantamento),
  };
}

export function descricaoFrete(modalidade: ModalidadeVenda, regraAtual = true): string {
  if (regraAtual) {
    return modalidade === "VENDA_MAIS_FRETE"
      ? "O preço é só da mercadoria. O cliente paga o frete direto ao motorista."
      : "O preço já inclui o frete. O cliente paga o motorista e você recebe o restante.";
  }
  return modalidade === "VENDA_MAIS_FRETE"
    ? "O frete será somado ao valor da mercadoria e fica no a receber da HMN."
    : "O frete será descontado do valor colocado para chegar ao valor da mercadoria.";
}
