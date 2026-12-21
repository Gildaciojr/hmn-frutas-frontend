import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
const ts = (await import('typescript')).default;
const fonte = ler('../src/shared/utils/venda-modalidade.ts').replace('import { previewMoneyDifference } from "./decimal-preview";', 'const previewMoneyDifference=(a,b,c)=>Math.round((a-b-c)*100)/100;');
const m = await import('data:text/javascript,' + encodeURIComponent(ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText));
test('valores confirmados pelo cliente: 36.920 com frete 9.432', () => {
  assert.deepEqual(m.composicaoRegraAtual('VENDA_MAIS_FRETE', 36920, 9432, 0), { valorVenda: 46352, frete: 9432, devido: 36920 });
  assert.deepEqual(m.composicaoRegraAtual('VENDA_COLOCADA', 36920, 9432, 0), { valorVenda: 36920, frete: 9432, devido: 27488 });
});
test('vendas novas usam somente Colocado e + Frete e não enviam responsabilidade', () => {
  assert.deepEqual(m.MODALIDADES_VENDA.map((o) => o.label), ['Colocado', '+ Frete']);
  const compra = ler('../src/modules/compras/initial-sale.ts');
  assert.match(compra, /novaVendaInicial: InitialSaleDraft = \{ \.\.\.emptyInitialSale, regraAtual: true \}/);
  const venda = ler('../src/modules/vendas/components/NovaVendaCard.tsx');
  assert.match(venda, /useState<ResponsabilidadeFrete \| null>\(null\)/);
  assert.doesNotMatch(venda, /Converter para a nova regra/);
});
