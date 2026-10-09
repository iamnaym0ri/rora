// Observe one owner notification tap; never launches/navigates/clicks the app.
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { Device, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const [file, message] = process.argv.slice(2);
assert.ok(file && !existsSync(file)); assert.match(message || '', /^\d+$/);
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString(), messageId: Number(message), expectedThread: 210, R: '1605270d40847ee95a9d9c869b7c0fa3496cd683', build: 'pr-12', revision: 2, observations: [] };
const dev = new Device(out); dev.track.ids.add(message);
const snapshot = () => dev.ev(`(() => {
  const selected = document.querySelector('.main-thread-row.is-selected');
  const key = selected && Object.keys(selected).find((value) => value.startsWith('__reactFiber$'));
  const row = document.querySelector('[data-message-id="${message}"]');
  const image = row?.querySelector('.main-chat-attachment-link.is-image img');
  const video = row?.querySelector('.main-chat-attachment-video video');
  return { route: location.pathname, hidden: document.hidden, queryThreadId: new URLSearchParams(location.search).get('threadId'), selectedThreadId: key ? String(selected[key]?.key || '') : null, conversationOpen: Boolean(document.querySelector('.main-chat-head')), messageRowPresent: Boolean(row), image: image ? { complete: image.complete, width: image.naturalWidth, height: image.naturalHeight } : null, video: video ? { state: video.getAttribute('data-media-state'), readyState: video.readyState, error: video.error?.code || null } : null };
})()`);
try {
  await dev.connect(); out.initial = await snapshot(); assert.equal(out.initial.hidden, true);
  out.readyAtUtc = new Date().toISOString();
  process.stdout.write(JSON.stringify({ status: 'TAP_OBSERVER_READY', atUtc: out.readyAtUtc, messageId: Number(message) }) + '\n');
  const deadline = Date.now() + 180000; let firstOpen = null, last = '';
  while (Date.now() < deadline) {
    const state = await snapshot(), key = JSON.stringify(state);
    if (key !== last) { const event = { atUtc: new Date().toISOString(), ...state }; out.observations.push(event); process.stdout.write(JSON.stringify(event) + '\n'); last = key; }
    if (!state.hidden && state.conversationOpen && !firstOpen) firstOpen = Date.now();
    if (firstOpen && Date.now() - firstOpen >= 10000) break;
    await sleep(250);
  }
  out.final = await snapshot();
  out.topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
  out.result = !out.final.hidden && out.final.conversationOpen && out.final.selectedThreadId === '210' && out.final.messageRowPresent ? 'PASS' : 'NOT_CONFIRMED';
} catch { out.error = 'Tap observation interrupted; private details omitted'; process.exitCode = 1; }
finally { out.network = dev.net.map(({ t, ...entry }) => entry); dev.close(); adb('forward', '--remove', 'tcp:9222'); out.forwardRemoved = true; out.finishedAtUtc = new Date().toISOString(); writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); }
process.stdout.write(JSON.stringify({ result: out.result, final: out.final, error: out.error || null }) + '\n');
