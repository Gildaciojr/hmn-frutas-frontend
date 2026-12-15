import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const source = (file) => readFile(new URL("../src/" + file, import.meta.url), "utf8");

test("06-H: comandos do acordo usam intenção durável e nunca criam outra sobre resultado incerto", async () => {
  const acordos = await source("modules/acordos/acordos.ts");
  assert.match(acordos, /durableCreation<\{ id: string \}>\(recurso, payload\)/);
  assert.match(acordos, /resolvePendingCreation\(recurso\)/);
  assert.doesNotMatch(acordos, /api\.post/);
});

test("06-H: confirmar acordo e pagamento exige aceite explícito", async () => {
  const dialog = await source("modules/acordos/NegociarSaldoDialog.tsx");
  const panel = await source("modules/acordos/AcordosPanel.tsx");
  assert.match(dialog, /disabled=\{!confirmado \|\| ocupado\}/);
  assert.match(dialog, /window\.confirm\("Descartar/);
  assert.match(panel, /Confirmo que este dinheiro foi realmente pago/);
  assert.match(panel, /pago === 0 &&/);
});

test("06-H: vencimento opcional da compra preserva o valor quando não editado", async () => {
  const form = await source("modules/compras/components/CompraForm.tsx");
  assert.match(form, /values\.vencimento === originalValues\?\.vencimento\s*\? undefined : values\.vencimento \|\| null/);
});

test("06-H: Relatório de Cargas informa o saldo em acordo sem ratear entre cargas", async () => {
  const require = createRequire(import.meta.url);
  const ts = require("typescript");
  const { outputText } = ts.transpileModule(await source("modules/documentos/cargas-report.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const mod = { exports: {} };
  const periodo = { formatOperationalDate: (v) => v, getBusinessTodayYmd: () => "2026-12-14" };
  new Function("module", "exports", "require", outputText)(mod, mod.exports, () => periodo);
  const compra = (id) => ({
    id: id.repeat(8),
    valorTotal: 1000,
    fornecedorId: "supplier",
    dataCompra: "2026-12-01",
    kgBruto: 10,
    kgLiquido: 10,
    quantidadeFrutas: 1,
    mediaFruta: 10,
    precoKg: 100,
    descontoKgCalculado: 0,
    transacoes: [{ valor: 1000, valorPago: 0, valorRestante: 0, statusFinanceiro: "PENDENTE", substituidaPorAcordoId: "abcdef12-0000" }],
  });
  const relatorio = mod.exports.montarRelatorioCompras([compra("a"), compra("b")], [], false, [
    { id: "abcdef12-0000", tipo: "SAIDA", contraparteId: "supplier", estado: "ATIVO", saldoOriginal: 2000, valorAcordado: 1980, desconto:20, acrescimo:0, titulo: { valorRestante: 1980, valorPago:0 }, titulos: ["a","b"].map(id=>({transacaoId:id,transacao:{compra:{id:id.repeat(8)}}})) },
  ]);
  const resumo = Object.fromEntries(relatorio.resumo);
  assert.match(resumo["Saldo efetivo consolidado"], /1\.980,00$/);
  assert.match(resumo["Saldo fora dos acordos"], /0,00$/);
  for (const bloco of relatorio.blocos) {
    assert.equal(Object.fromEntries(bloco.campos)["Saldo no acordo"], "ABCDEF12");
  }
});
