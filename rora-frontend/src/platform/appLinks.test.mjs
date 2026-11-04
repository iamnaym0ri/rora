import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseInternalDestination } from './urlPolicy.js';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import { dispatchProductDestination } from './linkDelivery.js';

// Execute native.js with build-time env and native plugins supplied by the fixture.
// The URL parser and document link owner are the actual product modules.
const source = readFileSync(new URL('./native.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?$/gm, '')
  .replaceAll('import.meta.env', 'buildEnv')
  .replace(/\bexport (?=const |async function )/g, '');
function origins(env = {}) {
  return Array.from(vm.runInNewContext(`${source}\nappLinkOrigins();`, { buildEnv: env }));
}
const siteOrigin = 'https://app.rorasocial.com';
const hosts = ['rorasocial.com', 'app.rorasocial.com', 'www.rorasocial.com'];
const tick = () => new Promise(resolve => setImmediate(resolve));

test('W06 bundled origins cover all three exact public hosts and deduplicate the configured alias', () => {
  assert.deepEqual(origins(), hosts.map(host => `https://${host}`));
  assert.deepEqual(origins({ VITE_MOBILE_LINK_ORIGIN: 'https://www.rorasocial.com' }), origins());
  assert.ok(origins({ VITE_MOBILE_LINK_ORIGIN: 'https://isolated.example.test' }).includes('https://isolated.example.test'));
});

test('W06 public aliases resolve the same destinations and keep the existing query allowlist', () => {
  const routes = ['/s/post/42', '/s/verse-post/43', '/s/verse/19', '/s/profile/fixture',
    '/s/board/20', '/s/tracker/21', '/verse/fixture/feed?channel=one',
    '/main/feed?post=9223372036854775807', '/profile/fixture?sharedPost=43',
    '/main/fixture/preview', '/join/fixture', `/p/${'A'.repeat(43)}`];
  for (const host of hosts) {
    for (const path of routes) assert.equal(parseInternalDestination(`https://${host}${path}`, siteOrigin, origins()), path);
    assert.equal(parseInternalDestination(`https://${host}/s/post/42?invite=fixture&code=opaque&next=https://evil.invalid`, siteOrigin, origins()), '/s/post/42?invite=fixture');
  }
});

test('W06 www does not widen scheme, origin, path, numeric ID or credential boundaries', () => {
  const refused = ['http://www.rorasocial.com/s/post/42', 'https://www.rorasocial.com:8443/s/post/42',
    'https://www.rorasocial.com.evil.invalid/s/post/42', 'https://evil.www.rorasocial.com/s/post/42',
    'https://api.rorasocial.com/s/post/42', 'https://www.rorasocial.com./s/post/42',
    'https://user:opaque@www.rorasocial.com/s/post/42', '//www.rorasocial.com/s/post/42',
    'https://www.rorasocial.com/admin', 'https://www.rorasocial.com/.well-known/assetlinks.json',
    'https://www.rorasocial.com/s/post/0', 'https://www.rorasocial.com/s/post/42/extra',
    'https://www.rorasocial.com/main/feed?post=1&post=2', 'https://www.rorasocial.com/main/feed?post=1&sharedPost=2',
    'https://www.rorasocial.com/verse/x/%2fadmin', 'https://www.rorasocial.com/verse/x/%2e%2e/admin',
    'https://www.rorasocial.com/s/post/42#fragment', 'https://www.rorasocial.com/s/post/42\n'];
  for (const url of refused) assert.equal(parseInternalDestination(url, siteOrigin, origins()), null, url);
});

test('W06 www cold launch goes through the existing account-bound content acknowledgement', async () => {
  let listener, starts = 0, launches = 0;
  const owner = createNativeLinkOwner({ siteOrigin, linkOrigins: origins(), token: () => 'fixture-tap' });
  const app = { addListener(name, cb) { assert.equal(name, 'appUrlOpen'); listener = cb; starts++; return Promise.resolve({}); },
    async getLaunchUrl() { launches++; return { url: 'https://www.rorasocial.com/s/verse-post/43' }; } };
  owner.start(app); await tick();
  const pending = owner.getSnapshot().pending;
  assert.equal(pending.path, '/s/verse-post/43');
  assert.equal(pending.account, null);
  owner.start(app);
  listener({ url: 'https://rorasocial.com/s/verse-post/43' });
  assert.equal(owner.getSnapshot().pending.token, pending.token);
  assert.equal(starts, 1); assert.equal(launches, 1);
  owner.bind(pending.token, 'fixture-account');
  assert.equal(owner.ready(pending, 'other-account'), false);
  assert.equal(owner.ready({ ...pending, id: '44' }, 'fixture-account'), false);
  assert.equal(owner.ready(pending, 'fixture-account'), true);
  assert.equal(owner.getSnapshot().pending, null);
});

test('W06 warm event before launch is delivered once, while a later deliberate tap still opens', async () => {
  let listener, resolveLaunch, now = 0, serial = 0;
  const owner = createNativeLinkOwner({ siteOrigin, linkOrigins: origins(), now: () => now, token: () => `fixture-${++serial}` });
  owner.start({ addListener(_name, cb) { listener = cb; return Promise.resolve({}); },
    getLaunchUrl: () => new Promise(resolve => { resolveLaunch = resolve; }) });
  await tick();
  const url = 'https://www.rorasocial.com/s/post/42';
  listener({ url });
  const pending = owner.getSnapshot().pending;
  owner.bind(pending.token, 'fixture-account'); owner.ready(pending, 'fixture-account');
  now = 6000; resolveLaunch({ url }); await tick();
  assert.equal(owner.getSnapshot().pending, null);
  listener({ url });
  assert.notEqual(owner.getSnapshot().pending.token, pending.token);
  owner.close();
});

test('W06 www browser escape keeps its browser path and never enters the protected content gate', async () => {
  const owner = createNativeLinkOwner({ siteOrigin, linkOrigins: origins() });
  owner.receive('https://www.rorasocial.com/s/post/42?rora_web=1&next=https://evil.invalid');
  assert.equal(owner.getSnapshot().pending, null);
  const delivery = owner.take(), opened = [];
  assert.equal(delivery.path, '/s/post/42?rora_web=1');
  assert.equal(await dispatchProductDestination(delivery.path, { siteOrigin,
    navigate() { assert.fail('browser escape must not navigate the app'); }, openBrowser: url => opened.push(url) }), true);
  assert.deepEqual(opened, ['https://app.rorasocial.com/s/post/42?rora_web=1']);
  assert.equal(owner.take(), undefined);
});
