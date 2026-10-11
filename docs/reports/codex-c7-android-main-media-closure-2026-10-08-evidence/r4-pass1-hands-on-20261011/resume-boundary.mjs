import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Device, finish, settings, snapshot, adb, sleep, assert, R, C, frontendTree } from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),R,C,frontendTree,build:'pr-14',revision:4};let d;
try{
 assert.equal(adb('shell','settings','get','global','wifi_on').trim(),'0');assert.equal(adb('shell','settings','get','global','mobile_data').trim(),'0');
 adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');
 d=new Device(out);await d.connect();
 out.entry=await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`);assert.equal(out.entry,'/assets/index-Cta_PeuW.js');
 out.offlineUi=await d.ev(`({route:location.pathname,shell:!!document.querySelector('.main-shell-root'),online:navigator.onLine,buttons:[...document.querySelectorAll('button')].filter(x=>x.checkVisibility()).map(x=>x.textContent.trim()),headings:[...document.querySelectorAll('h1,h2,[role="alert"]')].map(x=>x.textContent.trim())})`);
 out.offlineState=await snapshot(d);const previous=JSON.parse(readFileSync(new URL('../r4-pass1-20261010/cleanup.json',import.meta.url)));
 assert.equal(out.offlineState.actions,0);assert.deepEqual(out.offlineState.drafts,previous.state.drafts);assert.equal(out.offlineState.instrumentation.length,0);assert.equal(out.offlineState.editorOpen,false);assert.equal(out.offlineState.attachmentCount,0);
 out.safety=await d.ev(`({hooks:Object.getOwnPropertyNames(window).filter(n=>/^__(c7|r2|r3|r4)/i.test(n)),fetchNative:Function.prototype.toString.call(window.fetch).includes('[native code]'),transactionNative:Function.prototype.toString.call(IDBDatabase.prototype.transaction).includes('[native code]')})`);assert.equal(out.safety.hooks.length,0);assert.ok(out.safety.fetchNative&&out.safety.transactionNative);
 const cookies=await d.s.send('Network.getCookies',{urls:['https://api.rorasocial.com']});const sid=cookies.result?.cookies?.find(c=>c.name==='connect.sid'&&c.domain==='api.rorasocial.com');out.sessionSha256=sid?createHash('sha256').update(sid.value).digest('hex'):null;assert.equal(out.sessionSha256,previous.sessionSha256);
 out.safeToReconnectAtUtc=new Date().toISOString();
 const original=JSON.parse(readFileSync(new URL('./boundary.json',import.meta.url))).originalSettings;
 for(const [key,svc]of [['wifi_on','wifi'],['mobile_data','data']])if(original[key].value==='1')adb('shell','svc',svc,'enable');
 await d.until('navigator.onLine',15000);out.shellAfterReconnect=await d.until(`document.querySelector('.main-shell-root')`,12000);
 out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(10000)});const b=await r.json();return{status:r.status,accountId:b?.user?.id}})()`);assert.deepEqual(out.identity,{status:200,accountId:30});
 out.state=await snapshot(d);assert.equal(out.state.actions,0);assert.deepEqual(out.state.drafts,previous.state.drafts);out.settingsAfter=settings();assert.deepEqual(out.settingsAfter,original);out.result='PASS_SAFE_BOUNDARY';
}catch(error){out.error=error.message;out.result='STOP';process.exitCode=1;}
finally{finish(d,out,'../r4-pass1-hands-on-20261011/resumed-boundary.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,offlineUi:out.offlineUi,account:out.identity?.accountId,shell:out.shellAfterReconnect,actions:out.state?.actions,drafts:out.state?.drafts.length})+'\n');
