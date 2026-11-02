import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { readFileSync } from 'node:fs';
const source = path => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
import { createReaderWork } from '../../src/blocks/features/reader/readerCreateRequest.js';
import { readerFileFailure, saveReaderEditWithFile } from '../../src/blocks/features/reader/readerWorkFileStage.js';
import { createResponseOutcome, editResponseOutcome } from '../../src/main/contracts/editOutcome.js';

function harness({ state = 'staged', mode = 'create', failure = null } = {}) {
  const file = new File(['benign'], 'notes.txt', { type: 'text/plain' });
  const stage = { operationId: 'fixture-id', state, review: 'pending', file: { resourceId: 'resource-1' }, ...(state === 'consumed' ? { workId: '55' } : {}) };
  const draft = { title: 'Fixture', body: 'Original prose', resourceIds: ['existing'], workFile: file, workFileStage: stage };
  let latest = draft, closed = false; const calls = [], errors = [], writes = [], notices = [], keys = new Map();
  const env = {
    compose: { mode, work: { id: '55', updatedAt: 'fixture-version' } }, draft, pending: {}, online: true,
    inFlight: { current: new Set() }, setPending: () => {}, setDraftError: value => errors.push(value),
    setDraft: value => { latest = typeof value === 'function' ? value(latest) : value; },
    fileGuard: () => {}, fileStages: { prepare: async () => { calls.push('prepare'); return stage; } },
    draftCache: { set: (_id, value) => { writes.push(value); return true; }, delete: () => {} }, draftBaseline: '',
    recoveryStore: { flush: async () => true }, resourceClient: { uploadResource: async () => { calls.push('old-upload'); return { resource: { id: 'old' } }; } },
    verseId: 99, verseType: 'anime', generateIdempotencyKey: () => 'immutable-key',
    slugifyTopic: value => value, createReaderWork, readerFileFailure, readerCreateFailure: () => null,
    createResponseOutcome, editResponseOutcome,
    fetchWork: async id => { calls.push(`read:${id}`); return { id }; }, normalizeWork: x => x,
    setWorks: () => {}, setResources: () => {}, setLoaded: () => {}, replaceWork: () => {}, mergeReaderPages: (_a, b) => b,
    setCompose: value => { if (!value) closed = true; }, setDraftBaseline: () => {},
    completeToContent: () => calls.push('complete-to-content'),
    setActiveWork: () => calls.push('selected-work'), applyUrl: () => {}, nav: { topic: 'all' }, raiseNotice: value => notices.push(value),
    mounted: { current: true }, mutationKeys: { current: keys }, draftFingerprint: () => 'same',
    unusableFileError: () => false, unusableFileMessage: () => 'refused', errorMessage: (_e, fallback) => fallback,
    resourceVisibilityForWork: () => 'owner_only', resourceTypeForWorkFile: () => 'file', resourceErrorInfo: () => ({}),
    saveReaderEditWithFile: options => saveReaderEditWithFile({ ...options, wait: async () => {} }),
    axios: { post: async (url, body) => { calls.push({ url, body }); if (failure) throw failure; return { data: { postId: '55' } }; },
      patch: async (url, body) => { calls.push({ url, body }); return { data: { work: { id: '55' } } }; } },
  };
  return { ...env, calls, errors, writes, notices, latest: () => latest, closed: () => closed,
    save: sourceFunction('blocks/features/reader/useReaderRuntime.js', 'saveDraft', env) };
}
test('actual Reader create publishes a pending private stage immediately without upload-at-Publish', async () => {
  const h = harness(); await h.save();
  assert.equal(h.calls.includes('old-upload'), false);
  const call = h.calls.find(c => c.url); assert.ok(call);
  assert.deepEqual([...call.body.keys()], ['meta']);
  const meta = JSON.parse(call.body.get('meta')); assert.deepEqual(meta.reader.resourceIds, ['existing', 'resource-1']);
  assert.equal(meta.contentFamily, 'text_only'); assert.equal(meta.media, undefined);
  assert.equal(meta.reader.stageClaims, undefined); assert.equal(h.closed(), true);
  assert.equal(h.writes[0].draft.publishAttempt.meta.idempotencyKey, 'immutable-key');
});

test('awaiting_attached_file completes as a normal published work, without a review step', async () => {
  const h = harness();
  h.axios.post = async () => ({ data: { postId: '55', review: { status: 'in_review', reason: 'awaiting_attached_file' } } });
  await h.save();
  assert.equal(h.closed(), true); assert.deepEqual(h.notices, ['Work published.']);
  assert.ok(h.calls.includes('read:55'));
  assert.equal(h.writes.at(-1).draft.publishAttempt.outcome.outcome, 'visible');
});

test('rollback at Publish keeps the file, prose and operation; no generic upload or publication', async () => {
  for (const status of [404, 503]) {
    const h = harness();
    h.fileStages.prepare = async () => { throw Object.assign(Error('internal stage fence'), { response: { status } }); };
    await h.save();
    assert.equal(h.closed(), false); assert.equal(h.latest().workFile, h.draft.workFile);
    assert.equal(h.latest().workFileStage.operationId, 'fixture-id'); assert.equal(h.latest().body, 'Original prose');
    assert.equal(h.latest().publishAttempt, undefined); assert.deepEqual(h.calls, []);
    assert.equal(h.errors.at(-1), 'The file could not be saved. Your draft is kept. Try again.');
  }
});

