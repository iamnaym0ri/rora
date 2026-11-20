// Release 2.2.19k (owner brief S7, E5–E11; contract S7 "Preview images"): the preview model a render page draws, the
// routes crawlers and the render page call, and a real capture in headless Chromium (skipped where no browser is
// installed). No production data; every authority is a stub with the real call shape.
import http from 'node:http';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'link-preview-test-secret-0123456789abcdef';
const ref = await import('../mediaArch/mediaReference.js');
ref.resetMediaReferenceKeys();
const pm = await import('../shareArch/previewModel.js');
const renderer = await import('../shareArch/previewRenderer.js');

const gw = (key) => ref.mediaUrlForObject({ bucket: 'rora-media', objectKey: key });
const servableKeys = new Set();
const authorize = async ({ objectKey }) => (servableKeys.has(objectKey) ? { bucket: 'rora-media', object_key: objectKey } : null);
const restriction = async () => null;

function packetFor({ media = [], showcase = false } = {}) {
  return {
    packetId: 'p1', verse: { verseKey: 'self_verse', verseId: 330, recipeKey: showcase ? 'showcase_wall' : 'reader' },
    content: { contentId: 3452, subaccountId: 77, authorUsername: 'account_behind_persona', authorPfp: gw('user/9/pfp.jpg') },
    packetType: 'media',
    payload: {
      text: 'A work', media: showcase ? [{ url: '/verses/330/showcase/works/3452/image', type: 'image' }] : media,
      mediaPresentation: { mediaItems: showcase ? [{ url: '/verses/330/showcase/works/3452/image', type: 'image' }] : media },
      engagement: { v: 1, kind: 'showcase', stars: { count: 4 } },
      actions: [{ key: 'like', endpoint: '/rora/main/feed/posts/3452/like' }],
    },
    meta: { authorUserId: 9, isSaved: true, fromFriend: true },
  };
}
const postDeps = (over = {}) => ({
  resolveShare: async () => ({ creator: { username: 'persona_name', profilePicture: gw('verse/330/persona.jpg') } }),
  readPost: async (id) => ({ id: Number(id), verse_id: 330, verse_type: 'self_verse' }),
  buildPacket: async () => packetFor(),
  authorize, restriction, ...over,
});

beforeEach(() => { servableKeys.clear(); });

describe('post previews', () => {
  test('a Showcase work: its members-only picture through the preview cover route; nobody\'s packet, the persona as author', async () => {
    servableKeys.add('verse/330/persona.jpg');
    const out = await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => packetFor({ showcase: true }) }));
    expect(out.refused).toBeUndefined();
    const cover = 'https://api.rorasocial.com/api/share/preview-media/post/3452/cover';
    expect(out.model.payload.media[0].url).toBe(cover);
    expect(out.model.payload.mediaPresentation.mediaItems[0].url).toBe(cover);
    expect(out.model.content).toMatchObject({ subaccountId: null, authorUsername: 'persona_name', authorPfp: gw('verse/330/persona.jpg') });
    expect(out.model.meta).toMatchObject({ authorUserId: null, isSaved: false, fromFriend: false });
    expect(out.model.payload.actions).toEqual([]);
    expect(JSON.stringify(out.model)).not.toContain('account_behind_persona');
    expect(out.version).toMatch(/^[A-Za-z0-9_-]{16}$/);
  });
  test('held, removed or restricted media anywhere in the post refuses the preview (the black image)', async () => {
    const media = [{ url: gw('verse/330/a.jpg'), type: 'image' }, { url: gw('verse/330/held.jpg'), type: 'image' }];
    servableKeys.add('verse/330/a.jpg');
    expect(await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => packetFor({ media }) }))).toEqual(pm.REFUSED);
    servableKeys.add('verse/330/held.jpg');
    expect((await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => packetFor({ media }) }))).refused).toBeUndefined();
    const restricted = postDeps({ buildPacket: async () => packetFor({ media }), restriction: async () => ({ kind: 'mature' }) });
    expect(await pm.previewModelFor('post', '3452', restricted)).toEqual(pm.REFUSED);
  });
  test('anything the anonymous share authority refuses (invite-only Verse, not public, held post) is refused', async () => {
    const refusedShare = postDeps({ resolveShare: async () => { throw Object.assign(new Error('Post not found.'), { status: 404 }); } });
    expect(await pm.previewModelFor('post', '3452', refusedShare)).toEqual(pm.REFUSED);
    expect(await pm.previewModelFor('post', '3452', postDeps({ readPost: async () => null }))).toEqual(pm.REFUSED);
    expect(await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => null }))).toEqual(pm.REFUSED);
    expect(await pm.previewModelFor('post', 'abc', postDeps())).toEqual(pm.REFUSED);
  });
  test('the version follows what is drawn', async () => {
    const media = [{ url: gw('verse/330/a.jpg'), type: 'image' }];
    servableKeys.add('verse/330/a.jpg');
    const one = await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => packetFor({ media }) }));
    const two = await pm.previewModelFor('post', '3452', postDeps({ buildPacket: async () => ({ ...packetFor({ media }), payload: { ...packetFor({ media }).payload, text: 'Edited' } }) }));
    expect(one.version).not.toBe(two.version);
  });
});

