import { api } from "@/core/http/api";

export interface PagamentoFreteItem {
  despesaId: string;
  valor: string;
  formaPagamento: string | null;
  pagoEm: string | null;
  observacoes: string | null;
  estornado: boolean;
  motivoEstorno: string | null;
  estornadoPor: string | null;
  estornadoEm: string | null;
}

export interface ResumoFrete {
  vendaId: string;
  aplicavel: boolean;
  statusVenda: "ABERTA" | "FATURADA" | "CANCELADA" | "ENTREGUE";
  responsabilidadeFrete: string | null;
  romaneio: string | null;
  documentoVenda: string | null;
  cargaId: string | null;
  cliente: string | null;
  freteCobrado: string;
  custoPrevisto: string;
  pago: string;
  pendente: string;
  /** Saldo de venda cancelada: preservado, mas bloqueado para novos pagamentos. */
  pendenteBloqueado: string;
  excedente: string;
  resultadoPrevisto: string;
  resultadoRealizado: string;
  inconsistencia: string | null;
  pagamentos: PagamentoFreteItem[];
}

export interface RelatorioFrete {
  totais: { freteCobrado: string; custoPrevisto: string; pago: string; pendente: string; pendenteBloqueado: string };
  itens: ResumoFrete[];
}

interface ApiResponse<T> { success: boolean; data: T }

export interface PagarFreteInput {
  valor: number;
  formaPagamento: string;
  pagoEm: string;
  observacoes?: string;
}

export async function buscarFreteDaVenda(vendaId: string): Promise<ResumoFrete> {
  const response = await api.get<ApiResponse<ResumoFrete>>(`/vendas/${vendaId}/frete`);
  return response.data.data;
}

export async function pagarFreteTransportador(vendaId: string, input: PagarFreteInput, chave: string): Promise<ResumoFrete> {
  const response = await api.post<ApiResponse<ResumoFrete>>(`/vendas/${vendaId}/frete/pagamentos`, input, { headers: { "Idempotency-Key": chave } });
  return response.data.data;
}

export async function cancelarPagamentoFrete(vendaId: string, despesaId: string, motivo: string, chave: string): Promise<ResumoFrete> {
  const response = await api.post<ApiResponse<ResumoFrete>>(`/vendas/${vendaId}/frete/pagamentos/${despesaId}/estorno`, { motivo }, { headers: { "Idempotency-Key": chave } });
  return response.data.data;
}

export async function buscarRelatorioFrete(filtro: { pendentes: boolean; busca: string }): Promise<RelatorioFrete> {
  const response = await api.get<ApiResponse<RelatorioFrete>>("/financeiro/frete-transportador", { params: { pendentes: filtro.pendentes ? "true" : undefined, busca: filtro.busca.trim() || undefined } });
  return response.data.data;
}
