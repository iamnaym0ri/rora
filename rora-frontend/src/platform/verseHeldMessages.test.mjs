import test from 'node:test';
import assert from 'node:assert/strict';
import { verseHeldScope, verseHeldReceipt, verseHeldItems } from './verseHeldMessages.js';
const uuid = 'ff114411-1414-4414-8414-141414141414';
const dm = verseHeldScope({ kind: 'dm', verseId: 9999, verseType: 'Aesthetic', threadId: 991 });
const room = verseHeldScope({ kind: 'room', verseId: 9999, verseType: 'aesthetic', channelKey: 'main', roomId: 992 });
function response(scope, messageId = null) {
  return { status: 202, data: { ok: true, code: 'content_held', held: true, heldId: uuid, ...scope,
    ...(messageId ? { target: { type: scope.surface === 'verse_dm' ? 'verse_dm_message' : 'verse_chat_message', id: messageId }, context: { ...scope.context, messageId } } : {}) } };
}
for (const [name, scope] of [['dm', dm], ['room', room]]) {
  test(`${name}: validates create and edit at distinct identities`, () => {
    for (const messageId of [null, '997']) {
      const held = verseHeldReceipt(response(scope, messageId), scope, { text: 'fixture', messageId });
      assert.equal(held.kind, messageId ? 'edit' : 'create');
      assert.deepEqual(verseHeldItems({ ok: true, items: [held] }, scope), [held]);
    }
  });
  test(`${name}: rejects foreign, missing, malformed, media and legacy receipts without clearing drafts`, () => {
    for (const patch of [{ context: {} }, { context: { ...scope.context, verseId: '9988' } }, { context: { ...scope.context, verseType: 'anime' } },
      { surface: 'main_dm' }, { heldId: 'not-an-id' }, { target: { ...scope.target, id: 'other' } }, { ok: false }, { held: false }]) {
      assert.throws(() => verseHeldReceipt({ ...response(scope), data: { ...response(scope).data, ...patch } }, scope, { text: 'fixture' }));
    }
    assert.throws(() => verseHeldReceipt(response(scope), scope, { text: 'fixture', hasAttachments: true }));
    assert.throws(() => verseHeldReceipt(response(scope, '996'), scope, { text: 'fixture', messageId: '997' }));
    assert.throws(() => verseHeldReceipt({ status: 202, data: { ok: true } }, scope, { text: 'fixture' }));
    assert.throws(() => verseHeldReceipt({ status: 200, data: { code: 'held_text_released' } }, scope, { text: 'fixture' }));
  });
  test(`${name}: list never conflates Verse, lane, conversation or message identities`, () => {
    const held = verseHeldReceipt(response(scope), scope, { text: 'fixture' });
    for (const key of Object.keys(scope.context)) {
      assert.deepEqual(verseHeldItems({ ok: true, items: [{ ...held, context: { ...held.context, [key]: 'other' } }] }, scope), []);
    }
    assert.deepEqual(verseHeldItems({ ok: true, items: [{ ...held, surface: 'main_dm' }] }, scope), []);
    assert.throws(() => verseHeldItems({ ok: true, items: [held, held] }, scope));
    assert.throws(() => verseHeldItems({ ok: true, items: [{ ...held, state: 'released' }] }, scope));
    assert.throws(() => verseHeldItems({ ok: true, items: [{ ...held, createdAt: 'bad' }] }, scope));
    assert.throws(() => verseHeldItems({ ok: true, items: Array(51).fill(held) }, scope));
  });
}
test('ordinary response stays on existing delivery path; invalid scope cannot accept a hold', () => {
  assert.equal(verseHeldReceipt({ status: 201, data: { message: { id: '997' } } }, dm, { text: 'fixture' }), null);
  assert.equal(verseHeldScope({ kind: 'dm', verseType: 'aesthetic' }), null);
  assert.throws(() => verseHeldReceipt(response(dm), null, { text: 'fixture' }));
});
