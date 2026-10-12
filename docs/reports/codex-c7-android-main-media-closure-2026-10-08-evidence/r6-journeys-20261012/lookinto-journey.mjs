import{connect,snapshot,finish,assert,tap,adb,sleep,R}from'./common.mjs';
import{writeFileSync}from'node:fs';import{execFileSync}from'node:child_process';
const out={atUtc:new Date().toISOString(),R,build:'pr-17',revision:6,case:'LOOK_INTO_VERSE_RETURN',roundTrips:[]};let d;
const shot=name=>writeFileSync(new URL(name,import.meta.url),execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000,maxBuffer:16*1024*1024}));
const capture=anchor=>d.ev(`(()=>{const s=document.querySelector('.main-chat-body'),top=s?.getBoundingClientRect().top,rows=[...(s?.querySelectorAll('[data-message-id]')||[])];const row=${anchor?`rows.find(x=>x.dataset.messageId===${JSON.stringify(anchor)})`:'rows.find(x=>x.getBoundingClientRect().bottom>top)'};const active=document.querySelector('.main-look-into-target-menu button.is-active'),fiber=active&&active[Object.keys(active).find(k=>k.startsWith('__reactFiber$'))];return {atUtc:new Date().toISOString(),route:location.pathname,search:location.search,phoneView:document.querySelector('.main-messaging-core')?.dataset.phoneView,rail:document.querySelector('.main-message-rail-tabs')?.dataset.activeTab,title:document.querySelector('.main-chat-head.is-look-into-chat h3')?.textContent,targetKey:fiber?.key,targetLabel:active?.textContent?.trim(),scroll:s?{top:s.scrollTop,height:s.scrollHeight,client:s.clientHeight,distance:s.scrollHeight-s.scrollTop-s.clientHeight}:null,anchor:row?{id:row.dataset.messageId,offset:row.getBoundingClientRect().top-top}:null,returnIntent:history.state?.usr?.messageThreadReturn||null}})()`);
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 await tap(d,`[...document.querySelectorAll('.main-message-rail-tabs button')].find(x=>x.textContent.trim()==='Look Into')`);assert.ok(await d.until(`document.querySelector('.main-look-into-row-main')`,8000));
 if(await d.ev(`document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded')!=='true'`))await tap(d,`document.querySelector('.main-look-into-row-main')`);
 await tap(d,`[...document.querySelectorAll('.main-look-into-target-menu button')].find(x=>{const f=x[Object.keys(x).find(k=>k.startsWith('__reactFiber$'))];return f?.key==='target-aesthetics-1'})`);
 assert.ok(await d.until(`document.querySelector('.main-chat-head.is-look-into-chat')&&document.querySelector('.main-messaging-core')?.dataset.phoneView==='thread'`,10000));await sleep(2200);
 // Ordinary real touch scroll toward older messages; no layout/media injection.
 adb('shell','input','swipe','535','710','535','1640','400');await sleep(700);out.initial=await capture();assert.ok(out.initial.anchor);assert.equal(out.initial.targetKey,'target-aesthetics-1');
 for(const exit of ['system-back','explicit-exit']){
  const before=await capture();await tap(d,`document.querySelector('.main-chat-head .main-enter-verse-btn')`);
  assert.ok(await d.until(`location.pathname==='/verse/aesthetics'`,12000));await sleep(1500);const verse=await capture();
  assert.ok(verse.search.includes('50a596f5-9edb-40b9-8550-f450a7908417'),'Destination thread changed');
  if(exit==='system-back')adb('shell','input','keyevent','4');
  else{
   await tap(d,`[...document.querySelectorAll('button')].find(x=>['Open Verse Command Panel','Open Verse menu'].includes(x.getAttribute('aria-label'))&&x.getBoundingClientRect().width>0)`);
   assert.ok(await d.until(`document.querySelector('button[aria-label="Exit Verse"]')?.getBoundingClientRect().width>0`,5000));
   await tap(d,`document.querySelector('button[aria-label="Exit Verse"]')`);
  }
  assert.ok(await d.until(`location.pathname==='/main/messages'&&document.querySelector('.main-messaging-core')?.dataset.phoneView==='thread'`,9000));await sleep(300);
  const after=await capture(before.anchor.id);await sleep(2200);const settled=await capture(before.anchor.id);out.roundTrips.push({exit,before,verse,after,settled});shot('lookinto-'+exit+'.png');
  assert.equal(after.title,before.title);assert.equal(after.targetKey,before.targetKey);assert.equal(after.rail,'lookInto');assert.equal(after.anchor?.id,before.anchor.id);assert.ok(Math.abs(after.anchor.offset-before.anchor.offset)<=2,'Return lost reading offset');assert.ok(Math.abs(settled.anchor.offset-before.anchor.offset)<=2,'Settling moved reading offset');
 }
 out.jumpAvailable=await d.ev(`!!document.querySelector('button[aria-label="Jump to latest"]')`);
 if(out.jumpAvailable){await tap(d,`document.querySelector('button[aria-label="Jump to latest"]')`);await sleep(1800);out.jump=await capture();assert.ok(out.jump.scroll.distance<=2)}
 adb('shell','input','swipe','535','730','535','1400','350');await sleep(650);out.takeover=await capture();await sleep(2200);out.takeoverSettled=await capture(out.takeover.anchor?.id);assert.ok(Math.abs(out.takeover.scroll.top-out.takeoverSettled.scroll.top)<=2,'User reading position was pulled back');
 out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.deepEqual(out.after.drafts,out.before.drafts);out.result='PASS';out.limits=['Existing legacy Look Into fixture only','No manufactured late media/arrival; only naturally rendered settling','Actual Android OS reduced motion not certified'];
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1}finally{finish(d,out,'lookinto-journey.json')}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,initial:out.initial,roundTrips:out.roundTrips,jumpAvailable:out.jumpAvailable,jump:out.jump},null,2)+'\n');
