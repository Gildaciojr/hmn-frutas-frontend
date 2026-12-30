"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";

import { AppLayout } from "@/ui/layout/AppLayout";
import { SmartSelect } from "@/shared/components/SmartSelect";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { statusDoTitulo } from "@/shared/utils/enum-label";
import { reais } from "@/modules/acordos/acordos";
import { getClientesHistoricos } from "@/modules/clientes/services/clientes.service";
import { getFornecedoresHistoricos } from "@/modules/fornecedores/services/fornecedores.service";
import { AcoesPagamento } from "./PagamentoCargasModal";
import { useAdmin } from "@/modules/gestao/gestao-base";
import { SecaoCancelamento } from "@/modules/estorno-pagamentos/HistoricoPagamentos";

import { PagamentoPanel } from "./PagamentoPanel";
import {
  FILTROS_VAZIOS,
  filtrar,
  opcoesMotorista,
  opcoesParticipante,
  opcoesPlaca,
  paraOperacoes,
  type CadastroParticipante,
  type Filtros,
  type OperacaoView,
} from "./operacoes";
import {
  listarTitulosAbertos,
  listarTitulosDoParticipante,
  type ModoRegistro,
} from "./registro-pagamentos.service";

const formatarData = (valor: string) => (valor ? valor.split("-").reverse().join("/") : "");

