import { api } from "@/core/http/api";
import { currentActor } from "@/shared/utils/durable-creation";
import { recusaDefinitiva } from "@/shared/utils/payment-recovery";
import type { FormaPagamento, ModoRegistro, TituloFinanceiro } from "./registro-pagamentos.service";

/** Pagamento por seleção explícita: cada carga recebe somente o valor destinado a ela. */

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export interface Paginacao {
  pagina: number;
  porPagina: number;
  total: number;
  paginas: number;
}

export interface Contraparte {
  id: string;
  nome: string;
  complemento: string | null;
  ativo: boolean;
  abertos: number;
  saldo: string;
}

export interface ResumoContraparte {
  totalOperacoes: string;
  quantidadeOperacoes: number;
  totalPago: string;
  saldoPendente: string;
  quantidadeAbertos: number;
  quantidadeParciais: number;
  totalVencido: string;
}

export type SituacaoFiltro = "ABERTOS" | "PENDENTES" | "PARCIAIS" | "VENCIDOS" | "QUITADOS" | "TODOS";

export interface ConsultaTitulos {
  contraparteId?: string;
  busca?: string;
  situacao?: SituacaoFiltro;
  inicio?: string;
  fim?: string;
  ordem?: "RECENTES" | "ANTIGAS";
  pagina?: number;
  porPagina?: number;
}

export interface PaginaTitulos {
  titulos: TituloFinanceiro[];
  paginacao: Paginacao;
  resumo: ResumoContraparte | null;
}

export interface CorpoPagamento {
  tipo: "ENTRADA" | "SAIDA";
  contraparteId: string;
  itens: { transacaoId: string; revisao: number; updatedAt: string; valor: number }[];
  formaPagamento: FormaPagamento;
  pagoEm: string;
  observacoes?: string;
  confirmacao: true;
}

export interface OperacaoRegistrada {
  id: string;
  tipo: "ENTRADA" | "SAIDA";
  contraparteId: string;
  contraparte: string;
  formaPagamento: string;
  pagoEm: string;
  observacoes: string | null;
  total: string;
  itens: {
    transacaoId: string;
    pagamentoId: string;
    documento: string;
    valor: string;
    saldoAnterior: string;
    saldoRestante: string;
    statusFinanceiro: string;
  }[];
}

export const tipoDoModo = (modo: ModoRegistro) => (modo === "RECEBER" ? "ENTRADA" : "SAIDA");

const semVazios = (valores: object) =>
  Object.fromEntries(Object.entries(valores).filter(([, valor]) => valor !== undefined && valor !== ""));

export async function buscarContrapartes(modo: ModoRegistro, busca: string, pagina = 1) {
  const response = await api.get<ApiResponse<{ contrapartes: Contraparte[]; paginacao: Paginacao }>>(
    "/financeiro/contrapartes",
    { params: semVazios({ tipo: tipoDoModo(modo), busca: busca.trim(), pagina }) },
  );
  return response.data.data;
}

export async function buscarTitulos(modo: ModoRegistro, consulta: ConsultaTitulos): Promise<PaginaTitulos> {
  const response = await api.get<ApiResponse<PaginaTitulos>>("/financeiro/titulos", {
    params: semVazios({ tipo: tipoDoModo(modo), ...consulta, busca: consulta.busca?.trim() }),
  });
  return response.data.data;
}

////////////////////////////////////////////////////////////
// ENVIO E CONFERÊNCIA
// A garantia contra duplicidade é do servidor: a chave identifica a operação e a versão de cada
// título é conferida na transação. O registro local só guarda a chave para poder perguntar depois.
////////////////////////////////////////////////////////////

export interface PagamentoPendente {
  chave: string;
  corpo: CorpoPagamento;
  contraparte: string;
  totalCentavos: number;
  quantidade: number;
  enviadoEm: number;
}

const EVENTO = "hmn:pagamento-cargas";
/** Tempo máximo em que o servidor ainda poderia concluir um envio anterior (3 tentativas de 15 s), com folga. */
export const ESPERA_DESCARTE_MS = 90_000;
const enviando = new Set<string>();

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function publicar() {
  window.dispatchEvent(new Event(EVENTO));
}

function lugar(): string {
  const ator = currentActor();
  if (!ator) throw new Error("Entre novamente com o mesmo operador para registrar ou conferir o pagamento.");
  return `hmn:06ij11:pagamento-cargas:${ator}`;
}

function ehPendente(v: unknown): v is PagamentoPendente {
  return (
    objeto(v) &&
    typeof v.chave === "string" &&
    typeof v.contraparte === "string" &&
    typeof v.totalCentavos === "number" &&
    typeof v.quantidade === "number" &&
    typeof v.enviadoEm === "number" &&
    objeto(v.corpo) &&
    Array.isArray(v.corpo.itens) &&
    v.corpo.confirmacao === true
  );
}

