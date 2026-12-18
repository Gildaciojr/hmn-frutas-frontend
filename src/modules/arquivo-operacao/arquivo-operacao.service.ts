import { api } from "@/core/http/api";

export type VisaoOperacao = "ATIVAS" | "CANCELADAS" | "ARQUIVADAS" | "TODAS";

export const OPCOES_VISAO: ReadonlyArray<{ valor: VisaoOperacao; rotulo: string }> = [
  { valor: "ATIVAS", rotulo: "Ativas" },
  { valor: "CANCELADAS", rotulo: "Canceladas" },
  { valor: "ARQUIVADAS", rotulo: "Arquivadas" },
  { valor: "TODAS", rotulo: "Todas" },
];

export function rotuloVisao(visao: VisaoOperacao | undefined): string {
  return OPCOES_VISAO.find((o) => o.valor === visao)?.rotulo ?? "";
}

export interface ResultadoArquivo {
  id: string;
  tipo: "COMPRA" | "VENDA";
  arquivada: boolean;
  em: string;
}

/** Arquivar só esconde da lista operacional; restaurar só devolve a visibilidade. Nada financeiro ou de estoque muda. */
export async function alterarArquivo(
  rota: "compras" | "vendas",
  id: string,
  acao: "arquivar" | "restaurar-visibilidade",
  motivo: string,
  chave: string,
): Promise<ResultadoArquivo> {
  const resposta = await api.patch<{ data: ResultadoArquivo }>(
    `/gestao/${rota}/${id}/${acao}`,
    motivo.trim() ? { motivo: motivo.trim() } : {},
    { headers: { "Idempotency-Key": chave } },
  );
  return resposta.data.data;
}
