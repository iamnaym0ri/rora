// Reader — recipe-owned runtime presentation tokens.
//
// The recipe's own side of the semantic projection. It takes the resolved,
// server-validated presentation the Verse runtime was handed and turns it into
// the bounded `--rdz-*` custom-property map that `verse-reader.css` consumes.
//
// Boundaries this module keeps:
//   · it accepts ONLY a resolved `{ surfaceKey: { propertyKey: value } }` map
//     that a server authority already produced. It never reads a Shape
//     Contract, never resolves overrides, never computes actor authority, and
//     never decides eligibility;
//   · it emits semantic known keys only — a fixed, sorted allowlist of custom
//     property names. No selector, class name, arbitrary CSS property, URL,
//     HTML or code can travel through it, because the projection returns a
//     name→value map whose names come from this repository, not from data;
//   · an ineligible or unbound recipe yields `null`, so the accepted
//     presentation is preserved untouched rather than partially re-derived.
//     `null` means UNBOUND and nothing else: a bound archive with no durable
//     override still returns a COMPLETE eleven-coordinate map, because the
//     frozen contract base — not a stylesheet literal — is the presentation
//     truth for a bound instance. Every rule in `verse-reader.css` falls back to
//     that role's own accepted literal, so the two states stay structurally
//     distinguishable and an unbound archive is byte-identical to today;
//   · it never picks a responsive class. The Reader declares ONE presentation
//     class — every coordinate applies at every certified frame — so there is no
//     class for JS and CSS to disagree about.

import {
  projectReaderTokensV2,
} from "../../../designStudio/core/recipes/reader/readerTokenProjectionV2.mjs";
import {
  projectReaderTokens,
} from "../../../designStudio/core/recipes/reader/readerTokenProjection.mjs";
import {
  READER_CANONICAL_BASE_V2,
} from "../../../designStudio/core/recipes/reader/readerPresetCatalogV2.mjs";
import {
  READER_CANONICAL_BASE,
} from "../../../designStudio/core/recipes/reader/readerPresetCatalog.mjs";

// The exact custom-property names this recipe may emit. A value that is not on
// this list is dropped rather than written, so even a compromised projection
// cannot introduce an unknown property.
const EMITTABLE = new Set([
  // Owner coordinates.
  "--rdz-bg",
  "--rdz-ui-font",
  "--rdz-mast-bg",
  "--rdz-verse-title",
  "--rdz-archive-name-font",
  "--rdz-archive-name-color",
  "--rdz-archive-name-scale",
  "--rdz-topicrail-bed",
  "--rdz-curator-bed",
  "--rdz-curator-name-font",
  "--rdz-work-title-font",
  "--rdz-discussion-bg",
  // Derived neutral chrome — fixed recipe vocabulary, accessibility only.
  "--rdz-tx",
  "--rdz-dim",
  "--rdz-faint",
  "--rdz-bone",
  "--rdz-panel",
  "--rdz-elev",
  "--rdz-elev2",
  "--rdz-line",
  "--rdz-line-s",
  "--rdz-line-xs",
  // Derived curator-card surface.
  "--rdz-curator-ink",
  "--rdz-curator-dim",
  "--rdz-curator-line",
  "--rdz-curator-btn-bed",
  "--rdz-curator-avatar-bed",
  "--rdz-curator-accent",
  // Derived topic-rail chips.
  "--rdz-topicrail-ink",
  "--rdz-topicrail-dim",
  "--rdz-topicrail-line",
  "--rdz-topicrail-chip",
  "--rdz-topicrail-sel",
  "--rdz-topicrail-sel-ink",
  // Derived discussion surface.
  "--rdz-discussion-ink",
  "--rdz-discussion-dim",
  "--rdz-discussion-line",
]);

const SAFE_VALUE = /^[#(),.%\-\s0-9A-Za-z"']+$/;

// A value may only be a hex colour, a bounded number, a font stack, an rgba()
// literal, or a CSS gradient this repository serialized. Anything with a brace,
// a semicolon, a URL or an at-rule is refused outright.
function safeValue(value) {
  if (typeof value !== "string" || value.length > 512) return false;
  if (!SAFE_VALUE.test(value)) return false;
  return !/(?:url|expression|@import|javascript:|data:)/i.test(value);
}

/**
 * @param {object|null} presentation
 *   `{ surfaceKey: { propertyKey: value } }` — already resolved and validated
 *   by the server. `null` / absent means "this archive is unbound".
 * @returns {object|null} a React `style` object for a BOUND instance, or `null`
 *   for an unbound instance / an unusable projection, meaning "change nothing".
 */
export function readerPresentationStyle(presentation) {
  if (!presentation || typeof presentation !== "object") return null;
  let tokens;
  try {
    const isSuccessor = Object.prototype.hasOwnProperty.call(
      presentation?.discussion || {},
      "discussionBackground",
    );
    tokens = isSuccessor
      ? projectReaderTokensV2(presentation, READER_CANONICAL_BASE_V2)
      : projectReaderTokens(presentation, READER_CANONICAL_BASE);
  } catch {
    // A malformed projection must never half-paint the archive.
    return null;
  }
  const style = {};
  for (const [name, value] of Object.entries(tokens)) {
    if (!EMITTABLE.has(name) || !safeValue(value)) continue;
    style[name] = value;
  }
  return Object.keys(style).length > 0 ? style : null;
}

export const READER_EMITTABLE_TOKENS = Object.freeze([...EMITTABLE].sort());
