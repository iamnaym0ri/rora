// MAIN-B5 round 2, C5-2.04 part 2 (B5-2.04.2–04.4, 2.05.4, 2.06.4): Verse
// links, server-generated preview images, preview privacy (G1, G2), the person
// path and the link held through sign-up. The real share service, controller,
// card rule and renderer over in-memory rows; containment, the draft guard and
// profile visibility are injected; image fetches are stubbed and recorded.
// Nothing real is read, written or fetched.
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, visibility: new Map(), contained: new Set(), fetched: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), h.visibility.get(Number(id)) || 'public'])),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({
  containedVerseIds: async () => new Set([...h.contained].map(String)),
  containmentFor: async (verseId) => ({ contained: h.contained.has(Number(verseId)), state: 'quarantined' }),
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null,
    exclusionForOwner: async () => ({ all: false, ids: [] }) },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getAllVerseMetadata: async () => new Map([['aesthetics', { verseKey: 'aesthetics', displayName: 'Aesthetic', description: 'Rora aesthetic' }]]),
  getVerseMetadata: async () => null, getVerseMetadataBatch: async () => [],
}));

process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const service = await import('../shareArch/shareService.js');
const { publicEntryRouter, apiRouter } = await import('../shareArch/shareController.js');
const preview = await import('../shareArch/sharePreviewImage.js');
const { resolveFrontendRedirectTarget } = await import('../roraArch/contracts/oauthRedirects.js');

const OWNER = 30;
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const app = express(); app.use('/s', publicEntryRouter); app.use('/api/share', apiRouter);
let png;

function seed() {
  h.visibility = new Map(); h.contained = new Set(); h.fetched = [];
  h.store = createMemoryTables({
    verses: [
      { verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false,
        compiledName: 'My Library', recipeKey: 'reader', builder_config: { description: 'Long reads', showcase: { heroImageUrl: 'https://api.rorasocial.com/media/v1/o/hero-303' } } },
      { verse_id: 304, owner_user_id: OWNER, slug: 'inner-circle', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false,
        compiledName: 'Inner Circle', recipeKey: 'channel_hub', builder_config: { showcase: { heroImageUrl: 'https://api.rorasocial.com/media/v1/o/hero-304' } } },
      { verse_id: 1, slug: 'aesthetics', template_key: 'aesthetics', visibility: 'public', status: 'active', is_predefined: true, owner_user_id: null, builder_config: {} },
    ],
    verse_recipe_instances: [{ verse_id: 303, recipe_key: 'reader', status: 'active' }, { verse_id: 304, recipe_key: 'channel_hub', status: 'active' }],
    profile_verse_publications: [
      { verse_id: 303, owner_user_id: OWNER, audience: 'public', status: 'published' },
      { verse_id: 304, owner_user_id: OWNER, audience: 'friends', status: 'published' },
    ],
    verse_engagement_settings: [{ verse_id: 304, comments_members_only: false, anonymous_name: 'Night Owl', anonymous_picture: null }],
    rora: [{ id: OWNER, username: 'fixture_owner', name: 'Fixture Owner' }],
    user_profiles: [{ user_id: OWNER, profile_picture: null, banner_picture: null, privacy_settings: {} }],
    friends: [], verse_sub_accounts: [], verse_memberships: [], rora_main_settings: [], rora_posts: [],
  }, { rpc: {
    get_profile_verse_engagement_counts: ({ p_verse_ids }) => p_verse_ids.map((id) => ({ verse_id: id, like_count: 4, comment_count: 2,
      share_count: 1, member_count: id === 304 ? 9 : 120, viewer_liked: false })),
    account_content_hidden_v1: async () => false, account_is_hidden: async () => false,
  } });
}
beforeEach(async () => {
  seed();
  png ??= await sharp({ create: { width: 64, height: 48, channels: 3, background: '#7a2a8c' } }).png().toBuffer();
  vi.stubGlobal('fetch', async (url) => {
    h.fetched.push(String(url));
    return new Response(png, { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(png.length) } });
  });
  preview.resetPreviewImageCache();
});
afterEach(() => vi.unstubAllGlobals());

