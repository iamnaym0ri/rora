import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { attach, ADB, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const file=process.argv[2]; assert.ok(file && !existsSync(file));
process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...args)=>execFileSync(ADB,['-s','R5GL54K932P',...args],{encoding:'utf8',timeout:15000}).trim();
assert.equal(adb('forward','--list'),'');
const get=key=>adb('shell','settings','get','global',key);
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2,build:'pr-12',settingsBefore:{wifi:get('wifi_on'),data:get('mobile_data')},meProbes:[],states:[]};
let s, changed=false;
const restore=()=>{adb('shell','svc','wifi',out.settingsBefore.wifi==='1'?'enable':'disable');adb('shell','svc','data',out.settingsBefore.data==='1'?'enable':'disable');changed=false;};
const hashSession=async()=>{const r=await s.send('Network.getCookies',{urls:['https://api.rorasocial.com']});const c=r.result?.cookies?.find(x=>x.name==='connect.sid');assert.ok(c);return createHash('sha256').update(c.value).digest('hex');};
const sample=async label=>{const state=await s.eval(`({online:navigator.onLine,hidden:document.hidden,route:location.pathname,ready:document.readyState,shell:Boolean(document.querySelector('.main-shell-root')),unavailable:[...document.querySelectorAll('h1,h2,h3')].some(x=>x.textContent==='Rora can’t be reached'),login:Boolean(document.querySelector('input[type="password"]'))})`);out.states.push({label,atUtc:new Date().toISOString(),...state});return state;};
try{
  s=await attach({start:false});out.sessionBefore=await hashSession();s.close();s=null;adb('forward','--remove','tcp:9222');
  changed=true;adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');await sleep(1500);
  adb('shell','am','force-stop','com.rorasocial.app');out.forceStopAtUtc=new Date().toISOString();
  adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');
  s=await attach({start:false});
  s.on(m=>{if(m.method==='Network.requestWillBeSent' && new URL(m.params.request.url).pathname==='/rora/main/me')out.meProbes.push({atUtc:new Date().toISOString(),method:m.params.request.method});});await s.send('Network.enable');
  let offline;const deadline=Date.now()+18000;
  do{await sleep(500);offline=await sample('offline startup');}while(!offline.unavailable && Date.now()<deadline);
  assert.equal(offline.online,false);assert.equal(offline.unavailable,true);assert.equal(offline.shell,false);assert.equal(offline.login,false);
  restore();out.reconnectAtUtc=new Date().toISOString();
  let online;const reconnectDeadline=Date.now()+30000;
  do{await sleep(500);online=await sample('reconnect');}while(!online.shell && Date.now()<reconnectDeadline);
  assert.equal(online.online,true);assert.equal(online.shell,true);assert.equal(online.login,false);
  out.me=await s.eval(`fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include'}).then(async r=>({status:r.status,id:(await r.json()).user?.id}))`);assert.equal(out.me?.id,30);
  out.sessionAfter=await hashSession();assert.equal(out.sessionAfter,out.sessionBefore);
  out.result='PASS';
}catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=error.code==='ERR_ASSERTION'?'Assertion failed; inspect states':'Interrupted; private details omitted';process.exitCode=1;}
finally{
  if(changed){restore();out.restoredAfterInterruption=true;}
  adb('shell','input','keyevent','3');await sleep(1200);
  out.hiddenAfter=s?await s.eval('document.hidden').catch(()=>null):null;
  s?.close();adb('forward','--remove','tcp:9222');
  out.settingsAfter={wifi:get('wifi_on'),data:get('mobile_data')};out.finishedAtUtc=new Date().toISOString();out.forwardRemoved=true;
  writeFileSync(file,JSON.stringify(out,null,2)+'\n');
}
process.stdout.write(JSON.stringify(out)+'\n');
