"use client";

import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, LoaderCircle, Search, SlidersHorizontal, Undo2, X } from "lucide-react";

import { getClientesHistoricos } from "@/modules/clientes/services/clientes.service";
import { getFornecedoresHistoricos } from "@/modules/fornecedores/services/fornecedores.service";
import { dataLocal } from "@/modules/estorno-pagamentos/estorno-pagamentos.service";
import { SmartSelect } from "@/shared/components/SmartSelect";
import { enumLabel } from "@/shared/utils/enum-label";
import { FORMAS_PAGAMENTO, formaPagamentoValida } from "@/shared/utils/formas-pagamento";
import { operationalMessage } from "@/shared/utils/operational-message";

import { BotaoComprovante } from "./BotaoComprovante";
import {
  FILTROS_CENTRAL,
  juntarPaginas,
  listarComprovantes,
  type DocumentoCentral,
  type FiltrosCentral,
  type QuitacaoCentral,
  type SituacaoCentral,
  type TipoCentral,
} from "./central.service";

const TIPOS: readonly (readonly [TipoCentral, string])[] = [
  ["TODOS", "Todos"],
  ["PAGAMENTOS", "Pagamentos"],
  ["RECEBIMENTOS", "Recebimentos"],
  ["ESTORNOS", "Estornos"],
];

const SITUACOES: Record<Exclude<SituacaoCentral, "VALIDO">, string> = {
  ESTORNADO: "Estornado",
  CANCELADO: "Cancelado",
  PARCIALMENTE_ESTORNADO: "Estorno parcial",
  PARCIALMENTE_CANCELADO: "Cancelamento parcial",
};

const ASPECTO = {
  PAGAMENTO: { rotulo: "Pagamento", Icone: ArrowUpRight, cor: "bg-sky-50 text-sky-800" },
  RECEBIMENTO: { rotulo: "Recebimento", Icone: ArrowDownLeft, cor: "bg-emerald-50 text-emerald-800" },
  ESTORNO: { rotulo: "Estorno", Icone: Undo2, cor: "bg-red-50 text-red-800" },
} as const;

const reais = (valor: string) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FUSO = "America/Sao_Paulo";
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "long", year: "numeric" });
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const dataCurta = (ymd: string) => ymd.split("-").reverse().join("/");

function quitacao(categoria: DocumentoCentral["categoria"], valor: QuitacaoCentral): string {
  const nome = categoria === "RECEBIMENTO" ? "Recebimento" : "Pagamento";
  if (valor === "QUITACAO") return "Quitação do saldo";
  return `${nome} ${valor === "PARCIAL" ? "parcial" : "integral"}`;
}

