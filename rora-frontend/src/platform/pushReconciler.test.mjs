import test from 'node:test';
import assert from 'node:assert/strict';
import { createPushReconciler } from './pushReconciler.js';
import { createSessionBoundary } from './sessionBoundary.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function harness(overrides={}) {
 const listeners=new Map(),calls={prompts:0,checks:0,registers:0,posts:[],removed:0};let clock=1000;
 const boundary=createSessionBoundary();boundary.reset('A');const hint=new Map();
 const plugin={checkPermissions:async()=>{calls.checks++;return{receive:'granted'};},requestPermissions:async()=>{calls.prompts++;return{receive:'granted'};},createChannel:async()=>{},
   addListener:async(name,callback)=>{listeners.set(name,callback);return{remove:async()=>{calls.removed++;if(listeners.get(name)===callback)listeners.delete(name);}};},
   register:async()=>{calls.registers++;assert.equal(listeners.size,3);listeners.get('registration')({value:'token'});},unregister:async()=>{},...overrides};
 const http={post:async(_path,body)=>{calls.posts.push(body);return{data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'a'.repeat(32)}}};}};
 const controller=createPushReconciler({plugin,http,boundary,platform:()=> 'android',storage:()=>({getItem:k=>hint.get(k),setItem:(k,v)=>hint.set(k,v),removeItem:k=>hint.delete(k)}),now:()=>clock,timeoutMs:20});
 return{controller,calls,listeners,boundary,advance:()=>{clock+=61000;}};
}
test('listeners precede registration; rapid reconciliation is one request, rotation retains identity',async()=>{
 const h=harness();assert.equal((await h.controller.sync()).state,'active');
 for(let i=0;i<100;i++)await h.controller.sync();assert.equal(h.calls.registers,1);assert.equal(h.calls.prompts,0);
 h.advance();assert.equal((await h.controller.sync()).state,'active');assert.equal(h.calls.posts[1].installationId,h.calls.posts[0].installationId||'11111111-1111-4111-8111-111111111111');
 h.listeners.get('registration')({value:'rotated'});await tick();assert.equal(h.calls.posts.at(-1).installationId,'11111111-1111-4111-8111-111111111111');h.controller.dispose();assert.equal(h.listeners.size,0);
});
test('sync never prompts; hung native task times out and another sync can run',async()=>{
 const h=harness({checkPermissions:async()=>({receive:'prompt'})});assert.equal((await h.controller.sync()).state,'prompt');assert.equal(h.calls.prompts,0);h.controller.dispose();
 let count=0;const b=harness({checkPermissions:async()=>++count===1?await new Promise(()=>{}):{receive:'denied'}});assert.equal((await b.controller.sync()).state,'pending');assert.equal((await b.controller.sync()).state,'denied');b.controller.dispose();
});
test('late listener setup after account switch removes its own handle and cannot attach',async()=>{
 let release,removed=0;const h=harness({addListener:()=>new Promise(resolve=>{release=()=>resolve({remove:async()=>{removed++;}});})});
 const pending=h.controller.sync();await tick();h.boundary.reset('B');release();assert.equal((await pending).state,'account_changed');await tick();assert.equal(h.calls.posts.length,0);assert.equal(removed,1);h.controller.dispose();
});
test('a foreground notification is recognised in the APNs (r) and FCM (flat) shapes, and only for this attachment',async()=>{
 const seen=[];const h=harness();assert.equal((await h.controller.sync({onForeground:n=>seen.push(n)})).state,'active');
 const received=h.listeners.get('pushNotificationReceived');
 received({data:{aps:{'thread-id':'rora.directMessages'},r:{v:'1',e:'7',a:'a'.repeat(32),c:'directMessages'}}});
 received({data:{v:'1',e:'8',a:'a'.repeat(32)}});
 received({data:{aps:{},r:{v:'1',e:'9',a:'b'.repeat(32)}}});
 assert.equal(seen.length,2);h.controller.dispose();
});

// Notification contract v2 (docs/mobile/phase8b-notification-contract-v2.md r1, §3 and §7).
function v2Harness(answer) {
 const listeners=new Map(),stored=[],cleared=[],posts=[];
 const boundary=createSessionBoundary();boundary.reset('A');
 const plugin={checkPermissions:async()=>({receive:'granted'}),requestPermissions:async()=>({receive:'granted'}),createChannel:async()=>{},
   addListener:async(name,callback)=>{listeners.set(name,callback);return{remove:async()=>{if(listeners.get(name)===callback)listeners.delete(name);}};},
   register:async()=>{listeners.get('registration')({value:'token'});},unregister:async()=>{}};
 const http={post:async(_path,body)=>{posts.push(body);return{data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'b'.repeat(32),...answer}}};}};
 const notifications={protocol:async()=>2,storeCredential:async(display,tag)=>{stored.push({display,tag});return true;},clear:async()=>{cleared.push(1);}};
 const controller=createPushReconciler({plugin,http,boundary,platform:()=> 'android',storage:()=>null,timeoutMs:50,notifications});
 return{controller,boundary,stored,cleared,posts};
}
const DISPLAY={credential:'rpd1.opaque-credential-value',expiresAt:'2026-11-01T00:00:00.000Z',detailsPath:'/rora/main/push/display',avatarPath:'/rora/main/push/display/avatar'};

test('v2: the native answer is advertised, and a protocol 2 credential goes to native storage only',async()=>{
 const h=v2Harness({protocol:2,display:DISPLAY});
 const result=await h.controller.sync();
 assert.equal(result.state,'active');
 assert.deepEqual(h.posts[0].capabilities,{notifications:2});
 assert.deepEqual(h.stored,[{display:DISPLAY,tag:'b'.repeat(32)}]);
 assert.equal('display' in h.controller.current(),false,'the attachment the app holds carries no credential');
 assert.equal(h.controller.current().protocol,2);
 h.controller.dispose();
});

test('v2: a protocol 1 answer stores nothing (server activation off, or an older server)',async()=>{
 const h=v2Harness({protocol:1});
 await h.controller.sync();
 assert.deepEqual(h.stored,[]);
 h.controller.dispose();
});

test('v2: logout or another account clears the native notification state',async()=>{
 const h=v2Harness({protocol:2,display:DISPLAY});
 await h.controller.sync();
 const before=h.cleared.length;
 h.boundary.reset('B');
 await tick();
 assert.equal(h.cleared.length,before+1);
 h.controller.dispose();
});
