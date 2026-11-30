import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { associationResources } from '../../scripts/mobile/associations.mjs';

const read = path => readFileSync(new URL(path, import.meta.url));
const json = path => JSON.parse(read(path));
// 2.2.19k S7: the reviewed Apple file is served from aasa/main.json on rorasocial.com (same bytes); the short hosts
// (post., invite., profile.rorasocial.com) get aasa/short.json. vercel.json routes /.well-known/apple-app-site-association by host.
const apple = json('../../public/.well-known/aasa/main.json');
const android = json('../../public/.well-known/assetlinks.json');
const config = json('../../vercel.json');

// 2.2.19z.15 (owner, 29 Nov): assetlinks.json gains a 4th fingerprint, Google Play's app-signing certificate
// (C5:33…37:D4), so Play-installed builds verify; the 3 reviewed entries and the Apple file are unchanged.
test('W06 website payloads match the reviewed association-2026-11-04.1 bytes (assetlinks: + Play app signing, 2.2.19z.15)', () => {
  for (const [file, hash] of [
    ['aasa/main.json', 'ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2'],
    ['assetlinks.json', '8cdfd25033c94fa9859b64609a53b21eb89ad011e0efdb2666b2bcb2deec71c6'],
  ]) assert.equal(createHash('sha256').update(read('../../public/.well-known/' + file)).digest('hex'), hash, file);
});

test('W06 generator preserves the reviewed app paths and ordered browser escape', () => {
  const resources = associationResources('9W8CN9V8NR', android[0].target.sha256_cert_fingerprints,
    'app.rorasocial.com', 'production', { appId: 'com.rorasocial.app', allowProduction: true, webHost: 'rorasocial.com' });
  assert.deepEqual(resources.apple, apple);
  const components = resources.apple.applinks.details[0].components;
  const excluded = components.findIndex(row => row.exclude && row['?']?.rora_web === '1');
  assert.ok(excluded >= 0 && excluded < components.findIndex(row => row['/'] === '/s/*' && !row.exclude));
  assert.deepEqual(components.filter(row => !row.exclude).map(row => row['/']),
    ['/app', '/s/*', '/verse/*', '/join/*', '/profile/*', '/main/*', '/showcase/*', '/p/*']);
});

test('W06 website routing retains JSON headers, no redirect on Rora\'s own hosts, SPA exclusions and deploy guard', () => {
  assert.equal(config.git.deploymentEnabled, false);
  // 2.2.19k S7: redirects exist only for the short hosts; rorasocial.com, app. and www. are never redirected.
  // 2.2.19z.16: plus the retired sub-site hosts landing. and join. (whole host -> rorasocial.com/landing|waitlist).
  for (const row of config.redirects || []) {
    const host = (row.has || []).find((item) => item.type === 'host');
    assert.ok(host && /^(post|invite|profile|landing|join)\\\.rorasocial\\\.com$/.test(host.value), row.source);
  }
  for (const host of ['rorasocial.com', 'app.rorasocial.com', 'www.rorasocial.com']) {
    const apple = config.rewrites.find((row) => row.source === '/.well-known/apple-app-site-association'
      && (row.has || []).every((item) => item.type !== 'host' || new RegExp(`^(?:${item.value})$`).test(host)));
    assert.equal(apple?.destination, '/.well-known/aasa/main.json', host);
  }
  const spa = new RegExp('^' + config.rewrites.find(row => row.destination === '/index.html').source + '$');
  for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association']) {
    assert.equal(spa.test(path), false);
    assert.ok(config.headers.find(row => row.source === path)?.headers.some(row => row.key === 'Content-Type' && row.value === 'application/json'));
    assert.ok(config.headers.find(row => row.source === path)?.headers.some(row => row.key === 'X-Content-Type-Options' && row.value === 'nosniff'));
  }
  assert.equal(spa.test('/main/feed'), true);
});
