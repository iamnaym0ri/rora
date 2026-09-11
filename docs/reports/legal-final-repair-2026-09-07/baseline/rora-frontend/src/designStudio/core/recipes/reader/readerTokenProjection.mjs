// Variant Layer — Design Studio — Reader runtime token projection.
//
// RECIPE-OWNED RENDERER KNOWLEDGE. The single deterministic translation from
// resolved, contract-validated semantic values to the sanctioned `--rdz-*`
// custom properties `verse-reader.css` reads. It is NOT contract data: no CSS
// string, selector, class name, URL or module path ever travels inside a Shape
// Contract, and nothing here reads a field the contract parser did not validate
// first.
//
// Four rules make it safe and reviewable:
//
//  1. COMPLETE FOR A BOUND INSTANCE. All eleven owner coordinates are emitted
//     whenever this runs, including when a resolved value equals the contract
//     base. That is what makes "bound and clean" a provable state distinct from
//     unbound. UNBOUND never reaches this function — `readerPresentationStyle`
//     returns null first — so an unbound archive keeps the accepted stylesheet
//     literals untouched.
//
//  2. DERIVED CHROME IS ACCESSIBILITY, NOT A COORDINATE. The text ladder,
//     hairlines, panel/elevated beds, the curator card's own button beds and
//     borders, and the topic rail's chip roles are recipe-FIXED vocabulary
//     derived from an approved background. Without them, an owner-approved
//     light Reader background renders near-white text on near-white paint, and
//     the Share/Edit controls disappear into the curator paint — neither of
//     which the analytic coordinate matrix can see, because none of those roles
//     is a coordinate it certifies.
//
//  3. THE SIZE COORDINATE IS A BOUNDED RATIO, NOT A SECOND CLAMP. The archive
//     display name is projected as a multiple of the ONE responsive ramp the
//     official Verse title already uses, so `archive <= verse title` holds at
//     every frame by construction rather than by keeping two clamps in
//     agreement. The ratio is bounded to 1 by the contract.
//
//  4. ONE CONTRAST AUTHORITY. Gradient contrast is the whole-field lower bound
//     from the shared value schema (`paintContrastLowerBound`), never a check of
//     the declared stops, and never a second Reader-specific WCAG algorithm.

import { paintContrastLowerBound } from "../../logic/valueSchema.mjs";

// ── Reviewed font vocabulary ────────────────────────────────────────────────
//
// The RENDERER CATALOG: what a declared key means in CSS. Non-normative, and it
// participates in no hash, so a face can be prepared for review before any
// contract offers it. Every family here is ALREADY loaded by the frontend entry
// document — the Studio downloads, imports, self-hosts and injects nothing, and
// no entry may ever become a remote URL, an @font-face, or an owner string.
export const READER_FONT_STACKS = Object.freeze({
  archivo: '"Archivo", system-ui, sans-serif',
  cormorantGaramond: '"Cormorant Garamond", "Times New Roman", Georgia, serif',
  ibmPlexMono: '"IBM Plex Mono", ui-monospace, "SFMono-Regular", "Menlo", monospace',
  ibmPlexSans: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  jetBrainsMono: '"JetBrains Mono", ui-monospace, "SFMono-Regular", "Menlo", monospace',
  montserrat: '"Montserrat", system-ui, "Segoe UI", sans-serif',
  newsreader: '"Newsreader", Georgia, "Times New Roman", serif',
  spaceGrotesk: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
  spaceMono: '"Space Mono", ui-monospace, "SFMono-Regular", "Menlo", monospace',
  spectral: '"Spectral", Georgia, "Times New Roman", serif',
  courgette: '"Courgette", "Segoe Script", cursive',
  deliusSwashCaps: '"Delius Swash Caps", "Trebuchet MS", system-ui, sans-serif',
  pacifico: '"Pacifico", "Segoe Script", "Brush Script MT", cursive',
});

// Reader interface text renders at 10–14px in the mast, chips, meta rows and
// state copy. A face has to scan at those sizes, so the script-adjacent display
// faces are not offered for this role.
export const READER_UI_FONT_KEYS = Object.freeze([
  "archivo",
  "ibmPlexMono",
  "ibmPlexSans",
  "inter",
  "jetBrainsMono",
  "montserrat",
  "spaceGrotesk",
  "spaceMono",
]);

