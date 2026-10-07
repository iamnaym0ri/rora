// Read-only clipping scan on the A16 at the current font scale: for each Main surface, every visible text-bearing
// element whose content is cut by its own box (scrollWidth > clientWidth + 1 with overflow hidden/clip, or an
// ellipsis) — Rora's labels only, no user content recorded beyond the first 30 characters of a label.
// Usage: node clip-scan.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const s = await attach();
const ev = (expr) => s.eval(expr);
const out = { at: new Date().toISOString(), surfaces: {} };
const SCAN = `(() => {
  const found = [];
  for (const el of document.querySelectorAll('button, a, [role="tab"], label, span, p, strong, h1, h2, h3, h4, small, em, time')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    if (el.closest('.main-chat-body, .main-feed-section article, [data-user-content]')) continue;
    const cs = getComputedStyle(el);
    const text = (el.textContent || '').trim();
    if (!text || el.children.length > 2) continue;
    const clipsX = el.scrollWidth > el.clientWidth + 1 && (cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis');
    const clipsY = el.scrollHeight > el.clientHeight + 2 && (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && cs.webkitLineClamp === 'none';
    if (clipsX || clipsY) found.push({ text: text.slice(0, 30), cls: (el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName.toLowerCase()), overX: Math.max(0, el.scrollWidth - el.clientWidth), overY: clipsY ? el.scrollHeight - el.clientHeight : 0, ellipsis: cs.textOverflow === 'ellipsis' });
  }
  return JSON.stringify({ width: innerWidth, scale: document.documentElement.getAttribute('data-rora-text-scale'), found });
})()`;
try {
  for (const path of ['/main/feed', '/main/overview', '/main/verses', '/main/messages', '/profile/mr.jj', '/settings']) {
    await ev(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate')); })()`);
    await sleep(3500);
    out.surfaces[path] = JSON.parse(await ev(SCAN));
  }
  await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
} catch (err) { out.error = String(err?.stack || err); }
s.close();
writeFileSync(OUT, JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out.surfaces)) console.log(k, 'w=' + v.width, 'scale=' + v.scale, JSON.stringify(v.found));
