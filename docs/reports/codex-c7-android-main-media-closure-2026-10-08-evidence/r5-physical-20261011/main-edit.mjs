import {connect,finish,tap,snapshot,assert,adb,sleep,R} from './common.mjs';
const [mode,name]=process.argv.slice(2);assert.ok(['closed','open','cancel'].includes(mode)&&name);
const out={atUtc:new Date().toISOString(),build:'pr-15',revision:5,R,case:'R5_MAIN_EDIT_CANCEL',mode,messageId:320,thread:210};let d;
const row=`document.querySelector('[data-message-id="320"] .main-chat-row')`;
const fingerprint=editing=>`(async()=>{const text=${editing?"document.querySelector('.main-chat-inline-edit textarea')?.value":`(${row})?.querySelector('.main-chat-text')?.textContent?.trim()`};if(typeof text!=='string')throw Error('Missing owned text');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('')})()`;
try{d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 if(mode==='cancel'){
  out.original=await d.ev(fingerprint(true));await tap(d,`document.querySelector('.main-chat-inline-edit-cancel')`);await sleep(500);assert.equal(await d.ev(`!!document.querySelector('.main-chat-inline-edit')`),false);out.afterHash=await d.ev(fingerprint(false));assert.equal(out.afterHash,out.original);out.result='PASS_CANCEL_ORIGINAL_UNCHANGED';
 }else{
  assert.ok(['ok','already open'].includes(await d.openThread(210)));
  if(await d.ev(`document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='list'`))await tap(d,`[...document.querySelectorAll('.main-thread-row')].find(x=>{const k=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return k&&String(x[k]?.key)==='210'})`);
  assert.ok(await d.until(`!!(${row})&&document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`,10000));assert.equal(await d.ev(`(${row}).classList.contains('is-self')`),true);out.original=await d.ev(fingerprint(false));
  if(mode==='open'){await tap(d,`document.querySelector('.main-chat-compose textarea')`);assert.ok(await d.until('window.__roraKeyboardCover>0',5000));}
  out.keyboardAtStart=await d.ev('window.__roraKeyboardCover||0');
  out.positionSamples=[];
  for(let i=0;i<8;i++){
   const g=await d.ev(`(()=>{const r=(${row}).getBoundingClientRect(),b=document.querySelector('.main-chat-body').getBoundingClientRect();return {row:r.toJSON(),body:b.toJSON(),dpr:devicePixelRatio,keyboardTop:innerHeight-(window.__roraKeyboardCover||0)}})()`);out.positionSamples.push(g);
   const top=g.body.top+40,bottom=Math.min(g.body.bottom,g.keyboardTop)-45,cy=g.row.y+g.row.height/2;if(cy>top&&cy<bottom)break;
   const x=g.body.x+g.body.width*.62,y1=cy<top?top+15:bottom-15,y2=cy<top?bottom-15:top+15;
   adb('shell','input','swipe',...[x,y1,x,y2].map(v=>String(Math.round(v*g.dpr))),'550');await sleep(300);
  }
  if(!await d.ev(`(${row}).classList.contains('is-selected')`))await tap(d,`(${row}).querySelector('.main-chat-text')`);
  await tap(d,`(${row}).querySelector('summary')`);out.keyboardBeforeEntry=await d.ev('window.__roraKeyboardCover||0');
  await tap(d,`[...(${row}).querySelectorAll('.rora-msg-actions-popover button')].find(b=>b.textContent.trim()==='Edit message')`);
  assert.ok(await d.until(`document.querySelector('.main-chat-inline-edit textarea')&&window.__roraKeyboardCover>0`,5000));await sleep(900);
  out.geometry=await d.ev(`(()=>{const f=document.querySelector('.main-chat-inline-edit'),b=document.querySelector('.main-chat-body').getBoundingClientRect(),cover=window.__roraKeyboardCover||0;return {keyboardTop:innerHeight-cover,cover,focused:document.activeElement===f.querySelector('textarea'),buttons:[...f.querySelectorAll('button')].map(x=>{const r=x.getBoundingClientRect();return {label:x.textContent,rect:r.toJSON(),hit:x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),aboveKeyboard:r.bottom<=innerHeight-cover,insideBody:r.top>=b.top&&r.bottom<=b.bottom}})}})()`);
  assert.equal(await d.ev(fingerprint(true)),out.original);assert.ok(out.geometry.buttons.every(x=>x.hit&&x.aboveKeyboard&&x.insideBody));out.result='PASS_GEOMETRY_OWNER_OBSERVATION_PENDING';
 }
 out.after=await snapshot(d);assert.equal(out.after.actions,0);
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1;}finally{finish(d,out,name+'.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,keyboardAtStart:out.keyboardAtStart,keyboardBeforeEntry:out.keyboardBeforeEntry,geometry:out.geometry},null,2)+'\n');
