// Generates the achromatic token ladders in src/theme/theme.css.
//
// WHY GENERATED
// -------------
// The ladder has to cover every achromatic alpha that actually appears in the
// chrome stylesheets — ~120 distinct values, not a tidy designer's scale. Any
// value the ladder misses has to either stay a hardcoded literal (and so never
// theme) or be snapped to a neighbouring step (and so change what dark renders
// today). Generating from the real corpus avoids both: every literal gets an
// exact counterpart, and dark output is unchanged by construction.
//
// WHY TWO LADDERS
// ---------------
// A white overlay does one of two jobs, and they invert differently.
//
//   --rora-ink-aNN   FILLS. Washes, hover states, panel tints. These are
//                    ambient, and black-on-white reads heavier than
//                    white-on-black at equal alpha, so light is COMPRESSED.
//                    Mapping 1:1 is what makes a light theme look grimy.
//
//   --rora-type-aNN  TEXT. Translucent foreground colour. Compressing text is
//                    how a light theme ends up at 3.9:1 where dark was at 6.8:1
//                    — the reader loses contrast for no reason. Solved for
//                    equal perceived contrast instead, exactly like lines.
//
//   --rora-edge-aNN  LINES. Borders, dividers, outlines. These are functional —
//                    they separate things, and if one fades the layout stops
//                    parsing. Light is solved for equal PERCEIVED contrast, so
//                    it lands above the dark alpha rather than below.
//
// Same input alpha, deliberately different output. The codemod picks the ladder
// by CSS property, which is the only place that distinction is knowable.
//
//   --rora-shade-aNN SHADOWS. Cast by light in both themes, so they do not
//                    flip — only soften, since a dark-strength shadow on a
//                    light field reads as soot.
//
//   --rora-veil-aNN  DARKENING FILLS. Black used as a *background*: the scrim
//                    over a user's wallpaper that keeps text readable, and
//                    panel fills that sit back from the surface. These look
//                    like shadows in the source but behave like the ink ladder
//                    — on dark the veil darkens so light text reads, so on
//                    light it must lighten so dark text reads. Left on the
//                    shade ladder they stay dark and grey the whole interface
//                    out, which is precisely what a black scrim does once the
//                    page behind it turns white.
//
// Run: node scripts/generateThemeLadder.mjs   (rewrites the marked block)

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readdir } from "node:fs/promises";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../src");
const THEME_CSS = resolve(SRC, "theme/theme.css");

const BEGIN = "/* BEGIN GENERATED LADDER";
const END = "/* END GENERATED LADDER */";

/* Surfaces the ladders are solved against — the page background in each mode. */
const DARK_SURFACE = { r: 5, g: 6, b: 7 };
/* #eff1f5, L* 95. Established light interfaces put the page a clear step BELOW
   their cards — Apple's grouped background #f2f2f7, Discord's #f2f3f5, GitHub's
   #f6f8fa under white — because in light, elevation is "whiter than the page".
   The first pass used #f5f6f9 (L* 97), which left one L* point between page and
   panel: every container was told apart by its hairline alone. */
const LIGHT_SURFACE = { r: 239, g: 241, b: 245 };
const DARK_INK = { r: 255, g: 255, b: 255 };
const LIGHT_INK = { r: 11, g: 15, b: 25 };

/* Chrome stylesheets only. Verse recipe stylesheets are the author's design and
   are out of scope for chrome theming, so their literals are not harvested. */
const CHROME_FILES = [
  "main/main.css",
  "main/mainShell.css",
  "main/mainStage.css",
  "index.css",
  "App.css",
  "verseNav.css",
  "components/LoadingState.css",
  "components/BackerBadge.css",
  "main/moderation/moderation.css",
  "components/threadActions/threadActions.css",
];

