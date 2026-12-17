import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("modal único de gestão: decisões independentes, resumo antes de confirmar e sem window.confirm", () => {
  const s = src("modules/gestao/GerenciarOperacao.tsx");
  assert.doesNotMatch(s, /window\.confirm|\bconfirm\(/);
  for (const t of ["Devolver ao estoque", "Cancelar sem devolver", "Encerrar saldo pendente", "Manter saldo em aberto", "Devolver ao fornecedor", "Manter a mercadoria no estoque"]) assert.match(s, new RegExp(t));
  for (const m of ["Correção de cadastro", "Divergência de mercadoria", "Renegociação", "Inadimplência", "Erro de lançamento", "Devolução de mercadoria", "Outro motivo"]) assert.match(s, new RegExp(m));
  assert.match(s, /Confira antes de continuar/);
  assert.match(s, /Voltar/);
  assert.match(s, /retornoEstoque: fisica/);
  assert.match(s, /saldoFinanceiro/);
  assert.match(s, /safe-area-inset-bottom/);
  // Nenhuma decisão destrutiva pré-selecionada.
  assert.match(s, /useState<Fisica \| "">\(""\)/);
  assert.match(s, /useState<SaldoDecisao \| "">\(""\)/);
});

test("OperacaoGestao abre o resumo de gestão e preserva versionamento e idempotência", () => {
  const s = src("modules/gestao/GestaoRegistro.tsx");
  assert.match(s, /\/resumo/);
  assert.match(s, /GerenciarOperacao/);
  assert.match(s, /Gerenciar \{tipo\}/);
  const d = src("shared/utils/durable-creation.ts");
  assert.match(d, /encerrar-saldo/);
  assert.match(d, /COMPRA_BAIXAR_SALDO/);
  assert.match(d, /VENDA_BAIXAR_SALDO/);
});

test("pagamentos deixam de bloquear a correção na tela; edição exige confirmação explícita", () => {
  assert.doesNotMatch(src("modules/fornecedores/components/FornecedorHistorico.tsx"), /Edição bloqueada/);
  assert.match(src("modules/gestao/AvisoPagamentosEdicao.tsx"), /Entendo e confirmo a correção/);
  assert.match(src("modules/vendas/components/NovaVendaCard.tsx"), /confirmarComPagamentos: true/);
  assert.match(src("modules/compras/components/CompraEditModal.tsx"), /confirmarComPagamentos: true/);
});

test("saldo mantido de operação cancelada continua recebível; saldo encerrado não recebe", () => {
  const o = src("modules/registro-pagamentos/operacoes.ts");
  assert.doesNotMatch(o, /venda\?\.status === "CANCELADA" \|\| t\.compra\?\.status === "CANCELADA"\) return "CANCELADO"/);
  assert.match(o, /return "BAIXADO"/);
  assert.match(o, /Operação cancelada \(saldo mantido\)/);
  assert.match(src("shared/utils/enum-label.ts"), /BAIXADO: "Saldo encerrado"/);
});

test("troca de titular com pagamentos exige confirmação explícita e é informada ao usuário", () => {
  assert.match(src("modules/gestao/AvisoPagamentosEdicao.tsx"), /não são transferidos/);
  assert.match(src("modules/vendas/components/NovaVendaCard.tsx"), /confirmarTitularidade: true/);
  assert.match(src("modules/compras/components/CompraEditModal.tsx"), /confirmarTitularidade: true/);
  assert.match(src("modules/vendas-relatorios/services/vendas-relatorios.service.ts"), /incluirSaldoEmAberto/);
});
