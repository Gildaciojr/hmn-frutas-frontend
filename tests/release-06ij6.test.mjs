import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const dir = "src/modules/registro-pagamentos/";

test("Registro de Pagamentos está no menu Mais, no cabeçalho desktop e na rota protegida", () => {
  assert.match(read("src/ui/layout/BottomNav.tsx"), /REGISTRO_PAGAMENTOS[^}]*Registro de Pagamentos/);
  assert.match(read("src/ui/layout/AppHeader.tsx"), /REGISTRO_PAGAMENTOS/);
  assert.match(read("src/ui/layout/AppNavigation.tsx"), /router\.push\("\/registro-pagamentos"\)/);
  const middleware = read("middleware.ts");
  assert.match(middleware, /pathname\.startsWith\("\/registro-pagamentos"\)/);
  assert.match(middleware, /"\/registro-pagamentos\/:path\*"/);
  assert.match(read("app/registro-pagamentos/page.tsx"), /RegistroPagamentosPage/);
});

test("a baixa reutiliza o contrato canônico e não cria caminho paralelo", () => {
  const service = read(`${dir}registro-pagamentos.service.ts`);
  assert.match(service, /registrarPagamentoFinanceiro/);
  assert.doesNotMatch(service, /api\.post/);
  assert.match(service, /\/financeiro\/receber/);
  assert.match(service, /\/financeiro\/pagar/);
  assert.match(service, /\/financeiro\/transacao\/\$\{transacaoId\}\/pagamentos/);
  const financial = read("src/modules/vendas/services/financeiro.service.ts");
  assert.match(financial, /guardedPayment\(`\/financeiro\/transacao\/\$\{transacaoId\}\/pagamento`/);
  for (const file of ["registro-pagamentos.service.ts", "operacoes.ts", "PagamentoPanel.tsx", "RegistroPagamentosPage.tsx"]) {
    const source = read(`${dir}${file}`);
    assert.doesNotMatch(source, /:\s*any\b|as any|as unknown as/, file);
  }
});

test("o painel exige revisão, reconfere saldo/versão e bloqueia envio repetido", () => {
  const panel = read(`${dir}PagamentoPanel.tsx`);
  assert.match(panel, /Revisar \$\{verbo\}/);
  assert.match(panel, /Confirmar recebimento/);
  assert.match(panel, /Confirmar pagamento/);
  assert.match(panel, /async function conferir\(\)/);
  assert.match(panel, /await conferir\(\)/);
  assert.match(panel, /travado\.current/);
  assert.match(panel, /Boolean\(pendente\)/);
  assert.match(panel, /não reenvie/i);
  assert.match(panel, /bloqueioDoTitulo/);
  assert.match(panel, /Abrir Financeiro › Acordos/);
  assert.ok(panel.indexOf("registrarPagamentoTitulo(") > panel.indexOf("async function confirmar()"));
  assert.doesNotMatch(panel.slice(0, panel.indexOf("async function confirmar()")), /registrarPagamentoTitulo\(/);
  // A lista de formas passou a ser única (06IJ.17); o painel continua oferecendo as mesmas.
  assert.match(panel, /FORMAS_PAGAMENTO\.map\(/);
  const formas = read("src/shared/utils/formas-pagamento.ts");
  for (const forma of ["PIX", "DINHEIRO", "TRANSFERENCIA", "CHEQUE"]) assert.match(formas, new RegExp(`"${forma}"`));
});

test("atualização pós-pagamento é direcionada, sem limpar todo o cache", () => {
  const service = read(`${dir}registro-pagamentos.service.ts`);
  for (const chave of ["financeiro-resumo", "financeiro-fluxo", "cliente-historico", "fornecedor-financeiro", "compras-dashboard", "admin-dashboard"])
    assert.match(service, new RegExp(`"${chave}"`));
  assert.doesNotMatch(service, /invalidateQueries\(\)/);
});

test("pesquisa por placa normalizada, quitadas somente leitura e modos separados", () => {
  const ops = read(`${dir}operacoes.ts`);
  assert.match(ops, /normalizarPlaca/);
  assert.match(ops, /replace\(\/\[\^A-Z0-9\]\/g, ""\)/);
  assert.match(ops, /"ACORDO" \| "QUITADO" \| "CANCELADO"/);
  const page = read(`${dir}RegistroPagamentosPage.tsx`);
  assert.match(page, /Receber de cliente/);
  assert.match(page, /Pagar fornecedor/);
  assert.match(page, /Quitadas/);
  assert.match(page, /SmartSelect/);
  assert.match(page, /Há dados preenchidos/);
});

test("06IJ.7: edição de compra exige motivo visível junto ao botão e envia adiantamento zerado", () => {
  const form = fs.readFileSync("src/modules/compras/components/CompraForm.tsx", "utf8");
  const modal = fs.readFileSync("src/modules/compras/components/CompraEditModal.tsx", "utf8");
  assert.match(form, /motivoObrigatorio/);
  assert.match(form, /\(motivo\.trim\(\)\.length > 0\)|motivo\.trim\(\)\.length > 0/);
  assert.match(form, /errorMessage && <p role="alert"/);
  assert.match(form, /mode === "edit" && originalValues && parseMoneyInput\(originalValues\.icmsOutros\) > 0 \? 0/);
  assert.match(modal, /motivoAlteracao: motivo\.trim\(\) \|\| undefined/);
  assert.doesNotMatch(modal, /setMotivoAlteracao/);
});

test("06IJ.7: modalidade de venda — seletor, fórmulas e payload preservam o persistido", () => {
  const util = fs.readFileSync("src/shared/utils/venda-modalidade.ts", "utf8");
  const card = fs.readFileSync("src/modules/vendas/components/NovaVendaCard.tsx", "utf8");
  const step = fs.readFileSync("src/modules/compras/components/VendaInicialStep.tsx", "utf8");
  const sale = fs.readFileSync("src/modules/compras/initial-sale.ts", "utf8");
  assert.match(util, /previewMoneyDifference\(mercadoria, -frete, adiantamento\)/);
  assert.match(util, /Colocado/);
  assert.match(util, /\+ Frete/);
  assert.match(card, /modalidadeOuPadrao\(venda\.modalidadeVenda\)/);
  assert.match(card, /!isEditMode \|\| modalidadeAlterada \? \{ modalidadeVenda: modalidade \}/);
  assert.match(card, /Recalcular ou Negociar/);
  assert.match(card, /<ModalidadeVendaSelector/);
  assert.match(step, /<ModalidadeVendaSelector/);
  assert.match(sale, /previewTotalVenda\(draft\.modalidade/);
  assert.doesNotMatch(util + card, /\bany\b\s*[;,)=]|as any/);
});

test("06IJ.7: indicadores de Compras — ver mais, cards clicáveis e destinos existentes", () => {
  const page = fs.readFileSync("app/dashboard/page.tsx", "utf8");
  const kpi = fs.readFileSync("src/ui/dashboard/KpiCard.tsx", "utf8");
  const card = fs.readFileSync("src/modules/compras-relatorios/components/ComprasFiltersCard.tsx", "utf8");
  assert.match(kpi, /<button type="button" onClick=\{onClick\}/);
  assert.match(page, /aria-expanded=\{indicadoresAbertos\}/);
  assert.match(page, /inert=\{!indicadoresAbertos\}/);
  assert.match(page, /irPara\("ESTOQUE"\)/);
  assert.match(page, /irPara\("FORNECEDORES"\)/);
  assert.match(page, /setPeriodoExterno\(\{ preset: "today" \}\)/);
  assert.match(page, /setOperacoesAberto\(true\)/);
  assert.match(page, /id="relatorio-compras"/);
  assert.match(page, /\{dialogoNavegacao\}/);
  assert.match(card, /getPeriodPreset\(externalPeriod\.preset\)/);
  assert.doesNotMatch(page + kpi + card, /as any|: any\b/);
});

test("06IJ.8: histórico de vendas do cliente, menu Mais ações e frutas vendidas", () => {
  const card = fs.readFileSync("src/modules/clientes/components/ClienteVendaCard.tsx", "utf8");
  const modal = fs.readFileSync("src/modules/clientes/components/ClienteModal.tsx", "utf8");
  const acoes = fs.readFileSync("src/modules/gestao/OperacaoHistoricoAcoes.tsx", "utf8");
  const venda = fs.readFileSync("src/modules/vendas/components/NovaVendaCard.tsx", "utf8");
  assert.match(modal, /<ClienteVendaCard/);
  assert.match(card, /FileText/);
  assert.match(card, /Wallet/);
  assert.match(card, /valorRestante/);
  assert.match(card, /onReceber/);
  assert.match(acoes, /aria-expanded=\{menu\}/);
  assert.match(acoes, /<OperacaoGestao/);
  assert.match(venda, /Frutas na compra de origem/);
  assert.match(venda, /aria-label="Quantidade de frutas vendidas"/);
  assert.doesNotMatch(card + acoes, /as any|: any\b|@ts-ignore/);
});
