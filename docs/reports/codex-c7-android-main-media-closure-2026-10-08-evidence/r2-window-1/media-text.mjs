import assert from 'node:assert/strict';
import {existsSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Device,sleep} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8',timeout:15000}).trim();assert.equal(adb('forward','--list'),'');
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2,build:'pr-12',thread:210};const dev=new Device(out);
const rowClick=`(()=>{const r=[...document.querySelectorAll('.main-thread-row')].find(x=>{const f=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return f&&String(x[f]?.key)==='210'});r?.click();return Boolean(r)})()`;
try{
 adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await dev.connect();await dev.openMessages();assert.ok(await dev.ev(rowClick));await sleep(800);
 out.before=await dev.ev(`({length:document.querySelector('.main-chat-compose textarea')?.value.length,files:document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length})`);assert.equal(out.before.length,0);assert.equal(out.before.files,0);
 out.fixture=await dev.attachViaPicker(n=>/Video taken on Oct 7, 2026 5:58 PM/.test(n['content-desc']||''));assert.equal(out.fixture.result,'attached');
 const stamp=new Date().toISOString().slice(11,19).replaceAll(':','');out.mediaCue='[8B test] C7 R2 video '+stamp;out.textCue=out.mediaCue+' text';dev.track.cues.push(out.mediaCue,out.textCue);
 await dev.ev(`(()=>{const cues=${JSON.stringify([out.mediaCue,out.textCue])},timeline=[];let last='';const sample=()=>{const rows=[...document.querySelectorAll('.main-chat-row.is-self')].filter(r=>cues.includes((r.querySelector('.main-chat-text')?.textContent||'').trim())).map(r=>{const id=r.closest('[data-message-id]')?.getAttribute('data-message-id')||'';return{cue:cues.indexOf((r.querySelector('.main-chat-text')?.textContent||'').trim()),id:/^\\d+$/.test(id)?id:null,state:r.classList.contains('is-failed')?'failed':r.classList.contains('is-pending')?'pending':'sent',label:r.querySelector('.main-chat-row-status,.main-chat-row-failed')?.textContent?.trim()||null,video:Boolean(r.querySelector('video'))}});const sig=JSON.stringify(rows);if(sig!==last){last=sig;timeline.push({atUtc:new Date().toISOString(),rows});}};const observer=new MutationObserver(sample);observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});sample();window.__c7Media={timeline,observer,sample};})()`);
 out.mediaTapAtUtc=new Date().toISOString();await dev.typeAndSend(out.mediaCue,{realTap:true});
 assert.ok(await dev.until(`document.querySelector('.main-chat-compose textarea')?.value === ''`,5000));
 out.beforeText=await dev.ev(`(()=>{window.__c7Media.sample();return window.__c7Media.timeline.at(-1)})()`);
 out.textTapAtUtc=new Date().toISOString();await dev.typeAndSend(out.textCue,{realTap:true});
 const acceptedDeadline=Date.now()+20000;while(Date.now()<acceptedDeadline&&!dev.net.some(e=>e.kind==='send'&&e.status===201&&e.summary?.attachments?.length))await sleep(100);
 out.accepted=dev.net.filter(e=>e.kind==='send').map(({status,op,summary})=>({status,op,summary}));
 out.beforeRefresh=await dev.ev(`(()=>{window.__c7Media.sample();return window.__c7Media.timeline.at(-1)})()`);
 // A normal leave/reopen drives the persisted thread projection, not an injected response.
 assert.ok(await dev.ev(`(()=>{const b=document.querySelector('button[aria-label="Back to conversations"]');b?.click();return Boolean(b)})()`));await sleep(300);assert.ok(await dev.ev(rowClick));await sleep(800);
 out.afterRefresh=await dev.ev(`(()=>{window.__c7Media.sample();return window.__c7Media.timeline.at(-1)})()`);
 const released=await dev.until(`(()=>{window.__c7Media.sample();const r=window.__c7Media.timeline.at(-1)?.rows||[];return r.length===2&&r.every(x=>x.state==='sent'&&!x.label)&&r.find(x=>x.cue===0)?.video})()`,90000,200);
 out.timeline=await dev.ev('window.__c7Media.timeline');
 out.copies=await dev.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/210?limit=20',{credentials:'include'});const j=await r.json();return{status:r.status,messages:(j.messages||[]).filter(m=>${JSON.stringify([out.mediaCue,out.textCue])}.includes(m.body)).map(m=>({id:m.id,cue:m.body===${JSON.stringify(out.mediaCue)}?0:1,createdAt:m.createdAt,visibleAt:m.visibleAt,admission:m._moderation?.admission||null,attachments:(m.attachments||[]).map(a=>({type:a.type,size:a.size}))}))}})()`);
 out.maxMediaRows=Math.max(...out.timeline.map(t=>t.rows.filter(r=>r.cue===0).length));out.maxTextRows=Math.max(...out.timeline.map(t=>t.rows.filter(r=>r.cue===1).length));
 assert.ok(released);assert.equal(out.maxMediaRows,1);assert.equal(out.maxTextRows,1);assert.equal(out.copies.messages.filter(x=>x.cue===0).length,1);assert.equal(out.copies.messages.filter(x=>x.cue===1).length,1);
 out.result='PASS';
}catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=error.code==='ERR_ASSERTION'?'Assertion failed; inspect sanitized evidence':'Interrupted; private details omitted';process.exitCode=1;}
finally{if(dev.s){try{out.timeline=await dev.ev(`(()=>{const o=window.__c7Media;if(!o)return null;o.observer.disconnect();o.sample();delete window.__c7Media;return o.timeline})()`);}catch{}}out.network=dev.net.map(({t,...r})=>r);dev.close();adb('forward','--remove','tcp:9222');out.finishedAtUtc=new Date().toISOString();out.forwardRemoved=true;writeFileSync(file,JSON.stringify(out,null,2)+'\n');}
process.stdout.write(JSON.stringify({result:out.result,fixture:out.fixture,beforeText:out.beforeText,beforeRefresh:out.beforeRefresh,afterRefresh:out.afterRefresh,copies:out.copies,maxMediaRows:out.maxMediaRows,maxTextRows:out.maxTextRows,error:out.error||null})+'\n');
