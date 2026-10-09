// C7-A real-tap text send: run only AFTER recipient notification/tap evidence.
// MutationObserver starts before the tap, including the F-MW1 preparation gap.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Device, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const [mode, file] = process.argv.slice(2);
assert.ok(['online', 'offline'].includes(mode));
assert.ok(file && !existsSync(file));
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
const setting = (key) => adb('shell', 'settings', 'get', 'global', key);
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString(), mode, R: 'b4642c052118e47f296f9373b494e0deb673d1ae', revision: 1, build: 'pr-10', thread: 210, settingsBefore: { wifi: setting('wifi_on'), data: setting('mobile_data') } };
const dev = new Device(out);
let networkChanged = false;
const restoreNetwork = () => { adb('shell', 'svc', 'wifi', out.settingsBefore.wifi === '1' ? 'enable' : 'disable'); adb('shell', 'svc', 'data', out.settingsBefore.data === '1' ? 'enable' : 'disable'); networkChanged = false; };
try {
  await dev.connect();
  assert.equal(await dev.ev('document.hidden'), false, 'Require foreground after A7 tap case');
  out.opened = await dev.openThread(210); assert.ok(['ok', 'already open'].includes(out.opened));
  out.composerBefore = await dev.ev(`({ length: document.querySelector('.main-chat-compose textarea')?.value.length ?? null, files: document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length })`);
  assert.equal(out.composerBefore.length, 0, 'Preserve existing composer draft'); assert.equal(out.composerBefore.files, 0);
  const cue = `[8B test] C7-A ${mode} ${new Date().toISOString().slice(11, 19).replaceAll(':', '')}`;
  out.cue = cue; dev.track.cues.push(cue);
  await dev.ev(`(() => {
    const cue = ${JSON.stringify(cue)}, start = performance.now();
    const timeline = []; let last = '';
    const sample = () => {
      const rows = [...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((row) => (row.querySelector('.main-chat-text')?.textContent || '').trim() === cue).map((row) => ({ state: row.classList.contains('is-failed') ? 'failed' : row.classList.contains('is-pending') ? 'pending' : 'sent', serverId: /^\\d+$/.test(row.getAttribute('data-message-id') || '') ? row.getAttribute('data-message-id') : null, label: row.querySelector('.main-chat-row-status, .main-chat-row-failed')?.textContent?.trim() || null }));
      const signature = JSON.stringify(rows);
      if (signature !== last && timeline.length < 200) { timeline.push({ ms: Math.round(performance.now() - start), atUtc: new Date().toISOString(), rows }); last = signature; }
    };
    const observer = new MutationObserver(sample);
    observer.observe(document.querySelector('.main-messages-center'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    sample(); window.__c7TextObservation = { timeline, observer, sample };
  })()`);
  if (mode === 'offline') {
    networkChanged = true;
    adb('shell', 'svc', 'wifi', 'disable'); adb('shell', 'svc', 'data', 'disable');
    assert.ok(await dev.until('!navigator.onLine', 20000)); out.offlineAtUtc = new Date().toISOString();
  }
  out.tapAtUtc = new Date().toISOString();
  await dev.typeAndSend(cue, { realTap: true });
  if (mode === 'offline') {
    await sleep(3500);
    out.offlineRows = await dev.ev('window.__c7TextObservation.timeline');
    assert.ok(out.offlineRows.at(-1)?.rows.some((row) => row.state === 'pending'));
    restoreNetwork(); out.reconnectAtUtc = new Date().toISOString();
    assert.ok(await dev.until('navigator.onLine', 30000));
  }
  const settled = await dev.until(`(() => { window.__c7TextObservation.sample(); const rows = window.__c7TextObservation.timeline.at(-1)?.rows || []; return rows.length === 1 && rows[0].state === 'sent'; })()`, 40000, 100);
  await sleep(1000);
  out.timeline = await dev.ev('window.__c7TextObservation.timeline');
  out.maxRowsAtOnce = Math.max(...out.timeline.map((entry) => entry.rows.length));
  out.serverCopies = await dev.ev(`(async () => { const response = await fetch('https://api.rorasocial.com/rora/main/messages/threads/210?limit=20', { credentials: 'include' }); const body = await response.json(); return { status: response.status, serverDate: response.headers.get('date'), messages: (body.messages || []).filter((message) => message.body === ${JSON.stringify(cue)}).map((message) => ({ id: message.id, createdAt: message.createdAt, visibleAt: message.visibleAt, attachmentCount: message.attachments?.length || 0 })) }; })()`);
  assert.ok(settled); assert.equal(out.maxRowsAtOnce, 1); assert.equal(out.serverCopies.messages.length, 1);
  out.result = 'PASS';
} catch (error) { out.result = 'INCOMPLETE_OR_FAIL'; out.error = error.code === 'ERR_ASSERTION' ? 'Scenario assertion failed; inspect recorded evidence' : 'Scenario interrupted; private details omitted'; process.exitCode = 1; }
finally {
  if (networkChanged) { restoreNetwork(); out.connectivityRestoredAfterInterruption = true; }
  if (dev.s) { try { out.timeline = await dev.ev(`(() => { const value = window.__c7TextObservation; if (!value) return null; value.observer.disconnect(); value.sample(); delete window.__c7TextObservation; return value.timeline; })()`); } catch { /* app context unavailable */ } }
  out.network = dev.net.map(({ t, ...entry }) => entry);
  out.settingsAfter = { wifi: setting('wifi_on'), data: setting('mobile_data') };
  dev.close(); adb('forward', '--remove', 'tcp:9222');
  out.finishedAtUtc = new Date().toISOString(); out.forwardRemoved = true;
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(JSON.stringify({ result: out.result, cue: out.cue, maxRowsAtOnce: out.maxRowsAtOnce, serverCopies: out.serverCopies, settingsAfter: out.settingsAfter, error: out.error || null }) + '\n');
