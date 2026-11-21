import { beforeEach, expect, test, vi } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
vi.mock('../shared/supabaseAdmin.js',()=>({supabaseAdmin:{}}));
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{warn:vi.fn(),info:vi.fn(),error:vi.fn()}}));
vi.mock('../roraArch/services/lookIntoMessageAccess.js',()=>({authorizeLookIntoMessageTarget:vi.fn(),lookIntoAccessError:(status,code)=>Object.assign(new Error(code),{status,code,lookIntoAccess:true})}));
vi.mock('../moderationArch/moderationHooks.js',()=>({moderateVerseDm:vi.fn()}));
vi.mock('../shared/mediaWorkerDispatch.js',()=>({requestMediaWorkerDispatch:vi.fn()}));
vi.mock('../roraArch/services/mediaReleaseDrainer.js',()=>({noteMediaAdmissionPending:vi.fn(),wakeMediaReleaseDrainer:vi.fn()}));
vi.mock('../roraArch/services/gifProxyService.js',()=>({parseAndValidateGif:value=>({gif:value}),resolvePickerGifReference:()=>{throw Error('inject resolveGif');}}));
import { createStagedLookIntoMessageService } from '../roraArch/services/stagedLookIntoMessage.js';
// PS-SAFE-API-011: the send line carries the real pre-commit text gate; its receipt probe reads this test's own receipt double.
import { screenTextBeforeWrite, lookIntoOperationReceipt } from '../middlewares/textScreeningGate.js';
import { lookIntoStageBinding } from '../roraArch/services/lookIntoMessageAttachments.js';
import { resetKeyringCache } from '../shared/protectedData.js';
import { openMessage } from '../roraArch/contracts/protectedConversations.js';
import { cleanupReliableActionReceipts } from '../roraArch/services/mobileRetentionService.js';
const user=70001,thread=randomUUID(),op=randomUUID();
const target={userId:user,verseKey:'aesthetic_club',verseId:90001,subaccountId:80001,threadId:thread};
const source={name:'Original café clip.mp4',type:'video/mp4',size:50000000,sha256:'a'.repeat(64)};
const original=()=>({verseKey:target.verseKey,verseId:target.verseId,threadId:thread,text:' Private draft ',stagedAttachments:[{slot:0,source:{...source}}]});
let state,svc,db,authorize,readStage,resolveGif,moderate,dispatch,pending,wake;
beforeEach(()=>{
 vi.stubEnv('RORA_VERIFIER_KEY_ACTIVE','b4test');vi.stubEnv('RORA_VERIFIER_KEY_B4TEST',Buffer.alloc(32,5).toString('base64'));
 vi.stubEnv('RORA_DATA_KEY_ACTIVE','b4test');vi.stubEnv('RORA_DATA_KEY_B4TEST',Buffer.alloc(32,6).toString('base64'));
 vi.stubEnv('RORA_PROTECTED_CONVERSATIONS','sealed');resetKeyringCache();
 state={receipt:null,reads:0,commits:0,stageReads:0,missingSchema:false,uncertain:false,revoked:false};
 db={from:vi.fn(table=>{
   // PS-SAFE-API-011 (H1): the gate also asks whether this operation was held, through the same handle. Never held here.
   if(table==='held_texts'){const h={select:()=>h,eq:()=>h,maybeSingle:async()=>({data:null,error:null})};return h;}
   expect(table).toBe('verse_dm_operation_receipts');const q={select:()=>q,eq:()=>q,maybeSingle:async()=>{state.reads++;return{data:state.receipt,error:state.missingSchema?{code:'42P01'}:null};}};return q;}),rpc:vi.fn(async(name,args)=>{
  expect(name).toBe('commit_staged_verse_dm_v1');state.commits++;state.args=args;
  if(state.dbError)return{error:state.dbError};
  state.receipt={user_id:user,operation_id:op,request_hash:args.p_hash,verse_key:target.verseKey,verse_id:target.verseId,
   thread_id:thread,sender_subaccount_id:target.subaccountId,result_id:args.p_message.id,created_at:new Date(Date.now()-1).toISOString()};
  if(state.uncertain)throw Error('response lost after commit');
  return{data:state.receipt};
 })};
 authorize=vi.fn(async()=>{if(state.revoked)throw Object.assign(Error('target'),{lookIntoAccess:true,status:403,code:'operation_target_unavailable'});return target;});
 readStage=vi.fn(async binding=>{state.stageReads++;const prefix=createHash('sha256').update(JSON.stringify([source.name,source.type,source.size,source.sha256])).digest('hex');
  return{id:randomUUID(),object_id:randomUUID(),request_key:binding.key,owner_user_id:user,bucket:process.env.SUPABASE_MEDIA_BUCKET||'rora-media',
   object_key:`${binding.folder}/source.mp4`,authority:'owned',intended_audience:'owner',intended_use:`look-into-attachment-v1:${prefix}:video`,
   mime_type:'video/mp4',sha256:'b'.repeat(64),size_bytes:50000000,status:state.stageStatus||'stored',expires_at:new Date(Date.now()+3600000).toISOString()};
 });
 resolveGif=vi.fn(()=>{throw Error('unexpected provider resolution');});moderate=vi.fn(async()=>{});dispatch=vi.fn();pending=vi.fn();wake=vi.fn();
 svc=createStagedLookIntoMessageService({db,authorize,readStage,resolveGif,ready:async()=> 'enforce',moderate,dispatch,pending,wake});
});
function app(){const router=express();router.use(express.json());const auth=(req,res,next)=>{if(req.get('x-auth')==='no')return res.sendStatus(401);req.user={id:user};next();};
 const lines=readFileSync(new URL('../roraArch/mainController.js',import.meta.url),'utf8').split('\n').filter(x=>x.startsWith("router.post('/messages/look-into/operations/"));expect(lines).toHaveLength(2);
 new Function('router','requireAuth','rateLimit','sendStagedLookIntoMessage','getStagedLookIntoMessageStatus','screenTextBeforeWrite','lookIntoOperationReceipt',lines.join('\n'))(router,auth,()=> (_req,_res,next)=>next(),svc.send,svc.status,screenTextBeforeWrite,()=>lookIntoOperationReceipt({db:()=>db}));return router;}