// Work titles are 21–34px editorial headings — a genuine display role, but one
// a reader SCANS down an index, so the two script faces stay out.
export const READER_DISPLAY_FONT_KEYS = Object.freeze([
  "archivo",
  "cormorantGaramond",
  "ibmPlexSans",
  "inter",
  "montserrat",
  "newsreader",
  "spaceGrotesk",
  "spectral",
]);

// The archive display name and the curator display name are the two largest
// single strings in the recipe (26–68px). They are the only roles where an
// expressive face is honest rather than merely decorative.
export const READER_IDENTITY_FONT_KEYS = Object.freeze([
  ...READER_DISPLAY_FONT_KEYS,
  "courgette",
  "deliusSwashCaps",
  "pacifico",
]);

// ── Colour maths ────────────────────────────────────────────────────────────

function channels(hex) {
  const value = String(hex).replace("#", "");
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) || 0);
}

function toHex(rgb) {
  return `#${rgb.map((value) => {
    const clamped = Math.max(0, Math.min(255, Math.round(value)));
    return clamped.toString(16).padStart(2, "0").toUpperCase();
  }).join("")}`;
}

export function relativeLuminance(hex) {
  const [r, g, b] = channels(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground, background) {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)]
    .sort((left, right) => right - left);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Linear sRGB mix. `amount` is the share of `toward`. */
export function mixColor(base, toward, amount) {
  const from = channels(base);
  const to = channels(toward);
  return toHex(from.map((value, index) => value + ((to[index] - value) * amount)));
}

// ── Paint ───────────────────────────────────────────────────────────────────
// A structured paint value is serialized to CSS ONLY here.

export function paintColors(paint) {
  if (typeof paint === "string") return [paint];
  if (!paint || typeof paint !== "object") return [];
  if (paint.mode === "solid") return [paint.color];
  return Array.isArray(paint.stops) ? paint.stops.map((stop) => stop.color) : [];
}

export function paintBaseColor(paint) {
  return paintColors(paint)[0] ?? "#000000";
}

function stopList(stops) {
  return stops.map((stop) => `${stop.color} ${+(stop.position * 100).toFixed(4)}%`).join(", ");
}

/**
 * Serialize an approved paint. The Reader curator card admits SOLID and LINEAR
 * only — the owner approved no image, URL, radial/conic gradient, arbitrary CSS
 * string or animation, and the contract's value schema refuses every one of
 * them.
 *
 * A raw STRING is refused here rather than passed through. That is the whole
 * point: if a CSS string could reach this function it would reach the
 * stylesheet verbatim, which is exactly the injection edge a structured paint
 * family exists to remove. Anything unexpected throws, and the caller drops the
 * entire projection rather than half-painting the card.
 */
export function paintToCss(paint) {
  if (!paint || typeof paint !== "object" || Array.isArray(paint)) {
    throw new Error("reader token projection: paint must be a structured value, never a CSS string");
  }
  if (paint.mode === "solid") {
    return requireHex(paint.color, "curator card paint");
  }
  if (paint.mode === "linear_gradient") {
    if (!Array.isArray(paint.stops) || paint.stops.length < 2) {
      throw new Error("reader token projection: a linear paint needs at least two stops");
    }
    for (const stop of paint.stops) requireHex(stop?.color, "curator card gradient stop");
    if (!Number.isInteger(paint.angle) || paint.angle < 0 || paint.angle > 360) {
      throw new Error("reader token projection: gradient angle out of bounds");
    }
    return `linear-gradient(${paint.angle}deg, ${stopList(paint.stops)})`;
  }
  throw new Error(`reader token projection: unsupported paint mode "${paint.mode}"`);
}

// ── Polarity and the derived ladders ────────────────────────────────────────
//
// Polarity is decided once per bed. The threshold sits between the darkest
// approved light bed and the lightest approved dark bed with a wide margin, so
// no owner-approved value lands ambiguously.
export const SURFACE_POLARITY_THRESHOLD = 0.18;

export function surfacePolarity(paintOrColor) {
  const colors = paintColors(paintOrColor);
  if (colors.length === 0) return "dark";
  const average = colors.reduce((total, color) => total + relativeLuminance(color), 0) / colors.length;
  return average >= SURFACE_POLARITY_THRESHOLD ? "light" : "dark";
}

