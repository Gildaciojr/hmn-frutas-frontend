import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
const require = createRequire(import.meta.url),
  ts = require("typescript");
function harness(handler) {
  const data = new Map(),
    calls = [];
  const storage = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
  const actor = (id) =>
    storage.setItem(
      "auth_token",
      "header." +
        Buffer.from(JSON.stringify({ sub: id, role: "ADMIN" })).toString(
          "base64url",
        ) +
        ".signature",
    );
  actor("actor-a");
  globalThis.window = {
    sessionStorage: storage,
    crypto: { randomUUID },
    atob: (s) => Buffer.from(s, "base64").toString(),
    dispatchEvent() {},
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.sessionStorage = storage;
  const api = Object.fromEntries(
    ["patch", "post"].map((method) => [
      method,
      async (resource, payload, options) => {
        const call = {
          method,
          resource,
          payload,
          key: options.headers["Idempotency-Key"],
        };
        calls.push(call);
        return handler(call, calls.length);
      },
    ]),
  );
  const source = fs.readFileSync(
      new URL("../src/shared/utils/durable-creation.ts", import.meta.url),
      "utf8",
    ),
    mod = { exports: {} };
  new Function(
    "module",
    "exports",
    "require",
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(mod, mod.exports, () => ({ api }));
  return { ...mod.exports, calls, actor };
}
const resource = "/compras/11111111-1111-4111-8111-111111111111/cancelar";
const success = { data: { success: true, data: { id: "confirmed" } } };
test("06-I: gestão utiliza PATCH e recuperação repete exatamente a intenção original após perda de resposta", async () => {
  const h = harness((_c, n) => {
    if (n === 1) throw Error("resposta perdida");
    return success;
  });
  const payload = { motivo: "Correção", confirmacao: true };
  await assert.rejects(h.durableCreation(resource, payload));
  assert.equal(h.intentionSnapshot(resource), "PENDENTE");
  await h.resolvePendingCreation(resource);
  assert.equal(h.calls.length, 2);
  assert.ok(h.calls.every((c) => c.method === "patch"));
  assert.equal(h.calls[0].key, h.calls[1].key);
  assert.deepEqual(h.calls[0].payload, h.calls[1].payload);
});
test("06-I: resultado incerto impede payload divergente e permanece isolado por operador", async () => {
  const h = harness(() => {
    throw { response: { status: 503, data: { message: "indisponível" } } };
  });
  await assert.rejects(h.durableCreation(resource, { motivo: "Original" }));
  await assert.rejects(h.durableCreation(resource, { motivo: "Diferente" }));
  assert.equal(h.calls.length, 1);
  h.actor("actor-b");
  assert.deepEqual(h.pendingGestaoResources(), []);
  h.actor("actor-a");
  assert.deepEqual(h.pendingGestaoResources(), [resource]);
  assert.equal(h.intentionSnapshot(resource), "PENDENTE");
});
test("06-I: rejeição definitiva certificada é distinguida de falha de transporte", async () => {
  const h = harness((call) => {
    throw {
      response: {
        status: 409,
        data: {
          statusCode: 409,
          code: "GESTAO_REJEITADA",
          intencao: {
            classificacao: "REJEICAO_DEFINITIVA",
            novaIntencaoPermitida: true,
            chave: call.key,
            tipo: "COMPRA_CANCELAR",
            fingerprint: "a".repeat(64),
            versaoFingerprint: 1,
          },
        },
      },
    };
  });
  await assert.rejects(h.durableCreation(resource, { motivo: "Revisar" }));
  assert.equal(h.intentionSnapshot(resource), "REJEITADA");
  h.acknowledgeRejectedCreation(resource);
  assert.equal(h.intentionSnapshot(resource), "");
});
test("06-I: criações e pagamentos de acordo preservam o transporte POST anterior", async () => {
  const h = harness(() => success);
  await h.durableCreation("/financeiro/acordos", { confirmacao: true });
  assert.equal(h.calls[0].method, "post");
  assert.equal(h.calls[0].resource, "/financeiro/acordos");
});