describe('profile previews', () => {
  const share = { user: { userId: 64, username: 'testing_user', displayName: 'Testing', profilePicture: gw('user/64/pfp.jpg'), bannerPicture: gw('user/64/banner.jpg') } };
  const deps = (age) => ({ resolveShare: async () => share, readAge: async () => age, authorize, restriction });
  test('an adult\'s public profile: pictures a stranger can open, others dropped', async () => {
    servableKeys.add('user/64/pfp.jpg');
    const out = await pm.previewModelFor('profile', 'testing_user', deps({ minorMode: false }));
    expect(out.model).toEqual({ username: 'testing_user', displayName: 'Testing', pfp: gw('user/64/pfp.jpg'), banner: null });
  });
  test('every account that is not a known adult is refused (minor mode, unknown, restricted)', async () => {
    for (const age of [{ minorMode: true }, null, { minorMode: false, restricted: true }, {}]) {
      expect(await pm.previewModelFor('profile', 'testing_user', deps(age))).toEqual(pm.REFUSED);
    }
  });
  test('private, deleted, banned or suspended profiles: the share authority refuses, so does the preview', async () => {
    const hidden = { resolveShare: async () => { throw Object.assign(new Error('Profile not found.'), { status: 404 }); }, readAge: async () => ({ minorMode: false }) };
    expect(await pm.previewModelFor('profile', 'testing_user', hidden)).toEqual(pm.REFUSED);
    expect(await pm.previewModelFor('profile', 'not a name', deps({ minorMode: false }))).toEqual(pm.REFUSED);
  });
});

