import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { attach, ADB, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const file = process.argv[2]; assert.ok(file && !existsSync(file));
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync(ADB, ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString() }; let s;
try {
  s = await attach({ start: false });
  out.viewportBefore = await s.eval(`({ width: innerWidth, height: innerHeight, hidden: document.hidden })`);
  out.backToList = await s.eval(`(() => { const button = document.querySelector('button[aria-label="Back to conversations"]'); button?.click(); return Boolean(button); })()`);
  await sleep(500);
  if (!out.backToList) {
    out.verseHubNavigation = await s.eval(`(() => { const button = document.querySelector('.main-dock-btn[data-tutorial-anchor="nav-verses"]'); button?.click(); return Boolean(button); })()`);
    await sleep(1000);
  }
  // Closing the phone pane can retain the header in the DOM. Presence alone
  // is not visibility; Home/document.hidden establish the required state.
  out.conversationHeaderMountedBeforeHome = await s.eval(`Boolean(document.querySelector('.main-chat-head'))`);
  out.routeBeforeHome = await s.eval(`({ route: location.pathname, queryThreadId: new URLSearchParams(location.search).get('threadId') })`);
  adb('shell', 'input', 'keyevent', '3'); out.homeAtUtc = new Date().toISOString();
  const hiddenDeadline = Date.now() + 5000;
  do { await sleep(250); out.hidden = await s.eval('document.hidden'); } while (!out.hidden && Date.now() < hiddenDeadline);
  out.topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
  assert.equal(out.hidden, true); assert.ok(out.topActivity?.startsWith('com.sec.android.app.launcher/'));
} catch { out.error = 'Background state not confirmed'; process.exitCode = 1; }
finally { s?.close(); adb('forward', '--remove', 'tcp:9222'); out.finishedAtUtc = new Date().toISOString(); out.forwardRemoved = true; writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); }
process.stdout.write(JSON.stringify(out) + '\n');
