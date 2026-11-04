import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLookIntoSendGuard, guardLookIntoSend, lookIntoSendFailure, restoreLookIntoGuardDraft } from '../messages/lib/lookIntoSendGuard.js';
import { isEmptyMessageDraft } from '../../platform/emptyMessageDraft.js';
import { createReliableSendController } from '../../blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { mapComposerViewModel } from '../../blocks/features/channel-hub/runtime/send/composerPresentationAdapter.js';
import { lookIntoDisplayMedia } from '../messages/lib/pendingMessageMedia.js';

test('Look Into previews local pending bytes without opening arbitrary URLs', () => {
  const attachments = [{ name: 'shape.png', type: 'image/png', url: 'blob:http://localhost/shape' },
    { name: 'notes.pdf', type: 'application/pdf' }, { name: 'bad.png', type: 'image/png', url: 'javascript:alert(1)' }];
  const pending = lookIntoDisplayMedia({ pending: true, attachments });
  assert.equal(pending[0].url, attachments[0].url);
  assert.equal(pending[1].name, 'notes.pdf');
  assert.ok(!pending[2].url);
  assert.equal(lookIntoDisplayMedia({ attachments }).some(row => row.url?.startsWith('blob:')), false);
});

test('legacy Look Into saves uncertainty before POST; restart cannot repost it', async () => {
  let saved, sends = 0;
  const args = { draft: { text: 'rectangle', files: [], reply: null }, text: 'rectangle', hasMedia: true,
    persist: async value => { saved = structuredClone(value); return true; }, current: () => true,
    post: () => { sends++; assert.equal(saved.sendGuard.unknown, true); throw Error('lost ACK'); } };
  await assert.rejects(guardLookIntoSend(args), /lost ACK/);
  assert.equal(isEmptyMessageDraft(saved), false);
  await assert.rejects(guardLookIntoSend({ ...args, draft: saved }), /not confirmed/);
  assert.equal(sends, 1);
});

test('failed persistence and changed identity both forbid dispatch', async () => {
  for (const [stored, current] of [[false, true], [true, false]]) {
    await assert.rejects(guardLookIntoSend({ draft: { text: 'kept' }, text: 'kept', persist: async () => stored,
      current: () => current, post: () => assert.fail('must not dispatch') }), /saved safely/);
  }
});

test('explicit uncertainty exit preserves a newer draft and restores only the original text', () => {
  const sendGuard = { text: 'original', hasMedia: true, unknown: true };
  assert.equal(restoreLookIntoGuardDraft({ text: 'newer', sendGuard }), null);
  assert.deepEqual(restoreLookIntoGuardDraft({ text: '', files: [{ name: 'old' }], gifHint: true, sendGuard }),
    { text: 'original', files: [], gifHint: false });
});

test('Look Into absence, malformed ACK and ambiguous status are never definite failure', () => {
  for (const status of [0, 408, 409, 500, 503]) assert.equal(lookIntoSendFailure({ response: { status } }, 'kept', false).unknown, true);
  for (const status of [400, 401, 403, 413, 415, 422, 429]) assert.equal(lookIntoSendFailure({ response: { status } }, 'kept', false).unknown, false);
  for (const data of [{ reason: 'operation_committed' }, { code: 'held_text_outcome_unknown' }, { definite: false }]) {
    assert.equal(lookIntoSendFailure({ response: { status: 400, data } }, 'kept', false).unknown, true);
  }
  assert.equal(isEmptyMessageDraft(clearLookIntoSendGuard({ text: '', files: [], reply: null, sendGuard: { unknown: true } })), true);
  assert.equal(isEmptyMessageDraft({ text: '', sendGuard: { text: '', unknown: true, hasMedia: true } }), false);
});

test('Hub outgoing row stays unconfirmed until the actual receipt, then retires on canonical observation', async () => {
  const scope = { accountId: 999, verseId: 5, roomId: 6, channelId: 7 };
  const id = '11111111-1111-4111-8111-111111111111';
  const msg = '22222222-2222-4222-8222-222222222222';
  let finish;
  const controller = createReliableSendController({ transport: { send: action => new Promise(resolve => {
    finish = () => resolve({ version: 1, actionKey: action.actionKey, target: action.target, status: 'created',
      messageId: msg, createdAt: '2026-11-03T00:00:00Z', replayed: false, retryable: false });
  }) }, uuidGenerator: () => id });
  controller.bindScope(scope, { canWrite: true }); controller.setDraftText('original');
  const flight = controller.send();
  await new Promise(resolve => setTimeout(resolve, 0));
  let view = mapComposerViewModel(controller.getViewModel());
  assert.equal(view.pending.confirmed, false); assert.equal(view.pending.text, 'original');
  controller.setDraftText('newer draft');
  assert.equal(mapComposerViewModel(controller.getViewModel()).pending.text, 'original');
  finish(); await flight;
  view = mapComposerViewModel(controller.getViewModel());
  assert.equal(view.pending.confirmed, true);
  controller.observeCanonicalStage({ ...scope, messageIds: [msg] });
  assert.equal(mapComposerViewModel(controller.getViewModel()).pending, null);
  assert.equal(controller.getViewModel().draft.text, 'newer draft');
  controller.dispose();
});
