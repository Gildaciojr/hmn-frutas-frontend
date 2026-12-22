"use client";

import { maskWeight, maskInteger, displayWeight, displayInteger, handleMaskedChange } from "@/shared/utils/weight-input";
import { useQuery } from "@tanstack/react-query";
import { getClientes, type Cliente } from "@/modules/clientes/services/clientes.service";
import { SmartSelect } from "@/shared/components/SmartSelect";
import { formatWeightBR } from "@/shared/utils/decimal-input";
import { ModalidadeVendaSelector } from "@/shared/components/ModalidadeVendaSelector";
import { composicaoRegraAtual } from "@/shared/utils/venda-modalidade";
import { ResponsabilidadeFreteSelector } from "@/shared/components/ResponsabilidadeFreteSelector";
import { initialSaleTotals, type InitialSaleDraft } from "../initial-sale";

export const money = (value: number) => (Number.isFinite(value) ? value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—");
export const weight = (value: number) => (Number.isFinite(value) ? `${formatWeightBR(value)} kg` : "—");

export function useWizardClients(enabled: boolean) {
  return useQuery<Cliente[]>({ queryKey: ["clientes"], queryFn: getClientes, staleTime: 15_000, refetchOnWindowFocus: false, enabled });
}

export function WizardField({ label, value, onChange, unit, inputMode = "decimal", type = "text", hint }: {
  label: string; value: string; onChange: (value: string) => void; unit?: string;
  inputMode?: "decimal" | "numeric" | "text" | "tel"; type?: "text" | "date"; hint?: string;
}) {
  const numericKind = type === "date" ? undefined : unit === "kg" ? "weight" : inputMode === "numeric" ? "integer" : undefined;
  const display = numericKind === "weight" ? displayWeight(value) : numericKind === "integer" ? displayInteger(value) : value;
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-[color:var(--muted)]">{label}</span>
      <span className="flex min-h-[48px] items-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 focus-within:border-[color:var(--brand)]">
        <input aria-label={label} type={type} inputMode={inputMode} value={display} onChange={(event) => numericKind ? handleMaskedChange(event, numericKind === "weight" ? maskWeight : maskInteger, onChange, display) : onChange(event.target.value)} className="h-11 w-full min-w-0 bg-transparent text-[16px] font-semibold outline-none" />
        {unit && <span className="shrink-0 text-[13px] text-[color:var(--muted)]">{unit}</span>}
      </span>
      {hint && <span className="mt-1 block text-[11px] text-[color:var(--muted)]">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[12px] font-semibold text-[color:var(--muted)]">{label}</legend>
      <div className="flex gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
            className={`min-h-11 flex-1 rounded-lg px-2 text-[13px] font-semibold transition ${value === option.value ? "bg-white text-[color:var(--foreground)] shadow-sm" : "text-[color:var(--muted)]"}`}>
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function VendaInicialStep({ draft, onChange, compraKgBruto, compraFrutas = 0 }: {
  draft: InitialSaleDraft; onChange: (patch: Partial<InitialSaleDraft>) => void; compraKgBruto: number; compraFrutas?: number;
}) {
  const clients = useWizardClients(draft.ativa);
  const totals = initialSaleTotals(draft);
  return (
    <section data-step="3" aria-label="Venda inicial" className="space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
      <Segmented label="Esta carga já tem venda?" value={draft.ativa ? "sim" : "nao"}
        options={[{ value: "nao", label: "Só a compra" }, { value: "sim", label: "Vender agora" }]}
        onChange={(value) => onChange({ ativa: value === "sim" })} />
      {!draft.ativa && <p className="text-[13px] text-[color:var(--muted)]">A carga entra no estoque e pode ser vendida depois, inteira ou em partes.</p>}
      {draft.ativa && (
        <>
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-[color:var(--muted)]">Cliente</span>
            <SmartSelect label="Cliente" placeholder="Buscar cliente" loading={clients.isFetching} error={clients.isError} onRetry={() => void clients.refetch()} onOpen={() => void clients.refetch()}
              selectedId={draft.clienteId || undefined} emptyText="Cliente não encontrado"
              options={(clients.data ?? []).map((client) => ({ id: client.id, title: client.nome, detail: [client.telefone, client.cidade].filter(Boolean).join(" · ") || undefined, badge: client.tipoCliente === "PESSOA_JURIDICA" ? "PJ" : "PF", keywords: [client.proprietarioNome, client.nomeFantasia, client.telefone] }))}
              onSelect={(clienteId) => onChange({ clienteId })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <WizardField label="Peso da venda" unit="kg" value={draft.pesoBruto} onChange={(pesoBruto) => onChange({ pesoBruto })} hint={compraKgBruto > 0 ? `Carga: ${weight(compraKgBruto)}` : undefined} />
            <WizardField label="Frutas da venda" inputMode="numeric" value={draft.quantidadeFrutas} onChange={(quantidadeFrutas) => onChange({ quantidadeFrutas })} hint={compraFrutas > 0 ? `Carga: ${compraFrutas.toLocaleString("pt-BR")} ${compraFrutas === 1 ? "fruta" : "frutas"}` : undefined} />
            <WizardField label="Preço de venda por kg" unit="R$" value={draft.preco} onChange={(preco) => onChange({ preco })} />
            <WizardField label="Desconto do cliente" unit="kg" value={draft.pesoDesconto} onChange={(pesoDesconto) => onChange({ pesoDesconto })} />
            {!draft.responsabilidade && <WizardField label="Valor do frete" unit="R$" value={draft.frete} onChange={(frete) => onChange({ frete })} />}
            <WizardField label="Adiantamento (opcional)" unit="R$" value={draft.icms} onChange={(icms) => onChange({ icms })} />
            <WizardField label="Vencimento (opcional)" type="date" inputMode="text" value={draft.vencimento} onChange={(vencimento) => onChange({ vencimento })} />
            <WizardField label="Desconto (R$)" unit="R$" value={draft.desconto ?? ""} onChange={(desconto) => onChange({ desconto })} />
          </div>
          {draft.responsabilidade ? (
            <ResponsabilidadeFreteSelector value={draft.responsabilidade}
              onChange={(responsabilidade) => onChange({ responsabilidade, ...(responsabilidade === "SEM_FRETE" ? { frete: "" } : {}), ...(responsabilidade !== "EMPRESA_COBRA_DO_CLIENTE" ? { custoTransportador: "" } : {}) })}
              valorFrete={draft.frete} onValorFreteChange={(e) => onChange({ frete: e.target.value })} frete={totals.frete}
              custoTransportador={draft.custoTransportador ?? ""} onCustoTransportadorChange={(e) => onChange({ custoTransportador: e.target.value })} custo={totals.custoTransportador}
              mercadoria={totals.mercadoria} total={totals.total} />
          ) : (
            <ModalidadeVendaSelector value={draft.modalidade} onChange={(modalidade) => onChange({ modalidade })} />
          )}
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-[color:var(--surface-100)] p-3 text-[13px]">
            <div><dt className="text-[color:var(--muted)]">Peso líquido do cliente</dt><dd className="font-semibold">{weight(totals.pesoLiquido)}</dd></div>
            <div><dt className="text-[color:var(--muted)]">{draft.regraAtual ? (totals.desconto > 0 ? "Valor da venda antes do desconto" : "Valor da venda") : "Valor da mercadoria"}</dt><dd className="font-semibold">{money(draft.regraAtual ? composicaoRegraAtual(draft.modalidade, totals.mercadoria, totals.frete, 0).valorVenda : totals.mercadoria)}</dd></div>
            {!draft.responsabilidade && totals.frete > 0 && <div><dt className="text-[color:var(--muted)]">{draft.regraAtual ? "Frete" : draft.modalidade === "VENDA_MAIS_FRETE" ? "Frete somado" : "Frete descontado"}</dt><dd className="font-semibold">{money(totals.frete)}</dd></div>}
            {totals.desconto > 0 && <div><dt className="text-[color:var(--muted)]">Desconto</dt><dd className="font-semibold">− {money(totals.desconto)}</dd></div>}
            {totals.icms > 0 && <div><dt className="text-[color:var(--muted)]">Adiantamento</dt><dd className="font-semibold">{money(totals.icms)}</dd></div>}
            <div className="col-span-2"><dt className="text-[color:var(--muted)]">{draft.regraAtual ? "Valor a receber" : "Total a receber"}</dt><dd className="font-semibold">{money(totals.total)}</dd></div>
          </dl>
        </>
      )}
    </section>
  );
}
