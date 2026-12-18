export interface ConflitoCampo<T> {
  campo: keyof T & string;
  local: T[keyof T];
  servidor: T[keyof T];
}

export interface Reconciliacao<T> {
  mesclado: T;
  conflitos: ConflitoCampo<T>[];
}

function atribuir<T, K extends keyof T>(alvo: T, chave: K, valor: T[K]): void {
  alvo[chave] = valor;
}

/**
 * Mescla de três estados: base (o que o operador viu ao abrir), local (rascunho) e servidor (estado atual).
 * - só o operador alterou  → mantém o local;
 * - só outro operador alterou → adota o servidor;
 * - ambos alteraram igual → mantém;
 * - ambos alteraram diferente → conflito explícito; o rascunho local é mantido até o operador decidir.
 */
export function reconciliar<T extends object>(base: T, local: T, servidor: T): Reconciliacao<T> {
  const mesclado: T = { ...local };
  const conflitos: ConflitoCampo<T>[] = [];
  (Object.keys(servidor) as (keyof T & string)[]).forEach((campo) => {
    const mudouLocal = !Object.is(local[campo], base[campo]);
    const mudouServidor = !Object.is(servidor[campo], base[campo]);
    if (!mudouServidor) return;
    if (!mudouLocal) atribuir(mesclado, campo, servidor[campo]);
    else if (!Object.is(local[campo], servidor[campo])) conflitos.push({ campo, local: local[campo], servidor: servidor[campo] });
  });
  return { mesclado, conflitos };
}
