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
