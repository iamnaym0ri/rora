// PLATFORM-SWEEP release 2.2 smoke media: one benign generated PNG (four colour squares on a grey ground, plus a thin
// stripe that encodes a seed so the bytes, and so the sha256, are fresh). No person, no real content.
//   node make-png.mjs <out.png> <seed>
import fs from "node:fs";
import zlib from "node:zlib";
import crypto from "node:crypto";
const [out, seed = String(Date.now())] = process.argv.slice(2);
const W = 256, H = 256;
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const squares = [[230, 80, 60], [60, 150, 230], [70, 190, 90], [240, 200, 60]];
const seedBytes = crypto.createHash("sha256").update(seed).digest();
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W; x++) {
    let rgb = [200, 200, 200];
    const inSq = (x % 128 >= 16 && x % 128 < 112 && y % 128 >= 16 && y % 128 < 112);
    if (inSq) rgb = squares[(y >= 128 ? 2 : 0) + (x >= 128 ? 1 : 0)];
    if (y >= 248) { const b = seedBytes[Math.floor(x / 8) % 32]; rgb = [b, 255 - b, 128]; }
    raw.set(rgb, y * (W * 3 + 1) + 1 + x * 3);
  }
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
fs.writeFileSync(out, png);
console.log(JSON.stringify({ out, bytes: png.length, sha256: crypto.createHash("sha256").update(png).digest("hex") }));
