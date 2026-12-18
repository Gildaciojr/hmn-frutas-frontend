// Digit-only state retains the existing cent mask. Formatted paste must be valid pt-BR.
export function moneyInputDigits(value: string): string | null {
  if (/^\d*$/.test(value)) return value;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{0,2}$/.test(value)) return null;
  const [whole, fraction = ''] = value.split(',');
  return whole.replace(/\./g, '') + fraction.padEnd(2, '0');
}
export function normalizeMoneyInput(value: string): string {
  return moneyInputDigits(value) ?? value;
}
// Native keyboard edits operate on the cent-mask state. Paste/programmatic input
// uses the explicit pt-BR scale above; a third decimal on paste remains invalid.
export function normalizeMoneyEdit(value: string, previous: string, nativeEvent?: unknown): string {
  const inputType: unknown = nativeEvent !== null && typeof nativeEvent === 'object'
    ? Reflect.get(nativeEvent, 'inputType') : undefined;
  const data: unknown = nativeEvent !== null && typeof nativeEvent === 'object'
    ? Reflect.get(nativeEvent, 'data') : undefined;
  const keyboardDigit = (inputType === 'insertText' || inputType === 'insertCompositionText') && typeof data === 'string' && /^\d+$/.test(data);
  const deletion = typeof inputType === 'string' && inputType.startsWith('delete');
  if (/^\d*$/.test(previous) && /^[\d.,]*$/.test(value) && (keyboardDigit || deletion)) return value.replace(/[.,]/g, '');
  return normalizeMoneyInput(value);
}
export function parseMoneyInput(value: string): number {
  const digits = moneyInputDigits(value);
  if (digits === null) return Number.NaN;
  const result = Number(digits) / 100;
  return Number.isFinite(result) ? result : Number.NaN;
}

/** Mesmo limite do servidor (Decimal 12,2). */
export const VALOR_MAXIMO_CENTAVOS = 999_999_999_999;
/** Valor em reais digitado livremente em pt-BR ("15000", "1.234,56"), com a mesma regra do servidor. */
export function lerValorEmReais(texto: string): { valor: number } | { erro: string } {
  const limpo = texto.replace(/^\s*R\$/i, '').replace(/\s/g, '');
  if (!limpo) return { erro: 'Informe o valor.' };
  if (limpo.startsWith('-')) return { erro: 'O valor deve ser maior que zero.' };
  const partes = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/.exec(limpo);
  if (!partes) return { erro: 'Valor inválido. Escreva como 1.234,56.' };
  const centavos = partes[2] ?? '';
  if (centavos.length > 2) return { erro: 'Use no máximo duas casas depois da vírgula.' };
  const total = Number(partes[1].replace(/\./g, '') + centavos.padEnd(2, '0'));
  if (total === 0) return { erro: 'O valor deve ser maior que zero.' };
  if (total > VALOR_MAXIMO_CENTAVOS) return { erro: 'O valor máximo é R$ 9.999.999.999,99.' };
  return { valor: total / 100 };
}
