import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const loaded = new Map();
let handler;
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
    id === "@/core/http/api" ? { api: { get: (...args) => handler(...args) } } : id.startsWith("@/")
      ? load(`src/${id.slice(2)}.ts`)
      : id.startsWith(".")
        ? load(path.resolve(path.dirname(filename), `${id}.ts`))
        : original(id);
  mod._compile(js, filename);
  loaded.set(filename, mod.exports);
  return mod.exports;
}

const e=load("src/modules/documentos/cargas-export.ts");
const sale=id=>({id,clienteId:"person",cliente:{nome:"Pessoa escolhida"},pesoBruto:1.125,pesoLiquido:1.125,valorTotal:"2.25",createdAt:"2026-12-14",transacoes:[{valor:"2.25",valorRestante:"2.25",pagamentos:[]}]});
const search=n=>({data:{data:{items:Array.from({length:n},(_,i)=>({id:String(i)})),summary:{total:n},pagination:{total:n,page:1,pageSize:100,totalPages:1}}}});
test("17 detalhes, seis concorrentes e nova leitura a cada emissão",async()=>{let active=0,max=0,calls=0,total="2.25";handler=async url=>{calls++;if(url==="/vendas/search")return search(17);active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,2));active--;return {data:{data:{...sale(url.split("/").at(-1)),valorTotal:total,transacoes:[{valor:total,valorRestante:total}]}}}};assert.equal((await e.coletarCargasVendas({clienteId:"person"},false)).fechamento.total,38.25);assert.equal(max,6);assert.equal(calls,18);total="3.00";assert.equal((await e.coletarCargasVendas({clienteId:"person"},false)).fechamento.total,51);assert.equal(calls,36)});
test("falha em detalhe impede relatório incompleto",async()=>{handler=async url=>{if(url==="/vendas/search")return search(8);if(url.endsWith("/3"))throw Error("consulta indisponível");return {data:{data:sale(url.split("/").at(-1))}}};await assert.rejects(()=>e.coletarCargasVendas({},false),/indisponível/)});
test("pessoa alterada durante emissão impede dados de terceiro",async()=>{handler=async url=>url==="/vendas/search"?search(1):{data:{data:{...sale("0"),clienteId:"terceiro"}}};await assert.rejects(()=>e.coletarCargasVendas({clienteId:"person"},false),/pessoa.*mudou/)});
