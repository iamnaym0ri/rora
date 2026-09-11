// Variant Layer — Design Studio DS-R5 — Channel Hub runtime token projection.
//
// RECIPE-OWNED RENDERER KNOWLEDGE. This is the single deterministic translation
// from resolved, contract-validated semantic values to the sanctioned `--sbw-*`
// / `--chdz-*` custom properties the real Switchboard reads. It is NOT contract
// data: no CSS string, selector, class name, URL or module path ever travels
// inside a Shape Contract, and nothing here reads a field the Shape Contract
// parser did not validate first.
//
// Three rules make this safe and reviewable:
//
//  1. COMPLETE FOR A BOUND INSTANCE. Every one of the fourteen owner
//     coordinates is emitted whenever this function runs, including when the
//     resolved value equals the contract base. That is what makes "bound and
//     clean" a real, provable state: the frozen contract base — not whatever
//     literal happens to sit in a stylesheet — is the one presentation truth
//     for a bound Verse. The delta-only projection this replaced could not
//     realize the base values the ledger normalized (the shared island solid
//     and the shared compact bed), because it emitted nothing to realize them
//     with.
//
//     UNBOUND is a different state entirely and never reaches this function:
//     `channelHubPresentationStyle` returns null before calling it, so an
//     unbound Verse still renders the accepted stylesheet literals untouched.
//
//     The DERIVED chrome below stays delta-only. It is not an owner
//     coordinate — it is recipe-fixed neutral vocabulary that exists so an
//     approved light background stays readable — so at the contract base the
//     accepted neutral tiers remain the truth and are left alone.
//
//  2. CLASS-SCOPED. Wide-desktop values and compact values are emitted under
//     separate `--chdz-w-*` / `--chdz-c-*` names. ONE authority — the container
//     query in `switchboard.design.css` — decides which family is live. There
//     is no width in this file, no user-agent test, and no JS/CSS disagreement
//     is possible because JS never picks a class.
//
//  3. DERIVED CHROME IS ACCESSIBILITY ONLY. The neutral chrome (text tiers,
//     hairlines, panel/elevated/sunken, accent) is recipe-FIXED and is derived
//     from an approved background by the one reviewed rule below only when that
//     background is actually overridden. Without this, an owner-approved light
//     background (Porcelain, Terrace, Vellum, Kiosk) would render near-white
//     text on near-white paint. The rule changes no radius, border width,
//     shadow geometry, spacing, layout, motion or message-body typography.

import { paintContrastLowerBound } from "../../logic/valueSchema.mjs";

// ── Reviewed font vocabulary ────────────────────────────────────────────────
//
// This map is the RENDERER CATALOG, not contract data: it says what a declared
// key means in CSS. It is non-normative and participates in no hash, so a key
// that no contract declares is inert here — which is exactly why a face can be
// prepared for review before any contract offers it.
//
// Every family is already loaded by the frontend entry document. The Studio
// downloads, imports, self-hosts and injects nothing, and no entry here may
// ever become a remote URL, an @font-face, or an owner-supplied string.
export const CHANNEL_HUB_FONT_STACKS = Object.freeze({
  archivo: '"Archivo", system-ui, sans-serif',
  cormorantGaramond: '"Cormorant Garamond", "Times New Roman", Georgia, serif',
  ibmPlexMono: '"IBM Plex Mono", ui-monospace, "SFMono-Regular", "Menlo", monospace',
  ibmPlexSans: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  montserrat: '"Montserrat", system-ui, "Segoe UI", sans-serif',
  newsreader: '"Newsreader", Georgia, "Times New Roman", serif',
  spaceGrotesk: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
  spectral: '"Spectral", Georgia, "Times New Roman", serif',
  // Added for the v2 contract. Each is ALREADY loaded by the entry document, so
  // no new network request, no new licence, and no new critical-path byte.
  // A characterful mono, distinct from IBM Plex Mono's neutrality.
  spaceMono: '"Space Mono", ui-monospace, "SFMono-Regular", "Menlo", monospace',
  // Two expressive display faces, offered for the Verse identity role ONLY —
  // the one coordinate this recipe renders at display size (≥24px in every
  // layout). Neither is offered for interface text or for the dense card and
  // channel titles, where they would cost real scanning speed.
  deliusSwashCaps: '"Delius Swash Caps", "Trebuchet MS", system-ui, sans-serif',
  pacifico: '"Pacifico", "Segoe Script", "Brush Script MT", cursive',
});

