// Real Hub service + existing drainer/Verse consumer, isolated DB/realtime edges.
import {test,beforeEach,vi} from 'vitest';
import assert from 'node:assert/strict';
const effects=vi.hoisted(()=>({publish:vi.fn(),doorbell:vi.fn()}));
vi.mock('../verseArch/health/healthSignalRecorder.js',()=>({noteMessagePublication:effects.publish}));
vi.mock('../realtimeArch/realtimeEmit.js',()=>({emitVerseChatChanged:effects.doorbell,emitVerseConfigInvalidated:vi.fn(),emitLookIntoThreadChanged:vi.fn(),emitMainThreadChanged:vi.fn()}));
import {createReliableSendService} from '../verseArch/channelHub/send/reliableSendService.js';
import {drainReleaseOutbox,RELEASE_OUTBOX_RPC} from '../roraArch/services/mediaReleaseDrainer.js';
import {registerVerseReleaseEffects} from '../verseArch/services/mediaReleaseEffects.js';
const action='11111111-1111-4111-8111-111111111111',message='22222222-2222-4222-8222-222222222222',stage='33333333-3333-4333-8333-333333333333';
const attachment={id:'44444444-4444-4444-8444-444444444444',stageId:stage,ordinal:0,name:'giphy.gif',mediaClass:'image',mimeType:'image/gif',sizeBytes:100};
const request={version:1,actionKey:action,target:{verseId:41,roomId:7,channelId:9},body:'[sweep-test] text with GIF',replyToMessageId:null,attachments:[{clientAttachmentId:stage,name:'giphy.gif',mediaType:'image/gif'}]};
beforeEach(()=>{effects.publish.mockReset();effects.doorbell.mockReset();});
function service(opts={}) {
 const wake=vi.fn(()=>{if(opts.wakeError)throw Error('wake failed');}),created=vi.fn(),diagnostic=vi.fn(()=>{if(opts.diagnosticError)throw Error('log failed');});
 const model={commitTextMessage:vi.fn(async()=>{if(opts.error)throw opts.error;return{messageId:message,createdAt:'2026-11-04T00:00:00.000Z',replayed:opts.replayed??false,roomId:7,channelId:opts.badTarget?10:9,attachments:opts.noAttachments?[]:[opts.badReceipt?{...attachment,id:'invalid'}:attachment]};})};
 const s=createReliableSendService({model,wakeRelease:wake,onCreated:created,onPostCommitFailure:diagnostic,
 resolveAuthority:async()=>{if(opts.denied)throw Error('denied');return{verse:{template_key:'aesthetic_club'},room:{name:'Main'},channel:{slug:'general'},senderSubaccount:{id:88}};},
 getActiveRecipeInstance:async()=>({id:'instance',status:'active',recipe_key:'channel_hub'})});
 return{wake,created,diagnostic,model,run:(r=request)=>s.send({actorUserId:5,pathVerseId:41,request:r})};
}
test('fresh attachment receipt wakes existing outbox; no direct recipient effect and no scan detail',async()=>{
 const f=service(),r=await f.run();assert.equal(r.status,'created');assert.equal(r.messageId,message);assert.equal(f.wake.mock.calls.length,1);
 assert.equal(f.created.mock.calls[0][0].admissionHeld,true);assert.equal(f.created.mock.calls[0][0].content,request.body);
 assert.equal(effects.publish.mock.calls.length,0);assert.equal(effects.doorbell.mock.calls.length,0);
 for(const field of ['provider','admission','scan','storage','sha256'])assert.equal(JSON.stringify(r).includes(field),false);
});
test('lost-response replay wakes recovery only; no created hook or duplicate fanout',async()=>{
 const f=service({replayed:true}),r=await f.run();assert.equal(r.replayed,true);assert.equal(r.status,'duplicate');assert.equal(f.wake.mock.calls.length,1);assert.equal(f.created.mock.calls.length,0);assert.equal(effects.publish.mock.calls.length,0);assert.equal(effects.doorbell.mock.calls.length,0);
});
test('wake and diagnostic failures cannot turn a committed receipt into a resend',async()=>{
 for(const replayed of [false,true]){const f=service({replayed,wakeError:true,diagnosticError:true}),r=await f.run();assert.equal(r.messageId,message);assert.equal(f.model.commitTextMessage.mock.calls.length,1);assert.equal(f.diagnostic.mock.calls.length,1);}
});
test('unknown, conflict, unavailable stage, malformed receipt or wrong target cannot wake or resend',async()=>{
 for(const opts of [{error:Error('lost response')},{error:{code:'R4A01'}},{error:{code:'R4B04'}},{badReceipt:true},{badTarget:true}]){const f=service(opts);await assert.rejects(f.run());assert.equal(f.model.commitTextMessage.mock.calls.length,1);assert.equal(f.wake.mock.calls.length,0);assert.equal(f.created.mock.calls.length,0);}
});
test('denied authority and invalid envelope never reach commit or wake',async()=>{
 for(const opts of [{denied:true},{}]){const f=service(opts);await assert.rejects(f.run(opts.denied?request:{...request,actionKey:'invalid'}));assert.equal(f.model.commitTextMessage.mock.calls.length,0);assert.equal(f.wake.mock.calls.length,0);}
});
test('text-only send retains publication/doorbell; replay records neither',async()=>{
 const r={...request,attachments:[]};for(const replayed of [false,true]){const f=service({noAttachments:true,replayed});await f.run(r);assert.equal(f.wake.mock.calls.length,0);assert.equal(f.created.mock.calls.length,replayed?0:1);}
 assert.equal(effects.publish.mock.calls.length,1);assert.equal(effects.doorbell.mock.calls.length,1);
});
function outbox({visible=true,removed=false,missing=false,readError=false,delivery='first_delivery'}={}) {
 const row={id:1,admission_id:'fixture',subject_type:'verse_chat_message',subject_id:message,delivery,effects:{}};let queued=true;
 const finished=[],recorded=[];
 const tables={moderation_subject_state:[{subject_type:'verse_chat_message',subject_id:message,visibility_state:removed?'removed':'visible',decision_state:'clean'}],
 verse_chat_messages:missing?[]:[{id:message,room_id:7,channel_id:9,recipe_instance_id:'instance',sender_subaccount_id:88,created_at:'2026-11-04T00:00:00Z',visible_at:visible?'2026-11-04T00:00:01.000123Z':null}],verse_chat_channels:[{id:9,verse_id:41}],verse_sub_accounts:[{id:88,user_id:5,verse_id:41}]};
 const db={from(table){let rows=tables[table]??[];const chain={select:()=>chain,eq(k,v){rows=rows.filter(r=>String(r[k])===String(v));return chain;},maybeSingle:async()=>({data:rows[0]??null,error:readError?{code:'fixture_read_failure'}:null})};return chain;},async rpc(name,args){
 if(name===RELEASE_OUTBOX_RPC.claim){const data=queued?[structuredClone(row)]:[];queued=false;return{data,error:null};}
 if(name===RELEASE_OUTBOX_RPC.recordEffect){row.effects[args.p_effect]=true;recorded.push(args.p_effect);return{data:true,error:null};}
 finished.push(name);return{data:true,error:null};}};
 const handlers=new Map();registerVerseReleaseEffects((type,handler)=>handlers.set(type,handler));
 return{row,recorded,finished,requeue:()=>{queued=true;},run:()=>drainReleaseOutbox({db,effects:handlers,log:{warn(){},info(){},error(){}}})};
}
test('actual registered Hub consumer records one publication and content-free doorbell at release time',async()=>{
 const f=outbox();assert.equal((await f.run()).done,1);assert.deepEqual(f.recorded,['publication','doorbell']);
 assert.deepEqual(effects.publish.mock.calls[0][0],{verseId:41,messageId:message,userId:5,recipeInstanceId:'instance',publishedAt:'2026-11-04T00:00:01.000123Z'});
 assert.deepEqual(effects.doorbell.mock.calls[0][0],{verseId:41,roomId:7,channelId:9});f.requeue();await f.run();assert.equal(effects.publish.mock.calls.length,1);assert.equal(effects.doorbell.mock.calls.length,1);
});
test('actual outbox retry resumes unfinished effect after a failure',async()=>{
 effects.doorbell.mockImplementationOnce(()=>{throw Error('fixture failure');});const f=outbox();assert.equal((await f.run()).failed,1);assert.deepEqual(f.recorded,['publication']);
 f.requeue();assert.equal((await f.run()).done,1);assert.equal(effects.publish.mock.calls.length,1);assert.equal(effects.doorbell.mock.calls.length,2);assert.deepEqual(f.recorded,['publication','doorbell']);
});
test.each([{visible:false},{removed:true},{missing:true}])('reheld/removed/missing Hub message is silent (%j)',async opts=>{
 const f=outbox(opts);assert.equal((await f.run()).skipped,1);assert.deepEqual(f.recorded,[]);assert.equal(effects.publish.mock.calls.length,0);assert.equal(effects.doorbell.mock.calls.length,0);
});
test('unreadable current subject retries without publication; revision does not publish again',async()=>{
 const f=outbox({readError:true});assert.equal((await f.run()).failed,1);assert.deepEqual(f.recorded,[]);
 const revision=outbox({delivery:'revision'});assert.equal((await revision.run()).done,1);assert.equal(effects.publish.mock.calls.length,0);assert.equal(effects.doorbell.mock.calls.length,1);
});
