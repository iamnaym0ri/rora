// Verse Command Panel launcher activation on the A16, live (bc1d372e). Enters a Verse account 30 belongs to,
// then activates the launcher with a plain element.click() — no pointer events, as a screen reader's activation
// arrives — and checks the Command Panel (dialog) opens with Exit Verse; closes it; then a real tap (adb input at the
// launcher's centre) must open it exactly once; then Exit Verse returns to Main. Tier: live (synthetic click =
// TalkBack's event shape; the human TalkBack pass stays in W-M).
// Usage: node launcher-click-check.mjs <out.json> [slug=artwork]
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const SLUG = process.argv[3] || 'artwork';
const out = { started: new Date().toISOString(), slug: SLUG, steps: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const json = (expr) => ev(`JSON.stringify(${expr})`).then((v) => (v == null ? null : JSON.parse(v)));
const until = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const state = (label) => json(`({ label: ${JSON.stringify(label)}, route: location.pathname,
  launcher: (() => { const b = document.querySelector('[data-role="verse-command-launcher"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { label: b.getAttribute('aria-label'), haspopup: b.getAttribute('aria-haspopup'), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), dpr: window.devicePixelRatio }; })(),
  panels: [...document.querySelectorAll('[data-role="command-panel"]')].map((p) => ({ role: p.getAttribute('role'), label: p.getAttribute('aria-label'), visible: p.getBoundingClientRect().height > 0 })),
  exitVerse: Boolean(document.querySelector('[data-role="command-panel-exit-verse"]')),
})`);
const step = async (label) => { const x = { at: new Date().toISOString().slice(11, 23) + 'Z', ...(await state(label)) }; out.steps.push(x); console.log(JSON.stringify(x)); return x; };
// Count OPEN_COMMAND_PANEL intents by watching the panel element appear (each open mounts it once).
const watchOpens = () => ev(`(() => { window.__panelOpens = 0; const seen = new WeakSet(); const tick = () => { for (const p of document.querySelectorAll('[data-role="command-panel"]')) { if (!seen.has(p)) { seen.add(p); window.__panelOpens += 1; } } }; window.__panelObs?.disconnect(); window.__panelObs = new MutationObserver(tick); window.__panelObs.observe(document.body, { subtree: true, childList: true }); return true; })()`);
const closePanel = async () => { await ev(`document.querySelector('[data-role="command-panel-close"]')?.click()`); await until(`!document.querySelector('[data-role="command-panel"]')`, 4000); await sleep(400); };

try {
  await ev(`(() => { history.pushState({}, '', '/verse/${SLUG}'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await until(`document.querySelector('[data-role="verse-command-launcher"]')`, 20000);
  await sleep(1500);
  await step('in verse');

  // 1. Screen-reader shaped activation: click() with no pointer events.
  await watchOpens();
  await ev(`document.querySelector('[data-role="verse-command-launcher"]').click()`);
  await until(`document.querySelector('[data-role="command-panel"]')`, 4000);
  await sleep(800);
  const a = await step('after element.click()');
  out.syntheticClickOpens = await ev('window.__panelOpens');
  out.syntheticClickOpened = a.panels.length > 0;
  await closePanel();
  await step('panel closed');

  // 2. A real tap at the launcher's centre (adb input, physical pixels): opens exactly once.
  const l = (await state('before tap')).launcher;
  await watchOpens();
  adb('shell', 'input', 'tap', String(Math.round(l.x * l.dpr)), String(Math.round(l.y * l.dpr)));
  await until(`document.querySelector('[data-role="command-panel"]')`, 4000);
  await sleep(1200);
  const b = await step('after real tap');
  out.realTapOpens = await ev('window.__panelOpens');
  out.realTapOpened = b.panels.length > 0;

  // 3. Exit Verse from the panel: back to Main.
  await ev(`document.querySelector('[data-role="command-panel-exit-verse"]')?.click()`);
  await until(`!location.pathname.startsWith('/verse/')`, 8000);
  await sleep(1200);
  await step('after Exit Verse');
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  try { await ev('window.__panelObs?.disconnect()'); } catch { /* gone */ }
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ syntheticClickOpened: out.syntheticClickOpened, syntheticClickOpens: out.syntheticClickOpens, realTapOpened: out.realTapOpened, realTapOpens: out.realTapOpens, error: out.error || null }));
}
