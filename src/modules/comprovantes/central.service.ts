import { api } from "@/core/http/api";
import type { FormaPagamento } from "@/shared/utils/formas-pagamento";
import type { DocumentoComprovante, SituacaoComprovante } from "./comprovantes.service";

export type TipoCentral = "TODOS" | "PAGAMENTOS" | "RECEBIMENTOS" | "ESTORNOS";
export type SituacaoCentral = SituacaoComprovante | "PARCIALMENTE_ESTORNADO" | "PARCIALMENTE_CANCELADO";
export type QuitacaoCentral = "INTEGRAL" | "PARCIAL" | "QUITACAO";

export interface LancamentoCentral {
  pagamentoId: string;
  numero: string;
  referencia: string;
  valor: string;
  quitacao: QuitacaoCentral;
  situacao: SituacaoComprovante;
}

export interface DocumentoCentral {
  chave: string;
  categoria: "PAGAMENTO" | "RECEBIMENTO" | "ESTORNO";
  documento: DocumentoComprovante;
  pagamentoId: string;
  numero: string;
  contraparte: { tipo: "CLIENTE" | "FORNECEDOR"; nome: string };
  valor: string;
  efetuadoEm: string;
  formaPagamento: string;
  referencias: string[];
  situacao: SituacaoCentral;
  quitacao: QuitacaoCentral | null;
  original: string | null;
  lancamentos: LancamentoCentral[];
}

export interface PaginaCentral {
  pagina: number;
  limite: number;
  total: number;
  itens: DocumentoCentral[];
}

export interface FiltrosCentral {
  tipo: TipoCentral;
  busca: string;
  clienteId: string;
  fornecedorId: string;
  forma: FormaPagamento | "";
  de: string;
  ate: string;
}

export const FILTROS_CENTRAL: FiltrosCentral = { tipo: "TODOS", busca: "", clienteId: "", fornecedorId: "", forma: "", de: "", ate: "" };

/** Somente os filtros preenchidos vão para o servidor. */
export function parametrosDaCentral(filtros: FiltrosCentral, pagina: number): Record<string, string | number> {
  const preenchidos = Object.entries({ ...filtros, busca: filtros.busca.trim(), tipo: filtros.tipo === "TODOS" ? "" : filtros.tipo }).filter(([, valor]) => valor !== "");
  return { ...Object.fromEntries(preenchidos), pagina };
}

export async function listarComprovantes(filtros: FiltrosCentral, pagina: number): Promise<PaginaCentral> {
  const resposta = await api.get<{ data: PaginaCentral }>("/financeiro/comprovantes", { params: parametrosDaCentral(filtros, pagina) });
  return resposta.data.data;
}

/** Um lançamento novo entre duas páginas desloca a lista; o mesmo documento nunca aparece duas vezes. */
export function juntarPaginas(paginas: readonly PaginaCentral[]): DocumentoCentral[] {
  const vistos = new Map<string, DocumentoCentral>();
  for (const pagina of paginas) for (const item of pagina.itens) if (!vistos.has(item.chave)) vistos.set(item.chave, item);
  return [...vistos.values()];
}
