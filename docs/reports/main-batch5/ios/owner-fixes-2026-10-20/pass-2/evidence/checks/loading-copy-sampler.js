// Temporary in-memory diagnostic: records each distinct loading line ("Entering The …") with the name span's
// font and word-spacing. Read back with loading-copy-read.js, which also removes it.
if (window.__ownerFixesLoadStop) window.__ownerFixesLoadStop();
const t0 = performance.now(), seen = []; let on = true, raf = 0, last = '';
const tick = () => { if (!on) return; const p = document.querySelector('.verse-nav-loading-copy');
  if (p) { const s = p.querySelector('.verse-nav-loading-native'); const text = p.textContent.replace(/\s+/g, ' ').trim();
    if (text !== last) { last = text; const cs = s ? getComputedStyle(s) : null;
      seen.push({ t: Math.round(performance.now() - t0), text, name: s?.textContent, nameCls: s ? String(s.className) : null, font: cs?.fontFamily.slice(0, 40), wordSpacing: cs?.wordSpacing, inlineStyle: s?.getAttribute('style'), html: p.innerHTML.replace(/\s+/g, ' ').slice(0, 260) }); } }
  raf = requestAnimationFrame(tick); };
raf = requestAnimationFrame(tick);
window.__ownerFixesLoad = seen; window.__ownerFixesLoadStop = () => { on = false; cancelAnimationFrame(raf); };
return { installed: true };
