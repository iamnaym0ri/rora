// Rewrites achromatic colour literals in the chrome stylesheets to theme tokens.
//
// This is the bulk of the light-theme migration: ~2,000 rgba() literals whose
// meaning is "lift off the surface" or "cast a shadow", both of which have to
// invert or soften when the interface inverts.
//
// It is property-aware because the same literal means different things in
// different declarations, and picking the wrong ladder is what produces the
// classic broken light theme:
//
//   border-color: rgba(255,255,255,.1)  -> edge ladder   (parity: stay visible)
//   background:   rgba(255,255,255,.06) -> ink ladder    (compressed: stay quiet)
//   color:        rgba(255,255,255,.92) -> ink ladder    (near 1:1: stay legible)
//   box-shadow:   rgba(0,0,0,.45)       -> shade ladder  (soften, never flip)
//   box-shadow:   rgba(255,255,255,.2)  -> LEFT ALONE    (a glow, not a surface)
//
// And context-aware for the one case that silently breaks: white text sitting
// on a chromatic background. `.btn { background: var(--main-accent); color:
// rgba(255,255,255,.92) }` must keep white text — flipping it puts near-black
// text on a saturated blue button. Any block that paints itself a non-
// achromatic background is therefore left alone for its foreground properties.
//
// Run: node scripts/migrateThemeTokens.mjs [--apply] [file ...]
// Without --apply it reports what it would change and writes nothing.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../src");

const DEFAULT_FILES = [
  "index.css",
  "main/main.css",
  "main/mainShell.css",
  "main/mainStage.css",
  "App.css",
  "verseNav.css",
  "components/LoadingState.css",
  "components/BackerBadge.css",
  "main/moderation/moderation.css",
  "components/threadActions/threadActions.css",
];

/* Properties whose achromatic value is a LINE. */
const EDGE_PROPS = /^(border|border-(top|right|bottom|left|block|inline)(-(start|end))?)(-color)?$|^outline(-color)?$|^column-rule(-color)?$|^border-color$/;
/* Properties whose achromatic value is TEXT. Held to contrast parity, not
   compressed — a reader does not want the light theme to be airier. */
const TEXT_PROPS = /^(color|fill|stroke|caret-color|text-decoration-color|-webkit-text-fill-color|scrollbar-color)$/;
/* Properties whose achromatic value is a FILL. Compressed; see the generator. */
const INK_PROPS = /^(background|background-color|background-image|accent-color)$/;

/* A local custom property is a token in its own right, so its ladder is chosen
   from what the author named it rather than from the property syntax. These
   definitions matter disproportionately: one of them feeds many rules. */
const CUSTOM_EDGE = /(border|line|outline|rule|divider|stroke|edge|hairline)/i;
const CUSTOM_SHADE = /shadow/i;
/* Local properties that hold TEXT colour. A name like --vmw-muted says nothing
   about how it is used, so these were first routed as fills — onto the surface
   mirror, where a soft near-white becomes a soft near-white GREY: 1.9:1 captions
   on a light card. Listed by name, from a scan of which custom properties are
   consumed by `color:` (see the refinement report); a generic "-text" suffix is
   recognised too. */
const CUSTOM_TEXT = /^--(vmw-(muted|soft)|recipe-accent|[a-z0-9-]*-text(-[a-z0-9]+)?)$/i;
/* Properties whose achromatic value is a SHADOW. */
const SHADOW_PROPS = /^(box-shadow|text-shadow|filter|-webkit-box-shadow|backdrop-filter)$/;

/* Selectors owned by a Verse's own design — never chrome-themed. */
const VERSE_SELECTOR = /\.verse-surface|\.vs-root|\.av-phone|\.rora-verse-runtime/;

