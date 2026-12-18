"use client";
import ui from "@/ui/operational/operational.module.css";
import { OPCOES_VISAO, rotuloVisao, type VisaoOperacao } from "@/modules/arquivo-operacao/arquivo-operacao.service";
import { ReportPeriod } from "@/ui/operational/ReportPeriod";
import { useState } from "react";
import {
  getPeriodPreset,
  type PeriodPreset,
} from "@/shared/utils/report-period";
import { SmartSelect } from "@/shared/components/SmartSelect";
import type {
  SearchVendaParams,
  StatusVendaRelatorio,
  StatusPagamentoRelatorio,
} from "../services/vendas-relatorios.service";

interface Props {
  central?: boolean;
  clientes: { id: string; nome: string; ativo?: boolean }[];
  loading?: boolean;
  onSearch: (filters: SearchVendaParams) => void;
  onClear: () => void;
}
const inputClass =
  "input-base w-full min-w-0 max-w-full text-[16px] md:text-[13px]";
export function VendasFiltersCard({
  clientes,
  loading,
  onSearch,
  onClear,
  central = false,
}: Props) {
  const [filters, setFilters] = useState<SearchVendaParams>({});
  const [preset, setPreset] = useState<PeriodPreset>("custom");
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customVisible, setCustomVisible] = useState(false);
  function dateChange(field: "dataInicio" | "dataFim", value: string) {
    setFilters((current) => ({ ...current, [field]: value || undefined }));
    setPreset("custom");
    setError(null);
  }
  function search() {
    if (
      filters.dataInicio &&
      filters.dataFim &&
      filters.dataInicio > filters.dataFim
    ) {
      setError("A data inicial deve ser anterior à data final.");
      return;
    }
    setError(null);
    onSearch({ ...filters, page: 1, pageSize: 25 });
  }
  return (
    <section
      data-draft-ignore
      className={ui.filters}
      aria-label="Relatório analítico de vendas"
    >
      {!central && (
        <h2 className="mb-2 text-sm font-semibold">Relatório de vendas</h2>
      )}
      <div className={ui.filterGrid}>
        <ReportPeriod
          value={preset === "custom" && !customVisible ? "all" : preset}
          onChange={(next) => {
            setError(null);
            setCustomVisible(next === "custom");
            setPreset(next === "all" ? "custom" : next);
            if (next === "all")
              setFilters((current) => ({
                ...current,
                dataInicio: undefined,
                dataFim: undefined,
              }));
            else {
              const range = getPeriodPreset(next);
              if (range)
                setFilters((current) => ({
                  ...current,
                  dataInicio: range.inicio,
                  dataFim: range.fim,
                }));
            }
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className={`${ui.filterGrid} mt-2`}>
        <div className="min-w-0">
          <span className="label-base">Cliente</span>
          <SmartSelect
            label="Cliente"
            placeholder="Todos os clientes"
            options={clientes.map((cliente) => ({
              id: cliente.id,
              title: cliente.nome,
              badge: cliente.ativo === false ? "Inativo" : undefined,
            }))}
            selectedId={filters.clienteId}
            emptyText="Cliente não encontrado"
            onSelect={(clienteId) =>
              setFilters((current) => ({ ...current, clienteId }))
            }
            onClear={() =>
              setFilters((current) => ({ ...current, clienteId: undefined }))
            }
          />
        </div>
        {customVisible && (
          <>
            <div className="min-w-0">
              <label htmlFor="vendas-report-inicio" className="label-base">
                Data inicial
              </label>
              <input
                id="vendas-report-inicio"
                type="date"
                className={inputClass}
                value={filters.dataInicio ?? ""}
                onChange={(e) => dateChange("dataInicio", e.target.value)}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="vendas-report-fim" className="label-base">
                Data final
              </label>
              <input
                id="vendas-report-fim"
                type="date"
                className={inputClass}
                value={filters.dataFim ?? ""}
                onChange={(e) => dateChange("dataFim", e.target.value)}
              />
            </div>
          </>
        )}
      </div>
      {Object.entries(filters).some(
        ([, value]) => value !== undefined && value !== "",
      ) && (
        <p className={ui.filterSummary} aria-live="polite">
          Filtros ativos:{" "}
          {[
            filters.clienteId &&
              "Cliente: " +
                (clientes.find((c) => c.id === filters.clienteId)?.nome ??
                  filters.clienteId),
            filters.cliente && "Nome: " + filters.cliente,
            filters.placa && "Placa: " + filters.placa,
            filters.numeroPedido && "Pedido: " + filters.numeroPedido,
            filters.numeroRomaneio && "Romaneio: " + filters.numeroRomaneio,
            filters.status && "Status: " + filters.status,
            filters.visao && "Exibir: " + rotuloVisao(filters.visao),
            filters.statusPagamento && "Pagamento: " + filters.statusPagamento,
            filters.dataInicio &&
              "De: " + filters.dataInicio.split("-").reverse().join("/"),
            filters.dataFim &&
              "Até: " + filters.dataFim.split("-").reverse().join("/"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <div className="max-w-xs min-w-0">
        <label htmlFor="vendas-report-visao" className="label-base">
          Exibir operações
        </label>
        <select
          id="vendas-report-visao"
          className={inputClass}
          value={filters.visao ?? ""}
          onChange={(e) => setFilters((current) => ({ ...current, visao: (e.target.value || undefined) as VisaoOperacao | undefined }))}
        >
          <option value="">Ativas (padrão)</option>
          {OPCOES_VISAO.filter((o) => o.valor !== "ATIVAS").map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>
      <div className={ui.filterActions}>
        <button
          type="button"
          aria-expanded={advanced}
          onClick={() => setAdvanced(!advanced)}
          className="text-[color:var(--muted)]"
        >
          {advanced ? "Ocultar filtros avançados" : "Filtros avançados"}
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setCustomVisible(false);
              setFilters({});
              setPreset("custom");
              setError(null);
              setAdvanced(false);
              onClear();
            }}
            className="min-h-[44px] rounded-xl border px-4 text-xs"
          >
            Limpar
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={search}
            className="btn-primary min-h-[44px] flex-1 px-5 text-xs"
          >
            {loading ? "Gerando..." : "Gerar relatório"}
          </button>
        </div>
      </div>
      {advanced && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 border-t pt-3">
          <div className="min-w-0">
            <label htmlFor="vendas-report-nome" className="label-base">
              Nome do cliente
            </label>
            <input
              id="vendas-report-nome"
              className={inputClass}
              disabled={Boolean(filters.clienteId)}
              placeholder="Nome cadastral ou informado na venda"
              value={filters.cliente ?? ""}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  cliente: e.target.value || undefined,
                }))
              }
            />
          </div>
          {(
            [
              ["placa", "Placa"],
              ["numeroPedido", "Pedido"],
              ["numeroRomaneio", "Romaneio"],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="min-w-0">
              <label htmlFor={`vendas-report-${field}`} className="label-base">
                {label}
              </label>
              <input
                id={`vendas-report-${field}`}
                className={inputClass}
                value={filters[field] ?? ""}
                onChange={(e) =>
                  setFilters((current) => ({
                    ...current,
                    [field]: e.target.value.trim() || undefined,
                  }))
                }
              />
            </div>
          ))}
          <div className="min-w-0">
            <label htmlFor="vendas-report-status" className="label-base">
              Status operacional
            </label>
            <select
              id="vendas-report-status"
              className={inputClass}
              value={filters.status ?? ""}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  status: (e.target.value || undefined) as
                    | StatusVendaRelatorio
                    | undefined,
                }))
              }
            >
              <option value="">Todas, exceto canceladas</option>
              <option value="ABERTA">Aberta</option>
              <option value="FATURADA">Faturada</option>
              <option value="ENTREGUE">Entregue</option>
              <option value="CANCELADA">Cancelada</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="vendas-report-pagamento" className="label-base">
              Status de pagamento
            </label>
            <select
              id="vendas-report-pagamento"
              className={inputClass}
              value={filters.statusPagamento ?? ""}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  statusPagamento: (e.target.value || undefined) as
                    | StatusPagamentoRelatorio
                    | undefined,
                }))
              }
            >
              <option value="">Todos</option>
              <option value="PENDENTE">Pendente</option>
              <option value="PARCIAL">Parcial</option>
              <option value="PAGO">Pago</option>
            </select>
          </div>
        </div>
      )}
    </section>
  );
}
