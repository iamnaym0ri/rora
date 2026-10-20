// Temporary in-memory diagnostic (removed by hero-sampler-stop.js): logs, per frame, every hero-like image URL
// shown in Main (img src / background-image), with first-seen time, plus the route.
if (window.__ownerFixesHeroStop) window.__ownerFixesHeroStop();
const t0 = performance.now(), seen = new Map(), routes = []; let on = true, raf = 0, lastPath = '';
const url = v => { const m = /url\(["']?([^"')]+)/.exec(v || ''); return m ? m[1] : null; };
const tick = () => { if (!on) return; const t = Math.round(performance.now() - t0);
  if (location.pathname !== lastPath) { lastPath = location.pathname; routes.push({ t, path: lastPath }); }
  for (const e of document.querySelectorAll('.main-shell-root *')) { if (e.closest('.main-dock-btn, header')) continue; if (e.tagName !== 'IMG' && !/url\(/.test(getComputedStyle(e).backgroundImage)) { if (!/hero|cover|media/i.test(String(e.className))) continue; }
    const r = e.getBoundingClientRect(); if (r.width < 40 || r.height < 40 || r.bottom < 0 || r.top > innerHeight) continue;
    const src = e.tagName === 'IMG' ? (e.currentSrc || e.src) : url(getComputedStyle(e).backgroundImage);
    const key = (src || 'none') + '|' + String(e.className).slice(0, 40);
    if (!seen.has(key)) seen.set(key, { t, src: src || null, cls: String(e.className).slice(0, 80), bg: getComputedStyle(e).backgroundColor, path: location.pathname });
  }
  raf = requestAnimationFrame(tick); };
raf = requestAnimationFrame(tick);
window.__ownerFixesHeroTrace = { seen, routes };
window.__ownerFixesHeroStop = () => { on = false; cancelAnimationFrame(raf); };
return { installed: true, path: location.pathname };
