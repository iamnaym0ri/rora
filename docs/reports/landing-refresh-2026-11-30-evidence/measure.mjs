// Landing measurements on a served build: small text at 390, overflow, H1 vs collage at laptop widths, axe.
//   node measure.mjs <baseUrl> [outJson]
import { writeFileSync, readFileSync } from 'node:fs';
import { chromium } from 'file:///C:/rw/landing/rora-landing/node_modules/playwright/index.mjs';
const base = process.argv[2];
const out = {};
const browser = await chromium.launch();
async function page(width, height, mobile) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(base, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  return { ctx, p };
}
// 1. Text under 12 px at 390 (visible, not inside aria-hidden or role=img decorations), and body text under 16.
{
  const { ctx, p } = await page(390, 844, true);
  out.small390 = await p.evaluate(() => {
    const rows = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const t = walker.currentNode; const el = t.parentElement;
      if (!t.textContent.trim() || !el || seen.has(el)) continue;
      seen.add(el);
      if (el.closest('[aria-hidden="true"], [role="img"], dialog, noscript, .answer[aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || cs.display === 'none' || r.width === 0 || r.height === 0 || parseFloat(cs.opacity) === 0) continue;
      const fs = parseFloat(cs.fontSize);
      if (fs < 12) rows.push({ fs, cls: el.className?.baseVal ?? el.className, tag: el.tagName, chain: [el.parentElement?.className, el.parentElement?.parentElement?.className].join(' < '), text: t.textContent.trim().slice(0, 40) });
    }
    return rows;
  });
  out.overflow390 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await ctx.close();
}
// 1b. Contrast of every visible text element against its effective background colour, at 390 and 1440.
out.contrast = {};
for (const [w, h, m] of [[390, 844, true], [1440, 900, false]]) {
  const { ctx, p } = await page(w, h, m);
  out.contrast[w] = await p.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
    const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const bgOf = (el) => { const layers = []; let hasImage = false; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('radial-gradient') && !cs.backgroundImage.startsWith('linear-gradient')) hasImage = true; const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 0, g: 0, b: 0, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base); return { base, hasImage }; };
    const rows = []; const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement; if (!walker.currentNode.textContent.trim() || !el || seen.has(el)) continue; seen.add(el);
      if (el.closest('[aria-hidden="true"], [role="img"], noscript, dialog, .media, .floating-piece, button:disabled, fieldset:disabled')) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || r.width === 0 || parseFloat(cs.opacity) === 0) continue;
      const fg = parse(cs.color); if (!fg) continue;
      const { base, hasImage } = bgOf(el); if (hasImage) continue;
      const f = over(fg, base); const l1 = L(f), l2 = L(base);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const fs = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight) >= 700; const large = fs >= 24 || (bold && fs >= 18.66);
      if (ratio < (large ? 3 : 4.5)) rows.push({ ratio: +ratio.toFixed(2), fs, color: cs.color, cls: el.className?.baseVal ?? el.className, chain: [el.parentElement?.className, el.parentElement?.parentElement?.className].join(' < '), text: walker.currentNode.textContent.trim().slice(0, 30) });
    }
    return rows;
  });
  await ctx.close();
}
// 2. H1 vs collage at laptop widths.
out.collision = {};
for (const w of [1280, 1366, 1440, 1536]) {
  const { ctx, p } = await page(w, 900, false);
  out.collision[w] = await p.evaluate(() => {
    const range = document.createRange(); range.selectNodeContents(document.querySelector('h1'));
    const glyphs = [...range.getClientRects()];
    const pieces = [...document.querySelectorAll('.floating-piece')].map((el) => el.getBoundingClientRect());
    let hits = 0;
    for (const g of glyphs) for (const pc of pieces) if (g.right > pc.left && g.left < pc.right && g.bottom > pc.top && g.top < pc.bottom) hits++;
    const facts = document.querySelector('.opening-facts')?.getBoundingClientRect();
    return { hits, h1Right: Math.round(Math.max(...glyphs.map((g) => g.right))), firstPieceLeft: Math.round(Math.min(...pieces.map((pc) => pc.left))), factsBottom: Math.round(facts?.bottom || 0), overflow: document.documentElement.scrollWidth - innerWidth };
  });
  await ctx.close();
}
// 3. axe at 390 and 1440 (WCAG 2.0/2.1/2.2 A+AA).
const axeSource = readFileSync('C:/rw/main-b4/rora-frontend/node_modules/axe-core/axe.min.js', 'utf8');
out.axe = {};
for (const [w, h, m] of [[390, 844, true], [1440, 900, false]]) {
  const { ctx, p } = await page(w, h, m);
  await p.evaluate(axeSource);
  out.axe[w] = await p.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return { violations: r.violations.map((v) => ({ id: v.id, n: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')) })), incomplete: r.incomplete.length };
  });
  await ctx.close();
}
await browser.close();
const json = JSON.stringify(out, null, 1);
if (process.argv[3]) writeFileSync(process.argv[3], json);
console.log(`small390: ${out.small390.length}; overflow390: ${out.overflow390}`);
const byCls = {}; for (const r of out.small390) { const k = `${r.fs}px ${r.cls} (${r.chain})`; byCls[k] = (byCls[k] || 0) + 1; }
console.log(Object.entries(byCls).sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${n}x ${k}`).join('\n'));
for (const w of Object.keys(out.contrast)) { console.log(`contrast<min ${w}: ${out.contrast[w].length}`); for (const r of out.contrast[w].slice(0, 40)) console.log(`  ${r.ratio} ${r.fs}px ${r.color} ${r.cls} (${r.chain}) ${r.text}`); }
console.log('collision', JSON.stringify(out.collision));
console.log('axe', JSON.stringify(out.axe));
