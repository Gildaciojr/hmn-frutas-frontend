import { parseWeightInput, parseIntegerInput } from "@/shared/utils/weight-input";
import { descontoInvalido, valorComDesconto } from "@/shared/utils/desconto-financeiro";
import { previewMoneyProduct } from "@/shared/utils/decimal-preview";
import { composicaoRegraAtual, previewTotalVenda, type ModalidadeVenda } from "@/shared/utils/venda-modalidade";
import { custoPrevistoDaEmpresa, previewTotalComResponsabilidade, type ResponsabilidadeFrete } from "@/shared/utils/responsabilidade-frete";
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
  /** Desconto financeiro em reais (06IJ.15). */
  desconto?: string;
  modalidade: ModalidadeVenda;
  /** Nova regra de frete (06IJ.13). Ausente = regra legada por modalidade. */
  responsabilidade?: ResponsabilidadeFrete;
  custoTransportador?: string;
  /** Regra 06IJ.14: Colocado ou + Frete, frete pago direto ao motorista. */
  regraAtual?: boolean;
}

export const emptyInitialSale: InitialSaleDraft = {
  ativa: false, clienteId: "", pesoBruto: "", quantidadeFrutas: "", pesoDesconto: "", preco: "", vencimento: "", frete: "", tipoFrete: "FOB", icms: "", modalidade: "VENDA_COLOCADA",
};

/** Rascunho de venda inicial para novas operações: regra atual, frete opcional. */
export const novaVendaInicial: InitialSaleDraft = { ...emptyInitialSale, regraAtual: true };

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
  const freteDigitado = typedNumber(draft.frete);
  const frete = draft.responsabilidade === "SEM_FRETE" ? 0 : freteDigitado;
  const custoTransportador = typedNumber(draft.custoTransportador ?? "");
  const icms = typedNumber(draft.icms);
  const pesoLiquido = pesoBruto - pesoDesconto > 0 ? pesoBruto - pesoDesconto : 0;
  const mercadoria = pesoLiquido && preco ? previewMoneyProduct(pesoLiquido, preco) : 0;
  const calculated = draft.responsabilidade ? previewTotalComResponsabilidade(draft.responsabilidade, mercadoria, frete, icms) : draft.regraAtual ? composicaoRegraAtual(draft.modalidade, mercadoria, frete, icms).devido : previewTotalVenda(draft.modalidade, mercadoria, frete, icms);
  const custoPrevisto = draft.responsabilidade ? custoPrevistoDaEmpresa(draft.responsabilidade, frete, custoTransportador) : 0;
  const desconto = typedNumber(draft.desconto ?? "");
  const comercial = calculated > 0 ? calculated : 0;
  const descontoErrado = comercial > 0 && descontoInvalido(comercial, desconto);
  const total = descontoErrado ? 0 : valorComDesconto(comercial, desconto);
  return { pesoBruto, pesoDesconto, pesoLiquido, preco, frete, custoTransportador, custoPrevisto, icms, frutas: parseIntegerInput(draft.quantidadeFrutas), mercadoria, total, desconto, descontoErrado };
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
  if (draft.responsabilidade && draft.responsabilidade !== "SEM_FRETE" && !(t.frete > 0)) missing.push("Valor do frete (ou escolha Sem frete)");
  if (draft.regraAtual && draft.modalidade === "VENDA_COLOCADA" && t.frete > 0 && t.frete >= t.mercadoria) missing.push("Frete menor que o valor da venda");
  if (t.descontoErrado || !Number.isFinite(t.desconto)) missing.push("Desconto menor que o valor da venda");
  else if (!(t.total > 0)) missing.push("Total da venda acima de zero");
  return missing;
}
