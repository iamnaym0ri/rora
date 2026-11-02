import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showcaseSaveOutcome, showcaseDefiniteFailure, showcaseWorkMatches, reconcileShowcaseSave, checkShowcaseMutation, showcaseFailureNotice } from '../src/blocks/features/showcase/showcaseOperations.js';

test('CS-1 typed refusals show safe exact copy instead of transport or provider detail', () => {
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    assert.equal(showcaseFailureNotice({ message: 'Transport detail', response: { status: 400, data: { code, error: 'Provider detail' } } }),
      code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used");
  }
});

test('owner rule 286: accepted saves use ordinary author display for every hold, without recipient authority claims', () => {
  assert.deepEqual(showcaseSaveOutcome({ review: { status: 'in_review' } }), { outcome: 'visible', notice: 'Work saved' });
  assert.deepEqual(showcaseSaveOutcome({ review: { status: 'unknown' } }), { outcome: 'visible', notice: 'Work saved' });
  assert.equal(showcaseSaveOutcome({}).outcome, 'visible');
});
test('definite refusals allow a new request; mismatch, expiry and ambiguity preserve the original', () => {
  for (const code of ['SHOWCASE_IDEMPOTENCY_MISMATCH', 'SHOWCASE_CREATE_COMMITTED_UNAVAILABLE', 'SHOWCASE_CREATE_KEY_EXPIRED']) {
    assert.equal(showcaseDefiniteFailure({ response: { status: 409, data: { code } } }), false);
  }
  for (const status of [400, 403, 413, 415, 422]) assert.equal(showcaseDefiniteFailure({ response: { status } }), true);
  for (const status of [0, 500, 503]) assert.equal(showcaseDefiniteFailure({ response: { status } }), false);
});
test('create recovery reads, never republishes or infers a receipt from a title', async () => {
  let reads = 0;
  const result = await reconcileShowcaseSave({ checkWorks: async () => { reads++; return { works: [{ title: 'Same title' }] }; }, createWork: () => assert.fail('resend') }, { kind: 'create', request: { showcase: { title: 'Same title' } } });
  assert.equal(reads, 1); assert.equal(result.confirmed, false);
});
test('edit recovery matches canonical id, every field, visibility and resource identities', async () => {
  const request = { workId: '1', visibility: 'members', showcase: { title: 'Changed', coverResourceId: '42', resourceIds: ['9', '7'] } };
  const work = { id: '1', visibility: 'members', title: 'Changed', coverResourceId: '42', resourceIds: ['7', '9'] };
  assert.equal(showcaseWorkMatches(work, request), true);
  for (const patch of [{ id: '2' }, { visibility: 'public' }, { title: 'Old' }, { coverResourceId: '43' }, { resourceIds: ['7'] }]) assert.equal(showcaseWorkMatches({ ...work, ...patch }, request), false);
  const result = await reconcileShowcaseSave({ readWork: async () => work }, { kind: 'edit', request });
  assert.equal(result.confirmed, true); assert.equal(result.result.review.status, 'unknown');
});
test('feature and delete recover by resource state; denied reads do not claim deletion', async () => {
  assert.equal((await checkShowcaseMutation(async () => ({ featured: true }), { kind: 'feature', workId: '1', request: { featured: true } })).confirmed, true);
  assert.equal((await checkShowcaseMutation(async () => ({ featured: false }), { kind: 'feature', request: { featured: true } })).confirmed, false);
  const readError = status => async () => { throw { response: { status } }; };
  assert.equal((await checkShowcaseMutation(readError(404), { kind: 'delete' })).confirmed, true);
  for (const status of [403, 503]) await assert.rejects(checkShowcaseMutation(readError(status), { kind: 'delete' }));
});


