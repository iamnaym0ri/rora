import assert from 'node:assert/strict';import {writeFileSync,existsSync} from 'node:fs';
import {Device,adb,sleep} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));process.env.ANDROID_SERIAL='R5GL54K932P';assert.equal(adb('forward','--list').trim(),'');
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2,build:'pr-12',thread:2,sharedMessage:23,steps:[]};const dev=new Device(out);dev.track.ids.add('278');
const state=async label=>{const s=await dev.ev(`(()=>{const b=document.querySelector('.main-messages-center .main-chat-body'),top=b?.getBoundingClientRect().top||0,rows=b?[...b.querySelectorAll('[data-message-id]')]:[],a=rows.find(x=>x.getBoundingClientRect().bottom>top),sel=document.querySelector('.main-thread-row.is-selected'),f=sel&&Object.keys(sel).find(k=>k.startsWith('__reactFiber$'));return{route:location.pathname,thread:f?String(sel[f]?.key):null,rows:rows.length,anchor:a?{id:a.getAttribute('data-message-id'),offset:Math.round(a.getBoundingClientRect().top-top)}:null,scrollTop:b?Math.round(b.scrollTop):null}})()`);const v={label,atUtc:new Date().toISOString(),...s};out.steps.push(v);process.stdout.write(JSON.stringify(v)+'\n');return v;};
const tap=async expression=>{const p=await dev.ev(`(()=>{const e=${expression};if(!e)return null;const r=e.getBoundingClientRect();return{x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+Math.min(r.height/2,60))*devicePixelRatio)}})()`);assert.ok(p);adb('shell','input','tap',String(p.x),String(p.y));};
try{
 adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await dev.connect();
 if(process.argv.includes('--reduced')){out.animationBefore=adb('shell','settings','get','global','animator_duration_scale').trim();await dev.s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});out.motionMethod='Installed WebView CDP prefers-reduced-motion override; Android system preference not certified';await sleep(100);}
 out.reducedMotion=await dev.ev(`matchMedia('(prefers-reduced-motion: reduce)').matches`);if(process.argv.includes('--reduced'))assert.equal(out.reducedMotion,true);
 assert.equal(await dev.ev('document.hidden'),false);assert.ok(await dev.openMessages());
 const row=`[...document.querySelectorAll('.main-thread-row')].find(x=>{const f=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return f&&String(x[f]?.key)==='2'})`;
 assert.ok(await dev.until(`Boolean(${row})`,15000));await dev.ev(`(${row}).click()`);await sleep(1800);
 out.existingReview=await dev.ev(`(()=>{const r=document.querySelector('[data-message-id="278"] .main-chat-row.is-self');return{message:278,present:Boolean(r),label:r?.querySelector('.main-chat-row-status')?.textContent||null}})()`);
 // History loading is setup; every route transition and Back below is real UI.
 for(let i=0;i<12;i++){
  if(await dev.ev(`Boolean(document.querySelector('[data-message-id="23"] .shared-post-card'))`))break;
  const count=await dev.ev(`document.querySelectorAll('.main-chat-row').length`);
  await dev.ev(`(()=>{const b=document.querySelector('.main-chat-body');b.scrollTop=0;b.dispatchEvent(new Event('scroll'))})()`);
  await dev.until(`document.querySelectorAll('.main-chat-row').length>${count}`,5000);await sleep(350);
 }
 out.cardFound=await dev.ev(`Boolean(document.querySelector('[data-message-id="23"] .shared-post-card'))`);assert.ok(out.cardFound);
 const takeover=await dev.ev(`(()=>{const r=document.querySelector('.main-chat-body').getBoundingClientRect();return{x:Math.round((r.x+r.width*.75)*devicePixelRatio),y:Math.round((r.y+r.height*.5)*devicePixelRatio)}})()`);adb('shell','input','swipe',String(takeover.x),String(takeover.y),String(takeover.x),String(takeover.y+90),'250');await sleep(200);
 await dev.ev(`document.querySelector('[data-message-id="23"]').scrollIntoView({block:'center',behavior:'instant'})`);await sleep(500);
 // A real touch scroll settles any initial programmatic/smooth positioning.
 const g=await dev.ev(`(()=>{const r=document.querySelector('.main-chat-body').getBoundingClientRect();return{x:Math.round((r.x+r.width*.75)*devicePixelRatio),y:Math.round((r.y+r.height*.55)*devicePixelRatio),d:devicePixelRatio}})()`);
 adb('shell','input','swipe',String(g.x),String(g.y),String(g.x),String(Math.round(g.y+40*g.d)),'450');await sleep(900);
 const before=await state('before shared-card tap');
 if(process.argv.includes('--trace-scroll'))await dev.ev(`(()=>{const d=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop'),oldTo=Element.prototype.scrollTo,events=[];const capture=(kind,el,value)=>{if(!el?.classList?.contains('main-chat-body')||events.length>200)return;const top=el.getBoundingClientRect().top,r=el.querySelector('[data-message-id="22"]');events.push({kind,ms:Math.round(performance.now()),value,scrollTop:d.get.call(el),height:el.clientHeight,scrollHeight:el.scrollHeight,anchor22:r?{top:r.getBoundingClientRect().top-top,height:r.getBoundingClientRect().height}:null});};Object.defineProperty(Element.prototype,'scrollTop',{...d,set(value){capture('set before',this,value);d.set.call(this,value);capture('set after',this,value)}});Element.prototype.scrollTo=function(...args){capture('scrollTo',this,args);return oldTo.apply(this,args)};const onScroll=e=>capture('scroll event',e.target,null);document.addEventListener('scroll',onScroll,true);window.__c7Scroll={events,restore(){Object.defineProperty(Element.prototype,'scrollTop',d);Element.prototype.scrollTo=oldTo;document.removeEventListener('scroll',onScroll,true)}};})()`);
 await tap(`document.querySelector('[data-message-id="23"] .shared-post-card')`);await sleep(500);
 out.afterCardTap=await state('after card tap, before dialog choice');
 const open=`[...document.querySelectorAll('[role="dialog"] button,[role="alertdialog"] button')].find(b=>/^Open post$/i.test(b.textContent.trim()))`;
 out.prompt=await dev.ev(`Boolean(${open})`);if(out.prompt)await tap(open);
 assert.ok(await dev.until(`location.pathname==='/verse/aesthetics'`,15000));await sleep(300);await state('shared Verse destination');
 out.backAtUtc=new Date().toISOString();adb('shell','input','keyevent','4');
 if(process.argv.includes('--early-jump')){
 assert.ok(await dev.until(`location.pathname==='/main/messages'&&document.querySelector('button.main-chat-jump')`,10000,20));
 out.earlyJump=await dev.ev(`(()=>{const b=document.querySelector('.main-chat-body'),button=document.querySelector('button.main-chat-jump');const samples=[],start=performance.now(),before=b.scrollHeight-b.scrollTop-b.clientHeight;button.click();const timer=setInterval(()=>{samples.push({ms:performance.now()-start,distance:b.scrollHeight-b.scrollTop-b.clientHeight,scrollTop:b.scrollTop,scrollHeight:b.scrollHeight,clientHeight:b.clientHeight,pendingImages:[...b.querySelectorAll('img')].filter(x=>!x.complete).length});if(performance.now()-start>2600)clearInterval(timer)},20);window.__c7Jump={samples,timer};return{atUtc:new Date().toISOString(),before}})()`);
 await sleep(2750);out.jumpSamples=await dev.ev('window.__c7Jump.samples');out.jumpResult=out.jumpSamples.some(r=>r.ms<=2000&&Math.abs(r.distance)<=2)&&Math.abs(out.jumpSamples.at(-1).distance)<=2;out.result=out.jumpResult?'PASS':'FAIL';
 }else{await sleep(1800);}
 const after=await state('after one hardware Back');
 out.verdict={backInConversation:after.route==='/main/messages'&&after.thread==='2',sameRows:before.rows===after.rows,sameAnchor:before.anchor?.id===after.anchor?.id,anchorDelta:before.anchor?.id===after.anchor?.id?after.anchor.offset-before.anchor.offset:null};
 if(process.argv.includes('--trace-scroll'))out.scrollTrace=await dev.ev(`(()=>{const t=window.__c7Scroll;t.restore();delete window.__c7Scroll;return t.events})()`);
 if(!process.argv.includes('--early-jump'))out.result=out.verdict.backInConversation&&out.verdict.sameRows&&out.verdict.sameAnchor&&Math.abs(out.verdict.anchorDelta)<=2?'PASS':'FAIL';
 if(out.verdict.backInConversation){
  out.downButton=await dev.ev(`(()=>{const b=document.querySelector('button.main-chat-jump');if(!b)return null;const r=b.getBoundingClientRect();return{width:r.width,center:r.x+r.width/2,viewport:innerWidth,label:b.getAttribute('aria-label')}})()`);
  if(out.downButton){await tap(`document.querySelector('button.main-chat-jump')`);await sleep(1200);out.afterDown=await dev.ev(`(()=>{const b=document.querySelector('.main-chat-body');return{distanceFromBottom:b.scrollHeight-b.scrollTop-b.clientHeight,buttonVisible:Boolean(document.querySelector('button.main-chat-jump'))}})()`);}
 }
}catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=error.code==='ERR_ASSERTION'?'Scenario assertion failed; inspect steps':'Interrupted; private details omitted';process.exitCode=1;}
finally{if(dev.s)await dev.s.send('Emulation.setEmulatedMedia',{features:[]}).catch(()=>{});if(out.animationBefore!==undefined)adb('shell','settings','put','global','animator_duration_scale',out.animationBefore);if(dev.s)await dev.ev(`(()=>{if(window.__c7Jump)clearInterval(window.__c7Jump.timer);delete window.__c7Jump})()`).catch(()=>{});if(dev.s)await dev.ev(`(()=>{window.__c7Scroll?.restore();delete window.__c7Scroll})()`).catch(()=>{});out.network=dev.net.map(({t,...e})=>e);dev.close();adb('forward','--remove','tcp:9222');out.finishedAtUtc=new Date().toISOString();out.forwardRemoved=true;writeFileSync(file,JSON.stringify(out,null,2)+'\n');}
process.stdout.write(JSON.stringify({result:out.result,verdict:out.verdict,review:out.existingReview,down:out.downButton,afterDown:out.afterDown,error:out.error||null})+'\n');
