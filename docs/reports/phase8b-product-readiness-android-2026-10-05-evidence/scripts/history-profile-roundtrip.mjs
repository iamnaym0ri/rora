// DM history across the participant-profile round-trip (iMac repro: 80 loaded at scrollTop 500 -> header name ->
// profile -> "Back from profile" -> only the latest 40 at scrollTop 0). READ-ONLY: opens the 30<->28 conversation
// (thread 2), presses "Load older messages", scrolls, visits the profile and comes back. Sends nothing.
// Records loaded row count, the first loaded row's key, scrollTop and the message at the top of the view
// (its key and offset) before and after. Tier: live.
// Usage: node history-profile-roundtrip.mjs <out.json> [olderPresses=1] [threadId=2]
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const PRESSES = Number(process.argv[3] || 1);
const THREAD = String(process.argv[4] || '2');
const out = { started: new Date().toISOString(), presses: PRESSES, thread: THREAD, steps: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const json = (expr) => ev(`JSON.stringify(${expr})`).then((v) => (v == null ? null : JSON.parse(v)));
const until = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(120); } return false; };

const net = [];
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent') return;
  let u; try { u = new URL(m.params.request.url); } catch { return; }
  if (m.params.request.method === 'OPTIONS' || !/\/rora\/main\/messages\/(threads\/\d+|thread)/.test(u.pathname)) return;
  net.push({ t: Date.now(), method: m.params.request.method, path: u.pathname, query: Object.fromEntries([...u.searchParams].map(([k, v]) => [k, /before|since|cursor/.test(k) ? `${v.slice(0, 30)}${v.length > 30 ? '…' : ''}` : v])) });
});
await s.send('Network.enable');

// The view's state: rows rendered, first row key, scroll position, the row at the top of the view.
const state = (label) => json(`(() => {
  const body = document.querySelector('.main-chat-body');
  if (!body) return { label: ${JSON.stringify(label)}, open: false, route: location.pathname };
  const rows = [...body.querySelectorAll('.main-chat-row, .main-native-message')];
  // The message id from the row wrapper's React key ("wrap-<id>"): never the row's text (DM bodies stay out of evidence).
  const keyOf = (el) => {
    const wrap = el.parentElement;
    const f = wrap && Object.keys(wrap).find((k) => k.startsWith('__reactFiber$'));
    const key = f ? String(wrap[f]?.key || '') : '';
    return /^wrap-/.test(key) ? \`msg \${key.slice(5)}\` : 'unkeyed';
  };
  const top = body.getBoundingClientRect().top;
  const visible = rows.find((el) => el.getBoundingClientRect().bottom > top + 1);
  return {
    label: ${JSON.stringify(label)}, open: true, route: location.pathname,
    header: document.querySelector('.main-chat-head-profile-link') ? 'present' : null,
    rows: rows.length, firstKey: rows[0] ? keyOf(rows[0]) : null, lastKey: rows.at(-1) ? keyOf(rows.at(-1)) : null,
    scrollTop: Math.round(body.scrollTop), scrollHeight: body.scrollHeight, clientHeight: body.clientHeight,
    olderButton: Boolean([...body.querySelectorAll('button')].find((b) => /Load older messages/.test(b.textContent))),
    topRow: visible ? { key: keyOf(visible), offset: Math.round(visible.getBoundingClientRect().top - top) } : null,
  };
})()`);

try {
  out.routeBefore = await ev('location.pathname');
  // Open conversation 2 the way an inbox tap does (Messages reads this key once on entry).
  await ev(`(() => { try { sessionStorage.setItem('main.messages.openThreadId', ${JSON.stringify(THREAD)}); } catch {} history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await until(`document.querySelector('.main-chat-body .main-chat-row, .main-chat-body .main-native-message')`, 15000);
  await sleep(1500);
  out.steps.push(await state('opened'));

  for (let i = 0; i < PRESSES; i += 1) {
    const pre = await state(`pre-older ${i + 1}`);
    const before = pre.rows;
    // Since 8af46d8b older history loads by itself near the top (no button); older builds still have the button.
    const pressed = await ev(`(() => { const b = [...document.querySelectorAll('.main-chat-body button')].find((x) => /Load older messages/.test(x.textContent) && !x.disabled); if (!b) return false; b.click(); return true; })()`);
    let how = 'button';
    if (!pressed) {
      how = 'scrolled near the top';
      // Wait out the settle window after opening (2 s), then scroll up in steps like a reader.
      await sleep(2200);
      await ev(`(() => { const b = document.querySelector('.main-chat-body'); b.scrollTop = Math.max(0, b.scrollTop - b.scrollHeight); b.dispatchEvent(new Event('scroll')); })()`);
    }
    const grew = await until(`document.querySelectorAll('.main-chat-body .main-chat-row, .main-chat-body .main-native-message').length > ${before}`, 12000);
    await sleep(1200);
    out.steps.push({ ...(await state(`after older ${i + 1}`)), how, grew, buttonShown: Boolean(pressed) });
    if (!grew) break;
  }

  // Park the reader mid-history, as the iMac did (scrollTop 500).
  await ev(`(() => { const b = document.querySelector('.main-chat-body'); b.scrollTop = 500; b.dispatchEvent(new Event('scroll')); })()`);
  await sleep(800);
  const parked = await state('parked at 500');
  out.steps.push(parked);

  // Header name -> the participant's profile.
  await ev(`document.querySelector('.main-chat-head-profile-link')?.click()`);
  await until(`document.querySelector('[aria-label="Back from profile"]')`, 10000);
  await sleep(2000);
  out.steps.push({ label: 'on profile', route: await ev('location.pathname') });

  // "Back from profile" -> the conversation.
  await ev(`document.querySelector('[aria-label="Back from profile"]')?.click()`);
  await until(`document.querySelector('.main-chat-body .main-chat-row, .main-chat-body .main-native-message')`, 10000);
  await sleep(600);
  out.steps.push(await state('back +0.6s'));
  await sleep(2500);
  const back = await state('back +3.1s');
  out.steps.push(back);

  out.verdict = {
    rowsKept: back.rows >= parked.rows,
    rowsBefore: parked.rows, rowsAfter: back.rows,
    sameTopRow: Boolean(back.topRow && parked.topRow && back.topRow.key === parked.topRow.key),
    topRowOffsetDelta: back.topRow && parked.topRow ? back.topRow.offset - parked.topRow.offset : null,
    scrollBefore: parked.scrollTop, scrollAfter: back.scrollTop,
  };
  // Leave the conversation as a user would.
  await ev(`document.querySelector('.main-messages-mobile-back')?.click()`);
  await sleep(800);
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.requests = net.map(({ method, path, query }) => ({ method, path, query }));
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ verdict: out.verdict, steps: out.steps, error: out.error, requests: out.requests }, null, 1));
}