const lum = ({ r, g, b }) => {
  const c = (v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
const over = (fg, a, bg) => ({
  r: fg.r * a + bg.r * (1 - a),
  g: fg.g * a + bg.g * (1 - a),
  b: fg.b * a + bg.b * (1 - a),
});
const ratio = (x, y) => {
  const [hi, lo] = lum(x) > lum(y) ? [lum(x), lum(y)] : [lum(y), lum(x)];
  return (hi + 0.05) / (lo + 0.05);
};

/** Light alpha whose perceived contrast matches the dark one. Used for lines. */
/* WCAG parity under-serves light lines. The ratio carries a +0.05 flare term
   that dominates near black, so a 10% white hairline on #050607 scores only
   1.2:1 while being plainly visible — the eye is far more sensitive to a small
   luminance step in the dark (Weber). Matching that NUMBER on a white card
   gives a line that measures the same and looks fainter: the "borders just
   disappear" report. Shipping light themes land their separators at 1.3–1.5:1
   on white (GitHub #d0d7de, Apple's separator, Material outline-variant), which
   is this gain applied to the dark design's own ladder. Strong lines need less
   of it; they were never the ones going missing. */
const EDGE_GAIN = 1.45;
const EDGE_LINE_GROUND = { r: 255, g: 255, b: 255 }; // lines mostly divide white cards

function parityAlpha(darkAlpha) {
  const had = ratio(over(DARK_INK, darkAlpha, DARK_SURFACE), DARK_SURFACE);
  const gain = 1 + (EDGE_GAIN - 1) * Math.max(0, 1 - darkAlpha / 0.6);
  const target = 1 + (had - 1) * gain;
  let best = 1;
  let bestErr = Infinity;
  for (let a = 0.002; a <= 1; a += 0.002) {
    const err = Math.abs(ratio(over(LIGHT_INK, a, EDGE_LINE_GROUND), EDGE_LINE_GROUND) - target);
    if (err < bestErr) { bestErr = err; best = a; }
  }
  return best;
}

/**
 * Light alpha for TEXT.
 *
 * Two corrections over plain parity, both found by measuring rendered pages.
 *
 * It is solved against WHITE rather than the page tone. Parity against the page
 * is not enough, because the text does not sit on the page — it sits on cards,
 * which are the brightest surface in the interface and therefore the harshest
 * ground. Solving against the page produced text measuring 4.14:1 on a card
 * where dark had been comfortably above 4.5.
 *
 * And where dark cleared the reader floor, light has to clear it too, not
 * merely match dark's number. Matching a 4.6 with a 4.4 is parity by
 * arithmetic and a regression to the person reading. Text that never cleared
 * 4.5 in dark is decorative — a disabled label, a faint hint — and is matched
 * rather than darkened, so this does not quietly restyle the existing design.
 */
function textAlpha(darkAlpha) {
  const target = ratio(over(DARK_INK, darkAlpha, DARK_SURFACE), DARK_SURFACE);
  const floor = target >= TEXT_INTENT ? TEXT_FLOOR : 0;
  let best = 1;
  let bestErr = Infinity;
  for (let a = 0.002; a <= 1; a += 0.002) {
    const got = ratio(over(LIGHT_INK, a, LIGHT_WORST_GROUND), LIGHT_WORST_GROUND);
    if (got < floor) continue;
    const err = Math.abs(got - target);
    if (err < bestErr) { bestErr = err; best = a; }
  }
  return best;
}

/**
 * Light alpha for a fill. Compressed at the low end where the value is a wash,
 * relaxing toward 1:1 at the high end where it is effectively text and must
 * keep its weight. The exponent is fitted to the hand-tuned anchors that the
 * semantic tokens already use (0.06→0.035, 0.20→0.12, 0.50→0.42, 0.92→0.90).
 */
/* The faintest fills need a floor, for a reason that is the opposite of the
   compression above.
   
   A 3% white wash on a near-black surface is loud — the ground's luminance is
   almost zero, so adding 3% white is a 57% relative change. The same 3% black
   on white is a 3% change, near the limit of what is perceptible at all. So the
   compression curve, correct in the midrange, pushed the lowest fills below
   visibility: buttons that are defined by a wash in dark painted nothing in
   light, and structural parity caught them as backgrounds that exist in one
   mode and not the other.

   Parity is not available here — reproducing that 57% separation on white would
   need a mid-grey, which is not a subtle wash by any reading. A fill is simply
   quieter in light, and that is inherent. It just has to still be there. */
const FILL_FLOOR = 0.024;

function compressedAlpha(darkAlpha) {
  const compressed = darkAlpha * (0.58 + 0.42 * darkAlpha ** 0.9);
  // Offset rather than clamped, so distinct steps stay distinct and ordered.
  return FILL_FLOOR + compressed * (1 - FILL_FLOOR);
}

/**
 * A veil's strength when it sits over a user's WALLPAPER in light mode.
 *
 * Dark mode dims a wallpaper with one heavy black scrim and lets the glass
 * panels on top stay thin (22–35% black): the scrim carries the text. Light
 * mode cannot mirror that — a heavy WHITE scrim over a photograph is fog — so
 * the picture is left nearly alone and legibility moves into the panels, which
 * is how every light interface over a user's picture works (iOS and macOS
 * materials, Windows Mica, Telegram). A panel that was 22% black therefore
 * becomes ~83% white: a bright frosted material, not a tint. (At ~70% a panel
 * over a dark photo composites to mid-grey, which reads as dirty, not light.)
 *
 * The lift ramps in. The faintest veils are hover washes and recesses, not
 * panels, and turning a 4% wash into a 65% slab would invent surfaces the
 * design does not have.
 */
function frostAlpha(darkAlpha) {
  const ramp = Math.min(1, Math.max(0, (darkAlpha - 0.06) / 0.14)); // 0 at 6%, full by 20%
  const lift = 0.78 * ramp;
  return darkAlpha + (1 - darkAlpha) * lift;
}

/** Shadows keep their direction; only their strength relaxes on a light field. */
function shadeAlpha(darkAlpha) {
  return darkAlpha * 0.52;
}

/* ── Tones ────────────────────────────────────────────────────────────────
   Not every achromatic literal is pure white or black. The chrome is full of
   near-greys — rgba(10,10,12,.92) panel backs, rgba(247,250,255,.98) headings —
   and they carry the same polarity meaning: a dark tone is a surface, a light
   tone is ink. Left alone they would survive the switch unchanged, which is how
   a light theme ends up with black panels scattered through it.

   Each distinct literal gets its own token so dark keeps the exact value the
   author chose. The light counterpart mirrors the tone's luminance and is then
   rebuilt *inside the light palette* — as a blend of the light ink and white —
   rather than as a raw inversion, so the result stays in the theme's colour
   family instead of drifting to an arbitrary grey. */

const mix = (a, b, t) => ({
  r: a.r + (b.r - a.r) * t,
  g: a.g + (b.g - a.g) * t,
  b: a.b + (b.b - a.b) * t,
});

const WHITE_RGB = { r: 255, g: 255, b: 255 };

/** Nearest colour on the light palette's ink→white axis with the given luminance. */
function toneForLuminance(target) {
  let best = WHITE_RGB;
  let bestErr = Infinity;
  for (let t = 0; t <= 1; t += 0.002) {
    const c = mix(LIGHT_INK, WHITE_RGB, t);
    const err = Math.abs(lum(c) - target);
    if (err < bestErr) { bestErr = err; best = c; }
  }
  return { r: Math.round(best.r), g: Math.round(best.g), b: Math.round(best.b) };
}

/* CIE L* — perceptual lightness. Relative luminance is the wrong scale for
   comparing dark surfaces: #050607 and #0b0d10 differ by 0.002 in luminance and
   are plainly different to the eye, because vision is roughly cube-root in the
   dark. L* says 2 and 4, which is the difference a person actually sees. */
const lstar = (c) => {
  const y = lum(c);
  return 116 * (y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116) - 16;
};

/** Nearest colour on the light palette's ink→white axis at a given L*. */
function toneForLightness(target) {
  let best = WHITE_RGB;
  let bestErr = Infinity;
  for (let t = 0; t <= 1; t += 0.002) {
    const c = mix(LIGHT_INK, WHITE_RGB, t);
    const err = Math.abs(lstar(c) - target);
    if (err < bestErr) { bestErr = err; best = c; }
  }
  return { r: Math.round(best.r), g: Math.round(best.g), b: Math.round(best.b) };
}

/**
 * Light counterpart of a dark-theme SURFACE tone.
 *
 * A straight `1 - luminance` mirror does two things wrong, and both showed up
 * as an interface with no structure left in it:
 *
 *   It COLLAPSES. Every dark surface sits in a sliver of luminance just above
 *   black, so every one of them mirrors to a sliver just below white. A panel
 *   inside a panel inside the page came out as three indistinguishable whites.
 *
 *   It INVERTS elevation. Darkest becomes lightest, so the page — the lowest
 *   surface there is — mirrored to the whitest tone in the interface, and
 *   everything raised above it came out darker than it. Backwards.
 *
 * Dark surfaces are therefore mapped ORDER-PRESERVING through L*: lower in the
 * dark stack stays lower in the light stack, spread across a band wide enough
 * to see. A tone that is *light* in dark mode is not a surface but a highlight
 * — an inverted chip, a selected row — and that one does still flip.
 */
const DARK_SURFACE_LIMIT = 50;   // L* below this is a surface, above it a highlight
/* The band has to start at or just above the page tone, not below it.
   --rora-page-base is #f5f6f9, which is L* 97. A band starting at 90 put every
   mapped surface BELOW the page, so panels rendered as recessed grey boxes on a
   lighter ground — elevation inverted again, one level up from the bug this
   mapping was written to fix, and the interface read as muddy rather than
   overshone. Starting just above the page keeps raised things raised. */
/* Revised with the page tone: the page is now L* 95, and the band starts three
   points above it, so the lowest panel (#030405 in dark) is already visibly
   raised off the page and the rows and cards inside it climb to white. */
const LIGHT_BAND_FLOOR = 98.0;
const LIGHT_BAND_SLOPE = 0.45;   // reaches white around L* 4.5, the dark stack's card tone

function lightTone(c) {
  const l = lstar(c);
  if (l >= DARK_SURFACE_LIMIT) return toneForLuminance(1 - lum(c));
  return toneForLightness(Math.min(100, LIGHT_BAND_FLOOR + l * LIGHT_BAND_SLOPE));
}

/**
 * Light counterpart of a dark-theme TEXT tone.
 *
 * Mirroring is right for a surface and wrong for text. A mid-grey like
 * rgb(140,142,146) mirrors to another mid-grey, which is a fine panel and an
 * unreadable label — it measured 1.83:1 on a white page. Text is therefore
 * solved for the contrast the tone already achieved in dark, at its own alpha,
 * and taken from the light palette's ink axis so it lands on the dark side of
 * the page rather than the light one.
 */
function lightToneText({ r, g, b, a }) {
  const target = ratio(over({ r, g, b }, a, DARK_SURFACE), DARK_SURFACE);
  // Solved against WHITE, and held to the reader floor where dark cleared it —
  // for the same reasons as textAlpha above. This text sits on cards, not on
  // the page, and solving against the page left a 4.14:1 eyebrow where dark had
  // been comfortably readable.
  const floor = target >= TEXT_INTENT ? TEXT_FLOOR : 0;
  // Alpha is searched alongside the colour. At 56% opacity even pure ink only
  // reaches about 4.1:1 on white, so a solver that varies colour while holding
  // alpha fixed cannot clear the floor at all — it just returns the darkest
  // colour it has and still fails. Where the original alpha cannot carry the
  // requirement, the alpha rises to meet it.
  let best = { c: LIGHT_INK, a };
  let bestErr = Infinity;
  for (const alpha of [a, ...Array.from({ length: 50 }, (_, i) => a + (1 - a) * ((i + 1) / 50))]) {
    for (let t = 0; t <= 1; t += 0.004) {
      const c = mix(LIGHT_INK, WHITE_RGB, t);
      const got = ratio(over(c, alpha, LIGHT_WORST_GROUND), LIGHT_WORST_GROUND);
      if (got < floor) continue;
      // Prefer the original alpha: a penalty keeps the search from reaching for
      // opacity when a darker colour at the author's alpha already works.
      const err = Math.abs(got - target) + (alpha - a) * 2;
      if (err < bestErr) { bestErr = err; best = { c, a: alpha }; }
    }
  }
  return { r: Math.round(best.c.r), g: Math.round(best.c.g), b: Math.round(best.c.b), a: best.a };
}

/* Stable, collision-free token name derived from the literal itself.
   The alpha is spelled with the same aNN suffix the ladders use rather than as
   a hex byte: a hex byte is lossy (0.82 -> 209/255 -> 0.8196) and the name has
   to round-trip exactly, or a regeneration would shift what dark renders. */
const toneName = ({ r, g, b, a }, family = "tone") => {
  const hex = [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return `--rora-${family}-${hex}-${suffix(a)}`;
};

/** Alpha encoded in an aNN suffix: a08 -> 0.08, a065 -> 0.065, a1 -> 1. */
const alphaFromSuffix = (s) => (s === "a1" ? 1 : Number(`0.${s.slice(1)}`));

/* Achromatic enough that its meaning is polarity, not hue.

   The threshold is 30, not 0, because Rora's neutrals are tinted: muted text is
   rgb(232,238,250) and dark surfaces are rgb(15,23,42) — a cool cast on what is
   functionally white and black. Treating those as "coloured" leaves them
   unthemed, which is how the search placeholder ended up near-white on a white
   page. Measured as absolute channel spread, the tinted neutrals sit at 15-30
   and the brand colours (rgb(255,79,115) and friends) sit at 46+, so the gap
   between them is wide and the cut is unambiguous. */
const NEUTRAL_TINT_LIMIT = 30;
const isNearGrey = ({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b) <= NEUTRAL_TINT_LIMIT;

/* ── Hues ─────────────────────────────────────────────────────────────────
   Not every colour that breaks in light is achromatic. Rora's semantic text —
   danger pinks, success greens, warning yellows, the accent blue — is pitched
   bright so it reads on black: #ffb7c2, #d5ffe2, #f5c542. On a white page those
   land at 1.3-2.1:1, which is how "Delete account" and "Log Out" ended up
   unreadable while every achromatic ladder was behaving correctly.

   Hue is identity here and must survive the switch, so these are not mirrored
   or flipped. The hue and saturation are kept and only the lightness is walked
   down until the colour clears the text floor on a light page — a pale pink
   becomes a deep rose, still recognisably the danger colour. */

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb({ h, s, l }) {
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const hue = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue(p, q, h + 1 / 3) * 255),
    g: Math.round(hue(p, q, h) * 255),
    b: Math.round(hue(p, q, h - 1 / 3) * 255),
  };
}

/* WCAG AA for body text. Capped at 7 so a colour that was very loud on dark
   does not become near-black on light just to match its old ratio. */
const TEXT_FLOOR = 4.5;
const TEXT_CEILING = 7;
/* Dark contrast at or above this means the author intended readable body text,
   so light has to clear the reader floor. Below it the value is deliberately
   recessive — a faint hint, a disabled label — and is matched to dark instead,
   so the hierarchy the design already has is not flattened by forcing every
   muted string to full contrast. */
const TEXT_INTENT = 4.0;

/* The hardest light surface for dark text to sit on.
 *
 * Not white: white is the EASIEST. Once the surface stack was spread across L*
 * 90-100 the lowest surfaces became a light grey, and dark text on grey has
 * less contrast than the same text on white — so solving against white was
 * optimistic and left 4.29:1 where it had promised 4.5. Solving against the
 * bottom of the light band guarantees the floor holds on every surface in it,
 * at the cost of text on a pure-white card being slightly better than required. */
const LIGHT_WORST_GROUND = (() => {
  let best = WHITE_RGB;
  let bestErr = Infinity;
  // The page itself is now the darkest light ground — headings and captions sit
  // straight on it — so the floor is held there, not at the bottom of the band.
  // …less a standard wash: captions routinely sit on a filled chip or stat
  // tile ON the page or a card, which is a few L* darker again. Measured at
  // 4.40:1 on the membership panel's stat tiles when solved against the page.
  const worst = Math.min(LIGHT_BAND_FLOOR, lstar(LIGHT_SURFACE)) - 3;
  for (let t = 0; t <= 1; t += 0.002) {
    const c = mix(LIGHT_INK, WHITE_RGB, t);
    const err = Math.abs(lstar(c) - worst);
    if (err < bestErr) { bestErr = err; best = c; }
  }
  return best;
})();

function lightHue({ r, g, b, a }) {
  const { h, s } = rgbToHsl({ r, g, b });
  const had = ratio(over({ r, g, b }, a, DARK_SURFACE), DARK_SURFACE);
  const target = Math.max(TEXT_FLOOR, Math.min(had, TEXT_CEILING));
  // Saturation is nudged up slightly: darkening a pastel otherwise reads muddy.
  const sat = Math.min(1, s * 1.08);
  for (let l = 0.66; l >= 0.08; l -= 0.004) {
    const c = hslToRgb({ h, s: sat, l });
    if (ratio(over(c, a, LIGHT_SURFACE), LIGHT_SURFACE) >= target) return c;
  }
  return hslToRgb({ h, s: sat, l: 0.16 });
}

/** Colours written inside a comment are documentation, not styling. */
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const fmtAlpha = (a) => Number(a.toFixed(3)).toString();
/* Token suffix for an alpha: 0.08 -> a08, 0.925 -> a925, 1 -> a1.
   Opaque is spelled "a1", not "a10": padding it to two digits would collide
   with the 0.10 step and silently repaint an opaque tone at 10%. */
const suffix = (a) => {
  const n = Number(Number(a).toFixed(3));
  if (n === 1) return "a1";
  return `a${String(n).replace(/^0\./, "").padEnd(2, "0")}`;
};

async function collectAlphas() {
  const white = new Set();
  const black = new Set();
  for (const rel of CHROME_FILES) {
    let text;
    try { text = await readFile(resolve(SRC, rel), "utf8"); } catch { continue; }
    for (const m of text.matchAll(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([0-9.]+)\s*\)/g)) {
      white.add(Number(m[1]));
    }
    for (const m of text.matchAll(/rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([0-9.]+)\s*\)/g)) {
      black.add(Number(m[1]));
    }
  }
  // 1 is opaque white/black and needs no alpha token.
  white.delete(1); black.delete(1);
  return {
    white: [...white].filter((a) => a > 0 && a < 1).sort((x, y) => x - y),
    black: [...black].filter((a) => a > 0 && a < 1).sort((x, y) => x - y),
  };
}

