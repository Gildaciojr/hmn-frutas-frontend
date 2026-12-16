"use client";

import ui from "@/ui/operational/operational.module.css";
import { useModuleNavigation } from "@/ui/layout/AppNavigation";
import Link from "next/link";
import { ScrollTabs } from "@/shared/components/ScrollTabs";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  RefreshCw,
  Boxes,
  Users,
  Truck,
  Wallet,
  Handshake,
} from "lucide-react";
import { api } from "@/core/http/api";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { getCargas } from "@/modules/cargas/cargas.service";
import { getDespesasOperacionais } from "@/modules/despesas-operacionais/services/despesas-operacionais.service";
import { getFluxoFinanceiro } from "@/modules/vendas/services/financeiro.service";
import { PeriodPicker, TrendChart } from "@/shared/charts/TrendChart";
import {
  civilDoInstante,
  montarSerie,
  type Lancamento,
} from "@/shared/charts/series";
import { formatWeightBR } from "@/shared/utils/decimal-input";
import { EstoqueDetalhe, type FiltroMovimento } from "./EstoqueDetalhe";
import {
  categorias,
  fromMg,
  PERIODOS,
  toMg,
  type Periodo,
} from "./painel-data";
import { useHistoricoEstoque } from "./useHistoricoEstoque";

const kg = (value: number | string) => `${formatWeightBR(value)} kg`;
const brl = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Math.round(value * 100) / 100,
  );
const inteiro = (value: number) => Math.round(value).toLocaleString("pt-BR");

interface TituloAberto {
  valorRestante: number;
  vencido: boolean;
}

function useTitulos(tipo: "receber" | "pagar", enabled: boolean) {
  return useQuery({
    queryKey: ["painel", tipo],
    enabled,
    queryFn: async () =>
      (await api.get<{ data: TituloAberto[] }>(`/financeiro/${tipo}`)).data
        .data,
  });
}

function Indicador({
  label,
  value,
  hint,
  href,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  onClick?: () => void;
}) {
  const corpo = (
    <>
      <span className="flex items-center justify-between gap-1 text-[11px] font-medium uppercase tracking-wide text-[color:var(--muted)]">
        {label}
        <ChevronRight
          size={14}
          aria-hidden="true"
          className="shrink-0 opacity-50 transition group-hover:translate-x-0.5"
        />
      </span>
      <span className="mt-1 block break-words text-[17px] font-semibold tabular text-[color:var(--foreground)] sm:text-[19px]">
        {value}
      </span>
      {hint && (
        <span className="block text-[11px] text-[color:var(--muted)]">
          {hint}
        </span>
      )}
    </>
  );
  const classe =
    "group block min-h-[76px] w-full rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 text-left shadow-[var(--shadow-soft)] transition hover:border-[color:var(--brand)]";
  return href ? (
    <Link href={href} className={classe} data-indicador={label}>
      {corpo}
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClick}
      className={classe}
      data-indicador={label}
    >
      {corpo}
    </button>
  );
}

function Cartao({
  id,
  ativo,
  titulo,
  nota,
  children,
}: {
  id: string;
  ativo: string;
  titulo: string;
  nota: string;
  children: ReactNode;
}) {
  return (
    <article
      data-grafico={id}
      className={`${ativo === id ? "" : "hidden lg:block"} min-w-0 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 shadow-[var(--shadow-soft)] sm:p-4`}
    >
      <h3 className="text-[14px] font-semibold">{titulo}</h3>
      <p className="mb-2 text-[11px] text-[color:var(--muted)]">{nota}</p>
      {children}
    </article>
  );
}

const GRAFICOS = [
  ["peso", "Comprado x vendido"],
  ["cargas", "Cargas"],
  ["perdas", "Perdas"],
  ["caixa", "Caixa"],
  ["despesas", "Despesas"],
  ["comercial", "Comercialização"],
] as const;

