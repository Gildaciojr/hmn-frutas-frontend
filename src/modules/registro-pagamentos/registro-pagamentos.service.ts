import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import {
  registrarPagamentoFinanceiro,
  type RegistrarPagamentoPayload,
} from "@/modules/vendas/services/financeiro.service";

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export type ModoRegistro = "RECEBER" | "PAGAR";
export type FormaPagamento = RegistrarPagamentoPayload["formaPagamento"];

export interface ParticipanteRef {
  id: string;
  nome: string;
  sobrenome?: string | null;
  nomeFantasia?: string | null;
  telefone?: string | null;
  ativo?: boolean;
}

export interface VendaRef {
  id: string;
  clienteNomeSnapshot?: string | null;
  dataVenda: string;
  numeroPedido?: string | null;
  numeroRomaneio?: string | null;
  compraOrigemId?: string | null;
  compraOrigemNumeroFolha?: string | null;
  placa?: string | null;
  modeloCaminhao?: string | null;
  motoristaNome?: string | null;
  telefone?: string | null;
  valorTotal: string | number;
  status: string;
  updatedAt: string;
}

export interface CompraRef {
  id: string;
  fazendaFornecedor?: { nome: string } | null;
  dataCompra: string;
  numeroFolha?: string | null;
  placa?: string | null;
  modeloCaminhao?: string | null;
  motoristaNome?: string | null;
  valorTotal: string | number;
  status: string;
  updatedAt: string;
}

export interface TituloFinanceiro {
  id: string;
  tipo: "ENTRADA" | "SAIDA";
  valor: string | number;
  valorPago: string | number;
  valorRestante: string | number;
  statusFinanceiro: string;
  vencimento?: string | null;
  vencido?: boolean;
  revisao?: number;
  updatedAt: string;
  createdAt?: string;
  descricao: string;
  acordoOrigemId?: string | null;
  substituidaPorAcordoId?: string | null;
  acordoReferenciaId?: string | null;
  situacaoAcordo?: string | null;
  cliente?: ParticipanteRef | null;
  fornecedor?: ParticipanteRef | null;
  venda?: VendaRef | null;
  compra?: CompraRef | null;
}

export interface PagamentoHistorico {
  id: string;
  valor: string | number;
  valorRestanteApos?: string | number | null;
  formaPagamento: string;
  pagoEm?: string | null;
  observacoes?: string | null;
  operador?: string | null;
  operacaoId?: string | null;
}

export interface TituloDetalhe {
  transacao: TituloFinanceiro;
  resumo: { quantidadePagamentos: number; totalPago: number; valorRestante: number };
  pagamentos: PagamentoHistorico[];
}

/** Títulos em aberto: contas a receber / a pagar do motor financeiro existente. */
export async function listarTitulosAbertos(modo: ModoRegistro): Promise<TituloFinanceiro[]> {
  const rota = modo === "RECEBER" ? "/financeiro/receber" : "/financeiro/pagar";
  const response = await api.get<ApiResponse<TituloFinanceiro[]>>(rota);
  return response.data.data;
}

interface FinanceiroParticipante {
  transacoes: TituloFinanceiro[];
}

/** Histórico do participante (inclui quitados); usado somente na consulta de quitadas. */
export async function listarTitulosDoParticipante(
  modo: ModoRegistro,
  participanteId: string,
): Promise<TituloFinanceiro[]> {
  const rota = modo === "RECEBER" ? "cliente" : "fornecedor";
  const response = await api.get<ApiResponse<FinanceiroParticipante>>(
    `/financeiro/${rota}/${participanteId}`,
  );
  return response.data.data.transacoes;
}

/** Estado financeiro atual de um título (saldo, versão e histórico de pagamentos). */
export async function getTituloDetalhe(transacaoId: string): Promise<TituloDetalhe> {
  const response = await api.get<ApiResponse<TituloDetalhe>>(
    `/financeiro/transacao/${transacaoId}/pagamentos`,
  );
  return response.data.data;
}

/** Contrato canônico: POST /financeiro/transacao/:id/pagamento via guardedPayment. */
export function registrarPagamentoTitulo(
  transacaoId: string,
  payload: RegistrarPagamentoPayload,
): Promise<unknown> {
  return registrarPagamentoFinanceiro(transacaoId, payload);
}

/** Lê com segurança o título devolvido pelo backend após o pagamento. */
export function lerResultadoPagamento(
  data: unknown,
): { valorRestante: number; statusFinanceiro: string } | null {
  if (typeof data !== "object" || data === null) return null;
  const restante: unknown = Reflect.get(data, "valorRestante");
  const status: unknown = Reflect.get(data, "statusFinanceiro");
  const numero = Number(restante);
  if (restante === null || restante === undefined || !Number.isFinite(numero) || typeof status !== "string") return null;
  return { valorRestante: numero, statusFinanceiro: status };
}

/** Prefixos de query keys existentes que exibem saldo, histórico ou indicadores financeiros. */
const CHAVES_FINANCEIRAS = [
  "registro-pagamentos",
  "financeiro-resumo",
  "financeiro-fluxo",
  "financeiro-vendas-global",
  "admin-dashboard",
  "compras-dashboard",
  "painel",
  "online-indicators",
  "clientes-resumo",
  "cliente-resumo",
  "cliente-historico",
  "cliente-relatorio",
  "cliente-pagamentos",
  "financeiro-cliente",
  "fornecedor-financeiro",
  "fornecedor-pagamentos",
  "fornecedor-historico",
  "fornecedor-resumo",
  "vendas",
  "vendas-relatorio",
  "compras",
  "compras-relatorio",
  "compra",
  "cargas",
  "carga",
  "cargas-fechamento",
  "relatorio-producao",
  "relatorios-parceiros",
  "pagamentos-transacao",
  "transacao-pagamentos",
  "titulo-context",
  "gestao-resumo",
  "gestao-cadastro",
  "acordos",
  "acordo-elegiveis",
] as const;

/** Invalida apenas as consultas financeiras relacionadas (sem limpar todo o cache). */
export async function atualizarAposPagamento(queryClient: QueryClient): Promise<void> {
  await Promise.all(CHAVES_FINANCEIRAS.map((chave) => queryClient.invalidateQueries({ queryKey: [chave] })));
}
