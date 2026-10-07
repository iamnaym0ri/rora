// C6 (pr-9) F-WA3 follow-up: the 1.3 s swipe run (runs/c6/swipes-fresh-1300.json) lost one rightward swipe on
// returning to Mentions. This repeats that run's swipes (same points: the middle of the current list, 80% to 20% of
// its width, 180 ms) with a touch recorder in the page (capture phase, passive: it never stops or changes a touch)
// that keeps, for each touch, where it started, which Rora elements it started on (class names only, no row text),
// whether the list would let it start, the list's place and contents (row count, empty, loading rows) at the start,
// the middle and the end, how many moves arrived, and whether the list was replaced under it. Tells a test touch that
// landed outside the list from a swipe the app dropped. Cold start, Feed from the dock, then the inbox's own button;
// rounds of: first tab, left to the last section, one more left, right to the first, one more right (round 1 meets
// every section fresh; later rounds meet them remembered). Back closes the inbox at the end. Counts inbox POSTs
// (must be 0: swiping never reads or acknowledges). Usage:
//   node c6-inbox-swipe-trace.mjs <out.json> [--rounds=3] [--wait=1300]
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep, PKG } from './cdp.mjs';

const OUT = process.argv[2];
const arg = (name, fallback) => Number((process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).split('=')[1]);
const ROUNDS = arg('rounds', 3);
const WAIT = arg('wait', 1300);
const out = { started: new Date().toISOString(), waitMs: WAIT, rounds: [], inboxPosts: [] };
let s = null;
const ev = (e) => s.eval(e);
const until = async (expr, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* loading */ } await sleep(200); } return false; };

const RECORDER = `(() => {
  if (window.__swTrace) { window.__swTrace.events = []; return 'reset'; }
  const SELF = 'input, textarea, select, [contenteditable="true"], [data-swipe-ignore], .main-mobile-sheet';
  const cls = (n) => (n && n.classList && n.classList.length ? n.classList[0] : String(n?.tagName || '').toLowerCase());
  const T = { events: [] };
  window.__swTrace = T;
  let cur = null;
  const listInfo = () => {
    const l = document.querySelector('.main-inbox-list');
    if (!l) return null;
    const r = l.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
      enter: l.dataset.enter || null, translate: l.style.translate || null, rows: l.querySelectorAll('.main-inbox-row').length,
      empty: Boolean(l.querySelector('.main-inbox-empty')), loadingRows: Boolean(l.querySelector('.main-inbox-skeleton-list')),
      animations: l.getAnimations ? l.getAnimations().map((a) => a.playState).join(',') : null };
  };
  const selected = () => [...document.querySelectorAll('.main-inbox-tabs [role="tab"]')].find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() || null;
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    const list = document.querySelector('.main-inbox-list');
    const target = e.target instanceof Element ? e.target : e.target?.parentElement;
    const chain = [];
    for (let n = target; n && n !== document.body && chain.length < 8; n = n.parentElement) chain.push(cls(n));
    const inList = Boolean(list && target && list.contains(target));
    let sideways = null;
    if (inList) for (let n = target; n && n !== list; n = n.parentElement) {
      if (n.matches(SELF)) { sideways = 'matches:' + cls(n); break; }
      if (n.scrollWidth > n.clientWidth + 1) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') { sideways = 'overflow:' + cls(n); break; } }
    }
    const c = { start: { x: Math.round(t.clientX), y: Math.round(t.clientY), touches: e.touches.length, inList, chain, sideways, list: listInfo(), selected: selected(), viewportWidth: innerWidth }, moves: 0, movesOnDetachedTarget: 0, listsAdded: 0, end: null };
    cur = c;
    T.events.push(c);
    const origin = e.target;
    const onMove = () => { if (!document.contains(origin)) c.movesOnDetachedTarget += 1; };
    const off = () => { origin.removeEventListener('touchmove', onMove); };
    origin.addEventListener('touchmove', onMove, { passive: true });
    origin.addEventListener('touchend', off, { once: true, passive: true });
    origin.addEventListener('touchcancel', off, { once: true, passive: true });
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', () => { if (!cur) return; cur.moves += 1; if (cur.moves === 3) cur.middle = listInfo(); }, { capture: true, passive: true });
  const finish = (kind) => (e) => {
    const c = cur;
    if (!c || c.end) return;
    c.end = { kind, list: listInfo(), selected: selected(), originConnected: document.contains(e.target) };
    setTimeout(() => { c.after700ms = { list: listInfo(), selected: selected() }; }, 700);
  };
  document.addEventListener('touchend', finish('end'), { capture: true, passive: true });
  document.addEventListener('touchcancel', finish('cancel'), { capture: true, passive: true });
  new MutationObserver((records) => {
    if (!cur || cur.end) return;
    for (const r of records) for (const n of r.addedNodes) if (n.classList?.contains('main-inbox-list')) cur.listsAdded += 1;
  }).observe(document.body, { childList: true, subtree: true });
  return 'installed';
})()`;

