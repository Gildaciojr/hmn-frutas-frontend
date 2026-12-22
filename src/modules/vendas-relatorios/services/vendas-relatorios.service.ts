import { api } from "@/core/http/api";

export type StatusVendaRelatorio =
  | "ABERTA"
  | "FATURADA"
  | "ENTREGUE"
  | "CANCELADA";
export type StatusPagamentoRelatorio = "PENDENTE" | "PARCIAL" | "PAGO";
export interface SearchVendaParams {
  cliente?: string;
  clienteId?: string;
  placa?: string;
  numeroPedido?: string;
  numeroRomaneio?: string;
  status?: StatusVendaRelatorio;
  visao?: import("@/modules/arquivo-operacao/arquivo-operacao.service").VisaoOperacao;
  statusPagamento?: StatusPagamentoRelatorio;
  incluirSaldoEmAberto?: boolean;
  dataInicio?: string;
  dataFim?: string;
  page?: number;
  pageSize?: number;
}
export interface VendaRelatorioItem {
  transacoes?: import("@/modules/documentos/cargas-report").TituloLido[];
  situacaoAcordo?: string;
  acordoReferenciaId?: string;
  id: string;
  clienteId: string | null;
  cliente: { id: string; nome: string } | null;
  clienteNomeSnapshot: string;
  dataVenda: string;
  numeroPedido: string | null;
  numeroRomaneio: string | null;
  compraOrigemNumeroFolha?: string | null;
  placa: string | null;
  pesoBruto?: number | string;
  pesoDesconto?: number | string;
  pesoLiquido: number;
  valorPorKg: number | string;
  valorMelancia: number | string;
  valorTotal: number | string;
  status: StatusVendaRelatorio;
  statusPagamento: StatusPagamentoRelatorio;
}
export interface VendasReportSummary {
  operacoes: number;
  kgLiquidoVendido: number;
  valorLiquidoVendido: number;
  precoComercialMedioKg: number;
  ticketMedioLiquido: number;
}
export interface VendasReportResponse {
  items: VendaRelatorioItem[];
  summary: VendasReportSummary;
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}
export async function searchVendas(
  params: SearchVendaParams,
): Promise<VendasReportResponse> {
  const response = await api.get<{
    success: boolean;
    data: VendasReportResponse;
  }>("/vendas/search", {
    params: {
      ...params,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 25,
    },
  });
  return response.data.data;
}
