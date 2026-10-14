import {writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Device,adb,sleep} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));
const out={atUtc:new Date().toISOString(),requests:[],errors:[]},d=new Device(out),map=new Map();
try{
 assert.equal(adb('forward','--list').trim(),'');await d.connect();
 d.s.on(e=>{const p=e.params||{};if(e.method==='Network.requestWillBeSent'){const u=new URL(p.request.url);if(u.host.endsWith('.supabase.co')){const r={host:u.host,sourceSha256:createHash('sha256').update(p.request.url).digest('hex'),type:p.type};map.set(p.requestId,r);out.requests.push(r);}}const r=map.get(p.requestId);if(r&&e.method==='Network.loadingFailed')Object.assign(r,{error:p.errorText,blockedReason:p.blockedReason});if(r&&e.method==='Network.responseReceived')Object.assign(r,{status:p.response.status,mime:p.response.mimeType});});
 await tap(d,`document.querySelector('button[aria-label="2 comments"]')`);assert.ok(await d.until(`document.querySelector('.main-comments-sheet')`,5000));await sleep(1600);
 out.rendered=await d.ev(`(()=>{const n=document.querySelector('.main-comments-sheet'),name=n.querySelector('.main-feed-verse-name');return {titleFont:getComputedStyle(name).fontFamily,titleFontLoaded:document.fonts.check('16px '+getComputedStyle(name).fontFamily),nameSize:getComputedStyle(name).fontSize,rows:[...n.querySelectorAll('.main-media-comment-item')].map(row=>({nameSize:getComputedStyle(row.querySelector('.main-media-comment-head p')).fontSize,nameWeight:getComputedStyle(row.querySelector('.main-media-comment-head p')).fontWeight,bodySize:getComputedStyle(row.querySelector('.main-media-comment-text')).fontSize,avatars:[...row.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,complete:i.complete,width:i.getBoundingClientRect().width}))}))}})()`);
 // Retry only an existing media GET; no alternate media path or credentials.
 out.read=await d.ev(`(async()=>{const src=document.querySelector('.main-comments-sheet img')?.currentSrc;if(!src)return null;try{const r=await fetch(src,{signal:AbortSignal.timeout(6000)});return {status:r.status}}catch{return {failed:true}}})()`);
 await sleep(150);await tap(d,`document.querySelector('.main-comments-sheet button[aria-label="Close"]')`);assert.ok(await d.until(`!document.querySelector('.main-comments-sheet')`,5000));
 out.result='OBSERVED_EXISTING_AVATAR_LOAD_FAILURE';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{d.close();adb('forward','--remove','tcp:9222');out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');}
