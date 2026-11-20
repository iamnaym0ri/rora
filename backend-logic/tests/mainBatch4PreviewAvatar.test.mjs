// Actual preview handler/model -> media projection -> gateway, with isolated
// database, identity and Storage boundaries. No live sessions or social writes.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';

const state = vi.hoisted(() => ({ reads: [], rpcs: [], warnings: [] }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    const read = { table, filters: {} }; state.reads.push(read);
    const answer = () => {
      if (state.throwTable === table) throw Error('isolated read failure');
      if (state.errorTable === table) return { data: null, error: { code: 'isolated_unavailable' } };
      if (table === 'rora') return { data: state.accounts.find(r => r.id === read.filters.id) || null };
      if (table === 'user_profiles') return { data: state.profiles.find(r => r.user_id === read.filters.user_id) || null };
      if (table === 'rora_main_settings') return { data: state.settings.filter(r => read.filters.user_id.includes(r.user_id)) };
      if (table === 'friends') return { data: state.friends.find(r => r.user_id === read.filters.user_id && r.friend_id === read.filters.friend_id) || null };
      if (table === 'user_blocks') return { data: state.blocks.filter(r => r.kind === read.filters.kind
        && ((r.user_id === 28 && r.blocked_user_id === 30) || (r.user_id === 30 && r.blocked_user_id === 28))) };
      if (table === 'owned_media_objects') return { data: state.registered && read.filters.bucket === 'rora-media'
        && read.filters.object_key === state.objectKey ? { id: state.objectId } : null };
      if (table === 'media_content_restrictions') return { data: [] };
      throw Error(`Unexpected isolated read ${table}`);
    };
    const query = {
      select(columns) { read.columns = columns; return this; }, eq(k, v) { read.filters[k] = v; return this; },
      in(k, v) { read.filters[k] = v; return this; }, or(value) { read.or = value; return this; },
      order() { return this; }, limit(value) { read.limit = value; return this; },
      maybeSingle: async () => answer(), then(resolve, reject) { return Promise.resolve().then(answer).then(resolve, reject); },
    };
    return query;
  },
  async rpc(name, args) {
    state.rpcs.push({ name, args });
    if (name === 'authorize_public_resource_media') return { data: false };
    if (name !== 'authorize_owned_media') throw Error(`Unexpected isolated RPC ${name}`);
    const allowed = state.available && args.p_id === state.objectId
      && (args.p_viewer == null ? state.publicAllowed : [28, 30].includes(args.p_viewer));
    return { data: allowed ? [{ id: state.objectId, bucket: 'rora-media', object_key: state.objectKey, audience: 'owner' }] : [] };
  },
} }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: (...args) => state.warnings.push(args), error() {}, info() {}, debug() {} } }));
vi.mock('../roraArch/contracts/sessionGuard.js', () => ({ validateSessionUser: async req => {
  if (!state.sessionValid) return { ok: false };
  req.user = req.session.user; return { ok: true };
} }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({ getVerseMetadata: async () => null }));
vi.mock('../verseArch/controlPlane/supportPolicyStore.js', () => ({ loadSupportPolicy: async () => ({}) }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ refuseIfContained: async res => {
  if (!state.contained) return false;
  res.status(404).json({ message: 'Verse not found' }); return true;
} }));
// MAIN-B5 C5-2.09: whether the Verse is anonymous to the viewer is decided by
// the card rule (its own suite, mainBatch5R2VerseEngagement). Here the post
// reaches the viewer unless a test says otherwise (`state.anonymous`).
vi.mock('../roraArch/services/verseEngagementService.js', async importOriginal => {
  const actual = await importOriginal();
  // 2.2.19n S10: the Verse's own like count (a read of its card engagement), fixed here like the other counts.
  return { ...actual, verseOwnLikeCount: async () => 5, loadVerseCard: async (verseId, viewer) => (state.cardMissing ? null : {
    verseId, verse: { verse_id: verseId, slug: 'fixture' }, isOwner: Number(viewer) === 30, anonymous: Boolean(state.anonymous) && Number(viewer) !== 30, isRora: false,
    author: state.anonymous ? actual.projectVerseAuthor({ anonymous: true, settings: { anonymous_name: state.anonymousName || null } }) : null,
    settings: null, publication: { audience: 'friends', status: 'published' }, profileVisibility: 'public', membersOnly: false,
    commentAccess: actual.COMMENT_ACCESS.READ_ONLY,
  }) };
});
// MAIN-B5 round 3: the card-only preview for a signed-in viewer the full
// preview refuses. Recorded here; its real behaviour is mainBatch5R3PreviewCatalog.
vi.mock('../roraArch/services/verseCatalogPreview.js', () => ({ catalogVersePreview: async (verse, viewer) => {
  if (!(Number(viewer) > 0) || verse.status !== 'active') return null;
  (state.catalogCalls ||= []).push({ verseId: verse.verse_id, viewer: Number(viewer) });
  return { access: 'catalog', verse: { verse_id: verse.verse_id }, viewer: { joinState: 'requestable' } };
} }));
vi.mock('../verseArch/verseModel.js', async importOriginal => ({
  ...await importOriginal(),
  fetchVerseBySlug: async slug => state.verse?.slug === slug ? state.verse : null,
  fetchVerseById: async id => state.verse?.verse_id === Number(id) ? state.verse : null,
  fetchActiveMembership: async (verseId, userId) => state.members.find(r => r.verse_id === verseId && r.user_id === userId && r.status === 'active') || null,
  fetchInviteByToken: async token => token === 'isolated-invite' ? state.invite : null,
  countActiveMembers: async () => 2, countActiveRooms: async () => 1,
  sumVersePostLikes: async () => { if (state.likesUnavailable) throw Error('unavailable'); return state.likeCount ?? 3; }, fetchVerseLastActivityAt: async () => null,
  countVersePosts: async () => 12, // 2.2.19n S10
}));

