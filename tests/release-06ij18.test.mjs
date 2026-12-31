import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const ler = (file) => fs.readFileSync(file, "utf8");
let get = async () => { throw new Error("consulta inesperada"); };
function load(relative) {
  const file = path.resolve(relative);
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod.require = (id) => {
    assert.equal(id, "@/core/http/api", `dependência inesperada: ${id}`);
    return { api: { get: (...a) => get(...a) } };
  };
  mod._compile(ts.transpileModule(ler(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return mod.exports;
}
const central = load("src/modules/comprovantes/central.service.ts");

test("a Central envia só os filtros preenchidos", () => {
  assert.deepEqual(central.parametrosDaCentral(central.FILTROS_CENTRAL, 1), { pagina: 1 });
  assert.deepEqual(central.parametrosDaCentral({ ...central.FILTROS_CENTRAL, tipo: "ESTORNOS", busca: "  joão ", forma: "PIX", de: "2026-12-01" }, 3), { tipo: "ESTORNOS", busca: "joão", forma: "PIX", de: "2026-12-01", pagina: 3 });
});

test("carregar mais nunca repete um documento", () => {
  const pagina = (...chaves) => ({ itens: chaves.map((chave) => ({ chave })) });
  assert.deepEqual(central.juntarPaginas([pagina("a", "b"), pagina("b", "c")]).map((i) => i.chave), ["a", "b", "c"]);
});

test("a consulta da Central é somente leitura", async () => {
  const chamadas = [];
  get = async (url, opcoes) => { chamadas.push([url, opcoes.params]); return { data: { data: { pagina: 1, limite: 20, total: 0, itens: [] } } }; };
  await central.listarComprovantes(central.FILTROS_CENTRAL, 1);
  assert.deepEqual(chamadas, [["/financeiro/comprovantes", { pagina: 1 }]]);
  for (const f of fs.readdirSync("src/modules/comprovantes")) assert.doesNotMatch(ler(`src/modules/comprovantes/${f}`), /api\.(post|put|patch|delete)|\bany\b/, f);
});

test("a página reaproveita o documento existente e relê a lista ao fechar", () => {
  const tela = ler("src/modules/comprovantes/CentralComprovantes.tsx");
  assert.match(tela, /<BotaoComprovante/);
  assert.doesNotMatch(tela, /sharePdfFile|preparePdfFile|wa\.me|motivo|observac|operador\b/i);
  assert.match(ler("src/modules/comprovantes/BotaoComprovante.tsx"), /aoFechar\?\.\(\)/);
});

test("Comprovantes está no menu Mais, no cabeçalho e é rota protegida", () => {
  assert.match(ler("src/ui/layout/BottomNav.tsx"), /key:"COMPROVANTES",label:"Comprovantes",icon:FileCheck2/);
  assert.match(ler("src/ui/layout/AppHeader.tsx"), /\["COMPROVANTES", "Comprovantes", FileCheck2\]/);
  assert.match(ler("src/ui/layout/AppNavigation.tsx"), /router\.push\("\/comprovantes"\)/);
  const middleware = ler("middleware.ts");
  assert.match(middleware, /startsWith\("\/comprovantes"\)/);
  assert.match(middleware, /"\/comprovantes\/:path\*"/);
});
