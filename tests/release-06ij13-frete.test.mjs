import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/shared/utils/responsabilidade-frete.ts', import.meta.url), 'utf8');
const ts = await import('typescript');
const js = ts.default.transpileModule(src.replace('import { previewMoneyDifference } from "./decimal-preview";', 'const previewMoneyDifference=(a,b,c)=>Math.round((a-b-c)*100)/100;'), { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText;
const m = await import('data:text/javascript,' + encodeURIComponent(js));
test('quatro responsabilidades com mercadoria 20.000 e frete 2.000', () => {
  assert.equal(m.previewTotalComResponsabilidade('SEM_FRETE', 20000, 0, 0), 20000);
  assert.equal(m.previewTotalComResponsabilidade('CLIENTE_PAGA_TRANSPORTADOR', 20000, 2000, 0), 20000);
  assert.equal(m.previewTotalComResponsabilidade('EMPRESA_PAGA', 20000, 2000, 0), 20000);
  assert.equal(m.previewTotalComResponsabilidade('EMPRESA_COBRA_DO_CLIENTE', 20000, 2000, 0), 22000);
});
test('custo previsto da HMN não é pagamento e só existe nas opções da empresa', () => {
  assert.equal(m.custoPrevistoDaEmpresa('EMPRESA_PAGA', 2000, 0), 2000);
  assert.equal(m.custoPrevistoDaEmpresa('EMPRESA_COBRA_DO_CLIENTE', 2000, 1500), 1500);
  assert.equal(m.custoPrevistoDaEmpresa('CLIENTE_PAGA_TRANSPORTADOR', 2000, 0), 0);
  assert.equal(m.custoPrevistoDaEmpresa('SEM_FRETE', 0, 0), 0);
});
test('interface não expõe FOB/CIF ao escolher o frete', () => {
  const comp = readFileSync(new URL('../src/shared/components/ResponsabilidadeFreteSelector.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(comp, /FOB|CIF/);
  assert.match(src, /Sem frete/);
});