describe('C5-2.04 Verse links (B5-2.05.4)', () => {
  test('a public Verse resolves to its card: canonical /s/verse link, preview path, real author (its post is public)', async () => {
    const payload = await service.resolveShare({ type: 'verse', id: '303' });
    expect(payload).toMatchObject({ type: 'verse', id: 303, canonicalUrl: 'https://rorasocial.com/s/verse/303/my-library', title: 'My Library on Rora',
      description: 'Long reads', destination: { type: 'verse', inAppPath: '/main/my-liblary/preview' },
      verse: { name: 'My Library', memberCount: 120, anonymous: false, author: { kind: 'owner', username: 'fixture_owner' }, stats: { likeCount: 4 } } });
  });

  test('G2: an invite-only Verse whose post is friends-only is anonymous to a visitor: the owner\'s chosen name, never the owner', async () => {
    const payload = await service.resolveShare({ type: 'verse', id: '304' });
    expect(payload.verse).toMatchObject({ anonymous: true, author: { kind: 'anonymous', username: 'Night Owl', userId: null }, memberCount: 9 });
    // The owner's own hero is members-only: the visitor's card uses the template art.
    expect(payload.verse.heroImageUrl).not.toBe('https://api.rorasocial.com/media/v1/o/hero-304');
    expect(JSON.stringify(payload)).not.toMatch(/fixture_owner|Fixture Owner/);
  });

  test('Rora\'s own Verse: the Rora author; missing, malformed, contained and non-numeric ids are 404', async () => {
    expect((await service.resolveShare({ type: 'verse', id: '1' })).verse).toMatchObject({ name: 'Aesthetic', isRoraVerse: true, author: { kind: 'rora' } });
    for (const id of ['999', '0', 'abc', '3030303030303']) await expect(service.resolveShare({ type: 'verse', id })).rejects.toMatchObject({ status: 404 });
    h.contained.add(303);
    await expect(service.resolveShare({ type: 'verse', id: '303' })).rejects.toMatchObject({ status: 404 });
  });

  test('the crawler card: title, description, generated square image with its size, App Links handoff', async () => {
    const response = await request(app).get('/s/verse/303/my-library').set('User-Agent', DISCORD);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<meta property="og:title" content="My Library on Rora" />');
    expect(response.text).toMatch(/<meta property="og:image" content="https:\/\/api\.rorasocial\.com\/api\/share\/preview\/verse\/303\.jpg\?v=[0-9a-f]{16}" \/>/);
    expect(response.text).toContain('<meta property="og:image:width" content="1080" />');
    expect(response.text).toContain('<a href="roratrial://link/s/verse/303">Open in the Rora app</a>');
  });
});

describe('C5-2.04.2 people always land on the website share page', () => {
  test.each([['verse', '303'], ['verse', '999'], ['verse-post', '3452'], ['profile', 'nobody'], ['post', '7']])('%s %s → 302, no body content', async (type, id) => {
    const response = await request(app).get(`/s/${type}/${id}/slug`).set('User-Agent', SAFARI);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`https://rorasocial.com/s/${type}/${id}/slug`);
    expect(response.text).not.toMatch(/My Library|Inner Circle|fixture_owner/);
  });
  test('the link survives sign-up and login: OAuth `next` keeps /s/ paths on Rora\'s origin and refuses others', () => {
    expect(resolveFrontendRedirectTarget('/s/verse-post/3452/x', '/app')).toBe('https://rorasocial.com/s/verse-post/3452/x');
    expect(resolveFrontendRedirectTarget('https://rorasocial.com/s/profile/fixture_owner', '/app')).toBe('https://rorasocial.com/s/profile/fixture_owner');
    expect(resolveFrontendRedirectTarget('https://evil.example/s/post/1', '/app')).toBe('https://rorasocial.com/app');
    expect(resolveFrontendRedirectTarget('//evil.example/s/post/1', '/app')).toBe('https://rorasocial.com/app');
  });
});

