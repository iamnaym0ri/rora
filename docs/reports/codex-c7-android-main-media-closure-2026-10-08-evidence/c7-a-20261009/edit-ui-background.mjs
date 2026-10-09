// Inspect a controlled OLD own test row in thread 2 while Android stays Home.
// No send/save/read credit; request guards reject thread 210 and all API writes.
// This is background DOM/layout evidence, not foreground touch/TalkBack proof.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Device, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const outFile = new URL('./edit-ui-background.json', import.meta.url);
if (existsSync(outFile)) throw new Error('Evidence file exists');
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
const top = () => /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString(), R: 'b4642c052118e47f296f9373b494e0deb673d1ae', revision: 1, build: 'pr-10', targetThread: 2, guardedRequests: [], steps: [] };
const dev = new Device(out);
const step = (label, data) => { const row = { atUtc: new Date().toISOString(), label, ...data }; out.steps.push(row); process.stdout.write(JSON.stringify(row) + '\n'); };
const draftHash = `async () => { const j = JSON.parse(localStorage.getItem('rora.recovery.v1') || '{}'); const rows = (j.rows || []).filter((row) => row.type === 'draft').map(({ key, account, value }) => ({ key, account, value })); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows))))].map((v) => v.toString(16).padStart(2, '0')).join(''); }`;
const pointState = () => dev.ev(`({ route: location.pathname, hidden: document.hidden, conversationOpen: Boolean(document.querySelector('.main-chat-head')) })`);
const css = `el => { if (!el) return null; const s = getComputedStyle(el), r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, background: s.backgroundColor, color: s.color, borderColor: s.borderColor, display: s.display, fontSize: s.fontSize, overflowX: Math.max(0, el.scrollWidth - el.clientWidth) }; }`;
let navigated = false;
try {
  out.topBefore = top(); assert.ok(out.topBefore?.startsWith('com.sec.android.app.launcher/'));
  await dev.connect();
  out.before = await pointState(); assert.equal(out.before.hidden, true); assert.equal(out.before.route, '/profile/mr.jj'); assert.equal(out.before.conversationOpen, false);
  out.draftValuesBefore = await dev.ev(`(${draftHash})()`);
  dev.s.on((message) => {
    if (message.method !== 'Fetch.requestPaused') return;
    const p = message.params, url = new URL(p.request.url);
    const prohibited = p.request.method !== 'GET' && p.request.method !== 'OPTIONS' || /\/messages\/threads\/210(?:\/|$)/.test(url.pathname);
    if (prohibited) out.guardedRequests.push({ atUtc: new Date().toISOString(), method: p.request.method, kind: url.pathname.includes('/threads/210') ? 'thread210' : 'api-write' });
    void dev.s.send(prohibited ? 'Fetch.failRequest' : 'Fetch.continueRequest', prohibited ? { requestId: p.requestId, errorReason: 'BlockedByClient' } : { requestId: p.requestId });
  });
  await dev.s.send('Fetch.enable', { patterns: [{ urlPattern: 'https://api.rorasocial.com/*', requestStage: 'Request' }] });
  navigated = true;
  const opened = await dev.openThread(2);
  step('thread 2 background view', { opened, state: await pointState() });
  assert.equal(await dev.ev('document.hidden'), true);
  assert.equal(opened, 'ok');
  assert.equal(out.guardedRequests.length, 0);
  const picked = await dev.ev(`(() => { const row = [...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].reverse().find((el) => (el.querySelector('.main-chat-text')?.textContent || '').trim().startsWith('[8B test]'))); if (!row) return null; return { id: row.getAttribute('data-message-id'), hasActions: Boolean(row.querySelector('details.rora-msg-actions > summary')) }; })()`);
  assert.ok(picked?.id && /^\d+$/.test(picked.id)); out.messageId = picked.id;
  const row = `document.querySelector('[data-message-id="${picked.id}"]')`;
  await dev.ev(`(() => { const row = ${row}; row.querySelector('.main-chat-text')?.click(); row.scrollIntoView({ block: 'center' }); })()`);
  await sleep(500);
  const menu = await dev.ev(`(() => { const row = ${row}; const summary = row?.querySelector('details.rora-msg-actions > summary'); summary?.click(); return Boolean(summary); })()`);
  assert.ok(menu);
  await sleep(250);
  const edit = await dev.ev(`(() => { const button = [...(${row}?.querySelectorAll('.rora-msg-actions-popover button') || [])].find((el) => /^(Edit|Edit message)$/.test(el.textContent.trim())); button?.click(); return Boolean(button); })()`);
  assert.ok(edit);
  assert.ok(await dev.until(`document.querySelector('.main-chat-inline-edit textarea')`, 8000));
  out.edit = await dev.ev(`(() => { const read = ${css}; const form = document.querySelector('.main-chat-inline-edit'); return { form: read(form), textarea: read(form?.querySelector('textarea')), textareaNamed: form?.querySelector('textarea')?.getAttribute('aria-label') === 'Edit message', save: read(form?.querySelector('.main-chat-inline-edit-save')), cancel: read(form?.querySelector('.main-chat-inline-edit-cancel')), labels: [...(form?.querySelectorAll('button') || [])].map((el) => el.textContent.trim()), hidden: document.hidden }; })()`);
  step('actual edit form inspected; no content changed or saved', out.edit);
  await dev.ev(`document.querySelector('.main-chat-inline-edit-cancel')?.click()`);
  await sleep(300);
  out.editClosed = await dev.ev(`!document.querySelector('.main-chat-inline-edit')`);
  // A bounded scroll inside this old thread reveals the actual down button.
  await dev.ev(`(() => { const body = document.querySelector('.main-messages-center .main-chat-body'); body.scrollTop = Math.max(1, body.scrollHeight - body.clientHeight - 450); body.dispatchEvent(new Event('scroll')); })()`);
  await dev.until(`document.querySelector('.main-chat-jump')`, 5000);
  out.down = await dev.ev(`(() => { const read = ${css}; const button = document.querySelector('.main-chat-jump'); const dock = button?.parentElement; const pane = document.querySelector('.main-messages-center'); const b = button?.getBoundingClientRect(), p = pane?.getBoundingClientRect(); return { button: read(button), dock: read(dock), pane: read(pane), named: button?.getAttribute('aria-label') === 'Jump to the latest message', outsideScrollBody: Boolean(button && !button.closest('.main-chat-body')), centerDelta: b && p ? b.left + b.width / 2 - (p.left + p.width / 2) : null, hidden: document.hidden }; })()`);
  step('actual down button layout', out.down);
  out.topDuring = top(); assert.equal(out.topDuring, out.topBefore);
} catch (error) { out.error = error.code === 'ERR_ASSERTION' ? 'Inspection assertion failed; see recorded step metadata' : 'Inspection did not finish (private details omitted)'; process.exitCode = 1; }
finally {
  if (dev.s && navigated) {
    try {
      await dev.ev(`document.querySelector('button[aria-label="Back to conversations"]')?.click()`);
      await sleep(300);
      const returned = await dev.ev(`(() => { const button = document.querySelector('.main-dock-btn[data-tutorial-anchor="nav-profile"]'); button?.click(); return Boolean(button); })()`);
      out.returnRequested = returned;
      if (returned) await dev.until(`location.pathname === '/profile/mr.jj' && !document.querySelector('.main-chat-head')`, 10000);
      out.after = await pointState();
      out.draftValuesAfter = await dev.ev(`(${draftHash})()`);
    } catch { out.restoreError = 'UI restoration needs inspection'; }
  }
  if (dev.s) await dev.s.send('Fetch.disable').catch(() => {});
  out.network = dev.net.map(({ t, ...entry }) => entry);
  out.readRequests = out.network.filter((entry) => entry.kind === 'read').length;
  out.unresolvedThreadRequests = out.network.filter((entry) => /\/threads\/210(?:\/|$)/.test(entry.path || '')).length;
  out.topAfter = top();
  dev.close();
  adb('forward', '--remove', 'tcp:9222');
  out.forwardRemoved = true; out.finishedAtUtc = new Date().toISOString();
  // Never serialize full operation IDs even if an optimistic row were present.
  writeFileSync(outFile, JSON.stringify(out, null, 2).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, (value) => value.slice(0, 8) + '<operation>') + '\n');
}
process.stdout.write(JSON.stringify({ error: out.error || null, messageId: out.messageId, readRequests: out.readRequests, unresolvedThreadRequests: out.unresolvedThreadRequests, guardedRequests: out.guardedRequests, after: out.after, draftsUnchanged: out.draftValuesAfter === out.draftValuesBefore, topAfter: out.topAfter, restoreError: out.restoreError || null }) + '\n');