// Interface text must stay scannable at 11–13px, so the two script-adjacent
// serif display faces are not offered for the UI role.
export const CHANNEL_HUB_UI_FONT_KEYS = Object.freeze([
  "archivo",
  "ibmPlexMono",
  "ibmPlexSans",
  "inter",
  "montserrat",
  "spaceGrotesk",
]);

export const CHANNEL_HUB_DISPLAY_FONT_KEYS = Object.freeze([
  "archivo",
  "cormorantGaramond",
  "ibmPlexMono",
  "ibmPlexSans",
  "inter",
  "montserrat",
  "newsreader",
  "spaceGrotesk",
  "spectral",
]);

// ── v2 vocabularies ─────────────────────────────────────────────────────────
//
// The v1 constants above are FROZEN CONTRACT INPUT — the arrays are copied into
// the v1 contract's normative bytes, so they can never be edited in place. The
// v2 contract declares its own, wider sets, and the split into three reflects
// what each role actually renders:
//
//   UI       11–13px, dense chrome — a face must scan at small sizes
//   DISPLAY  13–18px card and channel titles — still a scanning surface
//   IDENTITY the Verse name alone, ≥24px in every layout — genuinely display,
//            and therefore the one place an expressive face is honest
//
// This is the ONLY structural difference between v1 and v2's font declarations:
// no coordinate is added, no control changes, and every v1 key survives in the
// set its role belongs to, so every existing preset and override stays valid.
export const CHANNEL_HUB_UI_FONT_KEYS_V2 = Object.freeze([
  ...CHANNEL_HUB_UI_FONT_KEYS,
  "spaceMono",
]);

export const CHANNEL_HUB_DISPLAY_FONT_KEYS_V2 = Object.freeze([
  ...CHANNEL_HUB_DISPLAY_FONT_KEYS,
  "spaceMono",
]);

export const CHANNEL_HUB_IDENTITY_FONT_KEYS_V2 = Object.freeze([
  ...CHANNEL_HUB_DISPLAY_FONT_KEYS_V2,
  "deliusSwashCaps",
  "pacifico",
]);

// The canonical accent stays the Verse's runtime accent. Only its ACCESSIBLE
// derivation changes with an overridden bed.
export const CHANNEL_HUB_CANONICAL_ACCENT = "#F07A4B";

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

// Linear sRGB mix. `amount` is the share of `toward`.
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

// The one representative colour for places that need a single value (the focus
// ring, a derived ladder). For a gradient this is its first stop.
export function paintBaseColor(paint) {
  return paintColors(paint)[0] ?? "#000000";
}

function stopList(stops) {
  return stops.map((stop) => `${stop.color} ${+(stop.position * 100).toFixed(4)}%`).join(", ");
}

export function paintToCss(paint) {
  if (typeof paint === "string") return paint;
  if (!paint || typeof paint !== "object") return "transparent";
  if (paint.mode === "solid") return paint.color;
  if (paint.mode === "linear_gradient") {
    return `linear-gradient(${paint.angle}deg, ${stopList(paint.stops)})`;
  }
  const x = +(paint.focalPoint.x * 100).toFixed(4);
  const y = +(paint.focalPoint.y * 100).toFixed(4);
  return `radial-gradient(${paint.shape} at ${x}% ${y}%, ${stopList(paint.stops)})`;
}

