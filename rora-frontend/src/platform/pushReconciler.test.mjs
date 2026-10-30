import test from 'node:test';
import assert from 'node:assert/strict';
import { createPushReconciler, notificationStateOnReset } from './pushReconciler.js';
import { createSessionBoundary } from './sessionBoundary.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function harness(overrides={}, options={}) {
 const listeners=new Map(),calls={prompts:0,checks:0,registers:0,posts:[],removed:0};let clock=1000;
 const boundary=createSessionBoundary();boundary.reset('A');const hint=new Map();
 const plugin={checkPermissions:async()=>{calls.checks++;return{receive:'granted'};},requestPermissions:async()=>{calls.prompts++;return{receive:'granted'};},createChannel:async()=>{},
   addListener:async(name,callback)=>{listeners.set(name,callback);return{remove:async()=>{calls.removed++;if(listeners.get(name)===callback)listeners.delete(name);}};},
   register:async()=>{calls.registers++;assert.equal(listeners.size,3);listeners.get('registration')({value:'token'});},unregister:async()=>{},...overrides};
 const http={post:async(_path,body)=>{calls.posts.push(body);return{data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'a'.repeat(32)}}};}};
 const controller=createPushReconciler({plugin,http,boundary,platform:()=> 'android',storage:()=>({getItem:k=>hint.get(k),setItem:(k,v)=>hint.set(k,v),removeItem:k=>hint.delete(k)}),now:()=>clock,timeoutMs:20,...options});
 return{controller,calls,listeners,boundary,advance:()=>{clock+=61000;}};
}
test('registration sends a fresh zone; travel or unknown bypasses the same-token cooldown',async()=>{
 let zone='America/Chicago'; const h=harness({}, {timeZone:()=>zone});
 await h.controller.sync(); assert.equal(h.calls.posts[0].timeZone,zone);
 await h.controller.sync(); assert.equal(h.calls.posts.length,1);
 zone='Asia/Taipei'; await h.controller.sync(); assert.equal(h.calls.posts.length,2); assert.equal(h.calls.posts[1].timeZone,zone);
 zone=null; await h.controller.sync(); assert.equal(h.calls.posts.length,3); assert.equal(h.calls.posts[2].timeZone,null);
 h.controller.dispose();
});
test('timezone detection failure explicitly clears the prior zone in the request',async()=>{
 let broken=false; const h=harness({}, {timeZone:()=>{if(broken)throw new Error('unknown');return 'UTC';}});
 await h.controller.sync(); broken=true; await h.controller.sync();
 assert.equal(h.calls.posts[1].timeZone,null); h.controller.dispose();
});

test('false zone acknowledgement keeps enrollment, retries boundedly, and never claims zone success',async()=>{
 let recorded=false,zone='America/Chicago'; const posts=[];
 const h=harness({}, {timeZone:()=>zone,http:{post:async(_path,body)=>{
   posts.push(body); return {data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'a'.repeat(32),timeZoneRecorded:recorded}}};
 }}});
 let result=await h.controller.sync(); assert.equal(result.state,'active'); assert.equal(result.timeZoneRecorded,false);
 for(let i=0;i<100;i++) { result=await h.controller.sync(); assert.equal(result.timeZoneRecorded,false); }
 assert.equal(posts.length,1); assert.equal(h.controller.current().attachmentTag,'a'.repeat(32));
 h.advance(); await h.controller.sync(); assert.equal(posts.length,2);
 assert.equal(posts[1].installationId,'11111111-1111-4111-8111-111111111111');
 zone='Asia/Taipei'; recorded=true; result=await h.controller.sync();
 assert.equal(posts.length,3); assert.equal(posts[2].timeZone,zone); assert.equal(result.timeZoneRecorded,true);
 h.controller.dispose();
});

test('an older server without zone acknowledgement reports unknown, not true',async()=>{
 const h=harness(); assert.equal((await h.controller.sync()).timeZoneRecorded,null); h.controller.dispose();
});

