/** Real Main router + current-schema PostgREST. Synthetic sessions replace
 * sign-in only; age is derived from fixture account rows. All list, profile,
 * relationship, lifecycle, moderation, media and deletion authorities are real.
 * RORA_PROOF_STATE=/abs/state.json RORA_PROOF_EVIDENCE=/abs/receipt.json
 * node --experimental-test-module-mocks --test tests/profileMainPosts.pgproof.mjs
 */
import { before, after, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { startMessagesProofStack } from './helpers/messagesProofStack.mjs';
import { proofEnvironment, mockRequireAuth, startMessagesApp, proofPeople, proofProvenance } from './helpers/messagesProofApp.mjs';

let stack, app, owner, friend, other, minor, authorId, mediaAuthority, failedPath;
const users = {}, posts = {};
const evidence = { ...proofProvenance(), at: new Date().toISOString(), tier: 'real router/current-schema PostgREST; synthetic sessions and accounts', cases: [] };
const q = (sql, args = []) => stack.query(sql, args);
const one = async (sql, args) => (await q(sql, args))[0];
const record = (name, details = {}) => evidence.cases.push({ name, pass: true, ...details });
async function request(cookie, method, path, body) {
  const response = await fetch(`${app.base}/rora/main${path}`, { method, headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
async function session(userId) {
  const response = await fetch(`${app.base}/test/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId }) });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  return (method, path, body) => request(cookie, method, path, body);
}
const path = (query = '', id = authorId) => `/profile/${id}/posts${query ? `?${query}` : ''}`;
const ids = response => response.body.items.map(item => Number(item.id));
async function seedPost(key, { visibility = 'public', classification = 'general', state = null, verse = false, media = false, userId = authorId, timestamp = '2026-10-05T12:00:00.123456' } = {}) {
  const objectId = media ? randomUUID() : null;
  const objectKey = `profile-posts-proof/${key}.jpg`;
  const url = `https://storage.profile-posts.invalid/storage/v1/object/public/rora-media/${objectKey}`;
  if (media) await q("insert into owned_media_objects(id,bucket,object_key,owner_user_id,provenance,legacy_urls) values($1,'rora-media',$2,$3,'upload',array[$4])", [objectId, objectKey, userId, url]);
  const row = await one("insert into rora_posts(user_id,post_type,text_content,verse_type,verse_id,scope,visibility,media,metadata,created_at) values($1,'post',$2,$3,$4,$5,$6,$7,$8,$9::timestamp) returning id", [userId, `Synthetic ${key}`, verse ? 'aesthetics' : null, verse ? 'aesthetics' : null, verse ? 'verse' : 'shell', visibility,
    JSON.stringify({ caption: `Caption ${key}`, visualMedia: media ? [url] : [] }), JSON.stringify({ contentClassification: classification, ...(media ? { storageObjects: [{ bucket: 'rora-media', objectKey }] } : {}) }), timestamp]);
  posts[key] = { id: Number(row.id), objectId };
  // The real DB rejects author-written classification. Rehearse the recorded
  // outcome using the guarded moderator writer context, as existing proofs do.
  await q('begin');
  await q("select set_config('rora.enforced_classification_writer','moderation',true)");
  await q("update rora_posts set metadata=jsonb_set(metadata,'{contentClassification}',to_jsonb($2::text)) where id=$1", [row.id, classification]);
  await q('commit');
  if (state) await q("insert into moderation_subject_state(subject_type,subject_id,owner_user_id,origin_architecture,visibility_state,decision_state,metadata) values('post',$1,$2,'main',$3,$4,$5)", [String(row.id), userId, state, ['quarantined', 'soft_hidden'].includes(state) ? 'pending_review' : 'actioned', JSON.stringify({ publicationGate: { holdReason: 'fixture_review' } })]);
  return posts[key];
}

before(async () => {
  for (const name of Object.keys(process.env)) if (/SUPABASE|DATABASE|REDIS|EMBED|VISION|SESSION|BUNNY|FIREBASE|APNS|SENTRY|CLOUDFLARE/i.test(name)) delete process.env[name];
  process.env.DOTENV_CONFIG_PATH = '/nonexistent/profile-posts-proof.env';
  stack = await startMessagesProofStack({ state: process.env.RORA_PROOF_STATE, database: 'msg_profile_main_posts', productionState: false, migrations: ['TRACK_B_2026-10-05_main_content_delete.sql'] });
  await proofEnvironment(stack);
  process.env.RORA_TRUSTED_STORAGE_ORIGINS = 'https://storage.profile-posts.invalid';
  const actualFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input?.url || input));
    if (failedPath && url.origin === stack.supabaseUrl && url.pathname === `/rest/v1/${failedPath}`) {
      return new Response(JSON.stringify({ code: 'fixture_unavailable', message: 'Synthetic required lookup failure' }), { status: 503, headers: { 'content-type': 'application/json' } });
    }
    return actualFetch(input, init);
  };
  mockRequireAuth(mock);
  const { viewerEligibility } = await import('../roraArch/contracts/contentEligibility.js');
  app = await startMessagesApp({ beforeRouters(app) { app.use(async (req, res, next) => {
    if (req.session?.user?.id) req.viewerEligibility = viewerEligibility(await one('select birth_date::text from rora where id=$1', [req.session.user.id]));
    next();
  }); } });
  const people = proofPeople(stack, { firstPerson: 9510001 });
  for (const key of ['author', 'friend', 'other', 'minor', 'bulk']) users[key] = await people.person(`profile-${key}`);
  authorId = users.author;
  await q("update rora set birth_date='2009-01-01' where id=$1", [users.minor]);
  await q("insert into rora_main_settings(user_id,settings) values($1,'{\"privacy\":{\"profileVisibility\":\"public\"}}')", [authorId]);
  await q("insert into user_profiles(user_id,privacy_settings) values($1,'{}')", [authorId]);
  await q('insert into friends(user_id,friend_id) values($1,$2),($2,$1)', [authorId, users.friend]);
  await q("insert into media_trusted_origins(origin,storage_origin,api_origin) values('https://storage.profile-posts.invalid',true,false)");
  owner = await session(authorId); friend = await session(users.friend); other = await session(users.other); minor = await session(users.minor);
  await seedPost('public', { media: true }); await seedPost('friends', { visibility: 'followers' }); await seedPost('private', { visibility: 'private', media: true });
  await seedPost('mature', { classification: 'mature' }); await seedPost('prohibited', { classification: 'prohibited', media: true });
  await seedPost('held', { state: 'soft_hidden', media: true }); await seedPost('quarantined', { state: 'quarantined' }); await seedPost('removed', { state: 'removed', media: true });
  await seedPost('verse', { verse: true });
  mediaAuthority = await import('../mediaArch/ownedMedia.js');
});
after(async () => {
  if (process.env.RORA_PROOF_EVIDENCE) writeFileSync(process.env.RORA_PROOF_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n');
  app?.close(); await stack?.stop();
});

test('authenticated bounded profile route validates cursor/id/limit; missing profiles 404', async () => {
  assert.equal((await request(null, 'GET', path())).status, 401);
  for (const suffix of ['limit=0', 'limit=41', 'limit=2x', 'before=garbage', 'before=2026-10-05T12:00:00%7C1,or(id.gt.0)', 'since=x', 'authorUserId=1']) assert.equal((await owner('GET', path(suffix))).status, 400, suffix);
  assert.equal((await owner('GET', path('', '1x'))).status, 400);
  assert.equal((await owner('GET', path('', 999999999))).status, 404);
  record('unauthenticated401 invalid400 missing404');
});
test('fresh owner session retrieves clean/private posts and only safe withheld management notices', async () => {
  const reopened = await session(authorId);
  const response = await reopened('GET', path('limit=40'));
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.isOwnProfile, true); assert.equal(response.body.restricted, false);
  assert.equal(response.body.items.length, 8); assert.ok(!ids(response).includes(posts.verse.id));
  for (const key of ['public', 'friends', 'private', 'mature']) {
    const item = response.body.items.find(row => row.id === posts[key].id);
    assert.equal(item.textContent, `Synthetic ${key}`); assert.equal(item.publication.status, 'published'); assert.equal(item.publication.canDelete, true);
    assert.equal(item.createdAt, '2026-10-05T12:00:00.123456Z');
  }
  for (const key of ['held', 'quarantined', 'removed', 'prohibited']) {
    const item = response.body.items.find(row => row.id === posts[key].id);
    // Owner rule #286 (1 Nov): the author's own post held for a check carries its content (rendered as posted);
    // a removed or unavailable post stays a notice shell.
    if (['held', 'quarantined'].includes(key)) { assert.equal(item.unavailable, false); assert.equal(item.textContent, `Synthetic ${key}`); }
    else { assert.equal(item.unavailable, true); assert.equal(item.textContent, null); assert.equal(item.caption, null); assert.deepEqual(item.media, []); assert.deepEqual(item.mentions, []); assert.equal(item.videoMeta, null); }
    assert.equal(item.publication.status, key === 'removed' ? 'removed' : key === 'prohibited' ? 'unavailable' : 'in_review');
    // PS-FUNC-API-065: additive stage + owner admission view (a fixture hold reason is a person's queue).
    if (['held', 'quarantined'].includes(key)) {
      const { since, ...admission } = item.review.admission;
      assert.deepEqual({ ...item.review, admission }, { status: 'in_review', reason: 'fixture_review', stage: 'human', admission: { state: 'awaiting_review' } });
      assert.ok(Number.isFinite(Date.parse(since)));
    }
  }
  const media = response.body.items.find(row => row.id === posts.public.id).media;
  assert.ok(media.length); assert.ok(JSON.stringify(media).includes('https://api.rorasocial.com/media/')); assert.ok(!JSON.stringify(media).includes('storage.profile-posts.invalid'));
  record('fresh-session owner retrieval; current review notices; canonical media projection', { rows: 8 });
});
test('friend/other/minor audience matrix and held/private byte authority agree', async () => {
  const outside = await other('GET', path('limit=40')); assert.equal(outside.status, 200);
  assert.deepEqual(new Set(ids(outside)), new Set([posts.public.id, posts.mature.id]));
  assert.ok(outside.body.items.every(item => !item.publication.canDelete));
  const accepted = await friend('GET', path('limit=40')); assert.deepEqual(new Set(ids(accepted)), new Set([posts.public.id, posts.friends.id, posts.mature.id]));
  const child = await minor('GET', path('limit=40')); assert.deepEqual(ids(child), [posts.public.id]);
  await q('delete from friends where user_id=$1 and friend_id=$2', [users.friend, authorId]);
  assert.ok(!ids(await friend('GET', path())).includes(posts.friends.id));
  await q('insert into friends(user_id,friend_id) values($1,$2)', [users.friend, authorId]);
  assert.equal(await mediaAuthority.authorizeOwnedMedia({ id: posts.private.objectId, viewerId: users.other }), null);
  assert.equal(await mediaAuthority.authorizeOwnedMedia({ id: posts.held.objectId, viewerId: users.other }), null);
  assert.equal(await mediaAuthority.authorizeOwnedMedia({ id: posts.held.objectId, viewerId: authorId }), null);
  record('mutual friendship, stranger, minor, private/held canonical byte denial');
});
test('current profile privacy and either-direction block apply on every page', async () => {
  await q("update rora_main_settings set settings='{\"privacy\":{\"profileVisibility\":\"private\"}}' where user_id=$1", [authorId]);
  const closed = await other('GET', path()); assert.equal(closed.status, 200); assert.equal(closed.body.restricted, true); assert.deepEqual(closed.body.items, []); assert.equal(closed.body.nextCursor, null);
  assert.ok(ids(await owner('GET', path())).includes(posts.private.id));
  await q("update rora_main_settings set settings='{\"privacy\":{\"profileVisibility\":\"friends\"}}' where user_id=$1", [authorId]);
  assert.equal((await friend('GET', path())).body.restricted, false); assert.equal((await other('GET', path())).body.restricted, true);
  await q("update rora_main_settings set settings='{\"privacy\":{\"profileVisibility\":\"public\"}}' where user_id=$1", [authorId]);
  for (const [a, b] of [[authorId, users.other], [users.other, authorId]]) {
    await q("insert into user_blocks(user_id,blocked_user_id,kind) values($1,$2,'block')", [a, b]); assert.equal((await other('GET', path())).status, 404);
    await q('delete from user_blocks where user_id=$1 and blocked_user_id=$2', [a, b]);
  }
  await q("insert into user_blocks(user_id,blocked_user_id,kind) values($1,$2,'restrict')", [authorId, users.other]); assert.equal((await other('GET', path())).status, 200);
  await q('delete from user_blocks where user_id=$1 and blocked_user_id=$2', [authorId, users.other]);
  record('privacy private/friends/public, block both directions, restrict remains readable');
});
test('unknown age and account lifecycle remain fail-closed; deactivation matches profile access', async () => {
  await q('update rora set birth_date=null where id=$1', [users.other]);
  assert.deepEqual(ids(await other('GET', path())), [posts.public.id]);
  await q("update rora set birth_date='1990-01-01' where id=$1", [users.other]);
  await q('update rora set eligibility_review_required=true where id=$1', [authorId]);
  for (const viewer of [owner, other]) assert.equal((await viewer('GET', path())).status, 404);
  await q('update rora set eligibility_review_required=false where id=$1', [authorId]);
  await q("insert into account_deactivation_requests(user_id,reactivate_after,reason_code) values($1,now()+interval '7 days','fixture')", [authorId]);
  assert.equal((await other('GET', path())).status, 404);
  await q('delete from account_deactivation_requests where user_id=$1', [authorId]);
  await q("insert into account_deletion_requests(user_id,cleanup_user_id,purge_after) values($1,$1,now()+interval '7 days')", [authorId]);
  assert.equal((await other('GET', path())).status, 404);
  await q('delete from account_deletion_requests where cleanup_user_id=$1', [authorId]);
  await q("insert into moderation_subject_state(subject_type,subject_id,owner_user_id,origin_architecture,visibility_state,decision_state) values('user_profile',$1,$2,'main','removed','actioned')", [String(authorId), authorId]);
  assert.equal((await other('GET', path())).status, 404);
  await q("delete from moderation_subject_state where subject_type='user_profile' and subject_id=$1", [String(authorId)]);
  assert.equal((await other('GET', path())).status, 200);
  record('unknown-age mature withheld, eligibility hold/deactivation/deletion/ban404, restoration200');
});
test('equal-time pagination crosses withheld rows without duplication and bounded empty pages advance', async () => {
  const found = []; let query = 'limit=1';
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await friend('GET', path(query)); assert.equal(response.status, 200); found.push(...ids(response));
    if (!response.body.hasMore) break;
    assert.ok(response.body.nextCursor); query = `limit=1&before=${encodeURIComponent(response.body.nextCursor)}`;
  }
  assert.deepEqual(found, [posts.mature.id, posts.friends.id, posts.public.id]);
  const bulk = users.bulk;
  await q("insert into rora_posts(user_id,post_type,text_content,scope,visibility,metadata,created_at) select $1,'tweet','Synthetic filtered','shell','public','{\"contentClassification\":\"prohibited\"}','2026-10-05 14:00:00' from generate_series(1,405)", [bulk]);
  await q('begin'); await q("select set_config('rora.enforced_classification_writer','moderation',true)");
  await q("update rora_posts set metadata='{\"contentClassification\":\"prohibited\"}' where user_id=$1", [bulk]); await q('commit');
  const tail = await seedPost('bulk-tail', { userId: bulk });
  const first = await other('GET', path('limit=2', bulk)); assert.equal(first.status, 200); assert.deepEqual(first.body.items, []); assert.equal(first.body.hasMore, true); assert.ok(first.body.nextCursor);
  const second = await other('GET', path(`limit=2&before=${encodeURIComponent(first.body.nextCursor)}`, bulk)); assert.deepEqual(ids(second), [tail.id]); assert.equal(second.body.hasMore, false);
  record('equal-microsecond ties stable; 400-candidate scan bound advances empty pages', { visibleIds: found, filteredRun: 405 });
});
test('required state/profile/relationship failures return retryable 500 without body/media', async () => {
  for (const endpoint of ['moderation_subject_state', 'friends', 'rora_main_settings', 'rpc/allowed_contact_content_v1', 'rpc/lifecycle_hidden_subjects', 'rpc/account_content_hidden_v1']) {
    failedPath = endpoint;
    try { const response = await other('GET', path()); assert.equal(response.status, 500, endpoint); assert.deepEqual(response.body, { error: 'Failed to list profile posts' }); }
    finally { failedPath = null; }
  }
  assert.equal((await other('GET', path())).status, 200);
  record('six required lookup failures500 and recovery200');
});
test('current moderation clear replaces notice, existing detail/delete remain canonical', async () => {
  await q("update moderation_subject_state set visibility_state='visible',decision_state='clean' where subject_type='post' and subject_id=$1", [String(posts.held.id)]);
  const refreshed = await owner('GET', path()); const item = refreshed.body.items.find(row => row.id === posts.held.id);
  assert.equal(item.publication.status, 'published'); assert.equal(item.review, undefined); assert.equal(item.textContent, 'Synthetic held');
  assert.ok(ids(await other('GET', path())).includes(posts.held.id));
  assert.equal((await owner('GET', `/content/${posts.public.id}`)).status, 200);
  assert.equal((await other('DELETE', `/content/${posts.public.id}`)).status, 404);
  assert.equal((await owner('DELETE', `/content/${posts.public.id}`)).status, 200);
  assert.equal((await owner('GET', `/content/${posts.public.id}`)).status, 404);
  for (const viewer of [owner, friend, other]) assert.ok(!ids(await viewer('GET', path())).includes(posts.public.id));
  record('clear authoritative on reread; canonical detail200 and owner delete200; later discovery absent');
});
test('actual create survives a new session and remains manageable through the persistent profile route', async () => {
  const created = await owner('POST', '/content/create', { postType: 'tweet', textContent: 'A quiet synthetic persistence fixture', visibility: 'private' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  const restarted = await session(authorId);
  const item = (await restarted('GET', path())).body.items.find(row => row.id === id);
  assert.ok(item); assert.equal(item.publication.canDelete, true);
  const underReview = created.body.review?.status === 'in_review';
  assert.equal(item.publication.status, underReview ? 'in_review' : 'published');
  assert.equal(item.textContent, underReview ? null : 'A quiet synthetic persistence fixture');
  assert.ok(!ids(await other('GET', path())).includes(id));
  assert.equal((await restarted('DELETE', `/content/${id}`)).status, 200);
  assert.ok(!ids(await restarted('GET', path())).includes(id));
  record('real create201, fresh-session discover200, other excluded, existing owner delete200', { underReview });
});
