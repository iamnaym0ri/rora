// PS-SEC-API-743 / PS-FUNC-API-744 regression matrix, derived from iMac
// a4ac325f reviewer probes. Real handlers; synthetic DB/provider seams only.
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const at = p => pathToFileURL(path.resolve(root, p)).href;
let tables, rpcCalls, failTransition, activeConflict, blockedId, received, minorId, failTable, badSignature, receiptError;
const copy = x => JSON.parse(JSON.stringify(x));
function from(table) {
 const predicates = []; let action='read', values;
 const q = {
  select(){return q;}, eq(k,v){predicates.push(r=>String(r[k])===String(v));return q;},
  is(k,v){predicates.push(r=>(r[k]??null)===v);return q;},
  in(k,vs){predicates.push(r=>vs.includes(r[k]));return q;},
  order(){return q;},limit(){return q;},
  insert(v){action='insert';values=v;return q;},update(v){action='update';values=v;return q;},
  maybeSingle(){return Promise.resolve(run(true));},single(){return q.maybeSingle();},
  then(a,b){return Promise.resolve(run(false)).then(a,b);},
 };
 function run(single){
  if(table===failTable)return {error:{code:'unavailable'}};
  if(action==='insert' && receiptError)return {error:{code:receiptError}};
  if(action==='insert' && table==='call_webhook_events' && tables[table]?.some(r=>r.event_id===values.event_id))return {error:{code:'23505'}};
  let rows=(tables[table]||[]).filter(r=>predicates.every(p=>p(r)));
  if(action==='insert'){const row={id:100,...copy(values)};(tables[table]??=[]).push(row);rows=[row];}
  if(action==='update')for(const r of rows)Object.assign(r,copy(values));
  return {data:copy(single?(rows[0]||null):rows),error:null};
 }
 return q;
}
const db={from,async rpc(name){
 rpcCalls.push(name);
 if(name==='process_call_webhook_v2' && failTransition) return {data:null,error:{code:'synthetic_unavailable'}};
 if(name==='process_call_webhook_v2')return {data:true,error:null};
 const session=copy(tables.call_sessions[0]);
 return {data:{session,state:'answered',serverNow:'2026-11-05T00:00:00Z',isExisting:true,
  ...(name==='create_call_v2'?{activeConflict,replayed:!activeConflict}:{})},error:null};
}};
vi.doMock(at('shared/db.js'),()=>({supabase:db}));
vi.doMock(at('shared/logger.js'),()=>({logger:{warn(){},error(){},info(){}}}));
vi.doMock(at('roraArch/services/contactBoundary.js'),()=>({
 assertContactUsers:async(_actor,ids)=>{if(ids.some(x=>Number(x)===blockedId))throw Error('synthetic blocked');},
 assertContactPersonas:async(_actor,ids)=>{if(ids.some(x=>Number(x)===blockedId))throw Error('synthetic blocked');},
}));
vi.doMock(at('roraArch/services/callMinorRule.js'),()=>({minorCallPeersAllowed:async(_u,peers)=>!peers.some(p=>Number(p?.ref?.id??p)===minorId),CALL_NOT_ALLOWED:{code:'call_not_allowed'}}));
vi.doMock('livekit-server-sdk',()=>({
 AccessToken:class{},RoomServiceClient:class{},WebhookReceiver:class{async receive(){if(badSignature)throw Error('signature');return copy(received);}},
}));
process.env.LIVEKIT_URL='wss://fixture.invalid';process.env.LIVEKIT_API_KEY='fixture';process.env.LIVEKIT_API_SECRET='fixture';
const calls=await import('../roraArch/services/callService.js');
function reset(){
 blockedId=0;minorId=0;failTable=null;badSignature=false;receiptError=null;rpcCalls=[];failTransition=false;activeConflict=true;
 tables={main_message_participants:[{thread_id:'42',user_id:1},{thread_id:'42',user_id:2}],
 call_sessions:[{id:7,scope:'main',thread_id:'42',mode:'vc',verse_key:null,creator_user_id:3,
 lifecycle_version:2,status:'active',provider:'livekit',provider_room_id:'synthetic-room',
 created_at:'2026-11-04T23:00:00Z',answered_at:'2026-11-04T23:00:10Z',ended_at:null}],
 call_participants:[],call_webhook_events:[]};
 received={id:'synthetic-event',event:'room_finished',room:{name:'synthetic-room'}};
}
async function invoke(name,body={},query={}){
 const res={statusCode:200,status(n){this.statusCode=n;return this;},json(x){this.body=x;return this;}};
 await calls[name]({session:{user:{id:1}},body,query,headers:{authorization:'synthetic-signature'}},res);return res;
}

for(const scope of ['main','verse'])for(const kind of ['creator','participant'])for(const reason of ['block','minor','unavailable','allowed'])test(`743 ${scope} former ${kind} ${reason}`,async()=>{
 reset();const verse=scope==='verse',third=verse?103:3,s=tables.call_sessions[0];activeConflict=kind==='creator';
 Object.assign(s,{scope,verse_key:verse?'aesthetics':null,creator_user_id:verse?null:(kind==='creator'?3:1),creator_subaccount_id:verse?(kind==='creator'?103:101):null});
 tables.verse_sub_accounts=[1,2,3].map(n=>({id:100+n,user_id:n,versetype:'aesthetics',deactivated_at:null,acc_settings:{}}));
 tables.dm_members=[{thread_id:'42',subaccount_id:101},{thread_id:'42',subaccount_id:102}];
 if(kind==='participant')tables.call_participants=[{session_id:7,user_id:verse?null:3,subaccount_id:verse?103:null,left_at:null}];
 if(reason==='block')blockedId=third;if(reason==='minor')minorId=third;if(reason==='unavailable')failTable='call_participants';
 const state=await invoke('getCallState',{}, {sessionId:'7'}),r=await invoke('createCall',{scope,threadId:'42',verseKey:verse?'aesthetics':undefined,operationId:'11111111-1111-4111-8111-111111111111'});
 if(reason==='allowed'){assert.equal(state.statusCode,200);assert.equal(r.statusCode,kind==='creator'?409:200);assert.equal(r.body.session.id,7);}
 else{assert.equal(state.statusCode,reason==='unavailable'?503:403);assert.equal(r.statusCode,state.statusCode);assert.equal(r.body.session,undefined);assert.ok(!JSON.stringify(r.body).includes('synthetic-room'));}
});
test('744 signature failure never persists receipt or processes',async()=>{reset();badSignature=true;assert.equal((await invoke('handleWebhook')).statusCode,401);assert.equal(rpcCalls.length,0);assert.equal(tables.call_webhook_events.length,0);});
test('744 receipt failure retryable, processing not called',async()=>{reset();receiptError='08006';assert.equal((await invoke('handleWebhook')).statusCode,503);assert.equal(rpcCalls.length,0);});
test('744 redelivery retries pending canonical payload after transient failure',async()=>{
 reset();failTransition=true;assert.equal((await invoke('handleWebhook')).statusCode,503);assert.equal(tables.call_webhook_events[0].processed,false);
 failTransition=false;received.room.name='changed-duplicate';assert.equal((await invoke('handleWebhook')).statusCode,200);assert.equal(rpcCalls.length,2);assert.equal(tables.call_webhook_events.length,1);assert.equal(tables.call_webhook_events[0].payload.room.name,'synthetic-room');
});
test('744 event without ID uses stable digest, not random UUID',async()=>{reset();delete received.id;await invoke('handleWebhook');await invoke('handleWebhook');assert.equal(tables.call_webhook_events.length,1);});
