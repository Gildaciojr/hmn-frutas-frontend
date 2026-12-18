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
const pagamento = () => load("src/modules/registro-pagamentos/pagamento-cargas.service.ts");
const manual = () => load("src/modules/vendas/services/lancamento-manual.service.ts");
const corpoPagamento = { tipo: "SAIDA", contraparteId: "f", itens: [], formaPagamento: "PIX", pagoEm: "2026-12-18T10:00:00.000Z", confirmacao: true };
const resumo = { contraparte: "Fornecedor", totalCentavos: 1000, quantidade: 1 };
const titulo = { id: "t", tipo: "SAIDA", valor: "1234.56", descricao: "Frete" };
const recusa = (status) => ({ response: { status, data: { message: "Recusado" } } });

test("valor em reais no formato brasileiro, sem aceitar o que o servidor recusaria", () => {
  const { lerValorEmReais } = load("src/shared/utils/money-input.ts");
  for (const [texto, valor] of [["1.234,56", 1234.56], ["15.000,50", 15000.5], ["15000", 15000], ["0,01", 0.01]])
    assert.deepEqual(lerValorEmReais(texto), { valor }, texto);
  for (const texto of ["", "0", "0,001", "-5", "abc", "1.23,4", "99999999999"])
    assert.equal(typeof lerValorEmReais(texto).erro, "string", texto);
});

test("lançamento manual: resposta perdida mantém a chave e o reenvio não cria outro", async () => {
  const { localStorage } = navegador();
  const s = manual();
  const chaves = [];
  post = async (_r, _b, c) => { chaves.push(c.headers["Idempotency-Key"]); throw new Error("Network Error"); };
  const corpo = { tipo: "SAIDA", valor: 1234.56, descricao: "Frete" };
  await assert.rejects(s.registrarLancamento(corpo), /Network/);
  await assert.rejects(s.registrarLancamento(corpo), /aguardando conferência/);
  await assert.rejects(s.descartarLancamento(), /Aguarde/);
  post = async (_r, _b, c) => { chaves.push(c.headers["Idempotency-Key"]); return { data: { success: true, data: titulo } }; };
  assert.equal((await s.reenviarLancamento()).id, "t");
  assert.equal(chaves.length, 2);
  assert.equal(chaves[0], chaves[1]);
  assert.equal(localStorage.m.size, 0);
  await s.registrarLancamento(corpo);
  assert.notEqual(chaves[2], chaves[1]);
});

test("recusa da repetição não apaga a intenção; recusa do primeiro envio libera", async () => {
  const casos = [
    [pagamento, (s) => s.registrarPagamentoCargas(corpoPagamento, resumo), (s) => s.reenviarPagamentoCargas()],
    [manual, (s) => s.registrarLancamento({ tipo: "SAIDA", valor: 1 }), (s) => s.reenviarLancamento()],
  ];
  for (const [servico, registrar, reenviar] of casos) {
    for (const status of [400, 401, 403, 409]) {
      const { localStorage } = navegador();
      const s = servico();
      post = async () => { throw recusa(status); };
      await assert.rejects(registrar(s));
      assert.equal(localStorage.m.size, 0, `primeiro ${status}`);
      post = async () => { throw new Error("Network Error"); };
      await assert.rejects(registrar(s));
      post = async () => { throw recusa(status); };
      await assert.rejects(reenviar(s));
      assert.equal(localStorage.m.size, 1, `repetição ${status}`);
    }
  }
});

test("cargas exigem sessão na condição e no matcher", () => {
  const codigo = fs.readFileSync("middleware.ts", "utf8");
  assert.match(codigo, /pathname === "\/cargas"/);
  assert.match(codigo, /pathname\.startsWith\("\/cargas\/"\)/);
  assert.match(codigo, /"\/cargas\/:path\*"/);
});

test("lançamento manual atualiza o financeiro pelo mecanismo compartilhado", () => {
  assert.match(src("modules/vendas/components/FinanceiroModal.tsx"), /atualizarAposPagamento/);
  const chaves = src("modules/registro-pagamentos/registro-pagamentos.service.ts");
  for (const chave of ["financeiro-resumo", "financeiro-fluxo", "admin-dashboard", "registro-pagamentos", "gestao-resumo", "gestao-cadastro"])
    assert.match(chaves, new RegExp(`"${chave}"`), chave);
  assert.doesNotMatch(chaves, /"gestao-operacao"/);
});

test("clientes e fornecedores têm Editar, Excluir e Restaurar, com exclusão definitiva ou histórico preservado", () => {
  const dialogo = src("modules/gestao/ExcluirCadastro.tsx");
  for (const texto of ["Excluir definitivamente este cadastro?", "Esta operação não poderá ser desfeita.", "Este cadastro possui histórico comercial. Ele será retirado das novas operações, mas seu histórico e suas obrigações financeiras serão preservados.", "Confirmar exclusão", "Cancelar", "Restaurar cadastro", "Saldo pendente"])
    assert.ok(dialogo.includes(texto), texto);
  for (const tela of ["modules/clientes/components/ClientesTable.tsx", "modules/fornecedores/components/FornecedoresTable.tsx"]) {
    assert.match(src(tela), /<CadastroBotoes/);
    assert.match(src(tela), /<ExcluirCadastro/);
  }
});

test("exclusão definitiva é enviada por caminho próprio e nunca para fazenda", () => {
  const { isGestaoResource } = load("src/shared/utils/durable-creation.ts");
  const id = "00000000-0000-4000-8000-0000000000c1";
  for (const tipo of ["CLIENTE", "FORNECEDOR"])
    assert.equal(isGestaoResource(`/gestao/cadastros/${tipo}/${id}/exclusao-definitiva`), true, tipo);
  assert.equal(isGestaoResource(`/gestao/cadastros/FAZENDA/${id}/exclusao-definitiva`), false);
  assert.equal(isGestaoResource(`/gestao/cadastros/FAZENDA/${id}/situacao`), true);
  const dialogo = src("modules/gestao/ExcluirCadastro.tsx");
  assert.match(dialogo, /vinculos\?\.exclusaoDefinitiva \? "DEFINITIVA" : "EXCLUIR"/);
  assert.match(dialogo, /enabled: !apagando && feito !== "DEFINITIVA"/);
});
