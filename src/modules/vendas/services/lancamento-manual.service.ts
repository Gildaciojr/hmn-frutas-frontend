import { api } from "@/core/http/api";
import { currentActor } from "@/shared/utils/durable-creation";
import { recusaDefinitiva } from "@/shared/utils/payment-recovery";

/**
 * Lançamento manual com identificação durável: o servidor nunca cria dois títulos para a mesma
 * chave. O registro local só guarda a chave para conferir quando a resposta se perde.
 */
export interface CorpoLancamento {
  tipo: "ENTRADA" | "SAIDA";
  valor: number;
  descricao?: string;
}
export interface LancamentoPendente {
  chave: string;
  corpo: CorpoLancamento;
  enviadoEm: number;
}
export interface LancamentoRegistrado {
  id: string;
  tipo: string;
  valor: string | number;
  descricao?: string | null;
}
interface ApiResponse<T> {
  success: boolean;
  data: T;
}

const EVENTO = "hmn:lancamento-manual";
/** Tempo em que o servidor ainda poderia concluir um envio anterior, com folga. */
export const ESPERA_DESCARTE_LANCAMENTO_MS = 90_000;
const enviando = new Set<string>();
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function lugar(): string {
  const ator = currentActor();
  if (!ator) throw new Error("Entre novamente com o mesmo usuário para registrar ou conferir o lançamento.");
  return `hmn:06ij11:lancamento-manual:${ator}`;
}
function publicar() {
  window.dispatchEvent(new Event(EVENTO));
}
export function lancamentoPendenteSnapshot(): string {
  try {
    const slot = lugar();
    const texto = window.localStorage.getItem(slot) ?? "";
    return texto && enviando.has(slot) ? "ENVIANDO" : texto;
  } catch {
    return "";
  }
}
export function lerLancamentoPendente(snapshot: string): LancamentoPendente | null {
  if (!snapshot || snapshot === "ENVIANDO") return null;
  try {
    const v: unknown = JSON.parse(snapshot);
    if (!objeto(v) || typeof v.chave !== "string" || typeof v.enviadoEm !== "number" || !objeto(v.corpo)) return null;
    const { tipo, valor, descricao } = v.corpo;
    if ((tipo !== "ENTRADA" && tipo !== "SAIDA") || typeof valor !== "number") return null;
    return { chave: v.chave, enviadoEm: v.enviadoEm, corpo: { tipo, valor, ...(typeof descricao === "string" ? { descricao } : {}) } };
  } catch {
    return null;
  }
}
export function assinarLancamento(aviso: () => void): () => void {
  const eventos = [EVENTO, "storage", "hmn:auth-change"];
  eventos.forEach((nome) => window.addEventListener(nome, aviso));
  return () => eventos.forEach((nome) => window.removeEventListener(nome, aviso));
}
const ehLancamento = (v: unknown): v is LancamentoRegistrado =>
  objeto(v) && typeof v.id === "string" && typeof v.tipo === "string" && (typeof v.valor === "string" || typeof v.valor === "number");

async function transmitir(slot: string, pendente: LancamentoPendente, primeiroEnvio: boolean): Promise<LancamentoRegistrado> {
  if (enviando.has(slot)) throw new Error("Lançamento em envio. Aguarde a confirmação.");
  enviando.add(slot);
  try {
    window.localStorage.setItem(slot, JSON.stringify({ ...pendente, enviadoEm: Date.now() }));
    publicar();
    const response = await api.post<ApiResponse<unknown>>("/financeiro", pendente.corpo, {
      headers: { "Idempotency-Key": pendente.chave },
    });
    const lancamento = response.data.data;
    if (response.data.success !== true || !ehLancamento(lancamento))
      throw new Error("A resposta não foi confirmada. Confira o resultado antes de registrar novamente.");
    window.localStorage.removeItem(slot);
    return lancamento;
  } catch (erro: unknown) {
    // A recusa de uma repetição não prova que o primeiro envio deixou de ser gravado.
    if (primeiroEnvio && recusaDefinitiva(erro)) window.localStorage.removeItem(slot);
    throw erro;
  } finally {
    enviando.delete(slot);
    publicar();
  }
}

export async function registrarLancamento(corpo: CorpoLancamento): Promise<LancamentoRegistrado> {
  const slot = lugar();
  if (window.localStorage.getItem(slot))
    throw new Error("Há um lançamento aguardando conferência. Confira o resultado antes de registrar outro.");
  return transmitir(slot, { chave: window.crypto.randomUUID(), corpo, enviadoEm: Date.now() }, true);
}

/** Somente leitura: pergunta ao servidor se o lançamento foi registrado. */
export async function conferirLancamento(): Promise<LancamentoRegistrado | null> {
  const slot = lugar();
  const pendente = lerLancamentoPendente(window.localStorage.getItem(slot) ?? "");
  if (!pendente) return null;
  const response = await api.get<ApiResponse<{ registrada: boolean; lancamento: unknown }>>(`/financeiro/lancamentos/${pendente.chave}`);
  const { registrada, lancamento } = response.data.data;
  if (!registrada) return null;
  if (!ehLancamento(lancamento)) throw new Error("A conferência não trouxe o lançamento. Tente novamente.");
  window.localStorage.removeItem(slot);
  publicar();
  return lancamento;
}

export async function reenviarLancamento(): Promise<LancamentoRegistrado> {
  const slot = lugar();
  const pendente = lerLancamentoPendente(window.localStorage.getItem(slot) ?? "");
  if (!pendente) throw new Error("Não há lançamento pendente neste aparelho.");
  return transmitir(slot, pendente, false);
}

/** Só depois de conferir no servidor e de passado o prazo em que o envio ainda poderia ser concluído. */
export async function descartarLancamento(): Promise<LancamentoRegistrado | null> {
  const slot = lugar();
  const pendente = lerLancamentoPendente(window.localStorage.getItem(slot) ?? "");
  if (!pendente) return null;
  if (Date.now() - pendente.enviadoEm < ESPERA_DESCARTE_LANCAMENTO_MS)
    throw new Error("O envio ainda pode ser concluído. Aguarde um minuto e meio desde o envio para descartar.");
  const registrado = await conferirLancamento();
  if (registrado) return registrado;
  window.localStorage.removeItem(slot);
  publicar();
  return null;
}
