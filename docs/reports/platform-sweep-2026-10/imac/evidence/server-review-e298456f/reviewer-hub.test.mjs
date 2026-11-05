// Reviewer fixture: copy into snapshot/backend-logic/tests, run with candidate dependencies.
// Composes the REAL chat authority and receipt lookup; only storage is in memory.
import { test, expect, vi } from 'vitest';
import { createChannelHubChatAuthority } from '../verseArch/services/channelHubChatAuthority.js';
import { createChannelHubReceiptLookup } from '../verseArch/channelHub/send/sendReceiptLookup.js';
import { createMemoryTables } from './helpers/memoryTables.mjs';

const target = { requestVerseId: 293, actorUserId: 30, roomId: 11, channelId: 12, requireChannel: true };
const key = '6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13';
function setup({ persona = 501, membership = true, readPolicy = 'members', tombstone = false } = {}) {
  const model = {
    fetchVerseById: async () => ({ verse_id: 293, owner_user_id: 28, status: 'active' }),
    getVerseChannelById: async () => ({ id: 12, room_id: 11, verse_id: 293, status: 'active', read_policy: readPolicy, write_policy: 'members' }),
    getVerseRoomById: async () => ({ id: 11, verse_id: 293, status: 'active', is_private: false }),
    fetchActiveMembership: async () => membership ? { verse_id: 293, user_id: 30, role: 'member', status: 'active', subaccount_id: persona } : null,
    fetchSubAccountById: async () => ({ id: persona, user_id: 30, verse_id: 293 }),
  };
  const resolveAuthority = createChannelHubChatAuthority({ model });
  const row = { actor_user_id: 30, verse_id: 293, action_id: key, room_id: 11, channel_id: 12, sender_subaccount_id: 501,
    message_id: '9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40', created_at: '2026-10-31T21:15:04.512Z' };
  const mem = createMemoryTables({ channel_hub_send_receipts: tombstone ? [] : [row],
    channel_hub_send_receipt_tombstones: tombstone ? [row] : [], channel_hub_message_attachments: [], held_texts: [] });
  const db = vi.fn(() => mem.client);
  const lookup = createChannelHubReceiptLookup({ resolveAuthority, db,
    getActiveRecipeInstance: async () => ({ status: 'active', recipe_key: 'channel_hub' }) });
  return { resolveAuthority, db, ask: () => lookup({ actorUserId: 30, pathVerseId: 293, actionKey: key, roomId: 11, channelId: 12 }) };
}

test('real read authority persona equals the validated write identity', async () => {
  const h = setup();
  const read = await h.resolveAuthority({ ...target, action: 'read' });
  const write = await h.resolveAuthority({ ...target, action: 'write' });
  expect(read.senderSubaccount).toBeNull();
  expect(read.membership.subaccount_id).toBe(write.senderSubaccount.id);
  expect(await h.ask()).toMatchObject({ state: 'committed', exactReplayAllowed: false });
});
test('real read authority accepts its deleted receipt without replay permission', async () => {
  expect(await setup({ tombstone: true }).ask()).toMatchObject({ state: 'committed_unavailable', exactReplayAllowed: false });
});
test.each([null, '', 502])('missing or changed persona %s refuses both receipt types', async persona => {
  for (const tombstone of [false, true]) {
    await expect(setup({ persona, tombstone }).ask()).rejects.toMatchObject({ httpStatus: 409, code: 'CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH' });
  }
});
test.each([{ membership: false }, { readPolicy: 'owner' }])('lost membership or channel authority refuses before receipt DB access: %j', async options => {
  const h = setup(options);
  await expect(h.ask()).rejects.toMatchObject({ httpStatus: 403, code: 'CHAT_ACCESS_DENIED' });
  expect(h.db).not.toHaveBeenCalled();
});
