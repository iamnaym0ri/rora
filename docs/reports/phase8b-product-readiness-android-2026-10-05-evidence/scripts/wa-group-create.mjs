// W-A case G, setup (LIVE): the A16 (30) creates the group "[8B test] WA1 G" with @iamnaym0ri (28) and @rora (54)
// through Rora's own sheet (Messages > Create a group chat > name > pick both friends > Create group), then leaves
// Messages so the group is not open on the A16 when the others send. Records the new thread id and the create
// answer's status only.
// Usage: node wa-group-create.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const TITLE = '[8B test] WA1 G';
const out = { started: new Date().toISOString(), title: TITLE };
const s = await attach();
const ev = (e) => s.eval(e);
const until = async (expr, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const pending = new Map();
s.on(async (m) => {
  const p = m.params || {};
  try {
    if (m.method === 'Network.requestWillBeSent' && p.request.method === 'POST' && /\/rora\/main\/messages\/group$/.test(new URL(p.request.url).pathname)) pending.set(p.requestId, Date.now());
    else if (m.method === 'Network.responseReceived' && pending.has(p.requestId)) out.createStatus = p.response.status;
    else if (m.method === 'Network.loadingFinished' && pending.has(p.requestId)) {
      pending.delete(p.requestId);
      const b = await s.send('Network.getResponseBody', { requestId: p.requestId });
      const j = JSON.parse(b.result?.body || '{}');
      out.threadId = j.threadId ?? j.thread?.id ?? null;
    }
  } catch { /* gone */ }
});
await s.send('Network.enable');

try {
  await ev(`(() => { history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  out.listReady = await until(`document.querySelector('button[aria-label="Create a group chat"]')`);
  await ev(`document.querySelector('button[aria-label="Create a group chat"]').click()`);
  out.sheetOpen = await until(`document.querySelector('input[placeholder="Name this group"]')`);
  await ev(`(() => { const i = document.querySelector('input[placeholder="Name this group"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(TITLE)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  out.picked = [];
  for (const username of ['iamnaym0ri', 'rora']) {
    out.picked.push(await ev(`(() => { const r = [...document.querySelectorAll('.main-group-picker-row')].find((x) => (x.querySelector('small')?.textContent || '').trim() === '@${username}'); if (!r) return 'missing @${username}'; if (r.getAttribute('aria-pressed') !== 'true') r.click(); return '@${username}'; })()`));
    await sleep(250);
  }
  out.selected = await ev(`[...document.querySelectorAll('.main-group-picker-row[aria-pressed="true"] small')].map((x) => x.textContent.trim())`);
  // Never create a group short of a member (6 Oct: a missing @iamnaym0ri row was not stopped on).
  if (out.picked.some((x) => String(x).startsWith('missing'))) throw new Error(`not every friend was found: ${out.picked.join(', ')}`);
  out.createClicked = await ev(`(() => { const b = [...document.querySelectorAll('.rora-mod-btn.is-primary')].find((x) => x.textContent.trim() === 'Create group'); if (!b) return 'no button'; if (b.disabled) return 'disabled'; b.click(); return 'clicked'; })()`);
  await until(`!document.querySelector('input[placeholder="Name this group"]')`, 15000);
  await sleep(2500);
  out.openedAfterCreate = await ev(`Boolean(document.querySelector('.main-chat-head'))`);
  // Leave the group and Messages: the A16 must not have it open while 28 and 54 send.
  await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2000);
  out.after = JSON.parse(await ev(`JSON.stringify({ route: location.pathname, threadOpen: Boolean(document.querySelector('.main-chat-head')) })`));
} catch (err) { out.error = String(err?.stack || err); }
finally {
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
