"use client";

import { ConfirmacaoComercial } from "../types/commercial-confirmation";

type Choice = { value: ConfirmacaoComercial | undefined; title: string; hint: string };

export function CommercialConfirmation({
  value,
  onChange,
  label,
  creation = false,
}: {
  value?: ConfirmacaoComercial;
  onChange: (value: ConfirmacaoComercial | undefined) => void;
  /** Descricao curta do que e confirmado (ex.: "valor da mercadoria"). */
  label: string;
  creation?: boolean;
}) {
  // Criacao: o calculo padrao e o normal; negociar e uma excecao compacta.
  if (creation) {
    const negotiated = value === ConfirmacaoComercial.NEGOCIAR;
    return (
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 py-2 text-sm">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-[color:var(--brand)]"
          checked={negotiated}
          onChange={(event) => onChange(event.target.checked ? ConfirmacaoComercial.NEGOCIAR : undefined)}
        />
        <span className="min-w-0">
          <span className="block font-medium">Informar valor negociado</span>
          <span className="block text-xs text-[color:var(--muted)]">Sem marcar, vale o cálculo padrão do {label}.</span>
        </span>
      </label>
    );
  }

  // Edicao: as quatro situacoes continuam distintas; nada vira recalculo sozinho.
  const choices: Choice[] = [
    { value: undefined, title: "Sem alteração", hint: "Não mexe nos valores comerciais." },
    { value: ConfirmacaoComercial.MANTER, title: "Manter", hint: "Mantém o valor armazenado." },
    { value: ConfirmacaoComercial.RECALCULAR, title: "Recalcular", hint: "Aceita o valor recalculado." },
    { value: ConfirmacaoComercial.NEGOCIAR, title: "Negociar", hint: "Informa um valor negociado." },
  ];
  const current = choices.find((choice) => choice.value === value) ?? choices[0];
  return (
    <div className="space-y-2 text-sm" role="radiogroup" aria-label="Confirmação comercial">
      <p className="font-medium">Confirmação comercial <span className="font-normal text-[color:var(--muted)]">({label})</span></p>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1 sm:grid-cols-4">
        {choices.map((choice) => {
          const selected = choice.value === value;
          return (
            <button
              key={choice.title}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(choice.value)}
              className={`min-h-11 min-w-0 rounded-lg px-2 text-[13px] font-semibold transition ${selected ? "bg-white text-[color:var(--foreground)] shadow-sm ring-1 ring-[color:var(--brand)]" : "text-[color:var(--muted)]"}`}
            >
              {choice.title}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[color:var(--muted)]">{current.hint} Ao alterar peso, quantidade, desconto, preço ou custos, escolha como confirmar. Observações não exigem confirmação.</p>
    </div>
  );
}
