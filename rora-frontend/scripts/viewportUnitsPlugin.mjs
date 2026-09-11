// Build-time viewport-unit adapter for the adaptive large-display scaling layer.
//
// Standardized CSS zoom on the document root enlarges every length except the
// viewport-relative units, which keep measuring the real (unzoomed) viewport:
// under zoom 2 a `100vh` box is twice the screen. Rora's stylesheets and
// inline overlay styles use viewport units ~800 times, so instead of editing
// each rule this adapter routes every `<n><unit>` through a custom property
// the scaling stylesheet defines:
//
//   80vh                 ->  calc(80 * var(--rora-vh, 1vh))
//   calc(100dvh - 48px)  ->  calc(calc(100 * var(--rora-dvh, 1dvh)) - 48px)
//
// src/displayScale/displayScale.css sets --rora-vh: 1vh (identity — computed
// values are unchanged for every protected viewport) and, only while the layer
// is active, --rora-vh: calc(1vh / var(--rora-display-scale)). Dynamic units
// fall back to the classic ones where unsupported, which preserves the
// "100vh; then 100dvh" fallback pairs in the source. The var() fallback carries
// the original unit, so a document that never loads the scaling stylesheet
// (the dev/test harness pages) renders exactly as written.
//
// Two entry points: a PostCSS plugin for every stylesheet Vite processes, and a
// Vite transform that applies the same rewrite to string literals in src/ that
// are unmistakably CSS length expressions (`"88vh"`, `"min(92vw, 1380px)"`),
// because React inline styles bypass PostCSS. Any string that contains a word
// outside the CSS-value vocabulary is left alone.

const UNITS = ["dvh", "dvw", "svh", "svw", "lvh", "lvw", "vmin", "vmax", "vh", "vw"];
// A number+unit that is not part of an identifier and not the original-unit
// fallback the rewrite itself emits (`var(--rora-vh, 1vh)`), so applying the
// rewrite twice is the identity.
const UNIT_SOURCE = `(?<![\\w.-])(?<!--rora-\\w+,\\s*)(-?(?:\\d+\\.?\\d*|\\.\\d+))(${UNITS.join("|")})(?![\\w-])`;
const HAS_UNIT_RE = new RegExp(UNIT_SOURCE);
const UNIT_GLOBAL_RE = new RegExp(UNIT_SOURCE, "g");
// Quoted strings and url() payloads are never rewritten.
const OPAQUE_SPLIT_RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\))/;

export function hasViewportUnit(text) {
  return HAS_UNIT_RE.test(String(text));
}

/** Rewrites every viewport-unit length in a CSS value; identity if none. */
export function rewriteViewportUnits(value) {
  const text = String(value);
  if (!HAS_UNIT_RE.test(text)) return text;
  return text
    .split(OPAQUE_SPLIT_RE)
    .map((part, index) => (index % 2 === 1
      ? part
      : part.replace(UNIT_GLOBAL_RE, (_match, number, unit) => `calc(${number} * var(--rora-${unit}, 1${unit}))`)))
    .join("");
}

export function viewportUnitsPostcss() {
  return {
    postcssPlugin: "rora-viewport-units",
    Declaration(decl) {
      // The adapter's own tokens (--rora-vh: 1vh) must stay literal.
      if (decl.prop.startsWith("--rora-")) return;
      if (!HAS_UNIT_RE.test(decl.value)) return;
      decl.value = rewriteViewportUnits(decl.value);
    },
  };
}
viewportUnitsPostcss.postcss = true;

const CSS_WORDS = new Set([
  "calc", "min", "max", "clamp", "var", "env", "auto", "none",
  "px", "em", "rem", "ch", "ex", "fr", "deg", "s", "ms", "cqw", "cqh", "cqi", "cqb",
  ...UNITS,
]);
const LITERAL_RE = /(["'])((?:(?!\1)[^\\\n])*)\1/g;
const VALUE_CHARS_RE = /^[\s\w()+\-*/.,:;%]*$/;
const WORD_RE = /-*[A-Za-z][\w-]*/g;

/**
 * True only for literals that are unmistakably CSS length expressions: every
 * word is a CSS function, unit, keyword, custom-property name, or a property
 * name directly followed by ":" (for cssText-style strings).
 */
export function isCssLengthLiteral(body) {
  if (!HAS_UNIT_RE.test(body) || !VALUE_CHARS_RE.test(body)) return false;
  WORD_RE.lastIndex = 0;
  let match;
  while ((match = WORD_RE.exec(body))) {
    const word = match[0];
    if (CSS_WORDS.has(word) || word.startsWith("--")) continue;
    const rest = body.slice(match.index + word.length);
    if (/^\s*:/.test(rest)) continue; // "max-width:min(92vw,520px)"
    return false;
  }
  return true;
}

export function rewriteInlineViewportUnitLiterals(code) {
  const text = String(code);
  if (!HAS_UNIT_RE.test(text)) return text;
  return text.replace(LITERAL_RE, (match, quote, body) => (
    isCssLengthLiteral(body) ? `${quote}${rewriteViewportUnits(body)}${quote}` : match
  ));
}

const SOURCE_ID_RE = /\/src\/.+\.(?:jsx|js|tsx|ts)$/;

export function viewportUnitsInlinePlugin() {
  return {
    name: "rora-viewport-units-inline",
    enforce: "pre",
    transform(code, id) {
      const cleanId = id.split("?")[0];
      if (!SOURCE_ID_RE.test(cleanId)) return null;
      if (cleanId.includes("/node_modules/") || cleanId.includes("/src/displayScale/")) return null;
      if (!HAS_UNIT_RE.test(code)) return null;
      const next = rewriteInlineViewportUnitLiterals(code);
      return next === code ? null : { code: next, map: null };
    },
  };
}
