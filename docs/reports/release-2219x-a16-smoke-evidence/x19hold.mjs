// 2.2.19x step 5 (Showcase Art.my, the open piece): hold 800 ms then tap within 300 ms = no star; double tap = star
// (+1 at once); the star toggle undoes it. Trusted touches through CDP, Rora in front before each gesture.
// usage: node x19hold.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';
const out = process.argv[2] || 'x19hold.json';
const c = await connect();
await c.send('Network.enable', {});
const posts = [];
c.on((m) => {
  if (m.method === 'Network.requestWillBeSent' && m.params.request.method !== 'GET' && m.params.request.method !== 'OPTIONS') {
    try { const u = new URL(m.params.request.url); if (/rorasocial\.com$/.test(u.hostname)) posts.push({ t: Date.now(), method: m.params.request.method, path: u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') }); } catch { /* not a URL */ }
  }
});
const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
const star = async () => JSON.parse(await c.evaluate(`(() => { const b = [...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0); return JSON.stringify(b ? { label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), text: (b.textContent || '').trim() } : null); })()`));
const point = async () => JSON.parse(await c.evaluate(`(() => { const el = [...document.querySelectorAll('button.sw-art-open')].find(x => x.getBoundingClientRect().width > 0); if (!el) return 'null'; const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return JSON.stringify(el.contains(document.elementFromPoint(x, y)) ? { x, y } : null); })()`));
const down = (p) => c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
const up = () => c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const steps = [];
const note = async (name, extra = {}) => { const s = { t: Date.now(), name, star: await star(), posts: posts.length, ...extra }; steps.push(s); console.log(JSON.stringify(s)); };

await note('start');
let p = await point();
if (!p) throw new Error('picture not on screen');
// A. hold 800 ms, then a tap 150 ms later.
if (!front()) throw new Error('Rora not in front');
await down(p); await sleep(800); await up();
await sleep(150);
await down(p); await sleep(40); await up();
await sleep(1500);
await note('A: hold 800 ms + tap at +150 ms', { postsDuring: posts.slice() });
// The tap may open the full-screen view: close it (Back via the page's own history is not used; Escape-like close).
const fullscreen = await c.evaluate(`!!document.querySelector('[role=dialog]')`);
steps.push({ t: Date.now(), name: 'A: full-screen open after the tap', value: fullscreen });
if (fullscreen) {
  await c.tap(`[...document.querySelectorAll('[role=dialog] button[aria-label]')].find(b => /close/i.test(b.getAttribute('aria-label')))`);
  await sleep(1200);
}
// B. a double tap (two quick taps 120 ms apart): stars at once.
const before = posts.length;
p = await point();
if (!p) throw new Error('picture not on screen for B');
if (!front()) throw new Error('Rora not in front');
await down(p); await sleep(40); await up();
await sleep(120);
await down(p); await sleep(40); await up();
await sleep(250);
await note('B: double tap +250 ms');
await sleep(1500);
await note('B: double tap +1.75 s', { postsAfter: posts.slice(before) });
// C. undo with the star toggle.
const beforeUndo = posts.length;
await c.tap(`[...document.querySelectorAll('button.sw-wv-stat.is-star')].find(x => x.getBoundingClientRect().width > 0)`);
await sleep(1500);
await note('C: star toggle (undo)', { postsAfter: posts.slice(beforeUndo) });
writeFileSync(out, JSON.stringify({ steps, posts }, null, 1));
c.close();
process.exit(0);