function towardContrast(color, polarity, amount) {
  return mixColor(color, polarity === "light" ? "#000000" : "#FFFFFF", amount);
}

// The accepted Ink Archive ladder, expressed as mixes toward the contrast pole
// so it TRACKS whatever background the owner chose instead of staying a dark
// literal on a light theme. At the contract base each value reproduces the
// accepted literal to within rendering tolerance:
//   #0a0908 → tx 94.5% = #F1ECE0 · dim 62% · faint 55% (the certified AA floor)
const TEXT_MIX = Object.freeze({ tx: 0.945, dim: 0.66, faint: 0.58, bone: 0.9 });
const LINE_MIX = Object.freeze({ xs: 0.045, base: 0.09, strong: 0.17 });
// Panel/elevated beds keep the accepted separation steps above the canvas.
const BED_MIX = Object.freeze({ panel: 0.028, elev: 0.05, elev2: 0.088 });

const TEXT_FLOOR = Object.freeze({ tx: 7, dim: 4.5, faint: 4.5, bone: 6 });

function worstRatio(candidate, beds) {
  let lowest = Infinity;
  for (const bed of beds) {
    const bound = paintContrastLowerBound(candidate, bed);
    // Anything not provably opaque fails closed rather than being assumed safe.
    if (!bound.ok) return 0;
    if (bound.ratio < lowest) lowest = bound.ratio;
  }
  return lowest === Infinity ? 0 : lowest;
}

/**
 * Walks a colour toward the polarity's contrast pole until it clears `minimum`
 * against EVERY bed it can render on. Deterministic: fixed 2% step, fixed cap,
 * pure. The last resort is the pole itself, which always clears.
 */
export function accessibleOnAll(color, beds, polarity, minimum) {
  let candidate = color;
  for (let step = 0; step <= 50; step += 1) {
    if (worstRatio(candidate, beds) >= minimum) return candidate;
    candidate = towardContrast(color, polarity, 0.02 * (step + 1));
  }
  return polarity === "light" ? "#000000" : "#FFFFFF";
}

/**
 * The Reader's fixed neutral chrome, derived from the approved canvas.
 *
 * Every role here is FIXED vocabulary — an owner cannot set any of them — but
 * every one of them is text or a hairline that has to remain legible across the
 * whole accepted colour field, so each is walked to its floor against BOTH the
 * canvas and the derived panel bed it can render on.
 */
export function deriveReaderChrome(background) {
  const polarity = surfacePolarity(background);
  const base = paintBaseColor(background);
  const panel = towardContrast(base, polarity, BED_MIX.panel);
  const elev = towardContrast(base, polarity, BED_MIX.elev);
  const elev2 = towardContrast(base, polarity, BED_MIX.elev2);
  const beds = [base, panel, elev];
  const ink = (mix, floor) => accessibleOnAll(towardContrast(base, polarity, mix), beds, polarity, floor);
  const hairline = polarity === "light" ? "rgba(24, 22, 18, " : "rgba(241, 236, 224, ";
  return Object.freeze({
    polarity,
    panel, elev, elev2,
    tx: ink(TEXT_MIX.tx, TEXT_FLOOR.tx),
    dim: ink(TEXT_MIX.dim, TEXT_FLOOR.dim),
    faint: ink(TEXT_MIX.faint, TEXT_FLOOR.faint),
    bone: ink(TEXT_MIX.bone, TEXT_FLOOR.bone),
    lineXs: `${hairline}${LINE_MIX.xs})`,
    line: `${hairline}${LINE_MIX.base})`,
    lineStrong: `${hairline}${LINE_MIX.strong})`,
  });
}

/**
 * The curator card's derived surface family.
 *
 * The owner sets ONE coordinate — the card background paint. The stats bed, the
 * Share/Edit button beds, every border on the card, the avatar bed, the ink and
 * the focus-safe accent are DERIVED from it, deterministically, so the card
 * stays usable across the entire accepted solid/linear field. None of them is a
 * mutable property and none is ever written back as a Config Core override.
 *
 * Contrast is judged against the WHOLE interpolated field, so a gradient that
 * passes at both declared stops and fails in the middle is still repaired.
 */
