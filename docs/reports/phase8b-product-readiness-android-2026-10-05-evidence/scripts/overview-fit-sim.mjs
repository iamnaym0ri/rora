// Overview default-size fixes, simulated on the A16 without an install: the C6 rules for the glance subtitle (wrap at
// its own size) and the Aesthetics chip title (padding with an equal negative margin) are injected into the live page
// as a <style>, measured, and removed. DOM only (no requests). Rora's labels only.
// Usage: node overview-fit-sim.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const s = await attach();
const ev = (e) => s.eval(e);
const out = { at: new Date().toISOString(), tier: 'harness: C6 CSS injected into the live C5 page on the A16, then removed' };
const CSS = `.main-shell-root.is-phone .main-vmw-preview-heading small { white-space: normal; }
.main-shell-root.is-phone .main-overview-mobile-slot-chip-copy strong.verse-font-aesthetics { padding-block: 7px; margin-block: -7px; }`;
const MEASURE = `(() => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
  const g = document.querySelector('.main-vmw-preview-glance');
  const sm = g?.querySelector('.main-vmw-preview-heading small');
  const chips = [...document.querySelectorAll('.main-overview-mobile-slot-chip-copy strong.verse-font-aesthetics')].filter((e) => e.getBoundingClientRect().height > 0);
  const hero = document.querySelector('.main-vmw-preview-hero');
  return JSON.stringify({
    glance: box(g), hero: box(hero), facts: box(g?.querySelector('.main-vmw-preview-facts')), heading: box(g?.querySelector('.main-vmw-preview-heading')),
    title: box(g?.querySelector('.main-vmw-preview-heading strong')),
    subtitle: sm ? { ...box(sm), font: getComputedStyle(sm).fontSize, overX: sm.scrollWidth - sm.clientWidth, overY: sm.scrollHeight - sm.clientHeight, lines: Math.round(sm.getBoundingClientRect().height / parseFloat(getComputedStyle(sm).lineHeight)) } : null,
    aesthetics: chips.map((e) => ({ ...box(e), overY: e.scrollHeight - e.clientHeight, overX: e.scrollWidth - e.clientWidth, chip: box(e.closest('.main-overview-mobile-slot-chip-copy')) })),
  });
})()`;
const before = await ev('location.pathname');
try {
  await ev(`(() => { history.pushState({}, '', '/main/overview'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(4000);
  out.width = await ev('innerWidth');
  out.c5 = JSON.parse(await ev(MEASURE));
  await ev(`(() => { const st = document.createElement('style'); st.id = 'c6-fit-sim'; st.textContent = ${JSON.stringify(CSS)}; document.head.appendChild(st); })()`);
  await sleep(300);
  out.c6 = JSON.parse(await ev(MEASURE));
} catch (err) { out.error = String(err?.stack || err); }
finally {
  try { await ev(`document.getElementById('c6-fit-sim')?.remove()`); out.removed = !(await ev(`Boolean(document.getElementById('c6-fit-sim'))`)); } catch { /* closed */ }
  try { await ev(`(() => { history.pushState({}, '', ${JSON.stringify(before)}); dispatchEvent(new PopStateEvent('popstate')); })()`); } catch { /* closed */ }
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
}
