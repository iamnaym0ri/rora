import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Device, adb, sleep } from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import { tap, snapshot } from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';

const here = new URL('.', import.meta.url), file = new URL(process.argv[2] || 'friends-journey.json', here);
assert.ok(!existsSync(file), 'Preserve each observation');
const out = { atUtc: new Date().toISOString(), R: 'fda3262a7a64dbc00c31d2a95097dd8f0ef8313e', build: 'pr-20', checks: {}, limitations: [], mutations: [], errors: [] };
const d = new Device(out);
const wait = async expression => assert.ok(await d.until(expression, 10000), expression);
const listSelector = '.main-feed-mobile-friends-sheet .main-friends-list';
const listState = () => d.ev(`(() => { const n=document.querySelector('${listSelector}'); return {connected:!!n?.isConnected,top:n?.scrollTop,height:n?.clientHeight,width:n?.clientWidth,total:n?.scrollHeight,rows:n?.children.length}; })()`);
const swipe = async (selector, delta) => {
  const point = await d.ev(`(() => {const n=document.querySelector(${JSON.stringify(selector)}),r=n?.getBoundingClientRect();if(!r?.width||!r.height)return null;const x=r.x+r.width/2,y=r.y+r.height/2;return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),end:Math.round(Math.max(35,Math.min(innerHeight-60,y+${delta}))*devicePixelRatio),hit:n.contains(document.elementFromPoint(x,y))};})()`);
  assert.ok(point?.hit, 'Gesture must start inside the visible intended surface');
  adb('shell', 'input', 'swipe', String(point.x), String(point.y), String(point.x), String(point.end), '360');
  await sleep(400);
};
const cleanup = () => d.ev(`({inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow,focusLabel:document.activeElement?.getAttribute('aria-label'),sheet:!!document.querySelector('.main-friends-sheet'),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction))})`);

