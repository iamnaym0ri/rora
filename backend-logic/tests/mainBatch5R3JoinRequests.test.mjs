// MAIN-B5 round 3 (C5-3.04, B5-3.04.2-04.6; owner answers B1-B5, E1): the
// join-request flow at the API, with the REAL routes' handlers, the REAL join
// request, inbox, block, first-generation and membership code over isolated
// in-memory rows. Fixtures: the requester, the author (owner), another member,
// a non-member and a blocked user. Only the transport edges are stubbed
// (containment state, the outreach guard, verse metadata, push enqueue, owner
// audit, the hub cache). Nothing real is read, written or sent.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, contained: new Set(), hidden: new Set(), audit: [], invalidated: [], identityFails: false, identityGate: null, identityEntered: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../verseSupportArch/verseContainmentGate.js', async (importOriginal) => ({ ...(await importOriginal()),
  containmentFor: async (verseId) => (h.contained.has(Number(verseId)) ? { state: 'restricted', contained: true } : { state: 'normal', contained: false }),
  refuseIfContained: async (res, verseId) => {
    if (!h.contained.has(Number(verseId))) return false;
    res.status(451).json({ error: 'verse_contained', state: 'restricted' });
    return true;
  },
  containedVerseIds: async () => new Set([...h.contained].map(String)) }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  hidesVerse: async () => false, filterRows: async (rows) => rows, exclusion: async () => ({ ids: new Set(), slugs: new Set() }) } }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', async (importOriginal) => ({ ...(await importOriginal()),
  getVerseMetadata: async (key) => ({ aesthetics: { verseKey: 'aesthetics', status: 'beta', fontClass: 'verse-font-aesthetics' },
    tech: { verseKey: 'tech', status: 'coming_soon', fontClass: 'verse-font-tech' } })[key] || null }));
vi.mock('../pushArch/pushDispatchService.js', () => ({ enqueueForInboxEvent: async () => null }));
vi.mock('../verseArch/controlPlane/ownerAuditService.js', () => ({ OWNER_AUDIT_ACTIONS: { MEMBER_JOINED: 'member_joined' },
  recordOwnerAuditEvent: async (event) => { h.audit.push(event); } }));
vi.mock('../roraArch/services/recommendationService.js', async (importOriginal) => ({ ...(await importOriginal()),
  invalidateSnapshotCache: (userId) => { h.invalidated.push(Number(userId)); } }));
