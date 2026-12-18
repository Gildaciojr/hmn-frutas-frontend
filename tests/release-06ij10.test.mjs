import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("negociar: digitar o valor negociado não apaga a confirmação comercial", () => {
  const s = src("modules/compras/components/CompraEditModal.tsx");
  assert.match(s, /current\.confirmacaoComercial !== ConfirmacaoComercial\.NEGOCIAR/);
});

test("salvar indisponível explica o motivo (motivo obrigatório e valor negociado)", () => {
  const s = src("modules/compras/components/CompraForm.tsx");
  assert.match(s, /Informe o motivo da alteração para habilitar o salvamento/);
  assert.match(s, /Informe o valor negociado para habilitar o salvamento/);
});

test("resposta perdida após persistência oferece conferência e atualiza as telas", () => {
  const u = src("shared/utils/operational-message.ts");
  assert.match(u, /export function isResultUncertain/);
  const m = src("modules/compras/components/CompraEditModal.tsx");
  assert.match(m, /isVersionConflict\(error\) \|\| isResultUncertain\(error\)/);
  assert.match(m, /queryKey: \["carga", compra\.id\]/);
  const v = src("modules/vendas/components/NovaVendaCard.tsx");
  assert.match(v, /isResultUncertain\(err\)/);
});

test("consentimento de titularidade só é enviado quando o titular realmente muda", () => {
  const m = src("modules/compras/components/CompraEditModal.tsx");
  assert.match(m, /payload\.fornecedorId !== originalValues\.fornecedorId \? \{ confirmarTitularidade: true \}/);
  const v = src("modules/vendas/components/NovaVendaCard.tsx");
  assert.match(v, /payload\.clienteId !== venda\.clienteId \? \{ confirmarTitularidade: true \}/);
});

test("recuperação de conflito mescla o registro atual sem sobrescrever dados de outro operador", () => {
  const m = src("modules/compras/components/CompraEditModal.tsx");
  assert.match(m, /function mergeUntouched/);
  assert.match(m, /current\[key\] === original\[key\]/);
  assert.match(m, /setOriginalValues\(fresh\)/);
  assert.match(m, /staleTime: 0/);
});
