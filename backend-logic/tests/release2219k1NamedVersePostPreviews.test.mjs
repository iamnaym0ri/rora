// Release 2.2.19k.1 (laptop notes 6; owner 19 Nov: "If sharing a post then that the post image needs to show on that
// square"): a post in a built-in (name-keyed) Verse previews as its picture. Rora pictures on the anonymous authority
// every post uses; a licensed provider's picture (the Pexels feed) through the preview picture route, fetched from the
// provider's image host only and re-encoded. No production data; every authority is a stub with the real call shape.
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'link-preview-test-secret-0123456789abcdef';
const ref = await import('../mediaArch/mediaReference.js');
ref.resetMediaReferenceKeys();
const pm = await import('../shareArch/previewModel.js');
const pp = await import('../shareArch/providerPicture.js');

const gw = (key) => ref.mediaUrlForObject({ bucket: 'rora-media', objectKey: key });
const PEXELS = 'https://images.pexels.com/photos/4888470/pexels-photo-4888470.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940';
const servableKeys = new Set();
const authorize = async ({ objectKey }) => (servableKeys.has(objectKey) ? { bucket: 'rora-media', object_key: objectKey } : null);

/** The share payload resolveShare builds for a stranger (buildVersePostPayload), only the fields the model reads. */
const shareWith = (media) => ({
  type: 'verse-post', id: 5380, verseKind: 'predefined', verseType: 'aesthetics',
  creator: { userId: 9, username: 'someone', displayName: 'Someone', profilePicture: gw('user/9/pfp.jpg') },
  text: 'A caption', media,
});
const namedDeps = (media, over = {}) => ({
  resolveShare: async () => shareWith(media),
  readPost: async (id) => ({ id: Number(id), verse_id: 'aesthetics', verse_type: 'aesthetics' }),
  buildPacket: async () => { throw new Error('a built-in Verse post has no Joined-feed packet'); },
  authorize, restriction: async () => null, ...over,
});

beforeEach(() => { servableKeys.clear(); pp.resetProviderPictureCache(); });

describe('a built-in Verse post previews as its picture', () => {
  test('a provider picture (the Pexels feed): drawn through the preview picture route, nothing else in the model', async () => {
    const out = await pm.previewModelFor('post', '5380', namedDeps([{ id: 'a', url: PEXELS, kind: 'image', isCover: true }]));
    expect(out.refused).toBeUndefined();
    expect(out.type).toBe('post');
    expect(out.pictureSource).toBe(PEXELS);
    expect(Object.keys(out.model)).toEqual(['payload']);
    expect(out.model.payload.media).toHaveLength(1);
    expect(out.model.payload.media[0].kind).toBe('image');
    expect(out.model.payload.media[0].url).toMatch(/^https:\/\/api\.rorasocial\.com\/api\/share\/preview-media\/post\/5380\/picture\?v=[A-Za-z0-9_-]{12}$/);
    // No caption, no author: the picture fills the frame.
    expect(JSON.stringify(out.model)).not.toMatch(/someone|caption|pexels/i);
    expect(out.version).toMatch(/^[A-Za-z0-9_-]{16}$/);
  });

  test('the version follows the picture', async () => {
    const one = await pm.previewModelFor('post', '5380', namedDeps([{ url: PEXELS, kind: 'image' }]));
    const two = await pm.previewModelFor('post', '5380', namedDeps([{ url: PEXELS.replace('4888470', '4888471'), kind: 'image' }]));
    expect(one.version).not.toBe(two.version);
  });

  test('a Rora picture a stranger can open is drawn as is; held, removed or restricted refuses (the black image)', async () => {
    servableKeys.add('posts/5380/a.jpg');
    const own = await pm.previewModelFor('post', '5380', namedDeps([{ url: gw('posts/5380/a.jpg'), kind: 'image' }]));
    expect(own.model.payload.media).toEqual([{ url: gw('posts/5380/a.jpg'), kind: 'image' }]);
    expect(own.pictureSource).toBeNull();
    // Any Rora picture in the post counts, not only the one drawn (a held second picture, a held video poster).
    const held = [{ url: PEXELS, kind: 'image' }, { url: gw('posts/5380/held.jpg'), kind: 'image' }];
    expect(await pm.previewModelFor('post', '5380', namedDeps(held))).toEqual(pm.REFUSED);
    const heldPoster = [{ url: gw('posts/5380/a.jpg'), kind: 'image' }, { url: gw('posts/5380/v.mp4'), kind: 'video', posterUrl: gw('posts/5380/held.jpg') }];
    expect(await pm.previewModelFor('post', '5380', namedDeps(heldPoster))).toEqual(pm.REFUSED);
    const restricted = namedDeps([{ url: gw('posts/5380/a.jpg'), kind: 'image' }], { restriction: async () => ({ kind: 'mature' }) });
    expect(await pm.previewModelFor('post', '5380', restricted)).toEqual(pm.REFUSED);
  });

  test('the first picture, else a video\'s poster', async () => {
    const media = [{ url: 'https://images.pexels.com/videos/1/clip.mp4', kind: 'video', posterUrl: 'https://images.pexels.com/videos/1/poster.jpg' },
      { url: PEXELS, kind: 'image' }];
    expect((await pm.previewModelFor('post', '5380', namedDeps(media))).pictureSource).toBe(PEXELS);
    expect((await pm.previewModelFor('post', '5380', namedDeps(media.slice(0, 1)))).pictureSource).toBe('https://images.pexels.com/videos/1/poster.jpg');
    expect(pm.firstPicture([PEXELS])).toBe(PEXELS);
    expect(pm.firstPicture([{ url: 'https://x/clip.webm' }])).toBeNull();
  });

  test('no picture, or one on any other host: the generated card, as before', async () => {
    expect(await pm.previewModelFor('post', '5380', namedDeps([]))).toBe(pm.UNSUPPORTED);
    expect(await pm.previewModelFor('post', '5380', namedDeps(undefined))).toBe(pm.UNSUPPORTED);
    for (const url of ['https://example.com/a.jpg', 'http://images.pexels.com/a.jpg', 'https://images.pexels.com.example.com/a.jpg',
      'https://www.pexels.com/photo/1/', 'https://user@images.pexels.com/a.jpg', 'https://images.pexels.com:8443/a.jpg']) {
      expect(await pm.previewModelFor('post', '5380', namedDeps([{ url, kind: 'image' }]))).toBe(pm.UNSUPPORTED);
    }
  });

  test('whatever the anonymous share authority refuses is refused', async () => {
    const refusedShare = namedDeps([{ url: PEXELS }], { resolveShare: async () => { throw Object.assign(new Error('Post not found.'), { status: 404 }); } });
    expect(await pm.previewModelFor('post', '5380', refusedShare)).toEqual(pm.REFUSED);
    expect(await pm.previewModelFor('post', '5380', namedDeps([{ url: PEXELS }], { readPost: async () => null }))).toEqual(pm.REFUSED);
  });
});

