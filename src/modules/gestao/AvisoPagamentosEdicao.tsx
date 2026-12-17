"use client";
import { AlertTriangle } from "lucide-react";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Aviso de correção em operação que já movimentou caixa. O caixa realizado nunca é alterado:
 * o saldo é recalculado a partir dos pagamentos reais e o excedente fica identificado.
 */
export function AvisoPagamentosEdicao({
  tipo,
  pago,
  confirmado,
  onChange,
}: {
  tipo: "compra" | "venda";
  pago: number;
  confirmado: boolean;
  onChange: (valor: boolean) => void;
}) {
  if (!(pago > 0)) return null;
  const verbo = tipo === "venda" ? "recebeu" : "pagou";
  return (
    <div role="group" aria-label="Correção com pagamentos" data-aviso-pagamentos className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="flex items-start gap-2 font-semibold">
        <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        Esta {tipo} já {verbo} {brl(pago)}.
      </p>
      <p className="text-xs">
        Se o valor mudar, o caixa já realizado é preservado e o saldo é recalculado a partir dos pagamentos reais. Se o novo valor ficar abaixo do que já foi {tipo === "venda" ? "recebido" : "pago"}, a diferença aparece como excedente, sem estorno nem crédito automático.
      </p>
      <p className="text-xs">
        Se você trocar {tipo === "venda" ? "o cliente" : "o fornecedor"}, o título e o saldo passam para o novo titular; os pagamentos já feitos continuam registrados com o pagador original e não são transferidos.
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={confirmado} onChange={(event) => onChange(event.target.checked)} />
        Entendo e confirmo a correção
      </label>
    </div>
  );
}