vi.mock('../verseArch/selfVerse/selfVerseIdentity.js', async (importOriginal) => ({ ...(await importOriginal()),
  // The identity RPC's rule, as the live function reads (2026-10-20): a banned
  // membership raises; otherwise one persona and one active membership.
  createSelfVerseIdentity: async (user, verse, role) => {
    // iMac review #496: an injectable pause at the identity boundary, for overlap.
    if (h.identityGate) { h.identityEntered(); await h.identityGate; }
    if (h.identityFails) throw Object.assign(new Error('identity unavailable'), { code: 'XX000' });
    const t = h.store.tables;
    const prior = (t.verse_memberships ||= []).find((m) => m.verse_id === verse.verse_id && m.user_id === user.id);
    if (prior?.status === 'banned') throw Object.assign(new Error('self verse membership is banned'), { code: 'P0001' });
    const sub = { id: 9000 + user.id, user_id: user.id, verse_id: verse.verse_id, versetype: verse.template_key, profiledata: { username: user.username } };
    (t.verse_sub_accounts ||= []).push(sub);
    if (prior) Object.assign(prior, { status: 'active', subaccount_id: sub.id, role });
    else t.verse_memberships.push({ id: 7000 + user.id, verse_id: verse.verse_id, user_id: user.id, role, subaccount_id: sub.id, status: 'active' });
    return sub;
  } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const joinRequests = await import('../roraArch/services/verseJoinRequestService.js');
const { handleInboxAction, getInbox } = await import('../roraArch/services/inboxService.js');

const AUTHOR = 28, MEMBER = 30, REQUESTER = 41, STRANGER = 52, BLOCKED = 63;
const INVITE_ONLY = 404, PUBLIC = 405, FIRST_GEN = 11, TECH = 2, AESTHETIC = 1;
const users = { [AUTHOR]: 'fixture_author', [MEMBER]: 'fixture_member', [REQUESTER]: 'fixture_requester', [STRANGER]: 'fixture_stranger', [BLOCKED]: 'fixture_blocked' };
const recipeVerse = (name) => ({ name, manifest: { recipe: { key: 'reader' }, runtime: { defaultSurface: 'shelf' } } });

function seed() {
  h.contained = new Set(); h.audit = []; h.invalidated = []; h.identityFails = false; h.identityGate = null; h.identityEntered = null;
  h.store = createMemoryTables({
    rora: Object.entries(users).map(([id, username]) => ({ id: Number(id), username, name: username.replace('fixture_', '') })),
    user_profiles: [{ user_id: REQUESTER, profile_picture: '/media/requester.jpg', banner_picture: null, bio: 'hi' }],
    verses: [
      // The card query's projected font alias is seeded directly (the memory double ignores select aliases).
      { verse_id: INVITE_ONLY, owner_user_id: AUTHOR, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: recipeVerse('MY LIBLARY'), designFontDisplay: '"Source Serif Pro", Georgia, serif' },
      { verse_id: PUBLIC, owner_user_id: AUTHOR, slug: 'open-room', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, compiled_payload: recipeVerse('Open Room') },
      { verse_id: FIRST_GEN, owner_user_id: AUTHOR, slug: 'phase8-intimate-1775434347968', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: { name: 'Phase 8 Intimate' } },
      { verse_id: TECH, owner_user_id: null, slug: 'tech', template_key: 'tech', visibility: 'invite_only', status: 'active', is_predefined: true, compiled_payload: { name: 'Tech Verse' } },
      { verse_id: AESTHETIC, owner_user_id: null, slug: 'aesthetics', template_key: 'aesthetics', visibility: 'public', status: 'active', is_predefined: true, compiled_payload: { name: 'Aesthetics Verse' } },
    ],
    verse_recipe_instances: [{ verse_id: INVITE_ONLY, recipe_key: 'reader', status: 'active' }, { verse_id: PUBLIC, recipe_key: 'reader', status: 'active' }],
    verse_memberships: [{ id: 1, verse_id: INVITE_ONLY, user_id: MEMBER, role: 'member', subaccount_id: 501, status: 'active' }],
    verse_sub_accounts: [{ id: 501, user_id: MEMBER, verse_id: INVITE_ONLY, versetype: 'aesthetic_club' },
      { id: 502, user_id: MEMBER, verse_id: null, versetype: 'tech', deactivated_at: null, purged_at: null }],
    user_blocks: [{ id: 1, user_id: AUTHOR, blocked_user_id: BLOCKED, kind: 'block' }],
    verse_join_requests: [],
    inbox_events: [],
  }, { rpc: {
    account_content_hidden_v1: ({ p_user_id }) => h.hidden.has(Number(p_user_id)),
    // D12 accept_verse_join_request_v1, by its SQL's rules (proved for real in
    // tests/mainBatch5R3AcceptJoinRequest.pgproof.mjs): the call may arrive late
    // (the review's pause point), then under the row lock it acts only for the
    // attempt that still holds the request and the current owner; the
    // membership and "done" commit together, and a raise commits nothing.
    accept_verse_join_request_v1: async ({ p_request_id, p_attempt, p_owner_user_id, p_profiledata }, tables) => {
      if (h.identityGate) { h.identityEntered(); await h.identityGate; }
      const request = tables.verse_join_requests.find((row) => Number(row.id) === Number(p_request_id));
      if (!request) return { outcome: 'missing' };
      const acceptance = request.metadata?.acceptance || {};
      if (request.status !== 'approved' || acceptance.state !== 'in_progress' || acceptance.attempt !== p_attempt) {
        return { outcome: 'superseded', status: request.status, acceptance: acceptance.state || null };
      }
      const verse = tables.verses.find((row) => Number(row.verse_id) === Number(request.verse_id));
      if (!verse || Number(verse.owner_user_id) !== Number(p_owner_user_id)) return { outcome: 'not_owner' };
      if (h.identityFails) throw Object.assign(new Error('identity unavailable'), { code: 'XX000' });
      const existed = (tables.verse_memberships || []).some((m) => m.verse_id === request.verse_id && m.user_id === request.requester_user_id
        && m.status === 'active' && m.subaccount_id);
      const prior = (tables.verse_memberships ||= []).find((m) => m.verse_id === request.verse_id && m.user_id === request.requester_user_id);
      if (prior?.status === 'banned') throw Object.assign(new Error('self verse membership is banned'), { code: 'P0001' });
      const sub = { id: 9000 + request.requester_user_id, user_id: request.requester_user_id, verse_id: request.verse_id, versetype: verse.template_key, profiledata: p_profiledata };
      (tables.verse_sub_accounts ||= []).push(sub);
      if (prior) Object.assign(prior, { status: 'active', subaccount_id: sub.id, role: 'member' });
      else tables.verse_memberships.push({ id: 7000 + request.requester_user_id, verse_id: request.verse_id, user_id: request.requester_user_id, role: 'member', subaccount_id: sub.id, status: 'active' });
      request.metadata = { ...request.metadata, acceptance: { ...acceptance, state: 'done', completedAt: new Date().toISOString() } };
      return { outcome: 'accepted', created: !existed, subaccountId: sub.id };
    },
  } });
}

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const id = Number(req.get('x-user'));
  req.user = { id, username: users[id], name: users[id], pfp: null };
  req.session = { user: req.user };
  next();
});
app.get('/verses/:verseId/join-request', joinRequests.getMyJoinRequest);
app.post('/verses/:verseId/join-request', joinRequests.createJoinRequest);
app.delete('/verses/:verseId/join-request', joinRequests.cancelJoinRequest);
app.post('/inbox/action', handleInboxAction);
app.get('/inbox', getInbox);

const as = (userId) => ({
  state: (verseId) => request(app).get(`/verses/${verseId}/join-request`).set('x-user', String(userId)),
  ask: (verseId) => request(app).post(`/verses/${verseId}/join-request`).set('x-user', String(userId)).send({}),
  cancel: (verseId) => request(app).delete(`/verses/${verseId}/join-request`).set('x-user', String(userId)),
  act: (eventId, action) => request(app).post('/inbox/action').set('x-user', String(userId)).send({ eventId, action }),
  inbox: () => request(app).get('/inbox').set('x-user', String(userId)),
});
const events = (filter = {}) => h.store.tables.inbox_events.filter((row) => Object.entries(filter).every(([k, v]) => row[k] === v));
const requestCard = () => events({ user_id: AUTHOR, event_type: 'verse_join_requested' }).at(-1);
const declineAt = (hoursAgo) => {
  const row = h.store.tables.verse_join_requests.at(-1);
  row.decided_at = new Date(Date.now() - hoursAgo * 3600_000).toISOString();
};

beforeEach(seed);

describe('preview join state (B5-3.04.2, E1)', () => {
  test('each kind of Verse and viewer gets its one state', async () => {
    expect((await as(STRANGER).state(INVITE_ONLY)).body).toMatchObject({ joinState: 'requestable', request: null, inDevelopment: false, firstGeneration: false });
    expect((await as(STRANGER).state(PUBLIC)).body.joinState).toBe('joinable');
    expect((await as(STRANGER).state(FIRST_GEN)).body).toMatchObject({ joinState: 'locked', firstGeneration: true });
    expect((await as(STRANGER).state(TECH)).body).toMatchObject({ joinState: 'in_development', inDevelopment: true });
    expect((await as(STRANGER).state(AESTHETIC)).body).toMatchObject({ joinState: 'joinable', inDevelopment: false });
    expect((await as(MEMBER).state(INVITE_ONLY)).body.joinState).toBe('member');
    // A Tech member (account 28's case): a member, but the Verse is in development.
    expect((await as(MEMBER).state(TECH)).body).toMatchObject({ joinState: 'member', inDevelopment: true });
    expect((await as(AUTHOR).state(INVITE_ONLY)).body.joinState).toBe('member');
  });
  test('a blocked viewer, a missing Verse and a contained Verse do not confirm anything', async () => {
    expect((await as(BLOCKED).state(INVITE_ONLY)).status).toBe(404);
    expect((await as(STRANGER).state(999)).status).toBe(404);
    h.contained.add(INVITE_ONLY);
    expect((await as(STRANGER).state(INVITE_ONLY)).status).toBe(451);
  });
});

describe('request, idempotent (B5-3.04.3, U4)', () => {
  test('the requester asks once; a retry returns the same request and reaches the author once', async () => {
    const first = await as(REQUESTER).ask(INVITE_ONLY);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ joinState: 'requested', request: { status: 'pending', verseId: INVITE_ONLY, requesterUserId: REQUESTER } });
    const again = await as(REQUESTER).ask(INVITE_ONLY);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ alreadyPending: true, joinState: 'requested', request: { id: first.body.request.id } });
    expect(h.store.tables.verse_join_requests).toHaveLength(1);
    expect(events({ event_type: 'verse_join_requested' })).toHaveLength(1);
    const card = requestCard();
    expect(card).toMatchObject({ user_id: AUTHOR, actor_id: REQUESTER, status: 'actionable', bucket: 'requests', actor_username: 'fixture_requester' });
    expect(card.action_payload).toMatchObject({ requestId: first.body.request.id, requesterId: REQUESTER, actions: ['approve', 'decline'] });
    expect((await as(REQUESTER).state(INVITE_ONLY)).body).toMatchObject({ joinState: 'requested', request: { status: 'pending' } });
  });
  test('refusals: owner, member, public, first generation, in development, Aesthetic, blocked, banned', async () => {
    expect((await as(AUTHOR).ask(INVITE_ONLY)).status).toBe(400);
    expect((await as(MEMBER).ask(INVITE_ONLY)).body.code).toBe('ALREADY_MEMBER');
    expect((await as(STRANGER).ask(PUBLIC)).body.code).toBe('VERSE_NOT_REQUESTABLE');
    expect((await as(STRANGER).ask(FIRST_GEN)).body).toMatchObject({ code: 'VERSE_LOCKED', error: 'This verse is locked' });
    expect((await as(STRANGER).ask(TECH)).body).toMatchObject({ code: 'VERSE_IN_DEVELOPMENT', error: 'This verse is in development. Coming soon.' });
    expect((await as(STRANGER).ask(AESTHETIC)).body.code).toBe('VERSE_NOT_REQUESTABLE');
    const blocked = await as(BLOCKED).ask(INVITE_ONLY);
    expect([blocked.status, blocked.body.code]).toEqual([403, 'join_request_refused']);
    h.store.tables.verse_memberships.push({ id: 2, verse_id: INVITE_ONLY, user_id: STRANGER, role: 'member', status: 'banned' });
    expect((await as(STRANGER).ask(INVITE_ONLY)).body.code).toBe('VERSE_LOCKED');
    expect((await as(STRANGER).state(INVITE_ONLY)).body.joinState).toBe('locked');
    expect(h.store.tables.verse_join_requests).toHaveLength(0);
    expect(events()).toHaveLength(0);
  });
});

