// Release 2.2.19n addendum (owner, 20 Nov 2026): adding an account goes back one screen at a time (a swipe to the
// right, the arrow or Back), Log in and Create account never pile up, and the sheet's title names the account.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addAccountBackStep, cameFrom, fromScreen, swipeAxis, swipeBackDecision, swipeStartAllowed, SWIPE,
} from './addAccountGestures.js';
import { historyIndex, readAddAccountFlow, rememberAddAccountFlow, startAddAccount } from './accountSwitch.js';
import { accountsSheetTitle } from './accountUnread.js';

function memoryStorage() {
  const map = new Map();
  const store = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
  return () => store;
}

test('the flow remembers where it began in the history, and reads it back', () => {
  const storage = memoryStorage();
  const now = () => 1_000_000;
  rememberAddAccountFlow({ origin: '/profile/rora', account: '28', originIdx: 4 }, { storage, now });
  assert.deepEqual(readAddAccountFlow({ id: 28 }, { storage, now }), { origin: '/profile/rora', originIdx: 4 });
  rememberAddAccountFlow({ origin: '/profile/rora', account: '28', originIdx: 'x' }, { storage, now });
  assert.equal(readAddAccountFlow({ id: 28 }, { storage, now }).originIdx, null, 'an unreadable index is null');
  assert.equal(readAddAccountFlow({ id: 30 }, { storage, now }), null, 'another account has no flow');
  assert.equal(historyIndex(3), 3);
  assert.equal(historyIndex(-1), null);
  assert.equal(historyIndex(1.5), null);
  assert.equal(historyIndex('2'), null);
});

test('starting to add an account records the history index of the page it began on', () => {
  const storage = memoryStorage();
  const now = () => 2_000_000;
  const went = [];
  startAddAccount('login', { navigate: (path) => went.push(path), account: '28', origin: '/profile/rora', originIdx: 7, storage, now });
  assert.deepEqual(went, ['/login?account=add']);
  assert.deepEqual(readAddAccountFlow({ id: 28 }, { storage, now }), { origin: '/profile/rora', originIdx: 7 });
});

test('back is one step of history while the entry behind belongs to the flow, the last step landing on its origin', () => {
  const flow = { origin: '/profile/rora', originIdx: 4 };
  // Profile (4) › Log in (5) › Create account (6)
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: 6 }), { kind: 'history', lands: 'screen' });
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: 5 }), { kind: 'history', lands: 'origin' });
  // No usable index (a reload, an old record): the origin itself.
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: null }), { kind: 'origin', path: '/profile/rora' });
  assert.deepEqual(addAccountBackStep({ flow: { origin: '', originIdx: null }, historyIdx: 5 }), { kind: 'origin', path: '/profile' });
  assert.deepEqual(addAccountBackStep({ flow: null, historyIdx: 5 }), { kind: 'origin', path: '/profile' });
  // At or before the origin (history rewritten under it): never steps into a page before the flow.
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: 4 }), { kind: 'origin', path: '/profile/rora' });
});

test('Log in and Create account say which one opened the other, so the link back steps back instead', () => {
  assert.deepEqual(fromScreen('login'), { roraAddAccountFrom: 'login' });
  assert.equal(cameFrom(fromScreen('login'), 'login'), true);
  assert.equal(cameFrom(fromScreen('register'), 'login'), false);
  assert.equal(cameFrom(null, 'login'), false);
  assert.equal(cameFrom('login', 'login'), false);
});

test('a swipe decides its direction after a few pixels: rightwards and mostly sideways is back', () => {
  assert.equal(swipeAxis(3, 2), '', 'not yet');
  assert.equal(swipeAxis(20, 4), 'back');
  assert.equal(swipeAxis(20, 12), 'back', 'up to the slope');
  assert.equal(swipeAxis(20, 13), 'none', 'too steep: a scroll');
  assert.equal(swipeAxis(-20, 0), 'none', 'leftwards');
  assert.equal(swipeAxis(0, 30), 'none', 'a scroll');
  assert.equal(SWIPE.lockPx, 10);
});

test('let go past a third of the screen, or flick, and it goes back; else it settles', () => {
  assert.equal(swipeBackDecision({ dx: 130, ms: 900, width: 384 }), 'back', 'a third of 384 is 128');
  assert.equal(swipeBackDecision({ dx: 120, ms: 900, width: 384 }), 'cancel', 'slow and short');
  assert.equal(swipeBackDecision({ dx: 70, ms: 120, width: 384 }), 'back', 'a flick (0.58 px/ms)');
  assert.equal(swipeBackDecision({ dx: 50, ms: 60, width: 384 }), 'cancel', 'too short to be a flick');
  assert.equal(swipeBackDecision({ dx: 0, ms: 100, width: 384 }), 'cancel');
  assert.equal(swipeBackDecision({ dx: 200, ms: 0, width: 0 }), 'back', 'an unknown width counts as 360');
});

function el(tag, { attrs = {}, className = '', parent = null, scrollWidth = 0, clientWidth = 0, editable = false } = {}) {
  return {
    nodeType: 1, tagName: tag.toUpperCase(), className, parentElement: parent, scrollWidth, clientWidth,
    isContentEditable: editable,
    hasAttribute: (name) => Object.hasOwn(attrs, name),
    getAttribute: (name) => (Object.hasOwn(attrs, name) ? attrs[name] : null),
  };
}

test('a swipe never begins in a field, a dialog, the showcase carousel or anything that scrolls sideways', () => {
  const page = el('div', { className: 'auth-shell login-page' });
  const card = el('div', { className: 'auth-entry-card', parent: page });
  const style = (overflowX) => () => ({ overflowX });
  assert.equal(swipeStartAllowed(el('p', { parent: card }), { getStyle: style('visible') }), true);
  assert.equal(swipeStartAllowed(el('input', { parent: card })), false);
  assert.equal(swipeStartAllowed(el('textarea', { parent: card })), false);
  assert.equal(swipeStartAllowed(el('div', { parent: card, editable: true })), false);
  assert.equal(swipeStartAllowed(el('span', { parent: el('div', { attrs: { role: 'dialog' }, parent: page }) })), false);
  assert.equal(swipeStartAllowed(el('img', { parent: el('div', { className: 'login-carousel-viewport', parent: page }) })), false);
  assert.equal(swipeStartAllowed(el('span', { parent: el('div', { attrs: { 'data-no-swipe-back': '' }, parent: page }) })), false);
  const strip = el('div', { parent: page, scrollWidth: 900, clientWidth: 380 });
  assert.equal(swipeStartAllowed(el('span', { parent: strip }), { getStyle: style('auto') }), false);
  assert.equal(swipeStartAllowed(el('span', { parent: strip }), { getStyle: style('hidden') }), true, 'clipped, not scrollable');
});

test("the sheet's title is the signed-in account's display name, then its username", () => {
  assert.equal(accountsSheetTitle({ name: 'Rora', username: 'rora' }), "Rora's Accounts");
  assert.equal(accountsSheetTitle({ displayName: 'Josh' }), "Josh's Accounts");
  assert.equal(accountsSheetTitle({ username: '@rora' }), "rora's Accounts");
  assert.equal(accountsSheetTitle({}, [{ current: true, displayName: 'Night Owl', username: 'owl' }]), "Night Owl's Accounts");
  assert.equal(accountsSheetTitle({ name: '   ' }, [{ current: true, username: 'owl' }]), "owl's Accounts");
  assert.equal(accountsSheetTitle(null), 'Your Accounts');
});
