"use client";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import {
  expectedVersion,
  type OperationalSnapshot,
} from "@/shared/utils/operational-version";
import {
  acknowledgeRejectedCreation,
  acknowledgeResolvedCreation,
  durableCreation,
  intentionSnapshot,
  pendingGestaoResources,
  resolvePendingCreation,
  subscribeIntentions,
  type GestaoIntentionResource,
} from "@/shared/utils/durable-creation";
import { operationalMessage } from "@/shared/utils/operational-message";
export type TipoCadastro = "CLIENTE" | "FORNECEDOR" | "FAZENDA";
export type SituacaoCadastro = "ATIVOS" | "INATIVOS" | "TODOS";
export const entidadeCadastro = {
  CLIENTE: "Cliente",
  FORNECEDOR: "Fornecedor",
  FAZENDA: "FazendaFornecedor",
} as const;
const button =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 px-3 text-xs font-semibold text-emerald-900 disabled:opacity-50";
export function useAdmin() {
  const token = useAuthStore((s) => s.token);
  try {
    if (!token) return false;
    const claims: unknown = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return (
      !!claims &&
      typeof claims === "object" &&
      Reflect.get(claims, "role") === "ADMIN"
    );
  } catch {
    return false;
  }
}
function Modal({
  titulo,
  onClose,
  children,
  busy = false,
}: {
  titulo: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useModalFocus(true, () => {
    if (!busy) onClose();
  });
  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/40 p-2 sm:items-center sm:p-4">
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={onClose}
          >
            Voltar
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}
interface AuditEvent {
  id: string;
  operadorNome: string;
  atorId: string;
  createdAt: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  motivo: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown>;
  resultado: string;
}
interface AuditPage {
  items: AuditEvent[];
  pagination: { page: number; totalPages: number; total: number };
}
const fieldNames: Record<string, string> = {
  ativo: "Cadastro ativo",
  nome: "Nome",
  sobrenome: "Sobrenome",
  cidade: "Cidade",
  estado: "Estado",
  valorTotal: "Valor total",
  valor: "Valor",
  valorPago: "Valor pago",
  valorRestante: "Saldo restante",
  status: "Situação",
  statusFinanceiro: "Situação financeira",
  statusPagamento: "Situação do pagamento",
  motivoCancelamento: "Motivo do cancelamento",
  kgBruto: "Peso bruto (kg)",
  pesoBruto: "Peso bruto (kg)",
  precoKg: "Preço por kg",
  precoMelancia: "Preço por kg",
  valorAcordado: "Valor acordado",
  desconto: "Desconto",
  acrescimo: "Acréscimo",
  observacoes: "Observações",
  canceladoEm: "Cancelado em",
  vencimento: "Vencimento",
};
const actions: Record<string, string> = {
  CRIAR: "Criação",
  EDITAR: "Edição",
  INATIVAR: "Inativação",
  REATIVAR: "Reativação",
  CANCELAR: "Cancelamento",
  REVERTER: "Reversão",
  PAGAMENTO: "Pagamento real",
};
const display = (value: unknown): string =>
  value === null || value === undefined
    ? "Não informado"
    : typeof value === "boolean"
      ? value
        ? "Sim"
        : "Não"
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
export function HistoricoRegistro({
  entidade,
  id,
}: {
  entidade?: string;
  id?: string;
}) {
  const admin = useAdmin(),
    [open, setOpen] = useState(false),
    [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["auditoria", entidade, id, page],
    enabled: admin && open,
    queryFn: async () =>
      (
        await api.get<{ data: AuditPage }>("/gestao/auditoria", {
          params: { entidade: entidade || undefined, registroId: id, page },
        })
      ).data.data,
  });
  if (!admin) return null;
  return (
    <>
      <button
        type="button"
        className={button}
        onClick={() => {
          setPage(1);
          setOpen(true);
        }}
      >
        Histórico de alterações
      </button>
      {open && (
        <Modal titulo="Histórico de alterações" onClose={() => setOpen(false)}>
          <p className="break-all text-xs text-slate-600">
            {entidade} · {id}
          </p>
          {q.isPending && <p role="status">Consultando histórico…</p>}
          {q.error && <p role="alert">{operationalMessage(q.error)}</p>}
          {q.data?.items.length === 0 && (
            <p className="text-sm text-slate-600">
              Nenhuma alteração auditada desde a implantação deste recurso.
              Autores históricos não foram inferidos.
            </p>
          )}
          <ol className="space-y-4">
            {q.data?.items.map((event) => (
              <li key={event.id} className="space-y-2 rounded-xl border p-3">
                <p className="break-all text-xs text-slate-600">
                  {event.entidade} · {event.entidadeId}
                </p>
                <p className="font-semibold">
                  {actions[event.acao] ?? event.acao} · {event.operadorNome}
                </p>
                <p className="text-xs text-slate-600">
                  {new Date(event.createdAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}{" "}
                  ·{" "}
                  {event.resultado === "CONFIRMADA"
                    ? "Confirmada"
                    : event.resultado}
                </p>
                {event.motivo && (
                  <p className="break-words text-sm">Motivo: {event.motivo}</p>
                )}
                <details>
                  <summary className="min-h-11 cursor-pointer text-sm font-semibold">
                    Conferir alterações
                  </summary>
                  <dl className="space-y-2 text-sm">
                    {Object.keys(event.depois)
                      .filter(
                        (key) =>
                          JSON.stringify(event.antes?.[key]) !==
                          JSON.stringify(event.depois[key]),
                      )
                      .map((key) => (
                        <div key={key} className="break-words border-t pt-2">
                          <dt className="font-medium">
                            {fieldNames[key] ?? key.replace(/([A-Z])/g, " $1")}
                          </dt>
                          <dd className="text-slate-600">
                            Antes: {display(event.antes?.[key])}
                          </dd>
                          <dd>Depois: {display(event.depois[key])}</dd>
                        </div>
                      ))}
                  </dl>
                </details>
              </li>
            ))}
          </ol>
          {q.data && q.data.pagination.totalPages > 1 && (
            <div className="flex justify-between">
              <button
                type="button"
                className={button}
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </button>
              <span>
                {page} / {q.data.pagination.totalPages}
              </span>
              <button
                type="button"
                className={button}
                disabled={page >= q.data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
export function FiltroSituacaoCadastro({
  value,
  onChange,
  label,
}: {
  value: SituacaoCadastro;
  onChange: (value: SituacaoCadastro) => void;
  label: string;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      Situação
      <select
        aria-label={label}
        className="min-h-11 rounded-xl border bg-white px-3"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "ATIVOS" || v === "INATIVOS" || v === "TODOS") onChange(v);
        }}
      >
        <option value="ATIVOS">Ativos</option>
        <option value="INATIVOS">Inativos</option>
        <option value="TODOS">Todos</option>
      </select>
    </label>
  );
}
interface CadastroSnapshot {
  id: string;
  nome: string;
  ativo: boolean;
  updatedAt: string;
}
export function CadastroAcoes({
  tipo,
  id,
  nome,
  ativo = true,
}: {
  tipo: TipoCadastro;
  id: string;
  nome: string;
  ativo?: boolean;
}) {
  const admin = useAdmin(),
    [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["gestao-cadastro", tipo, id],
    enabled: open,
    queryFn: async () =>
      (
        await api.get<{ data: CadastroSnapshot }>(
          `/gestao/cadastros/${tipo}/${id}`,
        )
      ).data.data,
  });
  const value = q.data?.ativo ?? ativo;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className={`rounded-full px-2 py-1 text-xs ${value ? "bg-emerald-50 text-emerald-900" : "bg-slate-100 text-slate-700"}`}
      >
        {value ? "Ativo" : "Inativo"}
      </span>
      {admin && (
        <button type="button" className={button} onClick={() => setOpen(true)}>
          {value ? "Inativar cadastro" : "Reativar cadastro"}
        </button>
      )}
      <HistoricoRegistro entidade={entidadeCadastro[tipo]} id={id} />
      {open && (
        <>
          {q.isPending ? (
            <Modal titulo="Consultar cadastro" onClose={() => setOpen(false)}>
              <p>Consultando dados atuais…</p>
            </Modal>
          ) : q.error ? (
            <Modal titulo="Consultar cadastro" onClose={() => setOpen(false)}>
              <p role="alert">{operationalMessage(q.error)}</p>
            </Modal>
          ) : (
            q.data && (
              <ConfirmarGestao
                titulo={
                  q.data.ativo ? "Inativar cadastro" : "Reativar cadastro"
                }
                identificacao={nome}
                resource={`/gestao/cadastros/${tipo}/${id}/situacao`}
                payload={{
                  ativo: !q.data.ativo,
                  updatedAtEsperado: q.data.updatedAt,
                }}
                consequencia={
                  q.data.ativo
                    ? "O cadastro continuará nos históricos, relatórios e pagamentos existentes. Ficará indisponível para novas operações. Nenhuma fazenda será inativada automaticamente."
                    : "O cadastro voltará a poder ser usado em novas operações, respeitando a situação do fornecedor e das fazendas vinculadas."
                }
                onClose={() => setOpen(false)}
              />
            )
          )}
        </>
      )}
    </div>
  );
}
function ConfirmarGestao({
  titulo,
  identificacao,
  resource,
  payload,
  consequencia,
  onClose,
}: {
  titulo: string;
  identificacao: string;
  resource: GestaoIntentionResource;
  payload: object;
  consequencia: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient(),
    [motivo, setMotivo] = useState(""),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(false),
    sending = useRef(false);
  const state = useSyncExternalStore(
    subscribeIntentions,
    () => intentionSnapshot(resource),
    () => "",
  );
  const uncertain = state === "PENDENTE" || state === "ENVIANDO";
  async function submit(recover = false) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (recover) await resolvePendingCreation(resource);
      else
        await durableCreation(resource, {
          ...payload,
          motivo: motivo.trim(),
          confirmacao: true,
        });
      acknowledgeResolvedCreation(resource);
      await queryClient.invalidateQueries();
      setSuccess(true);
    } catch (cause: unknown) {
      if (intentionSnapshot(resource) === "REJEITADA")
        acknowledgeRejectedCreation(resource);
      setError(operationalMessage(cause));
      await queryClient.invalidateQueries();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal titulo={titulo} onClose={onClose} busy={busy}>
      <p className="break-words font-semibold">{identificacao}</p>
      <p className="text-sm text-slate-600">{consequencia}</p>
      {success ? (
        <>
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-3 text-emerald-900"
          >
            Operação confirmada. As consultas foram atualizadas.
          </p>
          <button type="button" className={button} onClick={onClose}>
            Concluir
          </button>
        </>
      ) : (
        <>
          <label className="block text-sm font-medium">
            Motivo obrigatório
            <textarea
              autoFocus
              value={motivo}
              disabled={busy || uncertain}
              maxLength={2000}
              onChange={(e) => setMotivo(e.target.value)}
              className="mt-1 min-h-24 w-full rounded-xl border p-3"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={checked}
              disabled={busy || uncertain}
              onChange={(e) => setChecked(e.target.checked)}
            />
            Confirmo a ação sobre este registro
          </label>
          {error && (
            <p
              role="alert"
              className="break-words rounded-xl bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}
          {uncertain ? (
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => void submit(true)}
            >
              Consultar resultado
            </button>
          ) : (
            <button
              type="button"
              className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              disabled={busy || !checked || !motivo.trim()}
              onClick={() => void submit()}
            >
              Confirmar
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
export function OperacaoGestao({
  tipo,
  id,
  referencia,
  cancelada = false,
}: {
  tipo: "compra" | "venda";
  id: string;
  referencia: string;
  cancelada?: boolean;
}) {
  const admin = useAdmin(),
    [open, setOpen] = useState(false),
    entidade = tipo === "compra" ? "Compra" : "Venda";
  const q = useQuery({
    queryKey: ["gestao-operacao", tipo, id],
    enabled: open,
    queryFn: async () =>
      (
        await api.get<{ data: OperationalSnapshot }>(
          `/${tipo === "compra" ? "compras" : "vendas"}/${id}`,
        )
      ).data.data,
  });
  return (
    <div className="flex flex-wrap gap-2">
      <HistoricoRegistro entidade={entidade} id={id} />
      {!cancelada && (tipo === "venda" || admin) && (
        <button type="button" data-acao="cancelar" className={button} onClick={() => setOpen(true)}>
          Cancelar {tipo}
        </button>
      )}
      {open &&
        (q.isPending ? (
          <Modal titulo="Cancelar operação" onClose={() => setOpen(false)}>
            <p>Consultando dados atuais…</p>
          </Modal>
        ) : q.error ? (
          <Modal titulo="Cancelar operação" onClose={() => setOpen(false)}>
            <p role="alert">{operationalMessage(q.error)}</p>
          </Modal>
        ) : (
          q.data && (
            <ConfirmarGestao
              titulo={`Cancelar ${tipo}`}
              identificacao={`${entidade} ${referencia}`}
              resource={
                tipo === "compra"
                  ? `/compras/${id}/cancelar`
                  : `/vendas/${id}/cancelar`
              }
              payload={{ versaoEsperada: expectedVersion(q.data) }}
              consequencia="O registro e sua numeração serão preservados. O estoque e os títulos serão atualizados na mesma transação. Pagamentos, acordos ou movimentações impeditivas bloquearão a ação; não há estorno nem cancelamento em cascata."
              onClose={() => setOpen(false)}
            />
          )
        ))}
    </div>
  );
}
export function GestaoPendencias() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    client = useQueryClient();
  const ids = useSyncExternalStore(
    subscribeIntentions,
    () => pendingGestaoResources().join("|"),
    () => "",
  );
  if (!ids) return null;
  return (
    <aside
      role="status"
      className="my-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"
    >
      <p>
        Há uma ação de gestão sem resposta confirmada. Consulte a intenção
        original antes de enviar outra.
      </p>
      {pendingGestaoResources().map((resource) => (
        <button
          type="button"
          key={resource}
          className={button}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await resolvePendingCreation(resource);
              acknowledgeResolvedCreation(resource);
              await client.invalidateQueries();
              setMessage("Resultado confirmado.");
            } catch (error: unknown) {
              if (intentionSnapshot(resource) === "REJEITADA")
                acknowledgeRejectedCreation(resource);
              setMessage(operationalMessage(error));
            } finally {
              setBusy(false);
            }
          }}
        >
          Consultar resultado da ação
        </button>
      ))}
      {message && <p>{message}</p>}
    </aside>
  );
}
