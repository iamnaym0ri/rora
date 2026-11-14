#!/usr/bin/env node
/**
 * Generate the per-aesthetic theme map for the tracker UI.
 *
 *   node scripts/buildAestheticThemes.mjs
 *
 * The tracker tints its banner tag, card and overlay to whatever aesthetic it is
 * showing. That was driven by SEVEN regex buckets matched against the label text
 * (soft|coquette, goth|dark, grunge|street, dream|ethereal, cottage|vintage,
 * cyber|tech, default). Measured against the 100-aesthetic vocabulary, 68 of them
 * fell through to the generic white default — including `scene`, now the single
 * largest aesthetic and the core identity of most active users.
 *
 * This emits one explicit entry per aesthetic instead.
 *
 * ─── Where each field comes from ───────────────────────────────────────────
 *
 * ACCENT is DERIVED, not invented: each bundle's third positive is its palette
 * dimension, written to name real colours ("oxblood, char grey, brass"). The
 * first distinctive colour word in that prompt becomes the accent. Generic
 * lightness words (light/soft/warm/pale/deep) are skipped — they modify a colour
 * rather than being one — so `goth`'s "head-to-toe black with oxblood and
 * deep-purple accents" yields oxblood, not black, which is the colour that
 * actually distinguishes it.
 *
 * FONT and EMOJI are authored per family below. A typeface is a judgement about
 * how an aesthetic reads, and no amount of palette parsing produces it.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MOTIF_DEFAULTS, MOTIF_FONTS, PALETTE_RESEARCH } from "./aestheticPaletteResearch.mjs";

// 2.2.19: resolved from this script, so it runs from any checkout (it held the dev server's absolute paths).
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const BUNDLES = `${REPO}aestheticBuilder/canonical_bundles_101.py`;
const OUT = `${REPO}rora-frontend/src/verses/aestheticThemeMap.js`;

// Colour vocabulary. Ordered longest-first at match time so "deep purple" wins
// over "purple" and "oxblood" is never shadowed by "blood".
const COLORS = {
  oxblood:"#6d1f2b", burgundy:"#6f2233", crimson:"#a41f2e", scarlet:"#c0341f", vermilion:"#c9482a",
  maroon:"#5f2027", wine:"#66232f", cherry:"#a51f38", ruby:"#8f1d3a", blood:"#7a1c22",
  terracotta:"#c06a4a", rust:"#a4552c", copper:"#a96c3f", bronze:"#8c6239", amber:"#c98a2b",
  ochre:"#b8862f", mustard:"#c8a02a", gold:"#c9a227", brass:"#b08d3f", butter:"#e8cf8a",
  cream:"#e9e0cc", ivory:"#eee7d6", bone:"#ded6c4", sand:"#d8c9a8", tan:"#c2a476", fawn:"#c4a484",
  khaki:"#b3a271", olive:"#6b6b3a", moss:"#63704a", sage:"#9aab8e", emerald:"#1f7a4d",
  forest:"#2c4a34", verdigris:"#4c8577", teal:"#2c7a75", mint:"#a8dcc4", jade:"#3f8f6a",
  navy:"#22304d", indigo:"#3b3a72", cobalt:"#2a4fa8", azure:"#3d7fc1", cyan:"#37b3c9",
  turquoise:"#3fb3a6", periwinkle:"#8f9ee0", lavender:"#a996cf", lilac:"#bda3d4",
  violet:"#7d4fa8", purple:"#6f4192", plum:"#65324f", mauve:"#a17d92", magenta:"#b82f7a",
  fuchsia:"#c62f89", pink:"#dd7fa6", blush:"#e2b3b8", rose:"#c9738a", coral:"#dd7a63",
  peach:"#e8b394", apricot:"#dfa072", salmon:"#dd8b78", charcoal:"#3a3d42", slate:"#5a646f",
  graphite:"#44484e", pewter:"#8b8f94", grey:"#8b8f96", gray:"#8b8f96", silver:"#bcc2c8",
  chrome:"#c3ccd4", platinum:"#ccd3d8", black:"#22242a", white:"#f2f3f5", stone:"#a49e93",
  concrete:"#9b9d9c", sepia:"#8a6a45", umber:"#6b4f37", chestnut:"#77452d", chocolate:"#5c3a2a",
  mahogany:"#6b3226", cognac:"#9c5a2e", honey:"#d8a44a", lemon:"#dfc94a", chartreuse:"#a8c93a",
  lime:"#8fc73e", neon:"#39e0c8", holographic:"#b9d7e8", iridescent:"#a9d6d0", pearl:"#e6e2dc",
  opal:"#cfd9de", brown:"#7a5c44", red:"#b4342f", green:"#4a7c52", blue:"#3f6fa8",
  yellow:"#d4b13c", orange:"#cf7b33",
};
const SKIP = /^(light|soft|warm|cool|pale|deep|dark|bright|muted|faded|high|low|rich|hard|harsh|gentle|dusty|washed|dim)$/;

// Font families, authored. Each is a stack with a real fallback.
const F = {
  script:  '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive',
  blackletter: '"UnifrakturCook", "Cinzel Decorative", "Georgia", serif',
  decoserif: '"Cinzel Decorative", "Playfair Display", Georgia, serif',
  didone:  '"Playfair Display", "Didot", "Bodoni MT", Georgia, serif',
  oldstyle:'"Cambria", "Palatino Linotype", "Book Antiqua", Georgia, serif',
  bookish: '"Palatino Linotype", "Book Antiqua", "Georgia", serif',
  slab:    '"Rockwell", "Courier New", Georgia, serif',
  grotesk: '"Trebuchet MS", "Franklin Gothic Medium", "Segoe UI", sans-serif',
  geometric:'"Century Gothic", "Futura", "Avant Garde", "Segoe UI", sans-serif',
  mono:    '"Consolas", "Lucida Console", "Courier New", monospace',
  stencil: '"Impact", "Haettenschweiler", "Franklin Gothic Bold", sans-serif',
  humanist:'"Segoe UI", "Optima", "Candara", sans-serif',
};

// family -> [font, emoji, aesthetics]. Anything unlisted takes the fallback.
const FAMILIES = [
  ["script", "🎀", ["coquette","balletcore","softgirl","angelcore","fairycore","rose_baroque","daisy_picnic","prairie_reverie","cream_formalism","butter_bedroom","library_pale"]],
  ["blackletter", "🖤", ["goth","goth_colonial","horned_metal","fallen_angel_rock","southern_gothic","brick_gothic","dead_doll"]],
  ["decoserif", "👑", ["royalcore","burgundy_rococo","gilt_damask","gold_leaf","tarnished_gilt","grandmillennial","emerald_ceremony","crystal_night","rust_damask","rust_baroque"]],
  ["didone", "🥂", ["old_money","cognac_classical","polished_contrast","mob_wife","leopard_sour","clean_girl","cream_neutral"]],
  ["oldstyle", "🍂", ["cottagecore","witchcore","whimsigoth","goblincore","forest_fawn","boho","museum_attic","brick_loft","coastal","vintage_retro","stone_drama"]],
  ["bookish", "📖", ["dark_academia","light_academia","schoolgirl_lit","library_spiral","ink_study","art_studio","cabinet_curiosities","steampunk","film_cameras"]],
  ["slab", "🏍️", ["cafe_racer","street_amp","urban_decay","ruin_bright","rust_hour","punk","grunge","fishnet_grunge"]],
  ["stencil", "🔥", ["mall_goth","emo","alt","pastel_goth","streetwear","indie_sleaze","pavement_blonde"]],
  ["mono", "⚡", ["cybercore","cyber_denim","neon_grid","holochrome","vaporwave","y2k","signal_loss","neon_retrofuture","weirdcore","dreamcore"]],
  ["geometric", "◼️", ["minimalist","avant_basics","parametric_pale","concrete_reverie","copper_minimal","pop_minimalist","normcore","stairwell_dream"]],
  ["humanist", "🌿", ["ethereal","lavender_noir","dark_romance","preppy","tenniscore","indie","barbiecore","sharp_candy","kidcore","neon_ringmaster","pierrot","scene","brick_loft"]],
];
const EMOJI = {
  scene:"💚", emo:"🖤", goth:"🦇", punk:"🧷", grunge:"🎸", y2k:"💿", vaporwave:"🌴",
  cybercore:"🤖", barbiecore:"💗", kidcore:"🖍️", coquette:"🎀", balletcore:"🩰",
  cottagecore:"🍄", goblincore:"🐸", fairycore:"🧚", witchcore:"🔮", angelcore:"🕊️",
  dark_academia:"🕯️", light_academia:"📜", old_money:"🐎", preppy:"⛵", tenniscore:"🎾",
  streetwear:"👟", minimalist:"⬜", boho:"🪶", clean_girl:"🥛", mob_wife:"🐆",
  royalcore:"👑", steampunk:"⚙️", weirdcore:"🌀", dreamcore:"☁️", pierrot:"🃏",
  cafe_racer:"🏍️", horned_metal:"🤘", pastel_goth:"🍬", indie:"📷", film_cameras:"📸",
  neon_grid:"🕹️", holochrome:"🪩", southern_gothic:"🕸️", prairie_reverie:"🌾",
  daisy_picnic:"🌼", forest_fawn:"🦌", urban_decay:"🧱", stone_drama:"🗿", art_studio:"🎨",
  sharp_candy:"🍭", leopard_sour:"🐅", crystal_night:"💎", gold_leaf:"✨", ink_study:"🖋️",
};


// ── Accent choices for the ui.accent setting ────────────────────────────────
//
// The declaration shipped five hardcoded options — pink / goth-black /
// y2k-chrome / neon-green / pastel-lilac — with hexes written against the old
// six-aesthetic vocabulary. `y2k-chrome` was #c0c0c0, a 2023 guess, while the
// rebuilt `y2k` bundle's own palette resolves to something quite different.
//
// The choices below are one per FAMILY rather than one per aesthetic: a
// hundred-item colour select is unusable, and the families are exactly the
// grouping the fonts already use. Each family's colour is the median-luminance
// accent of its members, so it represents the group instead of whichever
// aesthetic happens to sort first.
//
// The five legacy values are preserved as aliases. Stored settings reference
// them, and silently dropping an option would leave those users on a value the
// validator now rejects.
const LEGACY_ALIASES = {
  "pink": "script", "goth-black": "blackletter", "y2k-chrome": "mono",
  "neon-green": "humanist", "pastel-lilac": "script",
};
const FAMILY_LABEL = {
  script: "Soft", blackletter: "Gothic", decoserif: "Ornate", didone: "Refined",
  oldstyle: "Earthy", bookish: "Scholarly", slab: "Worn", grotesk: "Plain",
  stencil: "Loud", mono: "Digital", geometric: "Minimal", humanist: "Vivid",
};

function accentChoices(rows) {
  const byFam = new Map();
  for (const r of rows) {
    if (!byFam.has(r.family)) byFam.set(r.family, []);
    byFam.get(r.family).push(r.accent);
  }
  // Pick by HUE, not brightness. A median-luminance pick returns whichever member
  // happens to sit mid-brightness, which gave "Soft" a sage green and "Ornate" a
  // blue. The representative colour is the one nearest the family's circular mean
  // hue, weighted so near-neutrals (which have no meaningful hue) cannot steer it.
  const hsl = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    const l = (mx + mn) / 2;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    return { h, s: sat, l };
  };
  const out = [];
  for (const [fam, list] of [...byFam].sort()) {
    const uniq = [...new Set(list)];
    const parsed = uniq.map((hex) => ({ hex, ...hsl(hex) }));
    // Circular mean of hue, each member weighted by its own saturation.
    let x = 0, y = 0;
    for (const p of parsed) { const rad = (p.h * Math.PI) / 180; x += Math.cos(rad) * p.s; y += Math.sin(rad) * p.s; }
    let meanHue = (Math.atan2(y, x) * 180) / Math.PI; if (meanHue < 0) meanHue += 360;
    const dist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
    // Nearest to the mean hue, tie-broken toward the more saturated colour so the
    // family reads as itself rather than as a wash.
    // A family that is genuinely neutral (minimalist, parametric_pale, concrete_
    // reverie...) has no meaningful hue, and picking its most saturated member
    // returns a lone blue that misrepresents the whole group. When most members
    // are near-neutral, take the median neutral instead.
    // 0.25, not 0.12: a pale blue-grey like #c3ccd4 reports saturation 0.17 while
    // reading as a neutral to the eye. At the lower bar a family of cool greys
    // counted as chromatic and elected a vivid blue to represent "Minimal".
    const chromatic = parsed.filter((p) => p.s > 0.25);
    const pick = chromatic.length > parsed.length / 2
      ? chromatic.sort((a, b) => dist(a.h, meanHue) - dist(b.h, meanHue) || a.s - b.s)[0]
      : [...parsed].sort((a, b) => a.l - b.l)[Math.floor(parsed.length / 2)];
    out.push({ value: fam, label: FAMILY_LABEL[fam] || fam, hex: pick.hex, count: list.length });
  }
  return out;
}

const py = fs.readFileSync(BUNDLES, "utf8");
const bundles = [];
for (const m of py.matchAll(/"seed_key":\s*"([a-z0-9_]+)",\s*"title":\s*"([^"]*)",\s*"positive":\s*\[([\s\S]*?)\]/g)) {
  const pos = [...m[3].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]);
  bundles.push({ key: m[1], title: m[2], palette: pos[2] || "" });
}
const famOf = {}, fontOf = {}, emojiOf = {};
for (const [font, emoji, keys] of FAMILIES) for (const k of keys) { famOf[k] = font; fontOf[k] = F[font]; emojiOf[k] = emoji; }

const NAMES = Object.keys(COLORS).sort((a, b) => b.length - a.length);
function accentFor(palette) {
  const txt = String(palette).toLowerCase();
  const hits = [];
  for (const n of NAMES) {
    const i = txt.indexOf(n);
    if (i >= 0 && !SKIP.test(n)) hits.push([i, n]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  // Prefer a chromatic colour over black/white/grey, which almost every palette
  // mentions and which carry no identity on their own.
  const NEUTRAL = /^(black|white|grey|gray|ivory|bone|cream|silver|charcoal|stone|concrete|pearl)$/;
  const chromatic = hits.find(([, n]) => !NEUTRAL.test(n));
  return COLORS[(chromatic || hits[0] || [0, null])[1]] || null;
}

/**
 * Keep an accent legible.
 *
 * A derived colour can land unusable at either end: `minimalist`'s palette is
 * "stark white, matte black, warm concrete grey" and honestly resolves to
 * #f2f3f5, which vanishes against a light surface and reads as "no theme" on a
 * dark one. Relative luminance is clamped into a mid band so every accent stays
 * visible on both, while keeping its hue — a white-palette aesthetic still reads
 * as a cool near-neutral, just one you can actually see.
 */
