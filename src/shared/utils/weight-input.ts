import type { ChangeEvent } from "react";

// Tres camadas, sempre separadas:
//  - valor visual/edicao: texto pt-BR com milhar agrupado ("14.552,6"), guardado no estado do formulario;
//  - valor canonico: numero JS obtido SOMENTE por parseDecimalInput (decimal-input.ts);
//  - valor da API: ponto decimal, convertido por apiDecimalToInput antes de chegar aqui.
// Nada aqui multiplica, trunca ou arredonda: so reagrupa digitos.

const GROUPED = /^\d{1,3}(?:\.\d{3})+$/;

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export interface MaskedEdit {
  value: string;
  caret: number;
}

function placeCaret(formatted: string, significantBeforeCaret: number): number {
  if (significantBeforeCaret <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < formatted.length; index += 1) {
    if (formatted[index] !== ".") seen += 1;
    if (seen === significantBeforeCaret) return index + 1;
  }
  return formatted.length;
}

/**
 * Peso: aceita digitos e uma virgula; agrupa o milhar enquanto digita.
 * Entrada ambigua (ponto que nao e milhar valido, ex. "1.5" ou "18500.75") NAO e
 * reinterpretada: o texto e mantido para a validacao contextual do formulario acusar.
 * `ownEdit` = digitacao/apagamento sobre texto que a propria mascara formatou: ai os
 * pontos presentes sao so o agrupamento anterior e podem ser reagrupados.
 */
export function maskWeight(raw: string, caret: number = raw.length, ownEdit = false): MaskedEdit {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  const significantBefore = raw.slice(0, caret).replace(/[^\d,]/g, "").length;
  const commaAt = cleaned.indexOf(",");
  const whole = commaAt === -1 ? cleaned : cleaned.slice(0, commaAt);
  const fraction = commaAt === -1 ? undefined : cleaned.slice(commaAt + 1);
  const wholeIsPlain = /^\d*$/.test(whole);
  const wholeIsGrouped = GROUPED.test(whole) || (ownEdit && /^\d+(?:\.\d+)+$/.test(whole));
  if (fraction !== undefined && /[.,]/.test(fraction)) return { value: cleaned, caret: cleaned.length };
  if (!wholeIsPlain && !wholeIsGrouped) return { value: cleaned, caret: Math.min(caret, cleaned.length) };
  const digits = whole.replace(/\./g, "");
  const formatted = group(digits) + (fraction === undefined ? "" : `,${fraction}`);
  return { value: formatted, caret: placeCaret(formatted, significantBefore) };
}

/** Inteiro (ex.: quantidade de frutas): so digitos, agrupados. Colar "1.800" ou "1800" da o mesmo. */
export function maskInteger(raw: string, caret: number = raw.length): MaskedEdit {
  const significantBefore = raw.slice(0, caret).replace(/\D/g, "").length;
  const formatted = group(raw.replace(/\D/g, ""));
  return { value: formatted, caret: placeCaret(formatted, significantBefore) };
}

/** Exibe um estado ja existente (ex.: carregado da API em edicao) agrupado, sem alterar o valor. */
export function displayWeight(value: string): string {
  return /^\d+(?:,\d*)?$/.test(value) ? maskWeight(value).value : value;
}
export function displayInteger(value: string): string {
  return /^\d+$/.test(value) ? maskInteger(value).value : value;
}

/** onChange para <input>: aplica a mascara, entrega o texto ao estado e restaura o cursor. */
export function handleMaskedChange(
  event: ChangeEvent<HTMLInputElement>,
  mask: (raw: string, caret: number, ownEdit?: boolean) => MaskedEdit,
  commit: (value: string) => void,
): void {
  const input = event.target;
  const caret = input.selectionStart ?? input.value.length;
  const native: unknown = event.nativeEvent;
  const inputType: unknown = native !== null && typeof native === "object" ? Reflect.get(native, "inputType") : undefined;
  const data: unknown = native !== null && typeof native === "object" ? Reflect.get(native, "data") : undefined;
  const ownEdit =
    (typeof inputType === "string" && inputType.startsWith("delete")) ||
    ((inputType === "insertText" || inputType === "insertCompositionText") && typeof data === "string" && /^[\d,]$/.test(data));
  const edit = mask(input.value, caret, ownEdit);
  commit(edit.value);
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(edit.caret, edit.caret);
    });
  }
}