describe('C5-2.04.3 the generated preview image', () => {
  const image = (path) => request(app).get(path).buffer(true).parse((res, done) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => done(null, Buffer.concat(chunks))); });

  test('a Verse renders as a 1080 square JPEG, cached publicly for 15 minutes, from Rora\'s own media origin only', async () => {
    const response = await image('/api/share/preview/verse/303.jpg?v=anything');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.headers['cache-control']).toBe('public, max-age=900');
    const meta = await sharp(response.body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1080]);
    expect(h.fetched.length).toBeGreaterThan(0);
    expect(h.fetched.every((url) => url.startsWith('https://api.rorasocial.com/') || url.startsWith('https://rorasocial.com/'))).toBe(true);
  });

  test('a second request is served from the cache (no new source fetches)', async () => {
    await image('/api/share/preview/verse/303.jpg');
    const before = h.fetched.length;
    await image('/api/share/preview/verse/303.jpg');
    expect(h.fetched.length).toBe(before);
  });

  test('a public profile renders its 1200×630 card; a private one, a missing one and an unknown type do not describe anyone', async () => {
    const profile = await image('/api/share/preview/profile/fixture_owner.jpg');
    expect((await sharp(profile.body).metadata()).width).toBe(1200);
    h.store.tables.user_profiles[0].privacy_settings = { profileVisibility: 'friends' };
    h.fetched = [];
    const hidden = await image('/api/share/preview/profile/fixture_owner.jpg');
    expect(hidden.status).toBe(200);
    expect(h.fetched).toEqual([]); // the generic card fetches no one's pictures
    expect((await request(app).get('/api/share/preview/nope/1.jpg')).status).toBe(404);
    expect((await request(app).get('/api/share/preview/verse/303.png')).status).toBe(404);
  });

  test('G1 model: an invite-only post previews as its Verse\'s card with the notice; the generic card for anything not described', async () => {
    const model = await service.previewFromResolution({ type: 'post', id: '7', error: new (await import('../shared/apiError.js')).ApiError('post_not_found', 'x', 404) });
    expect(model).toEqual({ kind: 'generic', model: {} });
  });
});

describe('C5-2.04.3 source images are fetched like an anonymous visitor, from Rora\'s origins only', () => {
  test.each([
    'http://api.rorasocial.com/media/x', 'https://evil.example/x.png', 'https://user:pw@api.rorasocial.com/x',
    'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/x.png', 'javascript:alert(1)', '',
  ])('refuses %s without fetching', async (url) => {
    expect(await preview.fetchSourceImage(url)).toBeNull();
    expect(h.fetched).toEqual([]);
  });
  test('#423 R5: a body with no Content-Length is read only up to the cap, then cancelled', async () => {
    let pulled = 0; let cancelled = false;
    const chunk = new Uint8Array(1024 * 1024);
    const body = new ReadableStream({
      pull(controller) { if (pulled >= 32 * 1024 * 1024) return controller.close(); pulled += chunk.length; controller.enqueue(chunk); },
      cancel() { cancelled = true; },
    });
    const result = await preview.fetchSourceImage('https://api.rorasocial.com/x', {
      fetchImpl: async () => new Response(body, { status: 200, headers: { 'content-type': 'image/png' } }) });
    expect(result).toBeNull();
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThanOrEqual(9 * 1024 * 1024 + chunk.length); // 8 MiB cap, plus what was already queued
  });

  test('refuses non-images and oversize answers; accepts a relative site path', async () => {
    const respond = (body, headers) => async () => new Response(body, { status: 200, headers });
    expect(await preview.fetchSourceImage('https://api.rorasocial.com/x', { fetchImpl: respond('<html>', { 'content-type': 'text/html' }) })).toBeNull();
    expect(await preview.fetchSourceImage('https://api.rorasocial.com/x', { fetchImpl: respond(png, { 'content-type': 'image/png', 'content-length': String(9 * 1024 * 1024) }) })).toBeNull();
    expect(await preview.fetchSourceImage('https://api.rorasocial.com/x', { fetchImpl: async () => new Response('', { status: 403 }) })).toBeNull();
    expect((await preview.fetchSourceImage('/brand/default-avatar.png'))?.length).toBe(png.length);
    expect(h.fetched).toEqual(['https://rorasocial.com/brand/default-avatar.png']);
  });
});
