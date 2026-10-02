import test from 'node:test';
import assert from 'node:assert/strict';
import { transferAttachment, safeAttachmentName, protectedAttachmentUrl, TRANSFER_CHUNK_BYTES } from './attachmentTransfer.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createStreamingMediaController } from './mediaLifecycle.js';
import { createLinkDeliveryGuard, dispatchProductDestination } from './linkDelivery.js';
const API = 'https://api.example.test';
function sink() {
  return { chunks: [], removed: 0, async begin(info) { this.info = info; }, async append(value) { this.chunks.push(value); }, async finish() { return {}; }, async remove() { this.removed++; } };
}
test('attachment destinations are exact API byte routes, never credentials, arbitrary API JSON or traversal', () => {
  assert.equal(protectedAttachmentUrl('/media/v1/o/abc.def?v=1', API), `${API}/media/v1/o/abc.def?v=1`);
  for (const value of ['https://evil.test/media/v1/o/a', '/rora/main/me', '/media/v1/o/a?token=secret', '/media/v1/o/%2e%2e', 'https://u:p@api.example.test/media/v1/o/a']) assert.equal(protectedAttachmentUrl(value, API), null);
  assert.equal(safeAttachmentName('../../evil.html', 'application/pdf'), '_.._evil.pdf');
  assert.throws(() => safeAttachmentName('page', 'text/html'));
});
test('exports include cookies, refuse redirects, stream bounded chunks and validate actual response type/length', async () => {
  const target = sink(); let options;
  const data = new Uint8Array(TRANSFER_CHUNK_BYTES * 3 + 5).fill(65);
  const result = await transferAttachment({ url: `${API}/media/v1/o/x`, name: 'notes.txt', sink: target,
    fetchImpl: async (_url, opts) => { options = opts; return new Response(data, { headers: { 'Content-Type': 'text/plain', 'Content-Length': String(data.length) } }); } });
  assert.equal(options.credentials, 'include'); assert.equal(options.redirect, 'error');
  assert.ok(target.chunks.every(chunk => chunk.length <= TRANSFER_CHUNK_BYTES));
  assert.equal(result.bytes, data.length); assert.equal(target.removed, 0);
});
test('HTML, expired access, interrupted/oversize bodies and cancellation delete partial files', async () => {
  const cases = [
    new Response('<html>login</html>', { headers: { 'Content-Type': 'text/plain' } }),
    new Response('denied', { status: 404 }),
    new Response('short', { headers: { 'Content-Type': 'text/plain', 'Content-Length': '100' } }),
    new Response('too long', { headers: { 'Content-Type': 'text/plain', 'Content-Length': '3' } }),
    new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
  ];
  for (const response of cases) {
    const target = sink();
    await assert.rejects(transferAttachment({ url: API, sink: target, fetchImpl: async () => response }));
    assert.equal(target.removed, 1);
  }
  const controller = new AbortController(); const target = sink();
  target.append = async () => controller.abort();
  await assert.rejects(transferAttachment({ url: API, signal: controller.signal, sink: target, fetchImpl: async () => new Response('notes', { headers: { 'Content-Type': 'text/plain' } }) }), { name: 'AbortError' });
  assert.equal(target.removed, 1);
});
test('video interruption detaches bytes, resume restores seek position without autoplay; account reset prevents another load', () => {
  const boundary = createSessionBoundary(); let activity; let metadata;
  const element = { currentTime: 17, loads: 0, pauses: 0, src: '',
    pause() { this.pauses++; }, load() { this.loads++; }, removeAttribute() { this.src = ''; },
    addEventListener(_event, fn) { metadata = fn; }, removeEventListener() { metadata = null; } };
  const release = createStreamingMediaController(element, { source: `${API}/media/v1/o/x`, boundary, observe(fn) { activity = fn; fn(true); return () => {}; } });
  assert.equal(element.crossOrigin, 'use-credentials');
  activity(false); assert.equal(element.src, '');
  activity(true); element.currentTime = 0; metadata(); assert.equal(element.currentTime, 17);
  boundary.reset(2); const loads = element.loads; activity(true); assert.equal(element.loads, loads); assert.equal(element.src, '');
  release(); assert.equal(element.loads, loads);
});
test('cold/warm duplicate links are coalesced; OAuth is isolated and read-only preview uses canonical browser fallback', async () => {
  const siteOrigin = 'https://rora.example.test'; let now = 0;
  const accept = createLinkDeliveryGuard({ siteOrigin, now: () => now });
  assert.deepEqual(accept(`${siteOrigin}/join/invite`), { kind: 'destination', path: '/join/invite' });
  assert.equal(accept(`${siteOrigin}/join/invite`), null);
  now = 4000; assert.ok(accept(`${siteOrigin}/join/invite`));
  assert.equal(accept('https://evil.test/app'), null);
  const token = 'a'.repeat(43);
  assert.equal(accept(`roratrial://oauth/return?attempt=${token}&state=${token}&code=${token}`).kind, 'oauth');
  const calls = [];
  await dispatchProductDestination(`/p/${token}`, { siteOrigin, navigate: p => calls.push(['route', p]), openBrowser: p => calls.push(['browser', p]) });
  assert.deepEqual(calls, [['browser', `${siteOrigin}/p/${token}`]]);
  await dispatchProductDestination('/verse/books/feed', { siteOrigin, navigate: p => calls.push(['route', p]) });
  assert.deepEqual(calls[1], ['route', '/verse/books/feed']);
});
test('a link on the associated app host is delivered as the same in-app destination as the website link', async () => {
  const siteOrigin = 'https://rora.example.test'; const linkOrigin = 'https://app.rora.example.test'; let now = 0;
  const accept = createLinkDeliveryGuard({ siteOrigin, linkOrigins: [linkOrigin], now: () => now });
  assert.deepEqual(accept(`${linkOrigin}/s/post/42`), { kind: 'destination', path: '/s/post/42' });
  assert.equal(accept(`${siteOrigin}/s/post/42`), null, 'one destination delivered twice by the OS is coalesced');
  assert.equal(accept('https://api.rora.example.test/s/post/42'), null);
  const token = 'b'.repeat(43);
  const delivery = accept(`${linkOrigin}/p/${token}`);
  const calls = [];
  await dispatchProductDestination(delivery.path, { siteOrigin, navigate: p => calls.push(['route', p]), openBrowser: p => calls.push(['browser', p]) });
  assert.deepEqual(calls, [['browser', `${siteOrigin}/p/${token}`]], 'read-only preview still opens the canonical website');
});

