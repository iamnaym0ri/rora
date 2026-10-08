// Reduce Motion check for the phone inbox overlay: open from the top bar, sample its
// motion styles, close with "Close inbox". Nothing inside the inbox is tapped.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = [...document.querySelectorAll('button[aria-label]')].find(b => /^Open inbox/.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().width > 0);
if (!open) return {reduce, error: 'no Open inbox button', path: location.pathname};
const style = el => { if (!el) return null; const cs = getComputedStyle(el); return {cls: String(el.className).slice(0, 70), animation: cs.animationName + ' ' + cs.animationDuration, transition: cs.transitionProperty.slice(0, 40) + ' ' + cs.transitionDuration, transform: cs.transform, opacity: cs.opacity}; };
open.click(); await sleep(60);
const opening = style(document.querySelector('.main-inbox-overlay'));
await sleep(700);
const rows = document.querySelectorAll('.main-inbox-overlay [data-inbox-item], .main-inbox-overlay li, .main-inbox-overlay article').length;
const close = [...document.querySelectorAll('button[aria-label="Close inbox"]')].find(b => b.getBoundingClientRect().width > 0 && !String(b.className).includes('scrim')) || [...document.querySelectorAll('[aria-label="Close inbox"]')].find(b => b.getBoundingClientRect().width > 0);
if (!close) return {reduce, opening, rows, error: 'no Close inbox control'};
close.click(); await sleep(60);
const closing = style(document.querySelector('.main-inbox-overlay'));
await sleep(700);
const after = document.querySelector('.main-inbox-overlay');
return {at: new Date().toISOString(), path: location.pathname, reduce, opening, rowsSeen: rows, closing, visibleAfter: !!after && String(after.className).includes('is-visible')};
