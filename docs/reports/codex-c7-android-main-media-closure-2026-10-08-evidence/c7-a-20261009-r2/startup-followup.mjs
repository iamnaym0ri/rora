import { existsSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { attach,ADB,sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...a)=>execFileSync(ADB,['-s','R5GL54K932P',...a],{encoding:'utf8',timeout:15000}).trim();assert.equal(adb('forward','--list'),'');
const out={startedAtUtc:new Date().toISOString(),states:[],network:[]};let s;
const state=async label=>{const v=await s.eval(`({hidden:document.hidden,online:navigator.onLine,route:location.pathname,shell:Boolean(document.querySelector('.main-shell')),unavailable:[...document.querySelectorAll('h1,h2,h3')].some(x=>x.textContent==='Rora can’t be reached')})`);out.states.push({label,atUtc:new Date().toISOString(),...v});return v;};
try{
 s=await attach({start:false});await s.send('Network.enable');const reqs=new Map();
 s.on(m=>{const p=m.params||{};if(m.method==='Network.requestWillBeSent'&&p.request.url.includes('/rora/main/me')){const e={atUtc:new Date().toISOString(),method:p.request.method};reqs.set(p.requestId,e);out.network.push(e);}else if(m.method==='Network.responseReceived'&&reqs.has(p.requestId))reqs.get(p.requestId).status=p.response.status;else if(m.method==='Network.loadingFailed'&&reqs.has(p.requestId))reqs.get(p.requestId).failure=p.errorText;});
 await state('before foreground');adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await sleep(2500);out.afterForeground=await state('after foreground');
 out.readOnlyMe=await s.eval(`fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(10000)}).then(async r=>({status:r.status,id:(await r.json()).user?.id})).catch(()=>({unavailable:true}))`);
 await state('after independent reachable check');
 if(!out.afterForeground.shell){out.retryTappedAtUtc=new Date().toISOString();out.retryTapped=await s.eval(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(Try again|Retry)$/i.test(x.textContent.trim()));b?.click();return Boolean(b)})()`);await sleep(3000);}
 out.final=await state('after normal Retry');
}finally{s?.close();adb('forward','--remove','tcp:9222');out.forwardRemoved=true;out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');}
process.stdout.write(JSON.stringify(out)+'\n');
