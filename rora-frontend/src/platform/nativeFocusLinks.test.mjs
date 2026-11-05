import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInternalDestination } from './urlPolicy.js';
import { createLinkDeliveryGuard, dispatchProductDestination } from './linkDelivery.js';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import { contentDestination, contentHandoffUrl } from './contentLinks.js';

const siteOrigin = 'https://app.rorasocial.com';
const linkOrigins = ['https://rorasocial.com', siteOrigin, 'https://www.rorasocial.com'];
const tick = () => new Promise(resolve => setImmediate(resolve));
const paths = [
  '/verse/grunge-v/feed?focusPostId=3512',
  '/verse/aesthetics/feed/item?postId=3512',
  '/verse/grunge-v/feed/item?focusPostId=3512',
  '/verse/grunge-v/feed/?focusPostId=9223372036854775807',
  '/verse/aesthetics/feed/item/?postId=9223372036854775807',
];

async function dispatch(path) {
  const navigations = [], browsers = [];
  const accepted = await dispatchProductDestination(path, {
    siteOrigin, navigate: (path, options) => navigations.push({ path, options }),
    openBrowser: url => browsers.push(url), state: { nativeLinkToken: 'fixture' },
  });
  return { accepted, navigations, browsers };
}

test('747 exact Verse feed/focus identifiers survive receipt and dispatch without numeric coercion', async () => {
  for (const origin of linkOrigins) for (const path of paths) {
    const receive = createLinkDeliveryGuard({ siteOrigin, linkOrigins });
    const delivery = receive(origin + path);
    assert.deepEqual(delivery, { kind: 'destination', path });
    assert.deepEqual(await dispatch(delivery.path), {
      accepted: true, navigations: [{ path, options: { state: { nativeLinkToken: 'fixture' } } }], browsers: [],
    });
  }
});

for (const mode of ['cold', 'warm']) test(`747 real native owner ${mode} launch hands the focused destination to dispatch once`, async () => {
  for (const path of paths) {
    let listener;
    const owner = createNativeLinkOwner({ siteOrigin, linkOrigins });
    owner.start({ addListener(name, fn) { assert.equal(name, 'appUrlOpen'); listener = fn; return Promise.resolve({}); },
      getLaunchUrl: async () => mode === 'cold' ? { url: linkOrigins[0] + path } : {} });
    await tick();
    if (mode === 'warm') listener({ url: linkOrigins[2] + path });
    const delivery = owner.take();
    assert.equal(delivery?.path, path);
    assert.equal(owner.getSnapshot().pending, null, 'direct Verse routing does not fabricate a share acknowledgment');
    assert.equal((await dispatch(delivery.path)).navigations[0].path, path);
    listener({ url: siteOrigin + path });
    assert.equal(owner.take(), undefined, 'alias duplicate is coalesced');
  }
});

test('747 separate focused posts are not coalesced into one bare feed', () => {
  const receive = createLinkDeliveryGuard({ siteOrigin });
  for (const id of ['3512', '3513']) {
    const path = `/verse/grunge-v/feed?focusPostId=${id}`;
    assert.equal(receive(path)?.path, path);
  }
});

test('747 new identifier keys are dropped on every non-consuming route', async () => {
  const routes = ['/main/feed', '/profile/fixture', '/settings', '/login', '/s/post/42', '/s/verse-post/43',
    '/verse/grunge-v', '/verse/grunge-v/board', '/verse/grunge-v/profile', '/verse/grunge-v/feed/extra',
    '/verse/grunge-v/feed/item/extra', '/verse/grunge-v/feed/items', '/verse/grunge-v/FEED'];
  for (const route of routes) for (const key of ['focusPostId', 'postId']) {
    const path = `${route}?${key}=3512`;
    assert.equal(parseInternalDestination(path, siteOrigin), route, path);
    assert.equal((await dispatch(path)).navigations[0].path, route, path);
  }
  assert.equal(parseInternalDestination('/verse/grunge-v/feed?postId=3512', siteOrigin), '/verse/grunge-v/feed');
});

