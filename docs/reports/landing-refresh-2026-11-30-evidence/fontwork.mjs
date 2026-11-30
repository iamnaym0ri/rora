// Logo wordmark as outlines + a Pacifico subset for the page's script labels.
//   node fontwork.mjs <rora-landing dir>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
const req = createRequire('C:/rw/tmp-scripts/land/qr/package.json');
const opentype = req('opentype.js');
const wawoff2 = req('wawoff2');
const landing = process.argv[2];
const src = path.join(landing, 'public/fonts/pacifico-latin.woff2');
const ttf = Buffer.from(await wawoff2.decompress(readFileSync(src)));
const font = opentype.parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength));

// 1. "Rora" exactly as the SVG <text> drew it: x 100.5, baseline 124.5, size 61.5, letter-spacing -1.25, kerning on.
const size = 61.5, spacing = -1.25;
let x = 100.5;
const glyphs = font.stringToGlyphs('Rora');
const parts = [];
glyphs.forEach((g, i) => {
  parts.push(g.getPath(x, 124.5, size).toPathData(2));
  const kern = i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]) : 0;
  x += (g.advanceWidth + kern) * (size / font.unitsPerEm) + spacing;
});
writeFileSync('C:/rw/tmp-scripts/land/logo-path.txt', parts.join(' '));
console.log('logo path chars', parts.join(' ').length, 'end x', x.toFixed(2));

// 2. Subset: letters, digits, space, period, comma and the apostrophe (what script labels may use).
const keep = new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,’\'']);
const chosen = [font.glyphs.get(0)];
const seen = new Set([0]);
for (const ch of keep) {
  const g = font.charToGlyph(ch);
  if (g && !seen.has(g.index)) { seen.add(g.index); chosen.push(g); }
}
const subset = new opentype.Font({
  familyName: 'Pacifico', styleName: 'Regular', unitsPerEm: font.unitsPerEm,
  ascender: font.ascender, descender: font.descender, glyphs: chosen,
});
const otf = Buffer.from(subset.toArrayBuffer());
const woff2 = Buffer.from(await wawoff2.compress(otf));
const target = path.join(landing, 'public/fonts/pacifico-subset.woff2');
writeFileSync(target, woff2);
console.log('subset glyphs', chosen.length, 'woff2 bytes', woff2.length, 'was', statSync(src).size);
