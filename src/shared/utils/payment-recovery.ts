import { api } from "@/core/http/api";
import { currentActor } from "./durable-creation";
interface PaymentBody {
  valor: number;
  formaPagamento: string;
  observacoes?: string;
  pagoEm?: string;
  vencimento?: string;
}
interface PendingPayment {
  actor: string;
  reference: string;
  route: string;
  historyRoute: string;
  bulk: boolean;
  body: PaymentBody;
  beforeIds: string[];
}
interface HistoryRow {
  id: string;
  valor: string | number;
  observacoes?: string | null;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** O servidor respondeu recusando: a transação foi desfeita e nada foi gravado. */
export function recusaDefinitiva(erro: unknown): boolean {
  if (!object(erro) || !object(erro.response)) return false;
  const { status, data } = erro.response;
  return (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    ![408, 425, 429].includes(status) &&
    object(data) &&
    "message" in data
  );
}
const eventName = "hmn:payment-change",
  sending = new Set<string>();
const publish = () => {
  if (typeof window.dispatchEvent === "function")
    window.dispatchEvent(new Event(eventName));
};
function context() {
  const actor = currentActor();
  if (!actor)
    throw new Error(
      "Entre novamente com o mesmo operador para conferir o pagamento.",
    );
  return {
    actor,
    slot: `hmn:l05:payment:${actor}`,
    token: window.sessionStorage.getItem("auth_token"),
    epoch: window.sessionStorage.getItem("hmn:session-epoch") ?? "0",
  };
}
function cents(value: string | number): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw new Error("Valor monetário inválido para conferência.");
  return (
    BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0"))
  );
}
function history(value: unknown): HistoryRow[] {
  const rows = object(value) ? value.pagamentos : undefined;
  if (!Array.isArray(rows))
    throw new Error("Histórico de pagamentos indisponível para conferência.");
  return rows.map((row: unknown) => {
    if (
      !object(row) ||
      typeof row.id !== "string" ||
      (typeof row.valor !== "string" && typeof row.valor !== "number") ||
      (row.observacoes !== undefined &&
        row.observacoes !== null &&
        typeof row.observacoes !== "string")
    )
      throw new Error("Histórico inválido; mantenha o pagamento pendente.");
    return {
      id: row.id,
      valor: row.valor,
      ...(typeof row.observacoes === "string"
        ? { observacoes: row.observacoes }
        : {}),
    };
  });
}
function read(raw: string, actor: string): PendingPayment {
  const p: unknown = JSON.parse(raw);
  if (
    !object(p) ||
    p.actor !== actor ||
    typeof p.reference !== "string" ||
    typeof p.route !== "string" ||
    typeof p.historyRoute !== "string" ||
    typeof p.bulk !== "boolean" ||
    !object(p.body) ||
    typeof p.body.valor !== "number" ||
    typeof p.body.formaPagamento !== "string" ||
    !Array.isArray(p.beforeIds) ||
    !p.beforeIds.every((id: unknown) => typeof id === "string") ||
    !/^\/financeiro\/(transacao|fornecedor)\/[0-9a-f-]{36}\/pagamento$/i.test(
      p.route,
    ) ||
    p.historyRoute !== p.route.replace(/\/pagamento$/, "/pagamentos")
  )
    throw new Error(
      "Registro de conferência inválido; não reenvie o pagamento.",
    );
  return {
    actor,
    reference: p.reference,
    route: p.route,
    historyRoute: p.historyRoute,
    bulk: p.bulk,
    body: {
      valor: p.body.valor,
      formaPagamento: p.body.formaPagamento,
      ...(typeof p.body.observacoes === "string"
        ? { observacoes: p.body.observacoes }
        : {}),
    },
    beforeIds: p.beforeIds,
  };
}
export function paymentSnapshot(): string {
  try {
    return window.sessionStorage.getItem(context().slot)
      ? sending.has(context().slot)
        ? "ENVIANDO"
        : "PENDENTE"
      : "";
  } catch {
    return "";
  }
}
export function subscribePayments(callback: () => void) {
  window.addEventListener(eventName, callback);
  window.addEventListener("hmn:auth-change", callback);
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener("hmn:auth-change", callback);
  };
}
export function displayPaymentNote(value: string | null | undefined): string {
  return (value ?? "").replace(/\s*\[HMN-PAG:[0-9a-f-]{36}\]/gi, "").trim();
}
export async function guardedPayment(
  route: string,
  body: PaymentBody,
  bulk = false,
): Promise<unknown> {
  if (
    !/^\/financeiro\/(transacao|fornecedor)\/[0-9a-f-]{36}\/pagamento$/i.test(
      route,
    )
  )
    throw new Error("Destino de pagamento inválido.");
  const c = context();
  if (window.sessionStorage.getItem(c.slot))
    throw new Error(
      "Há um pagamento aguardando conferência. Consulte o histórico antes de registrar outro.",
    );
  if (sending.has(c.slot))
    throw new Error("Pagamento em envio. Aguarde a conferência.");
  if (!Number.isFinite(body.valor) || cents(body.valor) <= BigInt(0))
    throw new Error("Valor do pagamento inválido.");
  if (/\[HMN-PAG:/i.test(body.observacoes ?? ""))
    throw new Error(
      "As observações contêm uma referência técnica reservada. Remova-a antes de confirmar o pagamento.",
    );
  sending.add(c.slot);
  const reference = window.crypto.randomUUID(),
    marker = `[HMN-PAG:${reference}]`,
    observacoes = [body.observacoes?.trim(), marker].filter(Boolean).join("\n");
  const same = () =>
    currentActor() === c.actor &&
    (window.sessionStorage.getItem("hmn:session-epoch") ?? "0") === c.epoch;
  try {
    if (observacoes.length > 2000)
      throw new Error(
        "Abrevie as observações para manter a referência de conferência do pagamento.",
      );
    const historyRoute = route.replace(/\/pagamento$/, "/pagamentos"),
      headers = { Authorization: `Bearer ${c.token}` };
    const before = await api.get<{ data: unknown }>(historyRoute, { headers });
    if (!same())
      throw new Error("A sessão mudou; o pagamento não foi enviado.");
    const pending: PendingPayment = {
      actor: c.actor,
      reference,
      route,
      historyRoute,
      bulk,
      body: { ...body, observacoes },
      beforeIds: history(before.data.data).map((row) => row.id),
    };
    window.sessionStorage.setItem(c.slot, JSON.stringify(pending));
    publish();
    let result;
    try {
      result = await api.post<{ success: boolean; data: unknown }>(
        route,
        pending.body,
        { headers },
      );
    } catch (erro: unknown) {
      // Recusa confirmada não deixa pendência: manter o registro bloqueava todos os próximos pagamentos.
      if (recusaDefinitiva(erro)) window.sessionStorage.removeItem(c.slot);
      throw erro;
    }
    if (!same())
      throw new Error(
        "A sessão mudou durante o pagamento. O operador original deverá conferir o histórico.",
      );
    if (result.data.success !== true)
      throw new Error(
        "Resposta de pagamento sem confirmação. Confira o histórico antes de prosseguir.",
      );
    window.sessionStorage.removeItem(c.slot);
    publish();
    return result.data.data;
  } finally {
    sending.delete(c.slot);
    publish();
  }
}
export async function reconcilePayment(): Promise<string> {
  const c = context(),
    stored = window.sessionStorage.getItem(c.slot);
  if (!stored) return "Não há pagamento pendente nesta sessão.";
  const p = read(stored, c.actor),
    response = await api.get<{ data: unknown }>(p.historyRoute, {
      headers: { Authorization: `Bearer ${c.token}` },
    });
  if (
    currentActor() !== c.actor ||
    (window.sessionStorage.getItem("hmn:session-epoch") ?? "0") !== c.epoch
  )
    throw new Error("A sessão mudou durante a conferência.");
  const marker = `[HMN-PAG:${p.reference}]`,
    rows = history(response.data.data).filter(
      (row) =>
        row.observacoes?.includes(marker) && !p.beforeIds.includes(row.id),
    );
  const amount = rows.reduce(
      (total, row) => total + cents(row.valor),
      BigInt(0),
    ),
    expected = cents(p.body.valor);
  if (!rows.length)
    return "O histórico ainda não confirmou este pagamento. Nenhum novo envio foi realizado. Aguarde e consulte novamente; se persistir, solicite conferência operacional.";
  if (amount !== expected || (!p.bulk && rows.length !== 1))
    throw new Error(
      "Há divergência no histórico. Preserve o registro e solicite conciliação antes de outro pagamento.",
    );
  window.sessionStorage.removeItem(c.slot);
  publish();
  return "Pagamento confirmado no histórico pela referência do envio e pelo valor integral. Os dados financeiros foram atualizados.";
}
