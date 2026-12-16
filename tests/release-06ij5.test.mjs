import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("entrada vai direto ao dashboard de Compras e /select-mode é só compatibilidade", () => {
  const home = read("app/page.tsx");
  assert.match(home, /setMode\("COMPRAS"\)/);
  assert.match(home, /router\.replace\("\/dashboard"\)/);
  assert.doesNotMatch(home, /router\.(push|replace)\("\/select-mode"\)/);
  const login = read("app/login/page.tsx");
  assert.match(login, /router\.replace\("\/dashboard"\)/);
  const compat = read("app/select-mode/page.tsx");
  assert.ok(compat.split("\n").length < 60);
  assert.match(compat, /router\.replace\("\/dashboard"\)/);
  assert.match(compat, /router\.replace\("\/"\)/);
  assert.doesNotMatch(compat, /handleSelect|pendingMode/);
  for (const file of ["app/dashboard/page.tsx", "app/indicadores/page.tsx", "app/visao-geral/page.tsx", "middleware.ts", "src/core/providers/client-providers.tsx"]) {
    assert.doesNotMatch(read(file), /replace\("\/select-mode"\)|redirect\(\s*new URL\("\/select-mode"/s, file);
  }
  assert.doesNotMatch(read("src/ui/layout/BottomNav.tsx"), /SELECT_MODE|seleção de módulo/i);
});

test("Últimas compras pertence a Compras e não a Vendas", () => {
  assert.equal(fs.existsSync(new URL("../src/modules/compras/components/UltimasComprasCard.tsx", import.meta.url)), true);
  assert.equal(fs.existsSync(new URL("../src/modules/vendas/components/UltimasComprasCard.tsx", import.meta.url)), false);
  assert.doesNotMatch(read("src/modules/vendas/components/VendasAdminDashboard.tsx"), /UltimasComprasCard/);
  const dashboard = read("app/dashboard/page.tsx");
  assert.match(dashboard, /<UltimasComprasCard \/>/);
  assert.ok(dashboard.indexOf("<NovoFornecedorCard />") < dashboard.indexOf("<UltimasComprasCard />"));
  assert.ok(dashboard.indexOf("<UltimasComprasCard />") < dashboard.indexOf("<ComprasPeriodoChart />"));
  const card = read("src/modules/compras/components/UltimasComprasCard.tsx");
  assert.doesNotMatch(card, /disponíveis para venda/);
});

test("card explicativo do relatório foi removido sem tocar nos filtros", () => {
  const dashboard = read("app/dashboard/page.tsx");
  assert.doesNotMatch(dashboard, /Sem status selecionado/);
  assert.match(dashboard, /<ComprasFiltersCard/);
  assert.match(dashboard, /useComprasRelatorio/);
});

test("Operações inicia recolhida e só monta a listagem ao expandir", () => {
  const dashboard = read("app/dashboard/page.tsx");
  assert.match(dashboard, /useState\(false\)/);
  assert.match(dashboard, /aria-expanded=\{operacoesAberto\}/);
  assert.match(dashboard, /aria-controls="operacoes-lista"/);
  assert.match(dashboard, /\{operacoesAberto && \(/);
  assert.ok(dashboard.indexOf("{operacoesAberto && (") < dashboard.indexOf("comprasDashboard.ultimasCompras.map"));
});

test("Novo Fornecedor usa portal, dvh, área segura e mantém o payload", () => {
  const card = read("src/modules/fornecedores/components/NovoFornecedorCard.tsx");
  assert.match(card, /createPortal\(/);
  assert.match(card, /100dvh/);
  assert.match(card, /safe-area-inset-bottom/);
  assert.match(card, /useModalFocus/);
  assert.match(card, /createFornecedor\(\{\s*nome: data\.nome,\s*sobrenome: data\.sobrenome,\s*telefone: data\.telefone,\s*estado: data\.estado,\s*observacoes: data\.observacoes,\s*\}\)/);
  const form = read("src/modules/fornecedores/components/FornecedorForm.tsx");
  assert.match(form, /Nome é obrigatório/);
  assert.match(form, /onCancel/);
});
