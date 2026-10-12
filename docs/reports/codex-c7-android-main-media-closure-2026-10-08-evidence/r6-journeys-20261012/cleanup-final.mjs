import {connect,snapshot,finish,assert,adb,sleep,tap,settings,readEvidence,R,C,frontendTree,topActivity} from './common.mjs';
const out={atUtc:new Date().toISOString(),case:'R6_JOURNEY_CLEANUP',build:'pr-17',revision:6,R,C,frontendTree};let d;
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);assert.equal(out.before.attachmentCount,0);
 const normalize=x=>[...x].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));assert.deepEqual(normalize(out.before.drafts),normalize(readEvidence('fullscreen-journey.json').before.drafts));
 out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include'});const j=await r.json();return {status:r.status,account:j.user?.id}})()`);assert.equal(out.identity.account,30);
 out.integrity=await d.ev(`({entry:[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src'),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction)),hooks:Object.getOwnPropertyNames(window).filter(k=>/^__(c7|r2|r3|r4|r5|r6)/i.test(k)),fullscreen:!!document.fullscreenElement})`);assert.ok(out.integrity.fetchNative&&out.integrity.transactionNative);assert.deepEqual(out.integrity.hooks,[]);assert.equal(out.integrity.fullscreen,false);
 if(await d.ev(`document.querySelector('.main-messaging-core')?.dataset.phoneView==='thread'`)){adb('shell','input','keyevent','4');await sleep(500)}
 if(await d.ev(`!![...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Feed')&&x.getBoundingClientRect().width>0)`)){await tap(d,`[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Feed')&&x.getBoundingClientRect().width>0)`);await sleep(500);}
 out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.deepEqual(normalize(out.after.drafts),normalize(out.before.drafts));
 out.settings=settings();assert.deepEqual(out.settings,readEvidence('../install-r6/device-settings-before.json').settings);out.settingsDisposition='All settings match the fresh R6 pre-install baseline; this journey changed none.';
 adb('shell','input','keyevent','3');await sleep(300);out.parkedActivity=topActivity();out.result='PASS_DATA_PRESERVED_SETTINGS_RESTORED_HOME';
}catch(e){out.error=String(e);out.result='INCOMPLETE';process.exitCode=1;}finally{finish(d,out,'cleanup-final.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,identity:out.identity,after:out.after,parkedActivity:out.parkedActivity},null,2)+'\n');
