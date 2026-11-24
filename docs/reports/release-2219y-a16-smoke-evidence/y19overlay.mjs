// 2.2.19y step 3: open a built-in (Aesthetic, data-count-verse-id 1) post from the Joined feed in the post overlay
// (PostOpenView), and log the verse.stats subscription syncs while it is open and after it closes.
// Aesthetic image tiles open the image gallery on a tap; a video tile opens PostOpenView. So: the nearest Aesthetic
// card with a <video>, brought on screen with slow adb swipes, then ONE adb tap on its media (real input, no double tap).
// usage: node y19overlay.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';
const out = process.argv[2] || 'y19overlay.json';
const c = await connect();
await c.send('Network.enable', {});
const iso = (ms) => new Date(ms).toISOString();
const net = [];
const reqs = new Map();
const stats = (list) => (Array.isArray(list) ? list : []).map(String).filter((t) => t.startsWith('verse.stats:'));
c.on(async (m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    if (!/rorasocial\.com$/.test(u.hostname)) return;
    reqs.set(p.requestId, u.pathname);
    if (u.pathname === '/rora/realtime/v1/subscriptions' && p.request.method === 'POST') { let topics = []; try { topics = JSON.parse(p.request.postData || '{}').topics || []; } catch { /* */ } net.push({ t: Date.now(), kind: 'subscribe-sent', stats: stats(topics), all: topics.length }); }
    else if (u.pathname === '/rora/realtime/v1/stream') net.push({ t: Date.now(), kind: 'stream-open', stats: stats((u.searchParams.get('topics') || '').split(',')) });
    else if (!['GET', 'OPTIONS'].includes(p.request.method)) net.push({ t: Date.now(), kind: 'write', method: p.request.method, path: u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') });
  } else if (m.method === 'Network.loadingFinished' && reqs.get(p.requestId) === '/rora/realtime/v1/subscriptions') {
    try { const b = await c.send('Network.getResponseBody', { requestId: p.requestId }); const d = JSON.parse(b?.result?.body || '{}'); net.push({ t: Date.now(), kind: 'subscribe-answer', accepted: stats(d.topics), refused: (d.refused || []).map((e) => e.topic) }); } catch { /* */ }
  }
});
const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
const state = async () => JSON.parse(await c.evaluate(`(() => {
  const root = document.querySelector('[data-count-post-id]')?.parentElement;
  const dialog = [...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('[aria-label="Close post"]'));
  const gallery = document.querySelector('dialog.rora-post-gallery[open]');
  const cards = [...document.querySelectorAll('[data-count-post-id]')];
  return JSON.stringify({ path: location.pathname, overlay: Boolean(dialog), gallery: Boolean(gallery), dialogs: document.querySelectorAll('[role=dialog]').length,
    feedHidden: Boolean(cards[0]?.closest('[inert], [hidden], [aria-hidden="true"]')),
    shownVerses: [...new Set(cards.filter((n) => { const r = n.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && !n.closest('[inert], [hidden], [aria-hidden="true"]'); }).map((n) => n.dataset.countVerseId || null))] });
})()`));
const pick = async () => JSON.parse(await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('[data-count-verse-id="1"]')].filter((n) => (${process.env.Y19_IMAGE ? 'true' : 'false'} ? !n.querySelector('video') && n.querySelector('.main-media-tile-media img') : n.querySelector('video')));
  const mid = innerHeight / 2;
  cards.sort((a, b) => Math.abs(a.getBoundingClientRect().top - mid) - Math.abs(b.getBoundingClientRect().top - mid));
  const n = cards[0]; if (!n) return 'null';
  const media = n.querySelector('.main-media-tile-media') || n.querySelector('video');
  const r = media.getBoundingClientRect();
  return JSON.stringify({ post: n.dataset.countPostId, top: Math.round(r.top), bottom: Math.round(r.bottom), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height, 300) / 2) });
})()`));
const result = { before: await state(), steps: [] };
let target = await pick();
result.target0 = target;
if (!target) { result.skipped = 'no Aesthetic card with a video in the loaded feed'; }
else {
  for (let i = 0; i < 12 && target && (target.top < 120 || target.bottom > 700); i += 1) {
    if (!front()) throw new Error('Rora not in front');
    const want = 150; // media top 150 css px
    const delta = Math.max(-700, Math.min(700, target.top - want));
    const dev = Math.round(Math.abs(delta) * 2.8125 / 1.04);
    if (dev < 30) break;
    if (delta > 0) adb('shell', 'input', 'swipe', '540', String(1900), '540', String(1900 - dev), '1800');
    else adb('shell', 'input', 'swipe', '540', String(400), '540', String(400 + dev), '1800');
    await sleep(1500);
    target = await pick();
    result.steps.push(target);
  }
  result.target = target;
  result.placed = await state();
  const p = JSON.parse(await c.evaluate(`(() => { const n = document.querySelector('[data-count-post-id="${target.post}"]'); const media = n.querySelector('.main-media-tile-media') || n.querySelector('video'); const r = media.getBoundingClientRect(); const pts = []; for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) pts.push({ x: r.left + r.width * fx, y: Math.min(r.top + r.height * fy, 690) }); const ok = pts.find(({ x, y }) => { const hit = document.elementFromPoint(x, y); return hit && media.contains(hit) && !hit.closest('button, a, video'); }); const hit0 = document.elementFromPoint(pts[0].x, pts[0].y); return JSON.stringify(ok ? { ...ok, hit: hit0 && (hit0.tagName + '.' + String(hit0.className).slice(0, 40)) } : { none: true, hit: hit0 && (hit0.tagName + '.' + String(hit0.className).slice(0, 40)) }); })()`));
  result.tapPoint = p;
  if (!p || p.none) result.skipped = 'media not tappable (every point is the video or a button)';
  else {
    if (!front()) throw new Error('Rora not in front');
    result.tapAt = iso(Date.now());
    adb('shell', 'input', 'tap', String(Math.round(p.x * 2.8125)), String(Math.round(p.y * 2.8125)));
    await sleep(1500);
    result.open = { at: iso(Date.now()), ...(await state()) };
    await sleep(Number(process.env.Y19_OPEN_MS || 5000));
    result.openLater = { at: iso(Date.now()), ...(await state()) };
    if (result.open.overlay) {
      if (!front()) throw new Error('Rora not in front');
      result.closeAt = iso(Date.now());
      await c.tap(`[...document.querySelectorAll('[aria-label="Close post"]')].find((b) => b.getBoundingClientRect().width > 0)`);
      await sleep(3500);
    } else if (result.open.gallery) {
      if (!front()) throw new Error('Rora not in front');
      result.closeAt = iso(Date.now());
      await c.tap(`[...document.querySelectorAll('[aria-label="Close image"]')].find((b) => b.getBoundingClientRect().width > 0)`);
      await sleep(Number(process.env.Y19_AFTER_MS || 3500));
    } else if (result.open.dialogs) {
      result.note = 'a dialog opened that is not the post overlay; closed with Back';
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
      await sleep(2500);
    }
    result.closed = { at: iso(Date.now()), ...(await state()) };
  }
}
result.net = net.map((n) => ({ ...n, at: iso(n.t) }));
writeFileSync(out, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
c.close();
process.exit(0);
