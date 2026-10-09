// Owner PAUSE cleanup only. No case, send, relaunch or account change.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Device,adb} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));process.env.ANDROID_SERIAL='R5GL54K932P';
const entry=JSON.parse(readFileSync(new URL('./entry.json',import.meta.url),'utf8'));
const prior=JSON.parse(readFileSync(new URL('./lost-response.json',import.meta.url),'utf8'));
const out={startedAtUtc:new Date().toISOString(),reason:'Owner PAUSE: coordinator unavailable',build:'pr-12',R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2};const d=new Device(out);
try {
  await d.connect();
  out.cleanup=await d.ev(`(()=>{const f=document.querySelector('.main-chat-inline-edit');const known=f?.querySelector('textarea')?.value===${JSON.stringify(prior.cue)};if(known)f.querySelector('.main-chat-inline-edit-cancel')?.click();document.querySelectorAll('video').forEach(v=>v.pause());document.activeElement?.blur();const names=['__c7Checkpoint','__c7Removal','__c7Media','__c7Scroll','__c7Jump'];const present=names.filter(n=>Boolean(window[n]));window.__c7Checkpoint?.stop();window.__c7Removal?.stop();window.__c7Media?.observer?.disconnect();window.__c7Scroll?.restore();if(window.__c7Jump)clearInterval(window.__c7Jump.timer);for(const n of names)delete window[n];return{editWasPresent:!!f,knownTestEditCancelled:known,temporaryObserversFound:present,heldCallbackReleased:false}})()`);
  await d.s.send('Fetch.disable');await d.s.send('Emulation.setEmulatedMedia',{features:[]});
  out.storage=await d.ev(`(async()=>{const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))].map(x=>x.toString(16).padStart(2,'0')).join('');const summarize=async raw=>{const j=JSON.parse(raw||'{"rows":[]}');return{rows:j.rows.length,actions:j.rows.filter(r=>r.type==='action').map(r=>({id:r.value?.id,state:r.value?.state,attempts:r.value?.attempts})),drafts:await Promise.all(j.rows.filter(r=>r.type==='draft').map(async r=>({account:r.account,keySha256:await hash(r.key),valueSha256:await hash(JSON.stringify(r.value))})))}};const db=await new Promise((res,rej)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const record=await new Promise((res,rej)=>{const q=db.transaction('journal').objectStore('journal').get('current');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});db.close();return{legacy:await summarize(localStorage.getItem('rora.recovery.v1')),durable:await summarize(record?.raw),entryPath:[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src'),editing:Boolean(document.querySelector('.main-chat-inline-edit')),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches}})()`);
  const original=entry.final.durable.data.rowMetadata.filter(r=>r.type==='draft');
  out.originalDraftsPreserved=original.every(r=>out.storage.durable.drafts.some(x=>x.keySha256===r.keySha256&&x.valueSha256===r.valueSha256));
  const cookies=await d.s.send('Network.getCookies',{urls:['https://api.rorasocial.com']});const sid=cookies.result?.cookies?.find(x=>x.name==='connect.sid'&&x.domain==='api.rorasocial.com');
  out.sessionSha256=sid?createHash('sha256').update(sid.value).digest('hex'):null;out.sessionUnchanged=out.sessionSha256===entry.session.fingerprints[0].sha256;
  out.result='PAUSED_CLEAN';
}catch(error){out.result='PAUSED_CLEANUP_INCOMPLETE';out.error=String(error.message).slice(0,200);process.exitCode=1;}
finally{out.messageSendsDuringCleanup=d.net.filter(x=>x.kind==='send').length;d.close();adb('forward','--remove','tcp:9222');adb('shell','input','keyevent','3');out.forwardList=adb('forward','--list').trim();out.settings={animatorDurationScale:adb('shell','settings','get','global','animator_duration_scale').trim(),wifi:adb('shell','settings','get','global','wifi_on').trim(),data:adb('shell','settings','get','global','mobile_data').trim()};out.appBackgrounded=true;out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');}
process.stdout.write(JSON.stringify(out)+'\n');
