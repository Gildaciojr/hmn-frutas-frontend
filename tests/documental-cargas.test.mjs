import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(root, relative);
  if (loaded.has(filename)) return loaded.get(filename);
  const js = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = (id) =>
    id.startsWith("@/")
      ? load(`src/${id.slice(2)}.ts`)
      : id.startsWith(".")
        ? load(path.resolve(path.dirname(filename), `${id}.ts`))
        : original(id);
  mod._compile(js, filename);
  loaded.set(filename, mod.exports);
  return mod.exports;
}
const modelo = load("src/modules/documentos/cargas-report.ts");
const desenho = load("src/modules/documentos/cargas-report-pdf.ts");
const limpo = (lista) => Object.fromEntries(lista.map(([k, v]) => [k, v.replace(/ /g, " ")]));

const compra = (n, extra = {}) => ({
  id: `0000000${n}-aaaa`, numeroFolha: String(100 + n), dataCompra: "2026-12-10T00:00:00.000Z",
  placa: "HMN1D00", clienteNomeSnapshot: "Fornecedor", kgBruto: 1000.5, kgLiquido: 970.25,
  quantidadeFrutas: 90, mediaFruta: 11, precoKg: "0.87", descontoKgCalculado: 30.25,
  despesas: "0", valorTotal: "844.12", icmsNoCalculo: false,
  transacoes: [{ valor: "844.12", valorPago: "0.10", valorRestante: "844.02" }], ...extra,
});

test("resumo soma em centavos e ignora título cancelado", () => {
  const r = modelo.montarRelatorioCompras(
    [compra(1), compra(2, { transacoes: [{ valor: "844.12", statusFinanceiro: "CANCELADO" }] })],
    ["filtro"], false,
  );
  const resumo = limpo(r.resumo);
  assert.equal(resumo.Cargas, "2");
  assert.equal(resumo["Total das compras"], "R$ 1.688,24");
  assert.equal(resumo["Saldo a pagar"], "R$ 844,02");
  assert.equal(resumo["Peso líquido"], "1.940,5 kg");
  assert.equal(r.blocos[1].situacao, "Título cancelado");
  assert.equal(r.fechamento.arredondado, null);
});

test("arredondamento HALF_UP é só informativo", () => {
  assert.deepEqual(modelo.arredondarSaldo(94021.21), { saldo: 94021, diferenca: -0.21 });
  assert.deepEqual(modelo.arredondarSaldo(10.5), { saldo: 11, diferenca: 0.5 });
  assert.deepEqual(modelo.arredondarSaldo(10.49), { saldo: 10, diferenca: -0.49 });
  const r = modelo.montarRelatorioCompras([compra(1)], [], true);
  assert.equal(r.fechamento.saldo, 844.02);
  assert.equal(r.fechamento.arredondado.saldo, 844);
});

test("vendas parciais contam a carga uma vez e não duplicam peso", () => {
  const venda = (id, origem, peso) => ({
    id, compraOrigemId: origem, pesoBruto: peso, pesoLiquido: peso, valorPorKg: "1",
    valorTotal: String(peso), createdAt: "2026-12-10T00:00:00.000Z", clienteNomeSnapshot: "Cliente",
    transacoes: [{ valor: String(peso), pagamentos: [] }],
  });
  const r = modelo.montarRelatorioVendas(
    [venda("a", "c1", 100), venda("b", "c1", 200), venda("c", null, 50)], [], false,
  );
  const resumo = limpo(r.resumo);
  assert.deepEqual(
    [resumo.Vendas, resumo["Cargas de origem"], resumo["Vendas avulsas"], resumo["Peso líquido"]],
    ["3", "1", "1", "350 kg"],
  );
});

test("PDF A4 pagina sem perder blocos: 1, 8 e 40 cargas", async () => {
  for (const [n, minimo] of [[1, 1], [8, 2], [40, 8]]) {
    const itens = Array.from({ length: n }, (_, i) => compra(i, { observacoes: "x".repeat(i === 0 ? 3000 : 20) }));
    const doc = await desenho.criarPdfCargas(modelo.montarRelatorioCompras(itens, ["f"], true));
    assert.ok(doc.getNumberOfPages() >= minimo, `${n}: ${doc.getNumberOfPages()}`);
    const texto = doc.output();
    for (let i = 0; i < n; i++) assert.ok(texto.includes(`(Folha ${100 + i})`), `folha ${100 + i}`);
  }
});

test("relatório vazio é recusado", async () => {
  await assert.rejects(() => desenho.criarPdfCargas(modelo.montarRelatorioCompras([], [], false)), /Nenhum resultado/);
});
