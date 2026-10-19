// MAIN-B5 §14: Overview "Deactivate" (POST /rora/main/cockpit/deactivate) and
// "Reactivate" (POST /rora/main/cockpit/reactivate) over isolated rows.
//   C5-14.2 (owner decision 2026-10-18, P1-P4, P3 = no duration): Deactivate
//   makes the caller's own persona dormant (no purge timer) until they
//   reactivate it; first-generation personas can be restored (P2).
//   C5-14.3: owner and foreign refusals are explicit.
// The routes are the exact source lines of roraArch/mainController.js. The
// database functions are modelled here; D5 itself is proven on disposable
// PostgreSQL (mainBatch5DormantSubaccounts.pgproof.mjs). Nothing real changes.
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, rpcCalls: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const cockpit = await import('../roraArch/contracts/subaccountCockpit.js');
const { validate } = await import('../middlewares/validate.js');
const { cockpitDeactivateSchema } = await import('../roraArch/schemas/cockpitDeactivateSchema.js');
const { cockpitReactivateSchema } = await import('../roraArch/schemas/cockpitReactivateSchema.js');

const NOW = '2026-10-18T02:00:00.000Z';
const persona = (id) => h.store.tables.verse_sub_accounts.find((row) => row.id === id);
const membership = (verseId, userId) => h.store.tables.verse_memberships.find((row) => row.verse_id === verseId && row.user_id === userId);

// D5 and the live ensure_ function, modelled on their proven SQL.
const rpc = {
  set_self_verse_identity_dormant_v1: async (args, tables) => {
    h.rpcCalls.push(['dormant', args]);
    const seat = tables.verse_memberships.find((row) => row.verse_id === args.p_verse_id && row.user_id === args.p_user_id);
    const row = tables.verse_sub_accounts.find((r) => r.id === seat?.subaccount_id);
    if (seat?.status === 'banned') throw { code: 'P0001', hint: 'verse_membership_banned', message: 'self verse membership is banned' };
    if (row?.purge_after) throw { code: 'P0001', hint: 'subaccount_left', message: 'self verse identity has left' };
    Object.assign(row, { deactivated_at: row.deactivated_at || NOW, purge_after: null, is_default: false, is_pinned: false,
      acc_settings: { ...(row.acc_settings || {}), deactivation: { mode: 'dormant', reason: args.p_reason, deactivatedAt: NOW } } });
    seat.status = 'inactive';
    return row;
  },
  ensure_self_verse_identity_v1: async (args, tables) => {
    h.rpcCalls.push(['ensure', args]);
    const row = tables.verse_sub_accounts.find((r) => r.verse_id === args.p_verse_id && r.user_id === args.p_user_id);
    Object.assign(row, { deactivated_at: null, purge_after: null }); // settings kept while unpurged, as live
    membership(args.p_verse_id, args.p_user_id).status = 'active';
    return row;
  },
  deactivate_self_verse_identity_v1: async (args) => { h.rpcCalls.push(['leave', args]); throw new Error('Deactivate must never call Leave'); },
};

function seed({ dormantFunction = true } = {}) {
  h.rpcCalls = [];
  h.store = createMemoryTables({
    verses: [
      { verse_id: 303, owner_user_id: 28, is_predefined: false, template_key: 'aesthetic_club' },
      { verse_id: 404, owner_user_id: 41, is_predefined: false, template_key: 'aesthetic_club' },
      { verse_id: 145, slug: 'spiders', owner_user_id: 41, is_predefined: false, template_key: 'aesthetic_club', visibility: 'invite_only' },
      { verse_id: 2, slug: 'tech', template_key: 'tech', owner_user_id: null, is_predefined: true, visibility: 'invite_only' },
    ],
    verse_recipe_instances: [],
    verse_sub_accounts: [
      { id: 90, user_id: 28, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: {} },
      { id: 93, user_id: 28, verse_id: 404, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: { theme: 'dark' }, is_default: true },
      { id: 94, user_id: 28, verse_id: 145, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: {} },
      { id: 72, user_id: 28, verse_id: null, versetype: 'tech', deactivated_at: null, acc_settings: {} },
      // A Leave-flow persona with an overdue timer (P4: left alone).
      { id: 73, user_id: 29, verse_id: null, versetype: 'tech', deactivated_at: '2026-09-01T00:00:00Z', purge_after: '2026-10-01T00:00:00Z', acc_settings: {} },
    ],
    verse_memberships: [
      { verse_id: 303, user_id: 28, subaccount_id: 90, role: 'owner', status: 'active' },
      { verse_id: 404, user_id: 28, subaccount_id: 93, role: 'member', status: 'active' },
      { verse_id: 145, user_id: 28, subaccount_id: 94, role: 'member', status: 'active' },
    ],
  }, { rpc: dormantFunction ? rpc : { ...rpc, set_self_verse_identity_dormant_v1: undefined } });
}