const { fetchVerseAuthorProfile } = await import('../verseArch/verseModel.js');
const { getVersePreview } = await import('../verseArch/verseService.js');
const { projectMediaUrl } = await import('../mediaArch/mediaProjection.js');
const { resolveOwnMediaUrl, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');
const { mountMediaGateway } = await import('../mediaArch/mediaRouter.js');
const stored = key => `https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/${key}`;
const profile = (userId, picture) => ({ user_id: userId, profile_picture: picture, privacy_settings: { profileVisibility: 'public' } });
const visibility = value => { state.settings = [{ user_id: 30, settings: { privacy: { profileVisibility: value } } }]; };
const author = (viewerUserId = null, ownerId = 30) => fetchVerseAuthorProfile(ownerId, { viewerUserId });
const app = () => {
  const instance = express();
  instance.use((req, _res, next) => {
    const viewerId = Number(req.get('X-Isolated-Viewer'));
    if (viewerId > 0) { req.user = { id: viewerId }; req.session = { user: req.user }; }
    next();
  });
  instance.get('/verses/preview/:slug', getVersePreview);
  mountMediaGateway(instance);
  return instance;
};
const preview = (viewerId = null, invite = null) => {
  let r = request(app()).get('/verses/preview/fixture');
  if (viewerId) r = r.set('X-Isolated-Viewer', String(viewerId));
  if (invite) r = r.set('X-Verse-Invite', invite);
  return r;
};
let png;
beforeEach(async () => {
  Object.assign(state, { reads: [], rpcs: [], warnings: [], likesUnavailable: false, likeCount: null, errorTable: null, throwTable: null, catalogCalls: [],
    accounts: [{ id: 30, username: 'creator30', name: 'Main creator' }, { id: 28, username: 'viewer28', name: 'Viewer' }],
    profiles: [profile(30, stored('rora/30/pfp/avatar.png')), profile(28, stored('rora/28/pfp/viewer.png'))], settings: [],
    friends: [{ user_id: 30, friend_id: 28 }], blocks: [],
    verse: { verse_id: 41, owner_user_id: 30, slug: 'fixture', status: 'active', visibility: 'public', is_predefined: false,
      template_key: 'reader_template', compiled_payload: { name: 'Fixture', manifest: { kind: 'self-verse', recipe: { key: 'reader' } } },
      builder_config: { authorDescription: 'Creator supplied description' } },
    members: [{ verse_id: 41, user_id: 28, status: 'active' }], invite: null, contained: false, anonymous: false, anonymousName: null, cardMissing: false,
    registered: true, available: true, publicAllowed: false, sessionValid: true, storageMissing: false, storageCalls: 0,
    objectId: '11000000-0000-4000-8000-000000000030', objectKey: 'rora/30/pfp/avatar.png' });
  vi.stubEnv('SUPABASE_URL', 'https://storage.example.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'isolated-preview-test');
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN', 'https://api.rorasocial.com');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET', 'isolated-preview-reference');
  resetMediaReferenceKeys();
  png ??= await sharp({ create: { width: 3, height: 2, channels: 3, background: '#336699' } }).png().toBuffer();
  vi.stubGlobal('fetch', async url => {
    if (!String(url).startsWith('https://storage.example.test/')) throw Error('Unexpected isolated network request');
    state.storageCalls++;
    return state.storageMissing ? new Response(null, { status: 404 }) : new Response(png, { status: 200,
      headers: { 'content-type': 'image/png', 'content-length': String(png.length) } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetMediaReferenceKeys(); });

test('projects the exact creator Main picture, preserving DTO and original object identity', async () => {
  const result = await author(28);
  expect(result).toEqual({ userId: 30, username: 'creator30', displayName: 'Main creator', avatarUrl: projectMediaUrl(state.profiles[0].profile_picture) });
  expect(resolveOwnMediaUrl(result.avatarUrl)).toMatchObject({ bucket: 'rora-media', objectKey: state.objectKey });
  expect(state.reads.some(r => r.table === 'verse_sub_accounts')).toBe(false);
  expect(state.storageCalls).toBe(0);
});
test.each(['public', 'everyone'])('anonymous %s creator picture is projected', async value => {
  visibility(value); expect((await author()).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
});
test.each(['friends', 'followers'])('%s picture requires the exact creator friendship', async value => {
  visibility(value);
  expect((await author(28)).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
  expect(state.reads.find(r => r.table === 'friends')?.filters).toEqual({ user_id: 30, friend_id: 28 });
  expect((await author(77)).avatarUrl).toBeNull(); expect((await author()).avatarUrl).toBeNull();
});
test.each(['private', 'no_one', 'none', 'self'])('%s picture is owner-only', async value => {
  visibility(value); expect((await author(28)).avatarUrl).toBeNull(); expect((await author()).avatarUrl).toBeNull();
  expect((await author(30)).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
});
test('current Main setting wins over legacy visibility, and reads are not cached', async () => {
  state.profiles[0].privacy_settings.profileVisibility = 'private';
  expect((await author(28)).avatarUrl).toBeNull();
  visibility('public'); expect((await author(28)).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
  state.profiles[0].profile_picture = stored('rora/30/pfp/new.png');
  expect((await author(28)).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
  visibility('private'); expect((await author(28)).avatarUrl).toBeNull();
});
test.each([[28, 30], [30, 28]])('block %i -> %i withholds creator picture without changing Verse access', async (user_id, blocked_user_id) => {
  state.blocks = [{ user_id, blocked_user_id, kind: 'block' }];
  const response = await preview(28);
  expect(response.status).toBe(200); expect(response.body.author.avatarUrl).toBeNull();
  expect(state.reads.find(r => r.table === 'user_blocks')?.filters.kind).toBe('block');
});
test('restrict does not become block', async () => {
  state.blocks = [{ user_id: 28, blocked_user_id: 30, kind: 'restrict' }];
  expect((await author(28)).avatarUrl).toBe(projectMediaUrl(state.profiles[0].profile_picture));
});
test.each(['rora_main_settings', 'friends', 'user_blocks'])('unavailable %s picture authority fails closed', async table => {
  visibility('friends'); state.errorTable = table;
  expect((await author(28)).avatarUrl).toBeNull();
});
test.each(['rora_main_settings', 'friends', 'user_blocks'])('thrown %s authority read fails closed', async table => {
  visibility('friends'); state.throwTable = table;
  expect((await author(28)).avatarUrl).toBeNull();
});
test.each([null, '', '  ', { resourceId: 'not-a-Main-profile-string' }])('absent/invalid picture %j stays absent', async picture => {
  state.profiles[0].profile_picture = picture;
  expect((await author(28)).avatarUrl).toBeNull();
});
test('no profile row keeps creator identity and does not invent an avatar', async () => {
  state.profiles = []; expect(await author(28)).toMatchObject({ userId: 30, displayName: 'Main creator', avatarUrl: null });
});
test('retired default uses the local asset and external origins are not rewritten', async () => {
  state.profiles[0].profile_picture = 'https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg';
  expect((await author(28)).avatarUrl).toBe('/brand/default-avatar.png');
  for (const url of ['https://unrelated.supabase.co/storage/v1/object/public/rora-media/p.png', 'https://example.test/avatar.png']) {
    state.profiles[0].profile_picture = url; expect((await author(28)).avatarUrl).toBe(url);
  }
  expect(state.storageCalls).toBe(0);
});
test('already canonical reference stays stable', async () => {
  state.profiles[0].profile_picture = projectMediaUrl(state.profiles[0].profile_picture);
  expect((await author(28)).avatarUrl).toBe(state.profiles[0].profile_picture);
});
test('missing account and invalid owner IDs do not become another identity', async () => {
  expect(await author(28, 99)).toBeNull();
  for (const id of [0, -1, 'bad', null]) expect(await author(28, id)).toBeNull();
});
test('real preview handler passes current viewer; Main identity and description stay consistent', async () => {
  visibility('friends');
  const friend = await preview(28);
  expect(friend.status).toBe(200);
  expect(friend.body.author).toEqual({ userId: 30, username: 'creator30', displayName: 'Main creator',
    avatarUrl: projectMediaUrl(state.profiles[0].profile_picture), description: 'Creator supplied description' });
  expect(friend.headers['cache-control']).toBe('private, no-store');
  expect(friend.headers['cdn-cache-control']).toBe('no-store');
  expect(friend.headers.vary).toContain('Cookie');
  const outsider = await preview(77); expect(outsider.status).toBe(200); expect(outsider.body.author.avatarUrl).toBeNull();
});
test('C5-2.09: a viewer the Verse is anonymous to gets the anonymous author, never the creator; the owner keeps theirs plus the editor facts', async () => {
  state.anonymous = true;
  const outsider = await preview(28);
  expect(outsider.status).toBe(200);
  expect(outsider.body.author).toEqual({ userId: null, username: 'username', displayName: 'username', avatarUrl: null, description: null, anonymous: true });
  expect(JSON.stringify(outsider.body)).not.toMatch(/creator30|Main creator|Creator supplied/);
  state.anonymousName = 'Night Owl';
  expect((await preview(28)).body.author).toMatchObject({ username: 'Night Owl', displayName: 'Night Owl', userId: null });
  const owner = await preview(30);
  expect(owner.body.author).toMatchObject({ userId: 30, username: 'creator30' });
  expect(owner.body.anonymousAuthor).toMatchObject({ editable: true });
  // Unreadable rule or no card: fail closed, the creator is not shown.
  state.anonymous = false; state.cardMissing = true;
  expect((await preview(28)).body.author).toMatchObject({ userId: null, username: 'username', anonymous: true });
  state.cardMissing = false; state.anonymousName = null;
});
test('private/invite-only access is still enforced before author hydration', async () => {
  state.verse.visibility = 'invite_only';
  // MAIN-B5 round 3 (C5-3.04.2, owner: every Verse can be previewed): a
  // signed-in non-member now gets the Verse's CARD (catalogVersePreview, its
  // own suite mainBatch5R3PreviewCatalog) instead of 404. The full preview and
  // its author hydration are still never built for them: no read happens here.
  const card = await preview(77);
  expect(card.status).toBe(200); expect(card.body.access).toBe('catalog'); expect(state.reads).toEqual([]);
  expect(state.catalogCalls).toEqual([{ verseId: 41, viewer: 77 }]);
  state.catalogCalls = [];
  expect((await preview()).status).toBe(404); expect(state.catalogCalls).toEqual([]);
  expect((await preview(28)).status).toBe(200);
});
test('bearer invitation gives only the existing admission card, never creator or media', async () => {
  state.verse.visibility = 'invite_only';
  state.invite = { verse_id: 41, expires_at: '2099-01-01T00:00:00Z', max_uses: 2, use_count: 0 };
  const response = await preview(77, 'isolated-invite');
  expect(response.status).toBe(200); expect(response.body.author).toBeUndefined(); expect(response.body.stats).toBeUndefined();
  expect(state.reads).toEqual([]);
});
test.each(['discarded', 'archived'])('%s Verse remains unavailable before author projection', async status => {
  state.verse.status = status; expect((await preview(30)).status).toBe(404); expect(state.reads).toEqual([]);
});
test('2.2.19n S10: preview.verse carries the info sheet facts (recipe, counts, the Verse\'s own likes, join mode)', async () => {
  const response = await preview(28);
  expect(response.status).toBe(200);
  expect(response.body.verse).toMatchObject({ member_count: 2, post_count: 12, like_count: 5, last_activity_at: null });
  expect(response.body.verse).toHaveProperty('recipe_key');
  expect(['public', 'link', 'invite_only']).toContain(response.body.verse.join_mode);
  expect(response.body.stats).toMatchObject({ memberCount: 2, likeCount: 3 }); // preview.stats unchanged
});
test('containment refusal and predefined author absence are preserved', async () => {
  state.contained = true; expect((await preview(28)).status).toBe(404); expect(state.reads).toEqual([]);
  state.contained = false; state.verse.is_predefined = true; state.verse.owner_user_id = null;
  const response = await preview(); expect(response.status).toBe(200); expect(response.body.author).toBeNull(); expect(state.reads).toEqual([]);
});
test.each(['rora', 'user_profiles'])('%s failure keeps safe preview without a fabricated author', async table => {
  state.errorTable = table; const response = await preview(28);
  expect(response.status).toBe(200); expect(response.body.author).toBeNull();
});
test('permitted creator image decodes through actual gateway; copied descriptor does not grant access', async () => {
  visibility('friends'); const descriptor = (await preview(28)).body.author.avatarUrl;
  const mediaPath = new URL(descriptor).pathname;
  const response = await request(app()).get(mediaPath).set('X-Isolated-Viewer', '28');
  expect(response.status).toBe(200); expect(response.headers['content-type']).toContain('image/png');
  const { info } = await sharp(response.body).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height, info.channels]).toEqual([3, 2, 3]);
  const fetched = state.storageCalls;
  expect((await request(app()).get(mediaPath)).status).toBe(404);
  expect((await request(app()).get(mediaPath).set('X-Isolated-Viewer', '77')).status).toBe(404);
  expect(state.storageCalls).toBe(fetched);
  state.available = false;
  expect((await request(app()).get(mediaPath).set('X-Isolated-Viewer', '28')).status).toBe(404);
  expect(state.storageCalls).toBe(fetched);
});
test('missing permitted bytes remain an unavailable response', async () => {
  const descriptor = (await author(28)).avatarUrl; state.storageMissing = true;
  const response = await request(app()).get(new URL(descriptor).pathname).set('X-Isolated-Viewer', '28');
  expect(response.status).toBe(404); expect(state.storageCalls).toBe(1);
});

test('whole-Verse public likes failure preserves preview but never emits a false zero', async () => {
  state.likesUnavailable = true;
  const response = await preview();
  expect(response.status).toBe(200);
  expect(response.body.stats).toMatchObject({ likeCount: null, countsUnavailable: true });
  expect(response.body.showcase.stats.find(row => row.id === 'likes').value).toBe('—');
});
test('whole-Verse public likes true zero remains available', async () => {
  state.likeCount = 0;
  const response = await preview();
  expect(response.status).toBe(200);
  expect(response.body.stats.likeCount).toBe(0);
  expect(response.body.stats.countsUnavailable).not.toBe(true);
  expect(response.body.showcase.stats.find(row => row.id === 'likes').value).toBe('0');
});