test('a superseded zone write preserves the protocol 2 display credential',async()=>{
 const h=v2Harness({protocol:2,display:DISPLAY,timeZoneRecorded:false});
 const result=await h.controller.sync(); assert.equal(result.state,'active'); assert.equal(result.timeZoneRecorded,false);
 assert.equal(h.stored.length,1); assert.equal(h.dropped.length,0); assert.equal(h.cleared.length,0);
 assert.equal('display' in result.registration,false); h.controller.dispose();
});
test('timezone changed during registration is refreshed on the next foreground, not treated as acknowledged',async()=>{
 let zone='America/Chicago',finish;const posts=[];
 const h=harness({}, {timeZone:()=>zone,http:{post:async(_path,body)=>{
   posts.push(body); if(posts.length===1)await new Promise(resolve=>{finish=resolve;});
   return {data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'a'.repeat(32)}}};
 }}});
 const pending=h.controller.sync(); await tick(); zone='Asia/Tokyo'; finish(); await pending;
 await h.controller.sync(); assert.equal(posts.length,2); assert.equal(posts[0].timeZone,'America/Chicago'); assert.equal(posts[1].timeZone,'Asia/Tokyo');
 h.controller.dispose();
});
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

// Notification contract v2 (docs/mobile/phase8b-notification-contract-v2.md r2, §3 and §7).
function v2Harness(answer,{capabilities=async()=>({notifications:2}),storeCredential,registered}={}) {
 const listeners=new Map(),stored=[],dropped=[],cleared=[],posts=[];
 const boundary=createSessionBoundary();boundary.reset('A');
 const plugin={checkPermissions:async()=>({receive:'granted'}),requestPermissions:async()=>({receive:'granted'}),createChannel:async()=>{},
   addListener:async(name,callback)=>{listeners.set(name,callback);return{remove:async()=>{if(listeners.get(name)===callback)listeners.delete(name);}};},
   register:async()=>{listeners.get('registration')({value:'token'});},unregister:async()=>{}};
 const http={post:async(_path,body)=>{posts.push(body);return{data:{registration:{installationId:'11111111-1111-4111-8111-111111111111',attachmentTag:'b'.repeat(32),...answer}}};}};
 const notifications={capabilities,storeCredential:storeCredential||(async(display,tag)=>{stored.push({display,tag});return true;}),
   dropCredential:async()=>{dropped.push(1);},clear:async()=>{cleared.push(1);},registered};
 const controller=createPushReconciler({plugin,http,boundary,platform:()=> 'android',storage:()=>null,timeoutMs:50,notifications});
 return{controller,boundary,listeners,stored,dropped,cleared,posts};
}
const DISPLAY={credential:'rpd1.opaque-credential-value',expiresAt:'2026-11-01T00:00:00.000Z',detailsPath:'/rora/main/push/display',
 avatarPath:'/rora/main/push/display/avatar',conversationSecret:'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE'};

test('v2: the native answer is advertised, and a protocol 2 display goes to the native side only',async()=>{
 const h=v2Harness({protocol:2,display:DISPLAY});
 const result=await h.controller.sync();
 assert.equal(result.state,'active');
 assert.deepEqual(h.posts[0].capabilities,{notifications:2});
 assert.deepEqual(h.stored,[{display:DISPLAY,tag:'b'.repeat(32)}]);
 assert.equal(h.dropped.length,0);
 assert.equal('display' in h.controller.current(),false,'the attachment the app holds carries no credential or secret');
 assert.equal(JSON.stringify(h.controller.current()).includes('rpd1.'),false);
 assert.equal(h.controller.current().protocol,2);
 h.controller.dispose();
});

test('v2: a shell without the native method sends no capability at all',async()=>{
 const h=v2Harness({},{capabilities:async()=>null});
 await h.controller.sync();
 assert.equal('capabilities' in h.posts[0],false);
 h.controller.dispose();
});

