// W-M M3 (C5 part), LIVE: with Google's photo picker open over conversation 2, the synthetic test video (Rora's own
// landing-page recording, 4.35 MB webm; its tile confirmed on a screenshot) is chosen, captioned and sent from the
// A16; records how C5 shows it (file link or player), the send answer and the server copy (type, size).
// Usage: node wm-video-send.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';
import * as ui from './ui.mjs';

const OUT = process.argv[2];
const TEXT = `[8B test] WM1 M3 video ${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`;
const out = { started: new Date().toISOString(), cue: TEXT, steps: [] };
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
try {
  if (!/photopicker/.test(ui.top() || '')) throw new Error('picker not open: ' + ui.top());
  adb('shell', 'input', 'tap', '540', '1866'); await sleep(900);
  adb('shell', 'input', 'tap', '893', '2126'); await sleep(4500);
  const s = await attach({ start: false });
  const ev = (e) => s.eval(e);
  log('video chosen', { top: ui.top(), files: await ev(`[...document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]')].map((b) => b.getAttribute('aria-label'))`), note: await ev(`document.querySelector('.main-chat-compose-note')?.textContent || null`) });
  const answers = [];
  s.on((m) => { const p = m.params || {}; if (m.method === 'Network.responseReceived' && /\/rora\/main\/messages\/send/.test(p.response.url)) answers.push(p.response.status); });
  await s.send('Network.enable');
  await ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(TEXT)}); t.dispatchEvent(new Event('input', { bubbles: true })); setTimeout(() => document.querySelector('.main-chat-send-btn')?.click(), 200); })()`);
  let last = ''; const t0 = Date.now();
  const rowState = () => ev(`JSON.stringify([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(TEXT)})).map((r) => ({ state: r.classList.contains('is-failed') ? 'failed: ' + (r.querySelector('.main-chat-row-failed')?.textContent || '').trim() : r.classList.contains('is-pending') ? 'pending' : 'sent', video: Boolean(r.querySelector('video')), fileLink: Boolean(r.querySelector('.main-chat-attachment-link.is-file')), fileLabel: r.querySelector('.main-chat-attachment-link.is-file span')?.textContent || null })))`);
  while (Date.now() - t0 < 30000) { const c = await rowState(); if (c !== last) { log('row', { atMs: Date.now() - t0, row: JSON.parse(c) }); last = c; } if (/"sent"/.test(c)) break; await sleep(400); }
  await sleep(1500);
  log('settled', { row: JSON.parse(await rowState()), sendAnswers: answers });
  log('server', { copies: JSON.parse(await ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=10', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(TEXT)}).map((m) => ({ id: m.id, attachments: (m.attachments || []).map((a) => ({ type: a.type, size: a.size })) }))); })()`)) });
  s.close();
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally { ui.cleanup(); out.ended = new Date().toISOString(); writeFileSync(OUT, JSON.stringify(out, null, 1)); }