test('local outcome ownership is opt-in and cannot suppress Main notices', async () => {
  const { ownsShowcaseOutcome } = await import('../src/platform/verseRequestOutcome.js');
  for (const path of ['/verses/13/showcase/works', '/verses/13/showcase/works/7/feature', '/verses/13/admin/config', '/verses/showcase/public/atelier/wall']) {
    assert.equal(ownsShowcaseOutcome({}, path), false);
    assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true }, path), true);
  }
  for (const path of ['/rora/main/content/create', '/rora/main/actions/main_post/7', '/verses/13/reader/works', '/verses/13/showcase/works/7/discussion']) assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true }, path), false);
});

test('registered Showcase V2 launches only for its exact server descriptor; V1 stays the default', async () => {
  const authority = await import('../src/main/utils/channelHubDesignAuthority.js');
  const { makeShowcaseContractV2Snapshot } = await import('../src/designStudio/core/recipes/showcase/showcaseShapeContractV2.mjs');
  const binding = authority.SHOWCASE_DESIGN_STUDIO_BINDING_V2;
  assert.equal(binding.contractHash, makeShowcaseContractV2Snapshot().identity.contractHash);
  const descriptor = { status: 'available', owner: 'design_studio', intent: { type: 'OPEN_DESIGN_STUDIO', verseId: 13 }, binding };
  assert.equal(authority.isExactDesignStudioDescriptor(descriptor, 13), true);
  assert.equal(authority.isExactDesignStudioDescriptor(descriptor, 14), false);
  assert.equal(authority.isExactDesignStudioDescriptor({ ...descriptor, binding: { ...binding, contractHash: 'sha256:wrong' } }, 13), false);
  assert.equal(authority.designStudioBindingForRecipe('showcase_wall'), authority.SHOWCASE_DESIGN_STUDIO_BINDING);
});

const receiptKey = '11111111-1111-4111-8111-111111111111';
test('create receipt resolves only its canonical native work and marks review unknown', async () => {
  const reads = [];
  const result = await reconcileShowcaseSave({
    readCreateReceipt: async key => { reads.push(key); return { state:'committed',committed:true,operationId:key,result:{id:'82',caption:'Main projection must not render'} }; },
    readWork: async id => { reads.push(id); return {id,title:'Native work'}; },
    checkWorks: () => assert.fail('unneeded list'), createWork: () => assert.fail('resend'),
  }, {kind:'create',request:{idempotencyKey:receiptKey}});
  assert.deepEqual(reads,[receiptKey,'82']); assert.equal(result.result.work.title,'Native work');
  assert.equal(result.result.review.status,'unknown'); assert.equal(result.confirmed,true);
});
test('absent, malformed, foreign-key receipts and denied native work never authorize replay', async () => {
  for (const receipt of [null,{}, {state:'committed',committed:true,operationId:'wrong',result:{id:'82'}}]) {
    let lists=0;
    const result=await reconcileShowcaseSave({readCreateReceipt:async()=>receipt,readWork:()=>assert.fail('untrusted id'),checkWorks:async()=>{lists++;},createWork:()=>assert.fail('resend')}, {kind:'create',request:{idempotencyKey:receiptKey}});
    assert.equal(result.confirmed,false);assert.equal(lists,1);
  }
  for (const status of [403,404,410,503]) await assert.rejects(reconcileShowcaseSave({
    readCreateReceipt:async()=>({state:'committed',committed:true,operationId:receiptKey,result:{id:'82'}}),
    readWork:async()=>{throw {response:{status}};},createWork:()=>assert.fail('resend'),
  },{kind:'create',request:{idempotencyKey:receiptKey}}));
});
test('receipt-local errors require a separate explicit caller flag; Main defaults never change', async () => {
  const {ownsShowcaseOutcome}=await import('../src/platform/verseRequestOutcome.js');
  const path=`/rora/main/actions/main_post/${receiptKey}`;
  assert.equal(ownsShowcaseOutcome({},path),false);
  assert.equal(ownsShowcaseOutcome({roraLocalShowcaseOutcome:true},path),false);
  assert.equal(ownsShowcaseOutcome({roraLocalShowcaseReceipt:true},path),true);
  assert.equal(ownsShowcaseOutcome({roraLocalShowcaseReceipt:true},'/rora/main/content/create'),false);
});

