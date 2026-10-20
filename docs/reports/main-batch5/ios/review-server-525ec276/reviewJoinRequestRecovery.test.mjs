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
const { handleInboxAction } = await import('../roraArch/services/inboxService.js');

const AUTHOR = 28, MEMBER = 30, REQUESTER = 41, STRANGER = 52, BLOCKED = 63;
const INVITE_ONLY = 404, PUBLIC = 405, FIRST_GEN = 11, TECH = 2, AESTHETIC = 1;
const users = { [AUTHOR]: 'fixture_author', [MEMBER]: 'fixture_member', [REQUESTER]: 'fixture_requester', [STRANGER]: 'fixture_stranger', [BLOCKED]: 'fixture_blocked' };
const recipeVerse = (name) => ({ name, manifest: { recipe: { key: 'reader' }, runtime: { defaultSurface: 'shelf' } } });

function seed() {
  h.contained = new Set(); h.audit = []; h.invalidated = []; h.identityFails = false;
  h.store = createMemoryTables({
    rora: Object.entries(users).map(([id, username]) => ({ id: Number(id), username, name: username.replace('fixture_', '') })),
    user_profiles: [{ user_id: REQUESTER, profile_picture: '/media/requester.jpg', banner_picture: null, bio: 'hi' }],
    verses: [
      { verse_id: INVITE_ONLY, owner_user_id: AUTHOR, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: recipeVerse('MY LIBLARY') },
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
  }, { rpc: { account_content_hidden_v1: ({ p_user_id }) => h.hidden.has(Number(p_user_id)) } });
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

const as = (userId) => ({
  state: (verseId) => request(app).get(`/verses/${verseId}/join-request`).set('x-user', String(userId)),
  ask: (verseId) => request(app).post(`/verses/${verseId}/join-request`).set('x-user', String(userId)).send({}),
  cancel: (verseId) => request(app).delete(`/verses/${verseId}/join-request`).set('x-user', String(userId)),
  act: (eventId, action) => request(app).post('/inbox/action').set('x-user', String(userId)).send({ eventId, action }),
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

// Independent iMac review probe. Only the existing synthetic identity boundary is delayed.
describe('review: in-flight acceptance and retry recovery', () => {
  test('a duplicate Accept cannot consume the author card while the first membership attempt fails', async () => {
    await as(REQUESTER).ask(INVITE_ONLY);
    let releaseIdentity;
    const entered = new Promise(resolve => { h.identityEntered = resolve; });
    h.identityGate = new Promise(resolve => { releaseIdentity = resolve; });
    h.identityFails = true;
    const first = as(AUTHOR).act(requestCard().id, 'approve').then(result => result);
    await entered;
    const interim = await as(REQUESTER).state(INVITE_ONLY);
    const second = await as(AUTHOR).act(requestCard().id, 'approve');
    releaseIdentity();
    const failed = await first;
    h.identityGate = null; h.identityFails = false;
    const retry = await as(AUTHOR).act(requestCard().id, 'approve');
    process.stdout.write(JSON.stringify({probe:'in_flight_accept', interim:interim.body.joinState,
      duplicateStatus:second.status, duplicateBody:second.body, firstStatus:failed.status,
      requestStatus:h.store.tables.verse_join_requests[0].status, cardStatus:requestCard().status,
      retryStatus:retry.status, membershipPresent:h.store.tables.verse_memberships.some(m=>m.user_id===REQUESTER)})+'\n');
    expect.soft(requestCard().status, 'a failed accept must retain an actionable card').toBe('actionable');
    expect.soft(interim.body.joinState, 'the ask remains in progress until membership commits').toBe('requested');
    expect(retry.status, 'owner can retry a known failed membership attempt').toBe(200);
  });
});

// Exercise the current v2 reader, not just the persisted notification.
test('review: requester sees the accepted message in the v2 inbox without revealing the owner', async () => {
  process.env.SESSION_SECRET = 'isolated-review-inbox-test';
  await as(REQUESTER).ask(INVITE_ONLY);
  expect((await as(AUTHOR).act(requestCard().id, 'approve')).status).toBe(200);
  const stored = events({user_id:REQUESTER, event_type:'verse_join_accepted'});
  const { listInboxV2, inboxConversationDeps } = await import('../roraArch/services/inboxConversationService.js');
  const result = await listInboxV2(REQUESTER, {}, {...inboxConversationDeps,
    snapshot: async () => ({ events:stored, conversations:[], maxEventId:String(stored.at(-1).id), observedEventIds:stored.map(row=>String(row.id)) }),
  });
  process.stdout.write(JSON.stringify({probe:'accepted_v2', storedMessage:stored[0].message,
    returnedMessage:result.events[0]?.message, actorDisplayName:result.events[0]?.actor_display_name,
    identityState:result.events[0]?.identityState, nav:result.events[0]?.nav_target})+'\n');
  expect(result.events).toHaveLength(1);
  expect(result.events[0].actor_id).toBeNull();
  expect(result.events[0].message).toBe('MY LIBLARY invitation request accepted');
});

test('review: request identity/status stays scoped and ownership is checked again', async () => {
  await as(REQUESTER).ask(INVITE_ONLY);
  for (const viewer of [MEMBER,STRANGER]) {
    const status = await as(viewer).state(INVITE_ONLY);
    expect(status.status).toBe(200);
    expect(status.body.request).toBeNull();
    expect(JSON.stringify(status.body)).not.toContain('requesterUserId');
  }
  expect((await as(BLOCKED).state(INVITE_ONLY)).status).toBe(404);
  for (const viewer of [MEMBER,REQUESTER,STRANGER,BLOCKED]) {
    expect((await as(viewer).act(requestCard().id,'approve')).status).toBe(404);
  }
  h.store.tables.verses.find(v=>v.verse_id===INVITE_ONLY).owner_user_id=MEMBER;
  expect((await as(AUTHOR).act(requestCard().id,'approve')).status).toBe(403);
  expect(h.store.tables.verse_join_requests[0].status).toBe('pending');
  expect(events({user_id:REQUESTER})).toHaveLength(0);
});
