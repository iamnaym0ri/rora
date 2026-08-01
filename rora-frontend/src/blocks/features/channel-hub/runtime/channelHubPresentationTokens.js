// Channel Hub — recipe-owned runtime presentation tokens (DS-R5).
//
// The recipe's own side of the semantic projection. It takes the resolved,
// server-validated presentation the Verse runtime was handed and turns it into
// the bounded `--chdz-*` custom-property map that `switchboard.design.css`
// consumes.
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
//     `null` means UNBOUND and nothing else: a bound Verse with no durable
//     override still returns a complete fourteen-coordinate map, because the
//     frozen contract base — not a stylesheet literal — is the presentation
//     truth for a bound instance. The two states are therefore structurally
//     distinguishable, and `SwitchboardShell` marks the bound one in the DOM;
//   · it never picks a responsive class. The container query in
//     `switchboard.design.css` is the single authority, so JS and CSS cannot
//     disagree.

import {
  CHANNEL_HUB_CANONICAL_ACCENT,
  projectChannelHubTokens,
} from "../../../../../../shared/designStudio/recipes/channelHub/channelHubTokenProjection.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
} from "../../../../../../shared/designStudio/recipes/channelHub/channelHubPresetCatalog.mjs";

// The exact custom-property names this recipe may emit. A value that is not on
// this list is dropped rather than written, so even a compromised projection
// cannot introduce an unknown property.
const EMITTABLE = new Set([
  "--chdz-ui-font",
  "--chdz-verse-title-font",
  "--chdz-verse-title-color",
  "--chdz-channel-title-font",
  "--chdz-channel-title-color",
  "--chdz-island",
  "--chdz-c-bg",
  "--chdz-c-wall",
  "--chdz-c-card-selected",
  "--chdz-c-stage-mast",
  "--chdz-w-hub",
  "--chdz-w-hub-color",
  "--chdz-w-floor",
  "--chdz-w-floor-color",
  "--chdz-w-stage",
  "--chdz-w-stage-color",
  "--chdz-w-stage-mast",
  "--chdz-w-card",
  "--chdz-w-card-hover",
  "--chdz-w-card-selected",
  "--chdz-w-card-title-font",
  "--chdz-w-card-title-size",
  "--chdz-w-card-title-color",
  ...["w", "c"].flatMap((scope) => [
    "text",
    "text-dim",
    "text-mute",
    "text-faint",
    "line",
    "line-soft",
    "line-strong",
    "panel",
    "elevated",
    "sunken",
    "accent",
    "accent-dim",
    "accent-wash",
    "frame",
    // The fixed semantic status hues, walked to the text floor when a bed moves.
    "live",
    "gold",
    "rose",
    "iris",
    "danger",
  ].map((name) => `--chdz-${scope}-${name}`)),
]);

const HEX = /^#[0-9A-Fa-f]{6}$/;
const SAFE_VALUE = /^[#(),.%\-\s0-9A-Za-z"']+$/;

// A value may only be a hex colour, a bounded number+unit, a font stack, an
// rgba() literal, or a CSS gradient this repository serialized. Anything with a
// brace, a semicolon, a URL or an at-rule is refused outright.
function safeValue(value) {
  if (typeof value !== "string" || value.length > 512) return false;
  if (!SAFE_VALUE.test(value)) return false;
  return !/(?:url|expression|@import|javascript:|data:)/i.test(value);
}

/**
 * @param {object|null} presentation
 *   `{ surfaceKey: { propertyKey: value } }` — already resolved and validated
 *   by the server. `null` / absent means "this Verse is unbound".
 * @param {object} options `{ accent }` — the Verse's runtime accent.
 * @returns {object|null} a React `style` object for a BOUND instance, or `null`
 *   for an unbound instance / an unusable projection, meaning "change nothing".
 */
export function channelHubPresentationStyle(presentation, { accent } = {}) {
  if (!presentation || typeof presentation !== "object") return null;
  let tokens;
  try {
    tokens = projectChannelHubTokens(presentation, CHANNEL_HUB_CANONICAL_BASE, {
      accent: typeof accent === "string" && HEX.test(accent)
        ? accent.toUpperCase()
        : CHANNEL_HUB_CANONICAL_ACCENT,
    });
  } catch {
    // A malformed projection must never half-paint the recipe.
    return null;
  }
  const style = {};
  for (const [name, value] of Object.entries(tokens)) {
    if (!EMITTABLE.has(name) || !safeValue(value)) continue;
    style[name] = value;
  }
  return Object.keys(style).length > 0 ? style : null;
}

export const CHANNEL_HUB_EMITTABLE_TOKENS = Object.freeze([...EMITTABLE].sort());
