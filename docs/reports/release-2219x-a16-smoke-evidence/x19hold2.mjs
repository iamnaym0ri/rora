// 2.2.19x step 5, instrumented: which events reach the Showcase picture for hold 800 ms + tap at +150 ms, and for a
// plain double tap. Listeners (capture, passive) log touchstart/touchend/click/dblclick/contextmenu with times.
// Undoes any star with the toggle at the end of each part.
// usage: node x19hold2.mjs <out.json> [A|B|AB]
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';
const out = process.argv[2] || 'x19hold2.json';
const parts = process.argv[3] || 'AB';
const c = await connect();
await c.send('Network.enable', {});
const posts = [];
c.on((m) => {
  if (m.method === 'Network.requestWillBeSent' && !['GET', 'OPTIONS'].includes(m.params.request.method)) {
    try { const u = new URL(m.params.request.url); if (/rorasocial\.com$/.test(u.hostname)) posts.push({ t: Date.now(), method: m.params.request.method, path: u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') }); } catch { /* */ }
  }
});
const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
await c.evaluate(`(() => { window.__x19ev = []; const el = [...document.querySelectorAll('button.sw-art-open')].find(x => x.getBoundingClientRect().width > 0);
  for (const type of ['touchstart', 'touchend', 'touchcancel', 'click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'pointercancel']) el.addEventListener(type, (e) => window.__x19ev.push({ t: Date.now(), type, trusted: e.isTrusted }), { capture: true, passive: true });
  return 1; })()`);
const star = async () => JSON.parse(await c.evaluate(`(() => { const b = [...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0); return JSON.stringify(b ? { label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed') } : null); })()`));
const point = async () => JSON.parse(await c.evaluate(`(() => { const el = [...document.querySelectorAll('button.sw-art-open')].find(x => x.getBoundingClientRect().width > 0); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = Math.min(r.top + r.height / 2, 600); return JSON.stringify(el.contains(document.elementFromPoint(x, y)) ? { x, y } : null); })()`));
const down = (p) => c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
const up = () => c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const events = async () => JSON.parse(await c.evaluate(`JSON.stringify(window.__x19ev.splice(0))`));
const fullOpen = () => c.evaluate(`!!document.querySelector('[role=dialog], .sw-full, [class*=full-open], [class*=is-full]')`);
const undo = async () => {
  const s = await star();
  if (s?.pressed !== 'true') return s;
  // The toggle may sit under the island: bring it up with a real swipe first if needed.
  for (let i = 0; i < 3; i += 1) {
    const ok = await c.evaluate(`(() => { const b = [...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`);
    if (ok) break;
    if (!front()) throw new Error('Rora not in front');
    adb('shell', 'input', 'swipe', '540', '1500', '540', '900', '700');
    await sleep(1200);
  }
  await c.tap(`[...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0)`);
  await sleep(1500);
  return star();
};
const result = { parts: {} };
if (parts.includes('A')) {
  const p = await point();
  const s0 = await star(); const n0 = posts.length;
  if (!front()) throw new Error('Rora not in front');
  const t0 = Date.now();
  await down(p); await sleep(800); await up();
  await sleep(150);
  await down(p); await sleep(40); await up();
  await sleep(1200);
  const ev = (await events()).map((e) => ({ ...e, ms: e.t - t0 }));
  result.parts.A = { before: s0, after: await star(), posts: posts.slice(n0).map((x) => ({ ...x, ms: x.t - t0 })), events: ev, fullOpen: await fullOpen() };
  console.log('A', JSON.stringify(result.parts.A));
  result.parts.A.undo = await undo();
  console.log('A undo', JSON.stringify(result.parts.A.undo));
}
if (parts.includes('B')) {
  await sleep(800);
  await events();
  const p = await point();
  const s0 = await star(); const n0 = posts.length;
  if (!front()) throw new Error('Rora not in front');
  const t0 = Date.now();
  await down(p); await sleep(40); await up();
  await sleep(110);
  await down(p); await sleep(40); await up();
  await sleep(120);
  const at120 = await star();
  await sleep(1300);
  result.parts.B = { before: s0, afterUp120ms: at120, after: await star(), posts: posts.slice(n0).map((x) => ({ ...x, ms: x.t - t0 })), events: (await events()).map((e) => ({ ...e, ms: e.t - t0 })) };
  console.log('B', JSON.stringify(result.parts.B));
  result.parts.B.undo = await undo();
  console.log('B undo', JSON.stringify(result.parts.B.undo));
}
writeFileSync(out, JSON.stringify(result, null, 1));
c.close();
process.exit(0);
