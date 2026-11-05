import test from 'node:test';
import assert from 'node:assert/strict';
import { exitCall } from '../lib/callExit.js';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
const receipt={ok:true,callEnded:true,session:{id:51,status:'ended'},participantsClosed:true,providerRoomClosed:true};
function setup(data=receipt) {
  const calls=[],attempt={count:0,busy:false};
  const args={sessionId:51,threadId:12,scope:{scope:'main'},endpoint:'/rora/main/calls/leave',attempt,
    get:async(path,config)=>{calls.push({path,config});return {data:{call:{sessionId:51,threadId:12,scope:'main',status:'active'}}};},
    post:async(path,body)=>{calls.push({path,body});return {data};}};
  return {args,calls,attempt};
}
test('direct exit uses server-classified leave, not connected participant count',async()=>{
  const {args,calls}=setup();assert.equal((await exitCall(args)).confirmed,true);
  assert.deepEqual(calls,[{path:'/rora/main/calls/leave',body:{sessionId:51,scope:'main'}}]);
});
test('group departure can complete without ending the group',async()=>{
  const {args}=setup({ok:true,callEnded:false});assert.equal((await exitCall(args)).confirmed,true);
});
for(const data of [{},{ok:true,callEnded:null},{...receipt,providerRoomClosed:false},{...receipt,participantsClosed:false}]) test(`uncertain exit retains exact session ${JSON.stringify(data)}`,async()=>{
  const {args,attempt}=setup(data);assert.equal((await exitCall(args)).confirmed,false);assert.equal(attempt.pending,true);assert.equal(attempt.sessionId,51);
});
test('retry reads status first; a 503/unknown never repeats termination',async()=>{
  const {args,calls}=setup({});await exitCall(args);args.get=async()=>{throw Error('503')};
  await assert.rejects(exitCall(args),/503/);assert.equal(calls.length,1);
  args.get=async()=>({data:{}});assert.equal((await exitCall(args)).confirmed,false);assert.equal(calls.length,1);
});
test('different current call never receives an old termination; terminal cleanup stays exact and bounded',async()=>{
  const one=setup({});await exitCall(one.args);one.args.get=async()=>({data:{activeCall:{id:52}}});
  assert.equal((await exitCall(one.args)).confirmed,false);assert.equal(one.calls.length,1);
  const two=setup({...receipt,providerRoomClosed:false});await exitCall(two.args);
  two.args.get=async()=>({data:{call:{sessionId:51,threadId:12,scope:'main',status:'ended'}}});
  await exitCall(two.args);await exitCall(two.args);await exitCall(two.args);
  assert.equal(two.calls.length,3);assert.ok(two.calls.every(c=>c.body.sessionId===51));
});
test('actual callback disconnects before HTTP, holds uncertainty, no toast, late account ignored',async()=>{
  const order=[],state={};let current=true,finish;
  const callback=sourceFunction('main/messages/vc/hooks/useCallController.js','terminateCurrentCall',{
    buildCallScopeParams:()=>({scope:'main'}),activeCall:{id:51},callSession:null,activeCallThreadId:12,
    callContextRef:{current:'context'},nativeSessionBoundary:{capture:()=>1,current:()=>current},
    clearRoomError:()=>{},disconnectRoom:()=>order.push('disconnect'),callExitRef:{current:new Map()},
    setCallBusy:v=>{state.busy=v;},setCallNotice:v=>{state.notice=v;},
    exitCall,axios:{post:async()=>{order.push('post');return new Promise(r=>{finish=r;});}},
    clearVcRoomState:()=>{state.cleared=true;},refreshActiveCall:async()=>{},normalizeCallFailure:()=>({message:'failed'}),
  });
  const pending=callback('/rora/main/calls/leave');assert.deepEqual(order,['disconnect','post']);
  current=false;finish({data:receipt});await pending;assert.equal(state.cleared,undefined);
});

test('actual exit targets the joined session even if active lookup names a newer call', async () => {
  let sent;
  const callback = sourceFunction('main/messages/vc/hooks/useCallController.js', 'terminateCurrentCall', {
    buildCallScopeParams: () => ({ scope: 'main' }), activeCall: { id: 52 }, callSession: { id: 51 }, activeCallThreadId: 12,
    callContextRef: { current: 'same' }, nativeSessionBoundary: { capture: () => 1, current: () => true, account: () => 999 },
    clearRoomError: () => {}, disconnectRoom: () => {}, callExitRef: { current: new Map() },
    setCallBusy: () => {}, setCallNotice: () => {}, exitCall,
    axios: { post: async (_url, body) => { sent = body; return { data: receipt }; } },
    clearVcRoomState: () => {}, intents: { complete: async () => {} }, setHistoryRevision: () => {}, refreshActiveCall: async () => {}, normalizeCallFailure: () => ({ message: 'error' }),
  });
  assert.equal(await callback('/rora/main/calls/leave'), true); assert.equal(sent.sessionId, 51);
});
