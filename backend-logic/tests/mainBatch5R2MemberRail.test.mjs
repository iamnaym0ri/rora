// MAIN-B5 round 2, C5-2.09 (B5-2.09.2; owner C11, C15): the in-Verse member
// rail never sends an anonymous Verse's owner's Main account id to a member
// outside the owner's profile post audience. The real handler; the Verse model
// reads and the card rule (verseEngagementService, its own suite) are injected.
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ anonymous: new Set(), cardMissing: false, cardThrows: false }));
vi.mock('../shared/db.js', async () => {
  const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
  const store = createMemoryTables({});
  return { supabase: store.client };
});
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../verseArch/verseModel.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: async (id) => ({ verse_id: Number(id), owner_user_id: 30, status: 'active', visibility: 'invite_only' }),
  fetchActiveMembership: async (verseId, userId) => ([41, 42].includes(Number(userId)) ? { role: 'member', status: 'active' } : null),
  listVerseMembershipsForRail: async ({ verseId }) => [
    { id: 30, role: 'owner', username: 'owner_persona', display_name: 'Owner Persona', metadata: { identifier: `ch-${verseId}-30` } },
    { id: 41, role: 'member', username: 'm41', display_name: 'Member 41', metadata: { identifier: `ch-${verseId}-41` } },
    { id: 42, role: 'member', username: 'm42', display_name: 'Member 42', metadata: { identifier: `ch-${verseId}-42` } },
  ],
}));
vi.mock('../roraArch/services/verseEngagementService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadVerseCard: async (verseId, viewer) => {
    if (h.cardThrows) throw new Error('card rule unavailable');
    if (h.cardMissing) return null;
    return { verseId, isOwner: Number(viewer) === 30, anonymous: h.anonymous.has(Number(viewer)), isRora: false };
  },
}));

const { listVerseMembershipsHandler } = await import('../verseArch/verseService.js');
const app = (viewer) => {
  const a = express();
  a.use((req, _res, next) => { req.user = { id: viewer }; next(); });
  a.get('/verses/:id/members', listVerseMembershipsHandler);
  return a;
};
beforeEach(() => { h.anonymous = new Set([42]); h.cardMissing = false; h.cardThrows = false; });

test('inside the post audience: the owner row and owner_user_id are as before', async () => {
  const response = await request(app(41)).get('/verses/304/members');
  expect(response.status).toBe(200);
  expect(response.body.owner_user_id).toBe(30);
  expect(response.body.members[0]).toMatchObject({ id: 30, role: 'owner', metadata: { identifier: 'ch-304-30' } });
});

test('outside the post audience: no owner account id anywhere; the persona and the owner role stay', async () => {
  const response = await request(app(42)).get('/verses/304/members');
  expect(response.status).toBe(200);
  expect(response.body.owner_user_id).toBeNull();
  expect(response.body.members[0]).toMatchObject({ id: null, role: 'owner', username: 'owner_persona', metadata: { identifier: 'ch-304-owner' } });
  expect(response.body.members.slice(1).map((m) => m.id)).toEqual([41, 42]);
  expect(JSON.stringify(response.body)).not.toMatch(/"id":30\b|ch-304-30|"owner_user_id":30/);
});

test('the owner always sees their own id; an unreadable rule or a missing card hides it (fails closed)', async () => {
  expect((await request(app(30)).get('/verses/304/members')).body.owner_user_id).toBe(30);
  h.cardThrows = true;
  expect((await request(app(41)).get('/verses/304/members')).body.owner_user_id).toBeNull();
  h.cardThrows = false; h.cardMissing = true;
  expect((await request(app(41)).get('/verses/304/members')).body.members[0].id).toBeNull();
});

test('a non-member is still refused by the existing access rule', async () => {
  expect((await request(app(43)).get('/verses/304/members')).status).toBe(403);
});