describe('cancel (B5-3.04.3, owner answer B3)', () => {
  test('withdrawing takes the card out of the author\'s inbox; a second cancel is a no-op', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const cancelled = await as(REQUESTER).cancel(INVITE_ONLY);
    expect(cancelled.body).toEqual({ cancelled: true });
    expect(requestCard().status).toBe('dismissed');
    expect(h.store.tables.verse_join_requests[0].status).toBe('cancelled');
    expect((await as(REQUESTER).cancel(INVITE_ONLY)).body).toEqual({ cancelled: true, alreadyCancelled: true });
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('requestable');
    // The card is gone: the author can no longer act on it.
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(404);
  });
});

describe('accept = member at once (B5-3.04.4, 04.5, owner answer B1)', () => {
  test('only the author decides: another member and the requester cannot act on the card', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const card = requestCard();
    expect((await as(MEMBER).act(card.id, 'approve')).status).toBe(404);
    expect((await as(REQUESTER).act(card.id, 'approve')).status).toBe(404);
    expect(h.store.tables.verse_join_requests[0].status).toBe('pending');
  });
  test('Accept makes the requester a member immediately, tells them once, and needs no invitation', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const accepted = await as(AUTHOR).act(requestCard().id, 'approve');
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ resolved: true, action: 'approve', membershipCreated: true,
      requester: { userId: REQUESTER, username: 'fixture_requester' }, verse: { verse_id: INVITE_ONLY, name: 'MY LIBLARY' } });
    expect(accepted.body.invitationSent).toBeUndefined();
    expect(h.store.tables.verse_memberships.find((m) => m.user_id === REQUESTER)).toMatchObject({ verse_id: INVITE_ONLY, status: 'active', role: 'member' });
    expect(h.store.tables.verse_invites || []).toHaveLength(0);
    expect(events({ event_type: 'verse_invite_received' })).toHaveLength(0);
    expect(h.store.tables.verse_join_requests[0]).toMatchObject({ status: 'approved', decided_by_user_id: AUTHOR });
    const notice = events({ user_id: REQUESTER, event_type: 'verse_join_accepted' });
    expect(notice).toHaveLength(1);
    expect(notice[0]).toMatchObject({ message: 'MY LIBLARY invitation request accepted', actor_id: null, actor_username: null,
      actor_display_name: 'MY LIBLARY', bucket: 'social', status: 'unread', idempotency_key: `verse_join_accepted_${h.store.tables.verse_join_requests[0].id}` });
    expect(notice[0].nav_target).toMatchObject({ route: 'verse_preview', verseId: INVITE_ONLY, slug: 'my-liblary', verseName: 'MY LIBLARY' });
    expect(requestCard().status).toBe('resolved');
    expect(h.audit).toEqual([expect.objectContaining({ verseId: INVITE_ONLY, actorUserId: AUTHOR, targetId: String(REQUESTER),
      metadata: expect.objectContaining({ joinPath: 'join_request_accept' }) })]);
    expect(h.invalidated).toEqual([REQUESTER]);
    // The preview now reads Enter.
    expect((await as(REQUESTER).state(INVITE_ONLY)).body).toMatchObject({ joinState: 'member', request: null });
    // A second tap on the resolved card changes nothing.
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(404);
    expect(h.store.tables.verse_memberships.filter((m) => m.user_id === REQUESTER)).toHaveLength(1);
    // The requester's late cancel says they are a member.
    const late = await as(REQUESTER).cancel(INVITE_ONLY);
    expect([late.status, late.body.code, late.body.joinState]).toEqual([409, 'join_request_decided', 'member']);
  });
  test('U11: both inbox rows carry the Verse identity (name and native font) for the reader, read through the real inbox list', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const identity = { verseId: INVITE_ONLY, name: 'MY LIBLARY', fontClass: null, nativeFontFamily: '"Source Serif Pro", Georgia, serif' };
    const ownerRows = (await as(AUTHOR).inbox()).body.events;
    expect(ownerRows.find((e) => e.event_type === 'verse_join_requested').verse_identity).toEqual(identity);
    await as(AUTHOR).act(requestCard().id, 'approve');
    const mine = (await as(REQUESTER).inbox()).body.events;
    const notice = mine.find((e) => e.event_type === 'verse_join_accepted');
    expect(notice).toMatchObject({ message: 'MY LIBLARY invitation request accepted', verse_identity: identity });
    expect(notice.verse_identity).not.toHaveProperty('description');
  });
  test('a failed membership write hands the request back to the author; Accept then works', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    h.identityFails = true;
    const failed = await as(AUTHOR).act(requestCard().id, 'approve');
    expect([failed.status, failed.body.code]).toEqual([503, 'join_request_accept_failed']);
    expect(h.store.tables.verse_join_requests[0]).toMatchObject({ status: 'pending', decided_at: null });
    expect(requestCard().status).toBe('actionable');
    expect(events({ event_type: 'verse_join_accepted' })).toHaveLength(0);
    h.identityFails = false;
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).body.membershipCreated).toBe(true);
  });
  test('a block made after the ask hides the card from the author: nothing can be accepted', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    h.store.tables.user_blocks.push({ id: 2, user_id: REQUESTER, blocked_user_id: AUTHOR, kind: 'block' });
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(404);
    expect(h.store.tables.verse_memberships.find((m) => m.user_id === REQUESTER)).toBeUndefined();
    expect(events({ user_id: REQUESTER })).toHaveLength(0);
  });
  test('an ask that can no longer become a membership (account hidden, or banned since) closes silently', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    h.hidden.add(REQUESTER);
    const refused = await as(AUTHOR).act(requestCard().id, 'approve');
    h.hidden.delete(REQUESTER);
    expect([refused.status, refused.body.code]).toEqual([409, 'join_request_unavailable']);
    expect(h.store.tables.verse_join_requests[0].status).toBe('declined');
    expect(h.store.tables.verse_memberships.find((m) => m.user_id === REQUESTER)).toBeUndefined();
    expect(events({ user_id: REQUESTER })).toHaveLength(0);
    expect(requestCard().status).toBe('dismissed');
  });
  test('a contained Verse admits no one: the card stays for later and nothing is decided', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    h.contained.add(INVITE_ONLY);
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(451);
    expect(h.store.tables.verse_join_requests[0].status).toBe('pending');
    expect(requestCard().status).toBe('actionable');
  });
});

