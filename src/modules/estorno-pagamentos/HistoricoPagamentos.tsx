"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ban, ChevronLeft, ChevronRight, ReceiptText, Search, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/modules/gestao/gestao-base";
import { enumLabel } from "@/shared/utils/enum-label";
import { operationalMessage } from "@/shared/utils/operational-message";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { EstornoPagamentoModal } from "./EstornoPagamentoModal";
import {
  dataLocal,
  listarHistorico,
  type PagamentoHistorico,
  type SituacaoHistorico,
  type TipoPagamento,
} from "./estorno-pagamentos.service";

type Periodo = "HOJE" | "ONTEM" | "7D" | "30D" | "TODO" | "PERSONALIZADO";

const PERIODOS: readonly { id: Periodo; rotulo: string }[] = [
  { id: "HOJE", rotulo: "Hoje" },
  { id: "ONTEM", rotulo: "Ontem" },
  { id: "7D", rotulo: "Últimos 7 dias" },
  { id: "30D", rotulo: "Últimos 30 dias" },
  { id: "TODO", rotulo: "Todo o período" },
  { id: "PERSONALIZADO", rotulo: "Período" },
];

const reais = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

function intervalo(periodo: Periodo, de: string, ate: string): { de?: string; ate?: string } {
  if (periodo === "HOJE") return { de: dataLocal(0), ate: dataLocal(0) };
  if (periodo === "ONTEM") return { de: dataLocal(-1), ate: dataLocal(-1) };
  if (periodo === "7D") return { de: dataLocal(-6), ate: dataLocal(0) };
  if (periodo === "30D") return { de: dataLocal(-29), ate: dataLocal(0) };
  if (periodo === "PERSONALIZADO") return { de: de || undefined, ate: ate || undefined };
  return {};
}

interface Props {
  /** Tipo fixo (sem alternância). Sem tipo e sem alternância: pagamentos e recebimentos juntos. */
  tipo?: TipoPagamento;
  alternarTipo?: boolean;
  contraparteId?: string;
  compraId?: string;
  vendaId?: string;
  cargaId?: string;
  transacaoId?: string;
  /** Em outras telas: some para quem não é proprietário, em vez de explicar a restrição. */
  compacto?: boolean;
  /** Sem busca, período e situação (listas curtas, por título ou carga). */
  semFiltros?: boolean;
  titulo?: string;
  /** Chamado ao fechar a confirmação de um cancelamento (para telas que mostram saldos próprios). */
  aoFechar?: () => void;
}

