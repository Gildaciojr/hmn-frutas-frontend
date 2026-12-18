"use client";

import ui from "@/ui/operational/operational.module.css";
import { ReportPeriod } from "@/ui/operational/ReportPeriod";
import { OPCOES_VISAO, rotuloVisao, type VisaoOperacao } from "@/modules/arquivo-operacao/arquivo-operacao.service";
import { useState } from "react";
import {
  getPeriodPreset,
  type PeriodPreset,
} from "@/shared/utils/report-period";

import { FazendaSelect } from "@/modules/fornecedores/components/FazendaSelect";
import { FornecedorSelect } from "@/modules/fornecedores/components/FornecedorSelect";

import type {
  FazendaFornecedor,
  Fornecedor,
} from "@/modules/fornecedores/services/fornecedores.service";

import type { SearchCompraParams } from "../services/compras-relatorios.service";

interface Props {
  central?: boolean;
  loading?: boolean;

  onSearch: (filters: SearchCompraParams) => void;

  onClear: () => void;

  /** Aplica um período pronto e consulta (ex.: atalho "Comprado hoje"). Cada objeto novo dispara uma aplicação. */
  externalPeriod?: { preset: PeriodPreset } | null;
}

export function ComprasFiltersCard({
  loading,
  onSearch,
  onClear,
  central = false,
  externalPeriod = null,
}: Props) {
  const [fornecedor, setFornecedor] = useState<Fornecedor | null>(null);

  const [fazenda, setFazenda] = useState<FazendaFornecedor | null>(null);

  const [placa, setPlaca] = useState<string>("");

  const [numeroFolha, setNumeroFolha] = useState<string>("");

  const [status, setStatus] = useState<string>("");
  const [visao, setVisao] = useState<VisaoOperacao | undefined>(undefined);

  const [dataInicio, setDataInicio] = useState<string>("");

  const [dataFim, setDataFim] = useState<string>("");

  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [preset, setPreset] = useState<PeriodPreset>("custom");
  const [periodError, setPeriodError] = useState<string | null>(null);

  const [customVisible, setCustomVisible] = useState(false);

  // Atalho externo: sincroniza os campos exibidos durante a renderização; a consulta é disparada pelo pai com o mesmo período.
  const [periodoAplicado, setPeriodoAplicado] = useState(externalPeriod);
  if (externalPeriod !== periodoAplicado) {
    setPeriodoAplicado(externalPeriod);
    const range = externalPeriod ? getPeriodPreset(externalPeriod.preset) : null;
    if (externalPeriod && range) {
      setFornecedor(null);
      setFazenda(null);
      setPlaca("");
      setNumeroFolha("");
      setStatus("");
      setVisao(undefined);
      setPeriodError(null);
      setCustomVisible(false);
      setPreset(externalPeriod.preset);
      setDataInicio(range.inicio);
      setDataFim(range.fim);
    }
  }


  function handleSearch() {
    if (dataInicio && dataFim && dataInicio > dataFim) {
      setPeriodError("A data inicial deve ser anterior à data final.");
      return;
    }
    setPeriodError(null);
    onSearch({
      fornecedor: fornecedor?.nome,
      fornecedorId: fornecedor?.id,

      fazenda: fazenda?.nome,
      fazendaId: fazenda?.id,

      placa: placa || undefined,

      numeroFolha: numeroFolha || undefined,

      status: status || undefined,

      ...(visao ? { visao } : {}),

      dataInicio: dataInicio || undefined,

      dataFim: dataFim || undefined,
    });
  }

  function handleClear() {
    setCustomVisible(false);
    setPreset("custom");
    setPeriodError(null);
    setFornecedor(null);

    setFazenda(null);

    setPlaca("");

    setNumeroFolha("");

    setStatus("");

    setVisao(undefined);

    setDataInicio("");

    setDataFim("");

    setShowAdvancedFilters(false);

    onClear();
  }

  const activeFilters = [
    fornecedor && "Fornecedor: " + fornecedor.nome,
    fazenda && "Fazenda: " + fazenda.nome,
    placa && "Placa: " + placa,
    numeroFolha && "Folha: " + numeroFolha,
    status && "Status: " + status,
    visao && "Exibir: " + rotuloVisao(visao),
    dataInicio && "De: " + dataInicio.split("-").reverse().join("/"),
    dataFim && "Até: " + dataFim.split("-").reverse().join("/"),
  ].filter(Boolean);
  return (
    <section
      data-draft-ignore
      className={ui.filters}
      aria-label="Filtros do relatório de compras"
    >
      {!central && (
        <h2 className="mb-2 text-sm font-semibold">Relatório de compras</h2>
      )}
      <div className={ui.filterGrid}>
        <div>
          <ReportPeriod
            value={preset === "custom" && !customVisible ? "all" : preset}
            onChange={(next) => {
              setPeriodError(null);
              setCustomVisible(next === "custom");
              setPreset(next === "all" ? "custom" : next);
              if (next === "all") {
                setDataInicio("");
                setDataFim("");
              } else {
                const range = getPeriodPreset(next);
                if (range) {
                  setDataInicio(range.inicio);
                  setDataFim(range.fim);
                }
              }
            }}
          />
        </div>
        <div>
          <span className="label-base">Fornecedor</span>
          <FornecedorSelect
            contexto="historico"
            fornecedorSelecionadoId={fornecedor?.id}
            onSelectFornecedor={(novo) => {
              setFornecedor(novo);
              setFazenda(null);
            }}
          />
        </div>
        {customVisible && (
          <>
            <div>
              <label htmlFor="compras-report-inicio">Data inicial</label>
              <input
                id="compras-report-inicio"
                aria-label="Data inicial"
                type="date"
                className="input-base w-full min-w-0"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value);
                  setPreset("custom");
                  setPeriodError(null);
                }}
              />
            </div>
            <div>
              <label htmlFor="compras-report-fim">Data final</label>
              <input
                id="compras-report-fim"
                aria-label="Data final"
                type="date"
                className="input-base w-full min-w-0"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value);
                  setPreset("custom");
                  setPeriodError(null);
                }}
              />
            </div>
          </>
        )}
      </div>
      {periodError && (
        <p role="alert" className="text-sm text-red-700">
          {periodError}
        </p>
      )}
      {activeFilters.length > 0 && (
        <p className={ui.filterSummary} aria-live="polite">
          Filtros ativos: {activeFilters.join(" · ")}
        </p>
      )}
      <div className={ui.filterActions}>
        <button
          type="button"
          aria-expanded={showAdvancedFilters}
          onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
        >
          {showAdvancedFilters ? "Ocultar filtros" : "Mais filtros"}
          {fazenda || placa || numeroFolha || status ? " · ativos" : ""}
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="text-[color:var(--muted)]"
        >
          Limpar
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={loading}
          onClick={handleSearch}
        >
          {loading ? "Gerando..." : "Gerar relatório"}
        </button>
      </div>
      {showAdvancedFilters && (
        <div
          className="
            grid

            grid-cols-1

            sm:grid-cols-2
            xl:grid-cols-3

            gap-2

            pt-2

            border-t
            border-[color:var(--border-soft)]
          "
        >
          <div className="space-y-1">
            <span className="label-base">Fazenda</span>
            <FazendaSelect
              contexto="historico"
              fornecedorInativo={fornecedor?.ativo === false}
              fornecedorId={fornecedor?.id}
              fazendaSelecionadaId={fazenda?.id}
              onSelectFazenda={setFazenda}
            />
          </div>
          <div className="space-y-1">
            <label className="label-base">Placa</label>

            <input
              className="input-base w-full min-w-0 text-[16px] md:text-[13px]"
              value={placa}
              onChange={(event) =>
                setPlaca(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 7),
                )
              }
              placeholder="Ex: ABC1D23"
            />
          </div>

          <div className="space-y-1">
            <label className="label-base">Número da folha</label>

            <input
              className="input-base w-full min-w-0 text-[16px] md:text-[13px]"
              value={numeroFolha}
              onChange={(event) => setNumeroFolha(event.target.value)}
              placeholder="Romaneio / folha"
            />
          </div>

          <div className="space-y-1">
            <label className="label-base">Status</label>

            <select
              className="input-base w-full min-w-0 text-[16px] md:text-[13px]"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">Todos</option>

              <option value="ABERTA">Aberta</option>

              <option value="FECHADA">Fechada</option>

              <option value="CANCELADA">Cancelada</option>
            </select>
          </div>
        </div>
      )}
      <div className="max-w-xs min-w-0">
        <label htmlFor="compras-report-visao" className="label-base">
          Exibir operações
        </label>
        <select
          id="compras-report-visao"
          className={"input-base w-full min-w-0 text-[16px] md:text-[13px]"}
          value={visao ?? ""}
          onChange={(e) => setVisao((e.target.value || undefined) as VisaoOperacao | undefined)}
        >
          <option value="">Ativas (padrão)</option>
          {OPCOES_VISAO.filter((o) => o.valor !== "ATIVAS").map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
