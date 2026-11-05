// Isolated reviewer probes. Usage: node --experimental-test-module-mocks --test
// <this file> with REVIEW_BACKEND pointing at an exact 9b58627c backend extraction.
// Only synthetic DB/provider seams; imports actual callService/callLifecycle.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.env.REVIEW_BACKEND;
if (!root) throw Error('REVIEW_BACKEND required');
const at = p => pathToFileURL(path.resolve(root, p)).href;
let tables, rpcCalls, failTransition, activeConflict, blockedId, received;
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
  let rows=(tables[table]||[]).filter(r=>predicates.every(p=>p(r)));
  if(action==='insert'){const row={id:100,...copy(values)};(tables[table]??=[]).push(row);rows=[row];}
  if(action==='update')for(const r of rows)Object.assign(r,copy(values));
  return {data:copy(single?(rows[0]||null):rows),error:null};
 }
 return q;
}
const db={from,async rpc(name){
 rpcCalls.push(name);
 if(name==='transition_call_v2' && failTransition) return {data:null,error:{code:'synthetic_unavailable'}};
 const session=copy(tables.call_sessions[0]);
 return {data:{session,state:'answered',serverNow:'2026-11-05T00:00:00Z',isExisting:true,
  ...(name==='create_call_v2'?{activeConflict,replayed:!activeConflict}:{})},error:null};
}};
mock.module(at('shared/db.js'),{namedExports:{supabase:db}});
mock.module(at('shared/logger.js'),{namedExports:{logger:{warn(){},error(){},info(){}}}});
mock.module(at('roraArch/services/contactBoundary.js'),{namedExports:{
 assertContactUsers:async(_actor,ids)=>{if(ids.some(x=>Number(x)===blockedId))throw Error('synthetic blocked');},
 assertContactPersonas:async()=>{},
}});
mock.module(at('roraArch/services/callMinorRule.js'),{namedExports:{minorCallPeersAllowed:async()=>true,CALL_NOT_ALLOWED:{code:'call_not_allowed'}}});
mock.module(at('node_modules/livekit-server-sdk/dist/index.js'),{namedExports:{
 AccessToken:class{},RoomServiceClient:class{},WebhookReceiver:class{async receive(){return copy(received);}},
}});
process.env.LIVEKIT_URL='wss://fixture.invalid';process.env.LIVEKIT_API_KEY='fixture';process.env.LIVEKIT_API_SECRET='fixture';
const calls=await import(at('roraArch/services/callService.js'));
function reset(){
 blockedId=3;rpcCalls=[];failTransition=false;activeConflict=true;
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
test('existing-call create discloses a blocked former creator while state denies it',async()=>{
 reset();const state=await invoke('getCallState',{}, {sessionId:'7'});assert.equal(state.statusCode,403);
 const create=await invoke('createCall',{scope:'main',threadId:'42',operationId:'11111111-1111-4111-8111-111111111111'});
 assert.equal(create.statusCode,409);assert.equal(create.body.code,'call_already_active');
 assert.equal(create.body.session.creator_user_id,3);assert.equal(create.body.session.provider_room_id,'synthetic-room');
});
test('same-key replay bypasses call-peer authority too',async()=>{
 reset();activeConflict=false;tables.call_sessions[0].creator_user_id=1;
 tables.call_participants=[{id:8,session_id:7,user_id:3,subaccount_id:null,left_at:null}];
 assert.equal((await invoke('getCallState',{}, {sessionId:'7'})).statusCode,403);
 const replay=await invoke('createCall',{scope:'main',threadId:'42',operationId:'11111111-1111-4111-8111-111111111111'});
 assert.equal(replay.statusCode,200);assert.equal(replay.body.replayed,true);assert.equal(replay.body.session.id,7);
});
test('failed v2 provider-finished transition becomes an acknowledged but unprocessed redelivery',async()=>{
 reset();failTransition=true;
 const first=await invoke('handleWebhook',{});assert.equal(first.statusCode,401);
 assert.equal(tables.call_webhook_events[0].processed,false);assert.equal(rpcCalls.length,1);
 failTransition=false;
 const retry=await invoke('handleWebhook',{});assert.equal(retry.statusCode,200);assert.equal(retry.body.message,'Already processed');
 assert.equal(rpcCalls.length,1);assert.equal(tables.call_webhook_events[0].processed,false);
 assert.equal(tables.call_sessions[0].status,'active');assert.ok(tables.call_sessions[0].answered_at);
});
