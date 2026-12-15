"use client";

import { useEffect } from "react";


import { useQuery } from "@tanstack/react-query";

import { useClienteStore } from "../store/useClienteStore";

import {
  getClientes,
  getClientesHistoricos,
  type Cliente,
} from "../services/clientes.service";
import { SmartSelect } from "@/shared/components/SmartSelect";

interface ClienteSelectProps {
  /** Em edição: mantém o cliente original visível, mesmo inativo. */
  preservarId?: string;
}

export function ClienteSelect({ preservarId }: ClienteSelectProps = {}) {
  const selecionarCliente = useClienteStore((state) => state.selecionarCliente);

  const limparSelecionado = useClienteStore((state) => state.limparSelecionado);

  const openCreateModal = useClienteStore(
    (state) => state.openCreateModal,
  );

  const clienteSelecionado = useClienteStore(
    (state) => state.clienteSelecionado,
  );

  const ativos = useQuery<Cliente[]>({
    queryKey: ["clientes"],
    queryFn: getClientes,
    staleTime: 1000 * 15,
    refetchOnWindowFocus: false,
  });
  const todos = useQuery<Cliente[]>({
    queryKey: ["clientes", "historico"],
    queryFn: getClientesHistoricos,
    enabled: Boolean(preservarId),
    staleTime: 1000 * 15,
    refetchOnWindowFocus: false,
  });
  const idsAtivos = new Set((ativos.data ?? []).map((item) => item.id));
  const clientes = preservarId
    ? (todos.data ?? []).filter(
        (item) => idsAtivos.has(item.id) || item.id === preservarId,
      )
    : (ativos.data ?? []);
  const { isLoading, isError, refetch } = preservarId ? todos : ativos;

  // ================= SINCRONIZAÇÃO =================
  useEffect(() => {
    if (!clienteSelecionado) {
      return;
    }

    if (!clientes.length) {
      return;
    }

    const existeNaBase = clientes.some(
      (cliente) => cliente.id === clienteSelecionado.id,
    );

    if (!existeNaBase) {
      limparSelecionado();
    }
  }, [clientes, clienteSelecionado, limparSelecionado]);

  return (
    <SmartSelect
      label="Cliente"
      placeholder="Buscar ou criar cliente..."
      emptyText="Cliente não encontrado"
      loading={isLoading}
      error={isError}
      onRetry={() => void refetch()}
      onOpen={() => void refetch()}
      selectedId={clienteSelecionado?.id}
      onClear={limparSelecionado}
      options={clientes.map((cliente) => ({
        id: cliente.id,
        title: cliente.nome,
        detail: [
          cliente.telefone || "Sem telefone",
          [cliente.cidade, cliente.estado].filter(Boolean).join(" • "),
          `${cliente.descontoPercentual}% desc.`,
        ].filter(Boolean).join(" · "),
        badge:
          cliente.ativo === false
            ? "Inativo"
            : cliente.tipoCliente === "PESSOA_JURIDICA"
              ? "PJ"
              : "PF",
        keywords: [cliente.proprietarioNome, cliente.nomeFantasia, cliente.telefone],
      }))}
      onSelect={(id) => {
        const escolhido = clientes.find((cliente) => cliente.id === id);
        if (escolhido) selecionarCliente(escolhido);
      }}
      action={(busca, close) => (
        <button
          type="button"
          onClick={() => {
            close();
            openCreateModal();
          }}
          className="min-h-11 w-full rounded-xl border border-[color:var(--brand)] text-sm font-semibold text-[color:var(--brand)]"
        >
          + Novo cliente{busca ? ` “${busca}”` : ""}
        </button>
      )}
    />
  );
}
