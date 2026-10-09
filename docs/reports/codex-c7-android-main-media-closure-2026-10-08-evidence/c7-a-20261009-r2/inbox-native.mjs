// C7-A scoped native swipe check; normal app navigation, no message send.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Device, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file = process.argv[2]; assert.ok(file && !existsSync(file));
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString(), R: 'b4642c052118e47f296f9373b494e0deb673d1ae', revision: 1, build: 'pr-10', steps: [] };
const dev = new Device(out);
const state = () => dev.ev(`(() => { const list = document.querySelector('.main-inbox-list'); const b = list?.getBoundingClientRect(); return { open: Boolean(document.querySelector('.main-inbox-overlay.is-visible')), tabs: [...document.querySelectorAll('.main-inbox-tabs [role="tab"]')].map(x => ({ label: x.textContent.trim(), selected: x.getAttribute('aria-selected') === 'true' })), rows: document.querySelectorAll('.main-inbox-row').length, loading: Boolean(document.querySelector('.main-inbox-loading')), rect: b ? { x:b.x,y:b.y,w:b.width,h:b.height,d:devicePixelRatio } : null }; })()`);
const record = async label => { const value = await state(); out.steps.push({ label, atUtc: new Date().toISOString(), ...value }); return value; };
try {
  adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity');
  await dev.connect(); assert.ok(await dev.until('!document.hidden', 5000));
  assert.ok(await dev.ev(`(() => { const b = document.querySelector('.main-dock-btn[data-tutorial-anchor="nav-verses"]'); b?.click(); return Boolean(b); })()`));
  await sleep(1200);
  assert.ok(await dev.ev(`(() => { const b = [...document.querySelectorAll('button[aria-label^="Open inbox"]')].find(x => x.getBoundingClientRect().width > 0); b?.click(); return Boolean(b); })()`));
  assert.ok(await dev.until('document.querySelector(".main-inbox-overlay.is-visible")', 8000));
  await sleep(1000);
  const initial = await record('opened'); assert.ok(initial.tabs.length > 1);
  let empty = null;
  for (let i = 0; i < initial.tabs.length; i++) {
    await dev.ev(`document.querySelectorAll('.main-inbox-tabs [role="tab"]')[${i}]?.click()`); await sleep(700);
    const current = await record('inspect section ' + i);
    if (current.rows === 0 && current.rect?.h > 40) { empty = { i, current }; break; }
  }
  assert.ok(empty, 'Empty section required for scoped swipe');
  const { i, current } = empty; const r = current.rect; const forward = i < initial.tabs.length - 1;
  const point = f => String(Math.round((r.x + r.w * f) * r.d)); const y = String(Math.round((r.y + r.h / 2) * r.d));
  adb('shell', 'input', 'swipe', point(forward ? .8 : .2), y, point(forward ? .2 : .8), y, '220');
  await sleep(1000); const after = await record('real swipe from empty section');
  const expected = initial.tabs[i + (forward ? 1 : -1)].label;
  assert.equal(after.tabs.find(t => t.selected)?.label, expected);
  out.expectedSection = expected;
  adb('shell', 'input', 'keyevent', '4'); await sleep(500);
  out.afterBack = await record('hardware Back'); assert.equal(out.afterBack.open, false);
  out.inboxPosts = dev.net.filter(e => e.method === 'POST' && /\/inbox/.test(e.path)); assert.equal(out.inboxPosts.length, 0);
  out.result = 'PASS';
} catch (error) { out.result = 'INCOMPLETE_OR_FAIL'; out.error = error.code === 'ERR_ASSERTION' ? 'Assertion failed; inspect sanitized steps' : 'Interrupted; private details omitted'; process.exitCode = 1; }
finally {
  // No unsent recipient video cue has been issued; restore required background state.
  adb('shell', 'input', 'keyevent', '3'); await sleep(500);
  out.appHiddenAfter = dev.s ? await dev.ev('document.hidden').catch(() => null) : null;
  out.network = dev.net.map(({t,...rest}) => rest); dev.close(); adb('forward', '--remove', 'tcp:9222');
  out.finishedAtUtc = new Date().toISOString(); out.forwardRemoved = true;
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(JSON.stringify({ result:out.result, steps:out.steps, expected:out.expectedSection, hidden:out.appHiddenAfter, error:out.error || null }) + '\n');
