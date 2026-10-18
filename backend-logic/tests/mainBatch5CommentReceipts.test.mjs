// MAIN-B5 §1.4 (C5-1.4): receipted, idempotent comment edits and Profile Verse
// comment creates/edits, status-first. Real controllers, operation identity
// (keyed fingerprints) and status route over isolated rows; the database
// functions and the receipt trigger are emulated with the semantics proven in
// mainBatch5CommentReceipts.pgproof.mjs. Nothing real is written.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, moderated: 0, notified: 0, v2: true, columns: true }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../roraArch/services/mainPostAccess.js', async () => ({
  ...(await vi.importActual('../roraArch/services/mainPostAccess.js')),
  accessiblePostReference: async (id) => h.store.tables.rora_posts.find((post) => String(post.id) === String(id)) || null,
  versePostParticipation: async () => ({ participant: true, subaccountId: null }),
}));
vi.mock('../moderationArch/moderationHooks.js', async () => ({
  ...(await vi.importActual('../moderationArch/moderationHooks.js')),
  moderateComment: async () => { h.moderated += 1; },
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: { hidesVerse: async () => false, filterRows: async (rows) => rows, exclusionForOwner: async () => ({ all: false }) } }));
vi.mock('../roraArch/services/inboxService.js', async () => ({
  ...(await vi.importActual('../roraArch/services/inboxService.js')),
  emitVersePostCommented: async () => { h.notified += 1; }, emitVersePostReply: async () => { h.notified += 1; },
}));
vi.mock('../pushArch/pushEligibility.js', async () => ({ ...(await vi.importActual('../pushArch/pushEligibility.js')), subjectVisible: async () => true }));

process.env.RORA_VERIFIER_KEY_ACTIVE = 'b5';
process.env.RORA_VERIFIER_KEY_B5 = Buffer.alloc(32, 55).toString('base64');
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const mainContent = await import('../roraArch/services/mainContentService.js');
const profile = await import('../roraArch/services/profileVerseLibraryService.js');
const { getOperationResult } = await import('../roraArch/reliability/operationService.js');

const USER = 30;
const app = express(); app.use(express.json());
app.use((req, _res, next) => { req.session = { user: { id: USER, username: 'fixture_member', name: 'Member' } }; next(); });
app.patch('/content/:postId/interactions/:commentId', mainContent.editInteraction);
app.post('/profile/verses/:verseId/comments', profile.createComment);
app.patch('/profile/verses/:verseId/comments/:commentId', profile.editComment);
app.get('/actions/:kind/:operationId', getOperationResult);
const OP = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// The receipt semantics of mutate_owned_*_v2 and record_client_operation_v1.
function receiptExists(tables, userId, kind, op) {
  return tables.client_operation_receipts.some((r) => r.user_id === userId && r.kind === kind && r.operation_id === op);
}
function mutation(table, textKey, kind) {
  return async (args, tables) => {
    if (args.p_operation_id && receiptExists(tables, args.p_user_id, kind, args.p_operation_id)) return [{ outcome: 'receipt_exists', result: null }];
    const parentKey = table === 'rora_comments' ? 'post_id' : 'verse_id';
    const parentArg = table === 'rora_comments' ? args.p_post_id : args.p_verse_id;
    const row = tables[table].find((r) => r.id === args.p_comment_id && r[parentKey] === parentArg && r.user_id === args.p_user_id);
    if (!row) return [{ outcome: 'not_found', result: null }];
    const next = String((args.p_text ?? args.p_body) || '').trim();
    if (!next) return [{ outcome: table === 'rora_comments' ? 'invalid_text' : 'invalid_body', result: { ...row } }];
    row[textKey] = next; row.edited_at = new Date().toISOString();
    if (args.p_operation_id) tables.client_operation_receipts.push({ user_id: args.p_user_id, kind, operation_id: args.p_operation_id,
      request_hash: args.p_request_hash, result_id: row.id, created_at: new Date().toISOString() });
    return [{ outcome: 'updated', result: { ...row } }];
  };
}
function seed() {
  h.moderated = 0; h.notified = 0;
  const rpc = { mutate_owned_rora_comment_v1: mutation('rora_comments', 'text', null), mutate_owned_profile_verse_comment_v1: mutation('profile_verse_comments', 'body', null) };
  if (h.v2) Object.assign(rpc, { mutate_owned_rora_comment_v2: mutation('rora_comments', 'text', 'main_comment_edit'),
    mutate_owned_profile_verse_comment_v2: mutation('profile_verse_comments', 'body', 'profile_verse_comment_edit') });
  h.store = createMemoryTables({
    rora_posts: [{ id: 5, user_id: 28, verse_type: null, visibility: 'public', metadata: {} }],
    rora_comments: [{ id: 11, post_id: 5, user_id: USER, text: 'original', created_at: '2026-10-10T00:00:00Z' }],
    verses: [{ verse_id: 303, owner_user_id: USER, slug: 'my-liblary', status: 'active', is_predefined: false, publication: [{ audience: 'public', status: 'published' }] }],
    profile_verse_comments: [{ id: 21, verse_id: 303, user_id: USER, body: 'profile original', created_at: '2026-10-10T00:00:00Z' }],
    client_operation_receipts: [], client_operation_tombstones: [], rora: [{ id: USER, username: 'fixture_member', name: 'Member' }], user_profiles: [],
  }, { rpc, triggers: { profile_verse_comments: (row, tables) => {
    if (!h.columns && 'client_operation_id' in row) return { code: '42703', message: 'column "client_operation_id" does not exist' };
    if (!row.client_operation_id) return null;
    if (receiptExists(tables, row.user_id, 'profile_verse_comment', row.client_operation_id)) return { code: '23505', message: 'duplicate key' };
    tables.client_operation_receipts.push({ user_id: row.user_id, kind: 'profile_verse_comment', operation_id: row.client_operation_id,
      request_hash: row.client_request_hash, result_id: row.id, created_at: new Date().toISOString() });
    return null;
  } } });
}
beforeEach(() => { h.v2 = true; h.columns = true; seed(); });