/* Selectors that carry CONTENT rather than platform chrome, and are left
   entirely alone — not even their text or borders.
 *
 * The distinction is not visible in the properties. These two rules are the
 * same shape and mean opposite things:
 *
 *   .main-top-left          background: rgba(0,0,0,.35)  blur(11px)
 *   .main-slot-edit-trigger background: rgba(0,0,0,.48)  blur(6px)
 *
 * The first is the platform's own glass bar and should follow the theme. The
 * second floats over a picture somebody uploaded: flip it and a white wash
 * lands on their image, and the light icon on top of it stops being readable.
 * Only the selector says which is which.
 *
 * "Left entirely alone" rather than "fills only" is deliberate. A caption over
 * a photo is white because the photo is behind it, not because the app is dark,
 * so flipping its text would be just as wrong as flipping its background. Where
 * content legitimately follows the platform it does so by inheriting `color`
 * or by using a --main-* alias, and both of those still adapt. */
/* Note what is NOT here: .main-feed, .main-composer and .main-myverses. Those
   are the frames the platform draws AROUND content — the feed column, the
   composer surface, the verse-card grid — and they follow the platform theme.
   Only what sits inside them is content. Excluding a frame leaves it dark while
   its own heading, which comes from --main-text, turns dark with the theme:
   dark on dark, which is how "Joined Verse Feed" became unreadable. */
/* REVISED after the first light theme shipped half-flipped.
 *
 * The first list matched by FAMILY — every `.main-slot*`, `.main-media*`,
 * `.vf-*`, anything with "avatar" in its name — and that was too coarse in two
 * directions at once:
 *
 *   It froze platform chrome. The shared button rule (`.main-icon-btn, …,
 *   .main-slot-edit-actions button`) matched on its last selector, so every
 *   icon button kept a #0d0d0d ground while its icon, which inherits
 *   --main-text, turned dark: black discs with invisible glyphs. Avatar
 *   fallbacks, the feed tile frame and the slot editor went the same way.
 *
 *   And a frozen ground never froze the text on it. Text reaches a block by
 *   inheritance and through --main-* aliases, neither of which a selector list
 *   can stop, so "left alone" really meant "dark ground, flipped text".
 *
 * So the job is split. What truly sits on a picture is declared an ON-MEDIA
 * ISLAND in theme.css, which re-asserts the dark tokens for everything inside
 * it — that is what actually keeps text and ground together. This list is now
 * only the literal-preservation half of that: selectors that live on or inside
 * media, where a literal should stay a literal. Everything else is chrome and
 * is tokenised. Tokenising something that turns out to sit inside an island is
 * harmless (the island resolves the token dark); failing to tokenise chrome is
 * the bug. When in doubt, leave it off this list. */
const CONTENT_SELECTOR = new RegExp([
  "\\.shared-post",                 // the post viewer and its overlays
  "\\.main-slot-badge",             // unread badge pinned to a cover
  "\\.main-media-carousel",         // arrows / counter over a post's media
  "\\.main-media-asset",            // the media element and its letterbox
  "\\.main-media-like-burst",
  "\\.main-media-empty",
  "\\.main-media-tile-media",       // the media frame inside a feed tile
  "\\.main-media-grid",
  "\\.main-hero",                   // hero art and everything laid over it
  "\\.main-browse-hero",
  "\\.main-aesthetic",              // the built-in aesthetic verse's own look
  "\\.vf-hero", "\\.vf-cockpit-slot", "\\.vf-cockpit-aesthetic", "\\.vf-rec",
  "\\.main-vc-participant",         // call-stage tiles
  // Anything painting or overlaying a picture, whatever family it sits in.
  "cover", "wallpaper", "thumb", "banner", "artwork", "bg-stack",
].join("|"));

/* Alpha as a token suffix: 0.08 -> a08, 0.065 -> a065, 1 -> a1.
   Opaque is spelled "a1", not "a10": padding it to two digits would collide
   with the 0.10 step and silently repaint an opaque tone at 10%. */
const suffix = (a) => {
  const n = Number(Number(a).toFixed(3));
  if (n === 1) return "a1";
  return `a${String(n).replace(/^0\./, "").padEnd(2, "0")}`;
};

