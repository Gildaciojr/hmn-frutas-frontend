"use client";

import { SmartSelect } from "@/shared/components/SmartSelect";
import { useFazendasFornecedor } from "../hooks/useFornecedores";

import type { FazendaFornecedor } from "../services/fornecedores.service";

////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////

interface Props {
  fornecedorId?: string;

  fazendaSelecionadaId?: string;

  onSelectFazenda?: (fazenda: FazendaFornecedor) => void;

  /**
   * "operacao" (padrão): somente fazendas ativas de fornecedor ativo.
   * "historico": inclui fazendas inativas e de fornecedor inativo.
   */
  contexto?: "operacao" | "historico";

  /** Em edição: mantém a fazenda original visível, mesmo inativa. */
  preservarId?: string;

  /** Rótulo de apoio quando o fornecedor da fazenda está inativo. */
  fornecedorInativo?: boolean;
}

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FazendaSelect({
  fornecedorId,
  fazendaSelecionadaId,
  onSelectFazenda,
  contexto = "operacao",
  preservarId,
  fornecedorInativo = false,
}: Props) {
  const ativas = useFazendasFornecedor(fornecedorId);
  const historico = contexto === "historico";
  const precisaHistorico = historico || Boolean(preservarId);
  const todas = useFazendasFornecedor(
    precisaHistorico ? fornecedorId : undefined,
    true,
  );
  const idsAtivos = new Set(ativas.fazendas.map((item) => item.id));
  const fazendas = !precisaHistorico
    ? ativas.fazendas
    : todas.fazendas.filter(
        (item) =>
          historico || idsAtivos.has(item.id) || item.id === preservarId,
      );
  const { loading, error, refetch } = precisaHistorico ? todas : ativas;

  return (
    <SmartSelect
      label="Fazenda"
      placeholder="Buscar fazenda..."
      emptyText="Nenhuma fazenda encontrada"
      disabledReason={fornecedorId ? undefined : "Selecione um fornecedor primeiro"}
      loading={loading}
      error={Boolean(error)}
      onRetry={() => void refetch()}
      onOpen={() => void refetch()}
      selectedId={fazendaSelecionadaId}
      options={fazendas.map((fazenda) => ({
        id: fazenda.id,
        title: fazenda.nome,
        detail: [fazenda.cidade, fazenda.estado].filter(Boolean).join(" · ") || undefined,
        badge:
          fazenda.ativo === false
            ? "Inativa"
            : fornecedorInativo
              ? "Fornecedor inativo"
              : undefined,
      }))}
      onSelect={(id) => {
        const escolhida = fazendas.find((fazenda) => fazenda.id === id);
        if (escolhida) onSelectFazenda?.(escolhida);
      }}
    />
  );
}
