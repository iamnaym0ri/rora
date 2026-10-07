// C6 on the A16 (read-only): the binding rechecked; conversation 2 open on screen, scrolled through its newest pages:
// each picture message shows its picture or the unavailable fallback (ProtectedImage), the video message shows a
// player, a status line or a failure (ProtectedVideo against a server that does not serve it). Rora's labels only.
// Usage: node c6-media-display.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';
const OUT = process.argv[2];
const out = { at: new Date().toISOString() };
const s = await attach({ start: false });
const ev = (e) => s.eval(e);
out.binding = JSON.parse(await ev(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => JSON.stringify(r)).catch((e) => JSON.stringify({ error: String(e) }))`));
await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
await sleep(3000);
out.open = await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); if (!r) return 'missing'; r.click(); return 'ok'; })()`);
await sleep(4000);
const MEDIA = `JSON.stringify((() => {
  const keyOf = (el) => { const w = el.parentElement; const f = w && Object.keys(w).find((k) => k.startsWith('__reactFiber$')); const k = f ? String(w[f]?.key || '') : ''; return /^wrap-/.test(k) ? k.slice(5) : null; };
  return [...document.querySelectorAll('.main-messages-center .main-chat-row')].map((r) => {
    const img = r.querySelector('.main-chat-attachment-link.is-image img');
    const vid = r.querySelector('.main-chat-attachment-video video, video');
    if (!img && !vid && !r.querySelector('.main-chat-row-status, .rora-media-state')) return null;
    return { id: keyOf(r),
      picture: img ? (/media-unavailable/.test(img.currentSrc || img.src) ? 'unavailable fallback' : (img.complete && img.naturalWidth > 0 ? 'shown ' + img.naturalWidth + 'x' + img.naturalHeight : 'loading')) : null,
      pictureVia: img ? (img.className.includes('rora-media-inline') ? 'ProtectedImage' : 'plain img') + ' ' + (img.getAttribute('data-media-state') || '') : null,
      video: vid ? { state: vid.getAttribute('data-media-state'), readyState: vid.readyState, error: vid.error ? vid.error.code : null, controls: vid.controls } : null,
      status: r.querySelector('.main-chat-row-status')?.textContent || null,
      mediaNote: r.querySelector('.rora-media-state')?.textContent?.trim() || null };
  }).filter(Boolean);
})())`;
const seen = new Map();
for (let i = 0; i < 4; i += 1) {
  for (const m of JSON.parse(await ev(MEDIA))) seen.set(m.id, m);
  await ev(`(() => { const b = document.querySelector('.main-messages-center .main-chat-body'); b.scrollTop = Math.max(0, b.scrollTop - 1400); b.dispatchEvent(new Event('scroll')); })()`);
  await sleep(2500);
}
await sleep(2000);
for (const m of JSON.parse(await ev(MEDIA))) seen.set(m.id, m);
out.media = [...seen.values()];
await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
s.close();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