describe('C5-1.4 comment edits', () => {
  test('a keyed edit commits once with a receipt; the retry returns the same committed comment and changes nothing', async () => {
    const first = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(1)).send({ text: 'edited once' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ committed: true, operationId: OP(1), interaction: { text: 'edited once' } });
    expect(first.body.replayed).toBeUndefined();
    const editedAt = h.store.tables.rora_comments[0].edited_at;
    const retry = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(1)).send({ text: 'edited once' });
    expect(retry.status).toBe(200);
    expect(retry.body).toMatchObject({ committed: true, replayed: true, operationId: OP(1), interaction: { text: 'edited once' } });
    expect(h.store.tables.rora_comments[0].edited_at).toBe(editedAt);
    expect(h.store.tables.client_operation_receipts).toHaveLength(1);
    expect(h.moderated).toBe(1);
  });

  test('status first: GET /actions/main_comment_edit/:op is 404 before, committed after; a different body under the same key is a conflict', async () => {
    expect((await request(app).get(`/actions/main_comment_edit/${OP(2)}`)).body).toEqual({ code: 'operation_not_found' });
    await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(2)).send({ text: 'status checked' });
    const status = await request(app).get(`/actions/main_comment_edit/${OP(2)}`);
    expect(status.body).toMatchObject({ state: 'committed', committed: true, operationId: OP(2), result: { interaction: { text: 'status checked' } } });
    const conflict = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(2)).send({ text: 'something else' });
    expect(conflict.status).toBe(409); expect(conflict.body.code).toBe('idempotency_conflict');
    expect(h.store.tables.rora_comments[0].text).toBe('status checked');
  });

  test('a later edit does not make the earlier operation look uncommitted', async () => {
    await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(3)).send({ text: 'first' });
    await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(4)).send({ text: 'second' });
    const replay = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(3)).send({ text: 'first' });
    expect(replay.body).toMatchObject({ committed: true, replayed: true });
    expect(h.store.tables.rora_comments[0].text).toBe('second');
  });

  test('without a key the edit is exactly as before; without the v2 function a keyed edit fails closed', async () => {
    const plain = await request(app).patch('/content/5/interactions/11').send({ text: 'unkeyed' });
    expect(plain.status).toBe(200); expect(plain.body.committed).toBeUndefined(); expect(plain.body.interaction.text).toBe('unkeyed');
    h.v2 = false; seed();
    const keyed = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', OP(5)).send({ text: 'needs a receipt' });
    expect(keyed.status).toBe(503); expect(keyed.body.code).toBe('reliable_operation_unavailable');
    expect(h.store.tables.rora_comments[0].text).toBe('original');
  });

  test('a malformed key is refused before anything changes', async () => {
    const bad = await request(app).patch('/content/5/interactions/11').set('Idempotency-Key', 'not-a-uuid').send({ text: 'x' });
    expect(bad.status).toBe(400); expect(bad.body.code).toBe('invalid_operation_identity');
    expect(h.store.tables.rora_comments[0].text).toBe('original');
  });
});

describe('C5-1.4 Profile Verse comments', () => {
  test('a keyed create inserts and notifies once; the retry returns that comment (200, replayed) without a second row', async () => {
    const first = await request(app).post('/profile/verses/303/comments').set('Idempotency-Key', OP(6)).send({ body: 'hello' });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ committed: true, operationId: OP(6), comment: { body: 'hello', isAuthor: true } });
    const retry = await request(app).post('/profile/verses/303/comments').set('Idempotency-Key', OP(6)).send({ body: 'hello' });
    expect(retry.status).toBe(200);
    expect(retry.body).toMatchObject({ committed: true, replayed: true, comment: { id: first.body.comment.id } });
    expect(h.store.tables.profile_verse_comments.filter((row) => row.body === 'hello')).toHaveLength(1);
    const status = await request(app).get(`/actions/profile_verse_comment/${OP(6)}`);
    expect(status.body).toMatchObject({ state: 'committed', result: { comment: { id: first.body.comment.id, body: 'hello' } } });
  });

  test('a keyed Profile edit receipts once and replays; the status route answers it', async () => {
    const first = await request(app).patch('/profile/verses/303/comments/21').set('Idempotency-Key', OP(7)).send({ body: 'profile edited' });
    expect(first.body).toMatchObject({ committed: true, comment: { body: 'profile edited' } });
    const retry = await request(app).patch('/profile/verses/303/comments/21').set('Idempotency-Key', OP(7)).send({ body: 'profile edited' });
    expect(retry.body).toMatchObject({ committed: true, replayed: true, comment: { body: 'profile edited' } });
    expect((await request(app).get(`/actions/profile_verse_comment_edit/${OP(7)}`)).body).toMatchObject({ state: 'committed', result: { comment: { id: 21 } } });
  });

  test('without the operation columns a keyed create fails closed and inserts nothing; unkeyed creates still work', async () => {
    h.columns = false; seed();
    const keyed = await request(app).post('/profile/verses/303/comments').set('Idempotency-Key', OP(8)).send({ body: 'needs columns' });
    expect(keyed.status).toBe(503); expect(keyed.body.code).toBe('reliable_operation_unavailable');
    expect(h.store.tables.profile_verse_comments.some((row) => row.body === 'needs columns')).toBe(false);
    const plain = await request(app).post('/profile/verses/303/comments').send({ body: 'unkeyed' });
    expect(plain.status).toBe(201); expect(plain.body.committed).toBeUndefined();
  });
});