describe('invite previews', () => {
  const card = { verseId: 330, slug: 'my-verse', name: 'My Verse', heroImageUrl: gw('verse/330/design/hero/a.jpg'), backgroundImageUrl: null,
    author: { userId: 1, username: 'owner', profilePicture: gw('user/1/pfp.jpg') }, identity: { nativeFontFamily: 'serif' } };
  const live = { id: 'a1b2c3d4-0000-4000-8000-000000000001', verse_id: 330, revoked_at: null, expires_at: new Date(Date.now() + 86400000).toISOString(), max_uses: null, use_count: 0 };
  const deps = (over = {}) => ({
    fetchInviteById: async () => live, fetchVerseById: async () => ({ verse_id: 330, status: 'active', is_predefined: false }),
    containmentFor: async () => ({ contained: false }), outreachHiddenVerseIds: async () => new Set(),
    verseShareCards: vi.fn(async () => new Map([[330, card]])), authorize, restriction, ...over,
  });
  test('the key is the invite row with a signature; tampering or another secret refuses', () => {
    const key = pm.invitePreviewKey(live.id);
    expect(pm.readInvitePreviewKey(key)).toBe(live.id);
    expect(pm.readInvitePreviewKey(key.slice(0, -1) + (key.endsWith('A') ? 'B' : 'A'))).toBeNull();
    expect(pm.readInvitePreviewKey(`${live.id}_${'x'.repeat(22)}`)).toBeNull();
  });
  test('a live invite: the Verse card, its pictures through the key-bound route (never the token), listing pictures on', async () => {
    const key = pm.invitePreviewKey(live.id);
    const d = deps();
    const out = await pm.previewModelFor('invite', key, d);
    expect(out.type).toBe('invite');
    expect(out.model.heroImageUrl).toBe(`https://api.rorasocial.com/api/share/preview-media/invite/${key}/hero`);
    // A complete identity, so the widget asks the server for nothing.
    expect(out.model.identity).toEqual({ name: 'My Verse', description: null, descriptionState: 'none', fontClass: null, nativeFontFamily: 'serif' });
    expect(out.model.author.profilePicture).toBeNull();
    expect(out.model.author).not.toHaveProperty('userId');
    expect(d.verseShareCards).toHaveBeenCalledWith([330], null, { listingPictures: true });
  });
  test('revoked, expired, used up, contained, draft or ended Verse: refused', async () => {
    const key = pm.invitePreviewKey(live.id);
    const cases = [
      { fetchInviteById: async () => ({ ...live, revoked_at: '2026-11-01T00:00:00Z' }) },
      { fetchInviteById: async () => ({ ...live, expires_at: '2026-11-01T00:00:00Z' }) },
      { fetchInviteById: async () => ({ ...live, max_uses: 2, use_count: 2 }) },
      { fetchInviteById: async () => null },
      { containmentFor: async () => ({ contained: true }) },
      { containmentFor: async () => ({ unknown: true }) },
      { outreachHiddenVerseIds: async () => new Set([330]) },
      { fetchVerseById: async () => ({ verse_id: 330, status: 'archived' }) },
    ];
    for (const over of cases) expect(await pm.previewModelFor('invite', key, deps(over))).toEqual(pm.REFUSED);
  });
});

describe('verse previews', () => {
  test('by id or address, only when the anonymous authority allows it', async () => {
    const card = { verseId: 330, slug: 'my-verse', name: 'My Verse', heroImageUrl: null };
    const db = { from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: { verse_id: 330 }, error: null }) }) };
    const deps = { supabase: db, resolveShare: vi.fn(async () => ({})), verseShareCards: async () => new Map([[330, card]]), authorize, restriction };
    expect((await pm.previewModelFor('verse', 'my-verse', deps)).model.verseId).toBe(330);
    expect(deps.resolveShare).toHaveBeenCalledWith({ type: 'verse', id: '330', publicPreview: true });
    const refusing = { ...deps, resolveShare: async () => { throw Object.assign(new Error('Verse not found.'), { status: 404 }); } };
    expect(await pm.previewModelFor('verse', '330', refusing)).toEqual(pm.REFUSED);
  });
});

