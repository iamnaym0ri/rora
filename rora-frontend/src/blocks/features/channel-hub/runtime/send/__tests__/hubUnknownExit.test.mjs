import test from 'node:test';
import assert from 'node:assert/strict';
import { createReliableSendController } from '../reliableSendController.js';
import { recoverFailedChannel, channelRetryKey } from '../channelAdmissionRetry.js';
import { createComposingHubAttachments } from '../../../../../../main/messages/lib/composingHubAttachments.js';
import { createRecoveryStore } from '../../../../../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../../../../../platform/sessionBoundary.js';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const target = { verseId: 99, roomId: 88, channelId: 77 }, account = 999;
const scope = { accountId: account, ...target };
const file = () => new File(['benign shapes'], 'shape.png', { type: 'image/png' });
const lost = () => Object.assign(Error('lost reply'), { category: 'network_ambiguous', retryable: true, ambiguous: true });
function harness() {
  let raw, durable = true, fail = true, status = 'unknown', serial = 100, active = true;
  const calls = [], files = [file()];
  const store = createRecoveryStore({ storage: { getItem: () => raw, setItem: (_, value) => { raw = value; }, flush: async () => durable } });
  const boundary = createSessionBoundary(); boundary.reset(account);
  const receipt = action => ({ version: 1, actionKey: action.actionKey, target, messageId: id(50), status: 'created',
    replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z' });
  const transport = {
    async stageAttachment(input) { calls.push({ stage: input }); return { version: 1, actionKey: input.actionKey, stageId: id(++serial), target,
      ordinal: input.ordinal, status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false,
      attachment: { name: input.file.name, mimeType: input.file.type, sizeBytes: input.file.size, mediaClass: 'image' } }; },
    async send(action) { calls.push({ send: action }); if (fail) throw lost(); return receipt(action); },
    async readReceipt(action) { calls.push({ read: action }); return { state: status, ...(status === 'committed' ? { receipt: receipt(action) } : {}) }; },
  };
  const adapter = prefix => ({ load: key => store.get(account, prefix + key), save: (key, value) => store.put(account, prefix + key, value, 'action'),
    flush: () => store.flush(), remove: key => store.remove(account, prefix + key), removeAndFlush: key => store.removeAndFlush(account, prefix + key) });
  const factory = () => createComposingHubAttachments({ store, boundary, transport, uuid: () => id(++serial) });
  const nativeFactory = () => {
    const c = createReliableSendController({ transport, actionStore: adapter('action:'), stageStore: adapter('stage:'), uuidGenerator: () => id(++serial) });
    c.bindScope(scope, { canWrite: true }); return c;
  };
  const sourceId = id(1), nativeTarget = { verseType: 'channel_hub', ...target };
  const http = {
    async get() { return { data: { routing: { room_id: target.roomId, channel_id: target.channelId }, messages: [{ id: sourceId,
      sender_subaccount_id: 998, room_id: target.roomId, channel_id: target.channelId, content: 'saved text',
      attachments: [{ name: files[0].name, mimeType: files[0].type, sizeBytes: files[0].size }],
      _moderation: { viewerVisibility: 'own_content', admission: { state: 'failed' } } }] } }; },
    async delete() { calls.push({ delete: sourceId }); return { data: { ok: true, deleted: true, messageId: sourceId } }; },
  };
  const restore = async draft => store.put(account, 'fixture-restored-draft', draft) && await store.flush();
  const replace = options => recoverFailedChannel({ http, transport, store, account, target: nativeTarget, sourceId, self: 998,
    owned: () => active, current: () => active, chooseFiles: async () => files, restoreDraft: restore, uuid: () => id(++serial), ...options });
  return { calls, files, store, boundary, transport, factory, nativeFactory, replace, restore,
    replacementKey: channelRetryKey(nativeTarget, sourceId),
    fail: value => { fail = value; }, status: value => { status = value; }, durable: value => { durable = value; }, active: value => { active = value; } };
}
const sends = h => h.calls.filter(c => c.send).map(c => c.send);
const stages = h => h.calls.filter(c => c.stage).map(c => c.stage);

test('Look Into stage refusal can be dismissed without touching the current draft', async () => {
  const h = harness(), c = h.factory(), originalStage = h.transport.stageAttachment;
  h.transport.stageAttachment = async () => { throw Object.assign(Error('fixture refusal'), { category: 'file_too_large_to_check' }); };
  await assert.rejects(c.select(account, 'fixture', target, h.files));
  const oldKey = c.saved(account, 'fixture', target).id;
  assert.equal(await c.dismissTerminal(account, 'fixture', target, async () => { assert.fail('no sent text to restore'); }), true);
  assert.equal(sends(h).length, 0); h.transport.stageAttachment = originalStage; h.fail(false);
  await c.send(account, 'fixture', target, { files: h.files, text: 'current draft' });
  assert.notEqual(sends(h)[0].actionKey, oldKey);
});

test('actual held submissions and in-flight sends cannot be terminal-dismissed', async () => {
  const h = harness(), c = h.nativeFactory(), media = h.factory();
  h.transport.send = async () => ({ held: { heldId: id(70), state: 'held', committed: null, text: 'saved text' } });
  c.setDraftText('saved text'); await c.send();
  await media.send(account, 'fixture', target, { files: h.files, text: 'saved text' }); await h.replace();
  assert.equal(c.getViewModel().phase, 'review_pending');
  assert.equal(await c.dismissTerminal(), false);
  assert.equal(await media.dismissTerminal(account, 'fixture', target, h.restore), false);
  assert.equal(await h.replace({ mode: 'dismiss' }), false);
  assert.ok(h.store.get(account, h.replacementKey).review);

  const pending = harness(), native = pending.nativeFactory(), service = pending.factory();
  let release, entered; const started = new Promise(resolve => { entered = resolve; });
  pending.transport.send = async () => { entered(); await new Promise(resolve => { release = resolve; }); throw lost(); };
  const sending = service.send(account, 'fixture', target, { files: pending.files, text: 'saved text' });
  await started;
  await assert.rejects(service.dismissTerminal(account, 'fixture', target, pending.restore));
  release(); await assert.rejects(sending);
  let releaseNative, enteredNative; const nativeStarted = new Promise(resolve => { enteredNative = resolve; });
  pending.transport.send = async () => { enteredNative(); await new Promise(resolve => { releaseNative = resolve; }); throw lost(); };
  native.setDraftText('saved text'); const nativeSend = native.send(); await nativeStarted;
  assert.equal(await native.dismissTerminal(), false); releaseNative(); await nativeSend;
});

for (const state of ['committed_unavailable', 'cancelled', 'refused', 'content_refused', 'refusal']) {
  test(`native terminal ${state}: explicit local Dismiss, then a fresh key and re-staged attachments`, async () => {
    const h = harness(), send = h.transport.send; let c = h.nativeFactory();
    if (['content_refused', 'refusal'].includes(state)) h.transport.send = async action => {
      h.calls.push({ send: action }); throw Object.assign(Error('fixture refusal'), { category: state === 'refusal' ? 'unsupported_media_type' : state, retryable: false, ambiguous: false });
    };
    c.setDraftText('saved text'); await c.selectAttachments(h.files); await c.send();
    if (!['content_refused', 'refusal'].includes(state)) {
      h.status(state);
      h.transport.readReview = async () => ({ heldId: id(70), state, committed: false, text: 'saved text' });
      await c.retry();
    }
    c = h.nativeFactory(); // Terminal decisions remain dismissible after reload, including held-text decisions.
    assert.equal(c.getViewModel().savedMessage.canDismiss, true);
    await c.send(); assert.equal(sends(h).length, 1, 'negative control: never send automatically on a terminal result');
    if (state === 'committed_unavailable') c.setDraftText('newer draft');
    const count = h.calls.length;
    assert.equal(await c.dismissTerminal(), true); assert.equal(h.calls.length, count, 'Dismiss performs no transport operation');
    assert.equal(c.getViewModel().draft.text, state === 'committed_unavailable' ? 'newer draft' : 'saved text');
    assert.equal(c.getViewModel().draft.attachments.length, 0);
    assert.equal(c.getViewModel().savedMessage, null);
    h.transport.send = send; h.fail(false); await c.selectAttachments(h.files); await c.send();
    assert.equal(sends(h).length, 2); assert.equal(stages(h).length, 2);
    assert.notEqual(sends(h)[0].actionKey, sends(h)[1].actionKey);
  });

  test(`Look Into terminal ${state}: local Dismiss restores only unsent text and frees new media send`, async () => {
    const h = harness(), c = h.factory(), send = text => c.send(account, 'fixture', target, { files: h.files, text });
    const originalSend = h.transport.send;
    if (['content_refused', 'refusal'].includes(state)) h.transport.send = async action => {
      h.calls.push({ send: action }); throw Object.assign(Error('fixture refusal'), { category: state === 'refusal' ? 'unsupported_media_type' : state });
    };
    await assert.rejects(send('saved text'));
    if (!['content_refused', 'refusal'].includes(state)) { h.status(state); await c.check(account, 'fixture', target); }
    await assert.rejects(send('newer text'), error => !error.message.includes('not confirmed'));
    const count = h.calls.length;
    assert.equal(await c.dismissTerminal(account, 'fixture', target, h.restore), true);
    assert.equal(h.calls.length, count, 'Dismiss does not read, stage, send or delete remotely');
    assert.equal(h.store.get(account, 'fixture-restored-draft')?.text || '', state === 'committed_unavailable' ? '' : 'saved text');
    assert.equal(c.saved(account, 'fixture', target), null);
    h.transport.send = originalSend; h.fail(false); await send('new message');
    assert.equal(sends(h).length, 2); assert.equal(stages(h).length, 2);
    assert.notEqual(sends(h)[0].actionKey, sends(h)[1].actionKey);
  });

  test(`replacement terminal ${state}: Dismiss unlocks manual original Remove and a new replacement`, async () => {
    const h = harness(), originalSend = h.transport.send, originalStage = h.transport.stageAttachment;
    if (state === 'refusal') h.transport.stageAttachment = async () => { throw Object.assign(Error('fixture refusal'), { category: 'unsupported_media_type' }); };
    if (state === 'content_refused') h.transport.send = async action => { h.calls.push({ send: action }); throw Object.assign(Error('fixture refusal'), { category: state }); };
    await assert.rejects(h.replace());
    if (!['content_refused', 'refusal'].includes(state)) { h.status(state); await h.replace({ mode: 'check' }); }
    const oldKey = h.store.get(account, h.replacementKey).actionKey, count = h.calls.length;
    assert.equal(await h.replace({ mode: 'remove' }), false, 'negative control: terminal result alone never removes original');
    assert.equal(await h.replace({ mode: 'dismiss' }), true);
    assert.equal(h.calls.length, count); assert.equal(h.store.get(account, h.replacementKey), null);
    assert.equal(h.store.get(account, 'fixture-restored-draft')?.text || '', state === 'committed_unavailable' ? '' : 'saved text');
    assert.equal(await h.replace({ mode: 'remove' }), true); assert.equal(h.calls.filter(c => c.delete).length, 1);
    h.transport.send = originalSend; h.transport.stageAttachment = originalStage; h.fail(false);
    await h.replace(); assert.notEqual(sends(h).at(-1).actionKey, oldKey);
    assert.equal(stages(h).at(-1).actionKey, sends(h).at(-1).actionKey);
  });
}

for (const state of ['unknown', 'held', 'committed']) test(`terminal Dismiss refuses ${state} on all Hub surfaces`, async () => {
  const h = harness(), c = h.nativeFactory(), media = h.factory();
  c.setDraftText('saved text'); await c.send(); await assert.rejects(media.send(account, 'fixture', target, { files: h.files, text: 'saved text' })); await assert.rejects(h.replace());
  if (state !== 'unknown') {
    h.status(state); await c.retry(); await media.check(account, 'fixture', target);
    const row = h.store.get(account, h.replacementKey);
    if (state === 'held') row.review = { state: 'held', committed: null };
    else row.receipt = { version: 1, actionKey: row.actionKey, target, messageId: id(50), status: 'created', replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z' };
    h.store.put(account, h.replacementKey, row, 'action');
  }
  const count = h.calls.length;
  assert.equal(await c.dismissTerminal(), false);
  assert.equal(await media.dismissTerminal(account, 'fixture', target, h.restore), false);
  assert.equal(await h.replace({ mode: 'dismiss' }), false);
  assert.equal(h.calls.length, count); assert.ok(h.store.get(account, h.replacementKey));
});

for (const guard of ['disk', 'newer-draft', 'scope']) test(`terminal dismiss preserves native record on ${guard}`, async () => {
  const h = harness(), c = h.nativeFactory();
  h.transport.send = async () => { throw Object.assign(Error('refused'), { category: 'content_refused', ambiguous: false }); };
  c.setDraftText('saved text'); await c.send();
  if (guard === 'disk') h.durable(false);
  if (guard === 'newer-draft') c.setDraftText('newer draft');
  if (guard === 'scope') c.bindScope({ ...scope, channelId: 78 }, { canWrite: true });
  assert.equal(await c.dismissTerminal(), false);
  if (guard === 'scope') c.bindScope(scope, { canWrite: true });
  assert.ok(c.getViewModel().savedMessage);
  if (guard === 'newer-draft') assert.equal(c.getViewModel().draft.text, 'newer draft');
});

for (const surface of ['media', 'replacement']) for (const guard of ['disk', 'draft', 'account']) test(`${surface} terminal dismissal negative control ${guard}`, async () => {
  const h = harness(), c = h.factory();
  h.transport.send = async () => { throw Object.assign(Error('refused'), { category: 'content_refused' }); };
  if (surface === 'media') await assert.rejects(c.send(account, 'fixture', target, { files: h.files, text: 'saved text' }));
  else await assert.rejects(h.replace());
  if (guard === 'disk') h.durable(false);
  if (guard === 'account') { h.active(false); h.boundary.reset(998); }
  const restore = guard === 'draft' ? async () => false : h.restore;
  const count = h.calls.length;
  const result = await (surface === 'media' ? c.dismissTerminal(account, 'fixture', target, restore) : h.replace({ mode: 'dismiss', restoreDraft: restore })).catch(() => false);
  assert.equal(result, false); assert.equal(h.calls.length, count);
  assert.ok(h.store.get(account, surface === 'media' ? 'draft-hub-media:fixture' : h.replacementKey));
});

for (const reload of [false, true]) test(`native Hub explicit discard survives reload=${reload}, unlocks composer, and re-stages under a new key`, async () => {
  const h = harness(); let c = h.nativeFactory(); c.setDraftText('saved text'); await c.selectAttachments(h.files); await c.send();
  if (reload) c = h.nativeFactory();
  await c.retry(); await c.retry(); c.abandon(); await c.send();
  assert.equal(sends(h).length, 1, 'negative control: no exit or resend without the explicit choice');
  assert.equal(c.getViewModel().savedMessage.canDiscardUnknown, true);
  assert.equal(await c.discardUnknown(), true);
  assert.equal(c.getViewModel().draft.text, 'saved text'); assert.equal(c.getViewModel().canSubmit, true);
  assert.equal(c.getViewModel().draft.attachments.length, 0); assert.equal(sends(h).length, 1, 'discard is not Send');
  h.fail(false); await c.selectAttachments(h.files); await c.send();
  assert.equal(sends(h).length, 2); assert.equal(stages(h).length, 2);
  assert.notEqual(sends(h)[0].actionKey, sends(h)[1].actionKey);
  assert.equal(stages(h)[1].actionKey, sends(h)[1].actionKey);
  assert.notEqual(sends(h)[0].attachments[0].clientAttachmentId, sends(h)[1].attachments[0].clientAttachmentId);
});

test('native late receipt settles the original; discard does not restore or send a duplicate', async () => {
  const h = harness(), c = h.nativeFactory(); c.setDraftText('saved text'); await c.send(); h.status('committed');
  assert.equal(await c.discardUnknown(), false); assert.equal(sends(h).length, 1);
  assert.equal(c.getViewModel().receipt.messageId, id(50)); assert.equal(c.getViewModel().draft.text, '');
  assert.equal(c.getViewModel().savedMessage, null);
});

for (const guard of ['disk', 'newer-draft', 'terminal', 'scope']) test(`native discard negative control: ${guard}`, async () => {
  const h = harness(), c = h.nativeFactory(); c.setDraftText('saved text'); await c.send();
  if (guard === 'disk') h.durable(false);
  if (guard === 'newer-draft') c.setDraftText('newer draft');
  if (guard === 'terminal') h.status('committed_unavailable');
  if (guard === 'scope') h.transport.readReceipt = async () => { c.bindScope({ ...scope, channelId: 78 }, { canWrite: true }); return { state: 'unknown' }; };
  assert.equal(await c.discardUnknown(), false); assert.equal(sends(h).length, 1);
  if (guard === 'newer-draft') assert.equal(c.getViewModel().draft.text, 'newer draft');
  if (guard !== 'scope') { await c.send(); assert.equal(sends(h).length, 1); }
});

test('Look Into unknown media exits only by explicit discard, keeps text and re-stages a new action', async () => {
  const h = harness(), send = (text = 'saved text') => h.factory().send(account, 'fixture', target, { files: h.files, text });
  await assert.rejects(send()); await assert.rejects(send()); await assert.rejects(send('new text'));
  assert.equal(sends(h).length, 1); assert.equal(stages(h).length, 1);
  assert.equal(await h.factory().discardUnknown(account, 'fixture', target, h.restore), true);
  assert.equal(h.store.get(account, 'fixture-restored-draft').text, 'saved text'); assert.equal(sends(h).length, 1);
  assert.equal(h.factory().saved(account, 'fixture', target), null);
  h.fail(false); await send();
  assert.equal(sends(h).length, 2); assert.equal(stages(h).length, 2);
  assert.notEqual(sends(h)[0].actionKey, sends(h)[1].actionKey); assert.equal(stages(h)[1].actionKey, sends(h)[1].actionKey);
});

for (const guard of ['late-commit', 'draft-failed', 'disk-failed', 'account', 'terminal']) test(`Look Into discard negative control: ${guard}`, async () => {
  const h = harness(); await assert.rejects(h.factory().send(account, 'fixture', target, { files: h.files, text: 'saved text' }));
  let restored = 0; const restore = async draft => { restored++; return guard === 'draft-failed' ? false : h.restore(draft); };
  if (guard === 'late-commit') h.status('committed');
  if (guard === 'disk-failed') h.durable(false);
  if (guard === 'terminal') h.status('committed_unavailable');
  if (guard === 'account') h.transport.readReceipt = async () => { h.boundary.reset(998); return { state: 'unknown' }; };
  const result = await h.factory().discardUnknown(account, 'fixture', target, restore).catch(() => false);
  assert.equal(result, false); assert.equal(sends(h).length, 1);
  assert.ok(h.store.get(account, 'draft-hub-media:fixture'));
  if (['late-commit', 'terminal', 'account'].includes(guard)) assert.equal(restored, 0);
  if (guard === 'late-commit') assert.equal(h.store.get(account, 'draft-hub-media:fixture').receipt.messageId, id(50));
});

test('Look Into cannot discard while send is still in flight', async () => {
  const h = harness(); let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  h.transport.send = async () => { entered(); await new Promise(resolve => { release = resolve; }); throw lost(); };
  const c = h.factory(), send = c.send(account, 'fixture', target, { files: h.files, text: 'saved text' });
  await started; await assert.rejects(c.discardUnknown(account, 'fixture', target, h.restore)); release(); await assert.rejects(send);
  assert.ok(h.store.get(account, 'draft-hub-media:fixture').action);
});

test('replacement discard restores draft, enables manual original removal, and never auto-deletes', async () => {
  const h = harness(); await assert.rejects(h.replace()); await h.replace({ mode: 'check' }); await h.replace({ mode: 'remove' });
  assert.equal(sends(h).length, 1); assert.equal(h.calls.filter(c => c.delete).length, 0, 'negative control: unknown alone is not Remove');
  assert.equal(await h.replace({ mode: 'discard' }), true);
  assert.equal(h.store.get(account, 'fixture-restored-draft').text, 'saved text'); assert.equal(h.store.get(account, h.replacementKey), null);
  assert.equal(h.calls.filter(c => c.delete).length, 0); assert.equal(sends(h).length, 1);
  assert.equal(await h.replace({ mode: 'remove' }), true); assert.equal(h.calls.filter(c => c.delete).length, 1);
});

test('replacement new send after explicit discard gets a new key and new stages', async () => {
  const h = harness(); await assert.rejects(h.replace()); await h.replace({ mode: 'discard' });
  assert.equal(sends(h).length, 1); h.fail(false); await h.replace({ mode: 'retry' });
  assert.equal(sends(h).length, 2); assert.equal(stages(h).length, 2);
  assert.notEqual(sends(h)[0].actionKey, sends(h)[1].actionKey); assert.equal(stages(h)[1].actionKey, sends(h)[1].actionKey);
});

for (const guard of ['late-commit', 'draft-failed', 'disk-failed', 'scope', 'terminal']) test(`replacement discard negative control: ${guard}`, async () => {
  const h = harness(); await assert.rejects(h.replace()); let restored = 0;
  if (guard === 'late-commit') h.status('committed');
  if (guard === 'disk-failed') h.durable(false);
  if (guard === 'terminal') h.status('committed_unavailable');
  if (guard === 'scope') h.transport.readReceipt = async () => { h.active(false); return { state: 'unknown' }; };
  await h.replace({ mode: 'discard', restoreDraft: async () => { restored++; return false; } }).catch(() => false);
  assert.equal(sends(h).length, 1);
  if (guard === 'late-commit') { assert.equal(restored, 0); assert.equal(h.calls.filter(c => c.delete).length, 1, 'only a verified receipt enables existing replacement cleanup'); }
  else { assert.ok(h.store.get(account, h.replacementKey)); assert.equal(h.calls.filter(c => c.delete).length, 0); }
});


test('native replacement draft restoration clears only already-committed attachments', async () => {
  const h = harness(), c = h.nativeFactory(); h.fail(false);
  h.transport.send = async action => ({ version: 1, actionKey: action.actionKey, target, messageId: id(50), status: 'created',
    replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z', attachments: action.attachments.map((item, ordinal) => ({
      id: id(60 + ordinal), stageId: item.clientAttachmentId, ordinal, name: h.files[ordinal].name,
      mediaClass: 'image', mimeType: h.files[ordinal].type, sizeBytes: h.files[ordinal].size })) });
  c.setDraftText('earlier delivered text'); await c.selectAttachments(h.files); await c.send();
  c.observeCanonicalStage({ ...target, messageIds: [id(50)] });
  assert.equal(await c.restoreDraft({ text: 'replacement draft', replyToMessageId: null }), true);
  assert.equal(c.getViewModel().draft.attachments.length, 0); assert.equal(c.getViewModel().canSubmit, true);
  await c.selectAttachments(h.files);
  await assert.rejects(c.restoreDraft({ text: 'replacement draft', replyToMessageId: null }), /newer attachments/);
  assert.equal(c.getViewModel().draft.attachments.length, 1, 'negative control: preserve a newer selection');
});