// Gradient contrast is NOT computed here. `paintContrastLowerBound` in the
// Shape Contract value schema is the single authority for the conservative
// whole-field bound, and the resolver uses the same function.

/**
 * The fixed recipe rule for the selected / hovered channel-card bed.
 *
 * The accepted production treatment is `linear-gradient(180deg,#151515,#121212)`
 * over a `#0E0E0F` resting card. Expressed as a mix toward white that is
 * exactly 2.9% at the top stop and 1.66% at the bottom, so at the contract base
 * the derived bed reproduces the accepted one to within 1/255 on the blue
 * channel alone — and it now tracks whatever bed the owner chose instead of
 * staying a dark literal on a light theme.
 */
const SELECTED_MIX_TOP = 0.029;
const SELECTED_MIX_BOTTOM = 0.0166;
const HOVER_MIX = 0.029;

function lightenTowardContrast(color, polarity, amount) {
  return mixColor(color, polarity === "light" ? "#000000" : "#FFFFFF", amount);
}

export function deriveCardStateBeds(cardPaint) {
  const polarity = surfacePolarity(cardPaint);
  const shift = (paint, amount) => {
    if (typeof paint === "string") return lightenTowardContrast(paint, polarity, amount);
    if (paint.mode === "solid") {
      return lightenTowardContrast(paint.color, polarity, amount);
    }
    return {
      ...paint,
      stops: paint.stops.map((stop) => ({
        ...stop,
        color: lightenTowardContrast(stop.color, polarity, amount),
      })),
    };
  };
  const top = shift(cardPaint, SELECTED_MIX_TOP);
  const bottom = shift(cardPaint, SELECTED_MIX_BOTTOM);
  const asColor = (value) => (typeof value === "string" ? value : paintBaseColor(value));
  return {
    hover: paintToCss(shift(cardPaint, HOVER_MIX)),
    selected: `linear-gradient(180deg, ${asColor(top)}, ${asColor(bottom)})`,
  };
}

/**
 * The fixed recipe rule for the surfaces the owner ledger declares FIXED but
 * which are nevertheless BEDS — regions that carry text and therefore cannot
 * stay dark literals under a light approved background.
 *
 * "Fixed" in the owner ledger means *not separately mutable*: there is no
 * compact card coordinate and no stage-masthead coordinate, and this rule adds
 * none. It derives each one from an approved background by a single reviewed
 * offset, exactly as the neutral chrome ladder already does. Every ratio is
 * chosen so that at the contract base the derived value reproduces the accepted
 * literal to within 1/255:
 *
 *   compact bed #0C0C0D → wall 0.823% = #0E0E0F · hover 3.7% = #151516
 *                       → selected bottom 2.5% = #121213 (accepted #121212)
 *   stage bed   #101011 → masthead top 0.84% = #121213 (accepted #121212)
 *
 * Without it, a Porcelain or Vellum phone renders its own dark-literal channel
 * cards beneath the light-polarity ink the same preset derives — an
 * unreadable combination the analytic contrast matrix cannot see, because the
 * literal is not a coordinate it certifies.
 */
const FIXED_BED_MIX = Object.freeze({
  wall: 0.00823,
  cardSelectedTop: 0.037,
  cardSelectedBottom: 0.025,
  stageMast: 0.0084,
});

export function deriveFixedBeds(bedColor) {
  const polarity = surfacePolarity(bedColor);
  const shift = (amount) => lightenTowardContrast(bedColor, polarity, amount);
  return Object.freeze({
    wall: shift(FIXED_BED_MIX.wall),
    cardSelected: `linear-gradient(180deg, ${shift(FIXED_BED_MIX.cardSelectedTop)}, `
      + `${shift(FIXED_BED_MIX.cardSelectedBottom)})`,
    stageMast: `linear-gradient(180deg, ${shift(FIXED_BED_MIX.stageMast)}, ${bedColor})`,
  });
}

