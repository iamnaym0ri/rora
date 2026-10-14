// Continue only the cleanup/reopen portion after the preserved route-return run.
import assert from 'node:assert/strict';
import { writeFileSync, existsSync } from 'node:fs';
import { Device, adb, sleep } from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import { tap, snapshot } from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const file = new URL('friends-cleanup.json', import.meta.url);
assert.ok(!existsSync(file));
const out = { atUtc: new Date().toISOString(), errors: [], requests: [] }, d = new Device(out);
const state = () => d.ev(`({route:location.pathname,sheet:!!document.querySelector('.main-friends-sheet'),inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow,focus:{tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label'),connected:!!document.activeElement?.isConnected,inert:!!document.activeElement?.closest('[inert]')},fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction))})`);
const clean = s => { assert.equal(s.route, '/main/feed'); assert.equal(s.sheet, false); assert.equal(s.inert, 0); assert.equal(s.bodyOverflow, ''); assert.equal(s.htmlOverflow, ''); assert.ok(s.focus.connected && !s.focus.inert); assert.ok(s.fetchNative && s.transactionNative); };
try {
  assert.equal(adb('forward', '--list').trim(), ''); await d.connect(); await d.s.send('Runtime.enable');
  d.s.on(event => {
    if (event.method === 'Runtime.exceptionThrown') out.errors.push(event.params.exceptionDetails.text);
    if (event.method === 'Network.requestWillBeSent') {
      const r = event.params.request, u = new URL(r.url);
      if (u.hostname === 'api.rorasocial.com' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method)) out.requests.push({method:r.method,path:u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/, '$1<operation>')});
    }
  });
  out.afterProfileReturnDismissal = await state(); clean(out.afterProfileReturnDismissal);
  out.before = await snapshot(d);
  await tap(d, `document.querySelector('button[aria-label="Open Friends Corner"]')`);
  assert.ok(await d.until(`document.querySelector('.main-feed-mobile-friends-sheet .main-friends-list .main-friend-sticky')`, 10000)); await sleep(400);
  out.reopened = await d.ev(`(() => {const n=document.querySelector('.main-feed-mobile-friends-sheet .main-friends-list'),s=n.closest('.main-friends-sheet');return {top:n.scrollTop,rows:n.children.length,connected:n.isConnected,focus:s.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section').closest('[inert]')};})()`);
  assert.equal(out.reopened.top, 0); assert.ok(out.reopened.connected && out.reopened.focus && out.reopened.feedInert);
  await tap(d, `document.querySelector('.main-friends-sheet button[aria-label="Close"]')`);
  assert.ok(await d.until(`!document.querySelector('.main-friends-sheet')`, 10000)); await sleep(100);
  out.afterClose = await state(); clean(out.afterClose);
  out.after = await snapshot(d); assert.equal(out.after.actions, 0); assert.deepEqual(out.after.drafts, out.before.drafts);
  assert.deepEqual(out.errors, []);
  assert.ok(out.requests.every(row => row.path.includes('/push/') || ['/rora/realtime/v1/subscriptions', '/rora/main/presence/heartbeat'].includes(row.path)));
  out.result = 'PASS_TOUCH_CLEANUP_WITH_RECORDED_FOCUS_TARGETS';
} catch (error) { out.result = 'FAIL_OR_INCOMPLETE'; out.error = String(error); process.exitCode = 1; }
finally { d.close(); adb('forward', '--remove', 'tcp:9222'); out.finishedAtUtc = new Date().toISOString(); writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); process.stdout.write(JSON.stringify(out) + '\n'); }
