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

const model=load("src/modules/documentos/cargas-report.ts");
const op=id=>({id,fornecedorId:"supplier",contraparteId:"supplier",valorTotal:1000,dataCompra:"2026-12-15",kgBruto:1000,kgLiquido:1000,descontoKgCalculado:0,precoKg:1,quantidadeFrutas:100,transacoes:[{id:"t"+id,valor:1000,valorPago:0,valorRestante:0,substituidaPorAcordoId:"group"}]});
const group=extra=>({id:"group",tipo:"SAIDA",contraparteId:"supplier",estado:"ATIVO",saldoOriginal:2000,valorOriginal:2000,pagamentosAnteriores:0,desconto:20,acrescimo:0,valorAcordado:1980,titulo:{valorPago:980,valorRestante:1000},titulos:["a","b"].map(id=>({transacaoId:"t"+id,transacao:{compra:{id}}})),...extra});
test("fechamento integral conta o acordo uma vez e separa caixa de desconto",()=>{const r=model.montarRelatorioCompras([op("a"),op("b")],[],false,[group(),group()]);assert.equal(r.consolidacao.pagamentosDiretos,0);assert.equal(r.consolidacao.pagamentosAcordos,980);assert.equal(r.consolidacao.descontos,20);assert.equal(r.consolidacao.saldoEfetivo,1000);assert.equal(r.consolidacao.acordos.length,1);for(const b of r.blocos)assert.equal(Object.fromEntries(b.campos)["Valor pago"].replace(/\s/g,""),"R$0,00")});
test("filtro parcial não recebe saldo, pagamento ou desconto integral do acordo",()=>{const r=model.montarRelatorioCompras([op("a")],[],false,[group()]);assert.equal(r.consolidacao.saldoEfetivo,null);assert.equal(r.consolidacao.pagamentosAcordos,0);assert.equal(r.consolidacao.descontos,0);assert.equal(r.consolidacao.acordos[0].escopo,"PARCIAL");assert.deepEqual(r.consolidacao.acordos[0].valores,[]);assert.equal(r.consolidacao.acordos[0].acesso,"/financeiro#acordo-group")});
test("pagamento anterior continua direto; novo caixa pertence ao acordo",()=>{const a=op("a");a.transacoes[0].valorPago=200;const r=model.montarRelatorioCompras([a,op("b")],[],false,[group({saldoOriginal:1800,pagamentosAnteriores:200,valorAcordado:1780,titulo:{valorPago:780,valorRestante:1000}})]);assert.equal(r.consolidacao.pagamentosDiretos,200);assert.equal(r.consolidacao.pagamentosAcordos,780);assert.equal(r.consolidacao.saldoEfetivo,1000)});
test("acréscimo não é caixa e quitação não altera valores comerciais",()=>{const r=model.montarRelatorioCompras([op("a"),op("b")],[],false,[group({desconto:0,acrescimo:50,valorAcordado:2050,titulo:{valorPago:2050,valorRestante:0}})]);assert.equal(r.fechamento.total,2000);assert.equal(r.consolidacao.acrescimos,50);assert.equal(r.consolidacao.saldoEfetivo,0);assert.equal(r.consolidacao.situacao,"Liquidado")});
test("acordo revertido não reduz os saldos originais restaurados",()=>{const a=op("a"),b=op("b");for(const o of[a,b]){o.transacoes[0].substituidaPorAcordoId=null;o.transacoes[0].valorRestante=1000}const r=model.montarRelatorioCompras([a,b],[],false,[group({estado:"REVERTIDO"})]);assert.equal(r.consolidacao.saldoEfetivo,2000);assert.equal(r.consolidacao.pagamentosAcordos,0);assert.equal(r.consolidacao.acordos[0].escopo,"REVERTIDO")});
test("contraparte e direção divergentes interrompem emissão",()=>{assert.throws(()=>model.montarRelatorioCompras([op("a"),op("b")],[],false,[group({contraparteId:"terceiro"})]),/contraparte/);assert.throws(()=>model.montarRelatorioCompras([op("a"),op("b")],[],false,[group({tipo:"ENTRADA"})]),/direção/)});
test("desconto integral extingue saldo sem inventar pagamento",()=>{const r=model.montarRelatorioCompras([op("a"),op("b")],[],false,[group({desconto:2000,valorAcordado:0,titulo:null})]);assert.equal(r.consolidacao.saldoEfetivo,0);assert.equal(r.consolidacao.pagamentosAcordos,0);assert.equal(r.consolidacao.acordos[0].situacao,"Liquidado por desconto integral")});
