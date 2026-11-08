import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapJournal, handlePushTap, readTapPayload, TAP_STORAGE_KEY, clearTapReplay } from './pushTap.js';
const tag='a'.repeat(32), payload={data:{v:1,e:'501',a:tag}};
// What Capacitor hands the tap listener on iOS: the whole APNs payload, with Rora's fields under `r`.
const apnsPayload={data:{aps:{alert:{title:'t',body:'b'},'thread-id':'rora.directMessages',sound:'default'},r:{v:'1',e:'1712',a:tag,c:'directMessages'}}};
function fixture() {
  let raw=null, clock=1_000_000, count=0;
  const storage={getItem:()=>raw,setItem:(_key,value)=>{raw=value;},removeItem:()=>{raw=null;}};
  const journal=()=>createTapJournal({storage:()=>storage,now:()=>clock});
  const deps={attachmentTag:()=>tag,refreshUser:async()=>({id:1}),resolveTap:async()=>({destination:'/app'}),navigate:async()=>{count++;return true;}};
  return {storage,journal,deps,count:()=>count,advance:ms=>{clock+=ms;},raw:()=>raw};
}
test('duplicate before and after reload; a later intentional action works after expiry', async()=>{
  clearTapReplay(); const f=fixture();
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal()}),'navigated');
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal()}),'duplicate');
  assert.equal(f.count(),1);
  f.advance(301_000);
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal()}),'navigated');
  assert.equal(f.count(),2);
  assert.ok(!f.raw().includes('/app'));
});
test('only a tap in this document resumes automatically; cold reload preserves recovery without navigation', async()=>{
  const f=fixture(), store=f.journal();
  assert.equal(await handlePushTap(payload,{...f.deps,journal:store,refreshUser:async()=>null}),'pending');
  assert.equal(store.pending(tag).length,1);
  const saved=f.raw();
  assert.equal(f.journal().pending(tag).length,0);
  assert.equal(f.raw(),saved);
  assert.equal(f.count(),0);
  store.set({eventRef:'501',tag},'processing');
  assert.equal(f.journal().get({eventRef:'501',tag}).s,'retryable');
  // An intentional new OS tap still reauthenticates and resolves the same event.
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal()}),'navigated');
  assert.equal(f.count(),1);
  f.advance(25*3600_000); assert.equal(f.journal().pending(tag).length,0);
});
test('overlapping callbacks coalesce; reset during auth cannot dispatch or recreate old state', async()=>{
  clearTapReplay(); const f=fixture(); let release;
  const store=f.journal(), deps={...f.deps,journal:store,refreshUser:()=>new Promise(resolve=>{release=resolve;})};
  const one=handlePushTap(payload,deps);
  assert.equal(await handlePushTap(payload,deps),'duplicate');
  clearTapReplay(); store.clear(); release({id:2});
  assert.equal(await one,'ignored_other_account'); assert.equal(f.count(),0); assert.equal(f.journal().pending().length,0);
});
test('failed dispatch stays retryable; quota/corrupt/unknown storage never grants a destination',async()=>{
  const f=fixture();
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal(),navigate:async()=>false}),'retry');
  f.storage.setItem(TAP_STORAGE_KEY,'{broken'); assert.equal(f.journal().pending().length,0);
  f.storage.setItem(TAP_STORAGE_KEY,JSON.stringify({v:999,rows:[]}));
  await handlePushTap(payload,{...f.deps,journal:f.journal()}); assert.equal(JSON.parse(f.raw()).v,999);
  const broken=createTapJournal({storage:()=>({getItem(){throw Error('denied');},setItem(){throw Error('quota');}})});
  assert.equal(await handlePushTap(payload,{...f.deps,journal:broken}),'navigated');
});
test('account B cannot consume account A binding; every resumed route needs current server authority',async()=>{
  const f=fixture(); let resolves=0;
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal(),attachmentTag:()=> 'b'.repeat(32),resolveTap:async()=>{resolves++;}}),'ignored_other_account');
  assert.equal(resolves,0);
  assert.equal(await handlePushTap(payload,{...f.deps,journal:f.journal(),resolveTap:async()=>{throw {response:{status:404}};}}),'unavailable');
  assert.equal(f.count(),0);
});
test('an iOS tap carries the fields under r and navigates exactly like the flat FCM shape', async()=>{
  clearTapReplay(); const f=fixture();
  assert.deepEqual(readTapPayload(apnsPayload.data),{ok:true,eventRef:'1712',tag});
  assert.deepEqual(readTapPayload(payload.data),{ok:true,eventRef:'501',tag});
  for (const r of ['{"v":"1"}',['1'],null]) assert.equal(readTapPayload({...apnsPayload.data,r}).ok,false,JSON.stringify(r));
  assert.equal(readTapPayload({aps:{},r:{v:'2',e:'1',a:tag}}).ok,true);
  assert.equal(readTapPayload({aps:{},r:{v:'3',e:'1',a:tag}}).reason,'unsupported_version');
  assert.equal(await handlePushTap(apnsPayload,{...f.deps,journal:f.journal()}),'navigated');
  assert.equal(await handlePushTap(apnsPayload,{...f.deps,journal:f.journal()}),'duplicate');
  assert.equal(f.count(),1);
});
