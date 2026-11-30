// Inner phone card border per App Store screenshot: a thin grey ridge, voted over many scan lines.
import { createRequire } from 'node:module';
const require = createRequire('C:/rw/main-b4/backend-logic/package.json');
const sharp = require('sharp');
export async function bounds(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const lum = (x, y) => { const i = (y * W + x) * 3; return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; };
  const ridge = (a, b, c) => b >= 28 && b <= 110 && b - a >= 10 && b - c >= 10;
  const vote = (positions) => { const h = new Map(); for (const p of positions) h.set(p, (h.get(p) || 0) + 1); return [...h.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
  const rows = Array.from({ length: 60 }, (_, k) => Math.round(1000 + k * 20));
  const cols = Array.from({ length: 40 }, (_, k) => Math.round(400 + k * 13));
  const L = [], R = [], T = [], B = [];
  for (const y of rows) {
    for (let x = 110; x < 300; x++) if (ridge(lum(x - 2, y), lum(x, y), lum(x + 2, y))) { L.push(x); break; }
    for (let x = W - 110; x > W - 300; x--) if (ridge(lum(x + 2, y), lum(x, y), lum(x - 2, y))) { R.push(x); break; }
  }
  for (const x of cols) {
    for (let y = 560; y < 900; y++) if (ridge(lum(x, y - 2), lum(x, y), lum(x, y + 2))) { T.push(y); break; }
    for (let y = H - 60; y > H - 360; y--) if (ridge(lum(x, y + 2), lum(x, y), lum(x, y - 2))) { B.push(y); break; }
  }
  return { file: file.split(/[\\/]/).pop(), L: vote(L), R: vote(R), T: vote(T), B: vote(B) };
}
if (process.argv[2]) for (const f of process.argv.slice(2)) console.log(JSON.stringify(await bounds(f)));