describe('decline is silent, with a cool-down (B5-3.04.4, owner answer B2)', () => {
  test('the card disappears, the requester is not notified and still reads "Request sent"', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const declined = await as(AUTHOR).act(requestCard().id, 'decline');
    expect(declined.body).toEqual({ resolved: true, action: 'decline', dismissed: true });
    expect(requestCard().status).toBe('dismissed');
    expect(events({ user_id: REQUESTER })).toHaveLength(0);
    expect(events({ event_type: 'verse_join_declined' })).toHaveLength(0);
    const seen = (await as(REQUESTER).state(INVITE_ONLY)).body;
    expect(seen).toMatchObject({ joinState: 'requested', request: { status: 'pending', decidedAt: null } });
    expect(JSON.stringify(seen)).not.toMatch(/declin/);
  });
  test('asking again inside the cool-down creates nothing and reaches nobody; after it, a new ask reaches the author', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    await as(AUTHOR).act(requestCard().id, 'decline');
    declineAt(23);
    const again = await as(REQUESTER).ask(INVITE_ONLY);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ alreadyPending: true, joinState: 'requested', request: { status: 'pending' } });
    expect(h.store.tables.verse_join_requests).toHaveLength(1);
    expect(events({ event_type: 'verse_join_requested' })).toHaveLength(1);
    declineAt(25);
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('requestable');
    expect((await as(REQUESTER).ask(INVITE_ONLY)).status).toBe(201);
    expect(events({ event_type: 'verse_join_requested', status: 'actionable' })).toHaveLength(1);
  });
  test('cancelling a silently declined ask reads as withdrawn, and asking again reads as sent, still silently', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    await as(AUTHOR).act(requestCard().id, 'decline');
    expect((await as(REQUESTER).cancel(INVITE_ONLY)).body).toEqual({ cancelled: true });
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('requestable');
    expect(h.store.tables.verse_join_requests[0].status).toBe('declined');
    expect((await as(REQUESTER).ask(INVITE_ONLY)).body).toMatchObject({ alreadyPending: true, joinState: 'requested' });
    expect(h.store.tables.verse_join_requests).toHaveLength(1);
    expect(events({ event_type: 'verse_join_requested' })).toHaveLength(1);
  });
});