// ── Reviewed chrome ladders ─────────────────────────────────────────────────
//
// Polarity is decided once per bed. The threshold sits between the darkest
// approved light bed and the lightest approved dark bed with a wide margin, so
// no owner-approved value lands ambiguously.
export const SURFACE_POLARITY_THRESHOLD = 0.18;

export function surfacePolarity(paintOrColor) {
  const colors = paintColors(paintOrColor);
  if (colors.length === 0) return "dark";
  const average = colors.reduce((total, color) => total + relativeLuminance(color), 0)
    / colors.length;
  return average >= SURFACE_POLARITY_THRESHOLD ? "light" : "dark";
}

const TEXT_LADDERS = Object.freeze({
  dark: Object.freeze({
    text: "#EAEDF3",
    dim: "#A3ABBA",
    mute: "#9298AB",
    faint: "#878EA1",
  }),
  light: Object.freeze({
    text: "#14161A",
    dim: "#43474F",
    mute: "#555A63",
    faint: "#666B75",
  }),
});

// The recipe's FIXED semantic status hues (switchboard.tokens.css). They are not
// coordinates and the owner cannot set them — but they are TEXT and marks, and
// every one of them was tuned against a near-black bed. On an owner-approved
// light background they fall to 1.4–3.0:1, which the analytic coordinate matrix
// cannot see because none of them is a coordinate it certifies. They are
// therefore walked to the 4.5:1 text floor by the same reviewed rule as the
// neutral tiers, and only when a bed actually moves: on every dark preset each
// one already clears its floor, so the emitted value is identical and no token
// is written at all.
export const CHANNEL_HUB_SEMANTIC_HUES = Object.freeze({
  live: "#84D6A4",
  gold: "#DCAB5E",
  rose: "#D0708A",
  iris: "#9AA0EC",
  danger: "#E0616E",
});

// The largest wash alpha the recipe paints behind a status hue
// (`--sbw-*-wash` is 0.12; the policy and media chips use 0.10).
const HUE_WASH_ALPHA = 0.12;

const CHROME_MIX = Object.freeze({
  lineSoft: 0.06,
  line: 0.12,
  lineStrong: 0.2,
  panel: 0.05,
  elevated: 0.09,
  sunken: 0.16,
});

// The guaranteed whole-field bound is owned by the Shape Contract value schema
// and used by the resolver. Importing it keeps ONE contrast implementation: a
// second copy here would be a drift risk, and a gradient judged by its declared
// stops alone is unsound.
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
 * Walks a colour toward the class's contrast pole until it clears `minimum`
 * against EVERY bed it can render on. Deterministic: fixed 2% step, fixed cap,
 * pure. The last resort is the pole itself, which always clears.
 */
export function accessibleOnAll(color, beds, polarity, minimum) {
  let candidate = color;
  for (let step = 0; step <= 50; step += 1) {
    if (worstRatio(candidate, beds) >= minimum) return candidate;
    candidate = lightenTowardContrast(color, polarity, 0.02 * (step + 1));
  }
  return polarity === "light" ? "#000000" : "#FFFFFF";
}

export function accessibleAccent(accent, beds, minimum = 3) {
  const list = Array.isArray(beds) ? beds : [beds];
  return accessibleOnAll(accent, list, surfacePolarity(list[0]), minimum);
}