/** Texto estável para useSyncExternalStore; vazio quando não há pendência. */
export function pendenciaSnapshot(): string {
  try {
    const slot = lugar();
    const texto = window.localStorage.getItem(slot) ?? "";
    return texto && enviando.has(slot) ? "ENVIANDO" : texto;
  } catch {
    return "";
  }
}

export function lerPendencia(snapshot: string): PagamentoPendente | null {
  if (!snapshot || snapshot === "ENVIANDO") return null;
  try {
    const valor: unknown = JSON.parse(snapshot);
    return ehPendente(valor) ? valor : null;
  } catch {
    return null;
  }
}

export function assinarPendencia(aviso: () => void): () => void {
  const eventos = [EVENTO, "storage", "hmn:auth-change"];
  eventos.forEach((nome) => window.addEventListener(nome, aviso));
  return () => eventos.forEach((nome) => window.removeEventListener(nome, aviso));
}

export function ehOperacao(v: unknown): v is OperacaoRegistrada {
  return objeto(v) && typeof v.id === "string" && typeof v.total === "string" && Array.isArray(v.itens);
}

/**
 * Uma recusa só prova que nada foi gravado quando responde ao primeiro envio. Na repetição, o envio
 * anterior pode ter sido registrado: a identificação fica guardada até a conferência no servidor.
 */
async function transmitir(slot: string, pendente: PagamentoPendente, primeiroEnvio: boolean): Promise<OperacaoRegistrada> {
  if (enviando.has(slot)) throw new Error("Pagamento em envio. Aguarde a confirmação.");
  enviando.add(slot);
  window.localStorage.setItem(slot, JSON.stringify({ ...pendente, enviadoEm: Date.now() }));
  publicar();
  try {
    const response = await api.post<ApiResponse<unknown>>("/financeiro/pagamentos-selecionados", pendente.corpo, {
      headers: { "Idempotency-Key": pendente.chave },
    });
    const operacao = response.data.data;
    if (response.data.success !== true || !ehOperacao(operacao))
      throw new Error("A resposta não foi confirmada. Confira o resultado antes de registrar novamente.");
    window.localStorage.removeItem(slot);
    return operacao;
  } catch (erro: unknown) {
    if (primeiroEnvio && recusaDefinitiva(erro)) window.localStorage.removeItem(slot);
    throw erro;
  } finally {
    enviando.delete(slot);
    publicar();
  }
}

export async function registrarPagamentoCargas(
  corpo: CorpoPagamento,
  resumo: Pick<PagamentoPendente, "contraparte" | "totalCentavos" | "quantidade">,
): Promise<OperacaoRegistrada> {
  const slot = lugar();
  if (window.localStorage.getItem(slot))
    throw new Error("Há um pagamento aguardando conferência. Confira o resultado antes de registrar outro.");
  return transmitir(slot, { chave: window.crypto.randomUUID(), corpo, ...resumo, enviadoEm: Date.now() }, true);
}

/** Somente leitura: pergunta ao servidor se a operação foi registrada. */
export async function conferirPagamentoCargas(): Promise<OperacaoRegistrada | null> {
  const slot = lugar();
  const pendente = lerPendencia(window.localStorage.getItem(slot) ?? "");
  if (!pendente) return null;
  const response = await api.get<ApiResponse<{ registrada: boolean; operacao: unknown }>>(
    `/financeiro/pagamentos-selecionados/${pendente.chave}`,
  );
  const { registrada, operacao } = response.data.data;
  if (!registrada || !ehOperacao(operacao)) return null;
  window.localStorage.removeItem(slot);
  publicar();
  return operacao;
}

/** Reenvio pedido pelo operador com a mesma identificação: o servidor nunca registra duas vezes. */
export async function reenviarPagamentoCargas(): Promise<OperacaoRegistrada> {
  const slot = lugar();
  const pendente = lerPendencia(window.localStorage.getItem(slot) ?? "");
  if (!pendente) throw new Error("Não há pagamento pendente neste aparelho.");
  return transmitir(slot, pendente, false);
}

/** Só depois de conferir que o servidor não registrou e de passado o prazo em que ainda poderia registrar. */
export async function descartarPagamentoCargas(): Promise<OperacaoRegistrada | null> {
  const slot = lugar();
  const pendente = lerPendencia(window.localStorage.getItem(slot) ?? "");
  if (!pendente) return null;
  if (Date.now() - pendente.enviadoEm < ESPERA_DESCARTE_MS)
    throw new Error("O envio ainda pode ser concluído pelo servidor. Aguarde um minuto e meio desde o envio para descartar.");
  const registrada = await conferirPagamentoCargas();
  if (registrada) return registrada;
  window.localStorage.removeItem(slot);
  publicar();
  return null;
}
