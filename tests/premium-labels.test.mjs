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
const labels = load("src/shared/utils/enum-label.ts");

test("API enums are shown in Portuguese and unknown values are preserved", () => {
  assert.equal(labels.enumLabel("TRANSFERENCIA"), "Transferência");
  assert.equal(labels.enumLabel("PENDENTE"), "Pendente");
  assert.equal(labels.enumLabel("NOVO_VALOR"), "NOVO_VALOR");
});
