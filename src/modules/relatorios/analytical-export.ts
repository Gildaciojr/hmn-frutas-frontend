import { romaneioVisivel } from "@/shared/utils/referencia-romaneio";
import { acordosDe } from "@/modules/documentos/acordos-relatorio";
import { camposConsolidados, consolidarFinanceiro, type TituloLido, type TipoRelatorio } from "@/modules/documentos/cargas-report";
import {
  collectReport,
  type ExportReport,
} from "@/shared/report-export/report-export";
import { formatOperationalDate } from "@/shared/utils/report-period";
import {
  searchCompras,
  type SearchCompraParams,
} from "@/modules/compras-relatorios/services/compras-relatorios.service";
import {
  searchVendas,
  type SearchVendaParams,
} from "@/modules/vendas-relatorios/services/vendas-relatorios.service";

const filterLabels: Record<string, string> = {
  fornecedor: "Fornecedor",
  fazenda: "Fazenda",
  cliente: "Cliente",
  placa: "Placa",
  numeroFolha: "Folha",
  numeroPedido: "Pedido",
  numeroRomaneio: "Romaneio",
  status: "Status",
  statusPagamento: "Pagamento",
  dataInicio: "De",
  dataFim: "Até",
};
export function describeFilters(
  filters: SearchCompraParams | SearchVendaParams,
  partnerName?: string,
) {
  const descriptions = Object.entries(filters).flatMap(([key, value]) =>
    value && filterLabels[key]
      ? [
          `${filterLabels[key]}: ${key.startsWith("data") ? formatOperationalDate(String(value)) : value}`,
        ]
      : [],
  );
  if (
    partnerName &&
    !descriptions.some((value) => /^(Cliente|Fornecedor):/.test(value))
  )
    descriptions.unshift(partnerName);
  if (!filters.status) descriptions.push("Canceladas excluídas");
  if (!filters.dataInicio && !filters.dataFim)
    descriptions.push("Período: histórico completo");
  return descriptions;
}
function number(value: string | number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed))
    throw new Error("O relatório contém um valor inválido. Gere novamente.");
  return parsed;
}
export async function getComprasExport(
  filters: SearchCompraParams,
): Promise<ExportReport> {
  const applied = { ...filters };
  const { items, summary } = await collectReport((page, pageSize) =>
    searchCompras({ ...applied, page, pageSize }),
  );
  const report: ExportReport = {
    name: "compras",
    title: "Relatório analítico de compras",
    filters: describeFilters({
      ...applied,
      fornecedor:
        applied.fornecedor ??
        (applied.fornecedorId ? items[0].fornecedor?.nome : undefined),
      fazenda:
        applied.fazenda ??
        (applied.fazendaId ? items[0].fazendaFornecedor?.nome : undefined),
    }),
    metrics: [
      { label: "Operações", value: summary.operacoes },
      { label: "Kg líquido", value: summary.kgLiquido, unit: "kg" },
      { label: "Valor líquido", value: summary.valorLiquido, unit: "currency" },
      {
        label: "Preço comercial médio/kg",
        value: summary.precoComercialMedioKg,
        unit: "currency",
      },
      {
        label: "Ticket médio líquido",
        value: summary.ticketMedioLiquido,
        unit: "currency",
      },
    ],
    columns: [
      { label: "Data", width: 23 },
      { label: "Fornecedor", width: 38 },
      { label: "Folha", width: 22 },
      { label: "Placa", width: 22 },
      { label: "Modelo", width: 22 },
      { label: "Peso bruto", width: 25, numeric: true },
      { label: "Desconto (kg)", width: 26, numeric: true },
      { label: "Peso líquido", width: 25, numeric: true },
      { label: "Preço/kg", width: 22, numeric: true },
      { label: "Valor total", width: 28, numeric: true },
      { label: "Status", width: 23 },
    ],
    rows: items.map((item) => [
      formatOperationalDate(item.dataCompra),
      [item.fornecedor?.nome, item.fornecedor?.sobrenome]
        .filter(Boolean)
        .join(" ") ||
        item.clienteNomeSnapshot ||
        "—",
      item.numeroFolha || "—",
      item.placa || "—",
      item.modeloCaminhao,
      item.kgBruto,
      item.kgDescontado,
      item.kgLiquido,
      number(item.precoKg),
      number(item.valorTotal),
      item.status,
    ]),
  };
  return anexarFinanceiro(report, "compras", items.map(item => ({ ...item, contraparteId: item.fornecedorId })));
}
export async function getVendasExport(
  filters: SearchVendaParams,
  clientName?: string,
): Promise<ExportReport> {
  const applied = { ...filters };
  const { items, summary } = await collectReport((page, pageSize) =>
    searchVendas({ ...applied, page, pageSize }),
  );
  const report: ExportReport = {
    name: "vendas",
    title: "Relatório analítico de vendas",
    filters: describeFilters(
      applied,
      applied.clienteId
        ? `Cliente: ${clientName || items[0].cliente?.nome || items[0].clienteNomeSnapshot}`
        : undefined,
    ),
    metrics: [
      { label: "Operações", value: summary.operacoes },
      {
        label: "Kg líquido vendido",
        value: summary.kgLiquidoVendido,
        unit: "kg",
      },
      {
        label: "Valor líquido vendido",
        value: summary.valorLiquidoVendido,
        unit: "currency",
      },
      {
        label: "Preço comercial médio/kg",
        value: summary.precoComercialMedioKg,
        unit: "currency",
      },
      {
        label: "Ticket médio líquido",
        value: summary.ticketMedioLiquido,
        unit: "currency",
      },
    ],
    columns: [
      { label: "Data", width: 23 },
      { label: "Cliente", width: 34 },
      { label: "Pedido / Romaneio", width: 30 },
      { label: "Placa", width: 22 },
      { label: "Peso bruto", width: 24, numeric: true },
      { label: "Desconto (kg)", width: 26, numeric: true },
      { label: "Peso líquido", width: 24, numeric: true },
      { label: "Preço comercial/kg", width: 24, numeric: true },
      { label: "Valor total", width: 28, numeric: true },
      { label: "Status", width: 27 },
      { label: "Pagamento", width: 26 },
    ],
    rows: items.map((item) => [
      formatOperationalDate(item.dataVenda),
      item.cliente?.nome || item.clienteNomeSnapshot || "—",
      `${item.numeroPedido || "—"} / ${romaneioVisivel(item) || "—"}`,
      item.placa || "—",
      item.pesoBruto === undefined ? "—" : Number(item.pesoBruto),
      item.pesoDesconto === undefined ? "—" : Number(item.pesoDesconto),
      item.pesoLiquido,
      number(item.valorPorKg),
      number(item.valorTotal),
      item.status,
      item.situacaoAcordo ?? item.statusPagamento,
    ]),
  };
  return anexarFinanceiro(report, "vendas", items.map(item => ({ ...item, contraparteId: item.clienteId })));
}

async function anexarFinanceiro(report: ExportReport, tipo: TipoRelatorio, items: { id: string; contraparteId?: string | null; transacoes?: TituloLido[] }[]): Promise<ExportReport> {
  const acordos = await acordosDe(items);
  if (!acordos.length) return report;
  const c = consolidarFinanceiro(tipo, items, acordos);
  const total = report.metrics.find(m => m.label === "Valor líquido" || m.label === "Valor líquido vendido")?.value ?? 0;
  return { ...report, financeiro: { titulo: "Fechamento financeiro consolidado — sem rateio", linhas: [
    ...camposConsolidados(total,c),
    ...c.acordos.flatMap(a => [[`Acordo ${a.id}`, `${a.situacao} — ${a.escopo === "PARCIAL" ? "Inclui títulos fora do filtro; valores consolidados excluídos deste total" : a.escopo === "REVERTIDO" ? "Revertido; saldos originais preservados" : "Integralmente incluído uma única vez"}`], ...a.valores, ["Acesso ao acordo completo", a.acesso]])
  ] } };
}
