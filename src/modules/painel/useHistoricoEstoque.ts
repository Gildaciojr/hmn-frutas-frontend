"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import { useAuthStore } from "@/core/stores/useAuthStore";
import type { HistoricoEstoque } from "./painel-data";

interface Envelope<T> { data: T }

/** GET /estoque/historico e /estoque/resumo já existentes, sem paginação. */
export function useHistoricoEstoque(enabled = true, somenteResumo = false) {
  const token = useAuthStore((state) => state.token);
  const historico = useQuery({ queryKey: ["painel", "historico"], enabled: enabled && !somenteResumo && !!token, queryFn: async () => (await api.get<Envelope<HistoricoEstoque>>("/estoque/historico")).data.data });
  const resumo = useQuery({ queryKey: ["painel", "resumo-estoque"], enabled: enabled && !!token, queryFn: async () => (await api.get<Envelope<{ estoqueDisponivelExatoKg: string }>>("/estoque/resumo")).data.data });
  return { historico, resumo };
}
