// W-A step 7: the peer's send / edit / delete / send with conversation 2 OPEN on the A16 (the owner acts on the
// iPhone, one cue at a time). Runs in the background for up to --minutes (default 12) or until --changes (default 4)
// changes of the conversation's tail were seen. Samples every 250 ms: the last 10 rows (message id from the row
// wrapper's React key, own or peer, edited marker, and the text only when it is an "[8B test]" cue), the number of
// rows and the reading anchor. Records each change with its time, so the time from the owner's action to the A16's
// update can be read against the server's own timestamps. The conversation stays open (it reads what arrives, as a
// person reading it would). Usage: node wa-peer-watch.mjs <out.json> [--minutes=12] [--changes=4]
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const MINUTES = Number((process.argv.find((a) => a.startsWith('--minutes=')) || '--minutes=12').split('=')[1]);
const CHANGES = Number((process.argv.find((a) => a.startsWith('--changes=')) || '--changes=4').split('=')[1]);
const out = { started: new Date().toISOString(), changes: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1));

const TAIL = `(() => {
  const body = document.querySelector('.main-messages-center .main-chat-body');
  if (!body) return JSON.stringify({ open: false });
  const rows = [...body.querySelectorAll('.main-chat-row')];
  const keyOf = (el) => { const w = el.parentElement; const f = w && Object.keys(w).find((k) => k.startsWith('__reactFiber$')); const k = f ? String(w[f]?.key || '') : ''; return /^wrap-/.test(k) ? k.slice(5) : 'unkeyed'; };
  const top = body.getBoundingClientRect().top;
  const first = rows.find((el) => el.getBoundingClientRect().bottom > top + 1);
  return JSON.stringify({ open: true, rows: rows.length, anchor: first ? { id: keyOf(first), offset: Math.round(first.getBoundingClientRect().top - top) } : null,
    tail: rows.slice(-10).map((r) => { const t = (r.querySelector('.main-chat-text')?.textContent || '').trim(); return { id: keyOf(r), self: r.classList.contains('is-self'), edited: Boolean(r.querySelector('.main-chat-row-edited')), pending: r.classList.contains('is-pending'), text: t.startsWith('[8B test]') ? t.slice(0, 60) : (t ? '<other>' : '<no text>') }; }) });
})()`;

try {
  // Conversation 2 open, the way a person opens it (Messages, its row).
  const open = await ev(`Boolean(document.querySelector('.main-messages-center .main-chat-body .main-chat-row'))`);
  if (!open) {
    await ev(`(() => { try { sessionStorage.setItem('main.messages.openThreadId', '2'); } catch {} history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
    await until(`document.querySelector('.main-messages-center .main-chat-body .main-chat-row')`);
    await sleep(1500);
  }
  let last = await ev(TAIL);
  out.start = JSON.parse(last);
  save();
  console.log(`watching: ${out.start.rows} rows; tail ${JSON.stringify(out.start.tail.slice(-3))}`);
  const t0 = Date.now();
  while (Date.now() - t0 < MINUTES * 60000 && out.changes.length < CHANGES) {
    await sleep(250);
    const now = await ev(TAIL);
    if (now === last) continue;
    const a = JSON.parse(last), b = JSON.parse(now);
    // Only content changes count (rows, ids, edited/pending flags, cue texts), not an anchor moving by itself.
    const sig = (x) => JSON.stringify({ rows: x.rows, tail: x.tail });
    last = now;
    if (sig(a) === sig(b)) continue;
    const change = { at: new Date().toISOString(), rows: b.rows, anchor: b.anchor, tail: b.tail.slice(-4) };
    out.changes.push(change);
    save();
    console.log(`${change.at.slice(11, 23)}Z change ${out.changes.length}: rows ${b.rows}, tail ${JSON.stringify(b.tail.slice(-2))}`);
  }
  out.end = JSON.parse(await ev(TAIL));
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.ended = new Date().toISOString();
  save();
  s.close();
}
