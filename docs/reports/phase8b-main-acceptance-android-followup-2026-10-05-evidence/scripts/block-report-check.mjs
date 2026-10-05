// Main acceptance, S3 actual behaviour on the A16: from mr.jj (30), Block the controlled fixture account rora through
// its profile's "…" sheet, verify the relation through the API, then lift it through the same UI (restore); open
// Report and Cancel without submitting (a submitted report is a real moderation record: that is W-M with the server's
// moderator). 30 and the fixture are not friends, so block → unblock leaves the starting state (block only severs a
// friendship, blockService.addBlock). Records Rora's own labels, request statuses and the relation; nothing else.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const HANDLE = process.argv[3] || 'rora';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { handle: HANDLE, started: new Date().toISOString(), steps: [], requests: [] };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); let targetId = null;
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.responseReceived') {
    let u; try { u = new URL(m.params.response.url); } catch { return; }
    const rel = u.pathname.match(/\/settings\/blocks(?:\/relation)?\/(\d+)$/);
    if (rel) targetId = rel[1];
    if (/\/settings\/blocks|\/reports?\b|\/moderation\//.test(u.pathname)) out.requests.push(`${new Date().toISOString().slice(11, 23)}Z ${m.params.response.status} ${u.pathname}`);
  }
};
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Network.enable');
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
const openSheetItem = (label) => evaluate(`(async () => {
  const more = document.querySelector('.main-profile-mobile-action.is-more'); if (!more) return 'no more button';
  more.click(); await new Promise((r) => setTimeout(r, 900));
  const row = [...document.querySelectorAll('.main-mobile-action-row')].find((b) => b.textContent.trim() === ${JSON.stringify(label)});
  if (!row) return 'no ' + ${JSON.stringify(label)} + ' row'; row.click(); return 'tapped ' + ${JSON.stringify(label)};
})()`);
const modalState = () => evaluate(`JSON.stringify((() => {
  const sheet = [...document.querySelectorAll('[role="dialog"]')].filter((d) => (d.checkVisibility ? d.checkVisibility() : true));
  const d = sheet[sheet.length - 1]; if (!d) return { open: false };
  return { open: true, label: d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'), title: d.querySelector('h1,h2,h3')?.textContent?.trim() || null,
    buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 12),
    note: d.querySelector('.rora-mod-note')?.textContent?.trim() || null, error: d.querySelector('.rora-mod-error')?.textContent?.trim() || null };
})())`);
const tapPrimary = () => evaluate(`(() => { const b = [...document.querySelectorAll('.rora-mod-foot .rora-mod-btn.is-primary')].pop(); if (!b) return 'no primary'; const t = b.textContent.trim(); b.click(); return t; })()`);
const relation = async () => targetId ? JSON.parse(await evaluate(`fetch('https://api.rorasocial.com/rora/main/settings/blocks/relation/${targetId}', { credentials: 'include' }).then(async (r) => JSON.stringify({ status: r.status, body: await r.json().catch(() => null) }))`) || 'null') : null;
const step = async (label, extra = {}) => { const s = { label, at: new Date().toISOString().slice(11, 23) + 'Z', modal: JSON.parse(await modalState() || '{}'), ...extra }; out.steps.push(s); console.log(JSON.stringify(s)); };

try {
  await go(`/profile/${HANDLE}`); await sleep(4000);
  out.openBlock = await openSheetItem('Block'); await sleep(1500);
  await step('block dialog open', { relation: await relation() });
  out.blockTapped = await tapPrimary(); await sleep(2500);
  await step('after Block', { relation: await relation() });
  // Restore through the same control: the dialog says it is blocked and confirming lifts it.
  out.openUnblock = await openSheetItem('Block'); await sleep(1500);
  await step('dialog while blocked');
  out.unblockTapped = await tapPrimary(); await sleep(2500);
  await step('after Unblock', { relation: await relation() });
  // Report: open, read, cancel (no submission).
  out.openReport = await openSheetItem('Report'); await sleep(1500);
  await step('report dialog open');
  out.reportCancel = await evaluate(`(() => { const d = [...document.querySelectorAll('[role="dialog"]')].pop(); const b = d && [...d.querySelectorAll('button')].find((x) => /^cancel$/i.test(x.textContent.trim())); if (b) { b.click(); return 'cancelled'; } const c = d && d.querySelector('[aria-label="Close"]'); if (c) { c.click(); return 'closed'; } return 'no cancel'; })()`);
  await sleep(1000);
  await step('after Cancel');
} catch (error) { out.error = String(error?.message || error); }
out.targetId = targetId;
out.finalRelation = await relation();
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ targetId, openBlock: out.openBlock, blockTapped: out.blockTapped, unblockTapped: out.unblockTapped, openReport: out.openReport, reportCancel: out.reportCancel, finalRelation: out.finalRelation, requests: out.requests, error: out.error || null }));
ws.close();
