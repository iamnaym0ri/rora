import {connect,snapshot,finish,assert,adb,sleep,tap,Device,R,C,frontendTree,PKG} from './common.mjs';
import {writeFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const out={atUtc:new Date().toISOString(),case:'R5_COLD_OFFLINE_RETRY',build:'pr-15',revision:5,R,C,frontendTree};let d,safeRestore=false;
const normalize=r=>[...r].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
const capture=async()=>d.ev(`(()=>{const g=document.querySelector('.rora-account-state'),i=g?.querySelector('.rora-connection-state-icon');return {online:navigator.onLine,title:g?.querySelector('h2')?.textContent,copy:g?.querySelector('.legal-gate-copy')?.textContent,status:g?.getAttribute('data-account-status'),code:g?.getAttribute('data-account-code'),iconClass:i?.getAttribute('class'),iconRect:i?.getBoundingClientRect().toJSON(),buttons:[...(g?.querySelectorAll('button')||[])].map(b=>({text:b.textContent,disabled:b.disabled,rect:b.getBoundingClientRect().toJSON()})),shell:!!document.querySelector('.main-shell-root'),route:location.pathname};})()`);
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);assert.equal(out.before.attachmentCount,0);
 out.networkSettings=Object.fromEntries(['wifi_on','mobile_data'].map(k=>[k,adb('shell','settings','get','global',k).trim()]));safeRestore=true;
 d.close();d=null;adb('forward','--remove','tcp:9222');
 adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');safeRestore=false;await sleep(700);out.offlineAtUtc=new Date().toISOString();
 adb('shell','am','force-stop',PKG);adb('shell','am','start','-n',`${PKG}/com.rorasocial.trial.MainActivity`);
 d=new Device(out);await d.connect();assert.ok(await d.until(`document.querySelector('.rora-account-state')`,18000));out.offline=await capture();out.offlineJournal=await snapshot(d);assert.equal(out.offlineJournal.actions,0);assert.deepEqual(normalize(out.offlineJournal.drafts),normalize(out.before.drafts));assert.equal(out.offline.online,false);assert.equal(out.offline.title,'No internet connection');assert.match(out.offline.iconClass,/wifi-off/);
 writeFileSync(new URL('offline-screen.png',import.meta.url),execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000,maxBuffer:16*1024*1024}));
 await tap(d,`document.querySelector('.rora-account-state .legal-gate-accept-btn')`);await sleep(900);out.offlineRetry=await capture();assert.equal(out.offlineRetry.title,'No internet connection');
 // Actual durable read, not timeout or cached state, is required before reconnect.
 out.beforeReconnect=await snapshot(d);assert.equal(out.beforeReconnect.actions,0);assert.deepEqual(normalize(out.beforeReconnect.drafts),normalize(out.before.drafts));safeRestore=true;
 for(const [k,v]of Object.entries(out.networkSettings))if(v==='1')adb('shell','svc',k==='wifi_on'?'wifi':'data','enable');out.reconnectAtUtc=new Date().toISOString();
 assert.ok(await d.until('navigator.onLine',15000));out.connectedBeforeRetry=await capture();
 if(await d.ev(`!!document.querySelector('.rora-account-state .legal-gate-accept-btn')`)){out.retryAfterReconnectAtUtc=new Date().toISOString();await tap(d,`document.querySelector('.rora-account-state .legal-gate-accept-btn')`);}
 assert.ok(await d.until(`document.querySelector('.main-shell-root')&&!document.querySelector('.rora-account-state')`,18000));
 out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include'});const j=await r.json();return {status:r.status,account:j.user?.id}})()`);assert.equal(out.identity.account,30);out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.deepEqual(normalize(out.after.drafts),normalize(out.before.drafts));out.result='PASS_COLD_OFFLINE_ICON_RETRY_RECONNECT_PRESERVATION';
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1;}finally{
 if(safeRestore)for(const [k,v]of Object.entries(out.networkSettings)){const current=adb('shell','settings','get','global',k).trim();if(current!==v)adb('shell','svc',k==='wifi_on'?'wifi':'data',v==='1'?'enable':'disable');}
 finish(d,out,'offline-retry.json');
}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,offline:out.offline,identity:out.identity},null,2)+'\n');
