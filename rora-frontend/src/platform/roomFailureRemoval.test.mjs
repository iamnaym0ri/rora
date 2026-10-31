import test from 'node:test';
import assert from 'node:assert/strict';
import { removeFailedRoom } from './roomFailureRemoval.js';
const id = '33333333-3333-4333-8333-333333333333';
function harness() {
  let active = true;
  const target = { verseType: 'aesthetic', verseId: 99, room_id: 88 };
  const row = { id, sender_subaccount_id: 998, room_id: 88, channel_id: null, _moderation: { admission: { state: 'failed' } } };
  const data = { routing: { room_id: 88, channel_id: null }, messages: [row] };
  const receipt = { ok: true, deleted: true, messageId: id }, calls = [];
  const http = { get: async (path, config) => { calls.push({ method: 'get', path, ...config }); return { data }; },
    delete: async (path, config) => { calls.push({ method: 'delete', path, ...config }); return { data: receipt }; } };
  const args = { http, target, sourceId: id, self: 998, current: () => active };
  return { args, row, data, receipt, calls, active: value => { active = value; }, run: () => removeFailedRoom(args) };
}
test('explicit owned failed-room removal uses exact native UUID and target, never a send', async () => {
  const h = harness(); assert.equal(await h.run(), true);
  assert.deepEqual(h.calls.map(row => row.method), ['get', 'delete']);
  assert.equal(h.calls[0].headers['Cache-Control'], 'no-store');
  assert.equal(h.calls[1].path, `/verses/chat/messages/${id}`); assert.deepEqual(h.calls[1].data, h.args.target);
});
for (const change of ['missing', 'sender', 'room', 'channel', 'routing', 'released', 'checking', 'refused', 'human']) test(`fresh ${change} forbids removal`, async () => {
  const h = harness();
  if (change === 'missing') h.data.messages = [];
  if (change === 'sender') h.row.sender_subaccount_id++;
  if (change === 'room') h.row.room_id++;
  if (change === 'channel') h.row.channel_id = 7;
  if (change === 'routing') h.data.routing.room_id++;
  if (['released', 'checking', 'refused'].includes(change)) h.row._moderation.admission.state = change;
  if (change === 'human') h.row._moderation = { viewerVisibility: 'under_review_notice' };
  await assert.rejects(h.run()); assert.equal(h.calls.length, 1);
});
test('legacy predefined key-only target uses authoritative resolved lane', async () => {
  const h = harness(); h.args.target = { verseType: 'aesthetic', channelKey: 'general' };
  h.data.routing = { requestedChannelKey: 'general', resolvedChannelKey: 'main' }; h.row.channel_key = 'main';
  assert.equal(await h.run(), true); assert.deepEqual(h.calls[1].data, h.args.target);
  h.row.channel_key = 'other'; await assert.rejects(h.run()); assert.equal(h.calls.filter(row => row.method === 'delete').length, 1);
});
test('explicit room channel cannot drift', async () => {
  const h = harness(); h.args.target.channel_id = 77; h.data.routing.channel_id = 77; h.row.channel_id = 77;
  assert.equal(await h.run(), true); h.data.routing.channel_id = 78; await assert.rejects(h.run());
});
test('account/navigation boundary during history prevents DELETE', async () => {
  const h = harness(); h.args.http.get = async () => { h.active(false); return { data: h.data }; };
  await assert.rejects(h.run()); assert.equal(h.calls.length, 0);
});
test('late acknowledged deletion never repaints another view', async () => {
  const h = harness(); h.args.http.delete = async () => { h.active(false); return { data: h.receipt }; };
  assert.equal(await h.run(), false);
});
for (const mode of ['missing-id', 'different-id', 'no-deleted', 'lost', '404']) test(`DELETE ${mode} is unknown, no resend`, async () => {
  const h = harness();
  if (mode === 'missing-id') delete h.receipt.messageId;
  if (mode === 'different-id') h.receipt.messageId = 'other';
  if (mode === 'no-deleted') delete h.receipt.deleted;
  if (['lost', '404'].includes(mode)) h.args.http.delete = async () => { throw Error(mode); };
  await assert.rejects(h.run()); assert.equal(h.calls.some(row => row.method === 'post'), false);
});
for (const field of ['sourceId', 'self', 'target']) test(`malformed ${field} makes no request`, async () => {
  const h = harness(); h.args[field] = field === 'target' ? {} : field === 'self' ? -1 : 123;
  await assert.rejects(h.run()); assert.equal(h.calls.length, 0);
});
