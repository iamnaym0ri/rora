// Owner-granted 2.2.7 smoke (retarget of release-2-2-6-application/tools/smoke226.mjs db1a5473…), proposal section 6
// table. Owner-controlled fixture account 28 only (the proposal's "Account 30 (or 28)"): account 30 owns no plain
// Aesthetic Verse (its only Verse, 313, is a public Reader), so the post goes to account 28's own existing plain
// Aesthetic Verse 140 (aesthetic_club, no recipe = the AestheticPhoneComposer path of 117; invite-only; active members
// are fixtures only), with the composer's own "Only me" visibility. Unauthenticated requests. Generated benign images
// only. New transient sessions through R2.2.7's backend-logic/scripts/intelligence/e2eSession.mjs (sha256 9ba62edf…,
// = R's blob), each dropped after. No call is placed, joined, answered or hung up; no refusal is provoked; no notice or
// report is submitted; no membership changes. No automatic retry: a recorded create is never repeated.
//   node smoke227.mjs reads | post-create | post-reverse
import fs from 'node:fs';import crypto from 'node:crypto';
import {BASE,env,ro,require} from './db.mjs';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const sharp=require('sharp');
const API='https://api.rorasocial.com',DIR=BASE+'/smoke';fs.mkdirSync(DIR,{recursive:true});
const R='1813399ec330a78223034c69073ac228effcea32';
const statePath=DIR+'/fixtures.json',ledger=DIR+'/ledger.jsonl',social=BASE+'/../../social-ledger.md';
const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{};
const sessions=new Map();
const ACTOR=28,VERSE={verseType:'aesthetic_club',verseId:140};
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');fs.appendFileSync(social,'\n- R2.2.7 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));};
const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2)+'\n');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const must=(v,label)=>{if(!v)throw Error(label);};
async function request(userId,method,path,{body,form,headers:extra}={}){
 must(path.startsWith('/'),'API-relative path required');
 const s=userId==null?null:sessions.get(userId);must(userId==null||s,'session missing');
 const headers={'user-agent':'Mozilla/5.0 Rora-release227-smoke',accept:'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/',...(extra||{})};
 if(s){headers.cookie=[...s.jar].map(([k,v])=>k+'='+v).join('; ');if(s.csrf&&method!=='GET')headers['x-csrf-token']=s.csrf;}
 if(body)headers['content-type']='application/json';
 const r=await fetch(API+path,{method,headers,body:form||(body?JSON.stringify(body):undefined),redirect:'manual',signal:AbortSignal.timeout(240000)});
 if(s)for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i).trim(),kv.slice(i+1).trim());}
 const bytes=Buffer.from(await r.arrayBuffer());let json=null;try{json=JSON.parse(bytes.toString())}catch{}
 return {status:r.status,json};
}
async function session(userId){
 if(sessions.has(userId))return;must(userId===ACTOR,'unauthorized smoke actor');
 const m=await mintSession({userId,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:30*60*1000});
 const i=m.cookie.indexOf('=');sessions.set(userId,{sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]]),csrf:null});
 log({step:'session_minted',account:userId,ttlMinutes:30});
 const c=await request(userId,'GET','/rora/main/csrf');sessions.get(userId).csrf=c.json?.token;
 const me=await request(userId,'GET','/rora/main/me');const id=me.json?.user?.id??me.json?.id??me.json?.account?.id;
 log({step:'session_verified',account:userId,csrf:c.status,me:me.status,identityMatches:Number(id)===userId});
 must(c.status===200&&sessions.get(userId).csrf&&Number(id)===userId,'session not accepted');
}
const liveCalls=()=>ro('operator',async q=>({live:await q(`SELECT count(*)::int n FROM public.call_sessions WHERE lifecycle_version=2 AND status<>'ended' AND answered_at IS NULL AND unanswered_until>now()`),total:await q(`SELECT count(*)::int n FROM public.call_sessions`),events:await q(`SELECT count(*)::int n FROM public.call_events`)}));
async function reads(){
 // Health, legal, known content (public)
 const h=await request(null,'GET','/health');const w=h.json?.workers||{};const nonOk=Object.entries(w).filter(([,x])=>x?.status!=='ok').map(([k])=>k);
 const kc=h.json?.knownContent||{};const pd=(kc.matchers||[]).find(m=>m.provider==='photodna');
 log({step:'health',http:h.status,status:h.json?.status,deployedSha:h.json?.deployedSha,workers:Object.keys(w).length,nonOk,knownContent:kc.state,photodna:pd&&{enabled:pd.enabled,state:pd.state},arachnid:(kc.matchers||[]).find(m=>m.provider==='arachnid_shield')?.enabled??null});
 must(h.status===200&&h.json?.status==='ok'&&h.json?.deployedSha===R&&nonOk.every(k=>k==='essential.account_deletion')&&pd&&pd.enabled===false,'health/known-content check failed');
 const lc=await request(null,'GET','/rora/main/legal/catalog');
 log({step:'legal_catalog',http:lc.status,current:{terms:lc.json?.current?.terms??null,privacy:lc.json?.current?.privacy??null},upcoming:{terms:lc.json?.upcoming?.terms??null,privacy:lc.json?.upcoming?.privacy??null,effectiveDate:lc.json?.upcoming?.effectiveDate??null},activationAllowed:lc.json?.activationAllowed??null});
 must(lc.status===200,'legal catalog read failed');
 // Calls: read-only, never transitions a call
 const before=await liveCalls();log({step:'call_prerequisite',liveRingingV2:before.live[0].n,sessions:before.total[0].n,events:before.events[0].n});
 must(before.live[0].n===0,'a live v2 call exists; incoming read could transition it; stop');
 await session(ACTOR);
 const r=await request(ACTOR,'GET','/rora/main/calls/incoming');log({step:'calls_incoming_read',account:ACTOR,http:r.status,available:r.json?.available,calls:Array.isArray(r.json?.calls)?r.json.calls.length:null});
 must(r.status===200&&r.json?.available===true&&Array.isArray(r.json?.calls)&&r.json.calls.length===0,'incoming calls read failed');
 const anon=await request(null,'GET','/rora/main/calls/incoming');log({step:'calls_incoming_unauthenticated',http:anon.status});must([401,403].includes(anon.status),'unauthenticated incoming read not refused');
 const after=await liveCalls();log({step:'call_postcondition',liveRingingV2:after.live[0].n,sessions:after.total[0].n,events:after.events[0].n,unchanged:after.total[0].n===before.total[0].n&&after.events[0].n===before.events[0].n});
 must(after.total[0].n===before.total[0].n&&after.events[0].n===before.events[0].n,'call rows changed during read-only smoke');
 // Verse Logs (122, migration 46): the owner's own Verse
 const a=await request(ACTOR,'GET',`/verses/${VERSE.verseId}/admin/audit?kind=post_outcomes`);
 log({step:'verse_logs_post_outcomes',account:ACTOR,verseId:VERSE.verseId,http:a.status,available:a.json?.audit?.available??null,entries:Array.isArray(a.json?.audit?.entries)?a.json.audit.entries.length:null,code:a.json?.code??null});
 must(a.status===200&&a.json?.audit?.available===true,'Verse Logs post_outcomes not available');
 state.reads={passedAt:new Date().toISOString()};save();
}
const postFacts=id=>ro('service_role',async q=>({
 post:await q(`SELECT id,btrim(verse_id) verse_id,user_id,visibility,jsonb_array_length(coalesce(media,'[]'::jsonb)) media FROM public.rora_posts WHERE id=$1`,[id]),
 moderation:await q(`SELECT visibility_state,decision_state FROM public.moderation_subject_state WHERE subject_type='post' AND subject_id=$1`,[String(id)]),
 admissions:await q(`SELECT state,hold_reason,assessment #>> '{capabilities,suitability.image,status}' image_status,assessment #>> '{capabilities,suitability.image,outcome}' image_outcome FROM public.media_admissions WHERE subject_type='post' AND subject_id=$1 ORDER BY id`,[String(id)]),
 outcomes:await q(`SELECT action_type,count(*)::int n FROM public.verse_owner_audit_events WHERE verse_id=$1 AND target_id=$2 GROUP BY 1`,[VERSE.verseId,String(id)])}));
