const sleep = ms => new Promise(r => setTimeout(r, ms));
const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight; };
history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2500);
const all = [...document.querySelectorAll('button, a, p, span, h1, h2, h3, label, [role=tab]')];
const clipped = all.filter(el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (!(r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden')) return false;
  const hidden = /(hidden|clip)/.test(cs.overflowX + cs.overflowY) || cs.textOverflow === 'ellipsis';
  return hidden && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) && (el.textContent || '').trim().length > 2; });
const uniq = [...new Set(clipped.map(e => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + ' [' + e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0].slice(0, 30) + ']'))];
return {path: location.pathname, scale: document.documentElement.getAttribute('data-rora-text-scale'), docOverflowX: document.documentElement.scrollWidth > innerWidth + 1, clipped: clipped.length, sample: uniq.slice(0, 15)};