/* Only genuinely translucent values are tokenised.
   alpha 0 is invisible — it has no polarity to flip, and the ladder does not
   define a step for it (a00 would be a dangling token, breaking the gradient
   stop it sits in).
   alpha 1 is opaque; worse, suffix(1) formats to "a10", which collides with the
   0.10 step and would silently repaint an opaque fill at 10%. Both are left as
   literals. */
const isTranslucent = (a) => {
  const n = Number(a);
  return Number.isFinite(n) && n > 0 && n < 1;
};

const WHITE = /rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([0-9.]+)\s*\)/g;
const BLACK = /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([0-9.]+)\s*\)/g;

/** Replace only the translucent matches, counting how many were converted. */
function swap(value, re, build) {
  let n = 0;
  const out = value.replace(re, (whole, a) => {
    if (!isTranslucent(a)) return whole;
    n += 1;
    return build(a);
  });
  return { out, n };
}

/* Near-greys carry polarity too — rgba(10,10,12,.92) is a dark panel, and
   rgba(247,250,255,.98) is near-white text. Each distinct literal has its own
   generated token (see generateThemeLadder.mjs), whose light counterpart is its
   luminance mirrored back into the light palette. Unlike the white/black
   ladders there is no ink/edge/shade split: the mapping depends only on the
   tone itself, not on the property using it. */
const TONE = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)/g;
/* 30, not 0: Rora's neutrals carry a cool tint (rgb(232,238,250) muted text,
   rgb(15,23,42) dark surfaces) and are functionally white and black. Brand
   colours sit at 46+, so the cut is unambiguous. See generateThemeLadder.mjs. */
const isNearGrey = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) <= 30;

const HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi;

const toneToken = (r, g, b, a, family = "tone") =>
  `var(--rora-${family}-${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}-${suffix(a)})`;

/* Chromatic TEXT gets a hue token so it can be darkened for a light page while
   keeping its identity; chromatic fills keep their literal, since a solid brand
   background works on either ground. Only reached when the block does not paint
   itself a brand colour — white-on-accent is handled before this. */
function swapHues(value) {
  let n = 0;
  const bump = (r, g, b, a) => {
    n += 1;
    return `var(--rora-hue-${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}-${suffix(a)})`;
  };
  let out = value.replace(TONE, (whole, rs, gs, bs, as) => {
    const r = Number(rs); const g = Number(gs); const b = Number(bs);
    const a = as === undefined ? 1 : Number(as);
    if (isNearGrey(r, g, b)) return whole;
    if (!(a > 0 && a <= 1)) return whole;
    return bump(r, g, b, a);
  });
  out = out.replace(HEX, (whole, h) => {
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
    if (isNearGrey(r, g, b)) return whole;
    return bump(r, g, b, 1);
  });
  return { out, n };
}

function swapTones(value, family = "tone") {
  let n = 0;
  let out = value.replace(
    /var\(--rora-(?:tone|tonetype)-([0-9a-f]{6}-a[0-9]+)\)/g,
    `var(--rora-${family}-$1)`,
  ).replace(TONE, (whole, rs, gs, bs, as) => {
    const r = Number(rs); const g = Number(gs); const b = Number(bs);
    const a = as === undefined ? 1 : Number(as);
    // Pure white/black are the ladders' job; anything chromatic keeps its hue.
    if ((r === 255 && g === 255 && b === 255) || (r === 0 && g === 0 && b === 0)) return whole;
    if (!isNearGrey(r, g, b)) return whole;
    if (!(a > 0 && a <= 1)) return whole;
    n += 1;
    return toneToken(r, g, b, a, family);
  });
  // Opaque hex greys — #fff, #000, #030405 — are the same polarity problem in
  // another notation, and by volume the biggest remaining one.
  out = out.replace(HEX, (whole, h) => {
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
    if (!isNearGrey(r, g, b)) return whole;
    n += 1;
    return toneToken(r, g, b, 1, family);
  });
  return { out, n };
}

