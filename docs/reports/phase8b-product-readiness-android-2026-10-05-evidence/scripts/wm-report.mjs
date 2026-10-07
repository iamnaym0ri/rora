// W-M M5 (named profile Report, Android part), LIVE: from @rora's profile (54, controlled adult), Report with the
// non-urgent reason "Spam or scams" and a labelled note asking for no action; stops before submitting if the form
// marks the reason urgent (urgent reasons can act automatically). Records the submit answer (status, report id) and
// the confirmation shown. The root's no-action review and audit belong to the server's window.
// Usage: node wm-report.mjs <out.json> <username>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, USERNAME] = process.argv.slice(2);
const NOTE = '[8B test] WM1 M5: acceptance test report from the controlled account mr.jj. Please take no action.';
const out = { started: new Date().toISOString(), target: `@${USERNAME}`, reason: 'Spam or scams', steps: [] };
const s = await attach();
const ev = (e) => s.eval(e);
const until = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const step = async (label, expr) => { const r = await ev(expr); out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, result: r }); if (r !== 'ok') throw new Error(`${label}: ${r}`); };
const pending = new Set();
s.on(async (m) => {
  const p = m.params || {};
  try {
    if (m.method === 'Network.requestWillBeSent' && p.request.method === 'POST' && /\/moderation\/report$/.test(new URL(p.request.url).pathname)) { pending.add(p.requestId); out.posts = (out.posts || 0) + 1; }
    else if (m.method === 'Network.responseReceived' && pending.has(p.requestId)) out.submitStatus = p.response.status;
    else if (m.method === 'Network.loadingFinished' && pending.has(p.requestId)) {
      pending.delete(p.requestId);
      const b = await s.send('Network.getResponseBody', { requestId: p.requestId });
      const j = JSON.parse(b.result?.body || '{}');
      out.answer = { keys: Object.keys(j), reportId: j.reportId ?? j.id ?? j.report?.id ?? null, status: j.status ?? j.report?.status ?? null };
    }
  } catch { /* gone */ }
});
await s.send('Network.enable');

try {
  await ev(`(() => { history.pushState({}, '', '/profile/${USERNAME}'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(4000);
  const visibleReport = `[...document.querySelectorAll('button, [role="menuitem"]')].find((b) => b.textContent.trim() === 'Report' && b.getClientRects().length && b.getBoundingClientRect().width > 0)`;
  if (!(await ev(`Boolean(${visibleReport})`))) {
    await step('profile actions', `(() => { const b = [...document.querySelectorAll('button[aria-label="More profile actions"], button[aria-label="Open profile actions"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return 'no profile actions button'; b.click(); return 'ok'; })()`);
    await until(visibleReport, 5000);
  }
  await step('Report', `(() => { const b = ${visibleReport}; if (!b) return 'no Report'; b.click(); return 'ok'; })()`);
  await until(`document.querySelector('[role="radiogroup"][aria-label="Reason for reporting"]')`);
  await step('reason', `(() => { const r = [...document.querySelectorAll('.rora-mod-reason')].find((x) => x.querySelector('strong')?.textContent.trim() === 'Spam or scams'); if (!r) return 'no Spam or scams'; r.click(); return 'ok'; })()`);
  await sleep(300);
  await step('not urgent', `(() => (document.querySelector('.rora-mod-note.is-urgent') ? 'URGENT: not submitting' : 'ok'))()`);
  await step('note', `(() => { const t = document.querySelector('.rora-mod-field textarea'); if (!t) return 'no note field'; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(NOTE)}); t.dispatchEvent(new Event('input', { bubbles: true })); return 'ok'; })()`);
  await sleep(300);
  await step('submit', `(() => { const b = [...document.querySelectorAll('.rora-mod-btn.is-primary.is-danger')].find((x) => x.textContent.trim() === 'Submit report'); if (!b) return 'no submit'; if (b.disabled) return 'submit disabled'; b.click(); return 'ok'; })()`);
  await until(`[...document.querySelectorAll('.rora-mod-btn.is-primary')].find((x) => x.textContent.trim() === 'Done')`, 15000);
  out.confirmation = await ev(`(() => { const m = document.querySelector('[aria-label^="Report "]'); return m ? [...m.querySelectorAll('h2, h3, p, strong')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 4) : null; })()`);
  await step('Done', `(() => { const b = [...document.querySelectorAll('.rora-mod-btn.is-primary')].find((x) => x.textContent.trim() === 'Done'); if (!b) return 'no Done'; b.click(); return 'ok'; })()`);
  await sleep(1000);
} catch (err) { out.error = String(err?.message || err); }
finally {
  try { await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`); } catch { /* */ }
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