function legible(hex) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lin = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const MIN = 0.09, MAX = 0.62;
  if (L >= MIN && L <= MAX) return hex;
  const target = L < MIN ? MIN : MAX;
  // sRGB luminance is not linear in channel values, so one scaling pass
  // overshoots or undershoots. Iterate the correction until it lands inside the
  // band. All three channels always move by the same factor, so hue and the
  // relative channel balance survive; only brightness changes.
  const lumOf = (rr, gg, bb) => 0.2126 * lin(rr) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
  for (let i = 0; i < 24; i++) {
    const cur = lumOf(r, g, b);
    if (cur >= MIN && cur <= MAX) break;
    const k = cur < target ? 1.06 : 0.94;
    const step = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
    // A pure black cannot be brightened by scaling; nudge it off zero first.
    if (cur < target && r + g + b === 0) { r = g = b = 12; continue; }
    [r, g, b] = [step(r), step(g), step(b)];
  }
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}

// ── 2.2.19 (owner item 4): researched colours, lifted to read on Rora's pure black ─────────────────────────────────
// The signature colour (`glow`) can be dark — trad goth's oxblood, dark academia's brown — and is used where it is a
// light source (the core card's glow and art). `accent` is the same hue lifted in OKLab lightness until it reads on
// #000 at WCAG 4.5:1, for text, rings, fills and notification tints. Chroma is eased only as far as sRGB needs.
const srgbToLinear = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const linearToSrgb = (x) => {
  const v = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, v)) * 255);
};
const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (rgb) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
const relLum = ([r, g, b]) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
const contrastOnBlack = (rgb) => (relLum(rgb) + 0.05) / 0.05;
function toOklab([r, g, b]) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
  return { rgb: lin.map(linearToSrgb), inGamut: lin.every((x) => x >= -1e-4 && x <= 1 + 1e-4) };
}
function readableOnBlack(hex, minContrast = 4.5) {
  const rgb = hexToRgb(hex);
  if (contrastOnBlack(rgb) >= minContrast) return hex;
  const [L0, a0, b0] = toOklab(rgb);
  const C0 = Math.hypot(a0, b0), h = Math.atan2(b0, a0);
  for (let L = L0; L <= 1.0001; L += 0.004) {
    for (let k = 1; k >= -0.0001; k -= 0.04) {
      const C = Math.max(0, C0 * k);
      const { rgb: next, inGamut } = fromOklab([L, C * Math.cos(h), C * Math.sin(h)]);
      if (!inGamut) continue;
      if (contrastOnBlack(next) >= minContrast) return rgbToHex(next);
      break;
    }
  }
  return hex;
}
const prettyTitle = (title) => {
  const raw = String(title || "").trim();
  if (raw !== raw.toLowerCase()) return raw;
  return raw.split(/\s+/).map((w) => (w === "y2k" ? "Y2K" : w === "mcbling" ? "McBling" : w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
};

const rows = bundles.map((b) => {
  const research = PALETTE_RESEARCH[b.key] || null;
  const legacyAccent = legible(accentFor(b.palette) || "#9cb5d8");
  const glow = research?.base || legacyAccent;
  const motif = research?.motif || "minimal";
  return {
    key: b.key,
    title: b.title,
    displayTitle: prettyTitle(b.title),
    accent: readableOnBlack(glow),
    glow,
    gradient: Array.isArray(research?.gradient) && research.gradient.length > 1 ? research.gradient : null,
    // A gradient may colour the headline itself only when every stop reads on black; goth's dark gradient is a glow.
    textGradient: Array.isArray(research?.gradient) && research.gradient.length > 1
      && research.gradient.every((hex) => contrastOnBlack(hexToRgb(hex)) >= 4.5),
    motif,
    stickers: (research?.stickers || MOTIF_DEFAULTS[motif] || ["sparkle"]).slice(0, 5),
    cardFont: MOTIF_FONTS[motif] || MOTIF_FONTS.minimal,
    legacyAccent,
    font: fontOf[b.key] || F.grotesk,
    family: famOf[b.key] || "grotesk",
    emoji: EMOJI[b.key] || emojiOf[b.key] || "✦",
    derived: !!accentFor(b.palette),
    researched: !!research,
    why: research?.why || "",
  };
});

const missingFamily = rows.filter((r) => !famOf[r.key]).map((r) => r.key);
const missingResearch = rows.filter((r) => !r.researched).map((r) => r.key);
const unknownResearch = Object.keys(PALETTE_RESEARCH).filter((k) => !rows.some((r) => r.key === k));

const L = [];
L.push("// GENERATED by backend-logic/scripts/buildAestheticThemes.mjs — do not hand-edit.");
L.push("//");
L.push("// One explicit theme per canonical aesthetic. Release 2.2.19 (owner item 4): the colours are researched per");
L.push("// aesthetic (backend-logic/scripts/aestheticPaletteResearch.mjs) instead of parsed from the first colour word of");
L.push("// each palette prompt, which had turned scene's \"neon pink, lime and electric blue\" into teal.");
L.push("//   accent    readable on pure black (WCAG 4.5:1): text, rings, fills, notification tints");
L.push("//   glow      the signature colour itself (may be dark): the core card's glow and art");
L.push("//   gradient  only for aesthetics that are several colours at once; null otherwise");
L.push("//   motif / stickers / cardFont   the core aesthetic card's decoration (verses/aestheticPhone/TrackerCoreCard.jsx)");
L.push("");
L.push("export const AESTHETIC_THEMES = {");
for (const r of [...rows].sort((a, b) => a.key.localeCompare(b.key))) {
  L.push(`  ${r.key}: { title: ${JSON.stringify(r.displayTitle)}, accent: "${r.accent}", glow: "${r.glow}", gradient: ${JSON.stringify(r.gradient)}, textGradient: ${r.textGradient}, motif: "${r.motif}", stickers: ${JSON.stringify(r.stickers)}, cardFont: ${JSON.stringify(r.cardFont)}, font: ${JSON.stringify(r.font)}, emoji: "${r.emoji}", family: "${r.family}" },`);
}
L.push("};");
L.push("");
L.push(`export const AESTHETIC_THEME_FALLBACK = { title: "", accent: "#9cb5d8", glow: "#9cb5d8", gradient: null, textGradient: false, motif: "minimal", stickers: ["sparkle"], cardFont: ${JSON.stringify(MOTIF_FONTS.minimal)}, font: ${JSON.stringify(F.grotesk)}, emoji: "✦", family: "grotesk" };`);
L.push("");
L.push("const TITLE_INDEX = {");
for (const r of rows) L.push(`  ${JSON.stringify(String(r.title).toLowerCase())}: "${r.key}",`);
L.push("};");
L.push("");
L.push("/** The canonical seed key for an id or a label (\"softgirl\", \"Soft Girl\", \"soft girl\" -> \"softgirl\"), or \"\". */");
L.push("export function canonicalAestheticKey(idOrLabel) {");
L.push("  const raw = String(idOrLabel || '').trim();");
L.push("  if (!raw) return '';");
L.push("  const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');");
L.push("  if (AESTHETIC_THEMES[key]) return key;");
L.push("  const titled = TITLE_INDEX[raw.toLowerCase()];");
L.push("  if (titled) return titled;");
L.push("  const squashed = key.replace(/_/g, '');");
L.push("  return Object.prototype.hasOwnProperty.call(AESTHETIC_THEMES, squashed) ? squashed : '';");
L.push("}");
L.push("");
L.push("/** Look up a theme by seed_key, or by title when only a label is on hand. */");
L.push("export function themeForAesthetic(idOrLabel) {");
L.push("  const key = canonicalAestheticKey(idOrLabel);");
L.push("  return key ? AESTHETIC_THEMES[key] : AESTHETIC_THEME_FALLBACK;");
L.push("}");
fs.mkdirSync(OUT.replace(/[\\/][^\\/]+$/, ""), { recursive: true });
fs.writeFileSync(OUT, L.join("\n") + "\n");

console.log(`wrote ${OUT}`);
console.log(`  aesthetics themed : ${rows.length}`);
console.log(`  researched        : ${rows.filter((r) => r.researched).length}/${rows.length}`);
console.log(`  with a gradient   : ${rows.filter((r) => r.gradient).length}`);
console.log(`  accents lifted    : ${rows.filter((r) => r.accent !== r.glow).length}`);
console.log(`  distinct accents  : ${new Set(rows.map((r) => r.accent)).size}`);
if (missingFamily.length) console.log(`  NO FAMILY (fallback font): ${missingFamily.join(", ")}`);
if (missingResearch.length) console.log(`  NOT RESEARCHED (palette-word fallback): ${missingResearch.join(", ")}`);
if (unknownResearch.length) console.log(`  RESEARCH FOR UNKNOWN KEYS: ${unknownResearch.join(", ")}`);

// The research as a table for the owner (`--doc <path>`).
const docAt = process.argv.indexOf("--doc");
if (docAt > 0 && process.argv[docAt + 1]) {
  const D = [];
  D.push("| Aesthetic | Signature | Accent on black | Gradient | Stickers | Why |");
  D.push("|---|---|---|---|---|---|");
  for (const r of [...rows].sort((a, b) => a.displayTitle.localeCompare(b.displayTitle))) {
    D.push(`| ${r.displayTitle} | \`${r.glow}\` | \`${r.accent}\` | ${r.gradient ? r.gradient.map((c) => `\`${c}\``).join(" → ") : "—"} | ${r.motif}: ${r.stickers.join(", ")} | ${r.why} |`);
  }
  fs.writeFileSync(process.argv[docAt + 1], D.join("\n") + "\n");
  console.log(`wrote ${process.argv[docAt + 1]}`);
}

// Emit the accent choice list + its CSS alongside the theme map. The Verse shell's accent setting keeps the family
// colours it has always had (2.2.19 changes the tracker's colours, not that setting).
const choices = accentChoices(rows.map((r) => ({ ...r, accent: r.legacyAccent })));

const A = [];
A.push("// GENERATED by backend-logic/scripts/buildAestheticThemes.mjs — do not hand-edit.");
A.push("//");
A.push("// One accent per aesthetic family, coloured by the median-luminance accent of");
A.push("// that family's members. The five legacy values are kept as aliases so settings");
A.push("// already stored against them keep validating.");
A.push("");
A.push("export const ACCENT_CHOICES = [");
for (const c of choices) A.push(`  { value: ${JSON.stringify(c.value)}, label: ${JSON.stringify(c.label)}, hex: ${JSON.stringify(c.hex)} },  // ${c.count} aesthetics`);
A.push("];");
A.push("");
A.push("export const ACCENT_ALIASES = " + JSON.stringify(LEGACY_ALIASES, null, 2) + ";");
A.push("");
A.push("/** Every value ui.accent may hold: the families plus the legacy names. */");
A.push("export const ACCENT_VALUES = [...ACCENT_CHOICES.map((c) => c.value), ...Object.keys(ACCENT_ALIASES)];");
A.push("");
A.push("/** CSS for the Verse shell. Legacy values resolve through their alias. */");
A.push("export const ACCENT_CSS = [");
for (const c of choices) A.push(`  '.verse-surface[data-accent="${c.value}"] .vs-root { --vs-accent: ${c.hex}; }',`);
for (const [legacy, fam] of Object.entries(LEGACY_ALIASES)) {
  const hex = (choices.find((c) => c.value === fam) || {}).hex || "#9cb5d8";
  A.push(`  '.verse-surface[data-accent="${legacy}"] .vs-root { --vs-accent: ${hex}; }',`);
}
A.push("].join(\"\\n\");");
const ACC = OUT.replace("aestheticThemeMap.js", "aestheticAccentChoices.js");
fs.writeFileSync(ACC, A.join("\n") + "\n");
console.log(`wrote ${ACC} — ${choices.length} family accents + ${Object.keys(LEGACY_ALIASES).length} legacy aliases`);
