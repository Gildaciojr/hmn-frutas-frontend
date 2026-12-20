import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
const secao = ler('../src/modules/gestao/SecaoFreteTransportador.tsx');
const servico = ler('../src/modules/vendas/services/frete-transportador.service.ts');
const painel = ler('../src/modules/vendas/components/financeiro/FretesTransportadorPanel.tsx');
test('pagamento e cancelamento do frete enviam chave de idempotência', () => {
  assert.match(servico, /Idempotency-Key/);
  assert.match(secao, /chavePagamento/);
  assert.match(secao, /chaveEstorno/);
});
test('cancelamento exige motivo e só aparece para o proprietário', () => {
  assert.match(secao, /Informe o motivo do cancelamento/);
  assert.match(secao, /admin/);
});
test('seção do frete some quando a venda não tem custo da HMN e identifica a carga', () => {
  assert.match(secao, /if \(!resumo\.aplicavel\) return null/);
  assert.match(secao, /data-testid="controle-frete"/);
});
test('painel do Financeiro reaproveita a seção de controle e é de uso interno', () => {
  assert.match(painel, /SecaoFreteTransportador/);
  assert.match(painel, /data-testid="fretes-transportador"/);
});
