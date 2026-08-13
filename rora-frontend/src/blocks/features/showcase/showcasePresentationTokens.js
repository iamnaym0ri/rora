// Showcase runtime bridge. Null means unbound and emits neither custom
// properties nor a marker; a bound projection is complete or refused atomically.
import { SHOWCASE_CANONICAL_BASE } from "../../../designStudio/core/recipes/showcase/showcasePresetCatalog.mjs";
import { projectShowcaseTokens } from "../../../designStudio/core/recipes/showcase/showcaseTokenProjection.mjs";

const EMITTABLE = new Set([
  "--swz-interface-font",
  "--swz-interface-nav-font",
  "--swz-rail-bg", "--swz-rail-title-font", "--swz-rail-ink", "--swz-rail-dim",
  "--swz-rail-faint", "--swz-rail-line", "--swz-rail-line-strong",
  "--swz-compact-rail-bg",
  "--swz-section-bg", "--swz-section-title-font", "--swz-section-title-color",
  "--swz-section-dim", "--swz-section-faint", "--swz-section-line",
  "--swz-section-line-strong", "--swz-section-elevated", "--swz-section-selected",
  "--swz-section-artist-bg", "--swz-compact-section-bg",
  "--swz-compact-section-title-font", "--swz-compact-section-title-color",
  "--swz-wall-bg", "--swz-wall-ink", "--swz-wall-dim", "--swz-wall-faint",
  "--swz-wall-line", "--swz-wall-line-strong", "--swz-wall-panel", "--swz-wall-elevated",
  "--swz-verse-title-font", "--swz-verse-title-color",
  "--swz-works-title-font", "--swz-works-title-color",
  "--swz-works-destination-font", "--swz-works-destination-color",
  "--swz-featuring-title-font", "--swz-featuring-title-color",
]);
const SAFE_VALUE = /^[#(),.%\-\s0-9A-Za-z"']+$/;

function safeValue(value) {
  return typeof value === "string" && value.length <= 512 && SAFE_VALUE.test(value)
    && !/(?:url|expression|@import|javascript:|data:)/i.test(value);
}

export function showcasePresentationStyle(presentation) {
  if (!presentation || typeof presentation !== "object") return null;
  let tokens;
  try {
    tokens = projectShowcaseTokens(presentation, SHOWCASE_CANONICAL_BASE);
  } catch {
    return null;
  }
  const style = {};
  for (const [name, value] of Object.entries(tokens)) {
    if (!EMITTABLE.has(name) || !safeValue(value)) return null;
    style[name] = value;
  }
  return Object.keys(style).length >= 13 ? style : null;
}

export const SHOWCASE_EMITTABLE_TOKENS = Object.freeze([...EMITTABLE].sort());