function Selo({ situacao }: { situacao: SituacaoCentral }) {
  if (situacao === "VALIDO") return null;
  const parcial = situacao.startsWith("PARCIALMENTE");
  return (
    <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${parcial ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-800"}`}>
      {SITUACOES[situacao]}
    </span>
  );
}

function Cartao({ item, aoFechar }: { item: DocumentoCentral; aoFechar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const { rotulo, Icone, cor } = ASPECTO[item.categoria];
  const grupo = item.lancamentos.length > 0;
  const anulado = item.categoria !== "ESTORNO" && (item.situacao === "ESTORNADO" || item.situacao === "CANCELADO");
  const tipo = grupo
    ? `${rotulo} agrupado · ${item.lancamentos.length} cargas`
    : item.categoria === "ESTORNO"
      ? `Estorno de ${item.original}`
      : item.quitacao
        ? quitacao(item.categoria, item.quitacao)
        : rotulo;
  const referencias = item.referencias.length > 2 ? `${item.referencias.slice(0, 2).join(", ")} e mais ${item.referencias.length - 2}` : item.referencias.join(", ");
  const descricao = `${item.numero}, ${item.contraparte.nome}`;

  return (
    <li className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 shadow-[var(--shadow-soft)] sm:p-4">
      <article aria-label={descricao} className="flex gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cor}`}>
          <Icone size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-x-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
              <p className="min-w-0 break-words text-[15px] font-semibold leading-snug">{item.contraparte.nome}</p>
              <p className={`shrink-0 text-base font-bold tabular-nums md:hidden ${anulado ? "text-slate-500 line-through" : ""}`}>{reais(item.valor)}</p>
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
              <span>{tipo}</span>
              <Selo situacao={item.situacao} />
            </p>
            <p className="mt-0.5 break-words text-[13px] text-[color:var(--muted)]">{referencias}</p>
            <p className="mt-0.5 text-xs text-[color:var(--muted)]">
              <span className="whitespace-nowrap font-medium tabular-nums">{item.numero}</span> · {hora(item.efetuadoEm)} · {enumLabel(item.formaPagamento)}
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 md:mt-0 md:flex-col md:items-end">
            <p className={`hidden text-lg font-bold tabular-nums md:block ${anulado ? "text-slate-500 line-through" : ""}`}>{reais(item.valor)}</p>
            <div className="flex flex-wrap gap-2 md:justify-end">
              <BotaoComprovante
                pagamentoId={item.pagamentoId}
                documento={item.documento}
                rotulo={grupo ? "Ver consolidado" : "Ver comprovante"}
                descricao={descricao}
                aoFechar={aoFechar}
              />
              {grupo && (
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() => setAberto((valor) => !valor)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-[13px] font-semibold"
                >
                  Por carga
                  <ChevronDown size={15} aria-hidden="true" className={aberto ? "rotate-180" : ""} />
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
      {grupo && aberto && (
        <ul aria-label={`Comprovantes por carga de ${item.numero}`} className="mt-3 divide-y divide-[color:var(--border-soft)] border-t border-[color:var(--border-soft)]">
          {item.lancamentos.map((lancamento) => (
            <li key={lancamento.pagamentoId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="break-words text-[13px] font-semibold">{lancamento.referencia}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[color:var(--muted)]">
                  <span className="whitespace-nowrap tabular-nums">{lancamento.numero}</span>
                  <span className={`font-semibold tabular-nums text-[color:var(--foreground)] ${lancamento.situacao === "VALIDO" ? "" : "line-through"}`}>{reais(lancamento.valor)}</span>
                  <Selo situacao={lancamento.situacao} />
                </p>
              </div>
              <BotaoComprovante pagamentoId={lancamento.pagamentoId} rotulo="Comprovante" descricao={`${lancamento.numero}, ${lancamento.referencia}`} aoFechar={aoFechar} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const campo = "min-h-11 w-full rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-base sm:text-sm";

function PainelFiltros({ filtros, mudar }: { filtros: FiltrosCentral; mudar: (parcial: Partial<FiltrosCentral>) => void }) {
  const clientes = useQuery({ queryKey: ["clientes", "historico"], queryFn: getClientesHistoricos, staleTime: 60_000, refetchOnWindowFocus: false });
  const fornecedores = useQuery({ queryKey: ["fornecedores", "historico"], queryFn: getFornecedoresHistoricos, staleTime: 60_000, refetchOnWindowFocus: false });
  const periodos = [
    ["Hoje", dataLocal(0)],
    ["7 dias", dataLocal(-6)],
    ["30 dias", dataLocal(-29)],
  ] as const;

  return (
    <div id="filtros-comprovantes" data-draft-ignore className="space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <SmartSelect
          label="Cliente"
          placeholder="Todos os clientes"
          options={(clientes.data ?? []).map((c) => ({ id: c.id, title: c.nome }))}
          selectedId={filtros.clienteId || undefined}
          onSelect={(clienteId) => mudar({ clienteId, fornecedorId: "" })}
          onClear={() => mudar({ clienteId: "" })}
          loading={clientes.isPending}
          error={clientes.isError}
          onRetry={() => void clientes.refetch()}
        />
        <SmartSelect
          label="Fornecedor"
          placeholder="Todos os fornecedores"
          options={(fornecedores.data ?? []).map((f) => ({ id: f.id, title: [f.nome, f.sobrenome].filter(Boolean).join(" ") }))}
          selectedId={filtros.fornecedorId || undefined}
          onSelect={(fornecedorId) => mudar({ fornecedorId, clienteId: "" })}
          onClear={() => mudar({ fornecedorId: "" })}
          loading={fornecedores.isPending}
          error={fornecedores.isError}
          onRetry={() => void fornecedores.refetch()}
        />
      </div>
      <fieldset>
        <legend className="mb-1 text-xs font-semibold">Período</legend>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {periodos.map(([rotulo, inicio]) => {
            const ativo = filtros.de === inicio && filtros.ate === dataLocal(0);
            return (
              <button
                key={rotulo}
                type="button"
                aria-pressed={ativo}
                onClick={() => mudar(ativo ? { de: "", ate: "" } : { de: inicio, ate: dataLocal(0) })}
                className={`min-h-11 rounded-full border px-4 text-[13px] font-semibold ${ativo ? "border-[color:var(--brand)] bg-[color:var(--brand)] text-white" : "border-[color:var(--border-strong)] bg-white"}`}
              >
                {rotulo}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0 text-xs font-semibold">
            De
            <input type="date" value={filtros.de} max={filtros.ate || undefined} onChange={(e) => mudar({ de: e.target.value })} className={campo} />
          </label>
          <label className="min-w-0 text-xs font-semibold">
            Até
            <input type="date" value={filtros.ate} min={filtros.de || undefined} onChange={(e) => mudar({ ate: e.target.value })} className={campo} />
          </label>
        </div>
      </fieldset>
      <label className="block text-xs font-semibold">
        Forma de pagamento
        <select value={filtros.forma} onChange={(e) => mudar({ forma: formaPagamentoValida(e.target.value) ? e.target.value : "" })} className={campo}>
          <option value="">Todas</option>
          {FORMAS_PAGAMENTO.map((forma) => (
            <option key={forma} value={forma}>
              {enumLabel(forma)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Todos os comprovantes em um só lugar. Só consulta: nada é registrado, alterado ou enviado daqui. */
export function CentralComprovantes() {
  const [filtros, setFiltros] = useState<FiltrosCentral>(FILTROS_CENTRAL);
  const [texto, setTexto] = useState("");
  const [painel, setPainel] = useState(false);
  const mudar = (parcial: Partial<FiltrosCentral>) => setFiltros((atual) => ({ ...atual, ...parcial }));

  useEffect(() => {
    const espera = window.setTimeout(() => setFiltros((atual) => (atual.busca === texto ? atual : { ...atual, busca: texto })), 350);
    return () => window.clearTimeout(espera);
  }, [texto]);

  const consulta = useInfiniteQuery({
    queryKey: ["comprovantes-central", filtros],
    queryFn: ({ pageParam }) => listarComprovantes(filtros, pageParam),
    initialPageParam: 1,
    getNextPageParam: (ultima) => (ultima.pagina * ultima.limite < ultima.total ? ultima.pagina + 1 : undefined),
    staleTime: 0,
    retry: 1,
  });
  const itens = juntarPaginas(consulta.data?.pages ?? []);
  const total = consulta.data?.pages.at(-1)?.total ?? 0;
  const atualizar = () => void consulta.refetch();

  const avancados = [filtros.clienteId, filtros.fornecedorId, filtros.de || filtros.ate, filtros.forma].filter(Boolean).length;
  const limpar = () => {
    setTexto("");
    setFiltros({ ...FILTROS_CENTRAL, tipo: filtros.tipo });
  };
  const resumo = [
    filtros.clienteId && "cliente selecionado",
    filtros.fornecedorId && "fornecedor selecionado",
    filtros.de && `de ${dataCurta(filtros.de)}`,
    filtros.ate && `até ${dataCurta(filtros.ate)}`,
    filtros.forma && enumLabel(filtros.forma),
  ].filter(Boolean);

  const porDia = new Map<string, DocumentoCentral[]>();
  for (const item of itens) porDia.set(dia(item.efetuadoEm), [...(porDia.get(dia(item.efetuadoEm)) ?? []), item]);

  return (
    <div className="mx-auto max-w-[1100px] space-y-3">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Comprovantes</h1>
        <p className="text-[13px] text-[color:var(--muted)]">Pagamentos, recebimentos e estornos registrados, do mais recente ao mais antigo.</p>
      </header>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" />
          <input
            type="search"
            value={texto}
            maxLength={80}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nome, número ou folha"
            aria-label="Buscar por nome, número do comprovante, folha, romaneio ou pedido"
            autoComplete="off"
            className={`${campo} pl-9`}
          />
        </div>
        <button
          type="button"
          aria-expanded={painel}
          aria-controls="filtros-comprovantes"
          onClick={() => setPainel((valor) => !valor)}
          className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${painel || avancados ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand)]" : "border-[color:var(--border-strong)] bg-white"}`}
        >
          <SlidersHorizontal size={16} aria-hidden="true" /> Filtros
          {avancados > 0 && <span className="rounded-full bg-[color:var(--brand)] px-1.5 text-[11px] text-white">{avancados}</span>}
        </button>
      </div>

      <div role="group" aria-label="Tipo de comprovante" className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1 min-[380px]:grid-cols-4">
        {TIPOS.map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={filtros.tipo === valor}
            onClick={() => mudar({ tipo: valor })}
            className={`min-h-11 min-w-0 rounded-lg px-0.5 text-xs font-semibold sm:text-[13px] ${filtros.tipo === valor ? "bg-white text-[color:var(--brand)] shadow-sm" : "text-[color:var(--muted)]"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {painel && <PainelFiltros filtros={filtros} mudar={mudar} />}

      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--muted)]">
        <p aria-live="polite">
          {consulta.data ? `${total} ${total === 1 ? "documento" : "documentos"}` : ""}
          {consulta.data && !painel && resumo.length > 0 ? ` · ${resumo.join(" · ")}` : ""}
        </p>
        {(avancados > 0 || filtros.busca) && (
          <button type="button" onClick={limpar} className="inline-flex min-h-11 items-center gap-1 font-semibold text-[color:var(--brand)]">
            <X size={14} aria-hidden="true" /> Limpar filtros
          </button>
        )}
      </div>

      {consulta.isPending && (
        <div role="status" className="space-y-2">
          <span className="sr-only">Carregando comprovantes…</span>
          {[0, 1, 2].map((linha) => (
            <div key={linha} aria-hidden="true" className="h-32 animate-pulse rounded-2xl bg-[color:var(--surface-200)] motion-reduce:animate-none" />
          ))}
        </div>
      )}
      {consulta.isError && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          Não foi possível carregar os comprovantes. {operationalMessageDaConsulta(consulta.error)}{" "}
          <button type="button" className="min-h-11 font-semibold underline" onClick={atualizar}>
            Tentar novamente
          </button>
        </p>
      )}
      {consulta.data && itens.length === 0 && (
        <p className="rounded-2xl border border-dashed border-[color:var(--border-strong)] bg-white p-6 text-center text-sm text-[color:var(--muted)]">
          {avancados || filtros.busca || filtros.tipo !== "TODOS" ? "Nenhum comprovante encontrado com estes filtros." : "Ainda não há pagamentos nem recebimentos registrados."}
        </p>
      )}

      {[...porDia].map(([data, linhas]) => (
        <section key={data} aria-label={data} className="space-y-2">
          <h2 className="pt-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">{data}</h2>
          <ul className="space-y-2">
            {linhas.map((item) => (
              <Cartao key={item.chave} item={item} aoFechar={atualizar} />
            ))}
          </ul>
        </section>
      ))}

      {consulta.hasNextPage && (
        <button
          type="button"
          disabled={consulta.isFetchingNextPage}
          onClick={() => void consulta.fetchNextPage()}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white text-sm font-semibold disabled:opacity-60"
        >
          {consulta.isFetchingNextPage && <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
          Carregar mais
        </button>
      )}
    </div>
  );
}

/** A consulta não grava nada: as mensagens sobre "registrar novamente" não se aplicam aqui. */
function operationalMessageDaConsulta(erro: unknown): string {
  const mensagem = operationalMessage(erro);
  return /registr/i.test(mensagem) ? "Verifique a conexão." : mensagem;
}
