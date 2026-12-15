"use client";
import { useState } from "react";
import { api } from "@/core/http/api";
import { expectedVersion, type ExpectedVersion, type OperationalSnapshot } from "../utils/operational-version";
import { formatOperationalDate } from "../utils/report-period";

function reviewValue(key: string, value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '—';
  if (key === 'dataCompra' || key === 'dataVenda' || key === 'vencimento') return formatOperationalDate(String(value));
  if (/^(preco|valor|totalBruto|despesas|freteTotal|icmsOutros)/.test(key) && Number.isFinite(Number(value)))
    return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return typeof value === 'number' ? value.toLocaleString('pt-BR', { maximumFractionDigits: 8 }) : value || '—';
}

export function OperationReview({ resource, onReviewed }: { resource: string; onReviewed: (version: ExpectedVersion) => void }) {
  const [current, setCurrent] = useState<(OperationalSnapshot & Record<string, unknown>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="my-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
    <p>Seu rascunho permanece no formulário. Consulte e compare os dados atuais antes de tentar salvar novamente.</p>
    <button type="button" disabled={busy} className="min-h-11 underline" onClick={async () => {
      setBusy(true); setError("");
      try { const response = await api.get<{ data: OperationalSnapshot & Record<string, unknown> }>(resource); setCurrent(response.data.data); }
      catch { setError("Não foi possível consultar a operação."); }
      finally { setBusy(false); }
    }}>Consultar dados atuais</button>
    {error && <p role="alert">{error}</p>}
    {current && <><p className="font-medium">Dados atuais registrados — compare com seu rascunho no formulário</p>
      <dl className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
        {Object.entries({ clienteNomeSnapshot: 'Parceiro comercial', tipoFrete: 'Tipo de frete', numeroFolha: 'Folha', numeroPedido: 'Pedido', numeroRomaneio: 'Romaneio', dataCompra: 'Data da compra', dataVenda: 'Data da venda', placa: 'Placa', modeloCaminhao: 'Caminhão', kgBruto: 'Peso bruto (kg)', pesoBruto: 'Peso bruto (kg)', kgLiquido: 'Peso líquido (kg)', pesoLiquido: 'Peso líquido (kg)', pesoDesconto: 'Desconto (kg)', tipoDesconto: 'Tipo de desconto', descontoPercentualAplicado: 'Desconto (%)', descontoKgManual: 'Desconto manual (kg)', quantidadeFrutas: 'Quantidade de frutas', precoKg: 'Preço por kg (R$)', precoMelancia: 'Preço por kg (R$)', totalBruto: 'Total bruto (R$)', valorMelancia: 'Mercadoria (R$)', despesas: 'Despesas (R$)', freteTotal: 'Frete (R$)', icmsOutros: 'ICMS / Outros (R$)', valorTotal: 'Valor final (R$)', status: 'Estado da operação', statusPagamento: 'Pagamento', observacoes: 'Observações' }).filter(([key]) => current[key] !== undefined && current[key] !== null).map(([key, label]) => <div key={key} className="min-w-0 rounded-lg bg-white p-2"><dt className="text-xs text-slate-600">{label}</dt><dd className="break-words font-medium">{reviewValue(key, current[key])}</dd></div>)}
      </dl>
      <p className="pt-2 font-medium">Financeiro registrado</p>
      <div className="max-h-48 space-y-2 overflow-y-auto">
        {current.transacoes?.map((title, index) => <dl key={title.id} className="grid grid-cols-2 gap-2 rounded-lg bg-white p-2">
          <dt className="col-span-2 text-xs font-medium">Título {index + 1}</dt>
          {Object.entries({ valor: 'Valor', valorPago: 'Pago', valorRestante: 'Restante', statusFinanceiro: 'Situação', vencimento: 'Vencimento' }).map(([key, label]) => <div key={key} className="min-w-0"><dt className="text-xs text-slate-600">{label}</dt><dd className="break-words">{reviewValue(key, Reflect.get(title, key))}</dd></div>)}
        </dl>)}
      </div>
      <button type="button" className="min-h-11 rounded-lg border px-3" onClick={() => {
        try { onReviewed(expectedVersion(current)); setCurrent(null); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Versão inválida"); }
      }}>Revisei as diferenças; usar esta versão no próximo envio</button></>}
  </div>;
}
