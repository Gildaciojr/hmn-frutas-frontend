import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import ts from 'typescript';
function load(file) {
  const filename = path.resolve(file);
  const mod = new Module(filename); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = (id) => {
    if (id.startsWith('@/') || id.startsWith('.')) {
      const target = id.startsWith('@/') ? path.resolve('src', id.slice(2)) : path.resolve(path.dirname(filename), id);
      for (const ext of ['.ts', '.tsx']) if (fs.existsSync(target + ext)) return load(target + ext);
    }
    return original(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return mod.exports;
}
const { maskWeight, maskInteger, displayWeight } = load('src/shared/utils/weight-input.ts');
const { parseDecimalInput, apiDecimalToInput, formatWeightBR } = load('src/shared/utils/decimal-input.ts');
const { matchesSearch } = load('src/shared/utils/search-match.ts');
const typed = (text) => { let v = ''; for (const ch of text) v = maskWeight(v + ch, undefined, true).value; return v; };

test('peso: digitar mostra milhar e preserva fracao; valor canonico exato', () => {
  assert.equal(typed('15870'), '15.870');
  assert.equal(parseDecimalInput(typed('15870')), 15870);
  assert.equal(typed('14552,6'), '14.552,6');
  assert.equal(parseDecimalInput('14.552,6'), 14552.6);
  assert.equal(typed('0,5'), '0,5');
  assert.equal(parseDecimalInput('0,5'), 0.5);
  assert.equal(typed('1000,75'), '1.000,75');
  assert.equal(parseDecimalInput('1.000,75'), 1000.75);
  assert.equal(typed('18500,75'), '18.500,75');
});
test('peso: colar texto agrupado ou simples da o mesmo valor; ambiguo nao e reinterpretado', () => {
  assert.equal(maskWeight('18.500').value, '18.500');
  assert.equal(maskWeight('18500').value, '18.500');
  assert.equal(maskWeight('1.234').value, '1.234');
  assert.equal(maskWeight('18.500,75').value, '18.500,75');
  // ponto decimal estilo API/EUA: mantido como digitado, a validacao acusa (NaN), nada vira 185075
  assert.equal(maskWeight('18500.75').value, '18500.75');
  assert.ok(Number.isNaN(parseDecimalInput('18500.75')));
  assert.equal(maskWeight('1.5').value, '1.5');
  assert.ok(Number.isNaN(parseDecimalInput('1.5')));
});
test('peso: edicao intermediaria, backspace e limpeza', () => {
  assert.equal(maskWeight('').value, '');
  assert.equal(maskWeight('15.87', undefined, true).value, '1.587');
  assert.equal(maskWeight('1.58', 3, true).value, '158');
  const edit = maskWeight('1.5870', 3, true); // digito inserido depois do "1."
  assert.equal(edit.value, '15.870');
  assert.equal(edit.caret, 2);
  assert.equal(maskWeight('1,').value, '1,');
});
test('origem da API vira texto de edicao sem trocar o valor', () => {
  assert.equal(displayWeight(apiDecimalToInput(18500.75)), '18.500,75');
  assert.equal(parseDecimalInput(displayWeight(apiDecimalToInput('1234'))), 1234);
  assert.equal(formatWeightBR('18500.75'), '18.500,75');
  assert.equal(parseDecimalInput(apiDecimalToInput('0.5')), 0.5);
});
test('inteiro: frutas so aceita digitos agrupados', () => {
  assert.equal(maskInteger('1800').value, '1.800');
  assert.equal(parseDecimalInput(maskInteger('1800').value), 1800);
  assert.equal(maskInteger('1.800').value, '1.800');
  assert.equal(maskInteger('12,5').value, '125');
  assert.equal(maskInteger('abc').value, '');
});
