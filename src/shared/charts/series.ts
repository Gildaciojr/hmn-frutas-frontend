import { getBusinessTodayYmd } from "@/shared/utils/report-period";

/** Agrupamento por período civil; soma somente os registros recebidos. */
export type Periodo = "30d" | "3m" | "6m";

export const PERIODOS: readonly { id: Periodo; label: string; dias: number; passo: "dia" | "semana" | "mes" }[] = [
  { id: "30d", label: "30 dias", dias: 30, passo: "dia" },
  { id: "3m", label: "3 meses", dias: 91, passo: "semana" },
  { id: "6m", label: "6 meses", dias: 182, passo: "mes" },
];

export interface Lancamento {
  data: string; // YYYY-MM-DD civil
  serie: number;
  valor: number;
}

export interface Ponto {
  chave: string;
  rotulo: string;
  titulo: string;
  valores: number[];
}

const DIA = 86_400_000;
const toTime = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const toYmd = (time: number) => new Date(time).toISOString().slice(0, 10);
const br = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/** Data civil de um instante no fuso da operação. */
export function civilDoInstante(instante: string): string {
  const date = new Date(instante);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function montarSerie(lancamentos: readonly Lancamento[], periodo: Periodo, series: number, hoje = getBusinessTodayYmd()) {
  const config = PERIODOS.find((item) => item.id === periodo) ?? PERIODOS[0];
  const fim = toTime(hoje);
  const inicio = fim - (config.dias - 1) * DIA;
  const anteriorInicio = inicio - config.dias * DIA;

  const pontos: Ponto[] = [];
  const indice = new Map<string, Ponto>();
  const chaveDe = (ymd: string) =>
    config.passo === "mes" ? ymd.slice(0, 7) : config.passo === "semana" ? toYmd(inicio + Math.floor((toTime(ymd) - inicio) / (7 * DIA)) * 7 * DIA) : ymd;

  for (let time = inicio; time <= fim; time += DIA) {
    const ymd = toYmd(time);
    const chave = chaveDe(ymd);
    if (indice.has(chave)) continue;
    const ponto: Ponto = {
      chave,
      rotulo: config.passo === "mes" ? `${ymd.slice(5, 7)}/${ymd.slice(2, 4)}` : br(chave),
      titulo: config.passo === "mes" ? `Mês ${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : config.passo === "semana" ? `Semana de ${br(chave)}` : br(ymd),
      valores: Array.from({ length: series }, () => 0),
    };
    indice.set(chave, ponto);
    pontos.push(ponto);
  }

  const totais = Array.from({ length: series }, () => 0);
  const anteriores = Array.from({ length: series }, () => 0);
  for (const item of lancamentos) {
    if (!item.data || !Number.isFinite(item.valor)) continue;
    const time = toTime(item.data);
    if (time >= inicio && time <= fim) {
      const ponto = indice.get(chaveDe(item.data));
      if (ponto) ponto.valores[item.serie] += item.valor;
      totais[item.serie] += item.valor;
    } else if (time >= anteriorInicio && time < inicio) {
      anteriores[item.serie] += item.valor;
    }
  }
  return { pontos, totais, anteriores, inicio: toYmd(inicio), fim: hoje };
}