/** Distinct near-grey literals (not pure white/black) across the chrome. */
async function collectTones() {
  const seen = new Map();
  for (const rel of CHROME_FILES) {
    let text;
    try { text = await readFile(resolve(SRC, rel), "utf8"); } catch { continue; }
    for (const m of text.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)/g)) {
      const r = Number(m[1]); const g = Number(m[2]); const b = Number(m[3]);
      const a = m[4] === undefined ? 1 : Number(m[4]);
      if ((r === 255 && g === 255 && b === 255) || (r === 0 && g === 0 && b === 0)) continue;
      if (!isNearGrey({ r, g, b })) continue;
      if (!(a > 0 && a <= 1)) continue;
      seen.set(toneName({ r, g, b, a }), { r, g, b, a });
      seen.set(toneName({ r, g, b, a }, "tonetype"), { r, g, b, a });
    }
    // Opaque hex greys are the same problem in another notation, and the most
    // common of them all: #fff as a text colour stays white in light mode,
    // which is the unreadable-words failure in its purest form.
    for (const m of stripComments(text).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
      const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      if (!isNearGrey({ r, g, b })) continue;
      seen.set(toneName({ r, g, b, a: 1 }), { r, g, b, a: 1 });
      seen.set(toneName({ r, g, b, a: 1 }, "tonetype"), { r, g, b, a: 1 });
    }
  }
  return [...seen.entries()].sort((x, y) => lum(x[1]) - lum(y[1]));
}

