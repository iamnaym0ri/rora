// Android system Back inside a self-Verse (Verse inventory risk R1: "the Verse's back guard leaves no history index,
// so the Back handler minimizes Rora instead of stepping back"). Live: Verse Hub → the member's Verse card → Enter,
// then the hardware Back key (adb keyevent 4), as a member would. Records the route, history length and whether Rora
// is still the focused window after each press; brings Rora back to the front if it was minimized. Read-only.
// Usage: node verse-back-check.mjs <out.json> [slug=artwork]
import { writeFileSync } from 'node:fs';
import { adb, attach, quiet, sleep, PKG, ACTIVITY } from './cdp.mjs';

const OUT = process.argv[2];
const SLUG = process.argv[3] || 'artwork';
const out = { started: new Date().toISOString(), slug: SLUG, steps: [] };
let s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
// The resumed activity (Android 16 dumpsys): Rora's MainActivity, or the launcher once Rora went to the background.
const focused = () => {
  const a = quiet('shell', 'dumpsys', 'activity', 'activities');
  const m = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(a) || /ResumedActivity: ActivityRecord\{\S+ \S+ (\S+)/.exec(a);
  return m ? m[1] : 'unknown';
};
const state = async (label) => {
  let page = null;
  try { page = JSON.parse(await ev(`JSON.stringify({ route: location.pathname + location.search, historyLength: history.length, idx: history.state?.idx ?? null, guard: history.state?.__verseGuard === true, state: history.state ? Object.keys(history.state).slice(0, 6) : null, panel: Boolean(document.querySelector('[data-role="command-panel"]')) })`)); } catch { page = { unreachable: true }; }
  const x = { at: new Date().toISOString().slice(11, 23) + 'Z', label, focus: focused(), ...page };
  out.steps.push(x); console.log(JSON.stringify(x)); return x;
};
const pressBack = async (label) => { adb('shell', 'input', 'keyevent', '4'); await sleep(1500); return state(label); };

try {
  try { s.close(); } catch { /* closed */ }
  quiet('shell', 'am', 'force-stop', PKG); await sleep(800);
  quiet('shell', 'am', 'start', '-n', ACTIVITY); await sleep(3000);
  s = await attach();
  await until(`document.querySelector('[aria-label="Verse Hub"]')`, 20000); await sleep(1500);
  await state('cold start');
  await ev(`document.querySelector('[aria-label="Verse Hub"]').click()`);
  await until(`document.querySelector('.main-verses-mobile-card, .main-verses-mobile-enter')`, 15000);
  await sleep(1500);
  await state('verse hub');
  // The member's own path in: the Joined card's Enter for this Verse (fallback: any Enter in the Joined list).
  const entered = await ev(`(() => { const cards = [...document.querySelectorAll('.main-verses-mobile-card')]; const card = cards.find((c) => /${SLUG}/i.test(c.textContent)) || null; const btn = (card && card.querySelector('.main-verses-mobile-enter')) || null; if (!btn) return 'no card for ${SLUG}: ' + cards.map((c) => (c.querySelector('strong')?.textContent || '').trim()).slice(0, 6).join(' | '); btn.click(); return 'entered'; })()`);
  out.entered = entered;
  await until(`location.pathname.startsWith('/verse/')`, 15000);
  await until(`document.querySelector('[data-role="verse-command-launcher"]')`, 15000);
  await sleep(1500);
  await state('in verse');
  const b1 = await pressBack('after Back 1');
  if (b1.focus && !b1.focus.includes(PKG)) {
    out.minimizedAfterFirstBack = true;
    quiet('shell', 'am', 'start', '-n', ACTIVITY);
    await sleep(2500);
    try { s.close(); } catch { /* closed */ }
    s = await attach();
    await state('brought back to front');
  } else {
    out.minimizedAfterFirstBack = false;
    const b2 = await pressBack('after Back 2');
    out.minimizedAfterSecondBack = Boolean(b2.focus && !b2.focus.includes(PKG));
    if (out.minimizedAfterSecondBack) { quiet('shell', 'am', 'start', '-n', ACTIVITY); await sleep(2500); try { s.close(); } catch { /* closed */ } s = await attach(); await state('brought back to front'); }
  }
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.ended = new Date().toISOString();
  try { s.close(); } catch { /* closed */ }
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ entered: out.entered, minimizedAfterFirstBack: out.minimizedAfterFirstBack, minimizedAfterSecondBack: out.minimizedAfterSecondBack, error: out.error || null }));
}
