// The participation gate at the four write handlers (R2, 2026-10-03): comment
// creation and like toggles on a Verse post need VerseReadable (else the
// route's own 404) AND participant(V,R) (else the existing V2 403
// VERSE_MEMBERSHIP_REQUIRED), decided before anything is written, and the V2
// like is recorded under the seat's persona. `mainPostAccess` is mocked here;
// the real rule runs in `verseReadRule.pgproof.mjs`.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => {
  // `shared/supabaseAdmin.js` builds a client at import; it is never called here.
  process.env.SUPABASE_URL ||= 'http://participation-gate.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'participation-gate-not-a-key';
  return { post: null, seat: null, writes: [], order: [] };
});
const writer = vi.hoisted(() => (table) => {
  const query = {
    select() { return query; }, eq() { return query; }, is() { return query; }, order() { return query; }, limit() { return query; },
    maybeSingle: async () => ({ data: table === 'rora_posts' ? { like_count: 1 } : null, error: null }),
    single: async () => ({ data: { id: 900, post_id: 1, text: 'x', created_at: 'now', parent_comment_id: null }, error: null }),
    insert(row) { state.writes.push({ table, row }); state.order.push(`write:${table}`); return query; },
    delete() { state.writes.push({ table, row: 'delete' }); return query; },
    then(resolve) { return Promise.resolve({ data: null, error: null }).then(resolve); },
  };
  return query;
});
vi.mock('../shared/db.js', () => ({ supabase: { from: writer, rpc: async () => ({ data: null, error: null }) } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({
  accessiblePostReference: vi.fn(async () => { state.order.push('read'); return state.post; }),
  versePostParticipation: vi.fn(async () => { state.order.push('seat'); return state.seat; }),
  verseMembershipRequired: (post) => ({ error: 'You must join this verse to interact with its content.', code: 'VERSE_MEMBERSHIP_REQUIRED', verseType: post?.verse_type ?? null }),
}));
vi.mock('../roraArch/models/mainContentModel.js', () => ({
  toggleLike: vi.fn(async () => { state.order.push('write:like'); return { liked: true, like_count: 1 }; }),
  createInteraction: vi.fn(async () => { state.order.push('write:comment'); return { id: 901, created_at: 'now' }; }),
}));
vi.mock('../roraArch/services/inboxService.js', () => ({
  emitPostLiked: async () => {}, emitPostUnliked: async () => {}, emitCommentCreated: async () => {},
  emitMentionsFromText: async () => {}, emitContentShared: async () => {}, emitVersePostShared: async () => {},
}));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  moderateComment: async () => {}, moderateMainPost: async () => {}, filterPosts: async (rows) => rows,
  filterSinglePost: async (row) => row, filterComments: async (rows) => rows,
}));

const content = await import('../roraArch/services/mainContentService.js');
const feed = await import('../roraArch/services/feedInteractionService.js');

const VERSE_POST = { id: 1, user_id: 2, verse_type: 'self_verse', verse_id: '11', post_type: 'post', metadata: {} };
function call(handler, body = {}) {
  const user = { id: 5, username: 'viewer', name: 'Viewer' };
  const res = { statusCode: 200 };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (value) => { res.body = value; return res; };
  return handler({ session: { user }, user, params: { postId: '1' }, body, headers: {}, get: () => null }, res).then(() => res);
}
const REFUSAL = { error: 'You must join this verse to interact with its content.', code: 'VERSE_MEMBERSHIP_REQUIRED', verseType: 'self_verse' };

beforeEach(() => { state.post = VERSE_POST; state.seat = { participant: false, subaccountId: null }; state.writes = []; state.order = []; });

describe.each([
  ['V1 like', () => content.toggleLike, {}],
  ['V1 comment', () => content.createInteraction, { text: 'hello' }],
  ['V2 like', () => feed.toggleLikeV2, {}],
  ['V2 comment', () => feed.createInteractionV2, { text: 'hello' }],
])('%s', (_, handler, body) => {
  test('a reader without a seat gets 403 VERSE_MEMBERSHIP_REQUIRED and nothing is written', async () => {
    const res = await call(handler(), body);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual(REFUSAL);
    expect(state.order).toEqual(['read', 'seat']);
    expect(state.writes).toEqual([]);
  });
  test('a post the rule refuses answers the route\'s 404 before any seat is consulted', async () => {
    state.post = null;
    const res = await call(handler(), body);
    expect(res.statusCode).toBe(404);
    expect(state.order).toEqual(['read']);
  });
});

test('a seated V2 like is recorded under the persona the seat names, after the gate', async () => {
  state.seat = { participant: true, subaccountId: 51 };
  const res = await call(feed.toggleLikeV2);
  expect(res.statusCode).toBe(200);
  expect(res.body).toMatchObject({ liked: true, subaccountId: 51 });
  expect(state.writes).toEqual([{ table: 'rora_post_likes', row: { post_id: 1, user_id: 5, verse_subaccount_id: 51 } }]);
  expect(state.order.slice(0, 3)).toEqual(['read', 'seat', 'write:rora_post_likes']);
});

test('a seated V1 like and comment go through to the model', async () => {
  state.seat = { participant: true, subaccountId: 51 };
  expect((await call(content.toggleLike)).statusCode).toBe(200);
  expect((await call(content.createInteraction, { text: 'hello' })).statusCode).toBe(201);
  expect(state.order).toEqual(['read', 'seat', 'write:like', 'read', 'seat', 'write:comment']);
});
