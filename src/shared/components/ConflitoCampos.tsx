"use client";

import type { ConflitoCampo } from "@/shared/utils/reconcile";

/** Campos monetários guardados em centavos (texto de dígitos) são exibidos em reais. */
export function formatarConflito(campo: string, valor: unknown, camposCentavos: readonly string[]): string {
  if (valor === undefined || valor === null || valor === "") return "—";
  if (camposCentavos.includes(campo) && /^\d+$/.test(String(valor))) return (Number(valor) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return String(valor);
}

export function ConflitoCampos<T>({
  conflitos,
  rotulos,
  formatar,
  onResolver,
}: {
  conflitos: ConflitoCampo<T>[];
  rotulos: Partial<Record<keyof T & string, string>>;
  formatar: (campo: keyof T & string, valor: T[keyof T]) => string;
  onResolver: (campo: keyof T & string, escolha: "local" | "servidor") => void;
}) {
  if (conflitos.length === 0) return null;
  return (
    <div role="alert" className="my-3 space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
      <p className="font-medium">Outro operador alterou os mesmos campos que você. Escolha o valor de cada um para poder salvar.</p>
      <ul className="space-y-2">
        {conflitos.map((c) => (
          <li key={c.campo} className="rounded-lg bg-white p-2">
            <p className="font-medium">{rotulos[c.campo] ?? c.campo}</p>
            <p>Seu valor: {formatar(c.campo, c.local)} · Valor atual: {formatar(c.campo, c.servidor)}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-lg border px-3" onClick={() => onResolver(c.campo, "local")}>Manter o meu</button>
              <button type="button" className="min-h-11 rounded-lg border px-3" onClick={() => onResolver(c.campo, "servidor")}>Usar o atual</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
