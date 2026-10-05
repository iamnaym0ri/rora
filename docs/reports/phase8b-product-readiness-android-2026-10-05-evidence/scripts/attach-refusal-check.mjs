// DM attachment refusals on the A16 (b1b64112: each surface's types and sizes from the server's parsers), live and
// local-only: in conversation 2 the attach input is opened as a tap does (Rora's chooser, session captured), then
// files are delivered: 13 MiB PNG (over 12 MB), an .exe, an empty PNG, four small PNGs (over 3 per message), and one
// small PNG that is then removed. Picking only stages files in the composer; nothing is uploaded or sent (asserted:
// no POST to messages). Records the in-place note and the composer's chips after each. Tier: live (no server write).
// Usage: node attach-refusal-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString(), cases: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const posts = [];
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent' || m.params.request.method !== 'POST') return;
  let u; try { u = new URL(m.params.request.url); } catch { return; }
  if (/\/rora\/main\/messages|\/attachments|\/upload/.test(u.pathname)) posts.push(`${m.params.request.method} ${u.pathname}`);
});
await s.send('Network.enable');

// Deliver files the way the chooser's own selection does (NativeFileInput: a tap first, then the files).
const deliver = (spec) => ev(`(async () => {
  const input = document.querySelector('.main-chat-attach-input');
  if (!input) return 'no input';
  input.click();
  await new Promise((r) => setTimeout(r, 400));
  const chooser = Boolean(document.querySelector('[aria-label="Choose attachment"]'));
  const files = [];
  for (const f of ${JSON.stringify(spec)}) {
    let blob;
    if (f.kind === 'png') { const c = document.createElement('canvas'); c.width = 8; c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 8, 8); blob = await new Promise((r) => c.toBlob(r, 'image/png')); }
    else if (f.kind === 'big') blob = new Blob([new Uint8Array(13 * 1024 * 1024)], { type: 'image/png' });
    else if (f.kind === 'empty') blob = new Blob([], { type: 'image/png' });
    else blob = new Blob([new Uint8Array([77, 90, 144, 0])], { type: f.type || 'application/octet-stream' });
    files.push(new File([blob], f.name, { type: f.type || blob.type }));
  }
  const dt = new DataTransfer(); for (const file of files) dt.items.add(file);
  input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  return JSON.stringify({ chooser, note: document.querySelector('.main-chat-compose-note')?.textContent?.trim() || null,
    chips: [...document.querySelectorAll('.main-chat-compose-file')].map((c) => c.querySelector('.main-chat-compose-file-meta')?.textContent?.trim().slice(0, 40)),
    chooserStillOpen: Boolean(document.querySelector('[aria-label="Choose attachment"]')) });
})()`).then((v) => { try { return JSON.parse(v); } catch { return v; } });
const removeAll = () => ev(`(async () => { for (const b of [...document.querySelectorAll('.main-chat-compose-file button[aria-label^="Remove"]')]) { b.click(); await new Promise((r) => setTimeout(r, 200)); } return document.querySelectorAll('.main-chat-compose-file').length; })()`);

try {
  await ev(`(() => { try { sessionStorage.setItem('main.messages.openThreadId', '2'); } catch {} history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await until(`document.querySelector('.main-chat-attach-input') && document.querySelector('.main-chat-body .main-chat-row')`, 20000);
  await sleep(1200);
  out.accept = await ev(`document.querySelector('.main-chat-attach-input')?.getAttribute('accept') || null`);
  const run = async (label, spec) => { const r = await deliver(spec); out.cases.push({ label, ...r }); console.log(label, JSON.stringify(r)); };
  await run('13 MiB PNG (over 12 MB)', [{ kind: 'big', name: '8b-test-big.png', type: 'image/png' }]);
  await run('.exe (type not taken)', [{ kind: 'bin', name: '8b-test.exe', type: 'application/x-msdownload' }]);
  await run('empty PNG', [{ kind: 'empty', name: '8b-test-empty.png', type: 'image/png' }]);
  await run('four small PNGs (3 per message)', [1, 2, 3, 4].map((n) => ({ kind: 'png', name: `8b-test-${n}.png`, type: 'image/png' })));
  out.chipsLeftAfterRemove = await removeAll();
  await run('one small PNG (staged, then removed)', [{ kind: 'png', name: '8b-test-ok.png', type: 'image/png' }]);
  out.chipsLeftAfterFinalRemove = await removeAll();
  out.noteAfterRemove = await ev(`document.querySelector('.main-chat-compose-note')?.textContent?.trim() || null`);
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.postsToServer = posts;
  await ev(`document.querySelector('.main-messages-mobile-back')?.click()`).catch(() => {});
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ accept: out.accept, chipsLeftAfterRemove: out.chipsLeftAfterRemove, chipsLeftAfterFinalRemove: out.chipsLeftAfterFinalRemove, noteAfterRemove: out.noteAfterRemove, postsToServer: out.postsToServer, error: out.error || null }));
}