export function RegistroPagamentosPage() {
  const [modo, setModo] = useState<ModoRegistro>("RECEBER");
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [quitadas, setQuitadas] = useState(false);
  const [sel, setSel] = useState<OperacaoView | null>(null);
  const selecionadoId = sel?.key ?? "";
  const [dirty, setDirty] = useState(false);
  const [acaoPendente, setAcaoPendente] = useState<(() => void) | null>(null);
  const receber = modo === "RECEBER";
  const admin = useAdmin();

  const abertos = useQuery({
    queryKey: ["registro-pagamentos", "abertos", modo],
    queryFn: () => listarTitulosAbertos(modo),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const quitadasQuery = useQuery({
    queryKey: ["registro-pagamentos", "quitadas", modo, filtros.participanteId],
    queryFn: () => listarTitulosDoParticipante(modo, filtros.participanteId),
    enabled: quitadas && filtros.participanteId !== "",
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  // Cadastro (inclui inativos): permite localizar quitadas de quem não tem saldo em aberto.
  const cadastro = useQuery({
    queryKey: receber ? ["clientes", "historico"] : ["fornecedores", "historico"],
    queryFn: (): Promise<CadastroParticipante[]> => (receber ? getClientesHistoricos() : getFornecedoresHistoricos()),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
  const operacoesAbertas = useMemo(() => paraOperacoes(abertos.data ?? [], modo), [abertos.data, modo]);
  const optParticipantes = useMemo(() => opcoesParticipante(operacoesAbertas, cadastro.data ?? []), [operacoesAbertas, cadastro.data]);
  const participante = optParticipantes.find((o) => o.id === filtros.participanteId);
  const operacoesQuitadas = useMemo(
    () =>
      quitadas && participante
        ? paraOperacoes(
            (quitadasQuery.data ?? []).filter((t) => t.tipo === (receber ? "ENTRADA" : "SAIDA") && t.statusFinanceiro === "PAGO"),
            modo,
            { id: participante.id, nome: participante.title },
          )
        : [],
    [quitadas, quitadasQuery.data, participante, modo, receber],
  );
  const base = quitadas ? operacoesQuitadas : operacoesAbertas;
  const resultados = useMemo(() => filtrar(base, { ...filtros, participanteId: quitadas ? "" : filtros.participanteId }), [base, filtros, quitadas]);
  // Mantém o painel (e o aviso de sucesso) mesmo quando o título quitado sai da lista de abertos.
  const selecionado: OperacaoView | undefined = sel
    ? ([...operacoesAbertas, ...operacoesQuitadas].find((o) => o.key === sel.key) ?? sel)
    : undefined;
  const optPlacas = useMemo(() => opcoesPlaca(operacoesAbertas), [operacoesAbertas]);
  const optMotoristas = useMemo(() => opcoesMotorista(operacoesAbertas), [operacoesAbertas]);
  const carregando = abertos.isPending || (quitadas && quitadasQuery.isFetching);
  const erro = abertos.isError || (quitadas && quitadasQuery.isError);

  /** Protege dados preenchidos: ações que descartam o formulário pedem confirmação inline. */
  const protegido = useCallback((acao: () => void) => {
    if (dirty) setAcaoPendente(() => acao);
    else acao();
  }, [dirty]);

  function trocarModo(novo: ModoRegistro) {
    if (novo === modo) return;
    protegido(() => {
      setModo(novo);
      setFiltros(FILTROS_VAZIOS);
      setQuitadas(false);
      setSel(null);
    });
  }
  const mudar = (parcial: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...parcial }));
  const ativos = Object.values(filtros).some(Boolean) || quitadas;

  return (
    <AppLayout>
      <div className="mx-auto max-w-[1100px] px-2 sm:px-0">
        <header className="mb-3">
          <h1 className="text-xl font-semibold tracking-tight">Registro de Pagamentos</h1>
          <p className="text-xs text-[color:var(--muted)]">Baixa de recebimentos e pagamentos sobre títulos existentes.</p>
        </header>

        <div role="group" aria-label="Tipo de registro" className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
          {([["RECEBER", "Receber de cliente"], ["PAGAR", "Pagar fornecedor"]] as const).map(([v, rotulo]) => (
            <button key={v} type="button" aria-pressed={modo === v} onClick={() => trocarModo(v)}
              className={`min-h-11 rounded-lg px-2 text-sm font-semibold transition-colors ${modo === v ? "bg-white text-[color:var(--brand)] shadow-sm" : "text-[color:var(--muted)]"}`}>
              {rotulo}
            </button>
          ))}
        </div>

        <div className="mb-3">
          <AcoesPagamento key={modo} modos={[modo]} rotulo={receber ? "Receber várias cargas" : "Pagar várias cargas"} />
        </div>

        {acaoPendente && (
          <div role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-semibold">Há dados preenchidos neste registro.</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="min-h-11 rounded-xl bg-amber-900 px-3 font-semibold text-white" onClick={() => { const a = acaoPendente; setAcaoPendente(null); setDirty(false); a(); }}>Descartar e continuar</button>
              <button type="button" className="min-h-11 rounded-xl border border-amber-300 bg-white px-3 font-semibold" onClick={() => setAcaoPendente(null)}>Manter</button>
            </div>
          </div>
        )}

        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div className={`min-w-0 space-y-3 ${selecionado ? "hidden lg:block" : ""}`}>
            <div className="space-y-2 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
              <SmartSelect label={receber ? "Cliente" : "Fornecedor"} placeholder={receber ? "Todos os clientes" : "Todos os fornecedores"}
                options={optParticipantes} selectedId={filtros.participanteId || undefined}
                onSelect={(id) => mudar({ participanteId: id })} onClear={() => { mudar({ participanteId: "" }); setQuitadas(false); }}
                loading={abertos.isPending} error={abertos.isError} onRetry={() => void abertos.refetch()}
                emptyText={receber ? "Nenhum cliente com título em aberto" : "Nenhum fornecedor com título em aberto"} />
              <div className="grid gap-2 min-[400px]:grid-cols-2">
                <SmartSelect label="Placa" placeholder="Todas as placas" options={optPlacas} selectedId={filtros.placa || undefined}
                  onSelect={(id) => mudar({ placa: id })} onClear={() => mudar({ placa: "" })} loading={abertos.isPending} error={abertos.isError} onRetry={() => void abertos.refetch()} emptyText="Nenhuma placa encontrada" />
                <SmartSelect label="Motorista" placeholder="Todos os motoristas" options={optMotoristas} selectedId={filtros.motorista || undefined}
                  onSelect={(id) => mudar({ motorista: id })} onClear={() => mudar({ motorista: "" })} loading={abertos.isPending} error={abertos.isError} onRetry={() => void abertos.refetch()} emptyText="Nenhum motorista encontrado" />
              </div>
              <label className="relative block">
                <span className="sr-only">Buscar por romaneio, pedido, folha ou nome</span>
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" />
                <input type="search" value={filtros.busca} onChange={(e) => mudar({ busca: e.target.value })} placeholder="Buscar romaneio, pedido, folha…" autoComplete="off"
                  className="h-11 w-full rounded-xl border border-[color:var(--border-strong)] bg-white pl-9 pr-3 text-base outline-none focus:ring-2 focus:ring-emerald-600 sm:text-sm" />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {filtros.participanteId ? (
                  <div role="group" aria-label="Situação" className="inline-flex rounded-lg bg-[color:var(--surface-200)] p-0.5 text-xs font-semibold">
                    {([[false, "Em aberto"], [true, "Quitadas"]] as const).map(([v, r]) => (
                      <button key={r} type="button" aria-pressed={quitadas === v} onClick={() => { setQuitadas(v); setSel(null); }}
                        className={`min-h-9 rounded-md px-3 ${quitadas === v ? "bg-white shadow-sm" : "text-[color:var(--muted)]"}`}>{r}</button>
                    ))}
                  </div>
                ) : <span className="text-xs text-[color:var(--muted)]">Selecione {receber ? "um cliente" : "um fornecedor"} para ver quitadas.</span>}
                {ativos && (
                  <button type="button" onClick={() => { setFiltros(FILTROS_VAZIOS); setQuitadas(false); }} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[color:var(--brand)]">
                    <X size={14} aria-hidden="true" /> Limpar filtros
                  </button>
                )}
              </div>
            </div>

            <div aria-live="polite" className="text-xs text-[color:var(--muted)]">
              {carregando ? "Carregando títulos…" : erro ? "" : `${resultados.length} ${resultados.length === 1 ? "título" : "títulos"}${quitadas ? " quitados" : " em aberto"}`}
            </div>
            {erro && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Não foi possível carregar os títulos. <button type="button" className="font-semibold underline" onClick={() => void abertos.refetch()}>Tentar novamente</button></p>
            )}
            {!carregando && !erro && resultados.length === 0 && (
              <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] bg-white p-4 text-center text-sm text-[color:var(--muted)]">Nenhum título encontrado para estes filtros.</p>
            )}
            <ul className="space-y-2" aria-label="Títulos encontrados">
              {resultados.map((o) => (
                <li key={o.key}>
                  <button type="button" aria-pressed={selecionadoId === o.key} onClick={() => protegido(() => setSel(o))}
                    className={`block min-h-14 w-full min-w-0 rounded-xl border bg-white p-3 text-left ${selecionadoId === o.key ? "border-[color:var(--brand)] ring-1 ring-[color:var(--brand)]" : "border-[color:var(--border-soft)]"}`}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words text-sm font-semibold leading-tight">{o.participante}</span>
                      <StatusBadge value={statusDoTitulo(o.titulo)} />
                    </span>
                    <span className="mt-0.5 block text-xs text-[color:var(--muted)]">
                      {o.kind === "VENDA" ? "Venda" : o.kind === "COMPRA" ? "Compra" : "Título"} · {o.identificador}
                      {o.tituloTotal > 1 ? ` · título ${o.tituloIndice}/${o.tituloTotal}` : ""}
                    </span>
                    <span className="mt-0.5 block text-xs text-[color:var(--muted)]">
                      {[o.placa.toUpperCase(), o.motorista, formatarData(o.data)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-1.5 flex items-end justify-between gap-2 text-xs tabular-nums">
                      <span className="text-[color:var(--muted)]">{reais(o.original)} · {receber ? "recebido" : "pago"} {reais(o.pago)}</span>
                      <span className="text-sm font-bold text-emerald-900">{reais(o.saldo)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {selecionado && (
            <div className="min-w-0 lg:sticky lg:top-20">
              <PagamentoPanel key={selecionado.key} operacao={selecionado} modo={modo} onDirtyChange={setDirty}
                onVoltar={() => protegido(() => setSel(null))} />
            </div>
          )}
        </div>

        {admin && (
          <div className="mt-4">
            <SecaoCancelamento
              key={modo}
              rotulo={receber ? "Recebimentos registrados: comprovantes e cancelamento" : "Pagamentos registrados: comprovantes e cancelamento"}
              tipo={receber ? "ENTRADA" : "SAIDA"}
            />
          </div>
        )}
      </div>
    </AppLayout>
  );
}
