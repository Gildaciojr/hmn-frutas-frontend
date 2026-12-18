"use client";
import ui from "@/ui/operational/operational.module.css";
import { Search, UserPlus } from "lucide-react";
import {
  FiltroSituacaoCadastro,
  type SituacaoCadastro,
} from "@/modules/gestao/GestaoRegistro";
import { CadastroBotoes, ExcluirCadastro } from "@/modules/gestao/ExcluirCadastro";

import { useState, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ClienteModal } from "./ClienteModal";
import { getClientesResumo } from "../services/clientes.service";
import { WhatsappButton } from "@/modules/whatsapp/components/WhatsappButton";
import type { ClienteResumoItem } from "../services/clientes.service";
import { useClienteStore } from "../store/useClienteStore";
import { matchesSearch } from "@/shared/utils/search-match";

// ================= HELPERS =================
function formatCurrency(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  })}`;
}

export function ClientesTable() {
  const {
    data: todosClientes = [],
    isLoading,
    error,
  } = useQuery<ClienteResumoItem[]>({
    queryKey: ["clientes-resumo"],

    queryFn: getClientesResumo,

    staleTime: 1000 * 15,

    refetchOnWindowFocus: false,

    retry: 1,
  });

  // 🔥 CONTROLE DE MODAL
  const [selectedCliente, setSelectedCliente] =
    useState<ClienteResumoItem | null>(null);

  const [editar, setEditar] = useState(false);
  const [situacaoDe, setSituacaoDe] = useState<ClienteResumoItem | null>(null);
  // A situação acompanha a lista: excluir ou restaurar no detalhe reflete na hora.
  const ativoAtual = todosClientes.find((c) => c.id === selectedCliente?.id)?.ativo;
  const clienteAberto = useMemo(
    () => selectedCliente && { ...selectedCliente, ativo: ativoAtual ?? selectedCliente.ativo },
    [selectedCliente, ativoAtual],
  );
  const [createMode, setCreateMode] = useState(false);

  const createModalOpen = useClienteStore((state) => state.createModalOpen);

  const closeCreateModal = useClienteStore((state) => state.closeCreateModal);

  const [situacaoCadastro, setSituacaoCadastro] =
    useState<SituacaoCadastro>("ATIVOS");
  const clientes = useMemo(
    () =>
      todosClientes.filter(
        (c) =>
          situacaoCadastro === "TODOS" ||
          (c.ativo !== false) === (situacaoCadastro === "ATIVOS"),
      ),
    [todosClientes, situacaoCadastro],
  );
  // 🔍 BUSCA
  const [search, setSearch] = useState("");

  // ================= FILTRO =================
  const filteredClientes = useMemo(() => {
    if (!search.trim()) {
      return clientes;
    }

    // Sem acentos, em qualquer ordem de palavras; telefone casa só pelos dígitos.
    return clientes.filter((cliente) =>
      matchesSearch(search, [
        cliente.nome,
        cliente.proprietarioNome,
        cliente.nomeFantasia,
        cliente.telefone,
      ]),
    );
  }, [clientes, search]);

  ////////////////////////////////////////////////////////////
  // ORDENAÇÃO ERP
  ////////////////////////////////////////////////////////////

  const orderedClientes = useMemo(() => {
    return [...filteredClientes].sort((a, b) => {
      ////////////////////////////////////////////////////////
      // PENDENTE DESC
      ////////////////////////////////////////////////////////

      if (a.totalPendente !== b.totalPendente) {
        return b.totalPendente - a.totalPendente;
      }

      ////////////////////////////////////////////////////////
      // SALDO ASC
      ////////////////////////////////////////////////////////

      return a.saldo - b.saldo;
    });
  }, [filteredClientes]);

  return (
    <div className={ui.clientRegistry}>
      {/* ================= ERROR ================= */}
      {error && (
        <div className="px-6 py-6 text-sm text-red-500">
          Erro ao carregar clientes
        </div>
      )}

      {/* ================= ACTION BAR ================= */}
      <div className="p-3">
        <div className={ui.registryHeader}>
          <h2 className="text-lg font-semibold">
            Clientes{" "}
            <small>
              {orderedClientes.length.toLocaleString("pt-BR")} registros
            </small>
          </h2>
          <button
            type="button"
            className={ui.newButton}
            onClick={() => {
              setCreateMode(true);
              setSelectedCliente(null);
            }}
          >
            <UserPlus size={16} aria-hidden="true" />
            Novo cliente
          </button>
        </div>
        <div className={ui.searchRow}>
          <div className={ui.searchBox}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente..."
              aria-label="Buscar cliente"
            />
          </div>
          <FiltroSituacaoCadastro
            value={situacaoCadastro}
            onChange={setSituacaoCadastro}
            label="Situação dos clientes"
            inativos="Excluídos"
          />
        </div>
      </div>
      <div className="h-px bg-[color:var(--border-soft)]" />

      {/* ================= HEADER TABELA ================= */}
      <div data-client-columns
        className="
    hidden

    xl:grid

    relative

    grid-cols-[minmax(0,1.7fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,2.1fr)]

    items-center

    xl:items-center

    gap-6

    px-6
    py-2

    overflow-hidden
  "
      >
        {/* BACKGROUND */}
        <div
          className="
      absolute inset-0

      bg-[linear-gradient(180deg,rgba(255,255,255,0.85),rgba(248,250,252,0.72))]

      backdrop-blur-md
    "
        />

        {/* LIGHT */}
        <div
          className="
      absolute inset-x-0 top-0 h-[1px]

      bg-gradient-to-r
      from-transparent
      via-white/90
      to-transparent
    "
        />

        {/* CLIENTE */}
        <div className="relative z-10 flex items-center gap-3">
          <div
            className="
        w-1.5 h-5

        rounded-full

        bg-violet-500

        shadow-[0_0_16px_rgba(139,92,246,0.45)]
      "
          />

          <span
            className="
        text-[11px]

        font-semibold

        uppercase

        tracking-[0.12em]

        text-violet-600
      "
          >
            Cliente
          </span>
        </div>

        {/* COMPRAS */}
        <span
          className="
      relative z-10

      text-[11px]

      font-semibold

      uppercase

      tracking-[0.12em]

      text-emerald-600
    "
        >
          Compras
        </span>

        {/* VENDAS */}
        <span
          className="
      relative z-10

      text-[11px]

      font-semibold

      uppercase

      tracking-[0.12em]

      text-blue-600
    "
        >
          Vendas
        </span>

        {/* SALDO */}
        <span
          className="
      relative z-10

      text-[11px]

      font-semibold

      uppercase

      tracking-[0.12em]

      text-amber-600
    "
        >
          A receber
        </span>

        {/* OPERAÇÕES */}
        <div className="relative z-10 flex justify-end pr-3">
          <span
            className="
        text-[11px]

        font-semibold

        uppercase

        tracking-[0.12em]

        text-rose-500
      "
          >
            Operações
          </span>
        </div>
      </div>

      {/* ================= LISTA ================= */}
      <div
        data-client-list
        className="
    px-2
    py-2

    max-h-[70dvh]

    overflow-y-auto
    overflow-x-hidden

    space-y-2

    pr-1

    scrollbar-thin
    scrollbar-thumb-[rgba(15,23,42,0.10)]
    scrollbar-track-transparent
  "
      >
        {/* LOADING */}
        {isLoading &&
          Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="
                h-[72px]
                rounded-[var(--radius-md)]
                bg-[color:var(--surface-200)]
                animate-pulse
              "
            />
          ))}

        {/* LISTAGEM */}
        <AnimatePresence mode="popLayout">
          {!isLoading &&
            orderedClientes.map((cliente) => {
              const isPositivo = cliente.totalVencido <= 0;

              return (
                <motion.div
                  layout
                  key={cliente.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className={ui.clientRow}
                >
                  <div className={ui.clientIdentity}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCliente(cliente);
                        setCreateMode(false);
                      }}
                      className="text-left font-semibold text-sm break-words"
                    >
                      {cliente.nome}
                    </button>
                    {cliente.ativo === false && (
                      <span className={ui.inactive}>Excluído</span>
                    )}
                    <span className="block text-xs text-[color:var(--muted)]">
                      {cliente.telefone || "Sem telefone"}
                    </span>
                    <span className="block text-xs text-[color:var(--muted)]">
                      {cliente.totalPendente > 0 || cliente.saldo < 0
                        ? "Pendências"
                        : "Adimplente"}
                    </span>
                  </div>
                  <div className={ui.clientNumber}>
                    <small>Compras</small>
                    <span>{formatCurrency(cliente.totalCompras)}</span>
                  </div>
                  <div className={ui.clientNumber}>
                    <small>Vendas</small>
                    <span>{formatCurrency(cliente.totalVendas)}</span>
                  </div>
                  <div className={ui.clientNumber}>
                    <small>A receber</small>
                    <strong
                      className={
                        isPositivo ? "text-emerald-700" : "text-red-700"
                      }
                    >
                      {formatCurrency(cliente.totalAReceber)}
                    </strong>
                    <small>
                      {cliente.totalVencido > 0
                        ? "Vencido"
                        : cliente.totalAReceber > 0
                          ? "A receber"
                          : "Sem pendência"}
                    </small>
                  </div>
                  <div className={ui.clientActions}>
                    <WhatsappButton telefone={cliente.telefone} />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCliente(cliente);
                        setCreateMode(false);
                      }}
                      className="min-h-11 px-3 text-xs font-semibold text-[color:var(--brand)]"
                    >
                      Detalhes / Financeiro
                    </button>
                    <CadastroBotoes
                      nome={cliente.nome}
                      ativo={cliente.ativo}
                      onEditar={() => {
                        setEditar(true);
                        setSelectedCliente(cliente);
                        setCreateMode(false);
                      }}
                      onSituacao={() => setSituacaoDe(cliente)}
                    />
                  </div>
                  <details className={ui.clientSecondary}>
                    <summary>Recebimentos e peso</summary>
                    <div>
                      <span>
                        {(
                          cliente.totalKgComprado + cliente.totalKgVendido
                        ).toLocaleString("pt-BR")}{" "}
                        kg movimentados
                      </span>
                      <span>
                        Recebido {formatCurrency(cliente.totalRecebido)}
                      </span>
                      {(cliente.totalPendente > 0 || cliente.saldo < 0) && (
                        <span>
                          Pendente {formatCurrency(cliente.totalPendente)}
                        </span>
                      )}
                    </div>
                  </details>
                </motion.div>
              );
            })}
        </AnimatePresence>
        {/* EMPTY STATE PROFISSIONAL */}
        {!isLoading && filteredClientes.length === 0 && (
          <div className="flex flex-col items-center justify-center py-28 space-y-6">
            {/* ÍCONE MAIS SOFISTICADO */}
            <div
              className="
        w-16 h-16 rounded-2xl
        bg-[color:var(--surface-200)]
        flex items-center justify-center
        text-[color:var(--muted-soft)]
        text-xl
        border border-[color:var(--border-soft)]
        shadow-[0_10px_30px_rgba(0,0,0,0.04)]
      "
            >
              +
            </div>

            {/* TEXTO */}
            <div className="text-center space-y-2 max-w-[320px]">
              <p className="text-[16px] font-semibold text-[color:var(--foreground)]">
                Nenhum cliente encontrado
              </p>

              <p className="text-[13px] text-[color:var(--muted)] leading-relaxed">
                Comece cadastrando clientes para acompanhar compras, vendas e
                desempenho financeiro individual.
              </p>
            </div>

            {/* CTA */}
            <button
              onClick={() => {
                setCreateMode(true);
                setSelectedCliente(null);
              }}
              className="
        flex items-center gap-2
        h-11 px-5
        rounded-[var(--radius-md)]
        text-[13px] font-medium
        bg-black text-white
        hover:opacity-90
        transition
        shadow-[0_10px_25px_rgba(0,0,0,0.12)]
      "
            >
              + Criar primeiro cliente
            </button>
          </div>
        )}
      </div>

      {/* ================= MODAL ================= */}
      {(selectedCliente || createMode || createModalOpen) && (
        <ClienteModal
          open={true}
          iniciarEditando={editar}
          cliente={createMode || createModalOpen ? null : clienteAberto}
          onClose={() => {
            setEditar(false);
            setSelectedCliente(null);

            setCreateMode(false);

            closeCreateModal();
          }}
        />
      )}

      {situacaoDe && (
        <ExcluirCadastro tipo="CLIENTE" id={situacaoDe.id} nome={situacaoDe.nome} onClose={() => setSituacaoDe(null)} />
      )}
    </div>
  );
}
