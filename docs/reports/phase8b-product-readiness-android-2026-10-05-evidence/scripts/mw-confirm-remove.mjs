// Phase 8B media window, A6 "Remove works" (second half of mw-case.mjs remove, whose own menu targeting missed): with
// the stuck row's menu already open on "Confirm delete" (row selected, its Message actions opened, "Remove from this
// phone" tapped, each by a real tap on that row's own controls), a real tap on Confirm delete; records the cancel
// request and answer, the row leaving, what returns to the composer, and the server's copies (expected none).
// Usage: node mw-confirm-remove.mjs <out.json> --thread=<id> --cue=<cue>
import { writeFileSync } from 'node:fs';
import { Device, adb, logger, sleep } from './mw-common.mjs';
const OUT = process.argv[2];
const opt = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
const THREAD = opt('thread'); const CUE = opt('cue');
const out = { case: 'remove-confirm', started: new Date().toISOString(), cue: CUE, steps: [] };
const log = logger(out);
const dev = new Device(out);
try {
  await dev.connect();
  dev.track.cues.push(CUE);
  const ROW = `[...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].find((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(CUE)}))`;
  log('menu before', { items: await dev.ev(`(() => { const d = (${ROW})?.querySelector(':scope > details.rora-msg-actions'); return d && d.open ? [...d.querySelectorAll('.rora-msg-actions-popover button')].map((b) => b.textContent.trim()) : null; })()`) });
  const p = JSON.parse(await dev.ev(`JSON.stringify((() => { const b = [...((${ROW})?.querySelectorAll(':scope > details.rora-msg-actions .rora-msg-actions-popover button') || [])].find((x) => x.textContent.trim() === 'Confirm delete'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
  if (!p) throw new Error('Confirm delete not on screen');
  const t0 = dev.ms();
  adb('shell', 'input', 'tap', String(p.x), String(p.y));
  log('Confirm delete tapped', {});
  await dev.watch(CUE, t0, { done: (rows) => rows.length === 0, timeoutMs: 15000, log });
  await sleep(800);
  log('composer after removal', { textIsCue: (await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value || ''`)) === CUE, text: await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value || ''`), files: await dev.ev(`document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length`) });
  log('cancel and status requests', { requests: dev.netSince(t0).filter((e) => ['cancel', 'operation'].includes(e.kind)).map(({ kind, at, status, op, summary, answeredMs }) => ({ kind, at, status, op, summary, answeredMs })) });
  log('server copies (expected none)', { copies: await dev.serverCopies(THREAD, CUE) });
  // The returned caption is this harness's cue: the composer is left empty.
  await dev.ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ''); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  log('composer cleared', { text: await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value || ''`) });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally { out.network = dev.net.map(({ t, ...e }) => e); out.ended = new Date().toISOString(); dev.close(); writeFileSync(OUT, JSON.stringify(out, null, 1)); }
