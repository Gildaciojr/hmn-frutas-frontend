import { sumCanonicalDecimals } from "@/shared/utils/decimal-preview";
import { montarSerie, PERIODOS, type Lancamento, type Periodo } from "@/shared/charts/series";

/** Pesos em miligramas inteiros para somar sem acumular erro de ponto flutuante. */
export const toMg = (kg: number | string) => Math.round(Number(kg) * 1_000_000);
export const fromMg = (mg: number) => mg / 1_000_000;

export interface HistoricoEstoque {
  compras: { id: string; dataCompra: string; kgBruto: number | string; valorTotal: string | number; numeroFolha: string | null; status?: string; fornecedorId?: string | null }[];
  vendas: { id: string; dataVenda: string; pesoBruto: number | string; valorTotal: string | number; compraOrigemId: string | null; numeroPedido: string | null; clienteNomeSnapshot?: string | null; cliente?: { nome: string } | null }[];
  perdas: { id: string; dataOperacional: string; pesoBruto: number | string; estado: string; compraOrigemId: string | null; revertidaEm?: string | null }[];
}

export type TipoMovimento = "COMPRA" | "VENDA_VINCULADA" | "VENDA_AVULSA" | "PERDA" | "PERDA_REVERTIDA";

export interface Movimento {
  id: string;
  tipo: TipoMovimento;
  data: string;
  /** Efeito no estoque físico: entrada positiva, saída negativa, reversão zero. */
  efeitoMg: number;
  pesoMg: number;
  pesoExatoKg: string;
  descricao: string;
  compraId: string | null;
}

const dia = (value: string) => value.slice(0, 10);

/** Mesmo critério do saldo do servidor: compras - vendas não canceladas - perdas efetivas. */
export function movimentos(data: HistoricoEstoque): Movimento[] {
  const lista: Movimento[] = [
    ...data.compras.map((c): Movimento => ({ id: c.id, tipo: "COMPRA", data: dia(c.dataCompra), efeitoMg: toMg(c.kgBruto), pesoMg: toMg(c.kgBruto), pesoExatoKg: String(c.kgBruto), descricao: `Compra ${c.numeroFolha ?? ""}`.trim(), compraId: c.id })),
    ...data.vendas.map((v): Movimento => ({ id: v.id, tipo: v.compraOrigemId ? "VENDA_VINCULADA" : "VENDA_AVULSA", data: dia(v.dataVenda), efeitoMg: -toMg(v.pesoBruto), pesoMg: toMg(v.pesoBruto), pesoExatoKg: String(v.pesoBruto), descricao: `Venda ${v.numeroPedido ?? ""} · ${v.cliente?.nome ?? v.clienteNomeSnapshot ?? "sem cliente"}`, compraId: v.compraOrigemId })),
    ...data.perdas.map((p): Movimento => ({ id: p.id, tipo: p.estado === "EFETIVA" ? "PERDA" : "PERDA_REVERTIDA", data: dia(p.dataOperacional), efeitoMg: p.estado === "EFETIVA" ? -toMg(p.pesoBruto) : 0, pesoMg: toMg(p.pesoBruto), pesoExatoKg: String(p.pesoBruto), descricao: p.estado === "EFETIVA" ? "Perda física" : "Perda revertida (sem efeito)", compraId: p.compraOrigemId })),
  ];
  return lista.sort((a, b) => (a.data === b.data ? a.id.localeCompare(b.id) : b.data.localeCompare(a.data)));
}

export function totaisEstoque(lista: readonly Movimento[]) {
  const soma = (tipo: TipoMovimento) => lista.reduce((total, item) => total + (item.tipo === tipo ? item.pesoMg : 0), 0);
  return {
    compras: soma("COMPRA"),
    vendasVinculadas: soma("VENDA_VINCULADA"),
    vendasAvulsas: soma("VENDA_AVULSA"),
    perdas: soma("PERDA"),
    revertidas: soma("PERDA_REVERTIDA"),
    saldo: lista.reduce((total, item) => total + item.efeitoMg, 0),
  };
}

export interface PontoSerie {
  chave: string;
  rotulo: string;
  titulo: string;
  valores: number[];
}

/** Saldo físico ao fim de cada faixa do período (inclui tudo o que veio antes). */
export function evolucaoEstoque(lista: readonly Movimento[], periodo: Periodo, hoje?: string): PontoSerie[] {
  const lancamentos: Lancamento[] = lista.map((item) => ({ data: item.data, serie: 0, valor: item.efeitoMg }));
  const { pontos, inicio, fim } = montarSerie(lancamentos, periodo, 1, hoje);
  // Lançamentos com data futura não entram na curva até hoje.
  let saldo = lista.reduce((total, item) => total + (item.data < inicio && item.data <= fim ? item.efeitoMg : 0), 0);
  return pontos.map((ponto) => {
    saldo += ponto.valores[0];
    return { ...ponto, valores: [fromMg(saldo)] };
  });
}

export function totalNoPeriodo(lancamentos: readonly Lancamento[], periodo: Periodo, series = 1, hoje?: string) {
  return montarSerie(lancamentos, periodo, series, hoje).totais;
}

export function categorias(despesas: readonly { atividade: string; valor: string | number; data: string }[], periodo: Periodo, hoje?: string) {
  const { inicio, fim } = montarSerie([], periodo, 1, hoje);
  const soma = new Map<string, number>();
  for (const item of despesas) {
    const data = dia(item.data);
    if (data < inicio || data > fim) continue;
    const nome = item.atividade.trim() || "Atividade não informada";
    soma.set(nome, (soma.get(nome) ?? 0) + Math.round(Number(item.valor) * 100));
  }
  return [...soma].map(([nome, centavos]) => ({ nome, valor: centavos / 100 })).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome));
}

export { PERIODOS, type Periodo };

/** Totais físicos dos registros atuais, sem arredondamento em miligramas. */
export function totaisEstoqueExatos(data: HistoricoEstoque){const compras=sumCanonicalDecimals(data.compras.map(c=>c.kgBruto)),vinculadas=sumCanonicalDecimals(data.vendas.filter(v=>v.compraOrigemId).map(v=>v.pesoBruto)),avulsas=sumCanonicalDecimals(data.vendas.filter(v=>!v.compraOrigemId).map(v=>v.pesoBruto)),perdas=sumCanonicalDecimals(data.perdas.filter(p=>p.estado==="EFETIVA").map(p=>p.pesoBruto)),revertidas=sumCanonicalDecimals(data.perdas.filter(p=>p.estado!=="EFETIVA").map(p=>p.pesoBruto));const negative=(v:string)=>v.startsWith("-")?v.slice(1):"-"+v;return{compras,vendasVinculadas:vinculadas,vendasAvulsas:avulsas,perdas,revertidas,saldo:sumCanonicalDecimals([compras,negative(vinculadas),negative(avulsas),negative(perdas)])};}