// ── Functional signal distinction ───────────────────────────────────────────
//
// The unread marker is a FILLED alert pill carrying its own ink. It is the one
// semantic signal in this recipe whose colour is a fixed recipe literal painted
// directly on a bed the OWNER chooses, so it is the one signal an owner can
// break without touching it:
//
//   · pick a near-identical red card bed and the pill stops reading as a mark
//     at all — the exact "highlight disappears into its background" failure;
//   · pick any light bed and `#E0616E` falls toward the non-text floor.
//
// The analytic coordinate matrix cannot see either, because the pill's fill is
// not a coordinate it certifies. The rule below is therefore two-sided, and
// that is why the pill could not simply join the text ladder: walking the fill
// toward the contrast pole the way a text tier walks would darken the pill
// until its own near-black ink stopped reading ON it. So the fill is held to
// the reviewed NON-TEXT floor against every bed it can appear on, and the ink
// is then re-derived against whatever fill that produced.
//
// Colour is never the only cue: the pill keeps its shape, its border, its halo
// ring and its numeric count, all of which are untouched here.
export const CHANNEL_HUB_UNREAD_FILL = "#E0616E";
export const CHANNEL_HUB_UNREAD_INK = "#1A0C0F";
// WCAG 2.2 non-text contrast (1.4.11) for a UI component that must be
// identifiable; the ink on top of it is ordinary text and keeps the text floor.
export const SIGNAL_DISTINCTION_FLOOR = 3;
const SIGNAL_INK_FLOOR = 4.5;

export function deriveUnreadMark(beds, { fill = CHANNEL_HUB_UNREAD_FILL, ink = CHANNEL_HUB_UNREAD_INK } = {}) {
  const list = Array.isArray(beds) ? beds : [beds];
  const polarity = surfacePolarity(list[0]);
  const accessibleFill = accessibleOnAll(fill, list, polarity, SIGNAL_DISTINCTION_FLOOR);
  // The ink reads on the pill, not on the Verse, so its polarity is the pill's.
  const inkPolarity = surfacePolarity(accessibleFill);
  const accessibleInk = accessibleOnAll(ink, [accessibleFill], inkPolarity, SIGNAL_INK_FLOOR);
  return Object.freeze({ fill: accessibleFill, ink: accessibleInk });
}

/**
 * The complete derived chrome for one presentation class.
 *
 * `beds` is every approved background the class actually renders text on — for
 * wide desktop the hub, Floor, card, stage and island; for compact the shared
 * background and the island. The reviewed ladder is the STARTING point, and
 * each tier is then walked toward the contrast pole until it clears its floor
 * against the worst of those beds, so no owner-approved combination can ship a
 * quiet tier that only *usually* reads.
 *
 * Structural values (hairlines, panel, elevated, sunken) anchor on the first
 * bed, which is the class's dominant surface.
 */