const { white, black } = await collectAlphas();
const tones = await collectTones();

/**
 * Tokens already defined by a previous run.
 *
 * Harvesting alone is not enough once the codemod has run: the literals it
 * replaced are gone from the stylesheets, so a second run would find fewer of
 * them and silently drop tokens the CSS still references. Merging with what is
 * already defined makes regeneration idempotent — the block only ever grows.
 *
 * Existing dark values are kept verbatim rather than recomputed, so a token's
 * dark rendering can never drift from the literal it originally replaced.
 */
async function existingDarkTokens() {
  const out = new Map();
  let css;
  try { css = await readFile(THEME_CSS, "utf8"); } catch { return out; }
  const start = css.indexOf(BEGIN);
  const stop = css.indexOf(END);
  if (start === -1 || stop === -1) return out;
  const section = css.slice(start, stop).replace(/\/\*[\s\S]*?\*\//g, "");
  const darkBlock = section.split(/:root\[data-rora-theme="light"\]\s*\{/)[0];
  for (const m of darkBlock.matchAll(/(--rora-(?:ink|edge|type|shade|veil|tone|tonetype|hue)-[a-z0-9-]+)\s*:\s*(rgba?\([^)]*\));/g)) {
    out.set(m[1], m[2]);
  }
  return out;
}

const existing = await existingDarkTokens();

/**
 * The selector the dark ladder is scoped to.
 *
 * Dark tokens apply in three places: the document in dark mode, a Verse's own
 * surface under light chrome, and the on-media islands — chrome that sits on a
 * picture and therefore keeps its dark scrim and white text in both modes. That
 * list is authored once, on the semantic dark block at the top of theme.css,
 * and copied here verbatim so the ladder and the semantic tokens can never
 * disagree about what an island is. An island with semantic tokens but a light
 * ladder is exactly the half-flipped block the islands exist to prevent.
 */
async function darkScopeSelector() {
  const css = (await readFile(THEME_CSS, "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  // `color-scheme: dark` is the authored block's first declaration; the
  // generated block shares the selector but opens with a ladder token.
  const m = css.match(/(:root,\s*:root\[data-rora-theme="dark"\][^{]*)\{\s*color-scheme:\s*dark;/);
  if (!m) throw new Error("theme.css: could not find the authored dark token block to copy its selector from");
  return m[1].trim();
}

/**
 * Tokens the stylesheets already reference.
 *
 * The safety net for the case that actually bit: the codemod replaced literals
 * with var() calls, so a later harvest no longer sees them. Reading the
 * references themselves recovers every token in use — the aNN suffix encodes
 * its alpha exactly, and a tone name encodes its full colour — so a definition
 * can never go missing while a rule still points at it.
 */
async function referencedTokens() {
  const out = new Map();
  for (const rel of CHROME_FILES) {
    let text;
    try { text = await readFile(resolve(SRC, rel), "utf8"); } catch { continue; }
    for (const m of text.matchAll(/var\(\s*--rora-(ink|edge|type|shade|veil)-(a[0-9]+)\s*[,)]/g)) {
      const a = alphaFromSuffix(m[2]);
      if (!(a > 0 && a < 1)) continue;
      const base = (m[1] === "shade" || m[1] === "veil") ? "0, 0, 0" : "255, 255, 255";
      out.set(`--rora-${m[1]}-${m[2]}`, `rgba(${base}, ${fmtAlpha(a)})`);
    }
    for (const m of text.matchAll(/var\(\s*--rora-(tone|tonetype|hue)-([0-9a-f]{6})-(a[0-9]+)\s*[,)]/g)) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[2].slice(i, i + 2), 16));
      const a = alphaFromSuffix(m[3]);
      out.set(`--rora-${m[1]}-${m[2]}-${m[3]}`, `rgba(${r}, ${g}, ${b}, ${fmtAlpha(a)})`);
    }
  }
  return out;
}

const referenced = await referencedTokens();

/**
 * What an on-media island needs beyond the tokens themselves.
 *
 * Re-asserting --rora-* on the island is not quite enough on its own, for two
 * reasons that both come from how the cascade resolves things EARLY:
 *
 *   `color` is inherited as a computed colour, not as a var() reference. The
 *   island's text was resolved on an ancestor, in light, to dark ink — so the
 *   island has to state its colour again for the dark token to be picked up.
 *
 *   The shell's --main-* aliases are declared on :root, and a custom property
 *   that references another is substituted where it is DECLARED. Descendants
 *   inherit the already-light result, so the aliases are re-declared here to be
 *   substituted again, this time against the island's dark tokens.
 *
 * The colour reset is wrapped in :where() so it has no specificity: an island
 * that sets its own colour keeps it, exactly as in dark. Buttons and links are
 * the exception — the shell gives them `color: inherit`, which would hand a
 * button-island its light parent's dark ink — so those are restated with just
 * enough weight to beat that one rule.
 */
function islandResetRules(scope) {
  const m = scope.match(/:root\[data-rora-theme="light"\]\s*:is\(([\s\S]*)\)\s*$/);
  if (!m) return [];
  const list = m[1].split(",").map((x) => x.trim()).filter(Boolean);
  const where = `:where(\n  ${list.join(",\n  ")}\n)`;
  return [
    `:root[data-rora-theme="light"] ${where} {`,
    "  --main-bg: var(--rora-surface-0);",
    "  --main-bg-soft: var(--rora-surface-1);",
    "  --main-panel: var(--rora-surface-panel);",
    "  --main-panel-strong: var(--rora-surface-strong);",
    "  --main-panel-glass: var(--rora-surface-glass);",
    "  --main-border: var(--rora-line);",
    "  --main-border-soft: var(--rora-line);",
    "  --main-text: var(--rora-text-primary);",
    "  --main-muted: var(--rora-text-muted);",
    "  --main-accent: var(--rora-accent);",
    "  --main-accent-soft: var(--rora-accent-soft);",
    // The phone shell's glass aliases are declared on .main-shell-root.is-phone
    // and resolve there, in light; an island underneath inherits a white
    // --mobile-glass under its white text unless they are re-declared too.
    "  --mobile-glass: var(--rora-tone-08080c-a74);",
    "  --mobile-glass-strong: var(--rora-tone-050507-a92);",
    "  --mobile-border: var(--rora-edge-a08);",
    "  --mobile-border-strong: var(--rora-edge-a13);",
    "}",
    "",
    `:where(:root[data-rora-theme="light"]) ${where} {`,
    "  color: var(--rora-text-primary);",
    "}",
    "",
    `:root[data-rora-theme="light"] :is(button, a, [role="button"])${where} {`,
    "  color: var(--rora-text-primary);",
    "}",
  ];
}

const lines = [];
lines.push(`${BEGIN} — regenerate with: node scripts/generateThemeLadder.mjs`);
lines.push("   Do not hand-edit. Covers every achromatic alpha in the chrome");
lines.push("   stylesheets, so each literal has an exact dark counterpart and");
lines.push("   dark output is unchanged. See the script for why fills compress");
lines.push("   and lines hold parity. */");
lines.push("");
lines.push(`${await darkScopeSelector()} {`);
// Union of: tokens still referenced, tokens a previous run defined, and
// literals harvested now. Referenced-but-undefined is the dangerous case, so it
// goes in first and the rest layer on top.
const darkTokens = new Map([...referenced, ...existing]);
for (const a of white) {
  darkTokens.set(`--rora-ink-${suffix(a)}`, `rgba(255, 255, 255, ${fmtAlpha(a)})`);
  darkTokens.set(`--rora-edge-${suffix(a)}`, `rgba(255, 255, 255, ${fmtAlpha(a)})`);
  darkTokens.set(`--rora-type-${suffix(a)}`, `rgba(255, 255, 255, ${fmtAlpha(a)})`);
}
for (const a of black) {
  darkTokens.set(`--rora-shade-${suffix(a)}`, `rgba(0, 0, 0, ${fmtAlpha(a)})`);
  darkTokens.set(`--rora-veil-${suffix(a)}`, `rgba(0, 0, 0, ${fmtAlpha(a)})`);
}
for (const [name, c] of tones) darkTokens.set(name, `rgba(${c.r}, ${c.g}, ${c.b}, ${fmtAlpha(c.a)})`);

const parseRgba = (s) => {
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)/);
  return m
    ? { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) }
    : null;
};

