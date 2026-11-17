// 2.2.19j J2: re-encode options for WebP stills, single-threaded as in the decoder (time, output size).
import fs from 'node:fs'; import { createRequire } from 'node:module';
const sharp = createRequire(process.env.RORA_BACKEND + '/package.json') /* RORA_BACKEND: the backend-logic folder */('sharp'); sharp.cache(false); sharp.concurrency(1);
const lossy = { 'q92 e4': { quality: 92, alphaQuality: 100, effort: 4 }, 'q92 e2': { quality: 92, alphaQuality: 100, effort: 2 } };
const lossless = { 'lossless e3 (today)': { lossless: true, effort: 3 }, 'lossless e1': { lossless: true, effort: 1 }, 'lossless e0': { lossless: true, effort: 0 } };
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f); const isLossy = f.includes('lossy') || f.includes('-q50'); const m = await sharp(b, { limitInputPixels: false }).metadata();
  const row = { file: f.split('/').pop(), mpx: +(m.width * m.height / 1e6).toFixed(1), inKB: Math.round(b.length / 1024), out: {} };
  for (const [name, opts] of Object.entries(isLossy ? lossy : lossless)) {
    const t0 = performance.now();
    const out = await sharp(b, { limitInputPixels: false }).autoOrient().withIccProfile('srgb').timeout({ seconds: 60 }).webp(opts).toBuffer();
    row.out[name] = { ms: Math.round(performance.now() - t0), kb: Math.round(out.length / 1024) };
  }
  console.log(JSON.stringify(row));
}
