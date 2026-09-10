/**
 * Where a Verse's picture comes from.
 *
 * WHY THIS IS SHARED. The Verse preview page has always resolved a hero image
 * correctly, through a five-step chain that knows the owner's showcase config
 * outranks the compiled hero which outranks the template's stock art. Nothing
 * else did. The Overview's cockpit cards fell back to
 * `meta.heroImageUrl` — TEMPLATE metadata, identical for every Verse built from
 * the same template — and then to the viewer's own MAIN ACCOUNT banner. So five
 * cards representing five different Verses rendered the same picture: the
 * user's own banner. It looked like a bug in the card; it was a missing chain.
 *
 * One chain, two callers. Adding a third does not mean writing it again.
 *
 * `verseMeta` is optional and is the LAST resort on purpose — a template's
 * stock hero is better than nothing and worse than anything the owner chose.
 */

import { effectiveBuilderSurface } from "./verseOwnerSurface.js";

function clean(value) {
  return String(value || "").trim();
}

/**
 * The owner-authored showcase block, if the builder config carries one.
 * Guarded because `builder_config` is free-form jsonb and an array or a string
 * there would make every property read below throw or lie.
 */
function showcaseOf(verse) {
  const showcase = verse?.builder_config?.showcase;
  return showcase && typeof showcase === "object" && !Array.isArray(showcase) ? showcase : {};
}

/**
 * The compiled hero, which lives on the first feed feature's UI props rather
 * than anywhere you would guess. Kept in one place so the next reader does not
 * have to rediscover the path.
 */
function compiledHero(verse) {
  const ui = verse?.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui;
  return ui && typeof ui === "object" ? ui : {};
}

/**
 * Resolve a Verse's hero and background images.
 *
 * @param {object} verse       a `verses` row (builder_config + compiled_payload)
 * @param {object} [verseMeta] template-level metadata, used only as a last resort
 * @returns {{heroImageUrl: string|null, backgroundImageUrl: string|null, accentColor: string|null,
 *            browseAnimationUrl: string|null, heroImagePosition: string|null,
 *            backgroundImagePosition: string|null}}
 */
export function resolveVerseHeroImages(verse, verseMeta = null) {
  return resolveHeroFromParts({
    // The authoritative surface, which for a canonical Verse is NOT the row's
    // frozen `builder_config` — see shared/verseOwnerSurface.js.
    builderConfig: effectiveBuilderSurface(verse),
    heroUi: compiledHero(verse),
    verseMeta,
  });
}

/**
 * The same chain, from PROJECTED parts.
 *
 * A caller that reads many Verses at once must not pull `compiled_payload` just
 * to reach one nested object inside it. Measured on a 37-membership user: the
 * full column is 970KB against 44KB for the fields actually needed — 22× the
 * bytes, on a read the Overview repeats every 30 seconds. That caller projects
 * `compiled_payload->routes->feed->features->0->props->ui` and hands it here,
 * and gets a byte-identical answer.
 */
export function resolveHeroFromParts({ builderConfig = null, heroUi = null, verseMeta = null } = {}) {
  const verse = { builder_config: builderConfig };
  const showcase = showcaseOf(verse);
  const ui = heroUi && typeof heroUi === "object" ? heroUi : {};

  const heroType = clean(builderConfig?.hero?.type || ui?.heroType).toLowerCase();
  const heroValue = clean(builderConfig?.hero?.value || ui?.heroValue);

  const heroImageUrl = clean(
    showcase.heroImageUrl
    // The compiled copy, which is the ONLY copy for a canonical Verse: its
    // `builder_config` is frozen at cutover (VL018), so an owner's image edit
    // reaches the read model through `compiled_payload` and nowhere else.
    || ui.heroImageUrl
    // Only when the hero is actually an IMAGE. A palette hero stores a palette
    // name here ("slate", "ember"), and using it as a URL renders a broken
    // image rather than falling through to the template's real art.
    || (heroType === "image" ? heroValue : "")
    || verseMeta?.heroImageUrl
    || verseMeta?.fallbackConfig?.hero_image,
  ) || null;

  const backgroundImageUrl = clean(
    showcase.backgroundImageUrl
    || ui.backgroundImageUrl
    || verseMeta?.heroBackgroundUrl
    || verseMeta?.fallbackConfig?.hero_background
    || heroImageUrl,
  ) || null;

  const accentColor = clean(
    builderConfig?.hero?.accentColor
    || ui?.accentColor
    || verseMeta?.accentColor,
  ) || null;

  // The search cover has no template fallback: a Verse either has one or shows
  // none. Both copies are read for the same reason as the two above.
  const browseAnimationUrl = clean(showcase.browseAnimationUrl || ui.browseAnimationUrl) || null;
  const heroImagePosition = clean(showcase.heroImagePosition || ui.heroImagePosition) || null;
  const backgroundImagePosition = clean(showcase.backgroundImagePosition || ui.backgroundImagePosition) || null;

  return { heroImageUrl, backgroundImageUrl, accentColor, browseAnimationUrl, heroImagePosition, backgroundImagePosition };
}

/**
 * The palette a Verse falls back to when it has no image.
 *
 * NOT a rare fallback — the COMMON case. Measured across the live database:
 * only 5 of one user's 36 Verses and 1 of another's 19 carry a hero image at
 * all. Everything else identifies itself by colour, so a card that treats this
 * as an afterthought is the card most people will actually see.
 *
 * Two shapes come back, and the caller must handle both, because the hero value
 * is owner-authored and both are legitimate:
 *   · `{ kind: "named", value: "dusk" }` — a key into the frontend palette table
 *   · `{ kind: "hex",   value: "#e8a24a" }` — a literal colour
 *
 * Returned as a TOKEN, never as CSS. A backend that emits a gradient string has
 * decided how the frontend paints, and the two then drift.
 */
export function resolveVerseHeroPalette(verse) {
  return resolvePaletteFromParts({ builderConfig: effectiveBuilderSurface(verse), heroUi: compiledHero(verse) });
}

/** The palette chain, from projected parts. See `resolveHeroFromParts`. */
export function resolvePaletteFromParts({ builderConfig = null, heroUi = null } = {}) {
  const ui = heroUi && typeof heroUi === "object" ? heroUi : {};
  const heroType = clean(builderConfig?.hero?.type || ui?.heroType).toLowerCase();
  if (heroType === "image") return null;
  const value = clean(builderConfig?.hero?.value || ui?.heroValue);
  if (!value) return null;
  return /^#[0-9a-f]{3,8}$/i.test(value)
    ? { kind: "hex", value: value.toLowerCase() }
    : { kind: "named", value: value.toLowerCase() };
}
