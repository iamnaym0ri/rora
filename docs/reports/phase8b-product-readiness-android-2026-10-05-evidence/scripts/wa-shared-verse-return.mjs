// W-A step 7 (second part): a shared Verse link opened from a DM, then Back — the known return/scroll gap. Live,
// no message sent: conversation 2, older history loaded by scrolling until the shared Verse card (message --id,
// default 23) is on screen, the reading anchor recorded, the card tapped (and the "open" choice taken if the app asks
// whether to open or join), then the hardware Back key until Rora is back on a Main route. Records after each step:
// route, whether conversation 2 is open again, its rows and anchor. Pass = the same conversation, the same rows and
// the same message at the same place; anything else confirms the gap. Usage:
//   node wa-shared-verse-return.mjs <out.json> [--id=23]
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const MSG = String((process.argv.find((a) => a.startsWith('--id=')) || '--id=23').split('=')[1]);
const out = { started: new Date().toISOString(), message: MSG, steps: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const state = async (label) => {
  let x;
  try {
    x = JSON.parse(await ev(`(() => {
      const body = document.querySelector('.main-messages-center .main-chat-body');
      const rows = body ? [...body.querySelectorAll('.main-chat-row')] : [];
      const keyOf = (el) => { const w = el.parentElement; const f = w && Object.keys(w).find((k) => k.startsWith('__reactFiber$')); const k = f ? String(w[f]?.key || '') : ''; return /^wrap-/.test(k) ? k.slice(5) : 'unkeyed'; };
      const top = body ? body.getBoundingClientRect().top : 0;
      const first = rows.find((el) => el.getBoundingClientRect().bottom > top + 1);
      return JSON.stringify({ route: location.pathname + location.search, idx: history.state?.idx ?? null, threadOpen: Boolean(document.querySelector('.main-chat-head')), rows: rows.length,
        anchor: first ? { id: keyOf(first), offset: Math.round(first.getBoundingClientRect().top - top) } : null, scrollTop: body ? Math.round(body.scrollTop) : null,
        threadList: Boolean(document.querySelector('.main-thread-row')) && !document.querySelector('.main-chat-head') });
    })()`));
  } catch { x = { unreachable: true }; }
  const step = { at: new Date().toISOString().slice(11, 23) + 'Z', label, ...x };
  out.steps.push(step); console.log(JSON.stringify(step)); return step;
};

try {
  // Reached the way a person does, through the app's own navigation, so every history entry is React Router's
  // (a harness pushState without an index made the next push NaN, and NaN read as "nothing behind": 7 Oct).
  // Run after a cold start (launch-probe.mjs or a relaunch): Messages from the dock, then the conversation's row.
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Messages') && x.getBoundingClientRect().width > 0); b?.click(); return Boolean(b); })()`);
  await sleep(3000);
  await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); r?.click(); return Boolean(r); })()`);
  await until(`(() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return b && b.width > 0 && document.querySelector('.main-messages-center .main-chat-body .main-chat-row'); })()`);
  out.historyAtConversation = JSON.parse(await ev(`JSON.stringify({ idx: Number.isFinite(history.state?.idx) ? history.state.idx : String(history.state?.idx), length: history.length })`));
  await sleep(2400);
  // Older pages by scrolling to the top until the shared message is loaded.
  for (let i = 0; i < 8; i += 1) {
    if (await ev(`Boolean(document.querySelector('[data-message-id="${MSG}"]'))`)) break;
    const before = Number(await ev(`document.querySelectorAll('.main-messages-center .main-chat-row').length`));
    await ev(`(() => { const b = document.querySelector('.main-messages-center .main-chat-body'); b.scrollTop = 0; b.dispatchEvent(new Event('scroll')); })()`);
    for (let w = 0; w < 30; w += 1) { await sleep(200); if (Number(await ev(`document.querySelectorAll('.main-messages-center .main-chat-row').length`)) > before) break; }
    await sleep(2400);
  }
  const found = await ev(`(() => { const w = document.querySelector('[data-message-id="${MSG}"]'); if (!w) return false; w.scrollIntoView({ block: 'center' }); return Boolean(w.querySelector('.shared-post-card')); })()`);
  out.cardFound = found;
  await sleep(1200);
  const before = await state('before opening (card centred)');
  if (!found) throw new Error(`message ${MSG} has no shared card on screen`);
  // A member's tap on the card (real touch at its centre).
  const c = JSON.parse(await ev(`(() => { const r = document.querySelector('[data-message-id="${MSG}"] .shared-post-card').getBoundingClientRect(); const d = devicePixelRatio; return JSON.stringify({ x: Math.round((r.left + r.width / 2) * d), y: Math.round((r.top + Math.min(r.height / 2, 60)) * d) }); })()`));
  adb('shell', 'input', 'tap', String(c.x), String(c.y));
  await sleep(1500);
  // The app may ask to open the post (or join first); take "open", as a member already in the Verse would.
  out.prompt = await ev(`(() => { const d = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].pop(); if (!d) return null; const b = [...d.querySelectorAll('button')].find((x) => /^(Open|Open post|View|Continue|Go)/i.test(x.textContent.trim())); const labels = [...d.querySelectorAll('button')].map((x) => x.textContent.trim()); if (b) b.click(); return { buttons: labels, pressed: b ? b.textContent.trim() : null }; })()`);
  await until(`location.pathname.startsWith('/verse/') || location.pathname.startsWith('/verses/') || location.pathname.startsWith('/preview')`, 15000);
  await sleep(2500);
  await state('in the Verse');
  for (let i = 1; i <= 3; i += 1) {
    adb('shell', 'input', 'keyevent', '4');
    await sleep(2200);
    const st = await state(`after Back ${i}`);
    if (st.route && st.route.startsWith('/main/')) break;
  }
  await sleep(2500);
  const after = await state('settled');
  out.verdict = {
    backInConversation: after.threadOpen === true,
    sameRows: after.rows === before.rows,
    sameAnchor: Boolean(after.anchor && before.anchor && after.anchor.id === before.anchor.id),
    anchorDelta: after.anchor && before.anchor && after.anchor.id === before.anchor.id ? after.anchor.offset - before.anchor.offset : null,
    landedOn: after.route,
  };
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ prompt: out.prompt, verdict: out.verdict, error: out.error || null }));
}
