import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
function entryHarness(target) {
 const calls=[], states=[], payloads=[];
 const bindings={verseRouteUnauthorized:false,resolvedVerseId:900010,verseName:'archive',resolvedEntryTargetRef:{current:target},enterEntryRequestRef:{current:0},loadedVerseIdentityRef:{current:''},
  axios:{post:async(...args)=>{calls.push(args);return {data:{fixture:true}};}},setEntryState:value=>states.push(value),setRawPayload:value=>payloads.push(value),toVerseEntryError:()=> 'refused'};
 return {calls,states,payloads,bindings,run:sourceFunction('verseNav.jsx','refetchVerse',bindings)};
}
for(const [label,target] of [['unresolved',null],['previous slug',{slug:'previous',id:900010}],['previous ID',{slug:'archive',id:900009}]])test(`entry refuses dispatch for ${label}`,async()=>{
 const h=entryHarness(target);assert.equal(await h.run({entryRequest:true}),null);assert.equal(h.calls.length,0);assert.equal(h.states.length,0);assert.equal(h.bindings.enterEntryRequestRef.current,0);
});
test('resolved matching target retains exact request and response behavior',async()=>{
 const h=entryHarness({slug:'archive',id:900010}), controller=new AbortController();
 assert.deepEqual(await h.run({entryRequest:true,signal:controller.signal}),{fixture:true});
 assert.deepEqual(h.calls,[['/verses/enter/900010',{verseName:'archive'},{signal:controller.signal,timeout:20000}]]);
 assert.deepEqual(h.states.map(x=>x.phase),['entering','ready']);assert.deepEqual(h.payloads,[{fixture:true}]);
});
for(const known of [false,true])test(`retry invalidates target before scheduling attempt (known ID: ${known})`,()=>{
 const values=[], ref={current:{slug:'archive',id:900010}};
 const bindings={verseIdFromState:known?900010:null,resolvedEntryTargetRef:ref,resolveEntryRequestRef:{current:4},enterEntryRequestRef:{current:8},loadedVerseIdentityRef:{current:'archive:900010'},
  setResolvedVerseId:value=>values.push(value),setEntryState:()=>{},setEntryAttempt:change=>{assert.equal(ref.current,null);assert.equal(change(2),3);}};
 sourceFunction('verseNav.jsx','retryVerseEntry',bindings)();
 assert.deepEqual(values,known?[]:[null]);assert.equal(bindings.resolveEntryRequestRef.current,5);assert.equal(bindings.enterEntryRequestRef.current,9);assert.equal(bindings.loadedVerseIdentityRef.current,'');
});
