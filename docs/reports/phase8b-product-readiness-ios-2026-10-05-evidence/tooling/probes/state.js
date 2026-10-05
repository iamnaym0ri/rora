const root = document.documentElement;
const p = document.createElement('div');
p.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;display:block;margin:0;padding:0;border:0;font-size:16px;line-height:1;white-space:nowrap;';
p.textContent = 'M'; root.appendChild(p); const h = p.getBoundingClientRect().height; p.remove();
const body = document.querySelector('p, span, button');
return {at: new Date().toISOString(), path: location.pathname, inline: root.style.webkitTextSizeAdjust, computed: getComputedStyle(root).webkitTextSizeAdjust,
  attr: root.getAttribute('data-rora-text-scale'), cssVar: root.style.getPropertyValue('--rora-text-scale'), probePx: h,
  events: (window.__rts || []).length, lastEvent: (window.__rts || []).slice(-1)[0] || null,
  reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, docOverflowX: root.scrollWidth > innerWidth + 1};
