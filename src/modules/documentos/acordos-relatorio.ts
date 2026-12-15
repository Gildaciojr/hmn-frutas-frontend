import { api } from "@/core/http/api";
import type { AcordoRelacionado } from "./cargas-report";
const LOTE = 6;
/** Lê os acordos citados pelos títulos, para o saldo não sumir do relatório. */
export async function acordosDe(
  operacoes: { transacoes?: { substituidaPorAcordoId?: string | null; acordoReferenciaId?: string | null }[] }[],
): Promise<AcordoRelacionado[]> {
  const ids = [
    ...new Set(
      operacoes.flatMap((o) =>
        (o.transacoes ?? []).flatMap((t) =>
          t.substituidaPorAcordoId || t.acordoReferenciaId ? [t.substituidaPorAcordoId || t.acordoReferenciaId || ""] : [],
        ),
      ),
    ),
  ];
  const acordos: AcordoRelacionado[] = [];
  for (let inicio = 0; inicio < ids.length; inicio += LOTE) {
    acordos.push(
      ...(await Promise.all(
        ids.slice(inicio, inicio + LOTE).map(async (id) => {
          const resposta = await api.get<{ data: AcordoRelacionado }>(
            `/financeiro/acordos/${id}`,
          );
          return resposta.data.data;
        }),
      )),
    );
  }
  return acordos;
}

