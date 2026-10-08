const sleep = ms => new Promise(r => setTimeout(r, ms));
const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight; };
const fit = () => {
  const clipped = [...document.querySelectorAll('button, a, p, span, h1, h2, h3, label, [role=tab]')].filter(vis).filter(el => {
    const cs = getComputedStyle(el);
    const hidden = /(hidden|clip)/.test(cs.overflowX + cs.overflowY) || cs.textOverflow === 'ellipsis';
    return hidden && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) && (el.textContent || '').trim().length > 2;
  });
  const uniq = [...new Set(clipped.map(e => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28) + ' [' + e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0].slice(0, 30) + ']'))];
  return {path: location.pathname, docOverflowX: document.documentElement.scrollWidth > innerWidth + 1, clipped: clipped.length, sample: uniq.slice(0, 12)};
};
const dock = label => [...document.querySelectorAll('button[aria-label]')].find(b => b.getAttribute('aria-label') === label && b.getBoundingClientRect().bottom > innerHeight - 140);
const out = {};
for (const label of ['Feed', 'Messages', 'Verse Hub', 'Overview', 'Profile']) {
  const b = dock(label); if (!b) { out[label] = 'no dock button'; continue; }
  b.click(); await sleep(2200); window.scrollTo(0, 0); await sleep(300);
  out[label] = fit();
}
return {scale: document.documentElement.getAttribute('data-rora-text-scale'), tabs: out};