/** Light counterpart, chosen by the token's family. */
function lightValue(name, darkValue) {
  const c = parseRgba(darkValue);
  if (!c) return darkValue;
  if (name.startsWith("--rora-ink-a")) return `rgba(11, 15, 25, ${fmtAlpha(compressedAlpha(c.a))})`;
  if (name.startsWith("--rora-edge-a")) {
    return `rgba(11, 15, 25, ${fmtAlpha(parityAlpha(c.a))})`;
  }
  if (name.startsWith("--rora-type-a")) {
    return `rgba(11, 15, 25, ${fmtAlpha(textAlpha(c.a))})`;
  }
  if (name.startsWith("--rora-shade-a")) return `rgba(9, 12, 20, ${fmtAlpha(shadeAlpha(c.a))})`;
  // A veil keeps its strength and swaps its polarity: the job is "push the
  // surface away from the text colour by this much", which is the same amount
  // in either direction.
  if (name.startsWith("--rora-veil-a")) return `rgba(255, 255, 255, ${fmtAlpha(c.a)})`;
  if (name.startsWith("--rora-hue-")) {
    const k = lightHue(c);
    return `rgba(${k.r}, ${k.g}, ${k.b}, ${fmtAlpha(c.a)})`;
  }
  const l = name.startsWith("--rora-tonetype-") ? lightToneText(c) : lightTone(c);
  return `rgba(${l.r}, ${l.g}, ${l.b}, ${fmtAlpha(l.a ?? c.a)})`;
}

