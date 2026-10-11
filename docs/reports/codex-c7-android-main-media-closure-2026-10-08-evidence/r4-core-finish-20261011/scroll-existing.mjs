import { connect, snapshot, finish, assert, adb, R, tap, sleep, readEvidence } from '../r4-pass1-20261010/common.mjs';
const mode=process.argv[2];assert.ok(['back','jump-normal','jump-reduced'].includes(mode));
const out={atUtc:new Date().toISOString(),case:'SCROLL-EXISTING-FIXTURE',mode,build:'pr-14',revision:4,R,thread:2,sharedMessage:23,steps:[]};let d;
const norm=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
const original=readEvidence('../r4-core-finish-20261011/boundary-confirmed.json').before;
async function state(label){const v=await d.ev(`(()=>{const b=document.querySelector('.main-messages-center .main-chat-body'),top=b?.getBoundingClientRect().top||0,rows=b?[...b.querySelectorAll('[data-message-id]')]:[],a=rows.find(x=>x.getBoundingClientRect().bottom>top),sel=document.querySelector('.main-thread-row.is-selected'),f=sel&&Object.keys(sel).find(k=>k.startsWith('__reactFiber$'));return {route:location.pathname,thread:f?String(sel[f]?.key):null,rows:rows.length,anchor:a?{id:a.getAttribute('data-message-id'),offset:a.getBoundingClientRect().top-top}:null,scrollTop:b?.scrollTop,distance:b?b.scrollHeight-b.scrollTop-b.clientHeight:null,scrollerHeight:b?.clientHeight}})()`);out.steps.push({atUtc:new Date().toISOString(),label,...v});return v;}
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.attachmentCount,0);assert.deepEqual(norm(out.before.drafts),norm(original.drafts));
 out.animationBefore=adb('shell','settings','get','global','animator_duration_scale').trim();
 if(mode==='jump-reduced'){
  adb('shell','settings','put','global','animator_duration_scale','0');await sleep(450);
  out.systemMotionQuery=await d.ev(`matchMedia('(prefers-reduced-motion: reduce)').matches`);
  if(!out.systemMotionQuery){await d.s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});out.motionMethod='CDP override on installed WebView; actual Android setting did not select the media query';}
  else out.motionMethod='Actual Android animator_duration_scale=0; WebView reports reduced motion';
 }
 out.reduced=await d.ev(`matchMedia('(prefers-reduced-motion: reduce)').matches`);assert.equal(out.reduced,mode==='jump-reduced');
 assert.ok(['ok','already open'].includes(await d.openThread(2)));await sleep(900);out.onOpen=await state('existing conversation opened');
 const takeover=await d.ev(`(()=>{const r=document.querySelector('.main-chat-body').getBoundingClientRect();return {x:Math.round((r.x+r.width*.75)*devicePixelRatio),y:Math.round((r.y+r.height*.35)*devicePixelRatio),end:Math.round((r.y+r.height*.7)*devicePixelRatio)}})()`);
 adb('shell','input','swipe',String(takeover.x),String(takeover.y),String(takeover.x),String(takeover.end),'450');await sleep(350);
 out.afterTakeover=await state('real touch leaves latest before history setup');
 out.historyLoads=[];
 for(let i=0;i<12;i++){
  if(await d.ev(`Boolean(document.querySelector('[data-message-id="23"] .shared-post-card'))`))break;
  // Each older page installs an anchor hold. A new reader gesture owns the
  // next request; assigning scrollTop alone must not bypass that protection.
  adb('shell','input','swipe',String(takeover.x),String(takeover.y),String(takeover.x),String(takeover.y+70),'200');await sleep(150);
  const count=await d.ev(`document.querySelectorAll('.main-chat-row').length`);
  await d.ev(`(()=>{const b=document.querySelector('.main-chat-body');b.scrollTop=0;b.dispatchEvent(new Event('scroll'))})()`);
  const grew=await d.until(`document.querySelectorAll('.main-chat-row').length>${count}`,5000);await sleep(250);
  out.historyLoads.push({beforeCount:count,grew});if(!grew)break;
 }
 assert.ok(await d.ev(`Boolean(document.querySelector('[data-message-id="23"] .shared-post-card'))`));
 out.historySetup='Programmatic history loading/fixture positioning; navigation, Back and Jump use ADB touch/key input';
 await d.ev(`document.querySelector('[data-message-id="23"]').scrollIntoView({block:'center',behavior:'instant'})`);await sleep(300);
 const g=await d.ev(`(()=>{const r=document.querySelector('.main-chat-body').getBoundingClientRect();return {x:Math.round((r.x+r.width*.75)*devicePixelRatio),y:Math.round((r.y+r.height*.55)*devicePixelRatio),d:devicePixelRatio}})()`);
 adb('shell','input','swipe',String(g.x),String(g.y),String(g.x),String(Math.round(g.y+40*g.d)),'400');await sleep(700);
 const before=await state('older reading position before card');
 // The existing shared card is taller than the viewport. Tap its visible
 // intersection rather than assuming its geometric center is on screen.
 out.cardHit=await d.ev(`(()=>{const e=document.querySelector('[data-message-id="23"] .shared-post-card'),r=e.getBoundingClientRect(),b=document.querySelector('.main-chat-body').getBoundingClientRect(),x=r.x+r.width/2,y=Math.max(r.top,b.top)+Math.min(40,(Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top))/2);return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),visible:y>b.top&&y<b.bottom,hit:e.contains(document.elementFromPoint(x,y))}})()`);
 assert.ok(out.cardHit.visible&&out.cardHit.hit);adb('shell','input','tap',String(out.cardHit.x),String(out.cardHit.y));await sleep(400);
 const open=`[...document.querySelectorAll('[role="dialog"] button,[role="alertdialog"] button')].find(b=>/^Open post$/i.test(b.textContent.trim()))`;
 if(await d.ev(`Boolean(${open})`))await tap(d,open);
 assert.ok(await d.until(`location.pathname==='/verse/aesthetics'`,15000));await sleep(300);await state('canonical Verse route');
 out.backAtUtc=new Date().toISOString();adb('shell','input','keyevent','4');
 assert.ok(await d.until(`location.pathname==='/main/messages'&&document.querySelector('.main-chat-body')`,10000,20));
 if(mode==='back'){
  await sleep(1500);const after=await state('after Back settling');
  out.verdict={sameThread:after.thread==='2',sameRows:after.rows===before.rows,sameAnchor:after.anchor?.id===before.anchor?.id,anchorDelta:after.anchor?.offset-before.anchor?.offset};
  assert.ok(out.verdict.sameThread&&out.verdict.sameRows&&out.verdict.sameAnchor&&Math.abs(out.verdict.anchorDelta)<=2);
  out.result='PASS_EXISTING_CONTENT_BACK_ANCHOR';
 }else{
  assert.ok(await d.until(`document.querySelector('button.main-chat-jump')`,2000,20));
  out.jumpAtUtc=new Date().toISOString();
  // Observe from within the app process; no scroll hook or DOM mutation.
  await d.ev(`(()=>{const b=document.querySelector('.main-chat-body');const start=performance.now(),samples=[];const timer=setInterval(()=>{samples.push({ms:performance.now()-start,distance:b.scrollHeight-b.scrollTop-b.clientHeight,height:b.clientHeight,scrollHeight:b.scrollHeight});if(performance.now()-start>3500)clearInterval(timer)},20);window.__c7Jump={samples,timer}})()`);
  await tap(d,`document.querySelector('button.main-chat-jump')`);await sleep(3300);
  out.samples=await d.ev(`window.__c7Jump.samples`);out.jumpDelayFromBackMs=Date.parse(out.jumpAtUtc)-Date.parse(out.backAtUtc);
  const first=out.samples.find(x=>Math.abs(x.distance)<=2);
  out.verdict={reachedWithin2Seconds:!!first&&first.ms<=2000,firstBottomMs:first?.ms,finalDistance:out.samples.at(-1)?.distance};
  assert.ok(out.verdict.reachedWithin2Seconds&&Math.abs(out.verdict.finalDistance)<=2);
  out.result='PASS_NATIVE_TAP_EARLY_JUMP_EXISTING_CONTENT';
 }
 out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.deepEqual(norm(out.after.drafts),norm(original.drafts));
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1;}
finally{
 if(d){await d.ev(`(()=>{if(window.__c7Jump)clearInterval(window.__c7Jump.timer);delete window.__c7Jump})()`).catch(()=>{});await d.s.send('Emulation.setEmulatedMedia',{features:[]}).catch(()=>{});}
 if(mode==='jump-reduced'&&out.animationBefore!==undefined){if(out.animationBefore==='null')adb('shell','settings','delete','global','animator_duration_scale');else adb('shell','settings','put','global','animator_duration_scale',out.animationBefore);}
 finish(d,out,`../r4-core-finish-20261011/scroll-${process.argv[3]||mode}.json`);
}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,verdict:out.verdict,motionMethod:out.motionMethod,onOpen:out.onOpen,jumpDelayFromBackMs:out.jumpDelayFromBackMs},null,2)+'\n');
