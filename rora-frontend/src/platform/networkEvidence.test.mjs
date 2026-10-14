import test from 'node:test';
import assert from 'node:assert/strict';
import {readNetworkEvidence} from './networkEvidence.js';
const offline={online:()=>false,native:()=>true,readPath:async()=>({noNetworkPath:true})};
test('native evidence requires fresh OS no-path and browser offline together',async()=>{
 assert.equal((await readNetworkEvidence({},offline)).confirmedOffline,true);
 assert.equal((await readNetworkEvidence({},{...offline,online:()=>true})).confirmedOffline,undefined);
 assert.equal((await readNetworkEvidence({},{...offline,readPath:async()=>({noNetworkPath:false})})).confirmedOffline,false);
 assert.equal((await readNetworkEvidence({},{...offline,native:()=>false})).confirmedOffline,undefined);
});
test('completed HTTP response and intentional cancel never consult offline hints',async()=>{
 let called=0;const options={...offline,readPath:async()=>{called++;return {noNetworkPath:true};}};
 await readNetworkEvidence({response:{status:503}},options);await readNetworkEvidence({code:'ERR_CANCELED'},options);assert.equal(called,0);
});
test('missing/denied/unknown native bridge evidence stays uncertain',async()=>{
 for(const readPath of [async()=>{throw Error('not implemented');},async()=>null,async()=>({})])assert.notEqual((await readNetworkEvidence({},{...offline,readPath})).confirmedOffline,true);
});
test('a reconnect while the native observation is pending retires offline evidence',async()=>{
 let connected=false;const result=await readNetworkEvidence({},{...offline,online:()=>connected,readPath:async()=>{connected=true;return {noNetworkPath:true};}});assert.equal(result.confirmedOffline,false);
});
test('unresponsive native method has a bounded unknown result',async()=>{
 const before=performance.now();assert.equal((await readNetworkEvidence({},{...offline,readPath:()=>new Promise(()=>{})})).confirmedOffline,false);
 assert.ok(performance.now()-before<1500);
});
