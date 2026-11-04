import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';

const phone = 'verses/aestheticPhone/AestheticPhoneMessages.jsx';
const id = '00000000-0000-4000-8000-000000000001';
function reader({ status = 500, mounted = true, loaded = true, kind = 'room' } = {}) {
  const state = { messages: ['private row'], thread: { title: 'private' }, error: '', calls: 0 };
  const set = key => value => { state[key] = typeof value === 'function' ? value(state[key]) : value; };
  const bindings = { requestInFlightRef: { current: false }, conversationKey: 'room', conversationKeyRef: { current: 'room' },
    requestSequenceRef: { current: 0 }, activeRequestRef: { current: null }, mountedRef: { current: mounted },
    hasLoadedMessagesRef: { current: loaded }, failureCountRef: { current: 0 }, MAX_RECORDED_POLL_FAILURES: 6,
    setMessages: set('messages'), setThreadMeta: set('thread'), setLoading: set('loading'), setLoadError: set('error'),
    setPollFailures: set('failures'), setPresenceStatus: set('presence'), setLightbox: set('lightbox'), setActiveSheet: set('sheet'),
    kind, threadId: 4, verseType: 'aesthetics', verseId: 998, channelKey: 'fixture', roomId: 2,
    axios: { get: async () => { state.calls++; throw Object.assign(Error('fixture'), { response: { status } }); } } };
  return { state, bindings, run: sourceFunction(phone, 'loadMessages', bindings) };
}
for (const kind of ['room','dm']) for (const status of [401,403,404,500]) {
  test(`${kind}: background ${status} ${status===500?'retains':'retires'} previous data`, async () => {
    const h=reader({kind,status}); await h.run();
    assert.equal(h.state.messages.length,status===500?1:0);
    assert.equal(Boolean(h.state.error),status!==500);
    if(status!==500)assert.equal(h.state.thread,null);
  });
}
test('unmounted read callback cannot start another HTTP request',async()=>{const h=reader({mounted:false});await h.run();assert.equal(h.state.calls,0);});
test('late denial after departure cannot clear the next conversation',async()=>{
 const h=reader();h.bindings.axios.get=async()=>{h.bindings.conversationKeyRef.current='next';throw Object.assign(Error('fixture'),{response:{status:403}});};
 await h.run();assert.deepEqual(h.state.messages,['private row']);assert.equal(h.state.error,'');
});
for (const surface of ['phone','legacy']) for (const receipt of ['ok','missing','false','wrong','reject','departed','unmounted']) {
 test(`${surface}: ${receipt} delete receipt preserves exact seed boundary`,async()=>{
  const state={seed:true,messages:[{id}],error:'',refresh:0};const set=key=>v=>{state[key]=typeof v==='function'?v(state[key]):v;};
  const active={current:'scope'};
  const b={messageMutationId:null,nativeSessionBoundary:{capture:()=>1,current:()=>true,account:()=>999},mountedRef:{current:receipt!=='unmounted'},
   activeSubmissionRef:active,activeSubmissionKey:'scope',submissionRef:active,submissionKey:'scope',runtime:{userId:999},kind:'room',
   messageMutationTarget:()=>({room_id:2}),mutationTarget:()=>({room_id:2}),
   setMessageMutationId:set('busy'),setMessageMutationError:set('error'),setMessages:set('messages'),setReplyTarget:set('reply'),setReplyTo:set('reply'),
   setDeleteMessageId:set('deleting'),setDeleteConfirmId:set('deleting'),setEditingMessageId:set('editing'),setEditDraft:set('edit'),editingMessageId:null,
   roomFailure:{removed:async()=>{state.seed=false;}},loadMessages:async()=>{state.refresh++;},
   axios:{delete:async()=>{if(receipt==='reject')throw Error('offline');if(receipt==='departed')active.current='next';return{data:receipt==='missing'?{}:{ok:true,deleted:receipt!=='false',messageId:receipt==='wrong'?'other':id}};}}};
  await sourceFunction(surface==='phone'?phone:'blocks/features/chatBlock.jsx',surface==='phone'?'removeMessage':'deleteMessage',b)(id);
  assert.equal(state.seed,receipt!=='ok');assert.equal(state.messages.length,receipt==='ok'?0:1);assert.equal(state.refresh,receipt==='ok'?1:0);
 });
}

for (const name of ['handleLeaveGroup','handleDeleteGroup','handleDeleteThread']) for(const phase of ['before','after','live']) {
 test(`${name} ${phase} departure cannot write or navigate another conversation`, async()=>{
 const mountedRef={current:phase!=='before'},activeSubmissionRef={current:'scope'},state={writes:0,back:0,refresh:0};
 const callback=sourceFunction(phone,name,{kind:'dm',threadId:2,verseType:'aesthetics',verseId:998,groupBusy:false,
 mountedRef,activeSubmissionRef,activeSubmissionKey:'scope',runtime:{userId:999},nativeSessionBoundary:{capture:()=>1,current:()=>true,account:()=>999},
 setGroupBusy(){},setGroupError(){},refreshThreads:()=>{state.refresh++;},onBack:()=>{state.back++;},
 axios:{post:async()=>{state.writes++;if(phase==='after')activeSubmissionRef.current='next';}}});
 await callback();assert.equal(state.writes,phase==='before'?0:1);assert.equal(state.back,phase==='live'?1:0);assert.equal(state.refresh,phase==='live'?1:0);
 });
}
