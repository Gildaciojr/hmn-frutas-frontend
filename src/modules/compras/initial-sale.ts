import { parseWeightInput, parseIntegerInput } from "@/shared/utils/weight-input";
import { previewMoneyProduct } from "@/shared/utils/decimal-preview";
import { previewTotalVenda, type ModalidadeVenda } from "@/shared/utils/venda-modalidade";
/**
 * Venda inicial dentro do assistente de carga. Repete apenas as contas que a
 * tela de venda já faz (líquido = bruto - desconto; mercadoria = líquido x
 * preço; total = mercadoria -/+ frete conforme a modalidade - ICMS/outros). O servidor continua validando tudo.
 */
export interface InitialSaleDraft {
  ativa: boolean;
  clienteId: string;
  pesoBruto: string;
  quantidadeFrutas: string;
  pesoDesconto: string;
  preco: string;
  vencimento: string;
  frete: string;
  tipoFrete: "CIF" | "FOB";
  icms: string;
  modalidade: ModalidadeVenda;
}

export const emptyInitialSale: InitialSaleDraft = {
  ativa: false, clienteId: "", pesoBruto: "", quantidadeFrutas: "", pesoDesconto: "", preco: "", vencimento: "", frete: "", tipoFrete: "FOB", icms: "", modalidade: "VENDA_COLOCADA",
};

/** Número digitado em pt-BR; vazio conta como zero, inválido vira NaN. */
export function typedNumber(value: string): number {
  const clean = value.replace(/R\$|\s/g, "");
  if (!clean) return 0;
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+([,.]\d+)?$/.test(clean)) return Number.NaN;
  return Number(/,/.test(clean) || /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, "").replace(",", ".") : clean);
}

export function initialSaleTotals(draft: InitialSaleDraft) {
  const pesoBruto = parseWeightInput(draft.pesoBruto);
  const pesoDesconto = parseWeightInput(draft.pesoDesconto, true);
  const preco = typedNumber(draft.preco);
  const frete = typedNumber(draft.frete);
  const icms = typedNumber(draft.icms);
  const pesoLiquido = pesoBruto - pesoDesconto > 0 ? pesoBruto - pesoDesconto : 0;
  const mercadoria = pesoLiquido && preco ? previewMoneyProduct(pesoLiquido, preco) : 0;
  const calculated = previewTotalVenda(draft.modalidade, mercadoria, frete, icms);
  const total = calculated > 0 ? calculated : 0;
  return { pesoBruto, pesoDesconto, pesoLiquido, preco, frete, icms, frutas: parseIntegerInput(draft.quantidadeFrutas), mercadoria, total };
}

export function initialSalePending(draft: InitialSaleDraft, compraKgBruto: number): string[] {
  if (!draft.ativa) return [];
  const t = initialSaleTotals(draft);
  const missing: string[] = [];
  if (!draft.clienteId) missing.push("Cliente da venda");
  if (!(t.pesoBruto > 0)) missing.push("Peso da venda");
  else if (compraKgBruto > 0 && t.pesoBruto > compraKgBruto) missing.push("Peso da venda acima do peso da carga");
  if (!(Number.isInteger(t.frutas) && t.frutas > 0)) missing.push("Frutas da venda");
  if (!Number.isFinite(t.pesoDesconto) || t.pesoDesconto < 0 || t.pesoDesconto > t.pesoBruto) missing.push("Desconto da venda");
  if (!(t.preco > 0)) missing.push("Preço de venda");
  if (!(t.total > 0)) missing.push("Total da venda acima de zero");
  return missing;
}
