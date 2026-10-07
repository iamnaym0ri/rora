// W-M M6 (menus / keyboard / back / history / overlays) on the A16, from a clean relaunch. Real hardware Back
// (adb keyevent 4); opening taps by element click. Records, per step: route, which overlay is open, whether Rora is
// in front, the keyboard state and the viewport. Rora's labels only. Usage: node wm-navigation.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const PKG = 'com.rorasocial.app';
const out = { started: new Date().toISOString(), steps: [] };
let s = null;
const ev = (e) => s.eval(e);
const front = () => /com\.rorasocial\.app/.test(adb('shell', 'dumpsys activity activities | grep -m1 topResumedActivity'));
const keyboard = () => /mInputShown=true/.test(adb('shell', 'dumpsys input_method | grep -m1 mInputShown'));
const back = async () => { adb('shell', 'input', 'keyevent', '4'); await sleep(1300); };
const STATE = `JSON.stringify({ route: location.pathname, idx: history.state?.idx ?? null,
  menu: Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Take the tour' && b.getBoundingClientRect().width > 0)),
  inbox: Boolean(document.querySelector('.main-inbox-overlay.is-visible')),
  sheet: Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Unfriend' && b.getBoundingClientRect().width > 0)),
  details: Boolean(document.querySelector('.main-messages-conversation-sheet') && [...document.querySelectorAll('.main-messages-conversation-sheet button')].some((b) => b.getBoundingClientRect().width > 0)),
  threadOnScreen: (() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return Boolean(b && b.width > 0 && b.height > 0); })(),
  innerHeight, vv: Math.round(visualViewport?.height || 0),
  composerBottom: (() => { const c = document.querySelector('.main-chat-compose'); return c ? Math.round(c.getBoundingClientRect().bottom) : null; })() })`;
const record = async (label, extra = {}) => { const st = JSON.parse(await ev(STATE)); const row = { at: new Date().toISOString().slice(11, 23) + 'Z', label, front: front(), keyboard: keyboard(), ...st, ...extra }; out.steps.push(row); console.log(label, JSON.stringify(row)); return row; };
const click = (expr) => ev(`(() => { const b = ${expr}; if (!b) return 'missing'; b.click(); return 'ok'; })()`);
const byText = (t) => `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)} && b.getBoundingClientRect().width > 0)`;
const byLabel = (l) => `[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith(${JSON.stringify(l)}) && b.getBoundingClientRect().width > 0)`;

try {
  adb('shell', 'am', 'force-stop', PKG); await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(9000);
  s = await attach();
  await record('cold start');
  // History through the dock.
  // The dock's buttons carry their names as labels (no text).
  const dock = (name) => `[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(name)} && b.getBoundingClientRect().width > 0)`;
  for (const tab of ['Feed', 'Overview', 'Verse Hub', 'Profile']) { out.steps.push({ label: `tap ${tab}`, result: await click(dock(tab)) }); await sleep(1800); await record(`on ${tab}`); }
  // Back walks the history down to the cold start's entry; only a Back at that root may leave Rora.
  for (let i = 1; i <= 4; i += 1) { await back(); await record(`Back ${i} (history)`); }
  await back(); await record('Back 5 at the root (Rora may leave)');
  if (!front()) { adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity'); await sleep(2500); await record('Rora brought back to the front'); }
  // Phone menu: its items, then Back.
  out.steps.push({ label: 'open menu', result: await click(byLabel('Open menu')) }); await sleep(1200);
  out.menuItems = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.main-mobile-sheet button, [role="dialog"] button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.textContent.trim()).filter(Boolean))`));
  await record('menu open', { items: out.menuItems });
  await back(); await record('Back closes the menu');
  // Inbox, then Back.
  out.steps.push({ label: 'open inbox', result: await click(byLabel('Open inbox')) }); await sleep(1500);
  await record('inbox open');
  await back(); await record('Back closes the inbox');
  // A profile's action sheet, then Back.
  await ev(`(() => { const a = [...document.querySelectorAll('a, button')].find((x) => /Search/.test(x.getAttribute('aria-label') || '')); return true; })()`);
  await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/profile/rora'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(3500);
  out.steps.push({ label: 'more profile actions', result: await click(byLabel('More profile actions')) }); await sleep(1200);
  await record('profile sheet open');
  await back(); await record('Back closes the profile sheet');
  // A conversation, its details sheet, the keyboard.
  await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(3000);
  out.steps.push({ label: 'open conversation 2', result: await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); if (!r) return 'missing'; r.click(); return 'ok'; })()`) });
  await sleep(3000);
  const opened = await record('conversation open');
  out.steps.push({ label: 'details', result: await click(byLabel('Conversation details')) }); await sleep(1200);
  await record('details sheet open');
  await back(); await record('Back closes the details sheet');
  // The keyboard: a real tap on the composer (adb), so the input method opens as for a person.
  const r = JSON.parse(await ev(`JSON.stringify((() => { const t = document.querySelector('.main-chat-compose textarea'); const b = t.getBoundingClientRect(); return { x: Math.round((b.left + b.width / 2) * devicePixelRatio), y: Math.round((b.top + b.height / 2) * devicePixelRatio) }; })())`));
  adb('shell', 'input', 'tap', String(r.x), String(r.y)); await sleep(1800);
  const kb = await record('keyboard up', { innerHeightBefore: opened.innerHeight });
  out.keyboardOverlays = { innerHeightUnchanged: kb.innerHeight === opened.innerHeight, composerAboveKeyboard: kb.composerBottom != null && kb.vv > 0 && kb.composerBottom <= kb.vv + 2 };
  await back(); await record('Back closes the keyboard first');
  await back(); await record('Back leaves the conversation');
} catch (err) { out.error = String(err?.stack || err); }
finally {
  try { if (!front()) adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity'); } catch { /* */ }
  try { s?.close(); } catch { /* */ }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