// iMac review #496 R1 (U4): Accept is one reconcilable operation. The first
// test is the iMac's own fixture (pending request + overlapping Accept + a
// failed membership write), with the outcomes it requires asserted.
describe('R1: an Accept in progress is reconcilable, never consumed', () => {
  const holdIdentity = () => {
    let release;
    const entered = new Promise((resolve) => { h.identityEntered = resolve; });
    h.identityGate = new Promise((resolve) => { release = resolve; });
    return { entered, release: () => { h.identityGate = null; release(); } };
  };
  const membership = () => h.store.tables.verse_memberships.filter((m) => m.user_id === REQUESTER);

  test('overlap: the duplicate Accept is told "in progress"; the failed attempt hands back a pending request and an actionable card; retry succeeds', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const gate = holdIdentity();
    h.identityFails = true;
    const first = as(AUTHOR).act(requestCard().id, 'approve').then((r) => r);
    await gate.entered;
    // During the attempt: the requester still reads "requested", cannot cancel
    // or re-ask around it, and the duplicate Accept consumes nothing.
    expect((await as(REQUESTER).state(INVITE_ONLY)).body).toMatchObject({ joinState: 'requested', request: { status: 'pending', decidedAt: null } });
    const cancel = await as(REQUESTER).cancel(INVITE_ONLY);
    expect([cancel.status, cancel.body.code, cancel.body.joinState]).toEqual([409, 'join_request_accept_in_progress', 'requested']);
    expect((await as(REQUESTER).ask(INVITE_ONLY)).body).toMatchObject({ alreadyPending: true, joinState: 'requested' });
    const duplicate = await as(AUTHOR).act(requestCard().id, 'approve');
    expect([duplicate.status, duplicate.body.code]).toEqual([409, 'join_request_accept_in_progress']);
    expect(requestCard().status).toBe('actionable');
    gate.release();
    const failed = await first;
    expect([failed.status, failed.body.code]).toEqual([503, 'join_request_accept_failed']);
    expect(h.store.tables.verse_join_requests).toHaveLength(1);
    expect(h.store.tables.verse_join_requests[0]).toMatchObject({ status: 'pending', decided_at: null, decided_by_user_id: null });
    expect(h.store.tables.verse_join_requests[0].metadata.acceptance).toBeUndefined();
    expect(requestCard().status).toBe('actionable');
    expect(membership()).toHaveLength(0);
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('requested');
    h.identityFails = false;
    const retry = await as(AUTHOR).act(requestCard().id, 'approve');
    expect([retry.status, retry.body.membershipCreated]).toEqual([200, true]);
    expect(membership()).toHaveLength(1);
    expect(h.store.tables.verse_join_requests[0].metadata.acceptance).toMatchObject({ state: 'done' });
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(1);
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('member');
  });

  test('overlap that succeeds: the duplicate waits ("in progress"), then the card resolves once with one notice', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const gate = holdIdentity();
    const first = as(AUTHOR).act(requestCard().id, 'approve').then((r) => r);
    await gate.entered;
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(409);
    gate.release();
    expect((await first).body.membershipCreated).toBe(true);
    expect(requestCard().status).toBe('resolved');
    expect(membership()).toHaveLength(1);
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(1);
  });

  const strandedAcceptance = (minutesAgo) => {
    const row = h.store.tables.verse_join_requests[0];
    Object.assign(row, { status: 'approved', decided_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), decided_by_user_id: AUTHOR,
      metadata: { ...row.metadata, acceptance: { state: 'in_progress', attempt: 'gone-attempt', startedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() } } });
  };

  test('an attempt that died after the membership committed is finished by the next Accept (status first): one notice, card resolved', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    strandedAcceptance(10);
    h.store.tables.verse_memberships.push({ id: 7999, verse_id: INVITE_ONLY, user_id: REQUESTER, role: 'member', subaccount_id: 9999, status: 'active' });
    const finished = await as(AUTHOR).act(requestCard().id, 'approve');
    expect(finished.body).toMatchObject({ resolved: true, reconciled: true, membershipCreated: false });
    expect(membership()).toHaveLength(1);
    expect(h.store.tables.verse_join_requests[0].metadata.acceptance).toMatchObject({ state: 'done', attempt: 'gone-attempt' });
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(1);
    expect(requestCard().status).toBe('resolved');
  });

  test('an attempt that died before the membership: inside its window the card waits; after it, the next Accept takes over and completes', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    strandedAcceptance(1);
    expect((await as(AUTHOR).act(requestCard().id, 'approve')).body.code).toBe('join_request_accept_in_progress');
    expect(requestCard().status).toBe('actionable');
    expect((await as(REQUESTER).state(INVITE_ONLY)).body.joinState).toBe('requested');
    strandedAcceptance(3);
    const taken = await as(AUTHOR).act(requestCard().id, 'approve');
    expect([taken.status, taken.body.membershipCreated]).toEqual([200, true]);
    expect(h.store.tables.verse_join_requests[0].metadata.acceptance.attempt).not.toBe('gone-attempt');
    expect(membership()).toHaveLength(1);
  });

  test('Decline cannot cut across an Accept in progress', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    strandedAcceptance(1);
    expect((await as(AUTHOR).act(requestCard().id, 'decline')).body.code).toBe('join_request_accept_in_progress');
    expect(h.store.tables.verse_join_requests[0].status).toBe('approved');
    expect(requestCard().status).toBe('actionable');
  });
});

