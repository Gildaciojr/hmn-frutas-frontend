/** Acordo de saldo: tipos, leitura e comandos duráveis. */
import type { QueryClient } from "@tanstack/react-query";

import { api } from "@/core/http/api";
import {
  acknowledgeRejectedCreation,
  acknowledgeResolvedCreation,
  durableCreation,
  intentionSnapshot,
  resolvePendingCreation,
  type AgreementIntentionResource,
} from "@/shared/utils/durable-creation";
import { operationalMessage } from "@/shared/utils/operational-message";

export type TipoAcordo = "ENTRADA" | "SAIDA";

export interface TituloElegivel {
  id: string;
  revisao: number;
  updatedAt: string;
  valor: string;
  valorPago: string | null;
  valorRestante: string | null;
  vencimento: string | null;
  descricao: string | null;
  compra: { id: string; numeroFolha: string | null; dataCompra: string } | null;
  venda: {
    id: string;
    numeroPedido: string | null;
    numeroRomaneio: string | null;
    dataVenda: string | null;
  } | null;
}

export interface Acordo {
  id: string;
  tipo: TipoAcordo;
  contraparteId: string;
  contraparteNome: string;
  saldoOriginal: string;
  valorOriginal: string;
  pagamentosAnteriores: string;
  desconto: string;
  acrescimo: string;
  valorAcordado: string;
  motivo: string;
  estado: "ATIVO" | "REVERTIDO";
  operadorNome: string;
  revisao: number;
  createdAt: string;
  revertidoEm: string | null;
  motivoReversao: string | null;
  titulo: {
    id: string;
    valorPago: string | null;
    valorRestante: string | null;
    vencimento: string | null;
    pagamentos: {
      id: string;
      valor: string;
      formaPagamento: string | null;
      pagoEm: string;
    }[];
  } | null;
  titulos: {
    transacaoId: string;
    valorOriginal: string;
    pagoAnterior: string;
    saldoAnterior: string;
    transacao: TituloElegivel;
  }[];
}

export const centavos = (valor: string | number | null | undefined) =>
  Math.round(Number(valor ?? 0) * 100);

export const reais = (valor: string | number | null | undefined) =>
  Number(valor ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

export function nomeOperacao(titulo: TituloElegivel): string {
  if (titulo.compra)
    return `Compra ${titulo.compra.numeroFolha ? `folha ${titulo.compra.numeroFolha}` : titulo.compra.id.slice(0, 8)}`;
  if (titulo.venda)
    return `Venda ${titulo.venda.numeroPedido ?? titulo.venda.id.slice(0, 8)}`;
  return titulo.descricao ?? `Título ${titulo.id.slice(0, 8)}`;
}

/** Sugestão de arredondamento para negociar; nunca é aplicada sozinha. */
export function sugestaoArredondada(saldoEmCentavos: number): number | null {
  const sugestao = Math.floor(saldoEmCentavos / 1000) * 1000;
  return sugestao > 0 && sugestao !== saldoEmCentavos ? sugestao : null;
}

async function lista<T>(route: string): Promise<T[]> {
  const response = await api.get<{ data: T[] }>(route);
  return response.data.data;
}

export const listarAcordos = () => lista<Acordo>("/financeiro/acordos");

export const listarElegiveis = (tipo: TipoAcordo, contraparteId: string) =>
  lista<TituloElegivel>(
    `/financeiro/acordos/elegiveis?tipo=${tipo}&contraparteId=${encodeURIComponent(contraparteId)}`,
  );

/** Saldos, caixa, operações e relatórios mudam juntos: nada de cache antigo. */
export function atualizarTudo(queryClient: QueryClient) {
  return queryClient.invalidateQueries();
}

/**
 * Envia o comando com intenção persistida. Sem resposta confirmada a intenção
 * fica guardada e só pode ser conferida, nunca substituída por outra.
 */
export async function enviarComando(
  recurso: AgreementIntentionResource,
  payload: object,
): Promise<unknown> {
  let resultado: unknown;
  try {
    resultado = await durableCreation<{ id: string }>(recurso, payload);
  } catch (causa: unknown) {
    if (intentionSnapshot(recurso) === "REJEITADA")
      acknowledgeRejectedCreation(recurso);
    throw new Error(operationalMessage(causa));
  }
  acknowledgeResolvedCreation(recurso);
  return resultado;
}

export async function conferirPendencia(
  recurso: AgreementIntentionResource,
): Promise<string> {
  try {
    await resolvePendingCreation(recurso);
  } catch (causa: unknown) {
    if (intentionSnapshot(recurso) === "REJEITADA") {
      acknowledgeRejectedCreation(recurso);
      return `O envio anterior não foi realizado: ${operationalMessage(causa)}`;
    }
    throw new Error(operationalMessage(causa));
  }
  acknowledgeResolvedCreation(recurso);
  return "Envio anterior confirmado. Os saldos foram atualizados.";
}