/* How opaque a brand-coloured background must be before it actually carries
   white text.

   A solid pink button does. A 16% pink *tint* does not — at that alpha the
   surface behind it is still the page, so white text on it lands at 1.29:1 and
   the label disappears. Judging a background by hue alone and ignoring its
   alpha is the mistake: it keeps foregrounds white over what is, visually,
   just the page. Above this threshold the fill dominates and white stays;
   below it the foreground follows the page polarity like any other. */
const OPAQUE_ENOUGH_FOR_WHITE_TEXT = 0.5;

/**
 * True when a declaration block paints itself a chromatic background, meaning
 * its foreground colours are sitting on brand colour rather than on a themed
 * surface and must not be flipped.
 */
function hasChromaticBackground(body) {
  const decls = body.match(/(^|;)\s*background(-color|-image)?\s*:[^;]+/g) || [];
  for (const d of decls) {
    const value = d.slice(d.indexOf(":") + 1);
    // An accent/brand custom property, or any hex/rgb that is not grey.
    // A brand token by name — but not its softened variant. `--main-accent-soft`
    // is an 18% tint of the accent, so it behaves like the tints above.
    if (/var\(\s*--[a-z0-9-]*(accent|brand|danger|success|warn|error|gold|purple|pink|blue|green|red)/i.test(value)
      && !/var\(\s*--[a-z0-9-]*(soft|tint|subtle|ghost|wash|faint)/i.test(value)) return true;
    for (const hex of value.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi) || []) {
      const h = hex.length === 4
        ? hex.slice(1).split("").map((c) => c + c).join("")
        : hex.slice(1);
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      if (!isNearGrey(r, g, b)) return true; // a real brand colour, not a tinted neutral
    }
    for (const m of value.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?/g)) {
      const [r, g, b] = [m[1], m[2], m[3]].map(Number);
      const alpha = m[4] === undefined ? 1 : Number(m[4]);
      if (isNearGrey(r, g, b)) continue;
      if (alpha < OPAQUE_ENOUGH_FOR_WHITE_TEXT) continue; // a tint, not a fill
      return true;
    }
  }
  return false;
}

const stats = {
  edge: 0, ink: 0, type: 0, shade: 0, veil: 0, tone: 0, hue: 0,
  skipGlow: 0, skipChromatic: 0, skipVerse: 0, skipContent: 0, skipProp: 0,
};
const skippedProps = new Map();

/* True when a block paints a ground dark and solid enough to carry light text.
   That is what separates a control floating over an uploaded picture from a
   transparent card sitting on the platform's own surface. */
function paintsDarkGround(body) {
  for (const d of body.match(/(^|;)\s*background(-color|-image)?\s*:[^;]+/g) || []) {
    for (const m of d.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?/g)) {
      const [r, g, b] = [m[1], m[2], m[3]].map(Number);
      const a = m[4] === undefined ? 1 : Number(m[4]);
      const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (luminance < 0.35 && a >= 0.3) return true;
    }
    for (const hex of d.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi) || []) {
      const h = hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1);
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      if ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.35) return true;
    }
  }
  return false;
}

