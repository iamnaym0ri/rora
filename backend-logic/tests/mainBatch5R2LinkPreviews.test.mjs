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

const h = vi.hoisted(() => ({ store: null, visibility: new Map(), contained: new Set(), fetched: [], hidden: false, ownerHidden: false, containmentUnknown: false, opens: 0, failures: {} }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), h.visibility.get(Number(id)) || 'public'])),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({
  containedVerseIds: async () => new Set([...h.contained].map(String)),
  containmentFor: async (verseId) => ({ contained: h.contained.has(Number(verseId)), state: 'quarantined', unknown: h.containmentUnknown }),
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null,
    exclusionForOwner: async () => ({ all: false, ids: [] }) },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));
// 2.2.19k S7: the fixture accounts are adults (a minor's profile is tested below), and no browser runs here: a capture
// fails, so the image route falls back to the generated card these tests describe.
vi.mock('../roraArch/services/accountAgeSignalService.js', async (orig) => ({ ...(await orig()), readEffectiveAgeStatus: async () => (h.minor ? { minorMode: true } : { minorMode: false }) }));
vi.mock('../shareArch/previewRenderer.js', async (orig) => ({ ...(await orig()), capturePreview: async () => { throw Object.assign(new Error('no browser in this suite'), { code: 'preview_test' }); } }));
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
const { verseShareCards } = await import('../roraArch/services/verseShareCard.js');
const { resolveFrontendRedirectTarget } = await import('../roraArch/contracts/oauthRedirects.js');

const OWNER = 30;
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const app = express(); app.use('/s', publicEntryRouter); app.use('/api/share', apiRouter);
let png;

