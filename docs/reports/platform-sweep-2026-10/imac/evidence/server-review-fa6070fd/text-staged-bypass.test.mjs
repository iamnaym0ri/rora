// Reviewer reproduction; baseline mock harness from fa6070fd tests/mainBatch4StagedLookIntoMessage.test.mjs. No media bytes or providers.
import { beforeEach, expect, test, vi } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/node_modules/express';
import request from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/node_modules/supertest';
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/supabaseAdmin.js',()=>({supabaseAdmin:{}}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/db.js',()=>({supabase:{}}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/logger.js',()=>({logger:{warn:vi.fn(),info:vi.fn(),error:vi.fn()}}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/lookIntoMessageAccess.js',()=>({authorizeLookIntoMessageTarget:vi.fn(),lookIntoAccessError:(status,code)=>Object.assign(new Error(code),{status,code,lookIntoAccess:true})}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/moderationArch/moderationHooks.js',()=>({moderateVerseDm:vi.fn()}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/mediaWorkerDispatch.js',()=>({requestMediaWorkerDispatch:vi.fn()}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/mediaReleaseDrainer.js',()=>({noteMediaAdmissionPending:vi.fn()}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/gifProxyService.js',()=>({parseAndValidateGif:value=>({gif:value})}));
import { createStagedLookIntoMessageService } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/stagedLookIntoMessage.js';
import { lookIntoStageBinding } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/lookIntoMessageAttachments.js';
import { resetKeyringCache } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/protectedData.js';
import { openMessage } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/contracts/protectedConversations.js';
import { cleanupReliableActionReceipts } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/mobileRetentionService.js';
const user=70001,thread=randomUUID(),op=randomUUID();
const target={userId:user,verseKey:'aesthetic_club',verseId:90001,subaccountId:80001,threadId:thread};
const source={name:'Original café clip.mp4',type:'video/mp4',size:50000000,sha256:'a'.repeat(64)};
const original=()=>({verseKey:target.verseKey,verseId:target.verseId,threadId:thread,text:' Private draft ',stagedAttachments:[{slot:0,source:{...source}}]});
let state,svc,db,authorize,readStage,fetchGif,moderate,dispatch,pending;
beforeEach(()=>{
 vi.stubEnv('RORA_VERIFIER_KEY_ACTIVE','b4test');vi.stubEnv('RORA_VERIFIER_KEY_B4TEST',Buffer.alloc(32,5).toString('base64'));
 vi.stubEnv('RORA_DATA_KEY_ACTIVE','b4test');vi.stubEnv('RORA_DATA_KEY_B4TEST',Buffer.alloc(32,6).toString('base64'));
 vi.stubEnv('RORA_PROTECTED_CONVERSATIONS','sealed');resetKeyringCache();
 state={receipt:null,reads:0,commits:0,stageReads:0,missingSchema:false,uncertain:false,revoked:false};
 db={from:vi.fn(table=>{expect(table).toBe('verse_dm_operation_receipts');const q={select:()=>q,eq:()=>q,maybeSingle:async()=>{state.reads++;return{data:state.receipt,error:state.missingSchema?{code:'42P01'}:null};}};return q;}),rpc:vi.fn(async(name,args)=>{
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
 fetchGif=vi.fn(()=>{throw Error('unexpected provider fetch');});moderate=vi.fn(async()=>{});dispatch=vi.fn();pending=vi.fn();
 svc=createStagedLookIntoMessageService({db,authorize,readStage,fetchGif,ready:async()=> 'enforce',moderate,dispatch,pending});
});
function app(){const router=express();router.use(express.json());const auth=(req,res,next)=>{if(req.get('x-auth')==='no')return res.sendStatus(401);req.user={id:user};next();};
 const lines=readFileSync(new URL('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/mainController.js',import.meta.url),'utf8').split('\n').filter(x=>x.startsWith("router.post('/messages/look-into/operations/"));expect(lines).toHaveLength(2);
 new Function('router','requireAuth','rateLimit','sendStagedLookIntoMessage','getStagedLookIntoMessageStatus',lines.join('\n'))(router,auth,()=> (_req,_res,next)=>next(),svc.send,svc.status);return router;}
const run=(action='send',body=original(),id=op)=>request(app()).post(`/messages/look-into/operations/${id}/${action}`).send(body);


import { screenText } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/moderationArch/textSafety/textScreening.js';
test('REPRO 011-A: real staged Look Into route commits canary text before asynchronous moderation',async()=>{
 const body=original();body.text='[sweep-test] zqxv-canary-refuse';
 expect(screenText(body.text).decision).toBe('refuse');
 const r=await run('send',body);
 expect(r.status).toBe(200);expect(state.commits).toBe(1);expect(r.body.operation.state).toBe('committed');
 const m=state.args.p_message;expect(openMessage({table:'dm_messages',id:m.id,sealed:m.content_enc})).toBe(body.text);
 expect(moderate).toHaveBeenCalledOnce();
});
