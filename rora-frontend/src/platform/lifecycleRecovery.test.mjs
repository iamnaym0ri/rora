import test from 'node:test';
import assert from 'node:assert/strict';
import { createLifecycleRecovery, createSessionRefresh } from './lifecycleRecovery.js';
import { createSessionBoundary } from './sessionBoundary.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function harness(overrides={}) {
 const calls=[],boundary=createSessionBoundary();boundary.reset('A');
 const controller=createLifecycleRecovery({boundary,refresh:async()=>{calls.push('refresh');return{id:'A'};},reconcilePush:async()=>calls.push('push'),replay:async()=>calls.push('tap'),resumeRealtime:()=>calls.push('resume'),suspendRealtime:()=>calls.push('suspend'),setMediaActive:value=>calls.push(`media:${value}`),cancelTransfers:()=>calls.push('cancel'),...overrides});
 return{calls,boundary,controller};
}
test('rapid resumes coalesce; background cancels late completion; next foreground recovers',async()=>{
 let finish;const h=harness({refresh:()=>new Promise(resolve=>{finish=resolve;})});
 const first=h.controller.resume();assert.equal(h.controller.resume(),first);await tick();
 await h.controller.setActive(false);finish({id:'A'});assert.equal(await first,'superseded');assert.ok(!h.calls.includes('resume'));
 const second=h.controller.setActive(true);await tick();finish({id:'A'});assert.equal(await second,'ready');assert.deepEqual(h.calls.slice(-4),['resume','media:true','push','tap']);h.controller.dispose();
});
test('a hung task releases the flight slot; account reset prevents stale resources',async()=>{
 let count=0;const h=harness({timeoutMs:10,refresh:async()=>++count===1?await new Promise(()=>{}):{id:'A'}});
 assert.equal(await h.controller.resume(),'timeout');assert.equal(await h.controller.resume(),'ready');
 h.controller.dispose();
 let finish;const b=harness({refresh:()=>new Promise(resolve=>{finish=resolve;})});const pending=b.controller.resume();await tick();b.boundary.reset('B');finish({id:'A'});assert.equal(await pending,'superseded');assert.ok(!b.calls.includes('tap'));b.controller.dispose();
});
test('offline and invalid session never resume; a successful reconnect does',async()=>{
 let user=null;const h=harness({refresh:async()=>user});await h.controller.setOnline(false);assert.equal(await h.controller.resume(),'suspended');
 assert.equal(await h.controller.setOnline(true),'auth_pending');assert.ok(!h.calls.includes('push'));user={id:'A'};assert.equal(await h.controller.resume(),'ready');h.controller.dispose();
});
test('session refresh shares requests, rejects stale results, and aborts a hung transport',async()=>{
 const boundary=createSessionBoundary(),refresh=createSessionRefresh({boundary,timeoutMs:10});let calls=0,applied=0,finish;
 const load=()=>{calls++;return new Promise(resolve=>{finish=resolve;});},apply=()=>{applied++;return{id:1};},failure=()=>null;
 const first=refresh(load,apply,failure),second=refresh(load,apply,failure);assert.equal(first,second);await tick();assert.equal(calls,1);boundary.reset('B');finish({id:1});assert.equal(await first,null);assert.equal(applied,0);
 let signal;assert.equal(await refresh(s=>{signal=s;return new Promise(()=>{});},apply,failure),null);assert.equal(signal.aborted,true);
 assert.deepEqual(await refresh(async()=>({id:2}),value=>value,failure),{id:2});
});
