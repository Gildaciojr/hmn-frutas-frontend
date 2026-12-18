import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import { currentActor } from "@/shared/utils/durable-creation";
import { atualizarAposPagamento } from "@/modules/registro-pagamentos/registro-pagamentos.service";

/** Cancelamento (estorno) de pagamentos e recebimentos: regra única, executada no servidor. */

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export type TipoPagamento = "SAIDA" | "ENTRADA";
export type SituacaoHistorico = "TODOS" | "ATIVOS" | "ESTORNADOS";

export interface PagamentoHistorico {
  id: string;
  tipo: TipoPagamento;
  valor: number;
  formaPagamento: string;
  pagoEm: string;
  registradoEm: string;
  observacoes: string | null;
  operador: string | null;
  operacaoId: string | null;
  contraparte: { id: string; nome: string } | null;
  titulo: {
    id: string;
    documento: string;
    compraId: string | null;
    vendaId: string | null;
    placa: string | null;
    valor: number;
    valorPago: number;
    valorRestante: number;
    statusFinanceiro: string;
    negociado: boolean;
  };
  estorno: { em: string; motivo: string | null; operador: string } | null;
  impedimento: string | null;
}

export interface HistoricoPagamentos {
  pagina: number;
  limite: number;
  total: number;
  resumo: { quantidade: number; totalAtivo: number; totalEstornado: number };
  itens: PagamentoHistorico[];
}

export interface ConsultaHistorico {
  tipo?: TipoPagamento;
  contraparteId?: string;
  compraId?: string;
  vendaId?: string;
  cargaId?: string;
  transacaoId?: string;
  busca?: string;
  de?: string;
  ate?: string;
  situacao?: SituacaoHistorico;
  pagina?: number;
  limite?: number;
}

export interface ItemEstorno {
  pagamentoId: string;
  estornoId: string | null;
  transacaoId: string;
  compraId: string | null;
  vendaId: string | null;
  documento: string;
  pessoaId: string | null;
  pessoaNome: string | null;
  valor: string;
  formaPagamento: string;
  pagoEm: string;
  pagoAntes: string;
  pagoDepois: string;
  saldoAntes: string;
  saldoDepois: string;
  saldoEncerrado: string;
  statusAntes: string;
  statusDepois: string;
}

export interface ResumoEstorno {
  tipo: TipoPagamento;
  contraparteId: string;
  contraparte: string;
  total: string;
  itens: ItemEstorno[];
}

export interface OperacaoEstorno extends ResumoEstorno {
  id: string;
  motivo: string;
  efetuadoEm: string;
}

const semVazios = (valores: object) =>
  Object.fromEntries(Object.entries(valores).filter(([, valor]) => valor !== undefined && valor !== ""));

export async function listarHistorico(consulta: ConsultaHistorico): Promise<HistoricoPagamentos> {
  const resposta = await api.get<ApiResponse<HistoricoPagamentos>>("/financeiro/pagamentos/historico", {
    params: semVazios({ ...consulta, busca: consulta.busca?.trim() }),
  });
  return resposta.data.data;
}

export async function simularEstorno(pagamentoIds: string[]): Promise<ResumoEstorno> {
  const resposta = await api.post<ApiResponse<ResumoEstorno>>("/financeiro/pagamentos/estorno/simular", { pagamentoIds });
  return resposta.data.data;
}

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function ehOperacao(v: unknown): v is OperacaoEstorno {
  return objeto(v) && typeof v.id === "string" && typeof v.total === "string" && Array.isArray(v.itens);
}

export async function consultarEstorno(chave: string): Promise<OperacaoEstorno | null> {
  const resposta = await api.get<ApiResponse<{ registrada: boolean; operacao: unknown }>>(`/financeiro/pagamentos/estorno/${chave}`);
  const { registrada, operacao } = resposta.data.data;
  return registrada && ehOperacao(operacao) ? operacao : null;
}

/** A mesma seleção reutiliza a mesma chave até o resultado ser conhecido: nunca há dois estornos. */
function lugarDaChave(ids: string[]): string {
  const ator = currentActor();
  if (!ator) throw new Error("Entre novamente com o mesmo usuário para conferir o cancelamento.");
  return `hmn:06ij12:estorno:${ator}:${[...ids].sort().join(",")}`;
}

export interface ChaveEstorno {
  chave: string;
  motivo: string;
}

export function lerChavePendente(ids: string[]): ChaveEstorno | null {
  try {
    const bruto = window.sessionStorage.getItem(lugarDaChave(ids));
    if (!bruto) return null;
    const valor: unknown = JSON.parse(bruto);
    return objeto(valor) && typeof valor.chave === "string" && typeof valor.motivo === "string"
      ? { chave: valor.chave, motivo: valor.motivo }
      : null;
  } catch {
    return null;
  }
}

export function guardarChave(ids: string[], valor: ChaveEstorno): void {
  window.sessionStorage.setItem(lugarDaChave(ids), JSON.stringify(valor));
}

export function descartarChave(ids: string[]): void {
  window.sessionStorage.removeItem(lugarDaChave(ids));
}

export async function enviarEstorno(ids: string[], motivo: string, chave: string): Promise<OperacaoEstorno> {
  const resposta = await api.post<ApiResponse<unknown>>(
    "/financeiro/pagamentos/estorno",
    { pagamentoIds: ids, motivo, confirmacao: true },
    { headers: { "Idempotency-Key": chave } },
  );
  const operacao = resposta.data.data;
  if (resposta.data.success !== true || !ehOperacao(operacao))
    throw new Error("A resposta não foi confirmada. Confira o resultado antes de cancelar novamente.");
  return operacao;
}

/** Atualiza todas as telas que exibem saldo, caixa, histórico, indicadores ou relatórios. */
export async function atualizarAposEstorno(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    atualizarAposPagamento(queryClient),
    queryClient.invalidateQueries({ queryKey: ["pagamentos-historico"] }),
    queryClient.invalidateQueries({ queryKey: ["gestao-historico"] }),
    queryClient.invalidateQueries({ queryKey: ["financeiro"] }),
  ]);
}

/** Data civil local no formato AAAA-MM-DD (o sistema opera no horário de Brasília). */
export function dataLocal(deslocamentoDias = 0): string {
  const dia = new Date();
  dia.setDate(dia.getDate() + deslocamentoDias);
  const ano = dia.getFullYear();
  const mes = String(dia.getMonth() + 1).padStart(2, "0");
  const diaDoMes = String(dia.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${diaDoMes}`;
}
