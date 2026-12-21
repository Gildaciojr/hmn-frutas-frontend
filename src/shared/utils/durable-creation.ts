import { api } from "@/core/http/api";
export type AgreementIntentionResource = "/financeiro/acordos" | `/financeiro/acordos/${string}/pagamentos` | `/financeiro/acordos/${string}/reversao`;
const agreementResource = (value: string): value is AgreementIntentionResource => value === "/financeiro/acordos" || /^\/financeiro\/acordos\/[0-9a-f-]{36}\/(pagamentos|reversao)$/i.test(value);
export type GestaoIntentionResource = `/gestao/cadastros/${"CLIENTE" | "FORNECEDOR" | "FAZENDA"}/${string}/situacao` | `/gestao/cadastros/${"CLIENTE" | "FORNECEDOR"}/${string}/exclusao-definitiva` | `/compras/${string}/cancelar` | `/vendas/${string}/cancelar` | `/gestao/${"compras" | "vendas"}/${string}/encerrar-saldo`;
export const isGestaoResource = (value: string): value is GestaoIntentionResource => /^\/gestao\/cadastros\/(CLIENTE|FORNECEDOR|FAZENDA)\/[0-9a-f-]{36}\/situacao$/i.test(value) || /^\/gestao\/cadastros\/(CLIENTE|FORNECEDOR)\/[0-9a-f-]{36}\/exclusao-definitiva$/i.test(value) || /^\/(compras|vendas)\/[0-9a-f-]{36}\/cancelar$/i.test(value) || /^\/gestao\/(compras|vendas)\/[0-9a-f-]{36}\/encerrar-saldo$/i.test(value);
export type IntentionResource =
  | GestaoIntentionResource
  | AgreementIntentionResource
  | "/compras"
  | "/vendas"
  | "/operacoes/compra-venda"
  | "/perdas"
  | `/perdas/${string}/reverter`;