describe('the black image and the logo', () => {
  test('pure black with the star centred, both sizes', async () => {
    for (const [frame, [w, h]] of Object.entries(renderer.PREVIEW_FRAMES)) {
      const { data, info } = await sharp(await renderer.errorImage(frame)).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([w, h]);
      const px = (x, y) => [...data.subarray((y * w + x) * 3, (y * w + x) * 3 + 3)];
      expect(Math.max(...px(5, 5), ...px(w - 5, 5), ...px(w - 5, h - 5))).toBeLessThan(8);
      expect(Math.max(...px(Math.round(w / 2), Math.round(h / 2) - Math.round(Math.min(w, h) * 0.1)))).toBeGreaterThan(80);
    }
  });
  test('a card the badge would cover is fitted whole below the logo band (X\'s wide frame); one clear of it is left alone', async () => {
    // A white card filling 92% of the wide frame's height, as the render page fits the Verse widget.
    const card = { left: 130, top: 25, right: 1070, bottom: 603 };
    const capture = await sharp({ create: { width: 1200, height: 628, channels: 3, background: '#000000' } })
      .composite([{ input: await sharp({ create: { width: 940, height: 578, channels: 3, background: '#ffffff' } }).png().toBuffer(), left: 130, top: 25 }])
      .png().toBuffer();
    const { data } = await sharp(await renderer.withLogo(capture, 1200, 628, { stage: card })).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 1200 + x) * 3, (y * 1200 + x) * 3 + 3)];
    expect(Math.max(...px(600, 40))).toBeLessThan(20); // the band above the card is clear
    expect(Math.min(...px(600, 400))).toBeGreaterThan(235); // the card, moved down, whole
    expect(Math.max(...px(600, 622))).toBeLessThan(20); // and not cut at the bottom
    // A card well clear of the badge (the square frame) is not moved.
    const square = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#000000' } })
      .composite([{ input: await sharp({ create: { width: 994, height: 600, channels: 3, background: '#ffffff' } }).png().toBuffer(), left: 43, top: 240 }])
      .png().toBuffer();
    const kept = await sharp(await renderer.withLogo(square, 1080, 1080, { stage: { left: 43, top: 240, right: 1037, bottom: 840 } })).raw().toBuffer({ resolveWithObject: true });
    const kpx = (x, y) => [...kept.data.subarray((y * 1080 + x) * 3, (y * 1080 + x) * 3 + 3)];
    expect(Math.min(...kpx(540, 245))).toBeGreaterThan(235);
  });
  test('the badge sits top right on a capture, with no box behind it (2.2.19n S9)', async () => {
    const white = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const { data } = await sharp(await renderer.withLogo(white, 1080, 1080)).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 1080 + x) * 3, (y * 1080 + x) * 3 + 3)];
    // The badge's box (216 px wide, 38 px from the top right): its corners are the capture, not black.
    const margin = Math.round(1080 * 0.035);
    const left = 1080 - margin - renderer.badgeWidthFor(1080, 1080);
    for (const [x, y] of [[left + 2, margin + 2], [1080 - margin - 3, margin + 2]]) expect(Math.min(...px(x, y))).toBeGreaterThan(235);
    // The star is there, in its own colours, in the badge's right part.
    let pink = 0;
    for (let y = margin; y < margin + 100; y += 1) for (let x = left + 150; x < 1080 - margin; x += 1) {
      const [r, g, b] = px(x, y);
      if (r > 180 && g < 110 && b > 60) pink += 1;
    }
    expect(pink).toBeGreaterThan(40);
    expect(Math.min(...px(60, 60))).toBeGreaterThan(240); // the capture elsewhere
  });
});

// ── A real capture ─────────────────────────────────────────────────────────────────────────────────────────────
let browserAvailable = false;
try {
  const { chromium } = await import('playwright-core');
  const b = await chromium.launch({ headless: true, chromiumSandbox: false });
  await b.close();
  browserAvailable = true;
} catch { browserAvailable = false; }

