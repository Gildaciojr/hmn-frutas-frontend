"use client";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import ui from "@/ui/operational/operational.module.css";

import { CadastroAcoes, FiltroSituacaoCadastro, type SituacaoCadastro } from "@/modules/gestao/GestaoRegistro";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { operationalMessage } from "@/shared/utils/operational-message";

import { createPortal } from "react-dom";

import {
  Building2,
  ClipboardList,
  MapPinned,
  Pencil,
  Plus,
  User,
  X,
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
}

type Tab = "dados" | "fazendas" | "resumo" | "historico";

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedorModal({ open, fornecedor: fornecedorOriginal, onClose }: Props) {
  ////////////////////////////////////////////////////////////
  // STATE
  ////////////////////////////////////////////////////////////

  const dialogRef = useModalFocus(open, onClose);
  const [tab, setTab] = useState<Tab>("dados");

  const [editingFornecedor, setEditingFornecedor] = useState(false);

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
    <div
      className={`${ui.supplierDialog}
        fixed
        inset-0

        isolate

        z-[99999]

        bg-black/40

        flex

        items-start
        md:items-center

        justify-center

        overflow-hidden
        overscroll-none

        p-2
        sm:p-4
      `}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Fornecedor" tabIndex={-1}
        className="
          w-full

          max-w-[1200px]

          flex
          flex-col

          max-h-[calc(100dvh-1rem)]
          sm:max-h-[calc(100dvh-2rem)]

          overflow-hidden

          rounded-[22px]
          sm:rounded-[28px]

          border

          border-[color:var(--border-soft)]

          bg-white
          sm:bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(248,250,252,0.94))]

          shadow-[0_18px_48px_rgba(15,23,42,0.12)]
          sm:shadow-[0_40px_120px_rgba(15,23,42,0.18)]
          backdrop-blur-none
          sm:backdrop-blur-xl
        "
      >
        {/* HEADER */}

        <div
          className="
            shrink-0

            px-3
            sm:px-7

            py-3
            sm:py-5

            border-b

            border-[color:var(--border-soft)]
            bg-white
            sm:bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(255,255,255,0.72))]

            flex

            flex-row
            sm:items-center

            justify-between
            gap-3
          "
        >
          <div>
            <h2
              className="
                text-[18px]
                sm:text-[22px]
                lg:text-[26px]
                font-semibold
                tracking-[-0.04em]
              "
            >
              {fornecedor.nome} {fornecedor.sobrenome}
            </h2>

            <p
              className="
                hidden
                sm:block

                text-[13px]

                text-[color:var(--muted-soft)]
              "
            >
              Gestão completa do fornecedor
            </p>
          </div>

          <button
            aria-label="Fechar fornecedor"
            onClick={handleClose}
            className="
  group

  w-11
  h-11
  sm:w-[42px]
  sm:h-[42px]

  rounded-[14px]

  border
  border-[color:var(--border-soft)]

  bg-white/70

  flex
  items-center
  justify-center

  transition-all
  duration-300

  sm:hover:border-red-200
  sm:hover:bg-red-50
  sm:hover:text-red-500
