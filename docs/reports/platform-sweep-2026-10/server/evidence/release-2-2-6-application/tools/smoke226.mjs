// Owner-granted 2.2.6 smoke (retarget of release-2-2-4-application/smoke/smoke224.mjs and
// release-2-2-5-application/smoke/common.mjs). Owner-controlled fixtures 50 (and 28 for the read-only call history on
// its existing owner thread 2, as the proposal names), unauthenticated requests, generated media only. New transient
// sessions through R2.2.6's backend-logic/scripts/intelligence/e2eSession.mjs, each dropped after. No call is placed,
// joined, answered or hung up; no notice or report is submitted; no membership changes. No automatic retry.
//   node smoke226.mjs reads | image-create | image-check <label> | image-reverse
import fs from 'node:fs';import crypto from 'node:crypto';
import {BASE,env,ro,require} from './db.mjs';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const sharp=require('sharp');
const API='https://api.rorasocial.com',DIR=BASE+'/smoke';fs.mkdirSync(DIR,{recursive:true});
const statePath=DIR+'/fixtures.json',ledger=DIR+'/ledger.jsonl',social=BASE+'/../../social-ledger.md';
const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{};
const sessions=new Map();
const target={verseType:'aesthetic_club',verseId:293,room_id:164,channel_id:225,channelKey:'weekend-meetups'};
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');fs.appendFileSync(social,'\n- R2.2.6 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));};
const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2)+'\n');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const must=(v,label)=>{if(!v)throw Error(label);};
async function request(userId,method,path,{body,form,binary=false}={}){
 must(path.startsWith('/'),'API-relative path required');
 const s=userId==null?null:sessions.get(userId);must(userId==null||s,'session missing');
 const headers={'user-agent':'Mozilla/5.0 Rora-release226-smoke',accept:binary?'image/*':'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/'};
 if(s){headers.cookie=[...s.jar].map(([k,v])=>k+'='+v).join('; ');if(s.csrf&&method!=='GET')headers['x-csrf-token']=s.csrf;}
 if(body)headers['content-type']='application/json';
 const r=await fetch(API+path,{method,headers,body:form||(body?JSON.stringify(body):undefined),redirect:'manual',signal:AbortSignal.timeout(240000)});
 if(s)for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i).trim(),kv.slice(i+1).trim());}
 const bytes=Buffer.from(await r.arrayBuffer());let json=null;if(!binary)try{json=JSON.parse(bytes.toString())}catch{}
 return {status:r.status,json,bytes,type:r.headers.get('content-type'),cache:r.headers.get('cache-control')};
}
async function session(userId){
 if(sessions.has(userId))return;must([28,50].includes(userId)||userId===30,'unauthorized smoke actor');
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
 const before=await liveCalls();log({step:'call_prerequisite',liveRingingV2:before.live[0].n,sessions:before.total[0].n,events:before.events[0].n});
 must(before.live[0].n===0,'a live v2 call exists; incoming read could transition it; stop');
 await session(50);await session(28);
 for(const a of [50,28]){const r=await request(a,'GET','/rora/main/calls/incoming');log({step:'calls_incoming_read',account:a,http:r.status,available:r.json?.available,calls:Array.isArray(r.json?.calls)?r.json.calls.length:null});must(r.status===200&&r.json?.available===true&&Array.isArray(r.json?.calls)&&r.json.calls.length===0,'incoming calls read failed');}
 const anon=await request(null,'GET','/rora/main/calls/incoming');log({step:'calls_incoming_unauthenticated',http:anon.status});must([401,403].includes(anon.status),'unauthenticated incoming read not refused');
 const h=await request(28,'GET','/rora/main/calls/history?scope=main&threadId=2&limit=30');log({step:'call_history_read',account:28,threadId:2,http:h.status,available:h.json?.available,count:Array.isArray(h.json?.calls)?h.json.calls.length:null});must(h.status===200&&h.json?.available===true&&Array.isArray(h.json?.calls),'call history read failed');
 const after=await liveCalls();log({step:'call_postcondition',liveRingingV2:after.live[0].n,sessions:after.total[0].n,events:after.events[0].n,unchanged:after.total[0].n===before.total[0].n&&after.events[0].n===before.events[0].n});
 must(after.total[0].n===before.total[0].n&&after.events[0].n===before.events[0].n,'call rows changed during read-only smoke');
 state.reads={passedAt:new Date().toISOString()};save();
}
async function facts(f){return ro('service_role',async q=>({
 message:await q('SELECT m.id,m.room_id,m.channel_id,o.id media_id,md5(o.bucket||E\'\\n\'||o.object_key) key_fingerprint FROM public.verse_chat_messages m JOIN public.owned_media_objects o ON (o.bucket=m.media_storage_bucket AND o.object_key=m.media_storage_object_key) OR public.media_value_references_v1(to_jsonb(m.media_url),o) WHERE m.id=$1',[f.messageId]),
 moderation:await q("SELECT visibility_state FROM public.moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=$1",[f.messageId]),
 admissions:await q("SELECT id,state FROM public.media_admissions WHERE subject_type='verse_chat_message' AND subject_id=$1",[f.messageId])
}));}
const clearance=sha256=>ro('operator',async q=>({rows:await q(`SELECT matchers::text matchers,cleared_at FROM public.known_content_clearances WHERE owner_user_id=50 AND sha256=$1`,[sha256])}));
async function imageCreate(){
 must(!state.image,'image fixture already recorded; refuse duplicate creation');await session(50);
 const op=crypto.randomUUID();
 const raw=Buffer.alloc(96*96*3),color=crypto.randomBytes(3);for(let i=0;i<96*96;i++){raw[i*3]=(color[0]+i%96)%256;raw[i*3+1]=(color[1]+Math.floor(i/96))%256;raw[i*3+2]=color[2];}
 const bytes=await sharp(raw,{raw:{width:96,height:96,channels:3}}).png().toBuffer();fs.mkdirSync(DIR+'/media',{recursive:true});fs.writeFileSync(DIR+'/media/channel-generated.png',bytes);
 const source={name:'channel-generated.png',type:'image/png',size:bytes.length,sha256:sha(bytes)};
 state.image={target,operationId:op,source,createdAt:new Date().toISOString(),stageAttempted:false,sendAttempted:false};save();
 const form=new FormData();form.append('source',JSON.stringify(source));form.append('file',new Blob([bytes],{type:'image/png'}),source.name);
 state.image.stageAttempted=true;save();const started=Date.now();
 const stage=await request(50,'POST',`/verses/chat/uploads/${op}/0?verseType=${target.verseType}&verseId=${target.verseId}`,{form});
 log({step:'image_stage',operationId:op,sha256:source.sha256,http:stage.status,state:stage.json?.state,elapsedMs:Date.now()-started,code:stage.json?.code??null});
 must([200,201].includes(stage.status)&&stage.json?.state==='stored','stage did not confirm stored');
 const status=await request(50,'POST',`/verses/chat/uploads/${op}/0/status?verseType=${target.verseType}&verseId=${target.verseId}`,{body:{source}});
 log({step:'image_stored_stage_confirmed',operationId:op,http:status.status,state:status.json?.state});must(status.status===200&&status.json?.state==='stored','recorded stage is not stored; no resend');
 state.image.sendAttempted=true;save();
 const sent=await request(50,'POST','/verses/chat/send',{body:{...target,content:'[sweep-test] release 2.2.6 generated image',stagedMedia:{operationId:op,items:[{slot:0,source}]}}});
 const id=sent.json?.message?.id;if(id){state.image.messageId=id;save();}
 log({step:'image_send',http:sent.status,messageId:id??null,code:sent.json?.code??null});must(sent.status===200&&id,'send failed; no automatic replay');
 const end=Date.now()+6*60000;let last='';
 while(Date.now()<end){const f=await facts(state.image);const key=JSON.stringify([f.moderation,f.admissions]);if(last!==key){log({step:'image_admission',messageId:id,moderation:f.moderation,admissions:f.admissions});last=key;}
  if(f.message.length===1){state.image.mediaId=f.message[0].media_id;state.image.keyFingerprint=f.message[0].key_fingerprint;save();}
  if(f.message.length===1&&f.admissions.length>0&&f.admissions.every(a=>a.state==='released')&&f.moderation.every(m=>m.visibility_state==='visible'))break;
  if(f.admissions.some(a=>a.state==='refused'))throw Error('image admission refused');await new Promise(r=>setTimeout(r,4000));}
 const f=await facts(state.image);must(f.message.length===1&&f.admissions.length>0&&f.admissions.every(a=>a.state==='released')&&f.moderation.every(m=>m.visibility_state==='visible'),'image not released before deadline');
 const c=await clearance(source.sha256);const m=c.rows[0]?.matchers||'';
 log({step:'image_known_content_clearance',rows:c.rows.length,matchers:m,arachnid:/arachnid/.test(m),photodna:/photodna/.test(m)});
 must(c.rows.length===1&&/arachnid/.test(m)&&!/photodna/.test(m),'no Arachnid-only known-content clearance for the upload');
 log({step:'image_fixture_ready',messageId:id,mediaId:state.image.mediaId,roomId:target.room_id,channelId:target.channel_id});
}
async function imageCheck(label){
 const f=state.image;must(f?.messageId&&f.mediaId&&!f.deleted,'no live image fixture');
 const expected={50:true,28:false,30:false,anonymous:false};
 const runtime=await ro('service_role',async q=>({matrix:await q('SELECT viewer, EXISTS(SELECT 1 FROM public.authorize_owned_media($1::uuid,viewer)) allowed FROM unnest(ARRAY[50::bigint,28::bigint,30::bigint,NULL::bigint]) viewer',[f.mediaId])}));
 const http={};
 for(const user of [50,28,30,null]){if(user!==null)await session(user);
  const r=await request(user,'GET','/media/owned/'+f.mediaId,{binary:true});const k=user===null?'anonymous':String(user),allowed=expected[k],isImage=r.status===200&&/^image\//.test(r.type||'');
  let dimensions=null;if(isImage){const meta=await sharp(r.bytes).metadata();dimensions={width:meta.width,height:meta.height};}
  http[k]={http:r.status,image:isImage,sha256:isImage?sha(r.bytes):null,dimensions,pass:allowed?isImage&&dimensions?.width===96&&dimensions?.height===96:!isImage&&[401,403,404].includes(r.status)};}
 const pass=runtime.matrix.every(x=>x.allowed===expected[x.viewer==null?'anonymous':String(x.viewer)])&&Object.values(http).every(x=>x.pass);
 log({step:'image_delivery_and_audience',label,messageId:f.messageId,mediaId:f.mediaId,runtime:runtime.matrix,http,pass});
 fs.writeFileSync(DIR+'/image-check-'+label+'.json',JSON.stringify({at:new Date().toISOString(),label,runtime,http,pass},null,2)+'\n');must(pass,'image delivery/audience proof failed');
}
async function imageReverse(){
 const f=state.image;must(f?.messageId&&!f.deleted,'no live image fixture');await session(50);
 const r=await request(50,'DELETE','/verses/chat/messages/'+f.messageId,{body:f.target});
 log({step:'image_delete',messageId:f.messageId,http:r.status,deleted:r.json?.deleted??null});must(r.status===200&&r.json?.deleted===true,'fixture delete failed');f.deleted=true;save();
 const after=await request(50,'GET','/media/owned/'+f.mediaId,{binary:true});
 const residue=await ro('service_role',async q=>({messages:await q('SELECT count(*)::int n FROM public.verse_chat_messages WHERE id=$1',[f.messageId]),objects:await q("SELECT count(*)::int n FROM storage.objects WHERE md5(bucket_id||E'\\n'||name)=$1",[f.keyFingerprint])}));
 log({step:'image_reversal_verified',messageId:f.messageId,mediaHttp:after.status,messages:residue.messages[0].n,objects:residue.objects[0].n});must(residue.messages[0].n===0&&residue.objects[0].n===0&&after.status!==200,'fixture residue remains');
 state.image.reversalVerified=true;save();
}
try{const [cmd,label]=process.argv.slice(2);
 if(cmd==='reads')await reads();else if(cmd==='image-create')await imageCreate();else if(cmd==='image-check'&&/^[a-z-]+$/.test(label||''))await imageCheck(label);else if(cmd==='image-reverse')await imageReverse();else throw Error('invalid smoke command');}
catch(e){log({step:'ERROR',code:e.code??null,message:String(e.message).slice(0,200)});process.exitCode=1;}
finally{for(const [account,s] of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'session_dropped',account});}catch(e){log({step:'session_drop_failed',account,code:e.code??null});process.exitCode=1;}}}