try {
  assert.equal(adb('forward', '--list').trim(), '');
  await d.connect();
  d.s.on(event => {
    if (event.method === 'Network.requestWillBeSent') {
      const request = event.params.request, url = new URL(request.url);
      if (url.hostname === 'api.rorasocial.com' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method))
        out.mutations.push({ method: request.method, path: url.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/, '$1<operation>') });
    }
    if (event.method === 'Runtime.exceptionThrown') out.errors.push(event.params.exceptionDetails.text);
  });
  await d.s.send('Runtime.enable');
  out.before = await snapshot(d);
  assert.equal(out.before.actions, 0);
  assert.equal(out.before.route, '/main/feed');
  out.entry = await d.ev(`[...document.scripts].find(n=>n.type==='module'&&n.src.includes('/assets/'))?.getAttribute('src')`);
  assert.equal(out.entry, JSON.parse(readFileSync(new URL('after-install.json', here))).entry.path);
  out.viewport = await d.ev(`({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})`);
  out.initialCleanup = await cleanup();

  await tap(d, `document.querySelector('button[aria-label="Open Friends Corner"]')`);
  await wait(`document.querySelector('${listSelector} .main-friend-sticky')`);
  await sleep(400);
  out.checks.initial = await listState();
  if (out.checks.initial.total > out.checks.initial.height) await swipe(listSelector, -90);
  out.checks.beforeProfile = await listState();
  if (out.checks.beforeProfile.top <= 0) out.limitations.push('Available list did not provide nonzero native scroll; fractional restoration is not certified by this run.');
  if (out.checks.initial.rows < 5) out.limitations.push('Only ' + out.checks.initial.rows + ' existing friends are available; five-row/full-list and long-distance native scrolling remain carried isolated evidence.');

  await tap(d, `[...document.querySelectorAll('${listSelector} .main-friend-sticky')].find(n=>{const r=n.getBoundingClientRect(),l=n.closest('.main-friends-list').getBoundingClientRect();return r.top>=l.top&&r.bottom<=l.bottom})`);
  await wait(`location.pathname.startsWith('/profile/')`);
  adb('shell', 'input', 'keyevent', '4');
  await wait(`location.pathname==='/main/feed'&&document.querySelector('${listSelector}')`);
  await sleep(400);
  out.checks.returned = await listState();
  out.checks.liveModal = await d.ev(`(() => {const n=document.querySelector('.main-friends-sheet');return {connected:!!n?.isConnected,focus:!!n?.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section')?.closest('[inert]'),currentHost:n?.parentElement?.parentElement===document.querySelector('.main-shell-root.is-phone')};})()`);
  assert.ok(out.checks.returned.connected && out.checks.returned.height > 0 && out.checks.returned.width > 0);
  assert.ok(Math.abs(out.checks.returned.top - out.checks.beforeProfile.top) <= 1, 'Back did not preserve the accepted position');
  if (out.checks.beforeProfile.top > 0) assert.ok(out.checks.returned.top > 0, 'Nonzero restoration cannot pass at zero');
  assert.ok(Object.values(out.checks.liveModal).every(Boolean), 'Focus/isolation must bind to the current live sheet');
  out.checks.snapshot = await d.ev(readFileSync(new URL('../r8-android-install/inspect-friends.js', here), 'utf8'));
  assert.ok(out.checks.snapshot.saved.some(row => row.current && Math.abs(row.top - out.checks.beforeProfile.top) <= 1));

  await swipe(listSelector, out.checks.returned.top > 0 ? 90 : -90);
  out.checks.afterUserScroll = await listState();
  await sleep(800);
  out.checks.afterSettled = await listState();
  assert.ok(out.checks.afterSettled.connected && Math.abs(out.checks.afterSettled.top - out.checks.afterUserScroll.top) <= 1, 'Restoration overrode subsequent user scroll');
  out.checks.userPositionChanged = Math.abs(out.checks.returned.top - out.checks.afterUserScroll.top) > 1;
  if (!out.checks.userPositionChanged) out.limitations.push('Native gesture did not yield a different scroll position; no-overwrite observation is limited by this fixture.');

  await swipe('.main-friends-sheet .main-mobile-sheet-handle', 150);
  await wait(`!document.querySelector('.main-friends-sheet')`);
  out.checks.dismissal = await cleanup();
  assert.equal(out.checks.dismissal.inert, 0);
  assert.equal(out.checks.dismissal.bodyOverflow, out.initialCleanup.bodyOverflow);
  assert.equal(out.checks.dismissal.htmlOverflow, out.initialCleanup.htmlOverflow);
  assert.equal(out.checks.dismissal.focusLabel, 'Open Friends Corner');
  await tap(d, `document.querySelector('button[aria-label="Open Friends Corner"]')`);
  await wait(`document.querySelector('${listSelector} .main-friend-sticky')`);
  await sleep(400);
  out.checks.reopened = await listState();
  assert.equal(out.checks.reopened.top, 0, 'Explicit dismissal must retire the return target');
  await tap(d, `document.querySelector('.main-friends-sheet button[aria-label="Close"]')`);
  await wait(`!document.querySelector('.main-friends-sheet')`);
  out.cleanup = await cleanup();
  assert.equal(out.cleanup.inert, 0);
  assert.equal(out.cleanup.focusLabel, 'Open Friends Corner');
  assert.equal(out.cleanup.bodyOverflow, out.initialCleanup.bodyOverflow);
  assert.equal(out.cleanup.htmlOverflow, out.initialCleanup.htmlOverflow);
  assert.ok(out.cleanup.fetchNative && out.cleanup.transactionNative);
  out.after = await snapshot(d);
  assert.equal(out.after.actions, 0);
  assert.deepEqual(out.after.drafts, out.before.drafts);
  assert.deepEqual(out.errors, []);
  assert.ok(out.mutations.every(row => row.path === '/rora/main/pullUser' || row.path.includes('/push/')), 'Unexpected non-read API action');
  out.result = 'PASS_OBSERVED_WITH_LIMITS';
} catch (error) { out.result = 'FAIL_OR_INCOMPLETE'; out.error = String(error); process.exitCode = 1; }
finally {
  d.close(); adb('forward', '--remove', 'tcp:9222');
  out.forwardList = adb('forward', '--list').trim(); out.finishedAtUtc = new Date().toISOString();
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  process.stdout.write(JSON.stringify({result:out.result,error:out.error,checks:out.checks,limitations:out.limitations,mutations:out.mutations}) + '\n');
}