describe.skipIf(!browserAvailable)('headless Chromium capture of a render page', () => {
  let server;
  let origin;
  const page = (state) => `<!doctype html><html><head><style>html,body{margin:0;background:#000}</style></head><body>
<div id="rora-preview-root" style="position:fixed;left:0;top:0;width:100vw;height:100vh;background:#fff"><div style="width:50%;height:50%;background:#e11364"></div></div>
<img src="https://example.com/tracker.gif"><script>
setTimeout(() => { document.documentElement.dataset.previewReady = ${JSON.stringify(state)}; }, 150);
</script></body></html>`;
  const seen = [];
  afterAll(async () => { await renderer.closePreviewBrowser(); await new Promise((r) => server?.close(r)); });
  test('waits for the ready signal, captures w×h, adds the logo, blocks other origins; refused draws nothing', async () => {
    server = http.createServer((req, res) => {
      seen.push(req.url);
      const state = req.url.includes('/__preview/profile/refused') ? 'refused' : '1';
      res.writeHead(200, { 'content-type': 'text/html' }).end(page(state));
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    origin = `http://127.0.0.1:${server.address().port}`;
    const origins = new Set([origin]);
    const wide = await renderer.capturePreview({ type: 'post', id: '3452', version: 'v1', frame: 'wide' }, { siteOrigin: origin, origins });
    const meta = await sharp(wide).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1200, 628]);
    const { data } = await sharp(wide).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 1200 + x) * 3, (y * 1200 + x) * 3 + 3)];
    expect(px(100, 100)[0]).toBeGreaterThan(200); // the page's own drawing (pink block)
    // No box behind the logo (2.2.19n S9): just inside the badge's left edge the page's own white shows.
    expect(Math.min(...px(1200 - 22 - renderer.badgeWidthFor(1200, 628) + 3, 25))).toBeGreaterThan(200);
    // Drawn at phone width (400×209 CSS px) at device scale 3 (laptop notes 3), padded to X's 628.
    expect(seen.some((u) => u.startsWith('/__preview/post/3452?v=v1&w=400&h=209'))).toBe(true);
    expect(await renderer.capturePreview({ type: 'profile', id: 'refused', version: 'v1', frame: 'square' }, { siteOrigin: origin, origins })).toBeNull();
    // The page's model request is answered from the proved model, never sent on.
    const modelPage = `<!doctype html><html><body><div id="rora-preview-root" style="position:fixed;inset:0;background:#000"></div><script>
fetch('${origin}/api/share/preview-model/post/3452?v=v2', { credentials: 'omit' }).then((r) => r.json()).then((b) => {
  document.getElementById('rora-preview-root').style.background = b.model && b.model.colour === 'white' ? '#fff' : '#000';
  document.documentElement.dataset.previewReady = '1';
});</script></body></html>`;
    seen.length = 0;
    server.removeAllListeners('request');
    server.on('request', (req, res) => { seen.push(req.url); res.writeHead(200, { 'content-type': 'text/html' }).end(modelPage); });
    const fromModel = await renderer.capturePreview({ type: 'post', id: '3452', version: 'v2', frame: 'square',
      body: { ok: true, type: 'post', version: 'v2', model: { colour: 'white' } } }, { siteOrigin: origin, origins });
    const centre = await sharp(fromModel).extract({ left: 540, top: 700, width: 1, height: 1 }).raw().toBuffer();
    expect(centre[0]).toBeGreaterThan(230);
    expect(seen.some((u) => u.includes('/api/share/preview-model/'))).toBe(false);
  }, 60_000);
});

// ── The routes ─────────────────────────────────────────────────────────────────────────────────────────────────
describe('routes', () => {
  test('the render page\'s data: refused or the model; unknown types refused', async () => {
    const h = { model: { type: 'profile', model: { username: 'u' }, version: 'abc' } };
    vi.resetModules();
    vi.doMock('../shareArch/previewModel.js', async (orig) => ({ ...(await orig()), previewModelFor: async () => h.model }));
    const { apiRouter } = await import('../shareArch/shareController.js');
    const app = express().use('/api/share', apiRouter);
    const ok = await request(app).get('/api/share/preview-model/profile/u');
    expect(ok.body).toEqual({ ok: true, type: 'profile', version: 'abc', model: { username: 'u' } });
    expect(ok.headers['cache-control']).toContain('no-store');
    h.model = { refused: true };
    expect((await request(app).get('/api/share/preview-model/profile/u')).body).toEqual({ ok: true, refused: true });
    expect((await request(app).get('/api/share/preview-model/board/1')).body).toEqual({ ok: true, refused: true });
    const black = await request(app).get('/api/share/preview/profile/u.jpg?f=wide');
    expect(black.headers['content-type']).toContain('image/jpeg');
    expect((await sharp(black.body).metadata()).width).toBe(1200);
    const error = await request(app).get('/api/share/preview-error/square.jpg');
    expect(error.status).toBe(200);
    vi.doUnmock('../shareArch/previewModel.js');
  });
});

