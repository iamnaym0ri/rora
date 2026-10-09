// Adapted from the existing Oct7 ordinary-session release smoke. Only 50 -> 64 / thread208.
// No privileged actor, injected moderation outcome, recipient phone or production configuration change.
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {mintSession,dropSession} from '../../../../backend-logic/scripts/intelligence/e2eSession.mjs';
const pg=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url))('pg');
const API='https://api.rorasocial.com',R='b4642c052118e47f296f9373b494e0deb673d1ae',T=208;
const dir='/tmp/rora-c7-r1-smoke',file=new URL('./media-smoke.json',import.meta.url),db=new pg.Client({connectionString:process.env.DATABASE_URL,application_name:'rora_c7_scoped_release_smoke'});
const sessions=[],out={batch:'RORA-C7-20261008',R,candidate_revision:1,started_at:new Date().toISOString(),scope:{sender:50,recipient:64,thread:T,livePhoneWindow:false},cases:[],sessionsRemoved:false};
const save=()=>fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const get=async(path,s)=>{const r=await fetch(API+path,{headers:s?.headers,signal:AbortSignal.timeout(20000)});return {status:r.status,body:await r.json().catch(()=>({}))}};
const thread=s=>get(`/rora/main/messages/threads/${T}?limit=10`,s);const list=s=>get('/rora/main/messages/threads',s);
const row=(b,id)=>(b.messages||b.items||b.rows||[]).find(x=>String(x.id)===String(id));
const admission=async id=>(await db.query(`select id,state,admitted_at,released_at,assessment->'decision'->>'action' action from media_admissions where subject_type='main_dm_message' and subject_id=$1`,[String(id)])).rows[0];
const unread=async()=>Number((await db.query('select coalesce(sum(unread_count),0)::int n from main_thread_unread_counts_v1(64) where thread_id=208')).rows[0].n);
const effects=async id=>{const x=(await db.query(`select
 (select count(*)::int from main_messages m where m.sender_id=50 and m.client_operation_id=(select client_operation_id from main_messages where id=$1)) messages,
 (select count(*)::int from client_operation_receipts r where r.user_id=50 and r.kind='main_message' and r.operation_id=(select client_operation_id from main_messages where id=$1)) receipts,
 (select count(*)::int from media_safety_release_outbox where subject_type='main_dm_message' and subject_id=$1::text) outbox,
 (select count(*)::int from inbox_events where idempotency_key like 'dm:'||$1::text||':%') inbox,
 (select count(*)::int from main_message_notification_jobs where message_id=$1) notification_jobs,
 (select visible_at from main_messages where id=$1) visible_at`,[id])).rows[0];
 x.outbox_rows=(await db.query(`select id,done_at,attempts,(select jsonb_agg(k order by k) from jsonb_object_keys(effects) k) effect_names from media_safety_release_outbox where subject_type='main_dm_message' and subject_id=$1`,[String(id)])).rows;
 return x;};
