// Temporary in-memory diagnostic (removed by name-sampler-stop.js): logs each distinct visible text naming the
// Aesthetic verse (with element class and font) and route changes while entering.
if (window.__ownerFixesNameStop) window.__ownerFixesNameStop();
const t0 = performance.now(), seen = new Map(), routes = []; let on = true, raf = 0, last = '';
const tick = () => { if (!on) return; const t = Math.round(performance.now() - t0);
  if (location.pathname !== last) { last = location.pathname; routes.push({ t, path: last }); }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) { const s = n.nodeValue.trim(); if (!/aesthetic/i.test(s) || s.length > 60) continue;
    const e = n.parentElement, r = e.getBoundingClientRect(); if (!r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const key = s + '|' + String(e.className).slice(0, 50) + '|' + location.pathname;
    if (!seen.has(key)) seen.set(key, { t, text: s, cls: String(e.className).slice(0, 80), ancestor: String(e.closest('[class*=loading],[class*=Loading],[class*=splash],[class*=boot]')?.className || '').slice(0, 60), font: getComputedStyle(e).fontFamily.slice(0, 50), path: location.pathname }); }
  raf = requestAnimationFrame(tick); };
raf = requestAnimationFrame(tick);
window.__ownerFixesNameTrace = { seen, routes }; window.__ownerFixesNameStop = () => { on = false; cancelAnimationFrame(raf); };
return { installed: true, path: location.pathname };
