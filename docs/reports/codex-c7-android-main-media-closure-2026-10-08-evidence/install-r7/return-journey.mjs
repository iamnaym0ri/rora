import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {Device,adb,sleep,ui,topActivity} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {snapshot,tap,settings} from '../r6-journeys-20261012/common.mjs';
const dir=new URL('.',import.meta.url),read=n=>JSON.parse(readFileSync(new URL(n,dir),'utf8').replace(/^\uFEFF/,''));
const source=read('source-verification.json'),installed=read('after-install.json');
const out={atUtc:new Date().toISOString(),R:source.R,C:source.C,revision:7,build:'pr-18',case:'EXISTING_LEGACY_LOOK_INTO_VERSE_RETURN',refreshes:[]};
const expected='50a596f5-9edb-40b9-8550-f450a7908417';let d;
const sameDrafts=(a,b)=>assert.deepEqual([...a].sort((x,y)=>x.keySha256.localeCompare(y.keySha256)),[...b].sort((x,y)=>x.keySha256.localeCompare(y.keySha256)));
const capture=anchor=>d.ev(`(()=>{const s=document.querySelector('.main-chat-body'),top=s?.getBoundingClientRect().top,rows=[...(s?.querySelectorAll('[data-message-id]')||[])];const row=${anchor?`rows.find(x=>x.dataset.messageId===${JSON.stringify(anchor)})`:'rows.find(x=>x.getBoundingClientRect().bottom>top)'};const active=document.querySelector('.main-look-into-target-menu button.is-active');return {atUtc:new Date().toISOString(),route:location.pathname,phoneView:document.querySelector('.main-messaging-core')?.dataset.phoneView,rail:document.querySelector('.main-message-rail-tabs')?.dataset.activeTab,title:document.querySelector('.main-chat-head h3')?.textContent,targetKey:active?.[Object.keys(active).find(k=>k.startsWith('__reactFiber'))]?.key,rows:rows.length,anchor:row?{id:row.dataset.messageId,offset:row.getBoundingClientRect().top-top}:null,scroll:s?{top:s.scrollTop,height:s.scrollHeight,client:s.clientHeight}:null,composerUsable:!!document.querySelector('.main-chat-compose-textarea')&&!document.querySelector('.main-chat-compose-textarea').disabled,returnThread:history.state?.usr?.messageThreadReturn?.threadId}})()`);
try{
 assert.ok(!existsSync(new URL('return-journey.json',dir)));assert.equal(adb('forward','--list').trim(),'');
 d=new Device(out);await d.connect();
 const req=new Map();d.s.on(event=>{const p=event.params||{};if(event.method==='Network.requestWillBeSent'){const u=new URL(p.request.url);if(u.hostname==='api.rorasocial.com'&&u.pathname.startsWith('/rora/main/messages/look-into')){const record={path:u.pathname,method:p.request.method,startedAtUtc:new Date().toISOString()};req.set(p.requestId,record);out.refreshes.push(record)}}if(event.method==='Network.responseReceived'&&req.has(p.requestId)){Object.assign(req.get(p.requestId),{status:p.response.status,respondedAtUtc:new Date().toISOString()})}});
 out.entry=await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`);assert.equal(out.entry,installed.entry.path);
 out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);assert.equal(out.before.attachmentCount,0);
 // A fresh read-only summary selects only the previously authorized unread=0 fixture.
 out.fixture=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/messages/look-into',{credentials:'include'});const j=await r.json();for(const s of j.summaries||[]){const t=(s.threads||[]).find(t=>String(t.threadId)===${JSON.stringify(expected)});if(t)return {status:r.status,verseKey:s.verseKey,verseId:s.verseId,threadId:t.threadId,unreadCount:t.unreadCount}}return {status:r.status,missing:true}})()`);
 assert.equal(out.fixture.status,200);assert.equal(out.fixture.threadId,expected);assert.equal(out.fixture.unreadCount,0,'Existing fixture must already be read');
 await tap(d,`[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Messages')&&x.getBoundingClientRect().width>0)`);
 assert.ok(await d.until(`document.querySelector('.main-message-rail-tabs')`,8000));
 await tap(d,`[...document.querySelectorAll('.main-message-rail-tabs button')].find(x=>x.textContent.trim()==='Look Into')`);
 assert.ok(await d.until(`document.querySelector('.main-look-into-row-main')`,8000));
 if(await d.ev(`document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded')!=='true'`))await tap(d,`document.querySelector('.main-look-into-row-main')`);
 await tap(d,`[...document.querySelectorAll('.main-look-into-target-menu button')].find(x=>x[Object.keys(x).find(k=>k.startsWith('__reactFiber'))]?.key==='target-aesthetics-1')`);
 assert.ok(await d.until(`document.querySelector('.main-chat-head.is-look-into-chat')&&document.querySelector('.main-chat-compose-textarea')?.disabled===false&&document.querySelectorAll('.main-chat-body [data-message-id]').length>0`,12000));
 adb('shell','input','swipe','535','710','535','1540','350');await sleep(450);out.initial=await capture();assert.ok(out.initial.anchor);assert.equal(out.initial.targetKey,'target-aesthetics-1');
 await tap(d,`document.querySelector('.main-chat-head .main-enter-verse-btn')`);
 assert.ok(await d.until(`location.pathname==='/verse/aesthetics/messages'&&document.querySelector('[data-role="phone-dm-detail"]')`,15000));
 out.verse=await d.ev(`(()=>{let f=document.querySelector('[data-role="phone-dm-detail"]');f=f?.[Object.keys(f).find(k=>k.startsWith('__reactFiber'))];while(f){const t=f.memoizedProps?.thread;if(t)return{route:location.pathname,threadId:t.threadId||t.id};f=f.return}return null})()`);assert.equal(out.verse.threadId,expected);
 await tap(d,`document.querySelector('button[aria-label="Back to Messages"]')`);
 assert.ok(await d.until(`!document.querySelector('[data-role="phone-dm-detail"]')`,5000));
 out.returnTapStartedAtUtc=new Date().toISOString();const start=Date.now();
 await tap(d,`document.querySelector('button[aria-label="Exit Aesthetic verse"]')`);
 assert.ok(await d.until(`location.pathname==='/main/messages'&&document.querySelector('.main-messaging-core')?.dataset.phoneView==='thread'&&document.querySelector('[data-message-id="${out.initial.anchor.id}"]')`,5000,35));
 out.contextObservedAfterHostTapStartMs=Date.now()-start;out.immediate=await capture(out.initial.anchor.id);
 assert.ok(await d.until(`document.querySelector('.main-chat-compose-textarea')?.disabled===false`,12000));await sleep(450);out.validated=await capture(out.initial.anchor.id);
 for(const x of [out.immediate,out.validated]){assert.equal(x.returnThread,expected);assert.equal(x.targetKey,out.initial.targetKey);assert.equal(x.title,out.initial.title);assert.equal(x.rail,'lookInto');assert.equal(x.anchor.id,out.initial.anchor.id);assert.ok(Math.abs(x.anchor.offset-out.initial.anchor.offset)<=2,'Returned anchor changed')}
 assert.equal(out.validated.composerUsable,true);assert.ok(out.refreshes.some(x=>x.path.endsWith('/thread')&&x.status===200&&x.startedAtUtc>=out.returnTapStartedAtUtc));
 assert.ok(out.contextObservedAfterHostTapStartMs<2000,'Context restoration was not prompt in this bounded sample');
 out.after=await snapshot(d);assert.equal(out.after.actions,0);sameDrafts(out.after.drafts,out.before.drafts);out.result='PASS_CONTROLLER_OBSERVED';
 out.limits=['One existing Android legacy DM fixture; no native channel/work fixture inferred','Controller/ADB observation includes tap and polling overhead, not first-paint benchmark or owner visual confirmation','No induced delay, denial, live send or historical replay; ordinary authorized already-read navigation traffic'];
}catch(e){out.result='FAIL_OR_INCOMPLETE';out.error=String(e);process.exitCode=1;}
finally{
 try{if(d){out.cleanupBefore=await snapshot(d);if(out.cleanupBefore.editorOpen||out.cleanupBefore.attachmentCount)throw Error('Unexpected editor/attachment requires inspection');if(out.cleanupBefore.phoneView==='thread'){adb('shell','input','keyevent','4');await sleep(350)}if(await d.ev(`!![...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Feed')&&x.getBoundingClientRect().width>0)`))await tap(d,`[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Feed')&&x.getBoundingClientRect().width>0)`);out.cleanup=await snapshot(d);assert.equal(out.cleanup.actions,0);sameDrafts(out.cleanup.drafts,out.before.drafts);out.settings=settings();assert.deepEqual(out.settings,read('device-settings-before.json').settings);out.integrity=await d.ev(`({hooks:Object.getOwnPropertyNames(window).filter(k=>/^__(c7|r2|r3|r4|r5|r6|r7)/i.test(k)),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction))})`);assert.deepEqual(out.integrity.hooks,[]);assert.ok(out.integrity.fetchNative&&out.integrity.transactionNative);adb('shell','input','keyevent','3');out.parkedActivity=topActivity();}}
 catch(e){out.cleanupError=String(e);process.exitCode=1;}
 if(d){out.network=d.net.map(({t,...row})=>row);d.close()}if(adb('forward','--list').includes('tcp:9222'))adb('forward','--remove','tcp:9222');ui.cleanup();out.forwardList=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();writeFileSync(new URL('return-journey.json',dir),JSON.stringify(out,null,2)+'\n');
}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,cleanupError:out.cleanupError,contextObservedAfterHostTapStartMs:out.contextObservedAfterHostTapStartMs,initial:out.initial,immediate:out.immediate,validated:out.validated,parkedActivity:out.parkedActivity},null,2)+'\n');
