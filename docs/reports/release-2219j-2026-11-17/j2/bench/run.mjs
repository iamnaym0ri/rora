// 2.2.19h H1: run the API's disposable decoder (shared/imageUploadWorker.mjs) on each file exactly as uploadBytes.js
// spawns it (--max-old-space-size=128, argv format + profile, bytes on stdin, PATH/LANG only, 12 s hard kill), and
// record wall time, peak resident memory (VmHWM from /proc, polled every 5 ms), exit code and output size.
//   node run.mjs <workerDir> <repeats> <file>...      (format from the extension; profile legacy)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [dir, repeats, ...files] = process.argv.slice(2);
const worker = path.join(dir, 'imageUploadWorker.mjs');
const fmt = (f) => ({ '.gif': 'gif', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp' })[path.extname(f)];
const kb = (s) => { const m = /(\d+) kB/.exec(s || ''); return m ? Number(m[1]) : 0; };
function once(file) {
  const bytes = fs.readFileSync(file);
  return new Promise((resolve) => {
    const t0 = process.hrtime.bigint();
    const child = spawn(process.execPath, ['--max-old-space-size=128', worker, fmt(file), process.env.PROFILE || 'legacy', process.env.MODE || 'same'], { stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: process.env.PATH, LANG: 'C.UTF-8' } });
    let out = 0, hwm = 0, killed = false;
    const poll = setInterval(() => { try { const s = fs.readFileSync(`/proc/${child.pid}/status`, 'utf8'); hwm = Math.max(hwm, kb(/VmHWM:\s+\d+ kB/.exec(s)?.[0])); } catch {} }, 5);
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, Number(process.env.KILL_MS || 12000));
    let head = null; child.stdout.on('data', (c) => { if (!head) head = c.subarray(0, 12); out += c.length; });
    child.on('close', (code) => { clearInterval(poll); clearTimeout(timer);
      resolve({ ms: Number(process.hrtime.bigint() - t0) / 1e6, peakMiB: Math.round(hwm / 1024), code, killed, outBytes: out, outFormat: !head ? null : head.toString('ascii', 0, 4) === 'RIFF' ? 'webp' : head.toString('ascii', 0, 3) === 'GIF' ? 'gif' : head[0] === 0xff ? 'jpeg' : head[1] === 0x50 ? 'png' : '?' }); });
    child.stdin.on('error', () => {}); child.stdin.end(bytes);
  });
}
for (const file of files) {
  const runs = [];
  for (let i = 0; i < Number(repeats); i++) runs.push(await once(file));
  const ms = runs.map((r) => r.ms).sort((a, b) => a - b);
  console.log(JSON.stringify({ file: path.basename(file), profile: process.env.PROFILE || 'legacy', inBytes: fs.statSync(file).size, ok: runs.every((r) => r.code === 0 && !r.killed),
    medianMs: Math.round(ms[Math.floor(ms.length / 2)]), maxMs: Math.round(ms.at(-1)), peakMiB: Math.max(...runs.map((r) => r.peakMiB)),
    outBytes: runs[0].outBytes, outFormat: runs[0].outFormat, mode: process.env.MODE || 'same', codes: runs.map((r) => r.code + (r.killed ? 'K' : '')).join('') }));
}