test('740 pick-time failure offers recovery without scan state; selected file and draft stay intact', () => {
  const file = new File(['benign'], 'notes.txt');
  const original = { workFile: file, workFileStage: { operationId: 'op' }, body: 'draft' };
  let latest = original;
  const mark = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'markFileError', {
    draftRef: { current: original }, readerFileFailure, setDraft: update => { latest = update(latest); },
  });
  for (const error of [Error('network'), { response: { status: 404 } }, { response: { status: 503 } }]) {
    mark(error, 'op');
    assert.equal(latest.workFile, file); assert.equal(latest.workFileStage, original.workFileStage);
    assert.equal(latest.body, 'draft'); assert.equal(latest.workFileError, 'The file upload is not confirmed. Retry Publish or remove the file.'); assert.equal(latest.workFileRefusal, null);
  }
  mark({ response: { status: 409, data: { code: 'READER_WORK_FILE_REFUSED' } } }, 'op');
  assert.equal(latest.workFileRefusal, 'READER_WORK_FILE_REFUSED'); assert.match(latest.workFileError, /can't be used/);
  const refused = latest;
  mark(Error('stale selection'), 'other'); assert.equal(latest, refused);
});
test('actual Reader recovery follows consumed workId without create or deletion', async () => {
  const h = harness({ state: 'consumed' }); await h.save();
  assert.deepEqual(h.calls, ['prepare', 'read:55', 'complete-to-content', 'selected-work']); assert.equal(h.closed(), true);
});
test('known publication receipt reads the work before any file status, even after later file removal', async () => {
  const h = harness();
  h.draft.publishAttempt = { postId: '55', meta: { reader: { title: 'Fixture' } }, outcome: { outcome: 'saved' } };
  await h.save();
  assert.deepEqual(h.calls, ['read:55', 'complete-to-content', 'selected-work']); assert.equal(h.closed(), true);
});
test('actual edit references the stage, keeps expected version and idempotency key', async () => {
  const h = harness({ mode: 'edit' }); await h.save();
  const call = h.calls.find(c => c.url); assert.deepEqual(call.body.changes.reader.resourceIds, ['existing', 'resource-1']);
  assert.equal(call.body.expectedUpdatedAt, 'fixture-version'); assert.equal(call.body.idempotencyKey, 'immutable-key');
  assert.equal(h.closed(), true); assert.equal(h.calls.includes('old-upload'), false);
});
test('actual edit pending handler waits for status, reuses identical version/key/payload and closes normally', async () => {
  const h = harness({ mode: 'edit' }), requests = []; let reads = 0;
  h.fileStages.inspect = async () => { reads++; return { state: 'staged', review: 'clear' }; };
  h.fileStages.usable = row => row;
  h.axios.patch = async (_url, body) => {
    requests.push(structuredClone(body));
    if (requests.length === 1) throw { response: { status: 409, data: { code: 'READER_WORK_FILE_PENDING' } } };
    return { data: { work: { id: '55' } } };
  };
  await h.save(); assert.equal(requests.length, 2); assert.equal(reads, 1);
  assert.deepEqual(requests[1], requests[0]); assert.equal(h.closed(), true);
});
test('typed create refusal frees editing, retains prose and marks only the file', async () => {
  const h = harness({ failure: { response: { status: 409, data: { code: 'READER_WORK_FILE_REFUSED' } } } }); await h.save();
  assert.equal(h.closed(), false); assert.equal(h.latest().body, 'Original prose');
  assert.equal(h.latest().publishAttempt, null); assert.equal(h.latest().workFileRefusal, 'READER_WORK_FILE_REFUSED');
  assert.deepEqual(h.latest().resourceIds, ['existing']);
});
test('lost create retains the exact publication request and file identity', async () => {
  const h = harness({ failure: Error('lost') }); await h.save();
  assert.equal(h.closed(), false); assert.equal(h.latest().publishAttempt.meta.idempotencyKey, 'immutable-key');
  assert.equal(h.latest().workFileStage.operationId, 'fixture-id');
});
test('Reader source starts stages on pick and exposes no review notice', () => {
  const runtime = source('blocks/features/reader/useReaderRuntime.js');
  assert.match(runtime, /fileStages\.prepare\(current\.workFileStage, current\.workFile\)/);
  const composer = source('blocks/features/reader/ReaderComposer.jsx');
  assert.doesNotMatch(composer, /review.*pending|in review|Checking file|Scanning/);
  assert.match(composer, /busy \? "Saving…"/);
  assert.match(source('blocks/features/reader/ReaderView.jsx'), /resource\?\.unavailable !== true/);
});

test('replacing/removing uses status-aware discard; consumed or failed removal keeps the original draft', async () => {
  for (const outcome of ['discarded', 'consumed', 'failure']) {
    const old = { workFile: new File(['old'], 'old.txt'), workFileStage: { operationId: 'old-id' } };
    let latest = old; const errors = [], calls = [];
    const update = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'updateDraft', {
      inFlight: { current: new Set() }, draftRef: { current: old }, setPending: () => {},
      fileGuard: () => {}, setDraft: v => { latest = v; }, setDraftError: text => errors.push(text),
      fileStages: { discard: async stage => { calls.push(stage.operationId); if (outcome === 'failure') throw Error('unconfirmed'); return { state: outcome }; } },
    });
    await update({ ...old, workFile: null, workFileStage: null });
    assert.deepEqual(calls, ['old-id']);
    if (outcome === 'discarded') assert.equal(latest.workFileStage, null);
    else { assert.equal(latest, old); assert.equal(errors.length, 1); }
  }
});
