// Contrast gate for the appearance theme.
//
// The failure mode this exists to prevent: a light theme that "works" visually
// on the author's monitor but drops body text to 3:1, or renders a hairline
// border at an alpha that disappears entirely. Both are invisible in review and
// obvious to the person who has to read the screen every day.
//
// The script parses src/theme/theme.css directly rather than taking a
// hand-maintained copy of the values, so it cannot drift from what ships. Every
// text token is composited over every surface token it can legally sit on, and
// the resulting ratio is checked against WCAG 2.1 thresholds.
//
// Run: node scripts/checkThemeContrast.mjs

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const THEME_CSS = resolve(here, "../src/theme/theme.css");

/* Two kinds of check, because two kinds of token.

   TEXT is held to absolute WCAG 2.1 numbers: 4.5:1 for body copy, 3:1 for the
   deliberately recessive faint tier. These are reader-safety floors and do not
   care what the other mode does.

   LINES are held to *parity with dark* instead. Dark is the shipped, accepted
   design, so it is the honest baseline — and an absolute floor here would be a
   number invented by whoever wrote this file. Parity states the real
   requirement: switching to light must not make a border harder to see than it
   already is. (It also catches the inverse mistake of over-darkening light
   borders until the interface looks wireframed.) */
const WCAG = {
  "--rora-text-primary": 4.5,
  "--rora-text-secondary": 4.5,
  "--rora-text-muted": 4.5,
  "--rora-text-faint": 3.0,
  "--rora-accent-text": 4.5,
};

const PARITY = ["--rora-line-strong", "--rora-line", "--rora-line-hairline"];

/* How far below dark a light line may fall. 2% absorbs rounding in the alpha
   ladder without permitting a visible regression. */
const PARITY_TOLERANCE = 0.98;

/* Which surfaces each token realistically sits on. Text is checked against the
   page and the raised panel; lines are checked against the surface they divide. */
const SURFACES = ["--rora-surface-0", "--rora-surface-1"];

function parseColor(input) {
  const value = String(input).trim();
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }
  return null;
}

/** Source-over compositing of `fg` onto an opaque `bg`. */
function composite(fg, bg) {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

/** WCAG relative luminance. The 0.03928 branch is the sRGB transfer curve. */
function luminance({ r, g, b }) {
  const channel = (raw) => {
    const c = raw / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Extracts `--token: value;` pairs from the block whose selector list matches
 * `selectorTest`. Nested blocks are not expected in this file; the parser is
 * deliberately simple so a malformed edit fails loudly rather than silently
 * producing an empty token set.
 */
function extractBlock(source, selectorTest) {
  // Comments are stripped up front: they contain both `;` and `:` and would
  // otherwise swallow whichever declaration follows them on the same chunk.
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = re.exec(css))) {
    const selector = match[1].trim();
    if (!selectorTest(selector)) continue;
    const tokens = {};
    for (const line of match[2].split(";")) {
      const pair = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*(.+?)\s*$/i);
      if (pair) tokens[pair[1]] = pair[2];
    }
    blocks.push(tokens);
  }
  return Object.assign({}, ...blocks);
}

const css = await readFile(THEME_CSS, "utf8");

const modes = {
  dark: extractBlock(
    css,
    (s) => s.includes('[data-rora-theme="dark"]') || /^:root$/.test(s.split(",")[0].trim()),
  ),
  light: extractBlock(
    css,
    (s) => s.includes('[data-rora-theme="light"]') && !s.includes(".verse-surface"),
  ),
};

const failures = [];
const rows = [];

/** Ratio of `token` composited onto `surfaceToken`, within one mode. */
function measure(mode, tokens, token, surfaceToken) {
  const raw = tokens[token];
  if (!raw) { failures.push(`${mode}: missing ${token}`); return null; }
  const fg = parseColor(raw);
  if (!fg) { failures.push(`${mode}: could not parse ${token} = ${raw}`); return null; }

  const surfaceRaw = tokens[surfaceToken];
  const surface = surfaceRaw && parseColor(surfaceRaw);
  if (!surface) { failures.push(`${mode}: could not parse ${surfaceToken} = ${surfaceRaw}`); return null; }

  // A translucent surface is itself composited over the page first, so the
  // number reflects what the eye actually receives.
  const base = surface.a < 1 ? composite(surface, parseColor(tokens["--rora-surface-0"])) : surface;
  return contrastRatio(composite(fg, base), base);
}

for (const [mode, tokens] of Object.entries(modes)) {
  if (!Object.keys(tokens).length) {
    failures.push(`${mode}: no tokens parsed — did the selector or file layout change?`);
    continue;
  }
  for (const [token, threshold] of Object.entries(WCAG)) {
    for (const surfaceToken of SURFACES) {
      const ratio = measure(mode, tokens, token, surfaceToken);
      if (ratio == null) continue;
      const ok = ratio >= threshold;
      rows.push({ mode, token, on: surfaceToken, ratio, need: `${threshold}:1`, ok });
      if (!ok) {
        failures.push(`${mode}: ${token} on ${surfaceToken} is ${ratio.toFixed(2)}:1, needs ${threshold}:1 (WCAG)`);
      }
    }
  }
}

// Lines: compare light against dark rather than against a fixed floor.
for (const token of PARITY) {
  for (const surfaceToken of SURFACES) {
    const darkRatio = measure("dark", modes.dark, token, surfaceToken);
    const lightRatio = measure("light", modes.light, token, surfaceToken);
    if (darkRatio == null || lightRatio == null) continue;
    const floor = darkRatio * PARITY_TOLERANCE;
    const ok = lightRatio >= floor;
    rows.push({ mode: "dark", token, on: surfaceToken, ratio: darkRatio, need: "baseline", ok: true });
    rows.push({ mode: "light", token, on: surfaceToken, ratio: lightRatio, need: `≥${floor.toFixed(2)}:1`, ok });
    if (!ok) {
      failures.push(
        `light: ${token} on ${surfaceToken} is ${lightRatio.toFixed(2)}:1 but dark is ${darkRatio.toFixed(2)}:1 — the border gets harder to see in light`,
      );
    }
  }
}

const pad = (s, n) => String(s).padEnd(n);
console.log(`\n  ${pad("mode", 7)}${pad("token", 24)}${pad("on", 12)}${pad("ratio", 10)}need`);
console.log(`  ${"-".repeat(62)}`);
for (const r of rows) {
  console.log(
    `  ${r.ok ? " " : "!"}${pad(r.mode, 6)}${pad(r.token.replace("--rora-", ""), 24)}${pad(r.on.replace("--rora-surface-", "surf "), 12)}${pad(r.ratio.toFixed(2) + ":1", 10)}${r.need}`,
  );
}

if (failures.length) {
  console.error(`\n  FAILED — ${failures.length} contrast problem(s):\n`);
  for (const f of failures) console.error(`   • ${f}`);
  console.error("");
  process.exit(1);
}

console.log(
  `\n  OK — ${rows.length} pairings: text meets WCAG in both modes, light borders hold parity with dark.\n`,
);
