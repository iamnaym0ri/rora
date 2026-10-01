import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInternalDestination, parseOAuthReturn, externalHttps } from './urlPolicy.js';
import { createSessionBoundary, accountDocumentDestination } from './sessionBoundary.js';
import { registerNativeDismiss, dismissNativeTop } from './backStack.js';
const site = 'https://mobile-trial.test';
test('OS links allow product destinations, strip credentials and never accept external routes', () => {
  assert.equal(parseInternalDestination(`${site}/verse/reader/feed?channel=one&code=secret&next=https://bad.test`, site), '/verse/reader/feed?channel=one');
  assert.equal(parseInternalDestination('/join/invitation', site), '/join/invitation');
  for (const url of ['//bad.test/app', 'https://bad.test/app', 'javascript:alert(1)', `${site}@bad.test/app`, `${site}/admin`, '/verse/x/%2fadmin', '/verse/x/../admin', '/verse/x\\admin', '/app#token', 'http://mobile-trial.test/app']) assert.equal(parseInternalDestination(url, site), null, url);
  assert.equal(externalHttps('file:///secret'), null);
  assert.equal(externalHttps('https://user:secret@example.test'), null);
});
test('the associated app host routes like the website; no other host, scheme or malformed origin is accepted', () => {
  const app = 'https://app.mobile-trial.test';
  assert.equal(parseInternalDestination(`${app}/main/feed`, site), null, 'unchanged without an app origin');
  assert.equal(parseInternalDestination(`${app}/main/feed`, site, [app]), '/main/feed');
  assert.equal(parseInternalDestination(`${app}/s/post/123?invite=x&code=secret`, site, [app]), '/s/post/123?invite=x');
  assert.equal(parseInternalDestination(`${site}/verse/reader`, site, [app]), '/verse/reader');
  for (const url of ['https://api.mobile-trial.test/main/feed', 'http://app.mobile-trial.test/main/feed', `${app}/admin`, `${app}@bad.test/app`, `${app}/app#token`, 'https://bad.test/app']) {
    assert.equal(parseInternalDestination(url, site, [app]), null, url);
  }
  for (const origin of [`${app}/`, `${app}/main`, 'http://app.mobile-trial.test', 'app.mobile-trial.test', '', null]) {
    assert.equal(parseInternalDestination(`${app}/main/feed`, site, [origin]), null, String(origin));
  }
});
test('OAuth return accepts only the exact callback and unambiguous one-use proof', () => {
  const token = 'a'.repeat(43);
  const url = `roratrial://oauth/return?attempt=${token}&state=${token}&code=${token}`;
  assert.equal(parseOAuthReturn(url).code, token);
  for (const invalid of [url + '&code=' + token, url + '&next=https://evil.test', url + '#fragment', url.replace('/return', '/other'), url.replace('roratrial:', 'https:'), url + '&error=mobile_browser_step_required']) assert.equal(parseOAuthReturn(invalid), null);
});
test('account change invalidates delayed work and clears every registered private resource', () => {
  const boundary = createSessionBoundary();
  let revoked = 0;
  const previous = boundary.capture();
  boundary.register(() => { revoked++; throw new Error('one cleanup failed'); });
  boundary.register(() => { revoked++; });
  boundary.reset(2);
  assert.equal(boundary.current(previous), false);
  assert.equal(boundary.account(), 2);
  assert.equal(revoked, 2);
  boundary.reset();
  assert.equal(revoked, 2);
});
test('leaving an account retires module caches through a fresh trusted document', () => {
  assert.equal(accountDocumentDestination(null, '1'), null);
  assert.equal(accountDocumentDestination('1', '1'), null);
  assert.equal(accountDocumentDestination('1', null), '/login');
  assert.equal(accountDocumentDestination('1', '2'), '/app');
  assert.equal(accountDocumentDestination(null, null), null);
});
test('Android back dismisses nested surfaces before navigation and unregisters safely', () => {
  const calls = [];
  const outer = registerNativeDismiss(() => calls.push('outer'));
  const inner = registerNativeDismiss(() => calls.push('inner'));
  assert.equal(dismissNativeTop(), true); inner();
  assert.equal(dismissNativeTop(), true); outer();
  assert.equal(dismissNativeTop(), false);
  assert.deepEqual(calls, ['inner', 'outer']);
});

// ─── Track A cross-track contract: the outreach preview link ─────────

const SITE = 'https://mobile-trial.example';
const TOKEN43 = 'A'.repeat(43);

test('the outreach preview link opens in the app, read-only', () => {
  assert.equal(
    parseInternalDestination(`${SITE}/p/${TOKEN43}`, SITE),
    `/p/${TOKEN43}`,
  );
  assert.equal(parseInternalDestination(`${SITE}/p/${TOKEN43}/`, SITE), `/p/${TOKEN43}/`);
});

test('a preview link is rejected unless the token is exactly the agreed shape', () => {
  for (const token of ['A'.repeat(42), 'A'.repeat(44), '', 'has spaces', 'has/slash', `${'A'.repeat(42)}+`, `${'A'.repeat(42)}=`]) {
    assert.equal(
      parseInternalDestination(`${SITE}/p/${token}`, SITE),
      null,
      `token=${JSON.stringify(token)}`,
    );
  }
});

test('the privilege portal path on the API host is never a deep-link target', () => {
  // Same /p/ shape, different host. The exact-origin rule is what separates
  // them, so this stays correct even though both paths look alike.
  assert.equal(parseInternalDestination(`https://api.rorasocial.com/p/${TOKEN43}`, SITE), null);
  assert.equal(parseInternalDestination(`https://evil.example/p/${TOKEN43}`, SITE), null);
});

test('a preview link carries no consequential query state', () => {
  const parsed = parseInternalDestination(
    `${SITE}/p/${TOKEN43}?join=1&claim=yes&accept=true&invite=abc`,
    SITE,
  );
  // `invite` survives the allowlist by design; join/claim/accept do not, and
  // opening a link must never perform a mutation on its own regardless.
  assert.equal(parsed.includes('join='), false);
  assert.equal(parsed.includes('claim='), false);
  assert.equal(parsed.includes('accept='), false);
});
