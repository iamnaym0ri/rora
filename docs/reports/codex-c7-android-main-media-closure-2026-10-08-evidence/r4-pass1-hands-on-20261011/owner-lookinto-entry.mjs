import {connect,finish,tap,snapshot,assert,adb,sleep} from '../r4-pass1-20261010/common.mjs';
const [startingMode,outputName]=process.argv.slice(2);assert.ok(['closed','open'].includes(startingMode)&&outputName);
const out={atUtc:new Date().toISOString(),build:'pr-14',R:'f68cfcbfa0cc1cd392928c4f02184bbca8de5451',revision:4,case:'LOOK_INTO_LEGACY_EDIT',thread:'50a596f5-9edb-40b9-8550-f450a7908417',verseId:1,selfSubaccountId:12,messageId:'6db3a320-5ea8-471b-9bb9-e5a105a10a74',ownerObservation:'PENDING',cases:[]};let d;
const row=`[...document.querySelectorAll('.main-chat-row.is-self')].find(r=>{let f=r[Object.keys(r).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<8;i++,f=f.return){if(f.key==='wrap-${out.messageId}')return true;}return false;})`;
const fingerprint=editing=>`(async()=>{const text=${editing?"document.querySelector('.main-chat-inline-edit textarea')?.value":`(${row})?.querySelector('.main-chat-text')?.textContent?.trim()`};if(typeof text!=='string')throw Error('Expected owned text unavailable');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');})()`;
const waitTap=async expr=>{(out.setupTargets ||= []).push({atUtc:new Date().toISOString(),expression:expr});assert.ok(await d.until(`(()=>{const e=${expr};if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()`,2500));await tap(d,expr);};
try {
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);
 if(await d.ev(`document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`)){await waitTap(`document.querySelector('button[aria-label="Back to conversations"]')`);await sleep(400);}
 if(await d.ev(`document.querySelector('.main-message-rail-tabs')?.getAttribute('data-active-tab')!=='lookInto'`))await waitTap(`[...document.querySelectorAll('.main-message-rail-tabs button')].find(x=>x.textContent.trim()==='Look Into')`);
 assert.ok(await d.until(`document.querySelector('.main-look-into-list')`,10000));
 out.freshInventory=await d.ev(`(()=>{const e=document.querySelector('.main-look-into-list');let f=e?.[Object.keys(e).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<15;i++,f=f.return){if(f.memoizedProps?.groupedRows)return [...f.memoizedProps.groupedRows.entries()].flatMap(([key,rows])=>rows.map(r=>({group:key,threadId:r.threadId,unreadCount:Number(r.unreadCount||0),surfaceKind:r.surfaceKind,canPreview:r.capabilities?.canPreview!==false})));}return null;})()`);
 assert.ok(out.freshInventory?.some(r=>r.threadId===out.thread&&r.unreadCount===0&&r.canPreview),'Existing already-read fixture required');
 // Phone rail selection exposes targets without auto-opening a conversation.
 if(await d.ev(`document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded')!=='true'`)) await waitTap(`document.querySelector('.main-look-into-row-main')`);
 await waitTap(`[...document.querySelectorAll('.main-look-into-target-menu button')].find(x=>{const f=x[Object.keys(x).find(k=>k.startsWith('__reactFiber$'))];return f?.key==='target-aesthetics-1';})`);
 assert.ok(await d.until(`!!(${row})&&document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`,10000));
 out.originalTextSha256=await d.ev(fingerprint(false));
 for(const mode of [startingMode]) {
  const item={mode,atUtc:new Date().toISOString(),positionSamples:[]};out.cases.push(item);
  assert.equal(await d.ev(`!!document.querySelector('.main-chat-inline-edit')`),false);
  if(mode==='open'){await waitTap(`document.querySelector('.main-chat-compose textarea')`);assert.ok(await d.until('window.__roraKeyboardCover>0',5000));}
  item.keyboardAtStart=await d.ev('window.__roraKeyboardCover||0');
  for(let i=0;i<10;i++) {
   const g=await d.ev(`(()=>{const e=${row},b=document.querySelector('.main-chat-body');return{row:e.getBoundingClientRect().toJSON(),body:b.getBoundingClientRect().toJSON(),dpr:devicePixelRatio,cover:window.__roraKeyboardCover||0,h:innerHeight};})()`);item.positionSamples.push(g);
   const top=g.body.top+40,bottom=Math.min(g.body.bottom,g.h-g.cover)-40,cy=g.row.y+Math.min(g.row.height,40)/2;
   if(cy>top&&cy<bottom)break;
   const x=g.body.x+g.body.width*.65,y1=cy<top?top+20:bottom-20,y2=cy<top?bottom-20:top+20;
   adb('shell','input','swipe',...([x,y1,x,y2].map(v=>String(Math.round(v*g.dpr)))),'650');await sleep(450);
  }
  const selected=await d.ev(`(()=>{const e=(${row}).querySelector('summary'),r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()`);
  if(!selected)await waitTap(`(${row}).querySelector('.main-chat-text')`);
  await waitTap(`(${row}).querySelector('summary')`);
  item.keyboardBeforeEdit=await d.ev('window.__roraKeyboardCover||0');item.entryAtUtc=new Date().toISOString();
  await waitTap(`[...(${row}).querySelectorAll('.rora-msg-actions-popover button')].find(x=>x.textContent.trim()==='Edit message')`);
  assert.ok(await d.until(`document.querySelector('.main-chat-inline-edit textarea')&&window.__roraKeyboardCover>0`,5000));await sleep(1200);
  item.geometry=await d.ev(`(()=>{const f=document.querySelector('.main-chat-inline-edit'),b=document.querySelector('.main-chat-body').getBoundingClientRect(),cover=window.__roraKeyboardCover||0;return{cover,keyboardTop:innerHeight-cover,body:b.toJSON(),focused:document.activeElement===f.querySelector('textarea'),controls:[...f.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return{label:e.textContent.trim(),rect:r.toJSON(),enabled:!e.disabled,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),insideBody:r.top>=b.top&&r.bottom<=b.bottom,aboveKeyboard:r.bottom<=innerHeight-cover};})};})()`);
  item.originalEditTextUnchanged=(await d.ev(fingerprint(true)))===out.originalTextSha256;
  item.geometryPass=item.originalEditTextUnchanged&&item.geometry.focused&&item.geometry.controls.every(c=>c.enabled&&c.hit&&c.insideBody&&c.aboveKeyboard);
  if(!item.geometryPass)throw Error('Look Into edit geometry failed; preserve evidence');
  item.result='GEOMETRY_PASS_OWNER_OBSERVATION_PENDING';
 }
 out.after=await snapshot(d);assert.deepEqual([...out.after.drafts].sort((a,b)=>a.keySha256.localeCompare(b.keySha256)),[...out.before.drafts].sort((a,b)=>a.keySha256.localeCompare(b.keySha256)));assert.equal(out.after.actions,0);
 assert.equal(out.mutations.filter(x=>!['/rora/main/messages/look-into/read','/rora/main/presence/heartbeat','/rora/realtime/v1/subscriptions','/rora/main/push/installations'].includes(x.path)).length,0,'Unexpected mutation');
 out.result='GEOMETRY_PASS_OWNER_OBSERVATION_PENDING';
}catch(e){out.result='FAIL_OR_INCOMPLETE';out.error=e.message;process.exitCode=1;}
finally{finish(d,out,'../r4-pass1-hands-on-20261011/'+outputName);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,fixture:out.messageId,cases:out.cases.map(c=>({mode:c.mode,keyboardAtStart:c.keyboardAtStart,keyboardBeforeEdit:c.keyboardBeforeEdit,geometry:c.geometry,unchanged:c.originalAfterCancel}))})+'\n');
