import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableActions } from './reliableActions.js';
const refusal = (code, status = 400, extra = {}) => Object.assign(Error('transport detail'), { response: { status, data: { code, error: 'provider detail', ...extra } } });
const missing = () => refusal('operation_not_found', 404);
function fixture() {
  const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) };
  const store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); boundary.reset(999);
  let posts = 0, reads = 0, failure;
  const http = { post: async () => { posts++; throw failure; }, get: async () => { reads++; throw missing(); } };
  const options = { store, boundary, http, uuid: () => 'fixture-operation' };
  const action = createReliableActions(options);
  const input = { kind: 'main_post', endpoint: '/rora/main/content/create', snapshot: { fields: [['caption','[sweep-test] kept']], files: [{name:'benign.png',digest:'fixture'}] } };
  return { action, options, input, boundary, setFailure: value => { failure=value; }, counts: () => ({posts,reads}), restart: () => createReliableActions({...options,store:createRecoveryStore({storage})}) };
}
test('exact first-upload refusals retain safe durable copy and cannot replay after restart', async () => {
  for (const code of ['file_too_large_to_check','unsupported_media_type','invalid_media_bytes']) {
    const f=fixture(); f.setFailure(refusal(code));
    await assert.rejects(f.action.run(999,'composer',f.input));
    const row=f.action.get(999,'composer');
    assert.equal(row.fileRefusal,code); assert.equal(row.state,'failed');
    assert.equal(row.message,code==='file_too_large_to_check'?'This file is too large to check.':"this file can't be used");
    assert.deepEqual(row.snapshot,f.input.snapshot);
    const restarted=f.restart();
    await assert.rejects(restarted.run(999,'composer'),{code:'file_refused'});
    await assert.rejects(restarted.run(999,'composer',{checkOnly:true}),{code:'file_refused'});
    assert.deepEqual(f.counts(),{posts:1,reads:0});
    assert.equal(restarted.clear(999,'composer'),true);
  }
});
test('later typed refusal cannot retire an earlier uncertain send without server definite receipt', async () => {
  const f=fixture(); f.setFailure(Error('lost'));
  await assert.rejects(f.action.run(999,'composer',f.input));
  f.setFailure(refusal('file_too_large_to_check'));
  await assert.rejects(f.action.run(999,'composer'));
  assert.equal(f.action.get(999,'composer').state,'unknown');
  assert.equal(Boolean(f.action.get(999,'composer').fileRefusal),false);
  assert.equal(f.action.clear(999,'composer'),false);
  f.setFailure(refusal('file_too_large_to_check',400,{definite:true,operation:{state:'not_committed'}}));
  await assert.rejects(f.action.run(999,'composer'));
  assert.equal(f.action.get(999,'composer').fileRefusal,'file_too_large_to_check');
});
test('lookalike status, proxy reason, and receipt reads do not acquire a file-refusal marker', async () => {
  for (const error of [refusal('file_too_large_to_check',503),refusal('file_too_large_to_check',400,{reason:'request_body_too_large'}),refusal('other',400)]) {
    const f=fixture();f.setFailure(error);await assert.rejects(f.action.run(999,'composer',f.input));
    assert.equal(Boolean(f.action.get(999,'composer').fileRefusal),false);
  }
  const f=fixture();f.setFailure(Error('lost'));await assert.rejects(f.action.run(999,'composer',f.input));
  f.options.http.get=async()=>{throw refusal('file_too_large_to_check');};
  await assert.rejects(f.action.run(999,'composer',{checkOnly:true}));
  assert.equal(f.action.get(999,'composer').state,'unknown');assert.equal(Boolean(f.action.get(999,'composer').fileRefusal),false);
});
test('late refusal after account retirement never changes another account journal', async () => {
  const f=fixture();let reject;f.options.http.post=()=>new Promise((_,r)=>{reject=r;});
  const sending=f.action.run(999,'composer',f.input);
  while(!reject) await new Promise(resolve=>setImmediate(resolve));
  f.boundary.reset(998);reject(refusal('file_too_large_to_check'));await assert.rejects(sending);
  assert.equal(f.action.get(998,'composer'),null);assert.equal(Boolean(f.action.get(999,'composer').fileRefusal),false);
});