async function slotStatus(op,slot,source){const r=await request(ACTOR,'POST',`/verses/aesthetic/posts/uploads/${op}/${slot}/status?verseType=${VERSE.verseType}&verseId=${VERSE.verseId}`,{body:{source},headers:{'cache-control':'no-store'}});
 return {http:r.status,contract:r.json?.contract??null,state:r.json?.state??null,consumer:r.json?.consumer??null,slot:r.json?.media?.slot??null};}
async function postCreate(){
 must(state.reads?.passedAt,'reads first');must(!state.post,'post fixture already recorded; refuse duplicate creation');await session(ACTOR);
 const op=crypto.randomUUID();const sources=[];fs.mkdirSync(DIR+'/media',{recursive:true});
 for(const slot of [0,1]){const raw=Buffer.alloc(128*128*3),c=crypto.randomBytes(3);for(let i=0;i<128*128;i++){raw[i*3]=(c[0]+(i%128)*2)%256;raw[i*3+1]=(c[1]+Math.floor(i/128)*2)%256;raw[i*3+2]=(c[2]+slot*90)%256;}
  const bytes=await sharp(raw,{raw:{width:128,height:128,channels:3}}).png().toBuffer();const name=`sweep-test-generated-${slot}.png`;fs.writeFileSync(DIR+'/media/'+name,bytes);
  sources.push({source:{name,type:'image/png',size:bytes.length,sha256:sha(bytes)},bytes});}
 state.post={target:VERSE,operationId:op,sources:sources.map(s=>s.source),createdAt:new Date().toISOString(),stageAttempted:[],createAttempted:false};save();
 for(const [slot,{source,bytes}] of sources.entries()){
  const form=new FormData();form.append('source',JSON.stringify(source));form.append('file',new Blob([bytes],{type:'image/png'}),source.name);
  state.post.stageAttempted.push(slot);save();const t0=Date.now();
  const r=await request(ACTOR,'POST',`/verses/aesthetic/posts/uploads/${op}/${slot}?verseType=${VERSE.verseType}&verseId=${VERSE.verseId}`,{form});
  log({step:'post_stage',operationId:op,slot,sha256:source.sha256,http:r.status,contract:r.json?.contract??null,state:r.json?.state??null,code:r.json?.code??null,elapsedMs:Date.now()-t0});
  must([200,201].includes(r.status)&&r.json?.state==='stored','stage did not confirm stored');
  const s=await slotStatus(op,slot,source);log({step:'post_stage_status_before_create',operationId:op,slot,...s});
  must(s.http===200&&s.state==='stored'&&(!s.consumer||s.consumer.state==='none'),'stage not stored/unconsumed; no create');
 }
 const meta={verseId:VERSE.verseId,verseType:VERSE.verseType,caption:'[sweep-test] release 2.2.7 two generated squares',location:'',mood:'',primaryAesthetic:null,vibeTags:[],hashtags:[],
  visibility:'private',contentWarning:false,allowComments:true,showLikes:true,allowRemix:true,style:{layout:'carousel',grain:20},coverIndex:0,
  mediaMeta:sources.map((s,i)=>({id:`m${i}`,kind:'image',name:s.source.name,size:s.source.size,alt:'',isCover:i===0,existing:false,removed:false,url:null})),
  stagedMedia:{operationId:op,items:sources.map((s,slot)=>({slot,source:s.source,alt:'',isCover:slot===0}))}};
 const form=new FormData();form.append('meta',JSON.stringify(meta));
 state.post.createAttempted=true;save();const t0=Date.now();
 const c=await request(ACTOR,'POST','/verses/aesthetic/posts/create',{form,headers:{'idempotency-key':op}});
 const postId=c.json?.post?.id??c.json?.postId??null;if(postId){state.post.postId=postId;save();}
 log({step:'post_create',operationId:op,http:c.status,postId,ok:c.json?.ok??null,responseMedia:Array.isArray(c.json?.post?.media)?c.json.post.media.length:null,code:c.json?.code??null,elapsedMs:Date.now()-t0});
 must(c.status===200&&postId,'create failed; no automatic replay');
 const f=await postFacts(postId);
 log({step:'post_row',postId,rows:f.post.length,verseId:f.post[0]?.verse_id??null,author:f.post[0]?.user_id??null,visibility:f.post[0]?.visibility??null,media:f.post[0]?.media??null});
 must(f.post.length===1&&f.post[0].verse_id===String(VERSE.verseId)&&Number(f.post[0].user_id)===ACTOR&&f.post[0].media===2,'one post with both images not confirmed');
 for(const [slot,{source}] of sources.entries()){const s=await slotStatus(op,slot,source);log({step:'post_stage_status_after_create',operationId:op,slot,...s});
  must(s.http===200&&s.consumer?.state==='post'&&String(s.consumer?.post?.id)===String(postId),'stage status does not name the post');}
 // The new worker's decision for these benign images (observation only; bounded)
 const t1=Date.now(),end=t1+4*60000;let last='';let g=f;
 while(Date.now()<end){if(!g.admissions.length&&Date.now()-t1>60000)break;g=await postFacts(postId);const key=JSON.stringify([g.moderation,g.admissions]);if(key!==last){log({step:'post_admission',postId,moderation:g.moderation,admissions:g.admissions});last=key;}
  if(g.admissions.length&&g.admissions.every(a=>!['checking','pending','queued'].includes(a.state)))break;await new Promise(r=>setTimeout(r,5000));}
 log({step:'post_fixture_ready',postId,operationId:op,outcomeLogEntries:g.outcomes});
}
async function postReverse(){
 const p=state.post;must(p?.postId&&!p.deleted,'no live post fixture');await session(ACTOR);
 const r=await request(ACTOR,'DELETE',`/verses/aesthetic/posts/${p.postId}?verseType=${VERSE.verseType}&verseId=${VERSE.verseId}`);
 log({step:'post_delete',postId:p.postId,http:r.status,ok:r.json?.ok??null,code:r.json?.code??null});must(r.status===200,'author delete failed');p.deleted=true;save();
 const f=await postFacts(p.postId);
 const slots=[];for(const [slot,source] of p.sources.entries())slots.push({slot,...await slotStatus(p.operationId,slot,source)});
 log({step:'post_reversal_verified',postId:p.postId,postRows:f.post.length,stageStatus:slots.map(s=>({slot:s.slot,http:s.http,state:s.state,consumer:s.consumer})),outcomeLogEntries:f.outcomes});
 must(f.post.length===0,'post row remains');
 state.post.reversalVerified=true;save();
}
try{const [cmd]=process.argv.slice(2);
 if(cmd==='reads')await reads();else if(cmd==='post-create')await postCreate();else if(cmd==='post-reverse')await postReverse();else throw Error('invalid smoke command');}
catch(e){log({step:'ERROR',code:e.code??null,message:String(e.message).slice(0,200)});process.exitCode=1;}
finally{for(const [account,s] of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'session_dropped',account});}catch(e){log({step:'session_drop_failed',account,code:e.code??null});process.exitCode=1;}}}
