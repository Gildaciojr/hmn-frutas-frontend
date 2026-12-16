import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import ts from 'typescript';
import * as React from 'react';

function NavigationHarness(href, initialMode = 'VENDAS') {
  const previousWindow=globalThis.window,previousHistory=globalThis.history;
  const pushes=[],events=[],native=[];let mode=initialMode;
  globalThis.window={location:new URL(href),dispatchEvent:event=>events.push(event.type)};
  globalThis.history={pushState:(_,__,next)=>{native.push(['push',next]);window.location=new URL(next,window.location);},replaceState:(_,__,next)=>{native.push(['replace',next]);window.location=new URL(next,window.location);}};
  const filename=path.resolve('src/ui/layout/AppNavigation.tsx'),mod=new Module(filename);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));const original=mod.require.bind(mod);
  mod.require=id=>{
    if(id==='react')return {...React,useState:value=>[value,()=>{}],useCallback:fn=>fn};
    if(id==='next/navigation')return {usePathname:()=>window.location.pathname,useRouter:()=>({push:href=>pushes.push(href)})};
    if(id==='@/core/stores/useAppStore')return {useAppStore:select=>select({mode,setMode:next=>{mode=next;}})};
    return original(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
  const nav=mod.exports.useModuleNavigation();return {nav,pushes,events,native,get mode(){return mode},restore(){if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;if(previousHistory===undefined)delete globalThis.history;else globalThis.history=previousHistory;}};
}

test('06IJ.1 same dashboard mode switch clears stale fragment without a redundant router transition',()=>{for(const[from,target]of [['clientes','COMPRAS'],['fornecedores','VENDAS']]){const h=NavigationHarness('http://localhost/dashboard?carga=origem#'+from,target==='COMPRAS'?'VENDAS':'COMPRAS');try{h.nav.navigate(target);assert.equal(h.mode,target);assert.equal(window.location.hash,'');assert.equal(window.location.pathname,'/dashboard');assert.equal(window.location.search,'');assert.deepEqual(h.pushes,[]);assert.ok(h.events.includes('hmn:dashboard-destination'));}finally{h.restore()}}});
test('06IJ.1 cross-route dashboard navigation still uses the existing router and selected mode',()=>{const h=NavigationHarness('http://localhost/financeiro');try{h.nav.navigate('COMPRAS');assert.equal(h.mode,'COMPRAS');assert.deepEqual(h.pushes,['/dashboard']);}finally{h.restore()}});
test('06IJ.1 repeated operational destination does not duplicate history',()=>{const h=NavigationHarness('http://localhost/dashboard');try{h.nav.navigate('CLIENTES');h.nav.navigate('CLIENTES');assert.equal(window.location.hash,'#clientes');assert.equal(h.mode,'VENDAS');assert.equal(h.native.filter(([type])=>type==='push').length,1);assert.equal(h.events.length,2);}finally{h.restore()}});
