const sleep = ms => new Promise(r => setTimeout(r, ms));
const style = el => { if (!el) return null; const cs = getComputedStyle(el); return {cls: String(el.className).slice(0, 70), animation: cs.animationName + ' ' + cs.animationDuration, transition: cs.transitionProperty + ' ' + cs.transitionDuration, transform: cs.transform, opacity: cs.opacity}; };
const out = {reduce: matchMedia('(prefers-reduced-motion: reduce)').matches};
history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2500);
const btn = [...document.querySelectorAll('button.main-media-tile-action')].find(b => /comment/i.test(b.getAttribute('aria-label') || b.textContent || '') && b.getBoundingClientRect().height > 0); if (btn) btn.scrollIntoView({block: 'center'}); await sleep(400);
out.button = btn ? (btn.getAttribute('aria-label') || btn.textContent).trim().slice(0, 40) : null;
if (!btn) return out;
btn.click(); await sleep(50);
out.opening = {panel: style(document.querySelector('.main-media-tile-comments.is-open') || document.querySelector('.main-media-tile-comments')), inner: style(document.querySelector('.main-media-tile-comments-inner'))};
await sleep(900);
out.openSettled = style(document.querySelector('.main-media-tile-comments.is-open'));
const close = [...document.querySelectorAll('.main-media-tile-comments button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + ' ' + b.textContent));
out.closeButton = close ? (close.getAttribute('aria-label') || close.textContent).trim() : null;
if (close) { close.click(); await sleep(40); out.closing = style(document.querySelector('.main-media-tile-comments')); await sleep(600); out.closedOpen = !!document.querySelector('.main-media-tile-comments.is-open'); }
return out;