// iMac review #496 R2: the requester reads the acceptance through the REAL v2
// inbox (filtering, identity and presentation), serialized as the API sends it.
test('R2: v2 presents "<Verse> invitation request accepted" as the Verse, with its identity, never the accepting owner', async () => {
  process.env.SESSION_SECRET ||= 'isolated-b5r3-inbox-test';
  await as(REQUESTER).ask(INVITE_ONLY);
  expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(200);
  const stored = events({ user_id: REQUESTER, event_type: 'verse_join_accepted' });
  const { listInboxV2, inboxConversationDeps } = await import('../roraArch/services/inboxConversationService.js');
  const result = await listInboxV2(REQUESTER, {}, { ...inboxConversationDeps,
    snapshot: async () => ({ events: stored, conversations: [], maxEventId: String(stored.at(-1).id), observedEventIds: stored.map((row) => String(row.id)) }) });
  const wire = JSON.parse(JSON.stringify(result));
  expect(wire.events).toHaveLength(1);
  expect(wire.events[0]).toMatchObject({ event_type: 'verse_join_accepted', message: 'MY LIBLARY invitation request accepted',
    actor_id: null, actor_username: null, actor_display_name: 'MY LIBLARY', actor_pfp: null, identityState: 'verse',
    verse_identity: { verseId: INVITE_ONLY, name: 'MY LIBLARY', fontClass: null, nativeFontFamily: '"Source Serif Pro", Georgia, serif' } });
  expect(wire.events[0].nav_target).toMatchObject({ route: 'verse_preview', verseId: INVITE_ONLY });
  const serialized = JSON.stringify(wire);
  expect(serialized).not.toMatch(/Unavailable account|unavailable account/);
  expect(serialized).not.toContain('fixture_author');
  expect(serialized).not.toContain('idempotency_key');
});

