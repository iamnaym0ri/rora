import test from 'node:test';
import assert from 'node:assert/strict';
import { createMainPageHistory, mainPageHistory, mainPageIdentity } from '../mobile/mainPageHistory.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { phoneListDestination } from '../messages/hooks/usePhoneListNavigation.js';

const user = { id: 7, username: 'reader' };
const loc = (pathname, key = pathname, state = null) => ({ pathname, key, state });

test('list swipe order has one destination per gesture and no wrap', () => {
  assert.equal(phoneListDestination('dms', -100), 'lookInto');
  assert.equal(phoneListDestination('lookInto', 100), 'dms');
  assert.equal(phoneListDestination('dms', 100), 'back');
  assert.equal(phoneListDestination('lookInto', -100), null);
  for (const dx of [0, 59, -59, NaN, Infinity]) assert.equal(phoneListDestination('dms', dx), null);
  assert.equal(phoneListDestination('unknown', 100), null);
});

test('history recognizes actual Main pages and excludes route-backed detours', () => {
  for (const page of ['feed', 'messages', 'verses', 'overview']) assert.equal(mainPageIdentity(loc(`/main/${page}`), user), page);
  for (const route of ['/settings', '/main/reader/preview', '/profile/other', '/main/messages/detail', '/main', '/profile/%ZZ']) {
    assert.equal(mainPageIdentity(loc(route), user), null, route);
  }
  assert.equal(mainPageIdentity(loc('/profile/reader'), user), 'profile');
  assert.equal(mainPageIdentity(loc('/profile/reader', 'p', { mainProfileReturn: { path: '/main/messages' } }), user), null);
});

test('Settings, preview and profile returns do not replace the previous actual page', () => {
  for (const detour of ['/settings', '/main/reader/preview', '/profile/other']) {
    const h = createMainPageHistory();
    h.visit(loc('/main/feed'), user);
    h.visit(loc('/main/messages', 'm1'), user);
    h.visit(loc(detour), user);
    h.visit(loc('/main/messages', 'm2'), user);
    assert.deepEqual(h.back(loc('/main/messages', 'm2'), user), { path: '/main/feed', state: null });
  }
});

test('Main query/state snapshots survive the return and overlay state is not captured', () => {
  const h = createMainPageHistory();
  const verses = { ...loc('/main/verses', 'v', { openVerseLibrary: true }), search: '?view=owned', hash: '#anchor' };
  h.visit(verses, user);
  h.visit(loc('/main/messages'), user);
  h.visit(loc('/profile/reader', 'detour', { mainProfileReturn: { path: '/main/messages' } }), user);
  assert.deepEqual(h.back(loc('/main/messages'), user), { path: '/main/verses?view=owned#anchor', state: { openVerseLibrary: true } });
});

test('known POP retires forward entries before a new Messages visit', () => {
  const h = createMainPageHistory();
  h.visit(loc('/main/feed', 'f'), user);
  h.visit(loc('/main/overview', 'o'), user);
  h.visit(loc('/main/feed', 'f'), user, 'POP');
  h.visit(loc('/main/messages', 'm'), user);
  assert.equal(h.back(loc('/main/messages', 'm'), user).path, '/main/feed');
});

test('fresh Messages uses the safe home and replacing return does not add a back loop', () => {
  const h = createMainPageHistory();
  h.visit(loc('/main/messages', 'first'), user, 'POP');
  const destination = h.back(loc('/main/messages'), user);
  assert.equal(destination.path, '/main/verses');
  h.visit(loc(destination.path, 'replaced'), user, 'REPLACE');
  h.visit(loc('/main/messages', 'again'), user);
  assert.equal(h.back(loc('/main/messages'), user).path, '/main/verses');
  h.visit(loc('/main/verses', 'replaced-again'), user, 'REPLACE');
  assert.equal(h.back(loc('/main/verses'), user).path, '/main/verses');
});

test('actual own Profile is a valid previous page', () => {
  const h = createMainPageHistory();
  h.visit(loc('/profile/reader'), user);
  h.visit(loc('/main/messages'), user);
  assert.equal(h.back(loc('/main/messages'), user).path, '/profile/reader');
});

test('account changes and absent user cannot expose another account history', () => {
  const h = createMainPageHistory();
  h.visit(loc('/main/feed'), user);
  h.visit(loc('/main/messages'), user);
  assert.equal(h.back(loc('/main/messages'), { ...user, id: 8 }).path, '/main/verses');
  h.visit(loc('/main/overview'), user);
  h.visit(loc('/settings'), null);
  assert.equal(h.back(loc('/main/messages'), user).path, '/main/verses');
});

test('session boundary clears module history, including same-account reauthentication', () => {
  mainPageHistory.visit(loc('/main/feed'), user);
  mainPageHistory.visit(loc('/main/messages'), user);
  nativeSessionBoundary.reset(user.id, { reason: 'session_start' });
  assert.equal(mainPageHistory.back(loc('/main/messages'), user).path, '/main/verses');
});

test('long sessions retain only the latest 24 pages', () => {
  const h = createMainPageHistory();
  for (let n = 0; n < 40; n++) h.visit(loc(`/main/${n % 2 ? 'overview' : 'feed'}`, String(n)), user);
  let current = loc('/main/overview');
  for (let n = 0; n < 23; n++) {
    const next = h.back(current, user);
    assert.notEqual(next.path, '/main/verses');
    current = loc(next.path);
  }
  assert.equal(h.back(current, user).path, '/main/verses');
});
