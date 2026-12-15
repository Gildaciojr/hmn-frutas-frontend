"use client";

import { ConfirmacaoComercial } from "../types/commercial-confirmation";

export function CommercialConfirmation({
  value,
  onChange,
  label,
  creation = false,
}: {
  value?: ConfirmacaoComercial;
  onChange: (value: ConfirmacaoComercial | undefined) => void;
  label: string;
  creation?: boolean;
}) {
  return (
    <label className="block space-y-2 text-sm">
      <span className="font-medium">Confirmação comercial — {label}</span>
      <select
        className="w-full min-h-11 rounded-xl border px-3 bg-white text-[color:var(--foreground)]"
        value={value ?? ""}
        onChange={(event) =>
          onChange(
            Object.values(ConfirmacaoComercial).find(
              (option) => option === event.target.value,
            ),
          )
        }
      >
        <option value="">
          {creation ? "Usar cálculo padrão" : "Sem alteração comercial"}
        </option>
        {!creation && (
          <option value={ConfirmacaoComercial.MANTER}>
            Manter valor armazenado
          </option>
        )}
        <option value={ConfirmacaoComercial.RECALCULAR}>
          Aceitar valor recalculado
        </option>
        <option value={ConfirmacaoComercial.NEGOCIAR}>
          Informar valor negociado
        </option>
      </select>
      <span className="block text-xs text-[color:var(--muted)]">
        {creation
          ? "O servidor valida o cálculo e o valor informado."
          : "Ao alterar peso, quantidade, desconto, preço ou custos, escolha como confirmar o valor. Observações não exigem confirmação."}
      </span>
    </label>
  );
}
