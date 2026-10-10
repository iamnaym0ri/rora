// Physical R4 pass1 helper: read-only geometry plus explicitly selected safe
// shell/filter controls. No row action, focus reveal, synthetic data or upload.
import { connect, finish, settings, snapshot, tap, assert, adb, sleep, R, C, frontendTree } from './common.mjs';
const [mode,filename]=process.argv.slice(2);
const filterKeys=['all','unread','requests','content','mentions','social'];
assert.ok((['inspect','open','close','scale150','scale100'].includes(mode)||filterKeys.some(k=>mode===`tab:${k}`)) && filename);
const out={atUtc:new Date().toISOString(),case:'C7-A-R4-PASS1-INBOX',build:'pr-14',revision:4,R,C,frontendTree,mode};
let d;
try {
 if(mode==='scale150'||mode==='scale100') {
  out.fontScaleBefore=adb('shell','settings','get','system','font_scale').trim();
  adb('shell','settings','put','system','font_scale',mode==='scale150'?'1.5':'1.0');
  await sleep(2000);
 }
 // Android may recreate its activity for a real font configuration change.
 // Attach after that transition; never reuse the destroyed WebView context.
 d=await connect(out);
 if(mode==='open') {
  assert.equal(await d.ev(`!!document.querySelector('.main-inbox-overlay.is-visible')`),false);
  await tap(d,`[...document.querySelectorAll('button[aria-label^="Open inbox"]')].find(x=>x.checkVisibility())`);
  assert.ok(await d.until(`document.querySelector('.main-inbox-overlay.is-visible')`,5000));
  await sleep(650);
 }
 if(mode==='close') {
  await tap(d,`document.querySelector('.main-inbox-head-actions button[aria-label="Close inbox"]')`);
  assert.ok(await d.until(`!document.querySelector('.main-inbox-overlay.is-visible')`,5000));
 }
 if(mode.startsWith('tab:')) {
  const key=mode.slice(4);
  out.controllerAction={kind:'ADB physical-device coordinate tap',filter:key,ownerTouch:false};
  await tap(d,`document.getElementById('main-inbox-tab-${key}')`);
  assert.ok(await d.until(`document.getElementById('main-inbox-tab-${key}')?.getAttribute('aria-selected')==='true'&&!document.querySelector('.main-inbox-skeleton-list')`,8000));
  await sleep(350);
 }
 out.actualSettings=settings();
 out.geometry=await d.ev(`(()=>{
  const rect=x=>{if(!x)return null;const r=x.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
  const overlap=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.x,b.x)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>.5;
  const inspect=x=>{const r=rect(x),range=document.createRange();range.selectNodeContents(x);const text=rect(range);const cx=r.x+r.width/2,cy=r.y+r.height/2;let clipped=false;const ancestors=[];for(let p=x.parentElement;p;p=p.parentElement){const s=getComputedStyle(p),b=rect(p);if(['hidden','clip','auto','scroll'].includes(s.overflowX)||['hidden','clip','auto','scroll'].includes(s.overflowY)){const cut=(['hidden','clip','auto','scroll'].includes(s.overflowX)&&(r.x<b.x-.5||r.right>b.right+.5))||(['hidden','clip','auto','scroll'].includes(s.overflowY)&&(r.y<b.y-.5||r.bottom>b.bottom+.5));if(cut)clipped=true;ancestors.push({className:p.className,rect:b,overflowX:s.overflowX,overflowY:s.overflowY,cut});}}return{rect:r,textRect:text,fontSize:getComputedStyle(x).fontSize,withinViewport:r.x>=-.5&&r.y>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,centerHit:x.contains(document.elementFromPoint(cx,cy)),clipped,clippingAncestors:ancestors};};
  const overlay=document.querySelector('.main-inbox-overlay.is-visible'),list=overlay?.querySelector('.main-inbox-list'),tabs=overlay?.querySelector('.main-inbox-tabs');
  const rows=[...(list?.querySelectorAll('.main-inbox-row')||[])].map(row=>{
   let fiber=row[Object.keys(row).find(k=>k.startsWith('__reactFiber$'))],event;for(let i=0;fiber&&i<10;i++,fiber=fiber.return){if(fiber.memoizedProps?.event){event=fiber.memoizedProps.event;break;}}
   const body=row.querySelector('.main-inbox-row-body'),footer=row.querySelector('.main-inbox-row-footer'),meta=[...row.querySelectorAll('.main-inbox-row-meta>span')].filter(x=>x.textContent.trim()).map(x=>({label:x.textContent.trim(),...inspect(x)})),actions=[...row.querySelectorAll('.main-inbox-row-actions button')].map(x=>({label:x.textContent.trim(),disabled:x.disabled,...inspect(x)}));
   const bodyRect=rect(body);return{eventId:event?.id??null,eventType:event?.event_type??null,bucket:event?.bucket??null,status:event?.status??null,conversationId:event?.conversation?.id??event?.conversation?.threadId??null,row:rect(row),body:bodyRect,footer:rect(footer),meta,actions,metadataActionOverlaps:meta.flatMap(m=>actions.filter(a=>overlap(m.textRect,a.rect)).map(a=>({metadata:m.label,action:a.label}))),metadataOutsideBody:meta.filter(m=>m.textRect.x<bodyRect.x-.5||m.textRect.right>bodyRect.right+.5).map(m=>m.label)};
  });
  return{route:location.pathname,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},textScaleMarker:document.documentElement.getAttribute('data-rora-text-scale'),overlayOpen:!!overlay,overlay:rect(overlay),header:rect(overlay?.querySelector('.main-inbox-header')),toolbar:rect(overlay?.querySelector('.main-inbox-toolbar')),tabs:tabs?{rect:rect(tabs),clientWidth:tabs.clientWidth,scrollWidth:tabs.scrollWidth,scrollLeft:tabs.scrollLeft,overflow:getComputedStyle(tabs).overflow,flexWrap:getComputedStyle(tabs).flexWrap}:null,filters:[...(tabs?.querySelectorAll('[role="tab"]')||[])].map(x=>({label:x.textContent.trim(),id:x.id,selected:x.getAttribute('aria-selected'),tabIndex:x.tabIndex,...inspect(x)})),panel:list?{labelledBy:list.getAttribute('aria-labelledby'),rect:rect(list),scrollTop:list.scrollTop,scrollHeight:list.scrollHeight,clientHeight:list.clientHeight,rowCount:rows.length}:null,rows,activeElement:{tag:document.activeElement?.tagName,id:document.activeElement?.id||null},documentOverflow:document.documentElement.scrollWidth>innerWidth};
 })()`);
 out.state=await snapshot(d);
 assert.equal(out.state.actions,0);assert.equal(out.state.instrumentation.length,0);
 assert.equal(out.mutations.filter(x=>!['/rora/main/presence/heartbeat','/rora/realtime/v1/subscriptions','/rora/main/push/installations'].includes(x.path)).length,0,'Unexpected mutation: stop affected case');
 out.result='CAPTURED_NOT_OWNER_CERTIFIED';
} catch(error){out.result='INCOMPLETE';out.error=error.message;process.exitCode=1;}
finally{finish(d,out,filename);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,fontScale:out.actualSettings?.font_scale?.value,filters:out.geometry?.filters?.map(x=>({label:x.label,selected:x.selected,visible:x.withinViewport&&!x.clipped,hit:x.centerHit})),panel:out.geometry?.panel,rows:out.geometry?.rows?.map(x=>({id:x.eventId,type:x.eventType,overlap:x.metadataActionOverlaps,outside:x.metadataOutsideBody})),file:filename})+'\n');
