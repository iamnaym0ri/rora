import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveChannelAccess, withdrawChannelAccess } from '../src/commands/pages/channelAccessOperations.js';
import { chatPageCursor, mergeChatWindow } from '../src/blocks/features/channel-hub/runtime/chatHistoryWindow.js';

for (const status of ['approved', 'denied']) test(`access ${status} requires a matching receipt`, async () => {
  const calls = [];
  const api = { patch: async (...args) => { calls.push(args); return { data: { request: { status }, grant: { status: 'active' } } }; } };
  assert.equal((await resolveChannelAccess(api, { verseId: 9011, requestId: 7, status })).ok, true);
  assert.deepEqual(calls, [['/verses/9011/accessRequests/7', { status }]]);
});
test('approval cannot report a grant from a status-only response', async () => {
  const result = await resolveChannelAccess({ patch: async () => ({ data: { request: { status: 'approved' } } }) }, { verseId: 1, requestId: 2, status: 'approved' });
  assert.equal(result.ok, false); assert.equal(result.uncertain, true);
});
for (const [http, code, text, uncertain] of [
  [409, 'ACCESS_APPROVAL_UNSUPPORTED', 'No access was granted', false],
  [404, 'ACCESS_REQUEST_UNAVAILABLE', 'no longer available', false],
  [403, '', 'Only the owner', false], [503, '', 'could not be confirmed', true],
]) test(`approval ${http} is explicit and never resent`, async () => {
  let calls = 0;
  const result = await resolveChannelAccess({ patch: async () => { calls++; throw { response: { status: http, data: { code } } }; } }, { verseId: 1, requestId: 2, status: 'approved' });
  assert.equal(result.ok, false); assert.equal(result.uncertain, uncertain); assert.ok(result.message.includes(text)); assert.equal(calls, 1);
});
test('withdraw requires the revoked grant receipt', async () => {
  const input = { verseId: 1, channelId: 3, userId: 4 };
  const calls = [];
  const result = await withdrawChannelAccess({ delete: async path => { calls.push(path); return { data: { revoked: true, grant: { status: 'revoked' } } }; } }, input);
  assert.equal(result.ok, true); assert.deepEqual(calls, ['/verses/1/channels/3/grants/4']);
  assert.equal((await withdrawChannelAccess({ delete: async () => ({ data: {} }) }, input)).uncertain, true);
});
test('filtered empty pages retain the opaque server cursor', () => {
  assert.equal(chatPageCursor({ messages: [], hasMore: true, nextCursor: 'microseconds:opaque' }), 'microseconds:opaque');
  assert.equal(chatPageCursor({ messages: [1], hasMore: false, nextCursor: 'ignored' }), null);
});
test('history moves beyond 100 with bounded deduped windows and stable head refreshes', () => {
  const rows = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => ({ id: i + start, content: `m${i + start}` }));
  let window = rows(101, 150);
  window = mergeChatWindow(window, rows(51, 101), { earlier: true });
  assert.equal(window.length, 100); assert.equal(window[0].id, 51); assert.equal(window.at(-1).id, 150);
  window = mergeChatWindow(window, rows(1, 50), { earlier: true });
  assert.equal(window.length, 100); assert.equal(window[0].id, 1); assert.equal(window.at(-1).id, 100);
  assert.deepEqual(mergeChatWindow(window, rows(101, 151), { older: true }), window);
});
