import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const src = (file) => fs.readFileSync(`src/${file}`, "utf8");
let post, get;
function load(relative) {
  const base = path.resolve(relative);
  const file = [base, `${base}.ts`, `${base}.tsx`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  const original = mod.require.bind(mod);
  mod.require = (id) => {
    if (id === "@/core/http/api") return { api: { post: (...a) => post(...a), get: (...a) => get(...a) } };
    if (id.startsWith("@/")) return load(`src/${id.slice(2)}`);
    if (id.startsWith(".")) return load(path.resolve(path.dirname(file), id));
    return original(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
  return mod.exports;
}
const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
};
function navegador() {
  const sessionStorage = memoria(), localStorage = memoria();
  sessionStorage.setItem("auth_token", "x." + Buffer.from(JSON.stringify({ sub: "ator-A" })).toString("base64url") + ".x");
  global.window = { crypto: webcrypto, atob: (v) => Buffer.from(v, "base64").toString(), sessionStorage, localStorage, dispatchEvent: () => true, addEventListener() {}, removeEventListener() {} };
  return { sessionStorage, localStorage };
}
const op = (id, saldo, extra = {}) => ({ key: id, bloqueio: null, titulo: { id, valorRestante: saldo, revisao: 2, updatedAt: "2026-12-18T10:00:00.000Z", ...extra } });
const servico = () => load("src/modules/registro-pagamentos/pagamento-cargas.service.ts");
const selecao = load("src/modules/registro-pagamentos/selecao-cargas.ts");
const corpo = { tipo: "SAIDA", contraparteId: "f", itens: [], formaPagamento: "PIX", pagoEm: "2026-12-18T10:00:00.000Z", confirmacao: true };
const resumo = { contraparte: "Fornecedor", totalCentavos: 1000, quantidade: 1 };
const registrada = { id: "k", tipo: "SAIDA", total: "10.00", itens: [], contraparte: "Fornecedor" };

test("quitar usa o saldo exato de cada carga marcada", () => {
  const r = selecao.calcularSelecao([{ operacao: op("A", "10000.00"), valorTxt: "" }, { operacao: op("C", "20000.10"), valorTxt: "" }], "QUITAR");
  assert.deepEqual(r.itens.map((i) => [i.valor, i.restante]), [[1000000, 0], [2000010, 0]]);
  assert.equal(r.total, 3000010);
  assert.ok(r.valida);
});

test("parcial: cada carga tem o próprio valor e nada é rateado", () => {
  const itens = (a, c) => [{ operacao: op("A", "10000.00"), valorTxt: a }, { operacao: op("C", "20000.00"), valorTxt: c }];
  const r = selecao.calcularSelecao(itens("400000", "800000"), "PARCIAL");
  assert.deepEqual(r.itens.map((i) => [i.valor, i.restante]), [[400000, 600000], [800000, 1200000]]);
  assert.equal(r.total, 1200000);
  for (const [a, c] of [["400000", ""], ["0", "800000"], ["1000001", "1"]]) assert.equal(selecao.calcularSelecao(itens(a, c), "PARCIAL").valida, false);
  assert.equal(selecao.calcularSelecao([], "QUITAR").valida, false);
});

test("o envio contém somente as cargas marcadas, com revisão e valor próprios", () => {
  const r = selecao.calcularSelecao([{ operacao: op("A", "10.01"), valorTxt: "" }], "QUITAR");
  const c = selecao.montarCorpo("SAIDA", "f", r.itens, { forma: "PIX", pagoEm: new Date("2026-12-18T10:00:00Z"), observacoes: "  " });
  assert.deepEqual(c.itens, [{ transacaoId: "A", revisao: 2, updatedAt: "2026-12-18T10:00:00.000Z", valor: 10.01 }]);
  assert.ok(!("valor" in c) && !("observacoes" in c));
});

test("períodos usam o dia civil do Brasil", () => {
  const agora = new Date("2026-12-18T01:00:00Z");
  assert.deepEqual(selecao.intervaloDoPeriodo("HOJE", "", "", agora), { inicio: "2026-12-17", fim: "2026-12-17" });
  assert.deepEqual(selecao.intervaloDoPeriodo("7", "", "", agora), { inicio: "2026-12-11", fim: "2026-12-17" });
  assert.deepEqual(selecao.intervaloDoPeriodo("TODAS", "x", "y", agora), {});
  assert.deepEqual(selecao.intervaloDoPeriodo("PERIODO", "2026-01-01", "", agora), { inicio: "2026-01-01" });
});

test("resposta perdida: mantém a mesma chave, confere e nunca cria segunda operação", async () => {
  const { localStorage } = navegador();
  const s = servico();
  const chaves = [];
  post = async (_r, _b, c) => { chaves.push(c.headers["Idempotency-Key"]); throw new Error("Network Error"); };
  await assert.rejects(s.registrarPagamentoCargas(corpo, resumo), /Network/);
  assert.ok(s.lerPendencia(s.pendenciaSnapshot()));
  await assert.rejects(s.registrarPagamentoCargas(corpo, resumo), /aguardando conferência/);
  get = async () => ({ data: { data: { registrada: false, operacao: null } } });
  assert.equal(await s.conferirPagamentoCargas(), null);
  assert.ok(s.lerPendencia(s.pendenciaSnapshot()));
  await assert.rejects(s.descartarPagamentoCargas(), /Aguarde/);
  post = async (_r, _b, c) => { chaves.push(c.headers["Idempotency-Key"]); return { data: { success: true, data: registrada } }; };
  assert.equal((await s.reenviarPagamentoCargas()).total, "10.00");
  assert.equal(chaves.length, 2);
  assert.equal(chaves[0], chaves[1]);
  assert.equal(localStorage.m.size, 0);
});

test("conferência encontra o pagamento já registrado e libera o próximo", async () => {
  navegador();
  const s = servico();
  post = async () => { throw { response: { status: 504 } }; };
  await assert.rejects(s.registrarPagamentoCargas(corpo, resumo));
  get = async () => ({ data: { data: { registrada: true, operacao: registrada } } });
  assert.equal((await s.conferirPagamentoCargas()).id, "k");
  assert.equal(s.pendenciaSnapshot(), "");
});

test("recusa confirmada não bloqueia os próximos pagamentos, nos dois fluxos", async () => {
  const { sessionStorage, localStorage } = navegador();
  const s = servico(), antigo = load("src/shared/utils/payment-recovery.ts");
  const rota = "/financeiro/transacao/00000000-0000-4000-8000-000000000005/pagamento";
  get = async () => ({ data: { data: { pagamentos: [] } } });
  for (const status of [400, 401, 403, 404, 409, 422]) {
    post = async () => { throw { response: { status, data: { message: "Recusado" } } }; };
    await assert.rejects(s.registrarPagamentoCargas(corpo, resumo));
    await assert.rejects(antigo.guardedPayment(rota, { valor: 1, formaPagamento: "PIX" }));
    assert.equal(localStorage.m.size, 0);
    assert.equal(antigo.paymentSnapshot(), "");
  }
  for (const erro of [new Error("rede"), { response: { status: 500, data: { message: "x" } } }, { response: { status: 408, data: { message: "x" } } }, { response: { status: 404, data: "<html>" } }]) {
    assert.equal(antigo.recusaDefinitiva(erro), false);
  }
  assert.equal(sessionStorage.m.size, 1);
});

test("nenhuma tela envia valor solto para distribuição entre cargas do fornecedor", () => {
  const telas = fs.readdirSync("src", { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"));
  for (const tela of telas) assert.doesNotMatch(src(tela), /registrarPagamentoFornecedor\(/, tela);
  assert.match(src("modules/vendas/components/financeiro/FinanceiroDashboard.tsx"), /<AcoesPagamento \/>/);
  assert.match(src("modules/clientes/components/ClienteModal.tsx"), /<AcoesPagamento modos=\{\["RECEBER"\]\}/);
});

test("após salvar a edição, compra e venda oferecem o romaneio do registro persistido", () => {
  for (const arquivo of ["modules/compras/components/CompraEditModal.tsx", "modules/vendas/components/VendaEditModal.tsx"]) {
    const s = src(arquivo);
    assert.match(s, /<OperacaoSalva operacao=\{salva\} onEditar=\{editarNovamente\}/);
    assert.match(s, /\$\{edicao\}/);
  }
  const camada = (arquivo) => Number(/fixed\s+inset-0\s+z-\[(\d+)\]/.exec(src(arquivo))[1]);
  const romaneio = camada("shared/components/RomaneioModal.tsx");
  for (const arquivo of ["modules/compras/components/CompraEditModal.tsx", "modules/vendas/components/VendaEditModal.tsx", "modules/registro-pagamentos/PagamentoCargasModal.tsx"]) assert.ok(romaneio > camada(arquivo), arquivo);
});

test("cliente da venda entra na mescla de conflito: adota ou pergunta, nunca sobrescreve", () => {
  const { reconciliar } = load("src/shared/utils/reconcile.ts");
  assert.equal(reconciliar({ clienteId: "1" }, { clienteId: "1" }, { clienteId: "2" }).mesclado.clienteId, "2");
  assert.deepEqual(reconciliar({ clienteId: "1" }, { clienteId: "3" }, { clienteId: "2" }).conflitos, [{ campo: "clienteId", local: "3", servidor: "2" }]);
  const s = src("modules/vendas/components/NovaVendaCard.tsx");
  assert.match(s, /clienteId: v\.clienteId \?\? ""/);
  assert.match(s, /clienteId: cliente\?\.id \?\? ""/);
});

test("seletores abrem por cima das janelas de edição", () => {
  const camada = (arquivo) => Math.max(...[...src(arquivo).matchAll(/z-\[(\d+)\]/g)].map((m) => Number(m[1])));
  const edicao = Math.max(camada("modules/vendas/components/VendaEditModal.tsx"), camada("modules/compras/components/CompraEditModal.tsx"));
  assert.ok(camada("shared/components/SmartSelect.tsx") > edicao);
  assert.ok(camada("modules/vendas/components/CargaOrigemPicker.tsx") > edicao);
});

test("resumos de fornecedores só são buscados para linhas visíveis e falha de fundo não fecha a edição", () => {
  const t = src("modules/fornecedores/components/FornecedoresTable.tsx");
  assert.match(t, /new IntersectionObserver/);
  assert.match(t, /useFornecedorResumo\(fornecedor\.id, visivel\)/);
  assert.match(src("modules/fornecedores/hooks/useFornecedores.ts"), /enabled: !!fornecedorId && visivel/);
  const h = src("modules/fornecedores/components/FornecedorHistorico.tsx");
  assert.match(h, /if \(!data\) \{/);
  assert.doesNotMatch(h, /if \(error \|\| !data\)/);
  assert.match(h, /podem estar desatualizados/);
});
