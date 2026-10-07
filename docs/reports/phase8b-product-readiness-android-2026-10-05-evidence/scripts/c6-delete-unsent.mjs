// C6 on the A16: the kept "Not sent" row from c6/recovery-refused.json is deleted from its message menu; nothing may
// be sent (no send POST; no server copy) and the kept row leaves the recovery store. Usage: node c6-delete-unsent.mjs <recovery.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';
const OUT = process.argv[2];
const prev = JSON.parse(readFileSync(OUT, 'utf8'));
const CUE = prev.cue;
const log = (label, data = {}) => { prev.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
const s = await attach({ start: false });
const ev = (e) => s.eval(e);
const posts = [];
s.on((m) => { const p = m.params || {}; if (m.method === 'Network.requestWillBeSent' && p.request.method === 'POST' && /\/messages\/(send|actions|operations)|\/cancel/.test(p.request.url)) posts.push(new URL(p.request.url).pathname); });
await s.send('Network.enable');
await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
await sleep(3000);
await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); r?.click(); })()`);
await sleep(4000);
const ROW = `[...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].find((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(CUE)}))`;
log('row actions', { actions: await ev(`(() => { const r = ${ROW}; return r ? [...r.querySelectorAll('button')].map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(Boolean) : 'row missing'; })()`) });
log('Delete message', { result: await ev(`(() => { const r = ${ROW}; const b = r && [...r.querySelectorAll('button')].find((x) => /^(Delete message|Remove from this phone)$/.test((x.getAttribute('aria-label') || x.textContent || '').trim())); if (!b) return 'missing'; b.click(); return 'tapped'; })()`) });
await sleep(1200);
const confirm = await ev(`(() => { const b = [...document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button, .rora-mod-btn, .main-chat-row button')].find((x) => /^(Delete|Remove|Delete message|Remove from this phone)$/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0); if (!b) return 'no confirmation asked'; b.click(); return 'confirmed: ' + b.textContent.trim(); })()`);
log('confirmation', { result: confirm });
await sleep(2500);
log('after delete', { rowPresent: await ev(`Boolean(${ROW})`), store: await ev(`JSON.stringify((() => { const j = JSON.parse(localStorage.getItem('rora.recovery.v1') || 'null'); const rows = j ? (Array.isArray(j.rows) ? j.rows : Object.values(j.rows || {})) : []; return rows.map((r) => String(r?.key || '').slice(0, 48)); })())`), posts });
log('server copies (expected none)', { ids: JSON.parse(await ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=10', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(CUE)}).map((m) => m.id)); })()`)) });
await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
writeFileSync(OUT, JSON.stringify(prev, null, 1));
s.close();