const order = (n) => (n.startsWith("--rora-ink-a") ? 0 : n.startsWith("--rora-type-a") ? 1 : n.startsWith("--rora-edge-a") ? 2 : n.startsWith("--rora-shade-a") ? 3 : n.startsWith("--rora-veil-a") ? 4 : 5);
const sorted = [...darkTokens.keys()].sort((x, y) => order(x) - order(y) || x.localeCompare(y));

for (const name of sorted) lines.push(`  ${name}: ${darkTokens.get(name)};`);
lines.push("}");
lines.push("");
lines.push(':root[data-rora-theme="light"] {');
for (const name of sorted) lines.push(`  ${name}: ${lightValue(name, darkTokens.get(name))};`);
lines.push("}");
lines.push("");
lines.push(...islandResetRules(await darkScopeSelector()));
lines.push("");
lines.push("/* WALLPAPER FROST — light mode, over a user's wallpaper. See frostAlpha in the");
lines.push("   generator. Islands inside this scope re-assert their own dark ladder. */");
lines.push(':root[data-rora-theme="light"] .main-shell-root.has-shell-background {');
for (const name of sorted) {
  if (!name.startsWith("--rora-veil-a")) continue;
  const c = parseRgba(darkTokens.get(name));
  lines.push(`  ${name}: rgba(255, 255, 255, ${fmtAlpha(frostAlpha(c.a))});`);
}
lines.push("}");
lines.push(END);

const css = await readFile(THEME_CSS, "utf8");
const start = css.indexOf(BEGIN);
const stop = css.indexOf(END);
const block = lines.join("\n");
const next = start === -1 || stop === -1
  ? `${css.trimEnd()}\n\n${block}\n`
  : `${css.slice(0, start)}${block}${css.slice(stop + END.length)}`;

await writeFile(THEME_CSS, next);
console.log(
  `ladder written: ${sorted.length} tokens per mode `
  + `(${white.length} white alphas harvested, ${black.length} black, ${tones.length} tones; `
  + `${existing.size} carried over from the previous run)`,
);
