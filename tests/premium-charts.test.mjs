import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";

function load(relative) {
  const file = path.resolve(relative);
  const mod = new Module(file);
  mod.require = (id) => {
    if (id === "@/shared/utils/report-period") return { getBusinessTodayYmd: () => "2026-12-14" };
    throw Error(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return mod.exports;
}
const series = load("src/shared/charts/series.ts");

test("chart periods keep every day, sum only received records and compare the previous window", () => {
  const rows = [
    { data: "2026-12-14", serie: 0, valor: 100 },
    { data: "2026-11-15", serie: 0, valor: 10 }, // first day of the 30-day window
    { data: "2026-11-14", serie: 0, valor: 7 }, // previous window
    { data: "2026-12-15", serie: 0, valor: 999 }, // future is ignored
    { data: "", serie: 0, valor: 5 },
    { data: "2026-12-10", serie: 1, valor: 3 },
  ];
  const out = series.montarSerie(rows, "30d", 2, "2026-12-14");
  assert.equal(out.pontos.length, 30);
  assert.equal(out.inicio, "2026-11-15");
  assert.deepEqual(out.totais, [110, 3]);
  assert.deepEqual(out.anteriores, [7, 0]);
  assert.equal(out.pontos.at(-1).valores[0], 100);
});

test("weekly and monthly grouping never lose or duplicate values", () => {
  const rows = Array.from({ length: 182 }, (_, i) => ({ data: new Date(Date.UTC(2026, 11, 14) - i * 86400000).toISOString().slice(0, 10), serie: 0, valor: 1 }));
  for (const [periodo, dias] of [["3m", 91], ["6m", 182]]) {
    const out = series.montarSerie(rows, periodo, 1, "2026-12-14");
    assert.equal(out.totais[0], dias);
    assert.equal(out.pontos.reduce((sum, point) => sum + point.valores[0], 0), dias);
  }
});

test("instants are bucketed by the operation's civil day", () => {
  assert.equal(series.civilDoInstante("2026-12-14T02:30:00.000Z"), "2026-12-13");
  assert.equal(series.civilDoInstante("invalid"), "");
});
