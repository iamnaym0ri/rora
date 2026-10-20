// Temporary in-memory diagnostic (removed by anchor-sampler-stop.js): per frame, card B's toggle top, the
// profile/stream scroll positions and A's panel height, plus touch starts, to see whether B stays put.
if (window.__ownerFixesAnchorStop) window.__ownerFixesAnchorStop();
const B = [...document.querySelectorAll('button[aria-expanded]')].find(e => e.getAttribute('aria-label') === LABEL_B);
const root = document.querySelector('.main-profile-section'), shell = root.querySelector('.main-profile-stream-shell');
const t0 = performance.now(), frames = [], touches = []; let on = true, raf = 0;
const tick = () => { if (!on) return; const open = [...document.querySelectorAll('.main-profile-verse-comments')].map(w => Math.round(w.getBoundingClientRect().height));
  frames.push({ t: Math.round(performance.now() - t0), bTop: Math.round(B.getBoundingClientRect().top * 10) / 10, st: root.scrollTop, ss: shell.scrollTop, panels: open.filter(h => h > 0).slice(0, 3), bExpanded: B.getAttribute('aria-expanded') });
  if (frames.length < 2500) raf = requestAnimationFrame(tick); };
const ts = e => touches.push({ t: Math.round(performance.now() - t0), type: e.type, y: e.touches[0]?.clientY ?? e.changedTouches[0]?.clientY });
for (const k of ['touchstart', 'touchend']) window.addEventListener(k, ts, { capture: true, passive: true });
raf = requestAnimationFrame(tick);
window.__ownerFixesAnchor = { frames, touches };
window.__ownerFixesAnchorStop = () => { on = false; cancelAnimationFrame(raf); for (const k of ['touchstart', 'touchend']) window.removeEventListener(k, ts, { capture: true }); };
return { installed: !!B, bTop: B && B.getBoundingClientRect().top };
