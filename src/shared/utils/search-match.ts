const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca sem acentos nem caixa; termos numéricos também casam só pelos dígitos (telefone). */
export function matchesSearch(term: string, values: readonly (string | null | undefined)[]): boolean {
  const wanted = fold(term).trim();
  if (!wanted) return true;
  const digits = /^[\d\s()+.-]+$/.test(wanted) ? wanted.replace(/\D/g, "") : "";
  const words = wanted.split(/\s+/);
  const all = fold(values.filter(Boolean).join(" "));
  if (words.every((word) => all.includes(word))) return true;
  return digits.length > 0 && values.some((value) => (value ?? "").replace(/\D/g, "").includes(digits));
}
