export interface OperationalSnapshot {
  updatedAt: string;
  revisao?: number;
  transacoes?: { id: string; updatedAt?: string; revisao?: number; valorPago?: string | number | null }[];
}
export interface ExpectedVersion {
  operacaoUpdatedAt: string;
  operacaoRevisao: number;
  titulos: { id: string; updatedAt: string; revisao: number }[];
}
export function expectedVersion(snapshot: OperationalSnapshot): ExpectedVersion {
  if (!Number.isInteger(snapshot.revisao) || !snapshot.transacoes?.length ||
    snapshot.transacoes.some(title => !title.updatedAt || !Number.isInteger(title.revisao))) {
    throw new Error("Snapshot sem versão financeira. Reabra a operação na versão atual da aplicação.");
  }
  return {
    operacaoUpdatedAt: snapshot.updatedAt,
    operacaoRevisao: snapshot.revisao!,
    titulos: snapshot.transacoes.map(title => ({ id: title.id, updatedAt: title.updatedAt!, revisao: title.revisao! })),
  };
}
