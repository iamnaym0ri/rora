// 2.2.19j J2 edge cases: a busy texture (the most macroblock modes), and a photo with a realistic alpha channel
// (opaque, a soft-edged rounded cut-out, as stickers and product shots have).
import { createRequire } from 'node:module';
const sharp = createRequire(process.env.RORA_BACKEND + '/package.json') /* RORA_BACKEND: the backend-logic folder */('sharp');
let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const W = 8192, H = 6144;
const busy = Buffer.alloc(W * H * 3); for (let i = 0; i < busy.length; i++) busy[i] = (rnd() * 255) | 0;
let info = await sharp(busy, { raw: { width: W, height: H, channels: 3 }, limitInputPixels: false }).webp({ quality: 75 }).toFile('files/edge-busy-8192x6144-q75.webp');
console.log(JSON.stringify({ name: 'edge-busy-8192x6144-q75.webp', bytes: info.size }));
const photo = await sharp('files/lossy-photo-8192x6144-q75.webp', { limitInputPixels: false }).removeAlpha().raw().toBuffer();
const rgba = Buffer.alloc(W * H * 4); const r = 900, x0 = 400, y0 = 300, x1 = W - 400, y1 = H - 300;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; rgba[i * 4] = photo[i * 3]; rgba[i * 4 + 1] = photo[i * 3 + 1]; rgba[i * 4 + 2] = photo[i * 3 + 2];
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r)); const d = Math.hypot(dx, dy) - r;
  rgba[i * 4 + 3] = d <= -2 ? 255 : d >= 2 ? 0 : Math.round(255 * (2 - d) / 4);
}
info = await sharp(rgba, { raw: { width: W, height: H, channels: 4 }, limitInputPixels: false }).webp({ quality: 80 }).toFile('files/alpha-simple-8192x6144-q80.webp');
console.log(JSON.stringify({ name: 'alpha-simple-8192x6144-q80.webp', bytes: info.size }));