export function deriveChrome(beds, accent = CHANNEL_HUB_CANONICAL_ACCENT) {
  const list = Array.isArray(beds) ? beds : [beds];
  const polarity = surfacePolarity(list[0]);
  const anchor = paintBaseColor(list[0]);
  const pole = polarity === "light" ? "#000000" : "#FFFFFF";
  const ladder = TEXT_LADDERS[polarity];

  // The STRUCTURAL tiers are computed first, because they are themselves beds:
  // a panel, an elevated card and a recessed well all carry text. Judging a text
  // tier against the approved backgrounds alone is unsound — it passes against a
  // white stage and then renders on the #E8E8E8 elevated tier the same rule just
  // produced. Every derived bed therefore joins the list a text colour must
  // clear. Anchoring stays on the first bed, the class's dominant surface.
  const panel = mixColor(anchor, pole, CHROME_MIX.panel);
  const elevated = mixColor(anchor, pole, CHROME_MIX.elevated);
  // The sunken tier always moves AWAY from the pole so it stays a recess.
  const sunken = mixColor(anchor, polarity === "light" ? "#FFFFFF" : "#000000", CHROME_MIX.sunken);
  const textBeds = [...list, panel, elevated, sunken];

  const readable = (color) => accessibleOnAll(color, textBeds, polarity, 4.5);
  // The accent is a TEXT colour in this recipe (unread counts, room totals, the
  // active ribbon chip name, avatar initials), not only a mark, so it is held to
  // the 4.5:1 text floor rather than the 3:1 non-text floor. `#F07A4B` already
  // clears 4.5:1 on every approved dark bed, so no dark preset moves.
  const accessible = accessibleOnAll(accent, textBeds, polarity, 4.5);
  const [r, g, b] = channels(accessible);
  return Object.freeze({
    text: readable(ladder.text),
    textDim: readable(ladder.dim),
    textMute: readable(ladder.mute),
    textFaint: readable(ladder.faint),
    lineSoft: mixColor(anchor, pole, CHROME_MIX.lineSoft),
    line: mixColor(anchor, pole, CHROME_MIX.line),
    lineStrong: mixColor(anchor, pole, CHROME_MIX.lineStrong),
    panel,
    elevated,
    sunken,
    accent: accessible,
    accentDim: mixColor(accessible, anchor, 0.55),
    accentWash: `rgba(${r}, ${g}, ${b}, 0.12)`,
    frame: polarity === "light" ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)",
    // Each status hue is painted on a 10–12% wash OF ITSELF (the policy chip,
    // the media chip, the presence pill, the unread count). That wash tints the
    // bed toward the hue, which is exactly the direction that costs contrast, so
    // the composite is modelled rather than assumed away: the hue must clear its
    // floor on every bed AND on its own wash over every bed.
    hues: Object.freeze(Object.fromEntries(
      Object.entries(CHANNEL_HUB_SEMANTIC_HUES).map(([key, hue]) => [
        key,
        accessibleOnAll(
          hue,
          [...textBeds, ...textBeds.map((bed) => mixColor(paintBaseColor(bed), hue, HUE_WASH_ALPHA))],
          polarity,
          4.5,
        ),
      ]),
    )),
  });
}

// ── Projection ──────────────────────────────────────────────────────────────

const WIDE_BED_KEYS = Object.freeze([
  "verse_shell.hubBackground",
  "floor.floorBackground",
  "channel_node.cardBackground",
  "stage.stageBackground",
]);

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function read(map, surfaceKey, propertyKey) {
  return map?.[surfaceKey]?.[propertyKey];
}

function chromeTokens(prefix, chrome, accent) {
  // The accent is the VERSE's, not the recipe's: it reaches the Switchboard
  // through `--sbw-runtime-accent`. It is overridden here only when the derived
  // accessible value actually differs — i.e. only when an approved background
  // would otherwise render the Verse's own accent unreadable. Every dark preset
  // leaves it alone entirely.
  const accentTokens = chrome.accent === accent ? {} : {
    [`${prefix}accent`]: chrome.accent,
    [`${prefix}accent-dim`]: chrome.accentDim,
    [`${prefix}accent-wash`]: chrome.accentWash,
  };
  // A semantic hue that already clears its floor on this class's beds emits
  // nothing, so the accepted status vocabulary is untouched on every dark theme.
  const hueTokens = {};
  for (const [key, hue] of Object.entries(CHANNEL_HUB_SEMANTIC_HUES)) {
    if (chrome.hues[key] !== hue) hueTokens[`${prefix}${key}`] = chrome.hues[key];
  }
  return {
    ...accentTokens,
    ...hueTokens,
    [`${prefix}text`]: chrome.text,
    [`${prefix}text-dim`]: chrome.textDim,
    [`${prefix}text-mute`]: chrome.textMute,
    [`${prefix}text-faint`]: chrome.textFaint,
    [`${prefix}line-soft`]: chrome.lineSoft,
    [`${prefix}line`]: chrome.line,
    [`${prefix}line-strong`]: chrome.lineStrong,
    [`${prefix}panel`]: chrome.panel,
    [`${prefix}elevated`]: chrome.elevated,
    [`${prefix}sunken`]: chrome.sunken,
    [`${prefix}frame`]: chrome.frame,
  };
}