function migrateBlock(selector, body) {
  if (VERSE_SELECTOR.test(selector)) {
    const n = (body.match(WHITE) || []).length + (body.match(BLACK) || []).length;
    stats.skipVerse += n;
    return body;
  }
  /* A grouped selector is content only if EVERY member is. One on-media member
     in a list of chrome — `.main-icon-btn, …, .main-browse-hero-actions button`
     — used to freeze the whole rule, which is how every icon button in the
     shell kept a black ground under a theme-flipped icon. Tokenising the mixed
     rule is safe for the on-media member too: it sits inside an island, where
     the token resolves to its dark value anyway. */
  const members = selector.split(",").map((part) => part.trim()).filter(Boolean);
  if (members.length > 0 && members.every((part) => CONTENT_SELECTOR.test(part))) {
    // Content keeps its own surface, always. Its TEXT depends on what that
    // surface is:
    //
    //   paints a dark ground  -> a control floating over somebody's picture.
    //                            The ground stays dark, so its light text is
    //                            still right. Change nothing.
    //   paints no ground      -> it is sitting on whatever the platform drew
    //                            behind it, and the platform just turned light.
    //                            Near-white text there is invisible, so the
    //                            text adapts while the fills stay put.
    if (paintsDarkGround(body)) {
      stats.skipContent += (body.match(WHITE) || []).length + (body.match(BLACK) || []).length;
      return body;
    }
    return body.replace(/([-a-zA-Z]+)\s*:\s*([^;]+)/g, (decl, prop, value) => {
      const p = prop.toLowerCase();
      if (!TEXT_PROPS.test(p) && !EDGE_PROPS.test(p)) {
        stats.skipContent += (value.match(WHITE) || []).length + (value.match(BLACK) || []).length;
        return decl;
      }
      const ladder = EDGE_PROPS.test(p) ? "edge" : "type";
      const w = swap(value, WHITE, (a) => `var(--rora-${ladder}-${suffix(a)})`);
      const t = swapTones(w.out, ladder === "type" ? "tonetype" : "tone");
      const h = ladder === "type" ? swapHues(t.out) : { out: t.out, n: 0 };
      stats[ladder] += w.n; stats.tone += t.n; stats.hue += h.n;
      return `${prop}: ${h.out}`;
    });
  }
  const chromatic = hasChromaticBackground(body);

  // Walk declarations so each literal is judged by the property it belongs to.
  return body.replace(/([-a-zA-Z]+)\s*:\s*([^;]+)/g, (decl, prop, value) => {
    const p = prop.toLowerCase();

    /* Apply a white ladder, the black VEIL ladder, and tones.
       Black reached here through a background/border/colour declaration, not a
       shadow one — so it is a darkening fill, and it has to flip. A scrim that
       darkens a wallpaper on dark must lighten it on light, or it greys out the
       whole interface once the page behind it turns white. */
    const both = (whiteLadder, whiteStat, { hues = true } = {}) => {
      // Re-point any white-family token to the ladder this property actually
      // calls for. Without this the script can only ever fix raw literals, so a
      // mis-routing found after the first run (text sitting on the compressed
      // fill ladder, say) could never be corrected by re-running it.
      value = value.replace(
        /var\(--rora-(?:ink|edge|type)-(a[0-9]+)\)/g,
        `var(--rora-${whiteLadder}-$1)`,
      );
      const w = swap(value, WHITE, (a) => `var(--rora-${whiteLadder}-${suffix(a)})`);
      const b = swap(w.out, BLACK, (a) => `var(--rora-veil-${suffix(a)})`);
      // Re-point anything an earlier pass put on the non-flipping shade ladder.
      const fixed = b.out.replace(/var\(--rora-shade-(a[0-9]+)\)/g, "var(--rora-veil-$1)");
      const t = swapTones(fixed, whiteLadder === "type" ? "tonetype" : "tone");
      const h = whiteLadder === "type" && hues ? swapHues(t.out) : { out: t.out, n: 0 };
      stats[whiteStat] += w.n;
      stats.veil += b.n;
      stats.tone += t.n;
      stats.hue += h.n;
      return `${prop}: ${h.out}`;
    };
    const countWhite = () => swap(value, WHITE, () => "").n;

    if (p.startsWith("--")) {
      // A shadow-ish token keeps its polarity; a line-ish one holds parity;
      // everything else is a fill. The declaration is skipped entirely when the
      // block paints a chromatic background, same as any other foreground.
      if (CUSTOM_SHADE.test(p)) {
        const b = swap(value, BLACK, (a) => `var(--rora-shade-${suffix(a)})`);
        const w = swap(b.out, WHITE, (a) => `var(--rora-ink-${suffix(a)})`);
        stats.shade += b.n; stats.ink += w.n;
        return `${prop}: ${w.out}`;
      }
      if (CUSTOM_EDGE.test(p)) return both("edge", "edge");
      if (chromatic) { stats.skipChromatic += countWhite(); return decl; }
      // Neutrals only: a chromatic value in one of these (a recipe card's gold
      // accent) belongs to that card's own look and keeps its literal.
      if (CUSTOM_TEXT.test(p) && !/^--main-(text|muted)$/i.test(p)) return both("type", "type", { hues: false });
      return both("ink", "ink");
    }

    if (SHADOW_PROPS.test(p)) {
      // Black shadows soften; white in a shadow is a glow and stays a glow.
      const b = swap(value, BLACK, (a) => `var(--rora-shade-${suffix(a)})`);
      stats.shade += b.n;
      stats.skipGlow += countWhite();
      return `${prop}: ${b.out}`;
    }

    if (EDGE_PROPS.test(p)) return both("edge", "edge");

    if (TEXT_PROPS.test(p)) {
      if (chromatic) { stats.skipChromatic += countWhite(); return decl; }
      return both("type", "type");
    }

    if (INK_PROPS.test(p)) {
      if (chromatic) { stats.skipChromatic += countWhite(); return decl; }
      return both("ink", "ink");
    }

    const n = countWhite() + swap(value, BLACK, () => "").n;
    if (n) {
      stats.skipProp += n;
      skippedProps.set(p, (skippedProps.get(p) || 0) + n);
    }
    return decl;
  });
}

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const files = args.filter((a) => !a.startsWith("--"));
const targets = files.length ? files : DEFAULT_FILES;