function Linha({
  pagamento,
  selecionado,
  bloqueadoPorSelecao,
  onAlternar,
  onCancelar,
}: {
  pagamento: PagamentoHistorico;
  selecionado: boolean;
  bloqueadoPorSelecao: boolean;
  onAlternar: () => void;
  onCancelar: () => void;
}) {
  const estornado = pagamento.estorno !== null;
  const recebimento = pagamento.tipo === "ENTRADA";
  const podeCancelar = !estornado && !pagamento.impedimento;
  return (
    <li className={`rounded-xl border p-3 ${estornado ? "border-slate-200 bg-slate-50" : "border-[color:var(--border-soft)] bg-white"}`}>
      <div className="flex items-start gap-3">
        {podeCancelar && (
          <input
            type="checkbox"
            checked={selecionado}
            disabled={bloqueadoPorSelecao}
            onChange={onAlternar}
            aria-label={`Selecionar ${recebimento ? "recebimento" : "pagamento"} de ${reais(pagamento.valor)} de ${pagamento.titulo.documento}`}
            className="mt-1 h-5 w-5 shrink-0 accent-[color:var(--brand)]"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className={`text-[15px] font-semibold tabular-nums ${estornado ? "text-slate-500 line-through" : ""}`}>
              {reais(pagamento.valor)} <span className="text-xs font-normal text-[color:var(--muted)]">· {enumLabel(pagamento.formaPagamento)}</span>
            </p>
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${estornado ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
              {estornado ? "Estornado" : "Ativo"}
            </span>
          </div>
          <p className="mt-1 break-words text-[13px]">
            {pagamento.titulo.documento}
            {pagamento.titulo.placa ? ` · ${pagamento.titulo.placa}` : ""}
            {pagamento.contraparte ? ` · ${pagamento.contraparte.nome}` : ""}
          </p>
          <p className="mt-0.5 text-xs text-[color:var(--muted)]">
            {dataHora(pagamento.pagoEm)}
            {pagamento.operador ? ` · por ${pagamento.operador}` : ""} · saldo da carga {reais(pagamento.titulo.valorRestante)}
          </p>
          {pagamento.estorno && (
            <p className="mt-1 break-words text-xs text-red-800">
              Cancelado em {dataHora(pagamento.estorno.em)} por {pagamento.estorno.operador}
              {pagamento.estorno.motivo ? `: ${pagamento.estorno.motivo}` : ""}
            </p>
          )}
          {!estornado && pagamento.impedimento && <p className="mt-1 break-words text-xs text-amber-800">{pagamento.impedimento}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {pagamento.contraparte && <BotaoComprovante pagamentoId={pagamento.id} descricao={`${reais(pagamento.valor)} de ${pagamento.titulo.documento}`} />}
            {pagamento.estorno && <BotaoComprovante pagamentoId={pagamento.id} documento="ESTORNO" rotulo="Estorno" descricao={`${reais(pagamento.valor)} de ${pagamento.titulo.documento}`} />}
          {podeCancelar && (
            <button
              type="button"
              onClick={onCancelar}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-800 hover:bg-red-50"
              aria-label={`Cancelar ${recebimento ? "recebimento" : "pagamento"} de ${reais(pagamento.valor)} de ${pagamento.titulo.documento}`}
            >
              <Ban size={15} aria-hidden="true" /> {recebimento ? "Cancelar recebimento" : "Cancelar pagamento"}
            </button>
          )}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Histórico de pagamentos e recebimentos com cancelamento: único componente usado em todos os pontos de entrada. */
export function HistoricoPagamentos(props: Props) {
  const admin = useAdmin();
  const { compacto = false, semFiltros = false } = props;
  const [tipoEscolhido, setTipoEscolhido] = useState<TipoPagamento>("SAIDA");
  const tipo = props.tipo ?? (props.alternarTipo ? tipoEscolhido : undefined);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("TODO");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [situacao, setSituacao] = useState<SituacaoHistorico>("TODOS");
  const [pagina, setPagina] = useState(1);
  const [selecao, setSelecao] = useState<string[]>([]);
  const [alvo, setAlvo] = useState<{ ids: string[]; tipo: TipoPagamento } | null>(null);

  useEffect(() => {
    const espera = window.setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 350);
    return () => window.clearTimeout(espera);
  }, [busca]);

  const faixa = intervalo(periodo, de, ate);
  const consulta = {
    tipo,
    contraparteId: props.contraparteId,
    compraId: props.compraId,
    vendaId: props.vendaId,
    cargaId: props.cargaId,
    transacaoId: props.transacaoId,
    busca: buscaAplicada,
    ...faixa,
    situacao,
    pagina,
    limite: compacto ? 20 : 30,
  };
  const dados = useQuery({
    queryKey: ["pagamentos-historico", consulta],
    queryFn: () => listarHistorico(consulta),
    enabled: admin,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const itens = useMemo(() => dados.data?.itens ?? [], [dados.data]);
  const grupos = useMemo(() => {
    const mapa = new Map<string, PagamentoHistorico[]>();
    for (const item of itens) {
      const chave = item.operacaoId ?? `avulso:${item.id}`;
      mapa.set(chave, [...(mapa.get(chave) ?? []), item]);
    }
    return [...mapa.entries()];
  }, [itens]);

  if (!admin)
    return compacto ? null : (
      <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
        <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        Somente o proprietário pode cancelar pagamentos e recebimentos.
      </p>
    );

  // Itens que deixaram de ser elegíveis (já cancelados) saem da seleção sem efeito colateral.
  const selecionados = itens.filter((item) => selecao.includes(item.id) && !item.estorno && !item.impedimento);
  const primeiroSelecionado = selecionados[0];
  const incompativel = (item: PagamentoHistorico) =>
    primeiroSelecionado !== undefined && item.tipo !== primeiroSelecionado.tipo;
  const alternar = (id: string) => setSelecao((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));
  const totalSelecionado = selecionados.reduce((soma, item) => soma + item.valor, 0);
  const totalPaginas = dados.data ? Math.max(1, Math.ceil(dados.data.total / dados.data.limite)) : 1;
  const recebimentos = tipo === "ENTRADA";
  const campo = "min-h-11 w-full rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-sm";

  return (
    <section aria-label={props.titulo ?? "Histórico de pagamentos"} className="space-y-3">
      {props.titulo && <h3 className="text-[15px] font-semibold">{props.titulo}</h3>}
      {props.alternarTipo && !props.tipo && (
        <div role="group" aria-label="Tipo de lançamento" className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
          {([["SAIDA", "Pagamentos a fornecedores"], ["ENTRADA", "Recebimentos de clientes"]] as const).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={tipoEscolhido === valor}
              onClick={() => {
                setTipoEscolhido(valor);
                setSelecao([]);
                setPagina(1);
              }}
              className={`min-h-11 rounded-lg px-2 text-sm font-semibold ${tipoEscolhido === valor ? "bg-white shadow-sm" : "text-[color:var(--muted)]"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}
      {!semFiltros && (
        <>
      <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" aria-hidden="true" />
          <input
            type="search"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar por nome, carga, folha, pedido ou placa"
            aria-label="Buscar no histórico de pagamentos"
            className={`${campo} pl-9`}
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Período">
          {PERIODOS.map((opcao) => (
            <button
              key={opcao.id}
              type="button"
              aria-pressed={periodo === opcao.id}
              onClick={() => {
                setPeriodo(opcao.id);
                setPagina(1);
              }}
              className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${periodo === opcao.id ? "border-[color:var(--brand)] bg-[color:var(--brand)] text-white" : "border-[color:var(--border-strong)] bg-white"}`}
            >
              {opcao.rotulo}
            </button>
          ))}
        </div>
        {periodo === "PERSONALIZADO" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold">
              De
              <input type="date" value={de} max={ate || undefined} onChange={(evento) => { setDe(evento.target.value); setPagina(1); }} className={campo} />
            </label>
            <label className="text-xs font-semibold">
              Até
              <input type="date" value={ate} min={de || undefined} onChange={(evento) => { setAte(evento.target.value); setPagina(1); }} className={campo} />
            </label>
          </div>
        )}
        <label className="block text-xs font-semibold">
          Situação
          <select value={situacao} onChange={(evento) => { setSituacao(evento.target.value as SituacaoHistorico); setPagina(1); }} className={campo}>
            <option value="TODOS">Todos</option>
            <option value="ATIVOS">Ativos</option>
            <option value="ESTORNADOS">Estornados</option>
          </select>
        </label>

        </>
      )}
      {dados.data && (
        <p className="text-[13px] text-[color:var(--muted)]" aria-live="polite">
          {dados.data.total} lançamento(s) · {recebimentos ? "recebido" : "pago"} válido <strong className="tabular-nums text-[color:var(--foreground)]">{reais(dados.data.resumo.totalAtivo)}</strong> · estornado <strong className="tabular-nums text-[color:var(--foreground)]">{reais(dados.data.resumo.totalEstornado)}</strong>
        </p>
      )}
      {dados.isPending && <p role="status" className="text-sm text-[color:var(--muted)]">Carregando histórico…</p>}
      {dados.isError && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {operationalMessage(dados.error)}{" "}
          <button type="button" className="min-h-11 underline" onClick={() => void dados.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {dados.data && itens.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">Nenhum lançamento encontrado com estes filtros.</p>}

      <ul className="space-y-3">
        {grupos.map(([chave, linhas]) => {
          const ativos = linhas.filter((item) => !item.estorno && !item.impedimento);
          const completo = linhas.length > 1 && !chave.startsWith("avulso:");
          const total = linhas.reduce((soma, item) => soma + item.valor, 0);
          return (
            <Fragment key={chave}>
              {completo && (
                <li className="rounded-xl bg-emerald-50/60 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <p className="text-[13px] font-semibold">
                      Operação de {dataHora(linhas[0].pagoEm)} · {linhas.length} cargas · {reais(total)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                    <BotaoComprovante pagamentoId={linhas[0].id} documento="OPERACAO" rotulo="Comprovante da operação" />
                    {ativos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAlvo({ ids: ativos.map((item) => item.id), tipo: linhas[0].tipo })}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-sm font-semibold text-red-800"
                      >
                        <Ban size={15} aria-hidden="true" /> {linhas[0].tipo === "ENTRADA" ? "Cancelar recebimento completo" : "Cancelar pagamento completo"}
                      </button>
                    )}
                    </div>
                  </div>
                  <ul className="mt-2 space-y-2">
                    {linhas.map((item) => (
                      <Linha key={item.id} pagamento={item} selecionado={selecionados.some((escolhido) => escolhido.id === item.id)} bloqueadoPorSelecao={incompativel(item)} onAlternar={() => alternar(item.id)} onCancelar={() => setAlvo({ ids: [item.id], tipo: item.tipo })} />
                    ))}
                  </ul>
                </li>
              )}
              {!completo &&
                linhas.map((item) => (
                  <Linha key={item.id} pagamento={item} selecionado={selecionados.some((escolhido) => escolhido.id === item.id)} bloqueadoPorSelecao={incompativel(item)} onAlternar={() => alternar(item.id)} onCancelar={() => setAlvo({ ids: [item.id], tipo: item.tipo })} />
                ))}
            </Fragment>
          );
        })}
      </ul>

      {dados.data && dados.data.total > dados.data.limite && (
        <nav aria-label="Páginas do histórico" className="flex items-center justify-between gap-2">
          <button type="button" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[color:var(--border-strong)] px-3 text-sm font-semibold disabled:opacity-40">
            <ChevronLeft size={16} aria-hidden="true" /> Anterior
          </button>
          <span className="text-xs text-[color:var(--muted)]">Página {pagina} de {totalPaginas}</span>
          <button type="button" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[color:var(--border-strong)] px-3 text-sm font-semibold disabled:opacity-40">
            Próxima <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}

      {selecionados.length > 0 && (
        <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-semibold">
            {selecionados.length} selecionado(s) · {reais(totalSelecionado)}
          </p>
          <div className="flex gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-[color:var(--border-strong)] px-3 text-sm font-semibold" onClick={() => setSelecao([])}>
              Limpar
            </button>
            <button type="button" className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-semibold text-white" onClick={() => setAlvo({ ids: selecionados.map((item) => item.id), tipo: selecionados[0].tipo })}>
              Cancelar selecionados
            </button>
          </div>
        </div>
      )}
      {alvo && (
        <EstornoPagamentoModal
          ids={alvo.ids}
          tipo={alvo.tipo}
          onClose={() => {
            setAlvo(null);
            setSelecao([]);
            props.aoFechar?.();
          }}
        />
      )}
    </section>
  );
}

/** Seção recolhível para telas de detalhe: só o proprietário a vê e a consulta só roda quando aberta. */
export function SecaoCancelamento({ rotulo, defaultAberta = false, ...filtros }: Props & { rotulo: string; defaultAberta?: boolean }) {
  const admin = useAdmin();
  const [aberta, setAberta] = useState(defaultAberta);
  if (!admin) return null;
  return (
    <div className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
      <button type="button" aria-expanded={aberta} onClick={() => setAberta((v) => !v)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-semibold">
        <span className="inline-flex items-center gap-2">
          <ReceiptText size={16} className="shrink-0 text-emerald-700" aria-hidden="true" /> {rotulo}
        </span>
        <span aria-hidden="true" className="text-xs text-[color:var(--muted)]">{aberta ? "Ocultar" : "Mostrar"}</span>
      </button>
      {aberta && (
        <div className="mt-2">
          <HistoricoPagamentos {...filtros} compacto />
        </div>
      )}
    </div>
  );
}