test('iOS opaque origin retains an authenticated link through login and registration without accepting other custom origins', async () => {
  const { normalizeNextPath, withNextQuery } = await import('../main/utils/authNext.js');
  const { getSafeNavigationTarget } = await import('../main/utils/safeNavigation.js');
  const previous = globalThis.window;
  globalThis.window = { location: { protocol: 'capacitor:', hostname: 'localhost', port: '', origin: 'null' } };
  try {
    assert.equal(normalizeNextPath('/verse/books/feed?channel=one'), '/verse/books/feed?channel=one');
    assert.equal(withNextQuery('/login?error=oauth_two_factor_required', '/join/token'), '/login?error=oauth_two_factor_required&next=%2Fjoin%2Ftoken');
    for (const value of ['capacitor://evil/app', 'file:///app', 'https://evil.test/app', '//evil/app']) assert.equal(getSafeNavigationTarget(value, { requireSameOrigin: true }), null);
  } finally { globalThis.window = previous; }
});

test('the iOS document served from the configured app host is the bundled origin; no other custom host is', async () => {
  const { getSafeNavigationTarget, navigationBaseUrl } = await import('../main/utils/safeNavigation.js');
  const bundledHosts = ['localhost', 'app.rora.example.test'];
  const previous = globalThis.window;
  globalThis.window = { location: { protocol: 'capacitor:', hostname: 'app.rora.example.test', port: '', origin: 'null' } };
  try {
    assert.equal(navigationBaseUrl(window.location, bundledHosts), 'capacitor://app.rora.example.test');
    assert.equal(navigationBaseUrl(window.location), 'null', 'an unconfigured custom host is not trusted');
    const inside = getSafeNavigationTarget('/verse/books/feed?channel=one', { requireSameOrigin: true, bundledHosts });
    assert.equal(inside?.sameOrigin, true);
    assert.equal(inside?.pathname, '/verse/books/feed');
    for (const value of ['capacitor://localhost/app', 'capacitor://evil/app', 'file:///app', 'https://evil.test/app', '//evil/app']) {
      assert.equal(getSafeNavigationTarget(value, { requireSameOrigin: true, bundledHosts }), null, value);
    }
  } finally { globalThis.window = previous; }
});


test('camera cancellation and denial map to distinct normal outcomes without widening accepted files', async () => {
  const { pickerFailure, acceptsJpeg } = await import('./devicePicker.js');
  assert.deepEqual(pickerFailure(new Error('User cancelled photos app')), { state: 'cancelled' });
  assert.equal(pickerFailure(new Error('User denied access to camera')).state, 'denied');
  assert.equal(pickerFailure(new Error('User denied access to camera')).settings, true);
  assert.equal(acceptsJpeg('application/pdf,text/plain'), false);
  assert.equal(acceptsJpeg('image/*,video/*'), true);
});


test('Main picker enforces the existing six-file, 8 MiB and MIME upload contract before creating previews', async () => {
  const { normalizeIncomingAssets, revokeMediaAssets, toAcceptString } = await import('../main/composer/lib/mediaUtils.js');
  const png = new File([new Uint8Array([137, 80, 78, 71])], 'photo.png', { type: 'image/png' });
  const tooBig = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' });
  const movie = new File(['movie'], 'phone.mov', { type: 'video/quicktime' });
  const result = normalizeIncomingAssets('post', [], [tooBig, movie, ...Array(7).fill(png)]);
  assert.equal(result.nextAssets.length, 6);
  assert.equal(result.errors.length, 3);
  assert.match(result.errors[0], /8 MB/);
  assert.match(result.errors[1], /not a supported/);
  assert.match(result.errors[2], /up to 6/);
  assert.equal(toAcceptString('post').includes('video/quicktime'), false);
  revokeMediaAssets(result.nextAssets);
});
