"use client";

import { useQuery } from "@tanstack/react-query";

import { SmartSelect } from "@/shared/components/SmartSelect";
import { useFornecedores } from "../hooks/useFornecedores";

import {
  getFornecedoresHistoricos,
  type Fornecedor,
} from "../services/fornecedores.service";

{
  /* TYPES */
}

interface Props {
  fornecedorSelecionadoId?: string;

  onSelectFornecedor?: (fornecedor: Fornecedor) => void;

  /**
   * "operacao" (padrão): somente fornecedores ativos, para novas operações.
   * "historico": ativos e inativos, para consultas e relatórios.
   */
  contexto?: "operacao" | "historico";

  /**
   * Em edição de operação existente: mantém visível o fornecedor original
   * mesmo inativo, sem permitir escolher outro fornecedor inativo.
   */
  preservarId?: string;
}

{
  /* COMPONENT */
}

export function FornecedorSelect({
  fornecedorSelecionadoId,
  onSelectFornecedor,
  contexto = "operacao",
  preservarId,
}: Props) {
  const ativos = useFornecedores();
  const historico = contexto === "historico";
  const precisaHistorico = historico || Boolean(preservarId);
  const todos = useQuery<Fornecedor[]>({
    queryKey: ["fornecedores", "historico"],
    queryFn: getFornecedoresHistoricos,
    enabled: precisaHistorico,
    staleTime: 1000 * 15,
    refetchOnWindowFocus: false,
  });
  const idsAtivos = new Set(ativos.fornecedores.map((item) => item.id));
  const fornecedores = !precisaHistorico
    ? ativos.fornecedores
    : (todos.data ?? []).filter(
        (item) =>
          historico || idsAtivos.has(item.id) || item.id === preservarId,
      );
  const loading = precisaHistorico ? todos.isLoading : ativos.loading;
  const error = precisaHistorico ? todos.isError : ativos.error;
  const refetch = precisaHistorico ? todos.refetch : ativos.refetch;

  return (
    <SmartSelect
      label="Fornecedor"
      placeholder="Buscar fornecedor"
      emptyText="Nenhum fornecedor encontrado"
      loading={loading}
      error={Boolean(error)}
      onRetry={() => void refetch()}
      onOpen={() => void refetch()}
      selectedId={fornecedorSelecionadoId}
      options={fornecedores.map((fornecedor) => ({
        id: fornecedor.id,
        title: [fornecedor.nome, fornecedor.sobrenome].filter(Boolean).join(" "),
        detail: fornecedor.telefone ?? undefined,
        badge: fornecedor.ativo === false ? "Inativo" : undefined,
        keywords: [fornecedor.telefone, fornecedor.estado],
      }))}
      onSelect={(id) => {
        const escolhido = fornecedores.find((fornecedor) => fornecedor.id === id);
        if (escolhido) onSelectFornecedor?.(escolhido);
      }}
    />
  );
}