// iMac review #502 R1 regression, appended VERBATIM from
// docs/reports/main-batch5/ios/review-server-b05d31b0/takeover-case.mjs (ios/main-batch5 d6e21d86).
// Independent R1 re-review: a lease's age does not prove the old operation stopped.
test('review: an old acceptance cannot join after takeover fails and cancellation succeeds', async () => {
  await as(REQUESTER).ask(INVITE_ONLY);
  let releaseOld;
  const entered = new Promise(resolve => { h.identityEntered=resolve; });
  h.identityGate = new Promise(resolve => { releaseOld=resolve; });
  const old = as(AUTHOR).act(requestCard().id,'approve').then(r=>r);
  await entered;
  const row=h.store.tables.verse_join_requests[0];
  const oldAttempt=row.metadata.acceptance.attempt;
  // Same clock-age simulation as the supplied takeover test; old operation remains paused.
  row.metadata.acceptance.startedAt=new Date(Date.now()-3*60_000).toISOString();
  h.identityGate=null;
  h.identityFails=true;
  const takeover=await as(AUTHOR).act(requestCard().id,'approve');
  const afterTakeover={status:row.status,card:requestCard().status};
  const cancel=await as(REQUESTER).cancel(INVITE_ONLY);
  h.identityFails=false;
  releaseOld();
  const late=await old;
  const memberships=h.store.tables.verse_memberships.filter(m=>m.user_id===REQUESTER);
  const notices=events({user_id:REQUESTER,event_type:'verse_join_accepted'});
  process.stdout.write(JSON.stringify({probe:'late_acceptance_after_takeover_cancel',takeover:takeover.status,
    afterTakeover,cancel:cancel.status,cancelBody:cancel.body,late:late.status,lateBody:late.body,
    requestStatus:row.status,cardStatus:requestCard().status,memberships:memberships.length,notices:notices.length})+'\n');
  expect(takeover.status).toBe(503);
  expect(cancel.status).toBe(200);
  expect(row.status).toBe('cancelled');
  expect.soft(memberships,'revoked acceptance must not create a membership after cancellation').toHaveLength(0);
  expect.soft(notices,'revoked acceptance must not publish acceptance').toHaveLength(0);
  expect.soft(late.body.resolved,'stale attempt cannot claim completion').not.toBe(true);
});