describe('cards and links', () => {
  test('an invite card: the Verse for crawlers (no token in any image URL), the black image when not live, /join for people', async () => {
    const h = { invite: { id: 'a1b2c3d4-0000-4000-8000-000000000001' }, model: null };
    vi.resetModules();
    vi.doMock('../verseArch/verseModel.js', async (orig) => ({ ...(await orig()), fetchInviteByToken: async () => h.invite }));
    vi.doMock('../shareArch/previewModel.js', async (orig) => ({ ...(await orig()), previewModelFor: async () => h.model }));
    const { publicEntryRouter } = await import('../shareArch/shareController.js');
    const app = express().use('/s', publicEntryRouter);
    const token = 'Ab3dE6gH9k';
    h.model = { type: 'invite', version: 'v9', model: { name: 'My Verse', slug: 'my-verse', tagline: 'Slow photographs' } };
    const card = await request(app).get(`/s/invite/${token}/my-verse?card=1`).set('user-agent', 'Twitterbot/1.0');
    expect(card.status).toBe(200);
    expect(card.text).toContain('<meta property="og:title" content="My Verse on Rora" />');
    expect(card.text).toMatch(/og:image" content="https:\/\/api\.rorasocial\.com\/api\/share\/preview\/invite\/[^"]+\.jpg\?v=v9"/);
    expect(card.text).toMatch(/twitter:image" content="[^"]+f=wide"/);
    const images = [...card.text.matchAll(/(?:og|twitter):image" content="([^"]+)"/g)].map((m) => m[1]);
    expect(images.length).toBe(2);
    for (const url of images) expect(url).not.toContain(token);
    const tiktok = await request(app).get(`/s/invite/${token}/my-verse?card=1&ua=tiktok`);
    expect(tiktok.text).not.toContain('og:image');
    expect(tiktok.text).not.toContain('twitter:image');
    h.model = { refused: true };
    const refused = await request(app).get(`/s/invite/${token}?card=1`);
    expect(refused.text).toContain('/api/share/preview-error/square.jpg');
    expect(refused.text).not.toContain('My Verse');
    const person = await request(app).get(`/s/invite/${token}/my-verse`).set('user-agent', 'Mozilla/5.0 (iPhone) Safari/604.1');
    expect(person.status).toBe(302);
    expect(person.headers.location).toMatch(new RegExp(`/join/${token}$`));
    vi.doUnmock('../verseArch/verseModel.js');
    vi.doUnmock('../shareArch/previewModel.js');
  });

  test('/api/share/canonical refuses an invite-only Verse and its posts, and adds the short link once the hosts answer', async () => {
    const rows = { verses: { verse_id: 330, slug: 'my-verse', visibility: 'invite_only', status: 'active' }, rora_posts: { verse_id: 330 } };
    vi.resetModules();
    vi.doMock('../shared/db.js', () => ({ supabase: { from: (table) => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: rows[table] || null, error: null }) }) } }));
    const { apiRouter } = await import('../shareArch/shareController.js');
    const app = express().use('/api/share', apiRouter);
    for (const body of [{ type: 'verse', id: '330' }, { type: 'verse-post', id: '3452' }]) {
      const refused = await request(app).post('/api/share/canonical').send(body);
      expect(refused.status).toBe(403);
      expect(refused.body).toMatchObject({ code: 'SHARE_NOT_ALLOWED', reason: 'invite_only' });
    }
    rows.verses = { ...rows.verses, visibility: 'public' };
    (await import('../shareArch/shortLinks.js')).pinShortLinksForTests(true);
    const post = await request(app).post('/api/share/canonical').send({ type: 'verse-post', id: '3452' });
    expect(post.body).toMatchObject({ ok: true, shortUrl: 'https://post.rorasocial.com/3452' });
    const verse = await request(app).post('/api/share/canonical').send({ type: 'verse', id: '330' });
    expect(verse.body.shortUrl).toBe('https://invite.rorasocial.com/my-verse');
    const profile = await request(app).post('/api/share/canonical').send({ type: 'profile', id: 'testing_user' });
    expect(profile.body.shortUrl).toBe('https://profile.rorasocial.com/testing_user');
    (await import('../shareArch/shortLinks.js')).pinShortLinksForTests(false);
    expect((await request(app).post('/api/share/canonical').send({ type: 'verse-post', id: '3452' })).body.shortUrl).toBeNull();
    vi.doUnmock('../shared/db.js');
  });
});
