import { civilDoInstante } from "@/shared/charts/series";
import { parseMoneyInput } from "@/shared/utils/money-input";
import { centavos } from "@/modules/acordos/acordos";
import type { OperacaoView } from "./operacoes";
import type { CorpoPagamento } from "./pagamento-cargas.service";
import type { FormaPagamento } from "./registro-pagamentos.service";

export type ModoValor = "QUITAR" | "PARCIAL";
export type PeriodoFiltro = "TODAS" | "HOJE" | "7" | "30" | "PERIODO";

export interface CargaSelecionada {
  operacao: OperacaoView;
  /** Texto digitado no pagamento parcial; cada carga tem o seu valor. */
  valorTxt: string;
}

export interface ItemCalculado {
  operacao: OperacaoView;
  saldo: number;
  valor: number;
  restante: number;
  erro: string;
}

/** Cada carga é calculada sozinha, em centavos inteiros: não existe rateio de um valor total. */
export function calcularSelecao(selecao: readonly CargaSelecionada[], modo: ModoValor) {
  const itens = selecao.map(({ operacao, valorTxt }): ItemCalculado => {
    const saldo = centavos(operacao.titulo.valorRestante);
    if (modo === "QUITAR") return { operacao, saldo, valor: saldo, restante: 0, erro: "" };
    const valor = valorTxt ? Math.round(parseMoneyInput(valorTxt) * 100) : 0;
    const erro = !valorTxt
      ? "Informe quanto pagar nesta carga."
      : !Number.isFinite(valor)
        ? "Valor inválido."
        : valor <= 0
          ? "Informe um valor maior que zero."
          : valor > saldo
            ? "Valor acima do saldo desta carga."
            : "";
    const aceito = erro ? 0 : valor;
    return { operacao, saldo, valor: aceito, restante: saldo - aceito, erro };
  });
  return {
    itens,
    total: itens.reduce((soma, item) => soma + item.valor, 0),
    valida: itens.length > 0 && itens.every((item) => !item.erro && item.valor > 0),
  };
}

export function montarCorpo(
  tipo: CorpoPagamento["tipo"],
  contraparteId: string,
  itens: readonly ItemCalculado[],
  dados: { forma: FormaPagamento; pagoEm: Date; observacoes: string },
): CorpoPagamento {
  return {
    tipo,
    contraparteId,
    itens: itens.map(({ operacao, valor }) => ({
      transacaoId: operacao.titulo.id,
      revisao: operacao.titulo.revisao ?? 0,
      updatedAt: operacao.titulo.updatedAt,
      valor: valor / 100,
    })),
    formaPagamento: dados.forma,
    pagoEm: dados.pagoEm.toISOString(),
    ...(dados.observacoes.trim() ? { observacoes: dados.observacoes.trim() } : {}),
    confirmacao: true,
  };
}

export function intervaloDoPeriodo(periodo: PeriodoFiltro, inicio: string, fim: string, agora = new Date()): { inicio?: string; fim?: string } {
  if (periodo === "TODAS") return {};
  if (periodo === "PERIODO") return { ...(inicio ? { inicio } : {}), ...(fim ? { fim } : {}) };
  const hoje = civilDoInstante(agora.toISOString());
  if (periodo === "HOJE") return { inicio: hoje, fim: hoje };
  const primeiro = new Date(`${hoje}T00:00:00Z`);
  primeiro.setUTCDate(primeiro.getUTCDate() - (Number(periodo) - 1));
  return { inicio: primeiro.toISOString().slice(0, 10), fim: hoje };
}

/** Saldo, versão ou vínculo mudou desde que a carga foi selecionada. */
export function cargaMudou(antes: OperacaoView, agora: OperacaoView): boolean {
  return (
    centavos(antes.titulo.valorRestante) !== centavos(agora.titulo.valorRestante) ||
    antes.titulo.revisao !== agora.titulo.revisao ||
    antes.titulo.updatedAt !== agora.titulo.updatedAt ||
    antes.bloqueio !== agora.bloqueio
  );
}
