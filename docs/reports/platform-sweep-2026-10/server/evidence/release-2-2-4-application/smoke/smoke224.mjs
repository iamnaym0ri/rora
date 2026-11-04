// Owner-granted 2.2.4 smoke. Only generated media; new transient sessions; no membership changes.
// Commands: create-channel (requires owner's additional baseline-fixture approval), create-room,
// check <before|after-migration|after-deploy>, reverse. No automatic upload/send retry.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { BASE, env, ro, require } from '../tools/db.mjs';
Object.assign(process.env, env());
const { mintSession, dropSession } = await import(BASE+'/src/backend-logic/scripts/intelligence/e2eSession.mjs');
const sharp = require('sharp');
const API='https://api.rorasocial.com', DIR=BASE+'/smoke';
const statePath=DIR+'/fixtures.json', ledger=DIR+'/ledger.jsonl';
const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{};
const sessions=new Map();
const targets={channel:{verseType:'aesthetic_club',verseId:293,room_id:164,channel_id:225,channelKey:'weekend-meetups'},room:{verseType:'aesthetic_club',verseId:219,room_id:73,channelKey:'main'}};
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');console.log(JSON.stringify(r));};
const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2)+'\n');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const must=(v,label)=>{if(!v)throw Error(label);};
async function request(userId,method,path,{body,form,binary=false}={}){
 must(path.startsWith('/'),'API-relative path required');
 const s=userId==null?null:sessions.get(userId);must(userId==null||s,'session missing');
 const headers={'user-agent':'Mozilla/5.0 Rora-release224-smoke',accept:binary?'image/*':'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/'};
 if(s){headers.cookie=[...s.jar].map(([k,v])=>k+'='+v).join('; ');if(s.csrf&&method!=='GET')headers['x-csrf-token']=s.csrf;}
 if(body)headers['content-type']='application/json';
 const r=await fetch(API+path,{method,headers,body:form||(body?JSON.stringify(body):undefined),redirect:'manual',signal:AbortSignal.timeout(240000)});
 if(s)for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i).trim(),kv.slice(i+1).trim());}
 const bytes=Buffer.from(await r.arrayBuffer());let json=null;if(!binary)try{json=JSON.parse(bytes.toString())}catch{}
 return {status:r.status,json,bytes,type:r.headers.get('content-type'),cache:r.headers.get('cache-control')};
}
async function session(userId){
 if(sessions.has(userId))return;
 const m=await mintSession({userId,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:30*60*1000});
 const i=m.cookie.indexOf('=');sessions.set(userId,{sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]]),csrf:null});
 log({step:'session_minted',account:userId,ttlMinutes:30});
 const c=await request(userId,'GET','/rora/main/csrf');sessions.get(userId).csrf=c.json?.token;
 const me=await request(userId,'GET','/rora/main/me');const id=me.json?.user?.id??me.json?.id??me.json?.account?.id;
 log({step:'session_verified',account:userId,csrf:c.status,me:me.status,identityMatches:Number(id)===userId});
 must(c.status===200&&sessions.get(userId).csrf&&Number(id)===userId,'session not accepted');
}
async function facts(f){return ro('service_role',async q=>({
 message:await q('SELECT m.id,m.room_id,m.channel_id,m.sender_subaccount_id,o.id media_id,md5(o.bucket||E\'\\n\'||o.object_key) key_fingerprint FROM public.verse_chat_messages m JOIN public.owned_media_objects o ON (o.bucket=m.media_storage_bucket AND o.object_key=m.media_storage_object_key) OR public.media_value_references_v1(to_jsonb(m.media_url),o) WHERE m.id=$1',[f.messageId]),
 moderation:await q("SELECT visibility_state FROM public.moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=$1",[f.messageId]),
 admissions:await q("SELECT id,state FROM public.media_admissions WHERE subject_type='verse_chat_message' AND subject_id=$1",[f.messageId])
}));}
async function create(kind){
 must(!state[kind],'fixture already recorded; refuse duplicate creation');await session(50);
 const target=targets[kind], op=crypto.randomUUID();
 const raw=Buffer.alloc(96*96*3),color=crypto.randomBytes(3);for(let i=0;i<96*96;i++){raw[i*3]=(color[0]+i%96)%256;raw[i*3+1]=(color[1]+Math.floor(i/96))%256;raw[i*3+2]=color[2];}
 const bytes=await sharp(raw,{raw:{width:96,height:96,channels:3}}).png().toBuffer();fs.mkdirSync(DIR+'/media',{recursive:true});fs.writeFileSync(DIR+'/media/'+kind+'-generated.png',bytes);
 const source={name:kind+'-generated.png',type:'image/png',size:bytes.length,sha256:sha(bytes)};
 state[kind]={target,operationId:op,source,createdAt:new Date().toISOString(),stageAttempted:false,sendAttempted:false};save();
 const form=new FormData();form.append('source',JSON.stringify(source));form.append('file',new Blob([bytes],{type:'image/png'}),source.name);
 state[kind].stageAttempted=true;save();const started=Date.now();
 const stage=await request(50,'POST',`/verses/chat/uploads/${op}/0?verseType=${target.verseType}&verseId=${target.verseId}`,{form});
 log({step:'stage',kind,operationId:op,http:stage.status,state:stage.json?.state,elapsedMs:Date.now()-started,code:stage.json?.code??null});
 must([200,201].includes(stage.status)&&stage.json?.state==='stored','stage did not confirm stored');
 await sendStored(kind);
}
async function sendStored(kind){
 const recorded=state[kind];must(recorded?.stageAttempted&&!recorded.sendAttempted&&!recorded.messageId,'only an unsent recorded stage can be sent');await session(50);
 const target=recorded.target,op=recorded.operationId,source=recorded.source;
 const status=await request(50,'POST',`/verses/chat/uploads/${op}/0/status?verseType=${target.verseType}&verseId=${target.verseId}`,{body:{source}});
 log({step:'stored_stage_confirmed',kind,operationId:op,http:status.status,state:status.json?.state});
 must(status.status===200&&status.json?.state==='stored','recorded stage is not stored; no resend');
 state[kind].sendAttempted=true;save();
 const sent=await request(50,'POST','/verses/chat/send',{body:{...target,content:'[sweep-test] release 2.2.4 '+kind+' image',stagedMedia:{operationId:op,items:[{slot:0,source}]}}});
 const id=sent.json?.message?.id;if(id){state[kind].messageId=id;state[kind].routing=sent.json.routing;save();}
 log({step:'send',kind,http:sent.status,messageId:id??null,routing:sent.json?.routing,code:sent.json?.code??null});
 must(sent.status===200&&id,'send failed; no automatic replay');
 const end=Date.now()+6*60000;let last='';
 while(Date.now()<end){const f=await facts(state[kind]);const key=JSON.stringify([f.moderation,f.admissions]);if(last!==key){log({step:'admission',kind,...f});last=key;}if(f.message.length===1){state[kind].mediaId=f.message[0].media_id;state[kind].keyFingerprint=f.message[0].key_fingerprint;save();}
  if(f.message.length===1&&f.admissions.every(a=>a.state==='released')&&f.moderation.every(m=>m.visibility_state==='visible'))break;
  if(f.admissions.some(a=>a.state==='refused'))throw Error('fixture admission refused');await new Promise(r=>setTimeout(r,4000));}
 const f=await facts(state[kind]);must(f.message.length===1&&f.admissions.every(a=>a.state==='released')&&f.moderation.every(m=>m.visibility_state==='visible'),'fixture not released before deadline');
 must(Number(f.message[0].room_id)===target.room_id&&(kind==='room'?f.message[0].channel_id===null:Number(f.message[0].channel_id)===target.channel_id),'persisted coordinates mismatch');
 log({step:'fixture_ready',kind,messageId:id,mediaId:state[kind].mediaId,roomId:target.room_id,channelId:target.channel_id??null});
}
async function check(label){
 const results={at:new Date().toISOString(),label,fixtures:{}};
 for(const [kind,f] of Object.entries(state)){
  if(!f.messageId||f.deleted)continue;must(f.mediaId,'media id missing');
  const expected=kind==='room'?{50:true,28:true,30:false,anonymous:false}:{50:true,28:false,30:false,anonymous:false};
  const runtime=await ro('service_role',async q=>({matrix:await q('SELECT viewer, EXISTS(SELECT 1 FROM public.authorize_owned_media($1::uuid,viewer)) allowed FROM unnest(ARRAY[50::bigint,28::bigint,30::bigint,NULL::bigint]) viewer',[f.mediaId])}));
  const http={};let authorHash=null;
  for(const user of [50,28,30,null]){
   if(user!==null)await session(user);
   const r=await request(user,'GET','/media/owned/'+f.mediaId,{binary:true});
   const k=user===null?'anonymous':String(user),allowed=expected[k],isImage=r.status===200&&/^image\//.test(r.type||'');
   let dimensions=null;if(isImage){const meta=await sharp(r.bytes).metadata();dimensions={width:meta.width,height:meta.height};}
   const digest=isImage?sha(r.bytes):null;if(user===50)authorHash=digest;
   http[k]={http:r.status,image:isImage,bytes:r.bytes.length,sha256:digest,dimensions,cache:r.cache,pass:allowed?isImage&&dimensions?.width===96&&dimensions?.height===96:!isImage&&[401,403,404].includes(r.status)};
   if(allowed&&user!==50)http[k].sameBytesAsAuthor=digest===authorHash;
  }
  const matrixPass=runtime.matrix.every(x=>x.allowed===expected[x.viewer==null?'anonymous':String(x.viewer)]);
  const pass=matrixPass&&Object.values(http).every(x=>x.pass&&x.sameBytesAsAuthor!==false);
  results.fixtures[kind]={messageId:f.messageId,mediaId:f.mediaId,runtime,http,pass};log({step:'audience_and_bytes',label,kind,...results.fixtures[kind]});
 }
 results.pass=Object.keys(results.fixtures).length>0&&Object.values(results.fixtures).every(x=>x.pass);
 fs.writeFileSync(DIR+'/check-'+label+'.json',JSON.stringify(results,null,2)+'\n');must(results.pass,'audience or HTTP byte proof failed');
}
async function reverse(){
 await session(50);
 for(const [kind,f] of Object.entries(state)){
  if(!f.messageId||f.deleted)continue;
  const r=await request(50,'DELETE','/verses/chat/messages/'+f.messageId,{body:f.target});
  log({step:'delete',kind,messageId:f.messageId,http:r.status,deleted:r.json?.deleted??null});must(r.status===200&&r.json?.deleted===true,'fixture delete failed');f.deleted=true;save();
  const after=await request(50,'GET','/media/owned/'+f.mediaId,{binary:true});
  const residue=await ro('service_role',async q=>({messages:await q('SELECT count(*)::int n FROM public.verse_chat_messages WHERE id=$1',[f.messageId]),objects:await q("SELECT count(*)::int n FROM storage.objects WHERE md5(bucket_id||E'\\n'||name)=$1",[f.keyFingerprint]),admissions:await q("SELECT state,count(*)::int n FROM public.media_admissions WHERE subject_type='verse_chat_message' AND subject_id=$1 GROUP BY 1",[f.messageId])}));
  log({step:'reversal_verified',kind,messageId:f.messageId,mediaHttp:after.status,...residue});must(residue.messages[0].n===0&&residue.objects[0].n===0&&after.status!==200,'fixture residue remains');
 }
}
try{const [cmd,label]=process.argv.slice(2);if(cmd==='create-channel')await create('channel');else if(cmd==='send-stored-channel')await sendStored('channel');else if(cmd==='create-room')await create('room');else if(cmd==='check'&&/^[a-z-]+$/.test(label||''))await check(label);else if(cmd==='reverse')await reverse();else throw Error('invalid smoke command');}
catch(e){log({step:'ERROR',code:e.code??null,message:String(e.message).slice(0,180)});process.exitCode=1;}
finally{for(const [user,s] of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'session_dropped',account:user});}catch(e){log({step:'session_drop_failed',account:user,code:e.code??null});process.exitCode=1;}}}