function app(userId = 28) {
  const router = express.Router();
  const source = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8');
  const block = (start) => {
    const from = source.indexOf(start);
    return source.slice(from, source.indexOf('\n});\n', from) + 5);
  };
  new Function('router', 'requireAuth', 'rateLimit', 'validate', 'cockpitDeactivateSchema', 'cockpitReactivateSchema', 'cockpit',
    block('router.post("/cockpit/deactivate"') + block('router.post("/cockpit/reactivate"'))(
    router, (req, _res, next) => { req.session = { user: { id: userId } }; next(); }, () => (_req, _res, next) => next(), validate,
    cockpitDeactivateSchema, cockpitReactivateSchema, cockpit);
  return express().use(express.json()).use(router);
}
const deactivate = (body, userId) => request(app(userId)).post('/cockpit/deactivate').send(body);
const reactivate = (body, userId) => request(app(userId)).post('/cockpit/reactivate').send(body);

beforeEach(() => seed());

describe('C5-14.2 Deactivate is dormant, not Leave', () => {
  test('a self-Verse persona becomes dormant through D5: no purge timer, the duration ignored, Leave never called', async () => {
    const response = await deactivate({ subaccountId: 93, duration: '7 days', reason: 'break' });
    expect(response.status).toBe(200);
    expect(h.rpcCalls).toEqual([['dormant', { p_user_id: 28, p_verse_id: 404, p_reason: 'break' }]]);
    expect(persona(93)).toMatchObject({ purge_after: null, is_default: false, deactivated_at: NOW });
    expect(persona(93).acc_settings).toEqual({ theme: 'dark', deactivation: { mode: 'dormant', reason: 'break', deactivatedAt: NOW } });
    expect(membership(404, 28).status).toBe('inactive');
  });
  test('a predefined persona is marked dormant with no duration and no purge timer', async () => {
    expect((await deactivate({ subaccountId: 72, duration: '30 days' })).status).toBe(200);
    expect(persona(72).deactivated_at).toBeTruthy(); expect(persona(72).purge_after).toBeUndefined();
    expect(persona(72).acc_settings.deactivation).toMatchObject({ mode: 'dormant', reason: null });
    expect(persona(72).acc_settings.deactivation).not.toHaveProperty('duration');
    expect(h.rpcCalls).toHaveLength(0);
  });
  test('without migration D5 it answers 503 and never falls back to Leave', async () => {
    seed({ dormantFunction: false });
    const response = await deactivate({ subaccountId: 93 });
    expect(response.status).toBe(503); expect(response.body.code).toBe('deactivate_unavailable');
    expect(h.rpcCalls).toEqual([]); expect(persona(93).deactivated_at).toBeNull();
  });
  test('a persona that has left, or a banned membership, is refused truthfully', async () => {
    persona(93).purge_after = '2026-11-01T00:00:00Z';
    expect((await deactivate({ subaccountId: 93 })).body.code).toBe('subaccount_already_left');
    persona(93).purge_after = null; membership(404, 28).status = 'banned';
    const banned = await deactivate({ subaccountId: 93 });
    expect(banned.status).toBe(403); expect(banned.body.code).toBe('verse_membership_banned');
    expect(membership(404, 28).status).toBe('banned');
  });
});

describe('C5-14.3 refusals', () => {
  test('the owner of a Verse is refused, and nothing changes', async () => {
    const response = await deactivate({ subaccountId: 90 });
    expect(response.status).toBe(403); expect(response.body.code).toBe('verse_owner_cannot_deactivate');
    expect(persona(90).deactivated_at).toBeNull(); expect(h.rpcCalls).toHaveLength(0);
  });
  test("someone else's persona is not found, for Deactivate and Reactivate", async () => {
    expect((await deactivate({ subaccountId: 90 }, 41)).status).toBe(404);
    const response = await reactivate({ subaccountId: 90 }, 41);
    expect(response.status).toBe(404); expect(response.body.code).toBe('subaccount_not_found');
  });
});

describe('C5-14.2 deactivate, then reactivate (P2)', () => {
  test('self-Verse: dormant, then active again with the dormant marker cleared', async () => {
    await deactivate({ subaccountId: 93, reason: 'pause' });
    const response = await reactivate({ subaccountId: 93 });
    expect(response.status).toBe(200);
    expect(persona(93).deactivated_at).toBeNull();
    expect(persona(93).acc_settings).toEqual({ theme: 'dark' });
    expect(membership(404, 28).status).toBe('active');
  });
  test('first-generation self-Verse (145): restoring your own dormant persona is allowed', async () => {
    await deactivate({ subaccountId: 94 });
    expect(membership(145, 28).status).toBe('inactive');
    expect((await reactivate({ subaccountId: 94 })).status).toBe(200);
    expect(membership(145, 28).status).toBe('active');
    expect(persona(94).acc_settings).toEqual({});
  });
  test('first-generation predefined (Tech): your own dormant persona is restored; it used to answer 403', async () => {
    await deactivate({ subaccountId: 72 });
    expect((await reactivate({ subaccountId: 72 })).status).toBe(200);
    expect(persona(72).deactivated_at).toBeNull(); expect(persona(72).acc_settings).toEqual({});
  });
  test('P4 and scope: a Leave-flow persona (purge timer) is not a dormant one, so Tech still needs an invite', async () => {
    const response = await reactivate({ subaccountId: 73 }, 29);
    expect(response.status).toBe(403); expect(response.body.code).toBe('VERSE_INVITE_ONLY');
    expect(persona(73).deactivated_at).toBe('2026-09-01T00:00:00Z');
  });
});
