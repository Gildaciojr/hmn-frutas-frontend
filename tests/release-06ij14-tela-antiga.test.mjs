import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import Module from 'node:module';import ts from 'typescript';import{webcrypto}from'node:crypto';
let post,get;const token=actor=>'x.'+Buffer.from(JSON.stringify({sub:actor})).toString('base64url')+'.x';
function setup(){const values=new Map([['auth_token',token('actor-A')],['hmn:session-epoch','A1']]);global.window={crypto:webcrypto,atob:v=>Buffer.from(v,'base64').toString(),sessionStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},dispatchEvent:()=>true};return values}
function load(relative){const file=path.resolve(relative),mod=new Module(file);mod.paths=Module._nodeModulePaths(path.dirname(file));mod.require=id=>{if(id==='@/core/http/api')return{api:{post:(...args)=>post(...args),get:(...args)=>get(...args)}};if(id.startsWith('.'))return load(path.resolve(path.dirname(file),id+'.ts'));throw Error(id)};mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports}

test('06IJ.14: recusa de tela desatualizada libera a pendência que ficou na aba', async () => {
  setup();
  const c = load('src/shared/utils/durable-creation.ts');
  const antigo = { peso: 1, responsabilidadeFrete: 'EMPRESA_PAGA' };
  post = async () => { throw new Error('timeout'); };
  await assert.rejects(c.durableCreation('/vendas', antigo));
  assert.equal(c.intentionSnapshot('/vendas'), 'PENDENTE');
  post = async () => { throw { response: { status: 409, data: { statusCode: 409, code: 'TELA_DESATUALIZADA', message: 'Atualize a página' } } }; };
  await assert.rejects(c.resolvePendingCreation('/vendas'));
  assert.equal(c.intentionSnapshot('/vendas'), 'REJEITADA');
  post = async () => ({ data: { success: true, data: { id: 'nova' } } });
  assert.equal((await c.durableCreation('/vendas', { peso: 1 })).id, 'nova');
});