export function deriveCuratorSurface(cardPaint) {
  const polarity = surfacePolarity(cardPaint);
  const base = paintBaseColor(cardPaint);
  // Every derived role must clear its floor against the whole paint, not just
  // against its first stop.
  const beds = [cardPaint];
  const ink = accessibleOnAll(towardContrast(base, polarity, TEXT_MIX.tx), beds, polarity, TEXT_FLOOR.tx);
  const dim = accessibleOnAll(towardContrast(base, polarity, TEXT_MIX.dim), beds, polarity, TEXT_FLOOR.dim);
  const hairline = polarity === "light" ? "rgba(24, 22, 18, " : "rgba(255, 255, 255, ";
  return Object.freeze({
    polarity,
    ink,
    dim,
    // A visible edge on the card's own paint: strong enough that a bordered
    // pill never dissolves into the background it sits on.
    line: `${hairline}0.34)`,
    // A bed for the Share / Edit pills and the stats strip. It is a translucent
    // step toward the contrast pole, so it reads as a raised surface on a dark
    // card AND as a recessed one on a light card.
    buttonBed: polarity === "light" ? "rgba(24, 22, 18, 0.05)" : "rgba(255, 255, 255, 0.06)",
    avatarBed: polarity === "light" ? "rgba(24, 22, 18, 0.08)" : "rgba(255, 255, 255, 0.09)",
    accent: accessibleOnAll(towardContrast(base, polarity, 0.5), beds, polarity, 3),
  });
}

/**
 * The topic rail's derived chip family, from the one rail-background coordinate.
 *
 * The owner sets the RAIL, not each chip: chip text, border, hover, and the
 * selected treatment are derived so they stay legible against whatever the rail
 * became. The selected chip additionally carries a non-colour signal in CSS (a
 * check glyph plus `aria-pressed`), so selection never depends on hue alone.
 */
export function deriveTopicRail(railBackground) {
  const polarity = surfacePolarity(railBackground);
  const base = paintBaseColor(railBackground);
  const beds = [railBackground];
  const ink = accessibleOnAll(towardContrast(base, polarity, TEXT_MIX.tx), beds, polarity, TEXT_FLOOR.tx);
  const dim = accessibleOnAll(towardContrast(base, polarity, TEXT_MIX.dim), beds, polarity, TEXT_FLOOR.dim);
  // The selected bed is a decisive step away from the rail so the selection is
  // unmistakable, and its ink is then repaired against that bed specifically.
  const selected = towardContrast(base, polarity, 0.82);
  const selectedInk = accessibleOnAll(
    polarity === "light" ? "#FFFFFF" : "#101010",
    [selected],
    polarity === "light" ? "dark" : "light",
    TEXT_FLOOR.dim,
  );
  const hairline = polarity === "light" ? "rgba(24, 22, 18, " : "rgba(255, 255, 255, ";
  return Object.freeze({
    polarity,
    ink,
    dim,
    line: `${hairline}0.24)`,
    chip: "transparent",
    selected,
    selectedInk,
  });
}

// ── The projection ──────────────────────────────────────────────────────────

const HEX6 = /^#[0-9A-Fa-f]{6}$/;

function requireHex(value, role) {
  if (!HEX6.test(String(value || ""))) {
    throw new Error(`reader token projection: ${role} is not an opaque hex colour`);
  }
  return String(value).toUpperCase();
}

function requireFont(key, role) {
  const stack = READER_FONT_STACKS[key];
  if (!stack) throw new Error(`reader token projection: ${role} names an unknown face "${key}"`);
  return stack;
}

/**
 * @param {object} presentation `{ surfaceKey: { propertyKey: value } }` — already
 *   resolved and validated by a server authority.
 * @param {object} base the contract's canonical base, used for any surface the
 *   resolver did not return.
 * @returns {Record<string,string>} a `--rdz-*` name→value map.
 */
