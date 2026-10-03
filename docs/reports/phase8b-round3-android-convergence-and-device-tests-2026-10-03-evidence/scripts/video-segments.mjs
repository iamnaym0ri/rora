// Splits an Android screenrecord MP4 into what was on screen, in order: decodes it in headless Chrome (as round 1's
// video-frames.mjs does), compares each presented frame with the first frame of the current screen on a small grey
// grid, and starts a new screen when they differ. Saves the first and the last frame of every screen at 270 px wide
// (only from fromMs on), so a cold tap can be checked frame by frame without paging through hundreds of frames.
// Usage: node video-segments.mjs <video.mp4> <outDir> [fromMs] [threshold]
// Privacy: the saved frames show the screen; keep outDir private and delete it after reading.
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { basename, join, resolve } from 'node:path';

const [videoPath, outDir, fromArg = '0', thresholdArg = '10'] = process.argv.slice(2);
if (!videoPath || !outDir) { console.error('usage: node video-segments.mjs <video.mp4> <outDir> [fromMs] [threshold]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const video = readFileSync(videoPath);
const page = `<!doctype html><meta charset=utf-8><body style="margin:0;background:#222">
<video id=v src="/v.mp4" muted playsinline></video><canvas id=c></canvas><canvas id=s></canvas><script>
window.run = async (fromMs, threshold) => {
  const v = document.getElementById('v'), c = document.getElementById('c'), s = document.getElementById('s');
  await new Promise(r => v.readyState >= 1 ? r() : v.addEventListener('loadedmetadata', r, { once: true }));
  const W = 270, H = Math.round(v.videoHeight * 270 / v.videoWidth), GW = 27, GH = Math.round(H / 10);
  c.width = W; c.height = H; s.width = GW; s.height = GH;
  const g = c.getContext('2d', { willReadFrequently: true }), gs = s.getContext('2d', { willReadFrequently: true });
  const segments = [];
  let ref = null, current = null, done;
  const finished = new Promise(r => done = r);
  const grid = () => { gs.drawImage(c, 0, 0, GW, GH); const d = gs.getImageData(0, 0, GW, GH).data; const out = new Float32Array(GW * GH); for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; return out; };
  const onFrame = (now, meta) => {
    g.drawImage(v, 0, 0, W, H);
    const t = Math.round(meta.mediaTime * 1000);
    const sig = grid();
    let diff = Infinity;
    if (ref) { let sum = 0; for (let i = 0; i < sig.length; i++) sum += Math.abs(sig[i] - ref[i]); diff = sum / sig.length; }
    if (diff > threshold) {
      if (current) segments.push(current);
      ref = sig;
      current = { fromMs: t, toMs: t, frames: 1, diffFromPrevious: Number.isFinite(diff) ? +diff.toFixed(1) : null, first: t >= fromMs ? c.toDataURL('image/png') : null, last: null };
    } else {
      current.toMs = t; current.frames += 1;
      if (t >= fromMs) current.last = c.toDataURL('image/png');
    }
    if (!v.ended) v.requestVideoFrameCallback(onFrame); else done();
  };
  v.addEventListener('ended', () => setTimeout(() => done(), 50));
  v.requestVideoFrameCallback(onFrame);
  v.playbackRate = 0.25;
  await v.play();
  await finished;
  if (current) segments.push(current);
  return { size: [v.videoWidth, v.videoHeight], segments };
};
</script>`;
const server = createServer((req, res) => {
  if (req.url === '/v.mp4') { res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': video.length, 'accept-ranges': 'none' }); res.end(video); return; }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(page);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const profile = resolve(outDir, '.chrome-profile');
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=9334', `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
let target;
for (let i = 0; i < 50 && !target; i++) {
  await new Promise(r => setTimeout(r, 200));
  try { target = (await (await fetch('http://127.0.0.1:9334/json')).json()).find(t => t.type === 'page' && t.url.includes(`:${port}`)); } catch { /* starting */ }
}
if (!target) { console.error('chrome did not come up'); chrome.kill(); server.close(); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 0;
const call = (expression) => new Promise((r) => {
  const id = ++nextId;
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id === id) r(m); };
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});
for (let i = 0; i < 50; i++) {
  const ready = await call("typeof window.run === 'function'");
  if (ready.result?.result?.value === true) break;
  await new Promise(r => setTimeout(r, 100));
}
const reply = await call(`run(${Number(fromArg)}, ${Number(thresholdArg)})`);
ws.close(); chrome.kill(); server.close();
if (reply.result?.exceptionDetails) { console.error(JSON.stringify(reply.result.exceptionDetails)); process.exit(1); }
const { size, segments } = reply.result.result.value;
const stem = basename(videoPath, '.mp4');
console.log(`video ${size.join('x')}, ${segments.length} screens (threshold ${thresholdArg}); from ${fromArg} ms frames saved`);
segments.forEach((sg, i) => {
  const n = String(i).padStart(2, '0');
  const files = [];
  if (sg.first) { const f = join(outDir, `${stem}-s${n}-a-${String(sg.fromMs).padStart(5, '0')}.png`); writeFileSync(f, Buffer.from(sg.first.split(',')[1], 'base64')); files.push(basename(f)); }
  if (sg.last && sg.frames > 1) { const f = join(outDir, `${stem}-s${n}-b-${String(sg.toMs).padStart(5, '0')}.png`); writeFileSync(f, Buffer.from(sg.last.split(',')[1], 'base64')); files.push(basename(f)); }
  console.log(`screen ${n}: ${sg.fromMs}-${sg.toMs} ms, ${sg.frames} frames, change ${sg.diffFromPrevious ?? 'start'}${files.length ? ' -> ' + files.join(', ') : ''}`);
});
