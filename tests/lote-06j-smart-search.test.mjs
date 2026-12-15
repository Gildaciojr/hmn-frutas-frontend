import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const source = (file) => readFile(new URL("../src/" + file, import.meta.url), "utf8");

test("06-J: busca ignora acento, caixa e ordem das palavras, e telefone casa pelos dígitos", async () => {
  const require = createRequire(import.meta.url);
  const ts = require("typescript");
  const { outputText } = ts.transpileModule(await source("shared/utils/search-match.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const mod = { exports: {} };
  new Function("module", "exports", outputText)(mod, mod.exports);
  const { matchesSearch } = mod.exports;
  assert.ok(matchesSearch("zelia nogueira", ["Zélia 259", "Nogueira"]));
  assert.ok(matchesSearch("NOGUEIRA zélia", ["Zélia 259", "Nogueira"]));
  assert.ok(matchesSearch("6298", [null, "(62) 98201-0619"]));
  assert.ok(!matchesSearch("maria", ["José Silva"]));
});

test("06-J: o seletor compartilhado carrega por lotes, sem limite fixo, e trata erro sem fechar", async () => {
  const select = await source("shared/components/SmartSelect.tsx");
  assert.match(select, /setLimit\(\(value\) => value \+ BATCH\)/);
  assert.doesNotMatch(select, /slice\(0, (10|50|100|200)\)/);
  assert.match(select, /seen\.has\(option\.id\)/);
  assert.match(select, /Tentar novamente/);
  assert.match(select, /aria-activedescendant/);
  assert.match(select, /hmn-select-sheet/);
});

test("06-J: relatório de pessoa e cadastros usam o seletor/busca compartilhados", async () => {
  const party = await source("modules/relatorios/PartyReports.tsx");
  assert.match(party, /<SmartSelect/);
  assert.doesNotMatch(party, /<select/);
  for (const file of ["modules/clientes/components/ClientesTable.tsx", "modules/fornecedores/components/FornecedoresTable.tsx"]) {
    assert.match(await source(file), /matchesSearch\(search,/);
  }
});
