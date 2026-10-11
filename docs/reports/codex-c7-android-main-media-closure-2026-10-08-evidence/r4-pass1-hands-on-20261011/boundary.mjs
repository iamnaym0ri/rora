// When the OS has removed the parked process, inspect hydration offline before
// restoring connectivity. No journal mutation, instrumentation or test request.
import { readFileSync } from 'node:fs';
import { connect, finish, settings, snapshot, adb, sleep, assert, R, C, frontendTree } from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),R,C,frontendTree,build:'pr-14',revision:4};
let d, safe=false;
out.originalSettings=settings();
try {
 out.processBefore=adb('shell','ps','-A').split('\n').filter(x=>/com\.rorasocial\.app/.test(x));
 assert.equal(out.processBefore.length,0,'Use live-process read path if app is already running');
 adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
 await sleep(700);
 out.radioStateBeforeLaunch={wifi:adb('shell','settings','get','global','wifi_on').trim(),data:adb('shell','settings','get','global','mobile_data').trim()};
 assert.equal(out.radioStateBeforeLaunch.wifi,'0');assert.equal(out.radioStateBeforeLaunch.data,'0');
 out.activeNetworkBeforeLaunch=adb('shell','dumpsys','connectivity').split('\n').filter(x=>/Active default network/.test(x)).map(x=>x.trim());
 assert.ok(out.activeNetworkBeforeLaunch.some(x=>/none|null|\b-1\b/.test(x)),'Must have no default network');
 d=await connect(out,{foreground:true});
 out.offlineState=await snapshot(d);
 out.safety=await d.ev(`({online:navigator.onLine,hooks:Object.getOwnPropertyNames(window).filter(n=>/^__(c7|r2|r3|r4)/i.test(n)),fetchNative:Function.prototype.toString.call(window.fetch).includes('[native code]'),transactionNative:Function.prototype.toString.call(IDBDatabase.prototype.transaction).includes('[native code]')})`);
 assert.equal(out.offlineState.actions,0);assert.equal(out.offlineState.editorOpen,false);assert.equal(out.offlineState.attachmentCount,0);assert.equal(out.safety.hooks.length,0);assert.ok(out.safety.fetchNative&&out.safety.transactionNative);assert.equal(out.safety.online,false);
 const previous=JSON.parse(readFileSync(new URL('../r4-pass1-20261010/cleanup.json',import.meta.url)));
 assert.deepEqual(out.offlineState.drafts,previous.state.drafts);
 safe=true;out.safeToReconnectAtUtc=new Date().toISOString();
 for(const [key,service] of [['wifi_on','wifi'],['mobile_data','data']]) if(out.originalSettings[key].value==='1')adb('shell','svc',service,'enable');
 assert.ok(await d.until('navigator.onLine',15000));await sleep(1500);
 out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include'});const b=await r.json();return{status:r.status,accountId:b?.user?.id}})()`);
 assert.deepEqual(out.identity,{status:200,accountId:30});out.state=await snapshot(d);assert.equal(out.state.actions,0);assert.deepEqual(out.state.drafts,previous.state.drafts);
 out.settingsAfter=settings();assert.deepEqual(out.settingsAfter,out.originalSettings);out.result='PASS_SAFE_BOUNDARY';
}catch(error){out.error=error.message;out.result='STOP';process.exitCode=1;}
finally{
 // No reconnect after uncertain/pending hydration. In that case park and retain
 // explicit radio state for the owner rather than allowing an unknown send.
 if(!safe){adb('shell','input','keyevent','KEYCODE_HOME');out.heldOffline=true;}
 finish(d,out,'../r4-pass1-hands-on-20261011/boundary.json');
}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,account:out.identity?.accountId,actions:out.state?.actions,drafts:out.state?.drafts.length,heldOffline:out.heldOffline})+'\n');
