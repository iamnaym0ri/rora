import test from 'node:test';
import assert from 'node:assert/strict';
import { lookIntoHeldScope, lookIntoHeldReceipt, lookIntoHeldItems, lookIntoScreeningOutcome } from './heldLookIntoMessage.js';
const dm = { verseKey: 'aesthetic_club', verseId: 81, threadId: '11111111-1111-4111-8111-111111111111' };
const hub = { ...dm, surfaceKind: 'channel', threadId: 'channel:601', roomId: 501, channelId: 601, channelKey: 'general' };
const heldId = '22222222-2222-4222-8222-222222222222';
function wire(target, edit = false) {
  const channel = target === hub;
  return { status: 202, data: { ok: true, code: 'content_held', held: true, heldId,
    surface: channel ? 'verse_chat' : 'verse_dm',
    target: { type: edit ? (channel ? 'verse_chat_message' : 'verse_dm_message') : (channel ? 'verse_channel' : 'verse_dm_thread'), id: edit ? '900' : channel ? '601' : dm.threadId },
    context: { verseId: '81', ...(channel ? { roomId: '501', channelId: '601' } : { threadId: dm.threadId }),
      ...(edit ? { verseType: 'aesthetic_club', messageId: '900', ...(channel ? { channelKey: 'general' } : {}) } : channel ? {} : { verseKey: 'aesthetic_club' }) } } };
}
for (const target of [dm, hub]) {
  for (const edit of [false, true]) {
    const name = `${target === hub ? 'Hub' : 'DM'} ${edit ? 'edit' : 'create'}`;
    const options = { text: 'zqxv-canary-hold', ...(edit ? { messageId: '900' } : {}) };
    test(`${name} accepts the exact independent server wire shape`, () => {
      const result = lookIntoHeldReceipt(wire(target, edit), target, options);
      assert.equal(result.kind, edit ? 'edit' : 'create');
      assert.deepEqual(lookIntoHeldItems({ ok: true, items: [result] }, target), [result]);
    });
    test(`${name} rejects a held receipt with wrong context, target, type or attachment`, () => {
      const response = wire(target, edit);
      for (const key of Object.keys(response.data.context)) {
        assert.throws(() => lookIntoHeldReceipt({ ...response, data: { ...response.data, context: { ...response.data.context, [key]: 'wrong' } } }, target, options));
      }
      for (const patch of [{ heldId: 'bad' }, { surface: 'main_dm' }, { target: { ...response.data.target, id: 'wrong' } }, { held: false }, { code: 'unknown' }]) {
        assert.throws(() => lookIntoHeldReceipt({ ...response, data: { ...response.data, ...patch } }, target, options));
      }
      assert.throws(() => lookIntoHeldReceipt(response, target, { ...options, hasAttachments: true }));
      assert.throws(() => lookIntoHeldReceipt({ ...response, status: 200 }, target, options));
    });
    test(`${name} filters other instances, threads, lanes and contradictory aliases`, () => {
      const item = lookIntoHeldReceipt(wire(target, edit), target, options);
      for (const patch of [{ surface: 'main_dm' }, { context: { ...item.context, verseId: '82' } },
        { context: { ...item.context, [target === hub ? 'channelId' : 'threadId']: 'other' } },
        { context: { ...item.context, verseType: 'anime' } }, { target: { ...item.target, id: 'other' } }]) {
        assert.deepEqual(lookIntoHeldItems({ ok: true, items: [{ ...item, ...patch }] }, target), []);
      }
      assert.throws(() => lookIntoHeldItems({ ok: true, items: [item, item] }, target));
      assert.throws(() => lookIntoHeldItems({ ok: true, items: [{ ...item, state: 'released' }] }, target));
    });
  }
}
test('direct reads accept both creation aliases, without conflating a missing instance', () => {
  const item = lookIntoHeldReceipt(wire(dm), dm, { text: 'zqxv-canary-hold' });
  const native = { ...item, context: { verseId: '81', verseType: dm.verseKey, threadId: dm.threadId } };
  assert.equal(lookIntoHeldItems({ ok: true, items: [native] }, dm).length, 1);
  assert.deepEqual(lookIntoHeldItems({ ok: true, items: [item] }, { ...dm, verseId: null }), []);
  assert.deepEqual(lookIntoHeldItems({ ok: true, items: [{ ...item, context: { verseId: '81', threadId: dm.threadId } }] }, dm), []);
});
test('reply context, unsupported targets and ambiguous 202 cannot clear a draft', () => {
  assert.throws(() => lookIntoHeldReceipt(wire(dm), dm, { text: 'zqxv-canary-hold', replyToMessageId: '900' }));
  assert.equal(lookIntoHeldScope({ ...dm, surfaceKind: 'work_discussion' }), null);
  assert.equal(lookIntoHeldScope({ ...hub, roomId: null }), null);
  assert.throws(() => lookIntoHeldReceipt({ status: 202, data: {} }, dm, { text: 'fixture' }));
  assert.throws(() => lookIntoHeldReceipt({ status: 200, data: { code: 'held_text_released' } }, dm, { text: 'fixture' }));
  assert.equal(lookIntoHeldReceipt({ status: 201, data: { message: { id: '900' } } }, dm, { text: 'fixture' }), null);
});
test('exact screening pairs survive native transport classification; ambiguity is not refusal', () => {
  for (const [status, code] of [[422, 'content_refused'], [503, 'text_screening_unavailable']]) {
    const direct = lookIntoScreeningOutcome({ response: { status, data: { code, message: 'untrusted', guidelinesPath: 'https://untrusted.invalid' } } });
    assert.deepEqual(lookIntoScreeningOutcome({ code: 'reliable_send_transport_error', category: code, status }), direct);
    assert.equal(lookIntoScreeningOutcome({ code: 'reliable_send_transport_error', category: code, status, ambiguous: true }), null);
    assert.equal(lookIntoScreeningOutcome({ response: { status, data: { code, committed: true } } }), null);
  }
  assert.equal(lookIntoScreeningOutcome({ response: { status: 503, data: { code: 'other' } } }), null);
});