function seed() {
  h.visibility = new Map(); h.contained = new Set(); h.fetched = []; h.hidden = false; h.ownerHidden = false; h.containmentUnknown = false; h.opens = 0; h.failures = {};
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
  }, { failures: h.failures, rpc: {
    get_profile_verse_engagement_counts: ({ p_verse_ids }) => p_verse_ids.map((id) => ({ verse_id: id, like_count: 4, comment_count: 2,
      share_count: 1, member_count: id === 304 ? 9 : 120, viewer_liked: false })),
    account_content_hidden_v1: async () => h.ownerHidden, account_is_hidden: async () => false,
    lifecycle_hidden_subjects: async () => h.hidden ? [{ subject_id: '501' }] : [],
    increment_share_count: async () => { h.opens += 1; return null; },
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

  test('G2: an invite-only Verse has no share link: its old /s/verse resolve is refused and names nobody (2.2.19k S1.4)', async () => {
    await expect(service.resolveShare({ type: 'verse', id: '304' })).rejects.toMatchObject({ status: 404 });
    // The share card the app shows still renders (anonymous, never the owner) but carries no link.
    const card = (await verseShareCards([304], null)).get(304);
    expect(card).toMatchObject({ anonymous: true, author: { kind: 'anonymous', username: 'Night Owl', userId: null }, shareable: false, shareUrl: null });
    expect(JSON.stringify(card)).not.toMatch(/fixture_owner|Fixture Owner/);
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
    // 2.2.19k S7: the rendered square for most platforms, X's own 1200×628, both versioned by the preview model.
    expect(response.text).toMatch(/<meta property="og:image" content="https:\/\/api\.rorasocial\.com\/api\/share\/preview\/verse\/303\.jpg\?v=[A-Za-z0-9_-]{16}" \/>/);
    expect(response.text).toMatch(/<meta name="twitter:image" content="https:\/\/api\.rorasocial\.com\/api\/share\/preview\/verse\/303\.jpg\?v=[A-Za-z0-9_-]{16}&amp;f=wide" \/>/);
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

  test('a Verse renders as a 1080 square JPEG, never publicly cached, from Rora\'s own media origin only', async () => {
    const response = await image('/api/share/preview/verse/303.jpg?v=anything');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.headers['cache-control']).toBe('private, no-store, max-age=0, must-revalidate');
    const meta = await sharp(response.body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1080]);
    expect(h.fetched.length).toBeGreaterThan(0);
    expect(h.fetched.every((url) => url.startsWith('https://api.rorasocial.com/') || url.startsWith('https://rorasocial.com/'))).toBe(true);
  });

  test('W-05: a second request repeats anonymous source fetches', async () => {
    await image('/api/share/preview/verse/303.jpg');
    const before = h.fetched.length;
    await image('/api/share/preview/verse/303.jpg');
    expect(h.fetched.length).toBeGreaterThan(before);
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

  test('W-05: an unreadable post has the generic model', async () => {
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

// PLATFORM-SWEEP 2.2.5 W-05: actual routes/resolver/anonymous post authority,
// moderation repository/filter, card authority and image renderer, isolated IO.
describe('W-05 public-only crawler cards', () => {
  const image = (path) => request(app).get(path).buffer(true).parse((res, done) => {
    const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => done(null, Buffer.concat(chunks)));
  });
  const card = (type, id = 501) => request(app).get(`/s/${type}/${id}/old-private-title?card=1`);
  const generic = response => {
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.text).toContain('<meta property="og:title" content="Rora" />');
    expect(response.text).toContain('<meta name="twitter:title" content="Rora" />');
    expect(response.text).not.toMatch(/Private marker|old-private-title|My Library|Inner Circle|fixture_owner|hero-303|501\.jpg/);
  };
  const post = (type = 'post') => ({ id: 501, user_id: OWNER, verse_type: type === 'post' ? null : 'self_verse',
    verse_id: type === 'post' ? null : '303', verse_subaccount_id: type === 'post' ? null : 90, visibility: 'public',
    text_content: 'Private marker', media: [], metadata: {}, post_type: 'post' });
  function seedPost(type = 'post') {
    h.store.tables.rora_posts.push(post(type));
    h.store.tables.verse_sub_accounts.push({ id: 90, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club',
      deactivated_at: null, purged_at: null, acc_settings: {}, profiledata: {} });
  }
  test.each(['post', 'verse-post'])('%s public text has a snippet; every denial is the identical brand HTML/image', async type => {
    seedPost(type);
    const good = await card(type);
    expect(good.text).toContain('<meta property="og:description" content="Private marker" />');
    expect(good.text).toContain('<meta name="twitter:description" content="Private marker" />');
    expect(good.headers['content-security-policy']).toContain("script-src https://rorasocial.com");
    let refusedHtml, refusedImage;
    for (const state of ['private', 'followers', 'missing-visibility', 'soft_hidden', 'quarantined', 'removed', 'archived', 'lifecycle', 'missing']) {
      const current = post(type);
      h.store.tables.rora_posts = [current]; h.store.tables.moderation_subject_state = []; h.hidden = false;
      if (['private', 'followers'].includes(state)) current.visibility = state;
      if (state === 'missing-visibility') current.visibility = null;
      if (['soft_hidden', 'quarantined', 'removed'].includes(state)) h.store.tables.moderation_subject_state = [
        { subject_type: 'post', subject_id: '501', owner_user_id: OWNER, visibility_state: state, decision_state: 'pending_review', metadata: {} }];
      if (state === 'archived') {
        if (type === 'post') { current.visibility = 'private'; } // native archive applies to Verse works
        else current.metadata = { reader: { kind: 'work', archivedAt: '2026-11-04T00:00:00Z' } };
      }
      if (state === 'lifecycle') h.hidden = true;
      if (state === 'missing') h.store.tables.rora_posts = [];
      h.fetched = [];
      const denied = await card(type); generic(denied);
      const bytes = await image(`/api/share/preview/${type}/501.jpg?v=old-public-version`);
      expect(bytes.status).toBe(200); expect(bytes.headers['cache-control']).toContain('no-store');
      refusedHtml ??= denied.text; refusedImage ??= bytes.body;
      expect(denied.text, state).toBe(refusedHtml); expect(bytes.body.equals(refusedImage), state).toBe(true);
      expect(h.fetched, state).toEqual([]);
    }
    // Public control after all refusals: no negative permission cache either.
    h.store.tables.rora_posts = [post(type)]; h.store.tables.moderation_subject_state = []; h.hidden = false;
    expect((await card(type)).text).toContain('Private marker');
  });
  test.each(['invite_only', 'private', 'unlisted', 'missing', 'archived', 'held', 'hidden-owner', 'unknown-owner', 'contained', 'unknown-containment', 'first-generation'])
    ('Verse %s never leaks catalog fields and the JSON catalog contract stays separate', async state => {
      const verse = h.store.tables.verses[0];
      if (['invite_only', 'private', 'unlisted'].includes(state)) verse.visibility = state;
      if (state === 'missing') h.store.tables.verses = [];
      if (state === 'archived') verse.status = 'archived';
      if (state === 'held') h.store.tables.moderation_subject_state = [{ subject_type: 'verse', subject_id: '303', visibility_state: 'soft_hidden' }];
      if (state === 'hidden-owner') h.ownerHidden = true;
      if (state === 'unknown-owner') h.ownerHidden = null;
      if (state === 'contained') h.contained.add(303);
      if (state === 'unknown-containment') h.containmentUnknown = true;
      if (state === 'first-generation') { verse.verse_id = 140; verse.recipeKey = null; h.store.tables.verse_recipe_instances = []; }
      const target = state === 'first-generation' ? 140 : 303;
      generic(await card('verse', target));
      h.fetched = [];
      const bytes = await image(`/api/share/preview/verse/${target}.jpg?v=previous`);
      expect(bytes.status).toBe(200); expect(h.fetched).toEqual([]);
      expect(bytes.body.equals((await image('/api/share/preview/verse/99999.jpg')).body)).toBe(true);
      // 2.2.19k S1.4: an invite-only Verse has no share link, so its JSON resolve is refused too; so does an unlisted one
      // (owner, 19 Nov: "share button ( ONLY if its a public verse)").
      if (state === 'unlisted') expect((await request(app).get('/api/share/resolve/verse/303')).status).toBe(404);
      if (state === 'invite_only') expect((await request(app).get('/api/share/resolve/verse/303')).status).toBe(404);
    });
  test.each(['moderation_subject_state', 'verses', 'verse_recipe_instances'])('failed %s read is not public authority', async table => {
    h.failures[table] = { code: 'fixture_offline', message: 'Private marker' };
    generic(await card('verse', 303));
    h.fetched = [];
    expect((await image('/api/share/preview/verse/303.jpg')).status).toBe(200);
    expect(h.fetched).toEqual([]);
    delete h.failures[table];
    expect((await card('verse', 303)).text).toContain('My Library');
  });
  test('real post suppression read failure stays generic, then recovers', async () => {
    seedPost(); h.failures.moderation_subject_state = { code: 'fixture_offline', message: 'Private marker' };
    generic(await card('post')); h.fetched = [];
    expect((await image('/api/share/preview/post/501.jpg')).status).toBe(200); expect(h.fetched).toEqual([]);
    delete h.failures.moderation_subject_state;
    expect((await card('post')).text).toContain('Private marker');
  });
  test('a legacy name-keyed predefined post still resolves through the canonical authority', async () => {
    seedPost('verse-post'); const row = h.store.tables.rora_posts[0];
    row.verse_id = 'aesthetics'; row.verse_type = 'aesthetics';
    h.store.tables.verse_sub_accounts[0].verse_id = 1; h.store.tables.verse_sub_accounts[0].versetype = 'aesthetics';
    h.store.tables.media_legacy_context_aliases = [{ context_label: 'aesthetics', verse_type: 'aesthetics' }];
    expect((await card('verse-post')).text).toContain('Private marker');
    h.store.tables.verses.find(v => v.verse_id === 1).status = 'archived'; generic(await card('verse-post'));
  });
  test.each(['board', 'tracker'])('legacy %s JSON is distinct from its unproven crawler model', async type => {
    const payload = { type, id: 501, title: 'Private marker', previewImage: 'https://api.rorasocial.com/media/hidden' };
    const spy = vi.spyOn(service, 'resolveShare').mockResolvedValue(payload);
    generic(await card(type));
    expect((await request(app).get(`/api/share/resolve/${type}/501`)).body.share).toEqual(payload);
    h.fetched = []; await image(`/api/share/preview/${type}/501.jpg`); expect(h.fetched).toEqual([]);
    spy.mockRestore();
  });
  test.each([true, null])('hidden or unknown profile lifecycle %s is generic; public is the control', async hidden => {
    expect((await card('profile', OWNER)).text).toContain('Fixture Owner');
    h.ownerHidden = hidden; generic(await card('profile', OWNER));
  });
  test('2.2.19k S7: a minor\'s public profile is the plain card with the black image; the adult control describes them', async () => {
    expect((await card('profile', OWNER)).text).toContain('Fixture Owner');
    h.minor = true;
    const minor = await card('profile', OWNER);
    expect(minor.text).not.toContain('Fixture Owner');
    expect(minor.text).toContain('/api/share/preview-error/square.jpg');
    h.fetched = [];
    const bytes = await image(`/api/share/preview/profile/${OWNER}.jpg`);
    expect(bytes.status).toBe(200); expect(h.fetched).toEqual([]);
    h.minor = false;
  });
  test('public metadata is HTML escaped and never changes script policy', async () => {
    seedPost(); h.store.tables.rora_posts[0].text_content = 'A <script>fixture</script> & "quoted"';
    const html = await card('post');
    expect(html.text).toContain('A &lt;script&gt;fixture&lt;/script&gt; &amp; &quot;quoted&quot;');
    expect(html.text).not.toContain('<script>fixture');
    expect(html.headers['content-security-policy']).not.toContain('unsafe-inline');
    expect(html.text).toContain('/share-card-redirect.js'); expect(html.text).not.toContain('http-equiv="refresh"');
  });
  test('old rendered bytes cannot survive an object fence while the public post still exists', async () => {
    seedPost(); h.store.tables.rora_posts[0].media = [{ kind: 'image', url: 'https://api.rorasocial.com/media/v1/o/benign-fixture' }];
    const html = await card('post'); expect(html.text).toMatch(/api\/share\/preview\/post\/501\.jpg\?v=[a-f0-9]+/);
    const first = await image('/api/share/preview/post/501.jpg?v=constant');
    expect(h.fetched).toContain('https://api.rorasocial.com/media/v1/o/benign-fixture');
    vi.stubGlobal('fetch', async url => { h.fetched.push(String(url)); return new Response('', { status: 403 }); });
    h.fetched = [];
    const revoked = await image('/api/share/preview/post/501.jpg?v=constant');
    expect(h.fetched).toContain('https://api.rorasocial.com/media/v1/o/benign-fixture');
    expect(revoked.body.equals(first.body)).toBe(false);
    expect(revoked.headers['cache-control']).toContain('no-store');
  });
  test('authority errors are generic in both crawler endpoints but retain JSON error status; no GET attribution writes', async () => {
    const spy = vi.spyOn(service, 'resolveShare').mockRejectedValue(new Error('private internal marker'));
    generic(await card('post'));
    const unavailable = await image('/api/share/preview/post/501.jpg');
    spy.mockRestore();
    const unknown = await image('/api/share/preview/post/501.jpg');
    expect(unavailable.body.equals(unknown.body)).toBe(true);
    const api = await request(app).get('/api/share/resolve/post/501'); expect(api.status).toBe(404);
    seedPost(); await card('post'); await image('/api/share/preview/post/501.jpg');
    expect(h.opens).toBe(0);
  });
});
