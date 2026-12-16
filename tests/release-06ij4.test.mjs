import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const dir = "src/modules/fornecedores/components";

test("modal financeiro do fornecedor usa portal, dvh e área segura (sem ficar sob a navegação)", () => {
  const source = read(`${dir}/FornecedorFinanceiroModal.tsx`);
  assert.match(source, /createPortal\(/);
  assert.match(source, /document\.body/);
  assert.match(source, /100dvh/);
  assert.match(source, /safe-area-inset-bottom/);
  assert.match(source, /role="dialog"/);
  assert.match(source, /useModalFocus/);
  assert.doesNotMatch(source, /z-\[99999\]/);
});

test("financeiro do fornecedor preserva payload, campos e proteção contra envio repetido", () => {
  const source = read(`${dir}/FornecedorFinanceiroModal.tsx`);
  assert.match(source, /registrarPagamentoFornecedor\(\{\s*valor: valorNumerico,\s*formaPagamento,/);
  for (const forma of ["PIX", "DINHEIRO", "TRANSFERENCIA", "BOLETO", "CHEQUE", "PROMISSORIA", "OUTRO"]) assert.match(source, new RegExp(`value="${forma}"`));
  assert.match(source, /disabled=\{registrandoPagamento\}/);
  assert.match(source, /Number\(financeiro\?\.resumo\.totalVencido \?\? 0\)/);
});

test("modal do fornecedor mantém as quatro abas, ações e formulários existentes", () => {
  const source = read(`${dir}/FornecedorModal.tsx`);
  for (const label of ["Dados", "Fazendas", "Resumo", "Histórico"]) assert.match(source, new RegExp(`label="${label}"`));
  for (const item of ["CadastroAcoes", "FornecedorForm", "FazendaForm", "FornecedorHistorico", "handleUpdateFornecedor", "handleCreateFazenda", "handleUpdateFazenda"]) assert.match(source, new RegExp(item));
  assert.match(source, /z-\[300\]/);
  assert.match(source, /100dvh/);
});
