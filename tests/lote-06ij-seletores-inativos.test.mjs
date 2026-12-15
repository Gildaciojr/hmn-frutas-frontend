import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("seletores de nova operação usam somente cadastros ativos por padrão", () => {
  const fornecedor = read("src/modules/fornecedores/components/FornecedorSelect.tsx");
  const fazenda = read("src/modules/fornecedores/components/FazendaSelect.tsx");
  const cliente = read("src/modules/clientes/components/ClienteSelect.tsx");
  assert.match(fornecedor, /contexto = "operacao"/);
  assert.match(fazenda, /contexto = "operacao"/);
  assert.match(cliente, /queryFn: getClientes,/);
  // O histórico só é consultado em contexto histórico ou para preservar o original.
  assert.match(fornecedor, /enabled: precisaHistorico/);
  assert.match(cliente, /enabled: Boolean\(preservarId\)/);
});

test("edição preserva a contraparte original inativa sem liberar outras inativas", () => {
  const fornecedor = read("src/modules/fornecedores/components/FornecedorSelect.tsx");
  const fazenda = read("src/modules/fornecedores/components/FazendaSelect.tsx");
  const cliente = read("src/modules/clientes/components/ClienteSelect.tsx");
  for (const source of [fornecedor, fazenda, cliente]) {
    assert.match(source, /idsAtivos\.has\(item\.id\) \|\| item\.id === preservarId/);
  }
  assert.match(read("src/modules/compras/components/CompraForm.tsx"), /preservarId=\{values\.fornecedorId/);
  assert.match(read("src/modules/vendas/components/NovaVendaCard.tsx"), /preservarId=\{isEditMode/);
});

test("consultas, relatórios e acordos listam ativos e inativos com identificação", () => {
  assert.match(read("src/modules/compras-relatorios/components/ComprasFiltersCard.tsx"), /contexto="historico"/);
  const party = read("src/modules/relatorios/PartyReports.tsx");
  assert.match(party, /getClientesHistoricos/);
  assert.match(party, /getFornecedoresHistoricos/);
  assert.match(party, /badge: item\.inativo \? "Inativo"/);
  const acordo = read("src/modules/acordos/NegociarSaldoDialog.tsx");
  assert.match(acordo, /getClientesHistoricos/);
  assert.match(acordo, /getFornecedoresHistoricos/);
  assert.match(read("src/modules/relatorios/AnalyticalReports.tsx"), /getClientesHistoricos/);
  assert.match(read("src/modules/vendas-relatorios/components/VendasFiltersCard.tsx"), /"Inativo"/);
});