interface PendingIntent {
  key: string;
  payload: string;
  actor?: string;
  resource?: string;
  fingerprint?: string;
}
const sending = new Set<string>();
const eventName = "hmn:intention-change";
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function currentActor(): string | null {
  if (typeof window === "undefined") return null;
  const token = window.sessionStorage.getItem("auth_token");
  if (!token) return null;
  try {
    const claims: unknown = JSON.parse(
      window.atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return object(claims) && typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}
function scope(resource: IntentionResource) {
  if (
    !["/compras", "/vendas", "/operacoes/compra-venda", "/perdas"].includes(resource) &&
    !/^\/perdas\/[0-9a-f-]{36}\/reverter$/i.test(resource) && !agreementResource(resource) && !isGestaoResource(resource)
  )
    throw new Error("Operação de recuperação inválida.");
  const actor = currentActor();
  if (!actor)
    throw new Error("Entre novamente para consultar o registro pendente.");
  return {
    actor,
    slot: `hmn:0013:intention:${actor}:${resource}`,
    token: window.sessionStorage.getItem("auth_token"),
    epoch: window.sessionStorage.getItem("hmn:session-epoch") ?? "0",
  };
}
function publish() {
  if (typeof window.dispatchEvent === "function")
    window.dispatchEvent(new Event(eventName));
}
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    object(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
        )
      : item,
  );
}
function read(stored: string, actor: string, resource: string): PendingIntent {
  const v: unknown = JSON.parse(stored);
  if (
    !object(v) ||
    typeof v.key !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(v.key) ||
    typeof v.payload !== "string" ||
    (v.actor !== undefined && v.actor !== actor) ||
    (v.resource !== undefined && v.resource !== resource) ||
    (v.fingerprint !== undefined && typeof v.fingerprint !== "string")
  )
    throw new Error(
      "Registro local inválido. Preserve os dados e solicite conferência antes de reenviar.",
    );
  return {
    key: v.key,
    payload: v.payload,
    actor,
    resource,
    ...(typeof v.fingerprint === "string"
      ? { fingerprint: v.fingerprint }
      : {}),
  };
}
function kind(resource: IntentionResource): string {
  if (isGestaoResource(resource)) return resource.startsWith('/gestao/compras/') ? 'COMPRA_BAIXAR_SALDO' : resource.startsWith('/gestao/vendas/') ? 'VENDA_BAIXAR_SALDO' : resource.startsWith('/gestao/') ? 'CADASTRO_SITUACAO' : resource.startsWith('/compras/') ? 'COMPRA_CANCELAR' : 'VENDA_CANCELAR';
  if (agreementResource(resource)) return resource === "/financeiro/acordos" ? "ACORDO_CRIAR" : resource.endsWith("/pagamentos") ? "ACORDO_PAGAR" : "ACORDO_REVERTER";
  return resource === "/compras"
    ? "COMPRA_CRIAR"
    : resource === "/vendas"
      ? "VENDA_CRIAR"
      : resource === "/operacoes/compra-venda"
        ? "COMPRA_VENDA_CRIAR"
        : resource === "/perdas"
        ? "PERDA_CRIAR"
        : "PERDA_REVERTER";
}
function definitive(
  error: unknown,
  intent: PendingIntent,
  resource: IntentionResource,
): boolean {
  if (!object(error) || !object(error.response)) return false;
  const { status, data } = error.response;
  // Tela anterior à 06IJ.14: o servidor confere a repetição antes de recusar, então nada foi gravado com esta chave.
  if (status === 409 && object(data) && data.code === "TELA_DESATUALIZADA") return true;
  if (
    ![400, 409].includes(typeof status === "number" ? status : 0) ||
    !object(data) ||
    !object(data.intencao)
  )
    return false;
  const p = data.intencao;
  return (
    data.statusCode === status &&
    ((data.code === "NUMERO_DOCUMENTAL_DUPLICADO" && status === 409) ||
      (data.code === "ESTOQUE_INSUFICIENTE" && status === 400) ||
      (data.code === "ACORDO_REJEITADO" && agreementResource(resource)) || (data.code === "GESTAO_REJEITADA" && isGestaoResource(resource))) &&
    p.classificacao === "REJEICAO_DEFINITIVA" &&
    p.novaIntencaoPermitida === true &&
    p.versaoFingerprint === 1 &&
    typeof p.chave === "string" &&
    p.chave.toLowerCase() === intent.key.toLowerCase() &&
    p.tipo === kind(resource) &&
    typeof p.fingerprint === "string" &&
    /^[a-f0-9]{64}$/.test(p.fingerprint) &&
    (!intent.fingerprint || intent.fingerprint === p.fingerprint)
  );
}
export function intentionSnapshot(resource: IntentionResource): string {
  try {
    const { slot } = scope(resource);
    if (window.sessionStorage.getItem(slot))
      return sending.has(slot) ? "ENVIANDO" : "PENDENTE";
    if (window.sessionStorage.getItem(slot + ":resolved")) return "CONFIRMADA";
    if (window.sessionStorage.getItem(slot + ":rejected")) return "REJEITADA";
  } catch {
    /* No scope is displayed without authentication. */
  }
  return "";
}
export function subscribeIntentions(callback: () => void): () => void {
  window.addEventListener(eventName, callback);
  window.addEventListener("storage", callback);
  window.addEventListener("hmn:auth-change", callback);
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("hmn:auth-change", callback);
  };
}
export async function durableCreation<T>(
  resource: IntentionResource,
  payload: object,
): Promise<T> {
  if (typeof window === "undefined")
    throw new Error("Registro exige sessão do operador.");
  const captured = scope(resource),
    { slot, actor } = captured,
    body = canonical(payload);
  if (window.sessionStorage.getItem(slot + ":resolved"))
    throw new Error(
      "O resultado anterior foi confirmado. Use a ação de iniciar nova operação para limpar o formulário.",
    );
  if (window.sessionStorage.getItem(slot + ":rejected") === body)
    throw new Error(
      "O registro anterior não foi realizado. Revise os dados e confirme uma nova tentativa.",
    );
  const stored = window.sessionStorage.getItem(slot),
    intent = stored
      ? read(stored, actor, resource)
      : { key: window.crypto.randomUUID(), payload: body, actor, resource };
  if (intent.payload !== body)
    throw new Error(
      "Há uma criação com resultado pendente. Consulte o resultado anterior antes de enviar dados diferentes.",
    );
  if (sending.has(slot))
    throw new Error(
      "Este registro já está sendo enviado. Aguarde a confirmação.",
    );
  window.sessionStorage.setItem(slot, JSON.stringify(intent));
  window.sessionStorage.removeItem(slot + ":rejected");
  sending.add(slot);
  publish();
  const sameSession = () =>
    currentActor() === actor &&
    (window.sessionStorage.getItem("hmn:session-epoch") ?? "0") ===
      captured.epoch;
  try {
    const send = isGestaoResource(resource) ? api.patch.bind(api) : api.post.bind(api);
    const response = await send<{ success: boolean; data: T }>(
      resource,
      JSON.parse(intent.payload),
      {
        headers: {
          "Idempotency-Key": intent.key,
          Authorization: `Bearer ${captured.token}`,
        },
      },
    );
    if (!sameSession())
      throw new Error(
        "A sessão mudou durante o envio. O resultado foi preservado para conferência pelo operador original.",
      );
    const result: unknown = response.data.data;
    if (
      response.data.success !== true ||
      !object(result) ||
      typeof result.id !== "string" ||
      !result.id
    )
      throw new Error(
        "Resposta sem confirmação válida. Consulte o resultado usando a mesma intenção.",
      );
    window.sessionStorage.removeItem(slot);
    window.sessionStorage.setItem(slot + ":resolved", result.id);
    publish();
    return response.data.data;
  } catch (error: unknown) {
    if (!sameSession())
      throw new Error(
        "A sessão mudou durante o envio. Consulte a pendência ao retornar ao operador original.",
      );
    if (definitive(error, intent, resource)) {
      window.sessionStorage.removeItem(slot);
      window.sessionStorage.setItem(slot + ":rejected", intent.payload);
      window.dispatchEvent(new Event("hmn:stock-recheck"));
      publish();
    }
    throw error;
  } finally {
    sending.delete(slot);
    publish();
  }
}
export async function resolvePendingCreation(
  resource: IntentionResource,
): Promise<string> {
  const { slot, actor } = scope(resource),
    stored = window.sessionStorage.getItem(slot);
  if (!stored) return "Não há criação pendente nesta aba.";
  const parsed = read(stored, actor, resource),
    payload: unknown = JSON.parse(parsed.payload);
  if (!object(payload)) throw new Error("Dados de recuperação inválidos.");
  const result = await durableCreation<{ id: string }>(resource, payload);
  return `Resultado confirmado: ${result.id}. Consulte a lista antes de iniciar outra operação.`;
}
export function acknowledgeResolvedCreation(resource: IntentionResource): void {
  const { slot } = scope(resource);
  if (window.sessionStorage.getItem(slot))
    throw new Error(
      "O resultado ainda está pendente. Consulte antes de iniciar outra operação.",
    );
  window.sessionStorage.removeItem(slot + ":resolved");
  publish();
}
export function acknowledgeRejectedCreation(resource: IntentionResource): void {
  const { slot } = scope(resource);
  if (window.sessionStorage.getItem(slot))
    throw new Error("A pendência ainda não foi esclarecida.");
  window.sessionStorage.removeItem(slot + ":rejected");
  publish();
}

export function pendingAgreementResources(): AgreementIntentionResource[] {
  if (typeof window === "undefined") return [];
  const actor = currentActor();
  if (!actor) return [];
  const prefix = `hmn:0013:intention:${actor}:`, result: AgreementIntentionResource[] = [];
  for (let index = 0; index < window.sessionStorage.length; index++) {
    const key = window.sessionStorage.key(index);
    if (!key?.startsWith(prefix)) continue;
    const resource = key.slice(prefix.length);
    if (agreementResource(resource)) result.push(resource);
  }
  return result;
}

export function pendingGestaoResources(): GestaoIntentionResource[] {
 if (typeof window === 'undefined') return [];
 const actor=currentActor(); if(!actor)return [];
 const prefix=`hmn:0013:intention:${actor}:`;
 const resources:GestaoIntentionResource[]=[];
 for(let i=0;i<sessionStorage.length;i++){const key=sessionStorage.key(i);if(!key?.startsWith(prefix))continue;const resource=key.slice(prefix.length);if(isGestaoResource(resource))resources.push(resource);}
 return resources.sort();
}
