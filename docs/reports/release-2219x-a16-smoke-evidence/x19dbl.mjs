// 2.2.19x step 5 with real input (adb input motionevent goes through Android's input pipeline, as a finger does):
// a double tap (two quick taps). Logs the events the picture gets; undoes any star.
// usage: node x19hold3.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';
const out = process.argv[2] || 'x19hold3.json';
const c = await connect();
await c.send('Network.enable', {});
const posts = [];
c.on((m) => {
  if (m.method === 'Network.requestWillBeSent' && !['GET', 'OPTIONS'].includes(m.params.request.method)) {
    try { const u = new URL(m.params.request.url); if (/rorasocial\.com$/.test(u.hostname)) posts.push({ method: m.params.request.method, path: u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') }); } catch { /* */ }
  }
});
const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
await c.evaluate(`(() => { window.__x19ev = []; const el = [...document.querySelectorAll('button.sw-art-open')].find(x => x.getBoundingClientRect().width > 0);
  for (const type of ['touchstart', 'touchend', 'touchcancel', 'click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'pointercancel']) el.addEventListener(type, (e) => window.__x19ev.push({ t: Date.now(), type }), { capture: true, passive: true });
  return 1; })()`);
const star = async () => JSON.parse(await c.evaluate(`(() => { const b = [...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0); return JSON.stringify(b ? { label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed') } : null); })()`));
const p = JSON.parse(await c.evaluate(`(() => { const el = [...document.querySelectorAll('button.sw-art-open')].find(x => x.getBoundingClientRect().width > 0); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = Math.min(r.top + r.height / 2, 600); return JSON.stringify(el.contains(document.elementFromPoint(x, y)) ? { x, y } : null); })()`));
if (!p) throw new Error('picture not on screen');
const X = Math.round(p.x * 2.8125), Y = Math.round(p.y * 2.8125);
const before = await star();
if (!front()) throw new Error('Rora not in front');
adb('shell', `input motionevent DOWN ${X} ${Y}; input motionevent UP ${X} ${Y}; input motionevent DOWN ${X} ${Y}; input motionevent UP ${X} ${Y}`);
const quick = []; for (let i = 0; i < 12; i += 1) { quick.push({ ms: i * 100, star: (await star())?.label }); await sleep(100); }
await sleep(300);
const ev = JSON.parse(await c.evaluate(`JSON.stringify(window.__x19ev.splice(0))`));
const t0 = ev[0]?.t || 0;
const events = ev.map((e) => ({ type: e.type, ms: e.t - t0 }));
const ups = ev.filter((e) => e.type === 'pointerup'), downs = ev.filter((e) => e.type === 'pointerdown');
const result = { quick: quick.filter((q, i, a) => i === 0 || q.star !== a[i - 1].star), before, after: await star(), posts: posts.slice(), events, holdMs: ups[0] && downs[0] ? ups[0].t - downs[0].t : null, gapMs: ups[0] && downs[1] ? downs[1].t - ups[0].t : null };
console.log(JSON.stringify(result));
if (result.after?.pressed === 'true') {
  await c.tap(`[...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0)`);
  await sleep(1500);
  result.undo = await star();
  console.log('undo', JSON.stringify(result.undo));
}
writeFileSync(out, JSON.stringify(result, null, 1));
c.close();
process.exit(0);
