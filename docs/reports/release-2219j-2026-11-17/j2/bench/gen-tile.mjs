// 2.2.19j J2 adversarial lossless content: a noise tile repeated over 8192 x 6144 (tiny file, long match chains).
import { createRequire } from 'node:module';
const sharp = createRequire(process.env.RORA_BACKEND + '/package.json') /* RORA_BACKEND: the backend-logic folder */('sharp');
let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const W = 8192, H = 6144;
for (const T of [16, 64, 512]) {
  const tile = Buffer.alloc(T * T * 3); for (let i = 0; i < tile.length; i++) tile[i] = (rnd() * 255) | 0;
  const b = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((y % T) * T + (x % T)) * 3, d = (y * W + x) * 3; b[d] = tile[s]; b[d + 1] = tile[s + 1]; b[d + 2] = tile[s + 2]; }
  const name = `lossless-tile${T}-8192x6144.webp`;
  const info = await sharp(b, { raw: { width: W, height: H, channels: 3 }, limitInputPixels: false }).webp({ lossless: true, effort: 0 }).toFile('files/' + name);
  console.log(JSON.stringify({ name, bytes: info.size }));
}
