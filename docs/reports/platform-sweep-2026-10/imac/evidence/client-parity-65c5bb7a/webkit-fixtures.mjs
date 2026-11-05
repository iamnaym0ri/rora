// Read-only fixture runner: no app build, phone, real API or owner storage.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from '../../../../../../.b6-builds/platform-sweep-client-parity-7dfa382b/source/rora-frontend/node_modules/playwright/index.mjs';

const evidence = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(evidence, '../../../../../../.b6-builds/platform-sweep-client-review-65c5bb7a/source');
const sourcePaths = ['platform/useComposerStages.js', 'verses/aestheticPhone/AestheticPhoneComposer.jsx',
  'blocks/features/overlays/postCuration.jsx', 'blocks/features/collection-atlas/AtlasComposer.jsx',
  'blocks/features/discovery-loop/DiscoveryLoopComposer.jsx'];
const sources = Object.fromEntries(sourcePaths.map(p => ['/rora-frontend/src/' + p, readFileSync(path.join(root, 'rora-frontend/src', p), 'utf8')]));
const support = `
const sources=${JSON.stringify(sources)};
export const cases=[];
export const test=(name,fn)=>cases.push({name,fn});
const fail=m=>{throw Error(m||'assertion failed')};
const deep=(a,b)=>Object.is(a,b)||(a&&b&&typeof a==='object'&&typeof b==='object'&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&deep(a[k],b[k])));
export const assert={
 equal:(a,b,m)=>Object.is(a,b)||fail(m||'not equal'),
 notEqual:(a,b,m)=>!Object.is(a,b)||fail(m||'unexpected equality'),
 deepEqual:(a,b,m)=>deep(a,b)||fail(m||'not deeply equal'),
 ok:(a,m)=>!!a||fail(m), match:(a,r)=>r.test(a)||fail('pattern did not match'),
 rejects:async(p,r)=>{try{await p}catch(e){if(r&&!r.test(e.message))fail('wrong rejection');return;}fail('did not reject');}
};
export const readFileSync=url=>sources[new URL(url,location.href).pathname];
export function sourceFunction(relative,name,bindings){
 const source=sources['/rora-frontend/src/'+relative];
 const start=source.indexOf('export default function '+name+'(');
 if(start<0)fail('missing hook');
 return Function(...Object.keys(bindings),'return ('+source.slice(start).replace(/^export default /,'')+');')(...Object.values(bindings));
}
globalThis.setImmediate=fn=>setTimeout(fn,0);
`;
const original = readFileSync(path.join(root, 'rora-frontend/tests/contracts/composerStageRecovery.test.mjs'), 'utf8');
const fixture = original
  .replace("import test from 'node:test';", "import { test, assert, sourceFunction, readFileSync } from '/fixture-support.mjs';")
  .replace("import assert from 'node:assert/strict';", '')
  .replace("import { sourceFunction } from './cpSourceHarness.mjs';", '')
  .replace("import { readFileSync } from 'node:fs';", '');
const server = createServer((req,res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Local recovery fixtures</title>');return;}
  res.setHeader('Content-Type','text/javascript');
  if (pathname === '/fixture-support.mjs') {res.end(support);return;}
  if (pathname === '/rora-frontend/tests/contracts/composerStageRecovery.test.mjs') {res.end(fixture);return;}
  const file=path.resolve(root,'.'+pathname);
  if (!file.startsWith(root+path.sep) || !pathname.startsWith('/rora-frontend/src/')) {res.writeHead(404);res.end();return;}
  try {res.end(readFileSync(file));} catch {res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await webkit.launch({headless:true});
  const context=await browser.newContext({viewport:{width:414,height:896},hasTouch:true,isMobile:true});
  const page=await context.newPage();const external=[];
  await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(origin);
  const result=await page.evaluate(async()=>{
    await import('/rora-frontend/tests/contracts/composerStageRecovery.test.mjs');
    const {cases}=await import('/fixture-support.mjs');
    const results=[];
    for(const entry of cases){try{await entry.fn();results.push({name:entry.name,pass:true});}catch(error){results.push({name:entry.name,pass:false,error:String(error.message)});}}
    const {createRecoveryStore,RECOVERY_KEY}=await import('/rora-frontend/src/platform/recoveryStore.js');
    const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('imac-fixture-only',1);req.onupgradeneeded=()=>req.result.createObjectStore('journal');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    let clock=Date.now();
    const storage={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),flush:()=>new Promise((resolve,reject)=>{const tx=db.transaction('journal','readwrite');tx.objectStore('journal').put(localStorage.getItem(RECOVERY_KEY),'row');tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);})};
    const store=createRecoveryStore({storage,now:()=>clock});
    store.put(999,'fixture-action',{submitted:true},'action');await store.flush();clock+=8*86400000;
    const restored=createRecoveryStore({storage,now:()=>clock});
    const durable=await new Promise((resolve,reject)=>{const req=db.transaction('journal','readonly').objectStore('journal').get('row');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    results.push({name:'WebKit localStorage + IndexedDB durable action survives eight-day draft TTL',pass:restored.get(999,'fixture-action')?.submitted===true&&JSON.parse(durable).rows[0].type==='action'});
    db.close();localStorage.clear();indexedDB.deleteDatabase('imac-fixture-only');
    const {reconcileShowcaseDraftImage}=await import('/rora-frontend/src/blocks/features/showcase/showcaseDraftRecovery.js');
    for(const review of ['pending','clear']){
      let raw;const store=createRecoveryStore({storage:{getItem:()=>raw,setItem:(_,v)=>{raw=v;},flush:async()=>true}});
      const key='fixture-showcase';store.put(999,key,{draft:{title:'[sweep-test] fixture'},uploadId:'fixture-upload',missingFile:'shapes.png'},'mutation');
      const recovered=await reconcileShowcaseDraftImage({store,account:999,key,live:()=>true,readUpload:async()=>({ok:true,uploadId:'fixture-upload',state:'staged',review,media:{resourceId:'91',renditionKey:'work.main'}})});
      results.push({name:'Showcase '+review+' uses generic recovered-image notice',pass:recovered.notice==='Image upload recovered. Review your draft before publishing.'&&store.get(999,key).stagedMedia.resourceId==='91'});
    }
    return {engine:navigator.userAgent,proof:'desktop WebKit fixtures, not a physical iOS observation',nativeBrowserAPIs:{File:typeof File,FormData:typeof FormData,WebCrypto:typeof crypto.subtle.digest,randomUUID:typeof crypto.randomUUID,IndexedDB:typeof indexedDB.open},results};
  });
  result.externalRequests=external.length;
  result.passed=result.results.filter(x=>x.pass).length;result.failed=result.results.length-result.passed;
  writeFileSync(path.join(evidence,'webkit-results.json'),JSON.stringify(result,null,2)+'\n');
  process.stdout.write(JSON.stringify({passed:result.passed,failed:result.failed,externalRequests:external.length,engine:result.engine,failures:result.results.filter(x=>!x.pass)})+'\n');
  if(result.failed||external.length)process.exitCode=1;
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