for (const rel of targets) {
  const path = resolve(SRC, rel);
  let css;
  try { css = await readFile(path, "utf8"); } catch { console.log(`skip (missing): ${rel}`); continue; }

  // Comments are masked so literals inside them are never rewritten.
  const comments = [];
  const masked = css.replace(/\/\*[\s\S]*?\*\//g, (c) => {
    comments.push(c);
    return `/*__C${comments.length - 1}__*/`;
  });

  const out = masked.replace(/([^{}]*)\{([^{}]*)\}/g, (whole, selector, body) => {
    // Only declaration blocks carry colour; at-rule preludes have no body here.
    if (!body.includes(":")) return whole;
    return `${selector}{${migrateBlock(selector, body)}}`;
  });

  const restored = out.replace(/\/\*__C(\d+)__\*\//g, (_, i) => comments[Number(i)]);
  const changed = (restored.match(/var\(--rora-(ink|edge|type|shade|veil|tone|tonetype|hue)-/g) || []).length
    - (css.match(/var\(--rora-(ink|edge|type|shade|veil|tone|tonetype|hue)-/g) || []).length;

  if (apply) await writeFile(path, restored);
  console.log(`${apply ? "wrote" : "would change"} ${String(changed).padStart(5)}  ${rel}`);
}

console.log("\n  converted");
console.log(`    edge  (borders, parity)      ${stats.edge}`);
console.log(`    type  (text, parity)         ${stats.type}`);
console.log(`    ink   (fills/text, compressed) ${stats.ink}`);
console.log(`    shade (shadows, softened)    ${stats.shade}`);
console.log(`    veil  (dark fills, flipped)   ${stats.veil}`);
console.log(`    tone  (near-greys, mirrored) ${stats.tone}`);
console.log(`    hue   (semantic text, darkened) ${stats.hue}`);
console.log("  left alone");
console.log(`    white glows in shadows       ${stats.skipGlow}`);
console.log(`    on chromatic background      ${stats.skipChromatic}`);
console.log(`    inside Verse selectors       ${stats.skipVerse}`);
console.log(`    inside content selectors     ${stats.skipContent}`);
console.log(`    unhandled property           ${stats.skipProp}`);
if (skippedProps.size) {
  const top = [...skippedProps.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log(`      ${top.map(([p, n]) => `${p}×${n}`).join(", ")}`);
}
if (!apply) console.log("\n  dry run — pass --apply to write.");
