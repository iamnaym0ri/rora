// C6 on the A16, LIVE: conversation 2; the attachment sheet's options recorded (D-010: photos and videos only in a
// DM); the photo picker opened by a real tap, the first synthetic test square chosen and sent with a caption; the
// row sampled from the tap to shown (pending, status line, picture). Usage: node c6-photo-send.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';
import * as ui from './ui.mjs';
const OUT = process.argv[2];
const TEXT = `[8B test] C6 photo ${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`;
const out = { started: new Date().toISOString(), cue: TEXT, steps: [] };
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
let s = await attach({ start: false });
let ev = (e) => s.eval(e);
try {
  await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(3000);
  await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); r?.click(); })()`);
  await sleep(3500);
  await ev(`document.querySelector('button[aria-label="Attach image or file"]')?.click()`);
  await sleep(1200);
  log('attachment sheet', { options: await ev(`[...document.querySelectorAll('.rora-device-option strong')].map((x) => x.textContent)`), accept: await ev(`document.querySelector('.main-chat-compose input[type=file]')?.accept || null`) });
  const pt = JSON.parse(await ev(`JSON.stringify((() => { const b = [...document.querySelectorAll('.rora-device-option')].find((x) => /Choose photos or videos/.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
  adb('shell', 'input', 'tap', String(pt.x), String(pt.y)); await sleep(4000);
  if (!/photopicker/.test(ui.top() || '')) throw new Error('picker not open: ' + ui.top());
  adb('shell', 'input', 'tap', '179', '1506'); await sleep(900);
  adb('shell', 'input', 'tap', '893', '2126'); await sleep(4000);
  try { s.close(); } catch { /* */ }
  s = await attach({ start: false }); ev = (e) => s.eval(e);
  log('picked', { files: await ev(`[...document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]')].map((b) => b.getAttribute('aria-label'))`) });
  await ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(TEXT)}); t.dispatchEvent(new Event('input', { bubbles: true })); setTimeout(() => document.querySelector('.main-chat-send-btn')?.click(), 200); })()`);
  const ROW = `JSON.stringify([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(TEXT)})).map((r) => { const i = r.querySelector('.main-chat-attachment-link.is-image img, .main-chat-compose-file img, img.rora-media-inline'); return { state: r.classList.contains('is-failed') ? 'failed: ' + (r.querySelector('.main-chat-row-failed')?.textContent || '').trim() : r.classList.contains('is-pending') ? 'pending' : 'sent', status: r.querySelector('.main-chat-row-status')?.textContent || null, picture: i ? (/media-unavailable/.test(i.currentSrc || i.src) ? 'unavailable' : (i.complete && i.naturalWidth > 0 ? 'shown ' + i.naturalWidth + 'x' + i.naturalHeight : 'loading')) : 'none' }; }))`;
  let last = ''; const t0 = Date.now();
  while (Date.now() - t0 < 25000) { const c = await ev(ROW); if (c !== last) { log('row', { atMs: Date.now() - t0, row: JSON.parse(c) }); last = c; } if (/shown/.test(c) && /"sent"/.test(c)) break; await sleep(150); }
  log('server', { copies: JSON.parse(await ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=10', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(TEXT)}).map((m) => ({ id: m.id, attachments: (m.attachments || []).map((a) => a.type), moderation: m._moderation ? Object.keys(m._moderation) : null }))); })()`)) });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally { ui.cleanup(); try { s.close(); } catch { /* */ } out.ended = new Date().toISOString(); writeFileSync(OUT, JSON.stringify(out, null, 1)); }