test('v2: protocol 1, or a server without the field, drops any native credential',async()=>{
 for(const answer of [{protocol:1},{}]){
  const h=v2Harness(answer);
  await h.controller.sync();
  assert.deepEqual(h.stored,[]);
  assert.equal(h.dropped.length,1);
  h.controller.dispose();
 }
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

test('v2: an account change while the credential is being stored clears it again',async()=>{
 let release;const h=v2Harness({protocol:2,display:DISPLAY},{storeCredential:()=>new Promise(resolve=>{release=resolve;})});
 const pending=h.controller.sync();
 for(let i=0;i<5&&!release;i++)await tick();
 h.boundary.reset('B');
 const afterReset=h.cleared.length;
 release(true);await tick();await tick();
 assert.equal((await pending).state,'account_changed');
 assert.equal(h.cleared.length,afterReset+1,'cleared once more after the late store');
 assert.equal(h.controller.current(),null);
 h.controller.dispose();
});

test('v2: the foreground listener takes v1 and v2 pushes for this attachment only',async()=>{
 const seen=[];const h=v2Harness({protocol:2,display:DISPLAY});
 await h.controller.sync({onForeground:n=>seen.push(n.data.e)});
 const received=h.listeners.get('pushNotificationReceived');
 received({data:{v:'2',e:'21',a:'b'.repeat(32),c:'directMessages',g:'c'.repeat(32),n:'2',s:'1'}});
 received({data:{v:'1',e:'22',a:'b'.repeat(32)}});
 received({data:{v:'2',e:'23',a:'d'.repeat(32)}});
 received({data:{v:'3',e:'24',a:'b'.repeat(32)}});
 assert.deepEqual(seen,['21','22']);
 h.controller.dispose();
});

// Session boundaries and the phone's notification state (contract r5 §7 rule 0, §8).

test('r5 reset policy: a session end checks the binding; a session start keeps; real boundaries clear', () => {
 assert.equal(notificationStateOnReset({ reason: 'session_ended', previousAccount: 'A', nextAccount: null }, 'A'), 'check', '401 or 440');
 assert.equal(notificationStateOnReset({ reason: 'session_ended', previousAccount: 'A', nextAccount: null }, null), 'check', 'nothing recorded: native answers none');
 assert.equal(notificationStateOnReset({ reason: 'session_start', previousAccount: null, nextAccount: 'A' }, 'A'), 'keep', 'app launch, same account');
 assert.equal(notificationStateOnReset({ reason: 'session_start', previousAccount: null, nextAccount: 'A' }, null), 'keep', 'no owner: native clears on a new tag');
 assert.equal(notificationStateOnReset({ reason: 'session_start', previousAccount: null, nextAccount: 'B' }, 'A'), 'clear', 'another account after a session end is a replacement');
 for (const reason of ['logout', 'account_change', 'account_missing', 'restricted', null]) {
  assert.equal(notificationStateOnReset({ reason, previousAccount: 'A', nextAccount: null }, 'A'), 'clear', String(reason));
 }
 assert.equal(notificationStateOnReset(undefined, 'A'), 'clear', 'detach and dispose call reset() with no event');
});

function ownerHarness() {
 const store = new Map();
 const storage = () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
 const cleared = [], checks = [], registered = [];
 const binding = { status: 'active', hold: null };
 let clock = 0;
 const make = (boundary) => {
  const listeners = new Map();
  const plugin = { checkPermissions: async () => ({ receive: 'granted' }), requestPermissions: async () => ({ receive: 'granted' }), createChannel: async () => {},
   addListener: async (name, callback) => { listeners.set(name, callback); return { remove: async () => {} }; },
   register: async () => { listeners.get('registration')({ value: 'token' }); }, unregister: async () => {} };
  const http = { post: async () => ({ data: { registration: { installationId: '11111111-1111-4111-8111-111111111111', attachmentTag: 'b'.repeat(32), protocol: 1 } } }) };
  const notifications = { capabilities: async () => ({ notifications: 2 }), storeCredential: async () => true, dropCredential: async () => {},
   clear: async () => { cleared.push(1); },
   checkBinding: async () => { checks.push(boundary.account()); if (binding.hold) await binding.hold; return binding.status; },
   registered: async () => { registered.push(boundary.account()); } };
  return createPushReconciler({ plugin, http, boundary, platform: () => 'android', storage, timeoutMs: 100, now: () => clock, notifications });
 };
 return { store, cleared, checks, registered, binding, make, advance: (ms) => { clock += ms; } };
}
const OWNER = 'rora.push.notificationOwner.v1';

test('r5: launches, session ends and sign-ins by the owner keep the state; a revoked binding, another account and logout do not', async () => {
 const h = ownerHarness();
 // Page 1: first launch on this build (no owner yet), registers as A. Nothing is cleared at launch.
 let boundary = createSessionBoundary(); let controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 assert.equal(h.cleared.length, 0, 'a launch never wipes the shade');
 await controller.sync();
 assert.match(h.store.get(OWNER), /"A"/);
 // Page 2: an app launch by A.
 boundary = createSessionBoundary(); controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 assert.equal(h.cleared.length, 0, 'launch: kept');
 // The session ends (401/440): native is asked; an active binding keeps everything.
 boundary.reset(null, { reason: 'session_ended' });
 await tick();
 assert.deepEqual(h.checks, [null]);
 assert.equal(h.cleared.length, 0, 'session end, binding active: kept');
 assert.match(h.store.get(OWNER), /"A"/);
 // A signs in again on the next page: kept.
 boundary = createSessionBoundary(); controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 assert.equal(h.cleared.length, 0, 'A back after the session end: kept');
 // The next session end finds the binding revoked (device revoke, password change...): the owner goes.
 h.binding.status = 'revoked';
 boundary.reset(null, { reason: 'session_ended' });
 await tick();
 assert.equal(h.store.has(OWNER), false, 'revoked: the owner record goes (native and the bridge cleared)');
 // A signs in again with nothing recorded: kept, and the registration records A.
 h.binding.status = 'active';
 boundary = createSessionBoundary(); controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 assert.equal(h.cleared.length, 0);
 await controller.sync();
 assert.match(h.store.get(OWNER), /"A"/);
 // A's session ends (binding active), then B signs in on this phone: an account replacement.
 boundary.reset(null, { reason: 'session_ended' });
 await tick();
 boundary = createSessionBoundary(); controller = h.make(boundary);
 boundary.reset('B', { reason: 'session_start' });
 assert.equal(h.cleared.length, 1, 'B after A: cleared');
 assert.equal(h.store.has(OWNER), false);
 await controller.sync();
 boundary.reset(null, { reason: 'logout' });
 assert.equal(h.cleared.length, 2, 'logout: cleared');
 assert.equal(h.store.has(OWNER), false);
 controller.dispose();
});

test('r5: a binding answer that lands after a sign-in changes nothing; an r4 shell clears', async () => {
 const h = ownerHarness();
 const boundary = createSessionBoundary(); const controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 await controller.sync();
 let release; h.binding.hold = new Promise((r) => { release = r; }); h.binding.status = 'revoked';
 boundary.reset(null, { reason: 'session_ended' });
 boundary.reset('A', { reason: 'session_start' });
 release(); await tick(); await tick();
 assert.match(h.store.get(OWNER), /"A"/, 'the late revoked belongs to the boundary before the sign-in');
 h.binding.hold = null; h.binding.status = 'unsupported';
 boundary.reset(null, { reason: 'session_ended' });
 await tick();
 assert.equal(h.store.has(OWNER), false, 'a shell that cannot check falls back to r4: cleared');
 controller.dispose();
});

test('r5: signed out after a session end, each foreground asks again (cooldown); signed in, never', async () => {
 const h = ownerHarness();
 const boundary = createSessionBoundary(); const controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 await controller.sync();
 assert.equal(await controller.recheckBinding(), 'skipped', 'signed in: the registration answers');
 boundary.reset(null, { reason: 'session_ended' });
 await tick();
 assert.equal(h.checks.length, 1);
 assert.equal(await controller.recheckBinding(), 'skipped', 'inside the cooldown');
 h.advance(15_000);
 assert.equal(await controller.recheckBinding(), 'active');
 assert.equal(h.checks.length, 2);
 h.binding.status = 'revoked';
 h.advance(15_000);
 assert.equal(await controller.recheckBinding(), 'revoked');
 h.advance(15_000);
 assert.equal(await controller.recheckBinding(), 'skipped', 'nothing kept any more: nothing to ask');
 assert.equal(h.checks.length, 3);
 controller.dispose();
});

test('r5: a confirmed registration is announced once; a run retired by a boundary is not', async () => {
 const h = ownerHarness();
 const boundary = createSessionBoundary(); const controller = h.make(boundary);
 boundary.reset('A', { reason: 'session_start' });
 await controller.sync(); await tick();
 for (let i = 0; i < 20; i++) await controller.sync();
 await tick();
 assert.deepEqual(h.registered, ['A'], 'cooldown syncs reuse the registration and announce nothing');
 controller.dispose();
 let release; const announced = [];
 const v = v2Harness({ protocol: 2, display: DISPLAY }, { storeCredential: () => new Promise((resolve) => { release = resolve; }), registered: async () => { announced.push(1); } });
 const pending = v.controller.sync();
 for (let i = 0; i < 5 && !release; i++) await tick();
 v.boundary.reset('B', { reason: 'account_change' });
 release(true); await tick(); await tick();
 assert.equal((await pending).state, 'account_changed');
 assert.equal(announced.length, 0, 'the retired run announces nothing');
 v.controller.dispose();
});

test('v2: logout and sign-in in quick succession while registering: nothing of the first run lands', async () => {
 let release; const stores = [];
 const h = v2Harness({ protocol: 2, display: DISPLAY }, { storeCredential: (display, tag) => new Promise((resolve) => { stores.push(tag); release = resolve; }) });
 const pending = h.controller.sync();
 for (let i = 0; i < 5 && !release; i++) await tick();
 const first = release;
 h.boundary.reset(null, { reason: 'logout' });
 h.boundary.reset('A', { reason: 'session_start' });
 const clearedBeforeLateStore = h.cleared.length;
 first(true); await tick(); await tick();
 assert.equal((await pending).state, 'account_changed');
 assert.equal(h.cleared.length, clearedBeforeLateStore + 1, 'the late store of the retired run is cleared again');
 assert.equal(h.controller.current(), null, 'no attachment from the retired run');
 h.controller.dispose();
});

test('v2: rapid token rotations register one after another and the newest answer is the one kept', async () => {
 const answers = [];
 const listeners = new Map();
 const boundary = createSessionBoundary(); boundary.reset('A');
 const plugin = { checkPermissions: async () => ({ receive: 'granted' }), requestPermissions: async () => ({ receive: 'granted' }), createChannel: async () => {},
  addListener: async (name, callback) => { listeners.set(name, callback); return { remove: async () => {} }; },
  register: async () => { listeners.get('registration')({ value: 'token-1' }); }, unregister: async () => {} };
 let n = 0;
 const http = { post: async (_path, body) => { n += 1; const mine = n; await new Promise((r) => setTimeout(r, mine === 1 ? 20 : 1)); answers.push(body.token);
  return { data: { registration: { installationId: '11111111-1111-4111-8111-111111111111', attachmentTag: String(mine).repeat(32).slice(0, 32), protocol: 1 } } }; } };
 const controller = createPushReconciler({ plugin, http, boundary, platform: () => 'android', storage: () => null, timeoutMs: 200 });
 const result = controller.sync();
 await tick();
 listeners.get('registration')({ value: 'token-2' });
 listeners.get('registration')({ value: 'token-3' });
 await result;
 await new Promise((r) => setTimeout(r, 60));
 assert.deepEqual(answers, ['token-1', 'token-2', 'token-3'], 'serialized in order');
 assert.equal(controller.current().attachmentTag, '3'.repeat(32), 'the newest registration answer wins');
 controller.dispose();
});
