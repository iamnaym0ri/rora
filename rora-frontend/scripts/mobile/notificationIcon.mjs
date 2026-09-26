/**
 * SUPERSEDED by `brandAssets.mjs`. Do not run this to regenerate `ic_stat_rora`.
 *
 * This derived the notification silhouette from `mipmap-<density>/ic_launcher_foreground.png`
 * on the reasoning below, and the reasoning was sound — but that file was the
 * stock Capacitor launcher artwork, so what it actually produced, and what
 * shipped, was a silhouette of the Capacitor logo tinted Rora rose. It looked
 * finished in every way a file listing can show.
 *
 * Its two stated premises, "there is no vector of the Rora mark in this repo
 * and no image library in the toolchain", were both true when it was written.
 * Neither is now: `public/favi1.png` is the mark, and sharp is installed in the
 * backend workspace. `brandAssets.mjs` generates every native asset — launcher,
 * adaptive, monochrome, notification, splash, iOS — from that one source.
 *
 * Kept because the explanation of why a notification icon must be a silhouette,
 * and of how Android treats the alpha channel, is worth having.
 *
 * ───────────────────────────────────────────────────────────────────────────
 *
 * Generate the Android status-bar notification icon from the existing launcher
 * artwork.
 *
 * ─── WHY THIS SCRIPT EXISTS AT ALL ─────────────────────────────────────────
 *
 * Android does not render a notification icon in colour. Since API 21 it takes
 * the icon's ALPHA CHANNEL ONLY and paints it with the accent colour, so a
 * full-colour launcher icon shipped as a notification icon shows up as a solid
 * white blob. The icon has to be a silhouette of the MARK.
 *
 * There is no vector of the Rora mark in this repo and no image library in the
 * toolchain, and inventing a logo would be worse than either. So this derives
 * the silhouette from the real asset: the launcher foreground PNG in each
 * mipmap density.
 *
 * ─── WHY NOT SIMPLY REUSE THAT ALPHA ───────────────────────────────────────
 *
 * Because it is the wrong shape. The launcher foreground is a white PLATE
 * with the mark drawn on it in colour: its alpha is a rounded rectangle, 46%
 * of the canvas, and reusing it produces exactly the white blob described
 * above. The recognisable shape is the ink ON the plate, so the silhouette is
 * taken from how far each opaque pixel sits from white — by luminance and by
 * saturation, so a dark stroke and a saturated rose stroke both register.
 *
 * The result is then cropped to the ink's own bounding box rather than to the
 * adaptive icon's 72dp safe zone, because the mark does not fill the plate and
 * a safe-zone crop would leave it swimming in empty space at 24dp.
 *
 * Every run prints an ASCII preview of what it produced. A notification icon
 * that has degenerated into a blob or a smear is obvious there and invisible
 * in a file listing, and nobody on this phase can look at a real status bar.
 *
 *   node scripts/mobile/notificationIcon.mjs
 *   node scripts/mobile/notificationIcon.mjs --check   # verify, write nothing
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const RES = resolve(here, "../../android/app/src/main/res");

// Android's notification icon is 24dp.
// Ink is measured as distance from white, so an opaque white plate reads as
// nothing and a coloured or dark stroke reads as solid.
const INK_THRESHOLD = 40;
// A little air around the mark, as a fraction of its bounding box.
const MARGIN = 0.10;
const DENSITIES = [
  { name: "mdpi", size: 24 },
  { name: "hdpi", size: 36 },
  { name: "xhdpi", size: 48 },
  { name: "xxhdpi", size: 72 },
  { name: "xxxhdpi", size: 96 },
];

// ─── A minimal PNG reader and writer ─────────────────────────────────
// Only what this needs: 8-bit RGBA, non-interlaced, which is what the
// launcher foregrounds are. Anything else is refused loudly rather than
// silently mis-decoded.

function crc32(buffer) {
  let crc = ~0;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function readPng(path) {
  const file = readFileSync(path);
  if (file.readUInt32BE(0) !== 0x89504E47) throw new Error(`${path}: not a PNG`);

  let offset = 8;
  let header = null;
  const data = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString("ascii", offset + 4, offset + 8);
    const body = file.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      header = {
        width: body.readUInt32BE(0), height: body.readUInt32BE(4),
        depth: body[8], colorType: body[9], interlace: body[12],
      };
    } else if (type === "IDAT") data.push(body);
    else if (type === "IEND") break;
    offset += 12 + length;
  }
  if (!header) throw new Error(`${path}: no IHDR`);
  if (header.depth !== 8 || header.colorType !== 6 || header.interlace !== 0) {
    throw new Error(`${path}: expected 8-bit non-interlaced RGBA, got depth ${header.depth} colour type ${header.colorType}`);
  }

  const raw = inflateSync(Buffer.concat(data));
  const { width, height } = header;
  const bpp = 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(height * stride);

  // Undo the five PNG scanline filters.
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const up = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = up ? up[x] : 0;
      const c = up && x >= bpp ? up[x - bpp] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        value += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      } else if (filter !== 0) throw new Error(`${path}: unknown filter ${filter}`);
      out[x] = value & 0xFF;
    }
  }
  return { width, height, pixels };
}

function writePng(path, width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, "ascii");
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
  return png;
}

/**
 * How much ink is at this pixel: 0 for transparent or white, 255 for a fully
 * saturated or fully dark stroke.
 */
