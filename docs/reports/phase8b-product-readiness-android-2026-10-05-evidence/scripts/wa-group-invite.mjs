// W-A case G, setup repair (LIVE): wa-group-create.mjs created "[8B test] WA1 G" (thread 209) with @rora only (the
// sheet's row for @iamnaym0ri was not found at the moment of picking, and that run did not stop). As the group's
// creator, account 30 adds @iamnaym0ri the way a person does on a phone: Messages > the group's row > Conversation
// details > Group details > Invite more friends > the friend > Add. Stops at the first control that is not there.
// Then leaves Messages so the group is not open when the others send. Records the invite answer's status, the
// group's participant ids and each step.
// Usage: node wa-group-invite.mjs <out.json> <threadId> <username>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, THREAD, USERNAME] = process.argv.slice(2);
const out = { started: new Date().toISOString(), thread: Number(THREAD), username: USERNAME, steps: [] };
const s = await attach();
const ev = (e) => s.eval(e);
const until = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const step = async (label, expr) => { const r = await ev(expr); out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, result: r }); if (r !== 'ok') throw new Error(`${label}: ${r}`); };
const pending = new Set();
s.on(async (m) => {
  const p = m.params || {};
  try {
    if (m.method === 'Network.requestWillBeSent' && p.request.method === 'POST' && new RegExp(`/messages/threads/${out.thread}/members$`).test(new URL(p.request.url).pathname)) pending.add(p.requestId);
    else if (m.method === 'Network.responseReceived' && pending.has(p.requestId)) out.inviteStatus = p.response.status;
    else if (m.method === 'Network.loadingFinished' && pending.has(p.requestId)) {
      pending.delete(p.requestId);
      const b = await s.send('Network.getResponseBody', { requestId: p.requestId });
      const t = JSON.parse(b.result?.body || '{}').thread || {};
      out.participantIds = (t.participants || t.members || []).map((x) => Number(x.id ?? x.userId ?? x.user_id)).filter(Number.isFinite).sort((a, b) => a - b);
    }
  } catch { /* gone */ }
});
await s.send('Network.enable');

try {
  await ev(`(() => { history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  await step('group row', `(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '${out.thread}'; }); if (!r) return 'no row'; r.click(); return 'ok'; })()`);
  await until(`(() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return b && b.width > 0 && document.querySelector('button[aria-label="Conversation details"]'); })()`);
  await step('conversation details', `(() => { const b = [...document.querySelectorAll('button[aria-label="Conversation details"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return 'no button'; b.click(); return 'ok'; })()`);
  await until(`[...document.querySelectorAll('.main-group-action')].find((x) => /Group details/.test(x.textContent))`);
  await step('group details', `(() => { const b = [...document.querySelectorAll('.main-group-action')].find((x) => /Group details/.test(x.textContent)); if (!b) return 'no button'; b.click(); return 'ok'; })()`);
  await until(`[...document.querySelectorAll('.main-group-action')].find((x) => /Invite more friends/.test(x.textContent))`);
  await step('invite more friends', `(() => { const b = [...document.querySelectorAll('.main-group-action')].find((x) => /Invite more friends/.test(x.textContent)); if (!b) return 'no button'; b.click(); return 'ok'; })()`);
  await until(`[...document.querySelectorAll('.main-group-picker-row small')].find((x) => x.textContent.trim() === '@${USERNAME}')`);
  await step('pick friend', `(() => { const r = [...document.querySelectorAll('.main-group-picker-row')].find((x) => (x.querySelector('small')?.textContent || '').trim() === '@${USERNAME}'); if (!r) return 'no row for @${USERNAME}'; if (r.getAttribute('aria-pressed') !== 'true') r.click(); return 'ok'; })()`);
  await sleep(300);
  await step('add', `(() => { const b = [...document.querySelectorAll('.rora-mod-btn.is-primary')].find((x) => /^Add/.test(x.textContent.trim())); if (!b) return 'no add button'; if (b.disabled) return 'add disabled'; b.click(); return 'ok'; })()`);
  await until(`[...document.querySelectorAll('.main-group-action')].find((x) => /Invite more friends/.test(x.textContent))`, 12000);
  await sleep(1000);
  await step('close', `(() => { const b = [...document.querySelectorAll('button[aria-label="Close"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return 'no close'; b.click(); return 'ok'; })()`);
  await sleep(800);
} catch (err) { out.error = String(err?.message || err); }
finally {
  try {
    await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
    await sleep(2000);
    out.after = JSON.parse(await ev(`JSON.stringify({ route: location.pathname, threadOnScreen: (() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return Boolean(b && b.width > 0); })() })`));
  } catch { /* closed */ }
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
}
