"use client";

// Identificação da empresa. Não é botão e não indica conexão ou presença.
export function UserAvatar({ name }: { name?: string }) {
  const label = name?.trim() || "HMN";

  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className="
        flex h-9 w-9 shrink-0 select-none items-center justify-center

        rounded-full

        bg-[color:var(--brand)]
        ring-2 ring-[color:var(--brand-soft)]

        text-[11px] font-bold tracking-wide text-white
      "
    >
      HMN
    </div>
  );
}
