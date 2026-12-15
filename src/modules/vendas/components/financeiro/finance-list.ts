"use client";

import { useMemo, useState } from "react";
import { getBusinessTodayYmd } from "@/shared/utils/report-period";

/**
 * Busca, filtros e exibição progressiva das listas do financeiro.
 * Trabalha somente sobre os registros já carregados; não calcula totais.
 */

export type Situacao = "PENDENTE" | "PARCIAL" | "PAGO" | "VENCIDO" | "CANCELADO";

export const SITUACOES: readonly { id: Situacao | "TODOS"; label: string }[] = [
  { id: "TODOS", label: "Todos" },
  { id: "PENDENTE", label: "Pendentes" },
  { id: "PARCIAL", label: "Parciais" },
  { id: "VENCIDO", label: "Vencidos" },
  { id: "PAGO", label: "Pagos" },
  { id: "CANCELADO", label: "Cancelados" },
];

export const SITUACAO_META: Record<Situacao, { label: string; className: string }> = {
  PENDENTE: { label: "Pendente", className: "bg-red-50 text-red-700 border-red-200" },
  PARCIAL: { label: "Parcial", className: "bg-amber-50 text-amber-800 border-amber-200" },
  PAGO: { label: "Pago", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  VENCIDO: { label: "Vencido", className: "bg-red-100 text-red-800 border-red-300" },
  CANCELADO: { label: "Cancelado", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export interface TituloFinanceiro {
  substituidaPorAcordoId?: string | null;
  acordoReferenciaId?: string | null;
  situacaoAcordo?: string | null;
  id: string;
  valor?: string | number | null;
  valorPago?: string | number | null;
  valorRestante?: string | number | null;
  statusFinanceiro?: string | null;
  vencimento?: string | null;
  descricao?: string | null;
  vencido?: boolean;
}

function tituloVencido(titulo: TituloFinanceiro, hoje: string): boolean {
  if (titulo.vencido !== undefined) return titulo.vencido;
  return Boolean(titulo.vencimento) && String(titulo.vencimento).slice(0, 10) < hoje && Number(titulo.valorRestante ?? 0) > 0;
}

/** Situação de uma compra a partir dos títulos retornados pela API. */
export function situacoesDosTitulos(titulos: readonly TituloFinanceiro[], cancelada: boolean): Situacao[] {
  if (cancelada) return ["CANCELADO"];
  const ativos = titulos.filter((titulo) => titulo.statusFinanceiro !== "CANCELADO");
  if (ativos.length === 0) return [];
  const hoje = getBusinessTodayYmd();
  const base: Situacao = ativos.every((titulo) => titulo.statusFinanceiro === "PAGO")
    ? "PAGO"
    : ativos.some((titulo) => titulo.statusFinanceiro === "PARCIAL" || titulo.statusFinanceiro === "PAGO")
      ? "PARCIAL"
      : "PENDENTE";
  return ativos.some((titulo) => titulo.statusFinanceiro !== "PAGO" && tituloVencido(titulo, hoje)) ? [base, "VENCIDO"] : [base];
}

/** Próximo vencimento ainda em aberto. */
export function proximoVencimento(titulos: readonly TituloFinanceiro[]): string | null {
  const datas = titulos
    .filter((titulo) => titulo.statusFinanceiro !== "CANCELADO" && titulo.statusFinanceiro !== "PAGO" && titulo.vencimento)
    .map((titulo) => String(titulo.vencimento))
    .sort();
  return datas[0] ?? null;
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export const PAGINA_FINANCEIRO = 20;

export function useFinanceList<T>(
  registros: readonly T[],
  textos: (registro: T) => readonly (string | null | undefined)[],
  situacoes: (registro: T) => readonly Situacao[],
) {
  const [busca, setBuscaState] = useState("");
  const [situacao, setSituacaoState] = useState<Situacao | "TODOS">("TODOS");
  const [limite, setLimite] = useState(PAGINA_FINANCEIRO);

  const filtrados = useMemo(() => {
    const termo = normalizar(busca.trim());
    return registros.filter(
      (registro) =>
        (situacao === "TODOS" || situacoes(registro).includes(situacao)) &&
        (!termo || textos(registro).some((texto) => texto && normalizar(texto).includes(termo))),
    );
  }, [registros, busca, situacao, textos, situacoes]);

  return {
    busca,
    situacao,
    filtrados,
    visiveis: filtrados.slice(0, limite),
    restantes: Math.max(0, filtrados.length - limite),
    setBusca: (valor: string) => {
      setBuscaState(valor);
      setLimite(PAGINA_FINANCEIRO);
    },
    setSituacao: (valor: Situacao | "TODOS") => {
      setSituacaoState(valor);
      setLimite(PAGINA_FINANCEIRO);
    },
    carregarMais: () => setLimite((atual) => atual + PAGINA_FINANCEIRO),
  };
}