const png = await sharp({ create: { width: 3000, height: 2000, channels: 4, background: { r: 200, g: 40, b: 90, alpha: 0.5 } } }).png().toBuffer();
describe('the provider picture', () => {
  const respond = (body, type = 'image/png', status = 200) => new Response(body, { status, headers: { 'content-type': type } });

  test('only https on a provider image host', () => {
    expect(pp.providerPictureUrl(PEXELS)).toBe(PEXELS);
    expect(pp.providerPictureUrl('https://images.unsplash.com/photo-1')).toBe('https://images.unsplash.com/photo-1');
    for (const url of ['https://www.pexels.com/photo/1/', 'http://images.pexels.com/a.jpg', 'https://images.pexels.com.evil.test/a.jpg',
      'https://user:pw@images.pexels.com/a.jpg', 'https://images.pexels.com:444/a.jpg', 'https://api.rorasocial.com/a.jpg', '', null, 'not a url']) {
      expect(pp.providerPictureUrl(url)).toBeNull();
    }
  });

  test('fetched without credentials or redirects, re-encoded as a bounded JPEG, cached', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, init }); return respond(png); };
    const out = await pp.providerPictureJpeg(PEXELS, { fetchImpl });
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['jpeg', 1600, 1067, false]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(PEXELS);
    expect(calls[0].init).toMatchObject({ redirect: 'error', credentials: 'omit' });
    expect(await pp.providerPictureJpeg(PEXELS, { fetchImpl })).toBe(out);
    expect(calls).toHaveLength(1);
  });

  test('not an image, not found, too large, or not a provider: null, and never fetched off the list', async () => {
    let fetched = 0;
    expect(await pp.providerPictureJpeg(PEXELS, { fetchImpl: async () => respond('<html>', 'text/html') })).toBeNull();
    expect(await pp.providerPictureJpeg(PEXELS, { fetchImpl: async () => respond('', 'image/png', 404) })).toBeNull();
    expect(await pp.providerPictureJpeg(PEXELS, { fetchImpl: async () => respond(Buffer.alloc(9 * 1024 * 1024), 'image/jpeg') })).toBeNull();
    expect(await pp.providerPictureJpeg(PEXELS, { fetchImpl: async () => respond(Buffer.from('not really a png'), 'image/png') })).toBeNull();
    expect(await pp.providerPictureJpeg('https://example.com/a.jpg', { fetchImpl: async () => { fetched += 1; return respond(png); } })).toBeNull();
    expect(fetched).toBe(0);
  });
});

describe('the preview picture route', () => {
  test('post/<id>/picture: the re-encoded provider picture while the preview is allowed; 404 otherwise', async () => {
    const h = { model: { type: 'post', model: {}, version: 'v', pictureSource: PEXELS }, bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) };
    const seen = [];
    vi.resetModules();
    vi.doMock('../shareArch/previewModel.js', async (orig) => ({ ...(await orig()), previewModelFor: async () => h.model }));
    vi.doMock('../shareArch/providerPicture.js', async (orig) => ({ ...(await orig()), providerPictureJpeg: async (url) => { seen.push(url); return h.bytes; } }));
    const { apiRouter } = await import('../shareArch/shareController.js');
    const app = express().use('/api/share', apiRouter);
    const ok = await request(app).get('/api/share/preview-media/post/5380/picture?v=abc');
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toContain('image/jpeg');
    expect(ok.headers['cache-control']).toBe('private, no-store');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    expect(seen).toEqual([PEXELS]);
    h.model = { refused: true };
    expect((await request(app).get('/api/share/preview-media/post/5380/picture')).status).toBe(404);
    h.model = { type: 'post', model: {}, version: 'v', pictureSource: null };
    expect((await request(app).get('/api/share/preview-media/post/5380/picture')).status).toBe(404);
    h.model = { type: 'post', model: {}, version: 'v', pictureSource: PEXELS };
    h.bytes = null;
    expect((await request(app).get('/api/share/preview-media/post/5380/picture')).status).toBe(404);
    expect((await request(app).get('/api/share/preview-media/post/abc/picture')).status).toBe(404);
    vi.doUnmock('../shareArch/previewModel.js');
    vi.doUnmock('../shareArch/providerPicture.js');
  });
});