test('Showcase upload status owns only an explicitly opted-in exact GET path', async () => {
  const { ownsShowcaseOutcome } = await import('../src/platform/verseRequestOutcome.js');
  const path = '/verses/999/showcase/media/uploads/fixture-upload';
  assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true, method: 'get' }, path), true);
  for (const config of [{}, { roraLocalShowcaseOutcome: true, method: 'post' }, { roraLocalShowcaseReceipt: true }]) {
    assert.equal(ownsShowcaseOutcome(config, path), false);
  }
  for (const other of [path + '/anything', '/rora/main/content/create', '/verses/999/showcase/media/uploads/short']) {
    assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true, method: 'get' }, other), false);
  }
});

test('legacy Verse image outcomes require opt-in and an exact read/upload path', async () => {
  const {ownsVerseDesignOutcome}=await import('../src/platform/verseRequestOutcome.js');
  for(const method of ['get','post']) {
    assert.equal(ownsVerseDesignOutcome({method},'/verses/13/design/visuals'),false);
    assert.equal(ownsVerseDesignOutcome({method,roraLocalVerseDesign:true},'/verses/13/design/visuals'),true);
  }
  for(const path of ['/rora/main/profile','/verses/13/admin/config','/verses/13/design/visuals/other'])assert.equal(ownsVerseDesignOutcome({roraLocalVerseDesign:true},path),false);
  assert.equal(ownsVerseDesignOutcome({method:'delete',roraLocalVerseDesign:true},'/verses/13/design/visuals'),false);
});


test('create replay needs a typed absent receipt, fresh exact capability and live durable owner', async () => {
  const request = { idempotencyKey: receiptKey, visibility: 'public', showcase: { title: 'Immutable', coverResourceId: 'image-42' } };
  for (const signal of [undefined, false, 'true', true, 'failed']) {
    const calls = [];
    const result = await reconcileShowcaseSave({
      readCreateReceipt: async () => { calls.push('status'); return null; },
      readRuntime: async options => { assert.deepEqual(options, { fresh: true }); calls.push('fresh'); if (signal === 'failed') throw Error('offline'); return { operations: { keyedCreateReplay: signal } }; },
      mayReplay: async () => { calls.push('owner'); return true; },
      createWork: async value => { assert.strictEqual(value, request); calls.push('same request'); return {work:{id:'82'},review:{status:'in_review'}}; },
      checkWorks: async () => calls.push('read only'),
    }, { kind: 'create', request });
    assert.equal(result.confirmed, signal === true);
    assert.deepEqual(calls, signal === true ? ['status','fresh','owner','same request'] : ['status','fresh','read only']);
  }
  for (const receipt of [{}, undefined, { state:'committed',committed:true,operationId:'foreign',result:{id:'82'} }]) {
    await reconcileShowcaseSave({readCreateReceipt:async()=>receipt,readRuntime:()=>assert.fail('no valid absence'),checkWorks:async()=>{},mayReplay:async()=>true,createWork:()=>assert.fail('send')},{kind:'create',request});
  }
  await reconcileShowcaseSave({readCreateReceipt:async()=>null,readRuntime:async()=>({operations:{keyedCreateReplay:true}}),mayReplay:async()=>false,checkWorks:async()=>{},createWork:()=>assert.fail('changed owner or closed editor')},{kind:'create',request});
});

test('each ambiguous create replay rechecks the backend; rollback or failed read cannot resend', async () => {
  let reads=0,sends=0;
  const actions={readCreateReceipt:async()=>null,readRuntime:async()=>({operations:{keyedCreateReplay:++reads===1}}),mayReplay:async()=>true,
    createWork:async()=>{sends++;throw Error('response lost');},checkWorks:async()=>{}};
  const attempt={kind:'create',request:{idempotencyKey:receiptKey,showcase:{title:'Unchanged'}}};
  await assert.rejects(reconcileShowcaseSave(actions,attempt));
  assert.equal((await reconcileShowcaseSave(actions,attempt)).confirmed,false);
  assert.equal(reads,2);assert.equal(sends,1);
});