// Every coordinate the projection must find. A bound instance whose resolved
// map is missing one is a broken projection, not a partial theme: it throws
// here and the caller renders the accepted presentation instead of half of one.
export const CHANNEL_HUB_PROJECTED_COORDINATES = Object.freeze([
  "verse_shell.hubBackground",
  "verse_shell.compactBackground",
  "verse_shell.interfaceFontFamily",
  "domain_mast.verseTitleFontFamily",
  "domain_mast.verseTitleColor",
  "floor.floorBackground",
  "channel_node.cardBackground",
  "channel_node.cardTitleFontFamily",
  "channel_node.cardTitleSize",
  "channel_node.cardTitleColor",
  "stage.stageBackground",
  "stage.channelTitleFontFamily",
  "stage.channelTitleColor",
  "context_pane.islandBackground",
]);

function fontStack(key) {
  const stack = CHANNEL_HUB_FONT_STACKS[key];
  if (typeof stack !== "string") {
    throw new Error(`Channel Hub projection: unreviewed font key "${key}".`);
  }
  return stack;
}

/**
 * Projects a resolved `{ surfaceKey: { propertyKey: value } }` map into CSS
 * custom properties.
 *
 * Calling this function means "this Verse is BOUND": all fourteen owner
 * coordinates are emitted, so the frozen contract base is realized even when no
 * durable override exists. An unbound Verse never gets here.
 *
 * Pure and deterministic: identical input always yields a byte-identical,
 * key-sorted result.
 *
 * @param {object} resolved resolved semantic values, contract-validated
 * @param {object} base     the contract's recipe base values
 * @param {object} options  `{ accent }` — the Verse's runtime accent
 */
