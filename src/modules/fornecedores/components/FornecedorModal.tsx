"use client";
import { useModalFocus } from "@/shared/hooks/useModalFocus";

import { CadastroAcoes, FiltroSituacaoCadastro, type SituacaoCadastro } from "@/modules/gestao/GestaoRegistro";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { operationalMessage } from "@/shared/utils/operational-message";

import { createPortal } from "react-dom";

import {
  Boxes,
  Building2,
  ClipboardList,
  MapPin,
  MapPinned,
  Pencil,
  Phone,
  Plus,
  Scale,
  ShoppingCart,
  Truck,
  User,
  X,
  type LucideIcon,
} from "lucide-react";

import {
  useFazendasFornecedor,
  useFornecedorResumo,
  useFornecedores,
} from "../hooks/useFornecedores";

import { FazendaForm } from "./FazendaForm";
import { FornecedorForm } from "./FornecedorForm";
import { FornecedorHistorico } from "./FornecedorHistorico";

import type {
  FazendaFornecedor,
  Fornecedor,
} from "../services/fornecedores.service";

////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////

interface Props {
  open: boolean;

  fornecedor: Fornecedor | null;

  onClose: () => void;

  /** Abre direto no formulário de edição. */
  iniciarEditando?: boolean;
}

type Tab = "dados" | "fazendas" | "resumo" | "historico";

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedorModal({ open, fornecedor: fornecedorOriginal, onClose, iniciarEditando = false }: Props) {
  ////////////////////////////////////////////////////////////
  // STATE
  ////////////////////////////////////////////////////////////

  const dialogRef = useModalFocus(open, onClose);
  const [tab, setTab] = useState<Tab>("dados");

  const [editingFornecedor, setEditingFornecedor] = useState(iniciarEditando);

  const [creatingFazenda, setCreatingFazenda] = useState(false);
  const [editingFazenda, setEditingFazenda] = useState<FazendaFornecedor | null>(null);
  const [fazendaError, setFazendaError] = useState<string | null>(null);
  const [fazendaNotice, setFazendaNotice] = useState<string | null>(null);
  const savingFazenda = useRef(false);
  const queryClient = useQueryClient();

  ////////////////////////////////////////////////////////////
  // QUERIES
  ////////////////////////////////////////////////////////////

  const fornecedorId = fornecedorOriginal?.id;

  const resumoQuery = useFornecedorResumo(fornecedorId);

  const fazendasQuery = useFazendasFornecedor(fornecedorId, true);
  const [situacaoFazenda,setSituacaoFazenda]=useState<SituacaoCadastro>('ATIVOS');

  ////////////////////////////////////////////////////////////
  // MUTATIONS
  ////////////////////////////////////////////////////////////

  const { fornecedores, updateFornecedor, updating } = useFornecedores(true);
  const fornecedor=fornecedores.find(f=>f.id===fornecedorId)??fornecedorOriginal;

  useEffect(() => {
    if (!open || !fornecedor) {
      return;
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, fornecedor]);

  ////////////////////////////////////////////////////////////
  // GUARD
  ////////////////////////////////////////////////////////////

  if (!open || !fornecedor || typeof document === "undefined") {
    return null;
  }

////////////////////////////////////////////////////////////
// HANDLERS
////////////////////////////////////////////////////////////

function handleClose() {
  if (savingFazenda.current) return;
  setTab("dados");

  setEditingFornecedor(false);

  setCreatingFazenda(false);
  setEditingFazenda(null);
  setFazendaError(null);
  setFazendaNotice(null);

  onClose();
}

async function handleUpdateFornecedor(data: {
  nome: string;

  sobrenome?: string;

  telefone?: string;

  estado?: string;

  observacoes?: string;
}) {
  if (!fornecedor?.id) {
    return;
  }

  try {
    await updateFornecedor({
      id: fornecedor.id,
      payload: {
        nome: data.nome,

        sobrenome: data.sobrenome,

        telefone: data.telefone,

        estado: data.estado,

        observacoes: data.observacoes,
      },
    });

    await resumoQuery.refetch();

    setEditingFornecedor(false);
  } catch (error) {
    console.error("Erro ao atualizar fornecedor:", error);
  }
}

async function handleCreateFazenda(data: {
  nome: string;

  cidade?: string;

  estado?: string;

  observacoes?: string;
}) {
  if (!fornecedorId) {
    return;
  }

  await fazendasQuery.createFazenda({
    fornecedorId,
    payload: data,
  });

  setCreatingFazenda(false);

  await fazendasQuery.refetch();
}

async function handleUpdateFazenda(data: { nome: string; cidade?: string; estado?: string; observacoes?: string }) {
  if (!editingFazenda || savingFazenda.current) return;
  savingFazenda.current = true;
  setFazendaError(null);
  setFazendaNotice(null);
  try {
    await fazendasQuery.updateFazenda({ id: editingFazenda.id, payload: data });
    await queryClient.invalidateQueries();
    setEditingFazenda(null);
    setFazendaNotice("Fazenda atualizada.");
  } catch (error: unknown) {
    setFazendaError(operationalMessage(error));
  } finally {
    savingFazenda.current = false;
  }
}

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fornecedor-modal-titulo"
        tabIndex={-1}
        className="flex h-[100dvh] w-full max-w-[960px] flex-col overflow-hidden bg-white outline-none sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-[color:var(--border-soft)] sm:shadow-xl"
      >
        {/* HEADER */}
        <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5 sm:pt-2.5">
          <div className="min-w-0">
            <h2 id="fornecedor-modal-titulo" className="break-words text-[18px] font-semibold leading-tight [overflow-wrap:anywhere]">
              {fornecedor.nome} {fornecedor.sobrenome}
            </h2>
            <span className={`mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium ${fornecedor.ativo === false ? "text-[color:var(--muted)]" : "text-emerald-800"}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${fornecedor.ativo === false ? "bg-slate-400" : "bg-emerald-500"}`} />
              {fornecedor.ativo === false ? "Excluído" : "Ativo"}
            </span>
          </div>
          <button
            type="button"
            aria-label="Fechar fornecedor"
            onClick={handleClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border-soft)] text-[color:var(--muted)] hover:bg-[color:var(--surface-100)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {/* TABS */}
        <div
          role="tablist"
          aria-label="Áreas do fornecedor"
          onKeyDown={event=>{if(!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return; const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));const index=tabs.indexOf(event.target as HTMLButtonElement); const next=event.key === "Home" ? 0 : event.key === "End" ? tabs.length-1 : (index+(event.key === "ArrowRight" ? 1 : -1)+tabs.length)%tabs.length;event.preventDefault();tabs[next]?.focus();tabs[next]?.click();}}
          className="mx-4 mb-2 flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-[color:var(--surface-200)] p-1 sm:mx-5"
        >
          <TabButton active={tab === "dados"} icon={<User size={15} aria-hidden="true" />} label="Dados" onClick={() => setTab("dados")} />
          <TabButton active={tab === "fazendas"} icon={<MapPinned size={15} aria-hidden="true" />} label="Fazendas" onClick={() => setTab("fazendas")} />
          <TabButton active={tab === "resumo"} icon={<Building2 size={15} aria-hidden="true" />} label="Resumo" onClick={() => setTab("resumo")} />
          <TabButton active={tab === "historico"} icon={<ClipboardList size={15} aria-hidden="true" />} label="Histórico" onClick={() => setTab("historico")} />
        </div>

        {/* CONTENT */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[color:var(--border-soft)] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5">
            {tab === "dados" && (
              <div className="space-y-3">
                {!editingFornecedor ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingFornecedor(true)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 text-[13px] font-semibold text-white hover:opacity-95"
                      >
                        <Pencil size={15} aria-hidden="true" />
                        Editar
                      </button>
                      <CadastroAcoes tipo="FORNECEDOR" id={fornecedor.id} nome={[fornecedor.nome,fornecedor.sobrenome].filter(Boolean).join(' ')} ativo={fornecedor.ativo} onApagado={onClose}/>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl border border-[color:var(--border-soft)] p-3">
                      <Info icon={User} label="Nome" value={fornecedor.nome} />
                      <Info icon={User} label="Sobrenome" value={fornecedor.sobrenome} />
                      <Info icon={Phone} label="Telefone" value={fornecedor.telefone} />
                      <Info icon={MapPin} label="UF" value={fornecedor.estado} />
                      <Info label="Observações" value={fornecedor.observacoes} wide />
                    </dl>
                  </>
                ) : (
                  <>
                    <CadastroAcoes tipo="FORNECEDOR" id={fornecedor.id} nome={[fornecedor.nome,fornecedor.sobrenome].filter(Boolean).join(' ')} ativo={fornecedor.ativo} onApagado={onClose}/>
                    <FornecedorForm
                      fornecedor={fornecedor}
                      loading={updating}
                      onSubmit={handleUpdateFornecedor}
                    />
                  </>
                )}
              </div>
            )}
            {tab === "fazendas" && (
              <div data-farms className="space-y-3">
                <div
                  className="
                    flex items-center justify-between gap-3
                  "
                >
                  <h3 className="text-[15px] font-semibold">Fazendas</h3>

                  <button
                    disabled={fazendasQuery.updating}
                    onClick={() => { setCreatingFazenda(!creatingFazenda); setEditingFazenda(null); setFazendaError(null); setFazendaNotice(null); }}
                    className="
                      inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-[13px] font-semibold text-[color:var(--brand)] disabled:opacity-60
                    "
                  >
                    <Plus size={16} />
                    Nova Fazenda
                  </button>
                </div>

                {creatingFazenda && (
                  <FazendaForm onSubmit={handleCreateFazenda} />
                )}

                {fazendaError && <p role="alert" className="text-sm text-red-700">{fazendaError}</p>}
                {fazendaNotice && <p role="status" className="text-sm text-emerald-800">{fazendaNotice}</p>}
                {editingFazenda && (
                  <section aria-label={`Editar fazenda ${editingFazenda.nome}`} className="space-y-3 rounded-xl border border-emerald-200 p-3">
                    <h4 className="font-semibold">Editar fazenda: {editingFazenda.nome}</h4>
                    <FazendaForm key={editingFazenda.id} fazenda={editingFazenda} loading={fazendasQuery.updating} onSubmit={handleUpdateFazenda} />
                    <button type="button" disabled={fazendasQuery.updating} className="min-h-11 rounded-xl border px-4 text-sm" onClick={() => { setEditingFazenda(null); setFazendaError(null); }}>Voltar</button>
                  </section>
                )}
                <FiltroSituacaoCadastro value={situacaoFazenda} onChange={setSituacaoFazenda} label="Situação das fazendas"/>
                <div className="space-y-2">
                  {fazendasQuery.fazendas.filter(f=>situacaoFazenda==='TODOS'||(f.ativo!==false)===(situacaoFazenda==='ATIVOS')).map((fazenda: FazendaFornecedor) => (
                    <div
                      key={fazenda.id}
                      className="
                          rounded-xl border border-[color:var(--border-soft)] p-3
                        "
                    >
                      <p className="break-words text-[14px] font-semibold">{fazenda.nome}</p>
                      <p className="text-[12px] text-[color:var(--muted)]">{[fazenda.cidade, fazenda.estado].filter(Boolean).join(" • ") || "Local não informado"}</p>
                      <button type="button" disabled={fazendasQuery.updating} aria-label={`Editar fazenda ${fazenda.nome}`} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-medium" onClick={() => { setEditingFazenda(fazenda); setCreatingFazenda(false); setFazendaError(null); setFazendaNotice(null); }}>
                        <Pencil size={14} aria-hidden="true" />Editar fazenda
                      </button>
                      <CadastroAcoes tipo="FAZENDA" id={fazenda.id} nome={fazenda.nome} ativo={fazenda.ativo}/>
                    </div>
                  ))}
                  {fazendasQuery.fazendas.filter(f=>situacaoFazenda==='TODOS'||(f.ativo!==false)===(situacaoFazenda==='ATIVOS')).length === 0 && (
                    <p role="status" className="rounded-xl border border-dashed border-[color:var(--border-soft)] py-6 text-center text-[13px] text-[color:var(--muted)]">Nenhuma fazenda neste filtro.</p>
                  )}
                </div>
              </div>
            )}

            {tab === "resumo" && resumoQuery.data && (
              <div data-supplier-summary className="space-y-3">
                <div data-summary-grid className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <ResumoCard icon={ShoppingCart} title="Compras" value={resumoQuery.data.resumo.totalCompras.toLocaleString("pt-BR")} />
                  <ResumoCard icon={MapPinned} title="Fazendas" value={resumoQuery.data.resumo.quantidadeFazendas.toLocaleString("pt-BR")} />
                  <ResumoCard icon={Scale} title="KG total" value={`${resumoQuery.data.resumo.totalKg.toLocaleString("pt-BR", { maximumFractionDigits: 20 })} kg`} />
                  <ResumoCard icon={Boxes} title="Frutas" value={resumoQuery.data.resumo.totalFrutas.toLocaleString("pt-BR")} />
                </div>
                <section aria-label="Total comprado" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-[color:var(--border-soft)] px-3 py-2.5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]">Total comprado</p>
                    <p className="text-[20px] font-semibold tabular-nums">
                      R${" "}
                      {resumoQuery.data.resumo.totalComprado.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <p className="rounded-full bg-[color:var(--surface-200)] px-3 py-1 text-[12px] font-medium tabular-nums text-[color:var(--muted)]">
                    Limite: R${" "}
                    {resumoQuery.data.resumo.limiteFinanceiroValor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </section>
                <section aria-label="Última compra" className="rounded-xl border border-[color:var(--border-soft)] px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]">
                    <Truck size={13} aria-hidden="true" />
                    Última compra
                  </p>
                  {resumoQuery.data.resumo.ultimaCompra ? (
                    <p className="mt-1 text-[14px]">
                      <span className="font-semibold">{resumoQuery.data.resumo.ultimaCompra.placa}</span>
                      <span className="text-[color:var(--muted)]"> · {resumoQuery.data.resumo.ultimaCompra.quantidadeFrutas} frutas</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[13px] text-[color:var(--muted)]">Nenhuma compra registrada</p>
                  )}
                </section>
              </div>
            )}
            {tab === "historico" && (
              <FornecedorHistorico fornecedorId={fornecedor.id} />
            )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

////////////////////////////////////////////////////////////
// TAB BUTTON
////////////////////////////////////////////////////////////

function TabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium transition-colors sm:min-h-10 sm:px-3 ${
        active
          ? "bg-white text-[color:var(--brand)] shadow-sm"
          : "text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
      }`}
    >
      <span className="hidden sm:inline-flex" aria-hidden="true">{icon}</span>
      {label}
    </button>
  );
}

function ResumoCard({
  icon: Icon,
  title,
  value,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-[color:var(--border-soft)] px-3 py-2">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]">
        <Icon size={13} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{title}</span>
      </p>
      <p className="mt-0.5 break-words text-[18px] font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
  wide = false,
}: {
  icon?: LucideIcon;
  label: string;
  value?: string | null;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]">
        {Icon && <Icon size={12} aria-hidden="true" className="shrink-0" />}
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-[14px] font-medium [overflow-wrap:anywhere]">{value || "-"}</dd>
    </div>
  );
}
