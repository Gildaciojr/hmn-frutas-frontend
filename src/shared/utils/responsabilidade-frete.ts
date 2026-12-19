import { previewMoneyDifference } from "./decimal-preview";

/** Quem assume o frete. Ausente (null) em vendas anteriores à 06IJ.13, que seguem a regra legada da modalidade. */
export type ResponsabilidadeFrete =
  | "SEM_FRETE"
  | "CLIENTE_PAGA_TRANSPORTADOR"
  | "EMPRESA_PAGA"
  | "EMPRESA_COBRA_DO_CLIENTE";

export const OPCOES_RESPONSABILIDADE_FRETE: readonly { value: ResponsabilidadeFrete; titulo: string; explicacao: string }[] = [
  { value: "SEM_FRETE", titulo: "Sem frete", explicacao: "Nenhum frete na venda. O título do cliente é só a mercadoria." },
  { value: "CLIENTE_PAGA_TRANSPORTADOR", titulo: "Cliente paga o transportador", explicacao: "O cliente combina e paga o transporte direto. O frete é só informativo: não muda o título e a HMN não paga nada." },
  { value: "EMPRESA_PAGA", titulo: "Empresa paga o frete", explicacao: "A HMN assume o transporte e não cobra nada a mais do cliente. O valor entra como custo previsto da HMN." },
  { value: "EMPRESA_COBRA_DO_CLIENTE", titulo: "Empresa cobra o frete do cliente", explicacao: "O frete é somado ao título do cliente. O custo real do transportador é controlado à parte e pode ser diferente do valor cobrado." },
];

export function isResponsabilidadeFrete(value: unknown): value is ResponsabilidadeFrete {
  return OPCOES_RESPONSABILIDADE_FRETE.some((option) => option.value === value);
}

/** Prévia espelhando o backend para vendas com responsabilidade definida. */
export function previewTotalComResponsabilidade(
  responsabilidade: ResponsabilidadeFrete, mercadoria: number, frete: number, adiantamento: number,
): number {
  return responsabilidade === "EMPRESA_COBRA_DO_CLIENTE"
    ? previewMoneyDifference(mercadoria, -frete, adiantamento)
    : previewMoneyDifference(mercadoria, 0, adiantamento);
}

/** Custo previsto da HMN: nunca é pagamento efetuado. */
export function custoPrevistoDaEmpresa(responsabilidade: ResponsabilidadeFrete, frete: number, custoTransportador: number): number {
  if (responsabilidade === "EMPRESA_PAGA") return frete;
  if (responsabilidade === "EMPRESA_COBRA_DO_CLIENTE") return custoTransportador;
  return 0;
}

export function exigeValorDeFrete(responsabilidade: ResponsabilidadeFrete): boolean {
  return responsabilidade !== "SEM_FRETE";
}

export function rotuloResponsabilidade(responsabilidade: ResponsabilidadeFrete): string {
  return OPCOES_RESPONSABILIDADE_FRETE.find((option) => option.value === responsabilidade)?.titulo ?? "Sem frete";
}