/** Visão geral: estoque atual e saldos acumulados (nenhum dado depende de período). */
export function VisaoGeral() {
  return <Painel parte="visao" />;
}

/** Indicadores e atividade: indicadores e gráficos sujeitos ao período escolhido. */
export function IndicadoresAtividade() {
  return <Painel parte="indicadores" />;
}

function Painel({ parte }: { parte: "visao" | "indicadores" }) {
  const visao = parte === "visao";
  const { navigate, dialog } = useModuleNavigation();
  const token = useAuthStore((state) => state.token);
  const enabled = !!token;
  const [periodo, setPeriodo] = useState<Periodo>("30d");
  const [grafico, setGrafico] = useState<string>("peso");
  const [estoque, setEstoque] = useState<FiltroMovimento | null>(null);
  const { historico, resumo } = useHistoricoEstoque(true, visao);
  const cargas = useQuery({
    queryKey: ["painel", "total-cargas"],
    enabled: enabled && !visao,
    queryFn: () => getCargas({ page: 1, pageSize: 1 }),
  });
  const disponiveis = useQuery({
    queryKey: ["painel", "cargas-disponiveis"],
    enabled: enabled && !visao,
    queryFn: () =>
      getCargas({ page: 1, pageSize: 1, disponibilidadeEfetiva: "DISPONIVEL" }),
  });
  const receber = useTitulos("receber", enabled && visao);
  const pagar = useTitulos("pagar", enabled && visao);
  const fluxo = useQuery({
    queryKey: ["financeiro-fluxo"],
    enabled: enabled && !visao,
    queryFn: getFluxoFinanceiro,
  });
  const despesas = useQuery({
    queryKey: ["painel", "despesas"],
    enabled: enabled && !visao,
    queryFn: getDespesasOperacionais,
  });
  const consultas = visao
    ? [resumo, receber, pagar]
    : [historico, cargas, disponiveis, fluxo, despesas];

  const dados = useMemo(() => {
    const h = historico.data;
    const data = (value: string) => value.slice(0, 10);
    const pesos: Lancamento[] = h
      ? [
          ...h.compras
            .filter((c) => c.status !== "CANCELADA")
            .map((c) => ({
              data: data(c.dataCompra),
              serie: 0,
              valor: toMg(c.kgBruto),
            })),
          ...h.vendas.map((v) => ({
            data: data(v.dataVenda),
            serie: 1,
            valor: toMg(v.pesoBruto),
          })),
        ]
      : [];
    const valores: Lancamento[] = h
      ? [
          ...h.compras
            .filter((c) => c.status !== "CANCELADA")
            .map((c) => ({
              data: data(c.dataCompra),
              serie: 0,
              valor: Math.round(Number(c.valorTotal) * 100),
            })),
          ...h.vendas.map((v) => ({
            data: data(v.dataVenda),
            serie: 1,
            valor: Math.round(Number(v.valorTotal) * 100),
          })),
        ]
      : [];
    return {
      pesos,
      valores,
      cargas: h
        ? h.compras
            .filter((c) => c.status !== "CANCELADA")
            .map((c) => ({ data: data(c.dataCompra), serie: 0, valor: 1 }))
        : [],
      perdas: h
        ? h.perdas
            .filter((p) => p.estado === "EFETIVA")
            .map((p) => ({
              data: data(p.dataOperacional),
              serie: 0,
              valor: toMg(p.pesoBruto),
            }))
        : [],
    };
  }, [historico.data]);
  const caixa: Lancamento[] = (fluxo.data ?? []).map((e) => ({
    data: civilDoInstante(e.pagoEm),
    serie: e.tipo === "ENTRADA" ? 0 : 1,
    valor: Math.round(Number(e.valor) * 100),
  }));
  const gastos: Lancamento[] = (despesas.data ?? []).map((d) => ({
    data: String(d.data).slice(0, 10),
    serie: 0,
    valor: Math.round(Number(d.valor) * 100),
  }));

  const serie = (
    lancamentos: Lancamento[],
    series: number,
    escala: (value: number) => number,
  ) => {
    const result = montarSerie(lancamentos, periodo, series);
    return {
      pontos: result.pontos.map((p) => ({
        ...p,
        valores: p.valores.map(escala),
      })),
      totais: result.totais.map(escala),
    };
  };
  const pesos = serie(dados.pesos, 2, fromMg);
  const valores = serie(dados.valores, 2, (v) => v / 100);
  const dinheiro = serie(caixa, 2, (v) => v / 100);
  const qtd = serie(dados.cargas, 1, (v) => v);
  const perdas = serie(dados.perdas, 1, fromMg);
  const despesa = serie(gastos, 1, (v) => v / 100);
  const porCategoria = categorias(
    (despesas.data ?? []).map((d) => ({
      atividade: d.atividade,
      valor: d.valor,
      data: String(d.data),
    })),
    periodo,
  );
  const maiorCategoria = Math.max(1, ...porCategoria.map((c) => c.valor));

  const aberto = (titulos?: TituloAberto[]) => {
    if (!titulos)
      return {
        value: "…",
        hint: undefined as string | undefined,
        quantidade: null as number | null,
        vencidos: null as number | null,
      };
    const vencidos = titulos.filter((t) => t.vencido).length;
    return {
      quantidade: titulos.length,
      vencidos,
      value: brl(
        titulos.reduce((s, t) => s + Math.round(t.valorRestante * 100), 0) /
          100,
      ),
      hint: `${titulos.length} em aberto${vencidos ? ` · ${vencidos} vencidos` : ""}`,
    };
  };
  const pronto = (ok: boolean, value: string) => (ok ? value : "…");
  const aPagar = aberto(pagar.data),
    aReceber = aberto(receber.data);
  const nomePeriodo = PERIODOS.find((p) => p.id === periodo)?.label ?? "";

  return (
    <section
      data-draft-ignore
      aria-label={visao ? "Visão geral" : "Indicadores e atividade"}
      className={`${ui.panel} space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[20px] font-semibold">
          {visao ? "Visão geral" : "Indicadores e atividade"}
        </h1>
        <div className="flex items-center gap-2">
          {!visao && (
            <>
              <div className="hidden sm:block">
                <PeriodPicker
                  value={periodo}
                  options={PERIODOS}
                  onChange={setPeriodo}
                />
              </div>
              <select
                aria-label="Período do painel"
                className={`${ui.panelPeriod} sm:hidden`}
                value={periodo}
                onChange={(event) => {
                  const selected = PERIODOS.find(
                    (item) => item.id === event.target.value,
                  );
                  if (selected) setPeriodo(selected.id);
                }}
              >
                {PERIODOS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </>
          )}
          <button
            type="button"
            aria-label="Atualizar painel"
            onClick={() => consultas.forEach((q) => void q.refetch())}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[color:var(--border-soft)] bg-white"
          >
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={
                consultas.some((q) => q.isFetching)
                  ? "animate-spin motion-reduce:animate-none"
                  : ""
              }
            />
          </button>
        </div>
      </div>
      {consultas.some((q) => q.isError) && (
        <p
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900"
        >
          Parte dos indicadores não pôde ser consultada. Os valores com “…” não
          são zero. Use o botão de atualizar.
        </p>
      )}
      {visao ? (
        <>
          <div className={ui.primary}>
            <button
              type="button"
              data-indicador="Estoque físico"
              onClick={() => setEstoque("")}
              className={ui.stock}
            >
              <small>Estoque físico disponível · atual</small>
              <strong>
                {pronto(
                  !!resumo.data,
                  kg(resumo.data?.estoqueDisponivelExatoKg ?? 0),
                )}
              </strong>
              <small>Ver movimentações →</small>
            </button>
            <div
              className={ui.balances}
              aria-label="Saldos acumulados, independentes do período"
            >
              <Link data-indicador="A pagar" href="/financeiro">
                <small>A pagar · acumulado</small>
                <b>{aPagar.value}</b>
                <small>{aPagar.hint}</small>
              </Link>
              <Link data-indicador="A receber" href="/financeiro">
                <small>A receber · acumulado</small>
                <b>{aReceber.value}</b>
                <small>{aReceber.hint}</small>
              </Link>
            </div>
          </div>
          <div className={ui.metricGrid} aria-label="Títulos em aberto">
            <Indicador
              label="Títulos em aberto"
              value={
                aPagar.quantidade === null || aReceber.quantidade === null
                  ? "…"
                  : inteiro(aPagar.quantidade + aReceber.quantidade)
              }
              hint="a pagar e a receber · acumulado"
              href="/financeiro"
            />
            <Indicador
              label="Títulos vencidos"
              value={
                aPagar.vencidos === null || aReceber.vencidos === null
                  ? "…"
                  : inteiro(aPagar.vencidos + aReceber.vencidos)
              }
              hint="a pagar e a receber · acumulado"
              href="/financeiro"
            />
          </div>
          <div className={ui.quick} aria-label="Atalhos">
            <Link href="/cargas">
              <Truck size={19} aria-hidden="true" />
              Cargas
            </Link>
            <button type="button" onClick={() => navigate("CLIENTES")}>
              <Users size={19} aria-hidden="true" />
              Clientes
            </button>
            <button type="button" onClick={() => navigate("FORNECEDORES")}>
              <Handshake size={19} aria-hidden="true" />
              Fornecedores
            </button>
            <button type="button" onClick={() => setEstoque("")}>
              <Boxes size={19} aria-hidden="true" />
              Estoque
            </button>
            <Link href="/financeiro">
              <Wallet size={19} aria-hidden="true" />
              Financeiro
            </Link>
          </div>
        </>
      ) : (
        <>
          <div className={ui.metricGrid} aria-label={`Indicadores · ${nomePeriodo}`}>
          <Indicador
            label="Cargas"
            value={pronto(
              !!cargas.data,
              inteiro(cargas.data?.pagination.total ?? 0),
            )}
            hint={
              disponiveis.data
                ? `${inteiro(disponiveis.data.pagination.total)} com saldo`
                : undefined
            }
            href="/cargas"
          />
          <Indicador
            label="Compras"
            value={pronto(!!historico.data, brl(valores.totais[0]))}
            hint={`${kg(pesos.totais[0])} · ${nomePeriodo}`}
            onClick={() => setEstoque("COMPRA")}
          />
          <Indicador
            label="Vendas"
            value={pronto(!!historico.data, brl(valores.totais[1]))}
            hint={`${kg(pesos.totais[1])} · ${nomePeriodo}`}
            onClick={() => setEstoque("VENDAS")}
          />
          <Indicador
            label="Recebido"
            value={pronto(!!fluxo.data, brl(dinheiro.totais[0]))}
            hint={nomePeriodo}
            href="/financeiro"
          />
          <Indicador
            label="Pago"
            value={pronto(!!fluxo.data, brl(dinheiro.totais[1]))}
            hint={nomePeriodo}
            href="/financeiro"
          />
          <Indicador
            label="Perdas"
            value={pronto(!!historico.data, kg(perdas.totais[0]))}
            hint={nomePeriodo}
            onClick={() => setEstoque("PERDA")}
          />
          <Indicador
            label="Despesas"
            value={pronto(!!despesas.data, brl(despesa.totais[0]))}
            hint={nomePeriodo}
            onClick={() => {
              setGrafico("despesas");
              document
                .querySelector('[data-grafico="despesas"]')
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
          />
          </div>
      <ScrollTabs
        label="Escolher gráfico"
        activeKey={grafico}
        className="lg:hidden"
      >
        {GRAFICOS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={grafico === id}
            onClick={() => setGrafico(id)}
            className={`min-h-11 shrink-0 rounded-full border px-3 text-[12px] font-semibold ${grafico === id ? "border-[color:var(--brand)] bg-emerald-50 text-[color:var(--brand)]" : "border-[color:var(--border-soft)] bg-white"}`}
          >
            {label}
          </button>
        ))}
      </ScrollTabs>
      <div className="grid gap-3 lg:grid-cols-2">
        <Cartao
          id="peso"
          ativo={grafico}
          titulo="Peso comprado e vendido"
          nota="Peso bruto pela data da operação."
        >
          <TrendChart
            label="Peso comprado e vendido"
            points={historico.data ? pesos.pontos : []}
            series={[
              { nome: "Comprado", cor: "#047857" },
              { nome: "Vendido", cor: "#e11d48" },
            ]}
            format={kg}
          />
        </Cartao>
        <Cartao
          id="cargas"
          ativo={grafico}
          titulo="Quantidade de cargas"
          nota={`${inteiro(qtd.totais[0])} cargas compradas no período.`}
        >
          <TrendChart
            area
            label="Quantidade de cargas"
            points={historico.data ? qtd.pontos : []}
            series={[{ nome: "Cargas", cor: "#334155" }]}
            format={(v) => `${inteiro(v)} ${v === 1 ? "carga" : "cargas"}`}
          />
        </Cartao>
        <Cartao
          id="perdas"
          ativo={grafico}
          titulo="Perdas físicas"
          nota="Somente perdas efetivas; reversões não contam."
        >
          <TrendChart
            area
            label="Perdas físicas"
            points={historico.data ? perdas.pontos : []}
            series={[{ nome: "Perdas", cor: "#b45309" }]}
            format={kg}
          />
        </Cartao>
        <Cartao
          id="caixa"
          ativo={grafico}
          titulo="Recebimentos e pagamentos"
          nota="Pagamentos realizados. Não é lucro."
        >
          <TrendChart
            label="Recebimentos e pagamentos"
            points={fluxo.data ? dinheiro.pontos : []}
            series={[
              { nome: "Recebido", cor: "#047857" },
              { nome: "Pago", cor: "#e11d48" },
            ]}
            format={brl}
          />
        </Cartao>
        <Cartao
          id="despesas"
          ativo={grafico}
          titulo="Despesas por atividade"
          nota={`Agrupadas pelo campo atividade existente · ${nomePeriodo}.`}
        >
          {porCategoria.length === 0 ? (
            <p className="py-6 text-center text-sm text-[color:var(--muted)]">
              {despesas.data ? "Nenhuma despesa no período." : "Consultando…"}
            </p>
          ) : (
            <ul className="space-y-2">
              {porCategoria.map((item) => (
                <li key={item.nome}>
                  <div className="flex justify-between gap-2 text-[13px]">
                    <span className="min-w-0 truncate">{item.nome}</span>
                    <strong className="shrink-0 tabular">
                      {brl(item.valor)}
                    </strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[color:var(--surface-200)]">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-[width] duration-300"
                      style={{
                        width: `${(item.valor / maiorCategoria) * 100}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao
          id="comercial"
          ativo={grafico}
          titulo="Comercialização"
          nota="Valor das compras e das vendas. A diferença não é margem nem lucro."
        >
          <TrendChart
            label="Valor comprado e vendido"
            points={historico.data ? valores.pontos : []}
            series={[
              { nome: "Compras", cor: "#334155" },
              { nome: "Vendas", cor: "#047857" },
            ]}
            format={brl}
          />
        </Cartao>
      </div>
        </>
      )}
      {dialog}
      {estoque !== null && (
        <EstoqueDetalhe
          initialType={estoque}
          onClose={() => setEstoque(null)}
        />
      )}
    </section>
  );
}
