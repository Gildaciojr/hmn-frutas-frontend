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
const sale = load('src/modules/compras/initial-sale.ts');
const painel = load('src/modules/painel/painel-data.ts');
const { matchesSearch } = load('src/shared/utils/search-match.ts');

test('venda inicial: liquido, mercadoria e frete como na tela de venda', () => {
  const t = sale.initialSaleTotals({ ...sale.emptyInitialSale, ativa: true, pesoBruto: '5.000', pesoDesconto: '100', preco: '2,20', frete: '300' });
  assert.equal(t.pesoLiquido, 4900); assert.equal(t.mercadoria, 4900 * 2.2); assert.equal(t.total, 4900 * 2.2 - 300);
  assert.ok(Number.isNaN(sale.typedNumber('abc')));
});
test('venda inicial: ICMS informado e descontado junto com o frete', () => {
  const t = sale.initialSaleTotals({ ...sale.emptyInitialSale, ativa: true, pesoBruto: '5.000', pesoDesconto: '100', preco: '2,20', frete: '300', icms: '150,50' });
  assert.equal(t.icms, 150.5); assert.equal(t.total, 4900 * 2.2 - 300 - 150.5);
});

test('venda inicial: pendencias e peso acima da carga', () => {
  assert.deepEqual(sale.initialSalePending(sale.emptyInitialSale, 1000), []);
  const missing = sale.initialSalePending({ ...sale.emptyInitialSale, ativa: true, pesoBruto: '2.000' }, 1000);
  assert.ok(missing.includes('Peso da venda acima do peso da carga')); assert.ok(missing.includes('Cliente da venda'));
});
test('estoque: saldo segue o criterio do servidor, sem erro de ponto flutuante', () => {
  const lista = painel.movimentos({
    compras: [{ id: 'c', dataCompra: '2026-12-01', kgBruto: 1000.1, valorTotal: '1', numeroFolha: '1' }],
    vendas: [{ id: 'v', dataVenda: '2026-12-02', pesoBruto: 100.2, valorTotal: '1', compraOrigemId: null, numeroPedido: '1' }],
    perdas: [{ id: 'p', dataOperacional: '2026-12-03', pesoBruto: 0.3, estado: 'EFETIVA', compraOrigemId: 'c' }, { id: 'r', dataOperacional: '2026-12-03', pesoBruto: 50, estado: 'REVERTIDA', compraOrigemId: 'c' }],
  });
  const totais = painel.totaisEstoque(lista);
  assert.equal(painel.fromMg(totais.saldo), 899.6); assert.equal(painel.fromMg(totais.vendasAvulsas), 100.2); assert.equal(painel.fromMg(totais.revertidas), 50);
  assert.equal(painel.evolucaoEstoque(lista, '30d', '2026-12-14').at(-1).valores[0], 899.6);
});
test('busca ignora acento e encontra telefone por digitos', () => {
  assert.ok(matchesSearch('sitio boa', ['Sítio Boa Colheita']));
  assert.ok(matchesSearch('88880001', ['(62) 98888-0001']));
  assert.ok(!matchesSearch('zzz', ['Agro']));
});