"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}

        <div
          className="
            grid
            flex-1
            min-h-0

            overflow-y-auto
            lg:overflow-hidden

            grid-cols-1

            lg:grid-cols-[240px_1fr]

            lg:h-full
          "
        >
          {/* SIDEBAR */}

          <div role="tablist" aria-label="Áreas do fornecedor" onKeyDown={event=>{if(!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return; const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));const index=tabs.indexOf(event.target as HTMLButtonElement); const next=event.key === "Home" ? 0 : event.key === "End" ? tabs.length-1 : (index+(event.key === "ArrowRight" ? 1 : -1)+tabs.length)%tabs.length;event.preventDefault();tabs[next]?.focus();tabs[next]?.click();}}
            className="
              border-b
              lg:border-b-0
              lg:border-r

              border-[color:var(--border-soft)]

              p-3
              sm:p-5

              grid

              grid-cols-2
              sm:grid-cols-4

              lg:grid-cols-1
              lg:content-start

              gap-2
              bg-slate-50
              sm:bg-slate-50/70
            "
          >
            <TabButton
              active={tab === "dados"}
              icon={<User size={16} />}
              label="Dados"
              onClick={() => setTab("dados")}
            />

            <TabButton
              active={tab === "fazendas"}
              icon={<MapPinned size={16} />}
              label="Fazendas"
              onClick={() => setTab("fazendas")}
            />

            <TabButton
              active={tab === "resumo"}
              icon={<Building2 size={16} />}
              label="Resumo"
              onClick={() => setTab("resumo")}
            />

            <TabButton
              active={tab === "historico"}
              icon={<ClipboardList size={16} />}
              label="Histórico"
              onClick={() => setTab("historico")}
            />
          </div>

          {/* CONTENT */}

          <div
            className="
              overflow-visible

              lg:overflow-y-auto

              p-3
              sm:p-7
              bg-white
              sm:bg-[linear-gradient(180deg,rgba(255,255,255,0.65),rgba(248,250,252,0.58))]
            "
          >
            {tab === "dados" && (
              <>
                <CadastroAcoes tipo="FORNECEDOR" id={fornecedor.id} nome={[fornecedor.nome,fornecedor.sobrenome].filter(Boolean).join(' ')} ativo={fornecedor.ativo}/>
                {!editingFornecedor ? (
                  <div className="space-y-5">
                    <button
                      onClick={() => setEditingFornecedor(true)}
                      className="
                        flex
                        items-center
                        gap-2

                        h-11

                        w-full
                        sm:w-auto

                        px-4

                        rounded-[14px]

                        border
                        border-[color:var(--border-soft)]

bg-white

shadow-[0_6px_20px_rgba(15,23,42,0.04)]

sm:hover:border-emerald-200
sm:hover:bg-emerald-50/60

transition-all
duration-300
                      "
                    >
                      <Pencil size={16} />
                      Editar
                    </button>

                    <Info label="Nome" value={fornecedor.nome} />

                    <Info label="Sobrenome" value={fornecedor.sobrenome} />

                    <Info label="Telefone" value={fornecedor.telefone} />

                    <Info label="UF" value={fornecedor.estado} />

                    <Info label="Observações" value={fornecedor.observacoes} />
                  </div>
                ) : (
                  <FornecedorForm
                    fornecedor={fornecedor}
                    loading={updating}
                    onSubmit={handleUpdateFornecedor}
                  />
                )}
              </>
            )}

            {tab === "fazendas" && (
              <div data-farms className="space-y-5">
                <div
                  className="
                    flex

                    flex-col
                    sm:flex-row

                    gap-3

                    sm:items-center

                    justify-between
                  "
                >
                  <h3
                    className="
                      text-lg
                      font-semibold
                    "
                  >
                    Fazendas
                  </h3>

                  <button
                    disabled={fazendasQuery.updating}
                    onClick={() => { setCreatingFazenda(!creatingFazenda); setEditingFazenda(null); setFazendaError(null); setFazendaNotice(null); }}
                    className="
                      h-[46px]
                      sm:h-10

                      w-full
                      sm:w-auto

                      px-4

                      rounded-xl

                      border

                      flex
                      items-center
                      gap-2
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
                <div className="space-y-3">
                  {fazendasQuery.fazendas.filter(f=>situacaoFazenda==='TODOS'||(f.ativo!==false)===(situacaoFazenda==='ATIVOS')).map((fazenda: FazendaFornecedor) => (
                    <div
                      key={fazenda.id}
                      className="
                          p-3
                          sm:p-4

                          rounded-xl
                          sm:rounded-2xl

                          border
                        "
                    >
                      <div className="font-medium">{fazenda.nome}</div>

                      <div className="text-sm text-[color:var(--muted)]">
                        {fazenda.cidade} • {fazenda.estado}
                      </div>
                      <button type="button" disabled={fazendasQuery.updating} aria-label={`Editar fazenda ${fazenda.nome}`} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-medium" onClick={() => { setEditingFazenda(fazenda); setCreatingFazenda(false); setFazendaError(null); setFazendaNotice(null); }}>
                        <Pencil size={14} aria-hidden="true" />Editar fazenda
                      </button>
                      <CadastroAcoes tipo="FAZENDA" id={fazenda.id} nome={fazenda.nome} ativo={fazenda.ativo}/>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "resumo" && resumoQuery.data && (
              <div data-supplier-summary className="space-y-6">
                {/* KPI GRID */}

                <div data-summary-grid
                  className="
        grid

        grid-cols-1
        md:grid-cols-2
        xl:grid-cols-4

        gap-3
        sm:gap-4
      "
                >
                  <ResumoCard
                    title="Compras"
                    value={resumoQuery.data.resumo.totalCompras.toLocaleString("pt-BR")}
                  />

                  <ResumoCard
                    title="Fazendas"
                    value={resumoQuery.data.resumo.quantidadeFazendas.toLocaleString("pt-BR")}
                  />

                  <ResumoCard
                    title="KG Total"
                    value={`${resumoQuery.data.resumo.totalKg.toLocaleString("pt-BR", { maximumFractionDigits: 20 })} kg`}
                  />

                  <ResumoCard
                    title="Frutas"
                    value={resumoQuery.data.resumo.totalFrutas.toLocaleString("pt-BR")}
                  />
                </div>

                {/* FINANCEIRO */}

                <div
                  className="
        rounded-[18px]
        sm:rounded-[24px]

        border
        border-[color:var(--border-soft)]

        bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,250,252,0.88))]

        p-3
        sm:p-5

        shadow-none
        sm:shadow-[0_10px_30px_rgba(15,23,42,0.05)]
      "
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <p
                        className="
              text-[11px]

              uppercase

              tracking-[0.18em]

              text-[color:var(--muted-soft)]
            "
                      >
                        Total comprado
                      </p>

                      <h3
                        className="
              mt-2

              text-[24px]

              font-semibold

              tracking-[-0.04em]
            "
                      >
                        R${" "}
                        {resumoQuery.data.resumo.totalComprado.toLocaleString(
                          "pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                        )}
                      </h3>
                    </div>

                    <div
                      className="
            px-4
            py-3

            rounded-full

            bg-emerald-50

            text-emerald-600

            text-[11px]
            font-medium
          "
                    >
                      Limite: R${" "}
                      {resumoQuery.data.resumo.limiteFinanceiroValor.toLocaleString(
                        "pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                      )}
                    </div>
                  </div>
                </div>

                {/* ÚLTIMA COMPRA */}

                <div
                  className="
        rounded-[18px]
        sm:rounded-[24px]

        border
        border-[color:var(--border-soft)]

        bg-white/80

        p-3
        sm:p-5
      "
                >
                  <p
                    className="
          text-[11px]

          uppercase

          tracking-[0.18em]

          text-[color:var(--muted-soft)]
        "
                  >
                    Última compra
                  </p>

                  <div className="mt-4">
                    {resumoQuery.data.resumo.ultimaCompra ? (
                      <div className="space-y-2">
                        <div className="font-medium">
                          {resumoQuery.data.resumo.ultimaCompra.placa}
                        </div>

                        <div className="text-sm text-[color:var(--muted)]">
                          {
                            resumoQuery.data.resumo.ultimaCompra
                              .quantidadeFrutas
                          }{" "}
                          frutas
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-[color:var(--muted)]">
                        Nenhuma compra registrada
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === "historico" && (
              <FornecedorHistorico fornecedorId={fornecedor.id} />
            )}
          </div>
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
      type="button" role="tab" aria-selected={active} tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={`
  group
  relative

  w-full

  h-11
  sm:h-[46px]

  px-3
  sm:px-4

  rounded-[14px]

  flex
  items-center
  gap-3

  border

  transition-all
  duration-300

  ${
    active
      ? `
        border-emerald-400/20

        bg-[linear-gradient(135deg,#047857,#065f46)]

        text-white

        shadow-none
        sm:shadow-[0_10px_24px_rgba(4,120,87,0.24)]
      `
      : `
        border-[color:var(--border-soft)]

        bg-white/70

        text-[color:var(--foreground)]

        sm:hover:border-emerald-200
        sm:hover:bg-emerald-50/60
      `
  }
`}
    >
      {icon}
      {label}
    </button>
  );
}

function ResumoCard({
  title,
  value,
}: {
  title: string;

  value: string;
}) {
  return (
    <div
      className="
        relative
        overflow-hidden

        rounded-[18px]
        sm:rounded-[22px]

        border
        border-[color:var(--border-soft)]

        bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,250,252,0.88))]

        px-3
        py-3
        sm:px-5
        sm:py-4

        shadow-none
        sm:shadow-[0_8px_24px_rgba(15,23,42,0.04)]
      "
    >
      <div
        className="
          text-[11px]

          uppercase

          tracking-[0.18em]

          text-[color:var(--muted-soft)]
        "
      >
        {title}
      </div>

      <div
        className="
          mt-3

          text-[24px]

          font-semibold

          tracking-[-0.04em]

          text-[color:var(--foreground)]
        "
      >
        {value}
      </div>
    </div>
  );
}

////////////////////////////////////////////////////////////
// INFO
////////////////////////////////////////////////////////////

function Info({
  label,
  value,
}: {
  label: string;

  value?: string | null;
}) {
  return (
    <div
      className="
        group
        relative

        rounded-none
        sm:rounded-[16px]

        border-0
        sm:border
        sm:border-[color:var(--border-soft)]

        bg-transparent
        sm:bg-white/80

        px-0
        py-2
        sm:px-4
        sm:py-3

        shadow-none
        sm:shadow-[0_6px_20px_rgba(15,23,42,0.03)]
      "
    >
      <div
        className="
          text-[11px]

          uppercase

          tracking-[0.18em]

          font-medium

          text-[color:var(--muted-soft)]
        "
      >
        {label}
      </div>

      <div
        className="
          mt-2

          text-[14px]
          sm:text-[15px]

          font-semibold

          text-[color:var(--foreground)]

          break-words
        "
      >
        {value || "-"}
      </div>
    </div>
  );
}