test('747 invalid, duplicate and ambiguous new identifiers are dropped through both passes', async () => {
  const pairs = [['/verse/grunge-v/feed', 'focusPostId'], ['/verse/grunge-v/feed/item', 'postId'],
    ['/verse/grunge-v/feed/item', 'focusPostId']];
  const invalid = ['', '0', '-1', '01', '1.5', '1e3', 'NaN', 'Infinity', '99999999999999999999', '%20', '%2B1', '%09', '%0A', '1%26postId%3D2'];
  for (const [route, key] of pairs) {
    for (const query of [...invalid.map(value => `${key}=${value}`), `${key}=3512&${key}=3512`, `${key}=3512&${key}=3513`,
      `${key}=3512&${key.replace('Id', '%49d')}=3512`, 'focusPostId=3512&postId=3513', 'focusPostId=3512&postId=3512']) {
      const path = `${route}?${query}`;
      assert.equal(parseInternalDestination(path, siteOrigin), route, path);
      assert.equal((await dispatch(path)).navigations[0].path, route, path);
    }
  }
});

test('747 additional query keys remain stripped while existing inert keys and refusals are unchanged', async () => {
  const path = '/verse/grunge-v/feed?focusPostId=3512&room=fixture&channel=one&code=opaque&next=https://evil.invalid&redirect=/admin&admin=1&rora_web=1';
  const safe = '/verse/grunge-v/feed?room=fixture&channel=one&focusPostId=3512';
  assert.equal(parseInternalDestination(path, siteOrigin), safe);
  assert.equal((await dispatch(path)).navigations[0].path, safe);
  for (const value of ['https://evil.invalid/verse/grunge-v/feed?focusPostId=3512',
    'https://api.rorasocial.com/verse/grunge-v/feed?focusPostId=3512',
    'http://www.rorasocial.com/verse/grunge-v/feed?focusPostId=3512',
    'https://www.rorasocial.com:8443/verse/grunge-v/feed?focusPostId=3512',
    'https://u:p@www.rorasocial.com/verse/grunge-v/feed?focusPostId=3512',
    '/verse/x/%2f/feed?focusPostId=3512', '/verse/../feed?focusPostId=3512',
    '/verse/grunge-v/feed?focusPostId=3512#fragment', '/verse/grunge-v/feed?focusPostId=%00',
    '//app.rorasocial.com/verse/grunge-v/feed?focusPostId=3512',
    '/main/feed?post=1&post=2', '/main/feed?post=1&sharedPost=2']) {
    assert.equal(parseInternalDestination(value, siteOrigin, linkOrigins), null, value);
    assert.equal((await dispatch(value)).accepted, false, value);
  }
});

for (const mode of ['cold', 'warm']) test(`W05 ${mode} /s links keep exact post identity through authenticated destination dispatch`, async () => {
  for (const type of ['post', 'verse-post']) {
    const id = '9223372036854775807', path = `/s/${type}/${id}`;
    for (const url of [linkOrigins[2] + path, contentHandoffUrl(path)]) {
      let listener;
      const owner = createNativeLinkOwner({ siteOrigin, linkOrigins, token: () => 'fixture-share' });
      owner.start({ addListener(_name, fn) { listener = fn; return Promise.resolve({}); },
        getLaunchUrl: async () => mode === 'cold' ? { url } : {} });
      await tick();
      if (mode === 'warm') listener({ url });
      const pending = owner.getSnapshot().pending;
      assert.equal(pending.path, path); assert.equal(pending.id, id); assert.equal(pending.type, type);
      owner.bind(pending.token, 'fixture-account');
      assert.equal((await dispatch(pending.path)).navigations[0].path, path);
      const target = contentDestination(type, id, { creator: { username: 'fixture' } });
      assert.equal(target, type === 'post' ? `/profile/fixture?post=${id}` : `/main/feed?sharedPost=${id}`);
      assert.equal((await dispatch(target)).navigations[0].path, target);
      assert.equal(owner.ready({ ...pending, id: '1' }, 'fixture-account'), false);
      assert.equal(owner.ready(pending, 'other-account'), false);
      assert.equal(owner.ready(pending, 'fixture-account'), true);
    }
  }
});

test('W05 rora_web escape stays browser-only and new identifiers cannot alter its target', async () => {
  const owner = createNativeLinkOwner({ siteOrigin, linkOrigins });
  owner.receive(`${linkOrigins[2]}/s/verse-post/43?rora_web=1&postId=12&focusPostId=13&next=/admin`);
  assert.equal(owner.getSnapshot().pending, null);
  const delivery = owner.take();
  assert.equal(delivery.path, '/s/verse-post/43?rora_web=1');
  assert.deepEqual(await dispatch(delivery.path), { accepted: true, navigations: [], browsers: [`${siteOrigin}/s/verse-post/43?rora_web=1`] });
});