const geometry = async () => JSON.parse(await ev(`JSON.stringify((() => { const l = document.querySelector('.main-inbox-list'); if (!l) return null; const r = l.getBoundingClientRect(); const d = devicePixelRatio; return { x: Math.round(r.left * d), y: Math.round(r.top * d), w: Math.round(r.width * d), h: Math.round(r.height * d), d }; })())`));
const selectedTab = () => ev(`[...document.querySelectorAll('.main-inbox-tabs [role="tab"]')].find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() || null`);
const traced = async () => JSON.parse(await ev(`(() => { const e = window.__swTrace?.events || []; window.__swTrace.events = []; return JSON.stringify(e); })()`));

async function swipe(label, direction) {
  const before = await selectedTab();
  const g = await geometry();
  if (!g) return { label, error: 'no list' };
  const midY = g.y + Math.round(g.h / 2);
  const from = direction === 'left' ? g.x + Math.round(g.w * 0.8) : g.x + Math.round(g.w * 0.2);
  const to = direction === 'left' ? g.x + Math.round(g.w * 0.2) : g.x + Math.round(g.w * 0.8);
  adb('shell', 'input', 'swipe', String(from), String(midY), String(to), String(midY), '180');
  await sleep(WAIT);
  const after = await selectedTab();
  const touches = await traced();
  const step = { label, before, after, moved: before !== after, planned: { fromCss: [Math.round(from / g.d), Math.round(midY / g.d)], toCss: [Math.round(to / g.d), Math.round(midY / g.d)], listCss: { top: Math.round(g.y / g.d), bottom: Math.round((g.y + g.h) / g.d) } }, touches };
  const t = touches[0];
  console.log(`${label}: ${before} -> ${after}${t ? ` | start inList=${t.start.inList} sideways=${t.start.sideways} y=${t.start.y} list ${t.start.list?.top}-${t.start.list?.bottom} rows=${t.start.list?.rows} empty=${t.start.list?.empty} loading=${t.start.list?.loadingRows} moves=${t.moves} detached=${t.movesOnDetachedTarget} listsAdded=${t.listsAdded} end=${t.end?.kind} chain=${t.start.chain.slice(0, 4).join('<')}` : ' | no touch recorded'}`);
  return step;
}

try {
  adb('shell', 'am', 'force-stop', PKG);
  await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(2500);
  s = await attach({ start: false });
  out.dock = await until(`[...document.querySelectorAll('button[aria-label="Feed"]')].some((b) => b.getBoundingClientRect().width > 0)`);
  await sleep(1500);
  s.on((m) => { if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST' && /\/rora\/main\/inbox/.test(m.params.request.url)) out.inboxPosts.push(new URL(m.params.request.url).pathname); });
  await s.send('Network.enable');
  // The app's own navigation: Feed from the dock, then the inbox's own button (no harness history entries).
  await ev(`[...document.querySelectorAll('button[aria-label="Feed"]')].find((b) => b.getBoundingClientRect().width > 0)?.click()`);
  await sleep(1500);
  out.openButton = await ev(`(() => { const b = [...document.querySelectorAll('button[aria-label^="Open inbox"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return null; b.click(); return b.getAttribute('aria-label'); })()`);
  out.inboxOpen = await until(`document.querySelector('.main-inbox-overlay.is-visible .main-inbox-list')`, 8000);
  if (!out.inboxOpen) throw new Error('inbox did not open');
  await sleep(1500);
  out.recorder = await ev(RECORDER);
  out.tabs = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.main-inbox-tabs [role="tab"]')].map((t) => t.textContent.trim()))`));
  const n = out.tabs.length;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const steps = [];
    await ev(`document.querySelector('.main-inbox-tabs [role="tab"]')?.click()`);
    await sleep(1500);
    await traced();
    for (let i = 0; i < n - 1; i += 1) steps.push(await swipe(`r${round} left ${i + 1}`, 'left'));
    steps.push(await swipe(`r${round} left at the last section (expect no change)`, 'left'));
    for (let i = 0; i < n - 1; i += 1) steps.push(await swipe(`r${round} right ${i + 1}`, 'right'));
    steps.push(await swipe(`r${round} right at the first section (expect no change)`, 'right'));
    out.rounds.push({ round, sectionsFresh: round === 1, steps });
  }
  adb('shell', 'input', 'keyevent', '4');
  await sleep(1500);
  out.afterBack = { inboxOpen: await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`), route: await ev('location.pathname') };
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally {
  const all = out.rounds.flatMap((r) => r.steps);
  const expectMove = (st) => !/expect no change/.test(st.label);
  out.summary = {
    swipes: all.length,
    missed: all.filter((st) => expectMove(st) && !st.moved).map((st) => st.label),
    unexpectedMoves: all.filter((st) => !expectMove(st) && st.moved).map((st) => st.label),
    inboxPosts: out.inboxPosts.length,
  };
  console.log(JSON.stringify(out.summary));
  out.ended = new Date().toISOString();
  try { s?.close(); } catch { /* */ }
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
