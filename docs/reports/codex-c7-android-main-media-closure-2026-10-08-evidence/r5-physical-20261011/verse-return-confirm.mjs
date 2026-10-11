import {connect,snapshot,finish,assert,adb,sleep,tap,R,C,frontendTree} from './common.mjs';
import {writeFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const out={atUtc:new Date().toISOString(),case:'R5_LOOK_INTO_ENTER_VERSE_BACK_CONFIRM',build:'pr-15',revision:5,R,C,frontendTree};let d;
const capture=async()=>d.ev(`({route:location.pathname,search:location.search,phoneView:document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view'),rail:document.querySelector('.main-message-rail-tabs')?.getAttribute('data-active-tab'),title:document.querySelector('.main-chat-head h3')?.textContent,historyIndex:history.state?.idx,returnIntent:history.state?.usr?.messageThreadReturn||null})`);
const shot=name=>writeFileSync(new URL(name,import.meta.url),execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000,maxBuffer:16*1024*1024}));
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 await tap(d,`[...document.querySelectorAll('.main-message-rail-tabs button')].find(x=>x.textContent.trim()==='Look Into')`);
 assert.ok(await d.until(`document.querySelector('.main-look-into-row-main')`,8000));
 if(await d.ev(`document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded')!=='true'`))await tap(d,`document.querySelector('.main-look-into-row-main')`);
 await tap(d,`[...document.querySelectorAll('.main-look-into-target-menu button')].find(x=>{const f=x[Object.keys(x).find(k=>k.startsWith('__reactFiber$'))];return f?.key==='target-aesthetics-1'})`);
 assert.ok(await d.until(`document.querySelector('.main-chat-head.is-look-into-chat')&&document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`,8000));await sleep(1200);
 await tap(d,`document.querySelector('.main-chat-compose textarea')`);assert.ok(await d.until('window.__roraKeyboardCover>0',4000));out.composerFocus=true;adb('shell','input','keyevent','4');await sleep(400);
 out.beforeEnter=await capture();await tap(d,`document.querySelector('.main-chat-head .main-enter-verse-btn')`);
 assert.ok(await d.until(`location.pathname==='/verse/aesthetics'`,12000));
 // Bound the observation while the actual canonical route has settled. No extra Back or synthetic route change.
 await sleep(3000);out.verse=await capture();shot('verse-return-canonical.png');
 adb('shell','input','keyevent','4');await sleep(1500);out.afterBack=await capture();shot('verse-return-after-back.png');
 out.after=await snapshot(d);assert.equal(out.after.actions,0);const norm=x=>[...x].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));assert.deepEqual(norm(out.after.drafts),norm(out.before.drafts));
 out.result=out.afterBack.phoneView==='thread'&&out.afterBack.title===out.beforeEnter.title?'PASS':'FAIL_RETURNS_LIST_INSTEAD_OF_LOOK_INTO_THREAD';
}catch(e){out.error=String(e);out.result='INCOMPLETE';process.exitCode=1;}finally{finish(d,out,'verse-return-confirm.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,beforeEnter:out.beforeEnter,verse:out.verse,afterBack:out.afterBack},null,2)+'\n');