export function projectChannelHubTokens(resolved, base, { accent = CHANNEL_HUB_CANONICAL_ACCENT } = {}) {
  const tokens = {};
  const diverges = (surfaceKey, propertyKey) =>
    !sameValue(read(resolved, surfaceKey, propertyKey), read(base, surfaceKey, propertyKey));
  const value = (surfaceKey, propertyKey) => read(resolved, surfaceKey, propertyKey);

  for (const coordinate of CHANNEL_HUB_PROJECTED_COORDINATES) {
    const [surfaceKey, propertyKey] = coordinate.split(".");
    if (value(surfaceKey, propertyKey) === undefined) {
      throw new Error(`Channel Hub projection: missing coordinate "${coordinate}".`);
    }
  }

  // ── Wide desktop ──────────────────────────────────────────────────────────
  const hub = value("verse_shell", "hubBackground");
  const floor = value("floor", "floorBackground");
  const stage = value("stage", "stageBackground");
  tokens["--chdz-w-hub"] = paintToCss(hub);
  tokens["--chdz-w-floor"] = paintToCss(floor);
  tokens["--chdz-w-stage"] = paintToCss(stage);
  // The single representative colour of each wide bed, for the places that
  // cannot take a paint: a focus-ring gap, a hairline, a dot halo, a border.
  tokens["--chdz-w-hub-color"] = paintBaseColor(hub);
  tokens["--chdz-w-floor-color"] = paintBaseColor(floor);
  tokens["--chdz-w-stage-color"] = paintBaseColor(stage);
  tokens["--chdz-w-stage-mast"] = deriveFixedBeds(paintBaseColor(stage)).stageMast;
  {
    const card = value("channel_node", "cardBackground");
    const beds = deriveCardStateBeds(card);
    tokens["--chdz-w-card"] = paintToCss(card);
    tokens["--chdz-w-card-hover"] = beds.hover;
    tokens["--chdz-w-card-selected"] = beds.selected;
    // The unread mark sits on the card corner and is ringed by the Floor, so it
    // must stay identifiable on BOTH. Only STRUCTURED paint values are passed:
    // `deriveCardStateBeds` returns serialized CSS, which the analytic bound
    // cannot read and would fail closed on, silently walking the mark to a pole.
    // The selected bed is a ≤3.7% shift of the card and cannot change the
    // verdict, so the card itself is the sound representative. Emitted only when
    // the mark actually moves, so every dark theme and the contract base leave
    // the accepted pill untouched.
    const mark = deriveUnreadMark([card, floor]);
    if (mark.fill !== CHANNEL_HUB_UNREAD_FILL) tokens["--chdz-w-unread"] = mark.fill;
    if (mark.ink !== CHANNEL_HUB_UNREAD_INK) tokens["--chdz-w-unread-ink"] = mark.ink;
  }
  tokens["--chdz-w-card-title-font"] = fontStack(value("channel_node", "cardTitleFontFamily"));
  tokens["--chdz-w-card-title-size"] = `${value("channel_node", "cardTitleSize")}px`;
  tokens["--chdz-w-card-title-color"] = value("channel_node", "cardTitleColor");

  // ── Compact ───────────────────────────────────────────────────────────────
  // C-01 is the one mutable compact coordinate. The Floor / ribbon / card beds
  // stay FIXED recipe presentation and are derived from it by the reviewed
  // offsets above, so "fixed" never means "dark under light ink".
  const compactBed = value("verse_shell", "compactBackground");
  const compactBeds = deriveFixedBeds(compactBed);
  tokens["--chdz-c-bg"] = compactBed;
  tokens["--chdz-c-wall"] = compactBeds.wall;
  tokens["--chdz-c-card-selected"] = compactBeds.cardSelected;
  tokens["--chdz-c-stage-mast"] = compactBeds.stageMast;
  {
    const mark = deriveUnreadMark([compactBeds.wall, compactBed]);
    if (mark.fill !== CHANNEL_HUB_UNREAD_FILL) tokens["--chdz-c-unread"] = mark.fill;
    if (mark.ink !== CHANNEL_HUB_UNREAD_INK) tokens["--chdz-c-unread-ink"] = mark.ink;
  }

  // ── All layouts ───────────────────────────────────────────────────────────
  tokens["--chdz-ui-font"] = fontStack(value("verse_shell", "interfaceFontFamily"));
  tokens["--chdz-verse-title-font"] = fontStack(value("domain_mast", "verseTitleFontFamily"));
  tokens["--chdz-verse-title-color"] = value("domain_mast", "verseTitleColor");
  tokens["--chdz-channel-title-font"] = fontStack(value("stage", "channelTitleFontFamily"));
  tokens["--chdz-channel-title-color"] = value("stage", "channelTitleColor");
  tokens["--chdz-island"] = value("context_pane", "islandBackground");

  // ── Derived chrome, only where a bed actually moved ────────────────────────
  // The island is an all-layout surface, so it belongs to BOTH class ladders:
  // a tier that reads on the stage but not on the island would still ship an
  // unreadable pane.
  const island = value("context_pane", "islandBackground");
  const islandMoved = diverges("context_pane", "islandBackground");
  if (islandMoved || WIDE_BED_KEYS.some((coordinate) => {
    const [surfaceKey, propertyKey] = coordinate.split(".");
    return diverges(surfaceKey, propertyKey);
  })) {
    const beds = [
      value("stage", "stageBackground"),
      value("verse_shell", "hubBackground"),
      value("floor", "floorBackground"),
      value("channel_node", "cardBackground"),
      island,
    ];
    Object.assign(tokens, chromeTokens("--chdz-w-", deriveChrome(beds, accent), accent));
  }
  if (islandMoved || diverges("verse_shell", "compactBackground")) {
    const beds = [value("verse_shell", "compactBackground"), island];
    Object.assign(tokens, chromeTokens("--chdz-c-", deriveChrome(beds, accent), accent));
  }

  const sorted = {};
  for (const key of Object.keys(tokens).sort()) sorted[key] = tokens[key];
  return Object.freeze(sorted);
}

export function tokensToCssText(tokens) {
  return Object.entries(tokens).map(([key, value]) => `${key}: ${value};`).join(" ");
}