export function projectReaderTokens(presentation, base) {
  const read = (surfaceKey, propertyKey) => {
    const resolved = presentation?.[surfaceKey]?.[propertyKey];
    return resolved === undefined ? base?.[surfaceKey]?.[propertyKey] : resolved;
  };

  const readerBackground = requireHex(read("reader_shell", "readerBackground"), "reader background");
  const mastBackground = requireHex(read("top_mast", "mastBackground"), "mast background");
  const verseTitleColor = requireHex(read("top_mast", "verseTitleColor"), "Verse title colour");
  const displayNameColor = requireHex(read("archive_identity", "displayNameColor"), "archive display-name colour");
  const railBackground = requireHex(read("topic_rail", "railBackground"), "topic rail background");
  const curatorPaint = read("curator_card", "cardBackground");

  const scale = Number(read("archive_identity", "displayNameScale"));
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1) {
    // The cap is a rendering invariant, not a preference: a scale above 1 would
    // let the archive display name outgrow the official Verse title.
    throw new Error("reader token projection: archive display-name scale must be within (0, 1]");
  }

  const chrome = deriveReaderChrome(readerBackground);
  const curator = deriveCuratorSurface(curatorPaint);
  const rail = deriveTopicRail(railBackground);

  // DERIVED CHROME IS DELTA-ONLY.
  //
  // The eleven owner coordinates are always emitted, so "bound and clean" is a
  // provable state. The DERIVED roles are different: they are not coordinates,
  // they exist so an approved background stays readable, and at the contract
  // base the accepted stylesheet literals ARE the truth. Emitting a recomputed
  // ladder there would make a bound-clean archive render subtly differently
  // from an unbound one — the accepted `--rd-dim`/`--rd-faint` are translucent
  // tiers that no opaque derivation reproduces exactly.
  //
  // So each derived family is emitted only when the coordinate that governs it
  // has actually moved off the base. That is what makes a bound-clean Reader
  // visually equivalent to the accepted post-polish base.
  const sameAsBase = (surfaceKey, propertyKey, value) =>
    JSON.stringify(base?.[surfaceKey]?.[propertyKey]) === JSON.stringify(value);
  const chromeMoved = !sameAsBase("reader_shell", "readerBackground", readerBackground);
  const curatorMoved = !sameAsBase("curator_card", "cardBackground", curatorPaint);
  const railMoved = !sameAsBase("topic_rail", "railBackground", railBackground);
  const when = (moved, tokens) => (moved ? tokens : {});

  return {
    // ── Owner coordinates ──
    "--rdz-bg": readerBackground,
    "--rdz-ui-font": requireFont(read("reader_shell", "interfaceFontFamily"), "interface font"),
    "--rdz-mast-bg": mastBackground,
    "--rdz-verse-title": verseTitleColor,
    "--rdz-archive-name-font": requireFont(read("archive_identity", "displayNameFontFamily"), "archive display-name font"),
    "--rdz-archive-name-color": displayNameColor,
    "--rdz-archive-name-scale": String(scale),
    "--rdz-topicrail-bed": railBackground,
    "--rdz-curator-bed": paintToCss(curatorPaint),
    "--rdz-curator-name-font": requireFont(read("curator_card", "curatorNameFontFamily"), "curator display-name font"),
    "--rdz-work-title-font": requireFont(read("works", "workTitleFontFamily"), "work title font"),

    // ── Derived neutral chrome (fixed vocabulary, accessibility only) ──
    ...when(chromeMoved, {
      "--rdz-tx": chrome.tx,
      "--rdz-dim": chrome.dim,
      "--rdz-faint": chrome.faint,
      "--rdz-bone": chrome.bone,
      "--rdz-panel": chrome.panel,
      "--rdz-elev": chrome.elev,
      "--rdz-elev2": chrome.elev2,
      "--rdz-line": chrome.line,
      "--rdz-line-s": chrome.lineStrong,
      "--rdz-line-xs": chrome.lineXs,
    }),

    // ── Derived curator-card surface ──
    ...when(curatorMoved, {
      "--rdz-curator-ink": curator.ink,
      "--rdz-curator-dim": curator.dim,
      "--rdz-curator-line": curator.line,
      "--rdz-curator-btn-bed": curator.buttonBed,
      "--rdz-curator-avatar-bed": curator.avatarBed,
      "--rdz-curator-accent": curator.accent,
    }),

    // ── Derived topic-rail chips ──
    ...when(railMoved, {
      "--rdz-topicrail-ink": rail.ink,
      "--rdz-topicrail-dim": rail.dim,
      "--rdz-topicrail-line": rail.line,
      "--rdz-topicrail-chip": rail.chip,
      "--rdz-topicrail-sel": rail.selected,
      "--rdz-topicrail-sel-ink": rail.selectedInk,
    }),
  };
}
