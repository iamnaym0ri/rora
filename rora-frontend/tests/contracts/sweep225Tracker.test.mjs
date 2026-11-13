import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTrackerResponse } from '../../src/verses/trackerResponse.js';
import { roomCreationAllowed } from '../../src/verses/roomCreationCapability.js';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
const previous = { snapshot: { revision: 7, status: 'ready' }, details: { sections: {} } };
for (const value of [undefined, false, null, 'true', 1]) test(`room creation refuses ${value}`, () => assert.equal(roomCreationAllowed({canCreateRooms:value}),false));
test('explicit allow, missing projection and deny precedence',()=>{
 assert.equal(roomCreationAllowed({canCreateRooms:true}),true);
 assert.equal(roomCreationAllowed(null,{canCreateRooms:true}),true);
 assert.equal(roomCreationAllowed({canCreateRooms:false},{canCreateRooms:true}),false);
 assert.equal(roomCreationAllowed({canCreateRooms:true},{canCreateRooms:false}),false);
});
for(const data of [{},{tracker:null},{tracker:{snapshot:{}}}])test('missing snapshot retains last known without fresh success',()=>{
 const result=readTrackerResponse(data,previous);assert.equal(result.tracker,previous);assert.equal(result.fresh,false);assert.ok(result.error);
});
for(const source of ['snapshot_read_failed_fallback','refresh_failed_fallback'])test(`${source} is not success even when stale flag omitted`,()=>{
 const result=readTrackerResponse({tracker:previous,source},previous);assert.equal(result.stale,true);assert.equal(result.source,source);assert.equal(result.fresh,false);
});
test('stale fallback cannot rewind committed revision',()=>{
 const result=readTrackerResponse({tracker:{snapshot:{revision:6}},source:'fallback',stale:true},previous);
 assert.equal(result.tracker,previous);assert.equal(result.fresh,false);
});
test('unknown revision cannot overwrite a known revision',()=>assert.equal(readTrackerResponse({tracker:{snapshot:{status:'ready'}}},previous).tracker,previous));
test('CAS winner is fresh and retains server metadata and details',()=>{
 const tracker={snapshot:{revision:8},details:{sections:{test:true}}};const result=readTrackerResponse({tracker,source:'superseded',stale:false},previous);
 assert.equal(result.tracker,tracker);assert.equal(result.source,'superseded');assert.equal(result.fresh,true);
});
for(const allowed of [true,false])test(`actual discovery create callback capability ${allowed}`,async()=>{
 const calls=[];const create=sourceFunction('blocks/features/discoverRooms.jsx','createRoom',{
 isOwner:true,canCreateRooms:allowed,verseId:81,draftName:'Shapes',draftTopic:'',draftPrivate:false,
 setBusy:()=>{},setError:()=>{},setDraftName:()=>{},setDraftTopic:()=>{},setDraftPrivate:()=>{},setSelectedRoomId:()=>{},
 axios:{post:async(...args)=>{calls.push(args);return {data:{room:{id:91}}};}},refreshVerseRooms:async()=>{},
 });await create();assert.equal(calls.length,allowed?1:0);
});
function roomsHarness(){
 const store=stateStore({payload:{verse:{id:81,rooms:[{id:91}],capabilities:{keep:true,canCreateRooms:true}}}});
 let resolve;const scope={current:'a'},seq={current:0};
 const refresh=sourceFunction('verseNav.jsx','refreshVerseRooms',{roomsScope:'a',roomsScopeRef:scope,roomsSequenceRef:seq,
 verseRouteUnauthorized:false,resolvedVerseId:81,rawPayload:store.state.payload,setRawPayload:store.set('payload'),
 axios:{get:()=>new Promise(r=>{resolve=r;})}});
 return {state:store.state,scope,seq,refresh,resolve:data=>resolve({data})};
}
test('actual rooms refresh preserves rooms and consumes denial',async()=>{const h=roomsHarness(),p=h.refresh();h.resolve({rooms:[{id:92}],capabilities:{canCreateRooms:false}});await p;assert.deepEqual(h.state.payload.verse.rooms,[{id:92}]);assert.deepEqual(h.state.payload.verse.capabilities,{keep:true,canCreateRooms:false});});
test('missing rooms capability fails closed',async()=>{const h=roomsHarness(),p=h.refresh();h.resolve({rooms:[{id:92}]});await p;assert.equal(h.state.payload.verse.capabilities.canCreateRooms,false);});
test('departed rooms response cannot mutate new context',async()=>{const h=roomsHarness(),p=h.refresh();h.scope.current='b';h.resolve({rooms:[{id:92}],capabilities:{canCreateRooms:true}});await p;assert.deepEqual(h.state.payload.verse.rooms,[{id:91}]);});
test('later room refresh wins',async()=>{const h=roomsHarness(),p=h.refresh();const release=h.resolve;h.seq.current++;release({rooms:[{id:92}]});await p;assert.deepEqual(h.state.payload.verse.rooms,[{id:91}]);});
function trackerHarness(answer, failure=0) {
 const state={scope:'a',tracker:previous,source:'snapshot',stale:false},stateRef={current:state},scopeRef={current:'a'},flight={current:null},sequence={current:0};
 const calls=[],patches=[],toasts=[],published=[];let release;
 const bindings={cachedRef:{current:null},scope:'a',scopeRef,flight,sequence,stateRef,subaccountId:9001,verseId:81,verseType:'aesthetics',detail:1,
 seeded:()=>null,publishSharedTracker:value=>{published.push(value);return {applied:true};},
 empty:scope=>({scope,tracker:null,loading:true}),setState:value=>{stateRef.current=value;},timezone:()=> 'UTC',readTrackerResponse,
 trackerRevision:s=>Number.isSafeInteger(s?.revision)?s.revision:null,patchRef:{current:fn=>patches.push(fn({id:9001,acc_settings:{}}))},
 toast:{success:x=>toasts.push(x)},axios:{get:async(...args)=>{calls.push(args);if(failure)throw {response:{status:failure}};return answer==='held'?new Promise(r=>{release=r;}):{data:answer};},post:async(...args)=>{calls.push(args);return {data:answer};}}};
 return {stateRef,scopeRef,flight,calls,patches,toasts,published,sequence,release:data=>release({data}),load:sourceFunction('verses/useAestheticTracker.js','load',bindings)};
}
test('tracker load suppresses duplicate dispatch while request is in flight',async()=>{const h=trackerHarness('held');const p=h.load();await h.load({force:true});assert.equal(h.calls.length,1);h.release({tracker:previous});await p;});
for(const value of [500,403,404])test(`tracker ${value} retains only when permitted`,async()=>{const h=trackerHarness(null,value);await h.load();assert.equal(h.stateRef.current.tracker,value===500?previous:null);assert.equal(h.toasts.length,0);assert.equal(h.patches.length,0);});
test('tracker late account reply cannot publish or announce',async()=>{const h=trackerHarness('held');const p=h.load({announce:true});h.scopeRef.current='b';h.release({tracker:previous});await p;assert.equal(h.patches.length,0);assert.equal(h.toasts.length,0);});
test('tracker cancelled reply cannot publish',async()=>{const h=trackerHarness('held');const p=h.load();h.flight.current.controller.abort();h.release({tracker:previous});await p;assert.equal(h.patches.length,0);});
test('tracker stale and empty refresh never announce success',async()=>{for(const data of [{tracker:null},{tracker:previous,stale:true}]){const h=trackerHarness(data);await h.load({post:true,announce:true});assert.equal(h.toasts.length,0);assert.equal(h.patches.length,0);assert.equal(h.stateRef.current.tracker,previous);}});
test('tracker fresh reply publishes the exact committed snapshot and one success',async()=>{const h=trackerHarness({tracker:previous,source:'superseded'});await h.load({post:true,announce:true});assert.equal(h.patches[0].acc_settings.aesthetic_tracker,previous.snapshot);assert.equal(h.toasts.length,1);assert.equal(h.stateRef.current.source,'superseded');assert.equal(h.published[0].snapshot,previous.snapshot);assert.equal(h.published[0].subaccountId,9001);});
import { buildCommands as hubCommands } from '../../src/commands/providers/channelHubCommands.js';
import { accepted, failed, COMMAND_REASON } from '../../src/commands/commandResult.js';
for (const cap of [true,false,undefined]) test(`actual Hub provider room capability ${cap}`,()=>{
 const rows=hubCommands({role:'owner',recipeState:{capabilities:{canCreateRooms:cap}}});
 assert.equal(rows.some(r=>r.id==='owner:create-room'),cap===true);
});
for(const intentType of ['OPEN_CHATROOM_CREATE_SHEET','OPEN_ROOM_CREATE_SHEET'])for(const owner of [true,false])for(const cap of [true,false,undefined])test(`${intentType} owner=${owner} capability=${cap}`,async()=>{
 const patches=[];
 const handler=sourceFunction('verseNav.jsx','handleIntent',{actorIsVerseOwner:owner,roomCreationAllowed,
 rawPayload:{verse:{capabilities:{canCreateRooms:cap}}},recipeState:null,recipeStateVerseId:81,resolvedVerseId:81,
 toast:{error:()=>{}},COMMAND_REASON,accepted,failed,patchState:p=>patches.push(p),logVerseDebugError:e=>{throw e;}});
 const result=await handler({type:intentType,from:'CommandPanelBlock'});
 assert.equal(result.state,owner&&cap===true?'accepted':'failed');assert.equal(patches.length,owner&&cap===true?1:0);
});