const run=(action='send',body=original(),id=op)=>request(app()).post(`/messages/look-into/operations/${id}/${action}`).send(body);

test('registered authenticated route seals one canonical message and returns a receipt, without delivery claims',async()=>{
 const r=await run();expect(r.status).toBe(200);expect(r.body.operation.state).toBe('committed');expect(r.body.message).toBeUndefined();
 expect(state.commits).toBe(1);expect(authorize).toHaveBeenCalledTimes(2);expect(moderate).toHaveBeenCalledTimes(1);
 const {p_message:m,p_stages:st}=state.args;expect(m.content).toBeNull();expect(openMessage({table:'dm_messages',id:m.id,sealed:m.content_enc})).toBe('Private draft');
 expect(m.attachments[0].name).toBe(source.name);expect(m.attachments[0].size).toBe(50000000);expect(st).toHaveLength(1);expect(m.media_admission.objects[0].bytes).toBe(50000000);
 expect(JSON.stringify(r.body)).not.toContain('Private draft');expect(dispatch).toHaveBeenCalledOnce();expect(pending).toHaveBeenCalledOnce();expect(wake).toHaveBeenCalledOnce();
 expect((await request(app()).post(`/messages/look-into/operations/${op}/send`).set('x-auth','no').send(original())).status).toBe(401);
});
test('lost commit response is unknown; safe status resolves it without any new stage or commit',async()=>{
 state.uncertain=true;expect((await run()).body.code).toBe('outcome_unknown');const status=await run('status');
 expect(status.status).toBe(200);expect(status.body.state).toBe('committed');expect(state.commits).toBe(1);expect(state.stageReads).toBe(1);expect(resolveGif).not.toHaveBeenCalled();
});
test('replay resolves receipt before expired files/provider/permissions work and preserves operation result',async()=>{
 const initial=await run();state.stageStatus='cleaned';const r=await run();expect(r.body.operation).toEqual(initial.body.operation);expect(r.body.replayed).toBe(true);
 expect(state.commits).toBe(1);expect(state.stageReads).toBe(1);expect(resolveGif).not.toHaveBeenCalled();expect(moderate).toHaveBeenCalledTimes(1);
});
test.each(['text','name','sha256','size'])('changed %s conflicts without touching committed files',async key=>{
 await run();const body=original();if(key==='text')body.text+=' changed';else body.stagedAttachments[0].source[key]=key==='size'?45:key==='sha256'?'c'.repeat(64):'changed.mp4';
 const r=await run('send',body);expect(r.status).toBe(409);expect(r.body.code).toBe('idempotency_conflict');expect(state.commits).toBe(1);expect(state.stageReads).toBe(1);
});
test('original verifier key still resolves after rotation',async()=>{
 await run();vi.stubEnv('RORA_VERIFIER_KEY_ACTIVE','b4next');vi.stubEnv('RORA_VERIFIER_KEY_B4NEXT',Buffer.alloc(32,7).toString('base64'));resetKeyringCache();expect((await run('status')).body.state).toBe('committed');
});
test('30-day tombstone is expired, never absent or sendable',async()=>{
 state.receipt={user_id:user,operation_id:op,expired_at:new Date().toISOString()};const r=await run();expect(r.status).toBe(410);expect(r.body.code).toBe('operation_expired');expect(state.commits).toBe(0);expect(readStage).not.toHaveBeenCalled();
});
test('missing receipt schema fails closed, whereas actual absence is read-only and not cancellation',async()=>{
 state.missingSchema=true;let r=await run('status');expect(r.status).toBe(503);expect(r.body.code).toBe('operation_receipt_unavailable');
 state.missingSchema=false;r=await run('status');expect(r.body).toEqual({state:'absent',operationId:op,reconciliationRequired:true});expect(state.commits).toBe(0);expect(readStage).not.toHaveBeenCalled();
});
test('current access denial preserves the uncertain operation rather than claiming absence',async()=>{
 await run();state.revoked=true;const r=await run('status');expect(r.status).toBe(403);expect(r.body.code).toBe('operation_target_unavailable');expect(state.receipt).not.toBeNull();
});
test('late SQL authority rejection is definitive rollback, transport failure remains uncertain',async()=>{
 state.dbError={code:'P0001',message:'blocked_user'};let r=await run();expect(r.status).toBe(403);expect(r.body.code).toBe('blocked_user');
 state.dbError={code:'ECONNRESET'};r=await run();expect(r.body.code).toBe('outcome_unknown');
});
test.each([body=>body.stagedAttachments.push(body.stagedAttachments[0]),body=>body.stagedAttachments[0].source.size++,body=>body.untrustedUrl='https://bad.invalid',body=>delete body.verseId])('invalid contract cannot inspect stages or commit (%#)',async change=>{
 const body=original();change(body);expect((await run('send',body)).status).toBe(400);expect(state.commits).toBe(0);expect(readStage).not.toHaveBeenCalled();
});
test('three selected files share one operation and one canonical held message',async()=>{
 const body=original();body.stagedAttachments=[0,1,2].map(slot=>({slot,source:{...source}}));
 const r=await run('send',body);expect(r.status).toBe(200);expect(state.commits).toBe(1);expect(state.args.p_message.attachments).toHaveLength(3);
 expect(state.args.p_message.media_admission.objects.reduce((sum,o)=>sum+o.bytes,0)).toBe(150000000);
});
test('B5 C5-11.6: five selected files keep their chosen order in one canonical held message',async()=>{
 const body=original();body.stagedAttachments=[4,2,0,3,1].map(slot=>({slot,source:{...source}}));
 const r=await run('send',body);expect(r.status).toBe(200);expect(state.commits).toBe(1);
 expect(readStage.mock.calls.map(([binding])=>binding.slot)).toEqual([4,2,0,3,1]);
 expect(state.args.p_message.attachments).toHaveLength(5);expect(state.args.p_stages).toHaveLength(5);
 expect(state.args.p_message.media_admission.objects.reduce((sum,o)=>sum+o.bytes,0)).toBe(250000000);
});
// REFINEMENT List 01 S4 (L1): a picker GIF beside staged uploads is the server-resolved GIPHY reference, attached to
// the committed row (provider_gif), never fetched, staged or admitted; a replay converges and never commits twice.
test('a picker GIF beside a staged file is a GIPHY reference attached after the commit, never staged',async()=>{
 const body=original();body.gif={provider:'giphy',providerId:'fixture225',url:'https://evil.example/grabber.gif'};
 const reference={provider:'giphy',providerId:'fixture225',url:'https://media2.giphy.com/media/fixture225/giphy.gif',previewUrl:null,width:480,height:270};
 resolveGif=vi.fn(async()=>reference);const updates=[];
 const originalFrom=db.from;db.from=table=>{if(table!=='dm_messages')return originalFrom(table);
  const q={filters:[],update:v=>{q.value=v;return q;},eq:(c,v)=>{q.filters.push([c,v]);return q;},is:(c,v)=>{q.filters.push([c,v]);updates.push({value:q.value,filters:q.filters});return Promise.resolve({error:null});}};return q;};
 svc=createStagedLookIntoMessageService({db,authorize,readStage,resolveGif,ready:async()=> 'enforce',moderate,dispatch,pending,wake});
 expect((await run('send',body)).status).toBe(200);
 expect(state.args.p_message.attachments).toHaveLength(1);expect(state.args.p_stages).toHaveLength(1);
 expect(state.args.p_message.attachments.some(a=>a.type==='gif')).toBe(false);
 expect(state.args.p_message.media_admission.objects).toHaveLength(1);
 expect(updates).toEqual([{value:{provider_gif:reference},filters:[['id',state.args.p_message.id],['sender_subaccount_id',target.subaccountId],['provider_gif',null]]}]);
 expect(JSON.stringify([state.args,updates])).not.toContain('evil.example');
 expect((await run('send',body)).body.replayed).toBe(true);expect(state.commits).toBe(1);
 expect(updates).toHaveLength(2);expect(updates[1].filters.at(-1)).toEqual(['provider_gif',null]);
});
test('a picker GIF the provider refuses is the transient error before any commit',async()=>{
 const body=original();body.gif={provider:'giphy',providerId:'rated',url:'https://media.giphy.com/media/rated/giphy.gif'};
 resolveGif=vi.fn(async()=>{throw Object.assign(Error('rated'),{code:'media_upload_transient',status:503});});
 svc=createStagedLookIntoMessageService({db,authorize,readStage,resolveGif,ready:async()=> 'enforce',moderate,dispatch,pending,wake});
 const r=await run('send',body);expect(r.status).toBe(503);expect(r.body.code).toBe('media_upload_transient');expect(state.commits).toBe(0);
});
test('native retention uses bounded compacting RPC under the existing scheduler pass',async()=>{
 const q={select:()=>q,lt:()=>q,order:()=>q,limit:async()=>({data:[]})};const fake={from:()=>q,rpc:vi.fn(async()=>({data:12}))};
 expect(await cleanupReliableActionReceipts({db:fake,limit:999})).toEqual({completed:0,nativeExpired:12});expect(fake.rpc).toHaveBeenCalledWith('expire_verse_dm_operations_v1',{p_limit:200});
 fake.rpc.mockResolvedValue({error:new Error('schema missing')});await expect(cleanupReliableActionReceipts({db:fake})).rejects.toThrow('schema missing');
});

test('release drainer wake failure preserves committed receipt and receipt-first replay',async()=>{
 wake.mockImplementation(()=>{throw Error('outbox nudge unavailable');});
 const first=await run();expect(first.status).toBe(200);expect(first.body.operation.state).toBe('committed');
 const second=await run();expect(second.body.operation).toEqual(first.body.operation);expect(second.body.replayed).toBe(true);
 expect(state.commits).toBe(1);expect(wake).toHaveBeenCalledOnce();expect(JSON.stringify(first.body)).not.toContain('Private draft');
});