async function session(userId){const s=await mintSession({userId,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:15*60*1000});sessions.push(s);const r=await fetch(API+'/rora/main/csrf',{headers:{cookie:s.cookie},signal:AbortSignal.timeout(20000)});assert.equal(r.status,200,'CSRF ordinary session');const body=await r.json();const xsrf=r.headers.getSetCookie().map(c=>c.split(';')[0]).find(c=>c.startsWith('XSRF-TOKEN='))?.slice(11)||body.csrfToken||body.token;assert.ok(xsrf,'CSRF token');s.headers={cookie:`${s.cookie}; XSRF-TOKEN=${xsrf}`,'x-csrf-token':xsrf};return s;}
async function media(url,s,range=false){const u=new URL(url,API);assert.equal(u.origin,API,'media remains on own API');const r=await fetch(u,{headers:{...s?.headers,...(range?{Range:'bytes=0-1023'}:{})},redirect:'manual',signal:AbortSignal.timeout(30000)});const bytes=Buffer.from(await r.arrayBuffer());return {status:r.status,type:r.headers.get('content-type'),range:r.headers.get('content-range'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};}
await db.connect();
try{
 const health=await get('/health');assert.equal(health.body.deployedSha,R,'API exact R before smoke');
 const accounts=(await db.query(`select id,role,is_minor,(select count(*)::int from push_installations i where i.user_id=r.id and i.disabled_at is null and i.detached_at is null) attached from rora r where id in(50,64) order by id`)).rows;
 assert.equal(accounts.length,2);assert.ok(accounts.every(x=>x.role==='user'&&!x.is_minor&&x.attached===0),'ordinary adult phone-less accounts');
 const members=(await db.query('select user_id from main_message_participants where thread_id=208 order by user_id')).rows.map(r=>Number(r.user_id));assert.deepEqual(members,[50,64]);out.fixtureAccounts=accounts;
 const sender=await session(50),recipient=await session(64);
 // Start no second case on an error; saved operation IDs remain private, never automatically replayed.
 for(const [label,name,mime] of [['image','smoke.png','image/png'],['video','smoke.mp4','video/mp4']]){
  const operation=randomUUID(),start=Date.now(),beforeUnread=await unread();
  const privatePath=dir+'/'+label+'-operation.json';assert.ok(!fs.existsSync(privatePath),'Do not replay an existing smoke operation');fs.writeFileSync(privatePath,JSON.stringify({operation,at:new Date().toISOString()}),{mode:0o600});
  const c={label,operation_prefix:operation.slice(0,8),unread_before:beforeUnread};out.cases.push(c);save();
  const form=new FormData();form.append('threadId',String(T));form.append('text',`[8B test] C7 release ${label}`);form.append('attachments',new Blob([fs.readFileSync(dir+'/'+name)],{type:mime}),name);
  const res=await fetch(API+'/rora/main/messages/send',{method:'POST',body:form,headers:{...sender.headers,'Idempotency-Key':operation},signal:AbortSignal.timeout(60000)});const body=await res.json().catch(()=>({}));
  const msg=body.payload||body.message||body;c.send_status=res.status;c.message_id=msg?.id??null;c.send_ms=Date.now()-start;c.sender_send_admission=msg?._moderation?.admission?.state??null;save();assert.equal(res.status,201,'send must succeed');assert.ok(c.message_id);assert.equal(c.sender_send_admission,'checking');
  const url=msg.attachments?.[0]?.url||msg.meta?.attachments?.[0]?.url;assert.ok(url,'owner media reference present');
  const heldBefore=await admission(c.message_id);c.held_before={state:heldBefore?.state,released_at:heldBefore?.released_at};
  const [own,rail,other,heldBytes,heldRange,heldAnon,heldEffects]=await Promise.all([thread(sender),list(sender),thread(recipient),media(url,recipient),media(url,recipient,true),media(url,null),effects(c.message_id)]);
  const heldAfter=await admission(c.message_id);const ownRow=row(own.body,c.message_id),railThread=rail.body.threads?.find(t=>String(t.id)===String(T));
  c.held_after={state:heldAfter?.state,released_at:heldAfter?.released_at};c.sender_thread_admission=ownRow?._moderation?.admission?.state??null;c.sender_thread_preview_admission=own.body.thread?.lastMessage?._moderation?.admission?.state??null;c.sender_rail={status:rail.status,contains_held_preview:String(railThread?.lastMessage?.id)===String(c.message_id),prior_preview_admission:railThread?.lastMessage?._moderation?.admission?.state??null,contract:'Rail previews include delivered messages only; held first deliveries do not reorder the rail.'};
  c.recipient_visible_while_held=Boolean(row(other.body,c.message_id));c.held_media=heldBytes;c.held_range=heldRange;c.held_anonymous=heldAnon;c.held_effects=heldEffects;save();
  assert.equal(heldBefore.released_at,null,'held before probes');assert.equal(heldAfter.released_at,null,'held after probes (otherwise observation raced release)');assert.equal(own.status,200);assert.equal(other.status,200);assert.equal(c.sender_thread_admission,'checking');assert.equal(c.sender_thread_preview_admission,'checking');assert.equal(c.sender_rail.contains_held_preview,false);assert.equal(c.recipient_visible_while_held,false);for(const p of [heldBytes,heldRange,heldAnon])assert.equal(p.status,404,'held bytes denied');assert.equal(heldEffects.outbox,0);assert.equal(heldEffects.inbox,0);assert.equal(heldEffects.notification_jobs,0);assert.equal(heldEffects.visible_at,null);c.unread_while_held=await unread();assert.equal(c.unread_while_held,beforeUnread);
  let a;
  while(Date.now()-start<150000){a=await admission(c.message_id);if(['released','refused','awaiting_review'].includes(a?.state))break;await sleep(500)}
  c.final_admission={state:a?.state,action:a?.action,admitted_at:a?.admitted_at,released_at:a?.released_at};save();assert.equal(a?.state,'released','Harmless media must release normally, never force release');
  let finalEffects;
  for(let n=0;n<50;n++){finalEffects=await effects(c.message_id);if(finalEffects.outbox_rows.length===1&&finalEffects.outbox_rows[0].done_at&&finalEffects.inbox===1)break;await sleep(500)}
  const [visible,ownerFinal,railFinal,bytes,anon]=await Promise.all([thread(recipient),thread(sender),list(sender),media(url,recipient,label==='video'),media(url,null)]);
  c.recipient_visible=Boolean(row(visible.body,c.message_id));c.recipient_admission_exposed=Boolean(row(visible.body,c.message_id)?._moderation?.admission);c.sender_final_admission=row(ownerFinal.body,c.message_id)?._moderation?.admission?.state??null;c.sender_rail_final_admission=railFinal.body.threads?.find(t=>String(t.id)===String(T))?.lastMessage?._moderation?.admission?.state??null;c.released_media=bytes;c.released_anonymous=anon;c.final_effects=finalEffects;c.unread_after=await unread();c.admission_to_release_ms=new Date(a.released_at)-new Date(a.admitted_at);
  assert.ok(c.recipient_visible);assert.equal(c.recipient_admission_exposed,false);assert.equal(c.sender_final_admission,'released');assert.equal(c.sender_rail_final_admission,'released');assert.equal(bytes.status,label==='video'?206:200);assert.ok(bytes.type.startsWith(label==='video'?'video/':'image/'));if(label==='video'){assert.match(bytes.range,/^bytes 0-1023\/\d+$/);assert.equal(bytes.bytes,1024)}assert.equal(anon.status,404);assert.equal(finalEffects.messages,1);assert.equal(finalEffects.receipts,1);assert.equal(finalEffects.outbox,1);assert.equal(finalEffects.inbox,1);assert.equal(finalEffects.notification_jobs,1);assert.deepEqual(finalEffects.outbox_rows[0].effect_names,['deliver','reopen_seats','signal_unread']);assert.equal(c.unread_after-beforeUnread,1);c.status='PASS';save();console.log(JSON.stringify({label,status:'PASS',message_id:c.message_id,admission_to_release_ms:c.admission_to_release_ms}));
 }
 out.status='PASS';
}catch(e){out.status='FAIL';out.error=String(e.message);process.exitCode=1;console.error(JSON.stringify({smoke:'FAIL',error:out.error}));}
finally{
 out.session_cleanup=[];for(const s of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});out.session_cleanup.push({user_id:s.user.id,removed:true})}catch{out.session_cleanup.push({user_id:s.user.id,removed:false});process.exitCode=1}}
 out.sessionsRemoved=out.session_cleanup.length===sessions.length&&out.session_cleanup.every(s=>s.removed);await db.end();out.finished_at=new Date().toISOString();save();console.log(JSON.stringify({status:out.status,sessionsRemoved:out.sessionsRemoved,cases:out.cases.map(c=>({label:c.label,id:c.message_id,status:c.status??'INCOMPLETE'}))}));
}