function inkAt(pixels, index) {
  const alpha = pixels[index + 3];
  if (alpha < 128) return 0;
  const r = pixels[index]; const g = pixels[index + 1]; const b = pixels[index + 2];
  const luminance = r * 0.299 + g * 0.587 + b * 0.114;
  const saturation = Math.max(r, g, b) - Math.min(r, g, b);
  // Either being dark or being colourful counts, so this works whether the
  // mark is drawn in near-black or in the brand's rose.
  return Math.min(255, Math.round((255 - luminance) * 1.4 + saturation * 1.4));
}

/** The smallest square containing every inked pixel, plus a margin. */
function inkBounds(source) {
  let minX = source.width; let minY = source.height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (inkAt(source.pixels, (y * source.width + x) * 4) < INK_THRESHOLD) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) throw new Error("no ink found in the launcher foreground; the artwork may have changed shape");

  // Square it around the mark's centre so the glyph is not stretched.
  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;
  const half = (Math.max(maxX - minX, maxY - minY) / 2) * (1 + MARGIN);
  return {
    x0: Math.max(0, Math.round(centreX - half)),
    y0: Math.max(0, Math.round(centreY - half)),
    side: Math.min(
      Math.round(half * 2),
      Math.min(source.width, source.height),
    ),
  };
}

/**
 * Crop to the mark, then area-average down to `size`.
 *
 * Area averaging rather than nearest neighbour: a mark reduced to 24px by
 * dropping pixels loses thin strokes entirely, and the result is a smear that
 * nobody recognises in a status bar.
 *
 * Every output pixel is white with the averaged ink as its alpha, which is
 * exactly what the platform draws.
 */
function silhouette(source, size) {
  const { x0, y0, side } = inkBounds(source);
  const out = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sx0 = x0 + Math.floor((x * side) / size);
      const sx1 = x0 + Math.max(Math.floor(((x + 1) * side) / size), Math.floor((x * side) / size) + 1);
      const sy0 = y0 + Math.floor((y * side) / size);
      const sy1 = y0 + Math.max(Math.floor(((y + 1) * side) / size), Math.floor((y * side) / size) + 1);

      let total = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1 && sy < source.height; sy += 1) {
        for (let sx = sx0; sx < sx1 && sx < source.width; sx += 1) {
          total += inkAt(source.pixels, (sy * source.width + sx) * 4);
          count += 1;
        }
      }
      const index = (y * size + x) * 4;
      out[index] = 255; out[index + 1] = 255; out[index + 2] = 255;
      out[index + 3] = count ? Math.round(total / count) : 0;
    }
  }
  return out;
}

/** What it actually looks like. See the header for why this is printed. */
function preview(pixels, size) {
  const lines = [];
  for (let y = 0; y < size; y += 1) {
    let row = "";
    for (let x = 0; x < size; x += 1) {
      const alpha = pixels[(y * size + x) * 4 + 3];
      row += alpha > 200 ? "#" : alpha > 110 ? "+" : alpha > 40 ? "." : " ";
    }
    lines.push(row);
  }
  return lines.join("\n");
}

const check = process.argv.includes("--check");
const results = [];
let drift = false;

for (const density of DENSITIES) {
  const from = resolve(RES, `mipmap-${density.name}/ic_launcher_foreground.png`);
  if (!existsSync(from)) { console.error(`missing source: ${from}`); process.exitCode = 1; continue; }

  const source = readPng(from);
  const pixels = silhouette(source, density.size);
  const to = resolve(RES, `drawable-${density.name}/ic_stat_rora.png`);

  if (check) {
    if (!existsSync(to)) { drift = true; results.push(`${density.name}: MISSING`); continue; }
    const current = readFileSync(to);
    const expected = writePngToBuffer(density.size, pixels);
    const same = current.equals(expected);
    if (!same) drift = true;
    results.push(`${density.name}: ${same ? "current" : "STALE"}`);
  } else {
    const png = writePng(to, density.size, density.size, pixels);
    const opaque = countOpaque(pixels);
    // A mark that covers almost none or almost all of its box is not a mark.
    if (opaque < 5 || opaque > 85) {
      console.error(`${density.name}: ${opaque}% coverage does not look like a glyph — check the launcher artwork`);
      process.exitCode = 1;
    }
    results.push(`${density.name}: ${density.size}x${density.size}, ${png.length} bytes, ${opaque}% inked, sha256 ${createHash("sha256").update(png).digest("hex").slice(0, 16)}`);
    if (density.name === "xhdpi") results.push(preview(pixels, density.size));
  }
}

function countOpaque(pixels) {
  let inked = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 8) inked += 1;
  return Math.round((inked / (pixels.length / 4)) * 100);
}

function writePngToBuffer(size, pixels) {
  const temp = resolve(RES, ".ic_stat_check.png");
  const png = writePng(temp, size, size, pixels);
  try { require("node:fs").unlinkSync(temp); } catch { /* best effort */ }
  return png;
}

for (const line of results) console.log(line);
if (check && drift) {
  console.error("Notification icons are out of step with the launcher artwork. Re-run without --check.");
  process.exitCode = 1;
}