// D12 boundaries around the review case: a late attempt after a NEWER attempt
// succeeded, a lost response, and ownership changing mid-accept.
describe('R1 follow-up (D12): only the attempt holding the request commits', () => {
  const pause = () => {
    let release;
    const entered = new Promise((resolve) => { h.identityEntered = resolve; });
    h.identityGate = new Promise((resolve) => { release = resolve; });
    return { entered, release: () => release() };
  };
  test('an old attempt that resumes after a newer attempt succeeded commits nothing and claims nothing; one membership, one notice', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const gate = pause();
    const old = as(AUTHOR).act(requestCard().id, 'approve').then((r) => r);
    await gate.entered;
    const row = h.store.tables.verse_join_requests[0];
    row.metadata.acceptance.startedAt = new Date(Date.now() - 3 * 60_000).toISOString();
    h.identityGate = null;
    const takeover = await as(AUTHOR).act(requestCard().id, 'approve');
    expect([takeover.status, takeover.body.membershipCreated]).toEqual([200, true]);
    gate.release();
    const late = await old;
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('join_request_superseded');
    expect(late.body.resolved).toBeUndefined();
    expect(h.store.tables.verse_memberships.filter((m) => m.user_id === REQUESTER)).toHaveLength(1);
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(1);
    expect(h.audit).toHaveLength(1);
  });
  test('a lost response: D12 committed, the card is still here; the next Accept finishes the notice and the card once (status first)', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const row = h.store.tables.verse_join_requests[0];
    Object.assign(row, { status: 'approved', decided_by_user_id: AUTHOR, decided_at: new Date().toISOString(),
      metadata: { ...row.metadata, acceptance: { state: 'done', attempt: 'committed-attempt', completedAt: new Date().toISOString() } } });
    h.store.tables.verse_memberships.push({ id: 7999, verse_id: INVITE_ONLY, user_id: REQUESTER, role: 'member', subaccount_id: 9999, status: 'active' });
    const finished = await as(AUTHOR).act(requestCard().id, 'approve');
    expect(finished.body).toMatchObject({ resolved: true, reconciled: true, alreadyDecided: 'approved', membershipCreated: false });
    expect(requestCard().status).toBe('resolved');
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(1);
    expect(h.store.tables.verse_memberships.filter((m) => m.user_id === REQUESTER)).toHaveLength(1);
  });
  test('ownership moving to someone else mid-accept: D12 commits nothing (not_owner); the request is handed back', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    const gate = pause();
    const first = as(AUTHOR).act(requestCard().id, 'approve').then((r) => r);
    await gate.entered;
    h.store.tables.verses.find((v) => v.verse_id === INVITE_ONLY).owner_user_id = MEMBER;
    gate.release();
    h.identityGate = null;
    const result = await first;
    expect([result.status, result.body.code]).toEqual([409, 'join_request_superseded']);
    expect(h.store.tables.verse_join_requests[0]).toMatchObject({ status: 'pending', decided_at: null });
    expect(h.store.tables.verse_memberships.filter((m) => m.user_id === REQUESTER)).toHaveLength(0);
    expect(events({ user_id: REQUESTER, event_type: 'verse_join_accepted' })).toHaveLength(0);
  });
});
