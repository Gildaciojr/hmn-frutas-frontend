import { api } from "@/core/http/api";
import { durableCreation } from "@/shared/utils/durable-creation";
export interface PageInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface Collection<T> {
  items: T[];
  pagination: PageInfo;
}
interface Envelope<T> {
  success: boolean;
  data: T;
}
export interface PhysicalAvailability {
  saldoNominalKg: number;
  saldoNominalExatoKg: string;
  estoqueGlobalDisponivelKg: number;
  estoqueGlobalDisponivelExatoKg: string;
  disponibilidadeMaximaKg: number;
  disponibilidadeMaximaExataKg: string;
  pesoBrutoVendidoKg: number;
  pesoBrutoVendidoExatoKg: string;
  perdasEfetivasKg: number;
  perdasEfetivasExatoKg: string;
}
export interface SaleAction {
  permitida: boolean;
  limiteKg: number;
  limiteExatoKg: string;
  motivo: string | null;
}
export interface CargaCompra {
  id: string;
  numeroFolha: string | null;
  fornecedorId: string | null;
  fornecedor: { id: string; nome: string; sobrenome?: string | null } | null;
  fazendaFornecedor: { id: string; nome: string } | null;
  dataCompra: string;
  placa: string;
  motoristaNome: string | null;
  motoristaTelefone: string | null;
  modeloCaminhao: "TRUCK" | "BITRUCK" | "CARRETA";
  kgBruto: number;
  kgLiquido: number;
  kgDescontado: number;
  descontoKgCalculado: number;
  quantidadeFrutas: number;
  mediaFruta: number;
  valorTotal: string;
  precoKg: string;
  despesas: string;
  icmsOutros: string | null;
  status: "ABERTA" | "FECHADA" | "CANCELADA";
  revisao: number;
  updatedAt: string;
}
export interface CargaItem extends CargaCompra, PhysicalAvailability {
  novaVendaVinculada: SaleAction;
  disponibilidadeNominal: "POSITIVA" | "ZERADA" | "NEGATIVA";
  disponibilidadeEfetiva: "DISPONIVEL" | "INDISPONIVEL";
}
export interface CargaList extends Collection<CargaItem> {
  estoqueGlobalDisponivelKg: number;
  estoqueGlobalDisponivelExatoKg: string;
}
export interface CargaVenda {
  acordoReferenciaId?: string | null;
  situacaoAcordo?: string | null;
  id: string;
  clienteNomeSnapshot: string;
  cliente: { id: string; nome: string } | null;
  numeroPedido: string | null;
  numeroRomaneio: string | null;
  compraOrigemNumeroFolha?: string | null;
  dataVenda: string;
  pesoBruto: number;
  valorTotal: string;
  status: string;
  statusPagamento: string;
  revisao: number;
  updatedAt: string;
}
export interface TituloCarga {
  id: string;
  compraId: string | null;
  vendaId: string | null;
  tipo: "ENTRADA" | "SAIDA";
  valor: string;
  valorPago: string | null;
  valorRestante: string | null;
  statusFinanceiro: string;
  substituidaPorAcordoId?: string | null;
  acordoReferenciaId?: string | null;
  situacaoAcordo?: string | null;
  acordoOrigemId?: string | null;
  // Já retornado por GET /cargas/:id (contrato Lote04); somente exibição.
  vencimento?: string | null;
  revisao: number;
  updatedAt: string;
}
export interface PagamentoCarga {
  id: string;
  transacaoId: string;
  valor: string;
  formaPagamento: string;
  pagoEm: string;
  observacoes: string | null;
}
export type MotivoPerda =
  | "PERDA_DEFINITIVA"
  | "AVARIA_COM_DESCARTE"
  | "DETERIORACAO";
export interface Perda {
  id: string;
  compraOrigemId: string | null;
  pesoBruto: number;
  motivo: MotivoPerda;
  justificativa: string;
  dataOperacional: string;
  usuarioResponsavelId: string;
  usuarioResponsavel?: { id: string; nome: string; sobrenome: string } | null;
  estado: "EFETIVA" | "REVERTIDA";
  revisao: number;
  updatedAt: string;
  reversaoId: string | null;
  motivoReversao: string | null;
  revertidaPorId: string | null;
  revertidaPor?: { id: string; nome: string; sobrenome: string } | null;
  revertidaEm: string | null;
}
export interface CargaDetail {
  compra: CargaCompra;
  estoque: PhysicalAvailability;
  novaVendaVinculada: SaleAction;
  versaoEsperada:
    | import("@/shared/utils/operational-version").ExpectedVersion
    | null;
  vendas: Collection<CargaVenda>;
  perdas: Collection<Perda>;
  titulos: Collection<TituloCarga>;
  pagamentos: Collection<PagamentoCarga>;
}
export interface CargaFilters {
  busca?: string;
  fornecedorId?: string;
  dataInicio?: string;
  dataFim?: string;
  disponibilidadeNominal?: "POSITIVA" | "ZERADA" | "NEGATIVA";
  disponibilidadeEfetiva?: "DISPONIVEL" | "INDISPONIVEL";
  ordem?: "ASC" | "DESC";
  page?: number;
  pageSize?: number;
}
export interface DetailPages {
  vendasPage?: number;
  perdasPage?: number;
  titulosPage?: number;
  pagamentosPage?: number;
  vendasPageSize?: number;
  perdasPageSize?: number;
  titulosPageSize?: number;
  pagamentosPageSize?: number;
}
export async function getCargas(params: CargaFilters): Promise<CargaList> {
  return (await api.get<Envelope<CargaList>>("/cargas", { params })).data.data;
}
export async function getCarga(
  id: string,
  params: DetailPages = {},
): Promise<CargaDetail> {
  return (await api.get<Envelope<CargaDetail>>(`/cargas/${id}`, { params }))
    .data.data;
}
export async function getPerdas(params: {
  page?: number;
  pageSize?: number;
  compraOrigemId?: string;
  estado?: "EFETIVA" | "REVERTIDA";
  motivo?: MotivoPerda;
  dataInicio?: string;
  dataFim?: string;
}): Promise<Collection<Perda>> {
  return (await api.get<Envelope<Collection<Perda>>>("/perdas", { params }))
    .data.data;
}
export async function getPerda(id: string): Promise<Perda> {
  return (await api.get<Envelope<Perda>>(`/perdas/${id}`)).data.data;
}
export async function createPerda(body: {
  compraOrigemId?: string;
  pesoBruto: number;
  motivo: MotivoPerda;
  justificativa: string;
  dataOperacional: string;
}): Promise<Perda> {
  return durableCreation<Perda>("/perdas", body);
}
export async function reversePerda(
  id: string,
  body: {
    justificativa: string;
    versaoEsperada: { operacaoRevisao: number; operacaoUpdatedAt: string };
  },
): Promise<Perda> {
  return durableCreation<Perda>(`/perdas/${id}/reverter`, body);
}
