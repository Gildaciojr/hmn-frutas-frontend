/** Esqueleto de carregamento com altura estável (sem deslocar o conteúdo). */
export function SkeletonRows({ rows = 5, className = "h-12", label = "Carregando…" }: { rows?: number; className?: string; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={`w-full animate-pulse rounded-xl bg-[color:var(--surface-200)] ${className}`} />
      ))}
    </div>
  );
}
