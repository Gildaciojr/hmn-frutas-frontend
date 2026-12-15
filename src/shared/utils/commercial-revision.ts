import { parseMoneyInput } from "./money-input";
import { parseDecimalInput, parseOptionalDecimalInput } from "./decimal-input";

export function purchaseCommercialRevision(values: {
  kgBruto: string; quantidadeFrutas: string; modeloCaminhao: string; tipoDesconto: string;
  descontoPercentualAplicado: string; descontoKgManual: string; precoKg: string; despesas: string; icmsOutros?: string;
}): string {
  return JSON.stringify([
    String(parseDecimalInput(values.kgBruto)), String(parseDecimalInput(values.quantidadeFrutas)),
    values.modeloCaminhao, values.tipoDesconto,
    String(parseOptionalDecimalInput(values.descontoPercentualAplicado)), String(parseOptionalDecimalInput(values.descontoKgManual)),
    String(parseMoneyInput(values.icmsOutros ?? "")), String(parseMoneyInput(values.precoKg)), String(parseMoneyInput(values.despesas)),
  ]);
}
