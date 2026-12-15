import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import ts from 'typescript';
import { webcrypto } from 'node:crypto';
let post;
function load(relative) {
  const filename=path.resolve(relative), mod=new Module(filename);
  mod.paths=Module._nodeModulePaths(path.dirname(filename));
  mod.require=(id)=>{if(id==='@/core/http/api')return{api:{post:(...args)=>post(...args)}};if(id.startsWith('.'))return load(path.resolve(path.dirname(filename),id+'.ts'));throw Error(id)};
  mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
  return mod.exports;
}
const money=load('src/shared/utils/money-input.ts');
for(const [human,value,digits] of [['10,5',10.5,'1050'],['10,',10,'1000'],['1.234,5',1234.5,'123450'],['0,5',.5,'050'],['0,05',.05,'005'],['1.234,56',1234.56,'123456']])test('formatted money '+human,()=>{assert.equal(money.moneyInputDigits(human),digits);assert.equal(money.parseMoneyInput(human),value);});
test('internal cents, deletion, invalid money and finite values',()=>{assert.equal(money.parseMoneyInput('1050'),10.5);assert.equal(money.parseMoneyInput(''),0);for(const value of ['NaN','Infinity','-1,00','1,234','1.23','1e3','1,,5'])assert.equal(money.moneyInputDigits(value),null);});
test('native cents typing differs from formatted paste without accepting pasted third decimals',()=>{
  assert.equal(money.normalizeMoneyEdit('0,010','001',{inputType:'insertText',data:'0'}),'0010');
  assert.equal(money.normalizeMoneyEdit('10,5','1050',{inputType:'deleteContentBackward'}),'105');
  assert.equal(money.normalizeMoneyEdit('10,5','1050',{inputType:'insertFromPaste',data:'10,5'}),'1050');
  assert.equal(money.normalizeMoneyEdit('10,500','1050',{inputType:'insertFromPaste',data:'10,500'}),'10,500');
});
test('OCC snapshot uses server versions, copies title array and rejects legacy cache',()=>{const {expectedVersion}=load('src/shared/utils/operational-version.ts');const original={updatedAt:'2026-12-10T12:00:00.000Z',revisao:1,transacoes:[{id:'title',revisao:2,updatedAt:'2026-12-10T12:00:00.000Z'}]};const captured=expectedVersion(original);original.revisao=3;original.transacoes[0].revisao=4;assert.equal(captured.operacaoRevisao,1);assert.equal(captured.titulos[0].revisao,2);assert.throws(()=>expectedVersion({updatedAt:original.updatedAt}),/Snapshot/);});
test('durable intention survives uncertain response, reload and payload change; actor isolation',async()=>{
  const items=new Map(),requests=[];global.window={sessionStorage:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)},crypto:webcrypto,atob:value=>Buffer.from(value,'base64').toString()};
  const token=actor=>'x.'+Buffer.from(JSON.stringify({sub:actor})).toString('base64url')+'.x';window.sessionStorage.setItem('auth_token',token('actor1'));
  let uncertain=true;post=async(resource,payload,config)=>{requests.push({resource,payload,config});if(uncertain)throw Error('timeout after commit');return{data:{success:true,data:{id:'original'}}}};
  let api=load('src/shared/utils/durable-creation.ts');await assert.rejects(api.durableCreation('/vendas',{peso:10}),/timeout/);const key=requests[0].config.headers['Idempotency-Key'];
  api=load('src/shared/utils/durable-creation.ts');await assert.rejects(api.durableCreation('/vendas',{peso:11}),/resultado pendente/);assert.equal(requests.length,1);
  uncertain=false;assert.match(await api.resolvePendingCreation('/vendas'),/original/);assert.equal(requests[1].config.headers['Idempotency-Key'],key);assert.deepEqual(requests[1].payload,{peso:10});
  await assert.rejects(api.durableCreation('/vendas',{peso:10}),/resultado anterior/);api.acknowledgeResolvedCreation('/vendas');
  await api.durableCreation('/vendas',{peso:10});assert.notEqual(requests[2].config.headers['Idempotency-Key'],key);
  uncertain=true;await assert.rejects(api.durableCreation('/compras',{peso:10}));window.sessionStorage.setItem('auth_token',token('actor2'));assert.match(await api.resolvePendingCreation('/compras'),/Não há/);delete global.window;
});
