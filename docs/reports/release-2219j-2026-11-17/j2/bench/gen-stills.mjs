// 2.2.19j J2 test stills: lossy photos (as phones and browsers save WebP) and lossless images (graphics, screenshots,
// and the hardest case, a photo saved lossless), sized to fit the 12 MB upload limit.
import { createRequire } from 'node:module';
const sharp = createRequire(process.env.RORA_BACKEND + '/package.json') /* RORA_BACKEND: the backend-logic folder */('sharp');
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const G = 257, grid = new Float32Array(G * G); for (let i = 0; i < grid.length; i++) grid[i] = rnd();
const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const a = grid[((yi & 255) * G) + (xi & 255)], b = grid[((yi & 255) * G) + ((xi + 1) & 255)], c = grid[(((yi + 1) & 255) * G) + (xi & 255)], d = grid[(((yi + 1) & 255) * G) + ((xi + 1) & 255)]; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
function img(kind, w, h) {
  if (kind === 'photoAlpha') { // the photo, with a soft vignette and a hard-edged cut-out in its alpha channel
    const b = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; const v = vn(x / 23, y / 23) * 0.5 + vn(x / 11, y / 11) * 0.3 + vn(x / 5, y / 5) * 0.2; const n = (rnd() - 0.5) * 16;
      b[i] = Math.max(0, Math.min(255, 255 * v + n)); b[i + 1] = Math.max(0, Math.min(255, 230 * v + n)); b[i + 2] = Math.max(0, Math.min(255, 200 * (1 - v) + n));
      const cut = ((x >> 10) + (y >> 10)) % 3 === 0; b[i + 3] = cut ? 0 : Math.max(0, Math.min(255, 255 * vn(x / 97, y / 97) + 40));
    }
    return sharp(b, { raw: { width: w, height: h, channels: 4 }, limitInputPixels: false });
  }
  const b = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3; let r, g, bl;
    if (kind === 'photo') { const v = vn(x / 23, y / 23) * 0.5 + vn(x / 11, y / 11) * 0.3 + vn(x / 5, y / 5) * 0.2; const n = (rnd() - 0.5) * 16; r = 255 * v + n; g = 230 * v + n; bl = 200 * (1 - v) + n; }
    else if (kind === 'poster') { const q = (v) => Math.round(v * 6) / 6; const v = vn(x / 47, y / 47) * 0.6 + vn(x / 13, y / 13) * 0.4; r = 255 * q(v); g = 255 * q(1 - v * 0.7); bl = 255 * q((v * 3) % 1); }
    else { // screenshot: flat panels, rows of "text" glyph noise, a gradient header
      const panel = ((x >> 9) + (y >> 9)) & 1; const textRow = (y % 40) < 14 && (x % 600) < 520; const glyph = textRow && ((x * 7 + y * 13) % 11 < 4);
      if (y < 300) { r = 40 + (x * 200 / w); g = 60; bl = 120; } else if (glyph) { r = g = bl = 30; } else { r = panel ? 245 : 235; g = panel ? 245 : 238; bl = panel ? 250 : 242; }
    }
    b[i] = Math.max(0, Math.min(255, r)); b[i + 1] = Math.max(0, Math.min(255, g)); b[i + 2] = Math.max(0, Math.min(255, bl));
  }
  return sharp(b, { raw: { width: w, height: h, channels: 3 }, limitInputPixels: false });
}
const only = process.argv[2];
const jobs = only === 'worst' ? [
  ['lossy-photo-8192x6144-q100.webp', () => img('photo', 8192, 6144).webp({ quality: 100 })],
  ['lossy-alpha-8192x6144-q80.webp', () => img('photoAlpha', 8192, 6144).webp({ quality: 80 })],
  ['lossless-photo-4000x4000.webp', () => img('photo', 4000, 4000).webp({ lossless: true })],
  ['lossless-photo-4900x4900.webp', () => img('photo', 4900, 4900).webp({ lossless: true })],
] : only === 'threshold' ? [
  ['lossless-poster-5000x5000.webp', () => img('poster', 5000, 5000).webp({ lossless: true })],
] : only ? [
  ['lossless-photo-2900x2900.webp', () => img('photo', 2900, 2900).webp({ lossless: true })],
  ['lossless-poster-8192x6144.webp', () => img('poster', 8192, 6144).webp({ lossless: true })],
  ['lossless-poster-4096x4096.webp', () => img('poster', 4096, 4096).webp({ lossless: true })],
] : [
  ['lossy-photo-8192x6144-q90.webp', () => img('photo', 8192, 6144).webp({ quality: 90 })],
  ['lossy-photo-8192x6144-q75.webp', () => img('photo', 8192, 6144).webp({ quality: 75 })],
  ['lossless-screen-8192x6144.webp', () => img('screen', 8192, 6144).webp({ lossless: true })],
  ['lossless-screen-4096x4096.webp', () => img('screen', 4096, 4096).webp({ lossless: true })],
  ['lossless-photo-2048x2048.webp', () => img('photo', 2048, 2048).webp({ lossless: true })],
  ['lossless-photo-1600x1200.webp', () => img('photo', 1600, 1200).webp({ lossless: true })],
];
for (const [name, make] of jobs) { const info = await make().toFile('files/' + name); console.log(JSON.stringify({ name, bytes: info.size })); }
