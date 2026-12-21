import { previewMoneyDifference } from "./decimal-preview";

/** Desconto financeiro (06IJ.15): valor final da operação, já abatido o desconto em reais. */
export function valorComDesconto(comercial: number, desconto: number): number {
  return desconto > 0 ? previewMoneyDifference(comercial, desconto) : comercial;
}

export function descontoInvalido(comercial: number, desconto: number): boolean {
  return !Number.isFinite(desconto) || desconto < 0 || (desconto > 0 && !(comercial > desconto));
}

export const MENSAGEM_DESCONTO_INVALIDO = "O desconto precisa ser menor que o valor da operação.";
