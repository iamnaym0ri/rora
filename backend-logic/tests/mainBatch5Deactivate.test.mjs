// MAIN-B5 §14 (C5-14.1 evidence, C5-14.3 server enforcement): what the
// Overview "Deactivate" (POST /rora/main/cockpit/deactivate) does today, over
// isolated rows. Nothing real is changed.
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, rpcCalls: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { deactivateSubaccount } = await import('../roraArch/contracts/subaccountCockpit.js');

beforeEach(() => {
  h.rpcCalls = [];
  h.store = createMemoryTables({
    verses: [{ verse_id: 303, owner_user_id: 28, is_predefined: false }, { verse_id: 140, owner_user_id: 41, is_predefined: false },
      { verse_id: 1, owner_user_id: null, is_predefined: true }],
    verse_sub_accounts: [
      { id: 90, user_id: 28, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: {} },
      { id: 93, user_id: 28, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: {} },
      { id: 70, user_id: 28, verse_id: null, versetype: 'aesthetics', deactivated_at: null, acc_settings: {} },
    ],
  }, { rpc: { deactivate_self_verse_identity_v1: async (args, tables) => {
    h.rpcCalls.push(args);
    const row = tables.verse_sub_accounts.find((r) => r.verse_id === args.p_verse_id && r.user_id === args.p_user_id);
    Object.assign(row, { deactivated_at: '2026-10-18T00:00:00Z', purge_after: '2026-11-17T00:00:00Z' }); // the live function sets a 30-day purge timer
    return row;
  } } });
});

test('14.1: a self-Verse persona is deactivated through the leave function, which starts a 30-day purge timer', async () => {
  await deactivateSubaccount(28, 93, { duration: '7 days', reason: 'break' });
  expect(h.rpcCalls).toEqual([{ p_user_id: 28, p_verse_id: 140, p_reason: 'break' }]);
  const row = h.store.tables.verse_sub_accounts.find((r) => r.id === 93);
  expect(row.purge_after).toBe('2026-11-17T00:00:00Z');
  // The chosen duration is only recorded; nothing reactivates the persona when it ends.
  expect(row.acc_settings.deactivation).toMatchObject({ duration: '7 days', reason: 'break' });
});

test('14.1: a predefined persona is only marked deactivated (no purge timer)', async () => {
  await deactivateSubaccount(28, 70, {});
  const row = h.store.tables.verse_sub_accounts.find((r) => r.id === 70);
  expect(row.deactivated_at).toBeTruthy(); expect(row.purge_after).toBeUndefined();
  expect(h.rpcCalls).toHaveLength(0);
});

test('14.3: the owner of a Verse is refused, and nothing changes', async () => {
  await expect(deactivateSubaccount(28, 90, {})).rejects.toMatchObject({ code: 'VERSE_OWNER_CANNOT_LEAVE' });
  expect(h.store.tables.verse_sub_accounts.find((r) => r.id === 90).deactivated_at).toBeNull();
  expect(h.rpcCalls).toHaveLength(0);
});

test('14.3: someone else\'s persona is not found (it used to answer success while changing nothing)', async () => {
  await expect(deactivateSubaccount(41, 90, {})).rejects.toMatchObject({ code: 'SUBACCOUNT_NOT_FOUND' });
  expect(h.store.tables.verse_sub_accounts.find((r) => r.id === 90).deactivated_at).toBeNull();
});
