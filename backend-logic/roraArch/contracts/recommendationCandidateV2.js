/**
 * Canonical candidate contract for Verse Hub Recommendation V2.
 *
 * Self Verse identity is always `verse:<verse_id>`. Slugs and template keys are
 * routing/feature metadata only. Predefined identity remains
 * `predefined:<verse_key>` for backward compatibility with the platform fleet.
 */

import { foundingAtFor } from "../../verseArch/founding/foundingProjection.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { verseOwnDescription } from "./verseOwnDescription.js";

function clean(value) {
  return String(value || "").trim();
}

function key(value) {
  return clean(value).toLowerCase();
}

function positiveInt(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : null;
}

function manifestOf(row = {}) {
  const manifest = row?.compiled_payload?.manifest;
  return manifest && typeof manifest === "object" && !Array.isArray(manifest) ? manifest : null;
}

function visualsOf(row = {}) {
  const builder = row.builder_config && typeof row.builder_config === "object" ? row.builder_config : {};
  const manifest = manifestOf(row) || {};
  const runtime = manifest.runtime || {};
  const hero = builder.hero && typeof builder.hero === "object" ? builder.hero : {};
  const ui = row.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui || {};
  const accent = clean(
    ui.accentColor ||
    runtime.designTokens?.accent ||
    runtime.themeTokens?.accent ||
    builder.accent_color
  );
  const heroValue = clean(hero.value || ui.heroValue || builder.showcase?.heroImageUrl);
  return {
    accentColor: accent || null,
    heroValue: heroValue || null,
    heroImageUrl: hero.type === "image" && heroValue ? heroValue : (clean(builder.showcase?.heroImageUrl) || null),
    heroBackgroundUrl: null,
  };
}

export function predefinedCandidateId(verseKey) {
  const verse = key(verseKey);
  return verse ? `predefined:${verse}` : null;
}

export function selfVerseCandidateId(verseId) {
  const id = positiveInt(verseId);
  return id ? `verse:${id}` : null;
}

/**
 * Derive event identity from recordEvent's server-built `verseInstance` only.
 * A caller-supplied `context.candidateId` is never an identity source.
 */
export function candidateIdFromTrustedEventContext(row = {}, metadataMap = new Map()) {
  const context = row?.context && typeof row.context === "object" ? row.context : {};
  const instance = context.verseInstance && typeof context.verseInstance === "object"
    ? context.verseInstance
    : null;
  if (instance?.isPredefined === false) return selfVerseCandidateId(instance.verseId);
  if (instance?.isPredefined === true) {
    return predefinedCandidateId(instance.templateKey || row?.verse_key);
  }

  // Old rows without canonical instance context can only re-enter the
  // predefined lane when the key exists in the predefined-only registry.
  const legacyKey = key(row?.verse_key);
  return legacyKey && metadataMap instanceof Map && metadataMap.has(legacyKey)
    ? predefinedCandidateId(legacyKey)
    : null;
}

export function isActionablePredefinedMetadata(metadata = {}) {
  const status = key(metadata.status);
  return metadata.isEnabled === true
    && metadata.isPublic === true
    && (status === "active" || status === "beta");
}

export function isRecommendableSelfVerse(row = {}, recipeInstance = null) {
  const id = positiveInt(row.verse_id);
  const slug = clean(row.slug);
  const manifest = manifestOf(row);
  const recipeKey = key(recipeInstance?.recipe_key || manifest?.recipe?.key);
  return !!(
    id &&
    slug &&
    row.is_predefined === false &&
    key(row.status) === "active" &&
    key(row.visibility) === "public" &&
    row.governance?.roraCanRecommend === true &&
    manifest &&
    recipeKey &&
    recipeInstance?.status === "active"
  );
}

export function normalizePredefinedCandidate(metadata = {}, verseRow = null) {
  if (!isActionablePredefinedMetadata(metadata)) return null;
  const verseKey = key(metadata.verseKey);
  const candidateId = predefinedCandidateId(verseKey);
  if (!candidateId) return null;
  const slug = clean(verseRow?.slug || verseKey);
  const verseId = positiveInt(verseRow?.verse_id);
  return {
    candidateId,
    identityVersion: 2,
    verseId,
    verseKey,
    verseType: verseKey,
    slug,
    isPredefined: true,
    templateKey: verseKey,
    recipeKey: null,
    archetype: null,
    archetypeKey: null,
    variantKey: null,
    modeKey: null,
    starterKey: null,
    ownerUserId: null,
    visibility: "public",
    status: metadata.status,
    title: metadata.displayName || `${verseKey} Verse`,
    description: metadata.description || "",
    tagline: metadata.browseMetadata?.tagline || "",
    tags: Array.isArray(metadata.tags) ? metadata.tags : [],
    createdAt: verseRow?.created_at || null,
    previewPath: slug ? `/main/${encodeURIComponent(slug)}/preview` : null,
    quickSwitchPath: `/verse/${encodeURIComponent(verseKey)}`,
    memberCount: Number(metadata.memberCount || 0),
    contentCount: 0,
    viewCount: 0,
    likeCount: Number(metadata.likeCount || 0),
    recommendationWeight: Number(metadata.recommendationWeight || 1),
    accentColor: metadata.accentColor || null,
    heroImageUrl: metadata.heroImageUrl || null,
    heroBackgroundUrl: metadata.heroBackgroundUrl || null,
    heroValue: metadata.heroImageUrl || null,
    visuals: metadata.visuals || { heroUrl: null, backgroundUrl: null, searchGifUrl: null, carouselUrls: [] },
    builderConfig: null,
    manifest: null,
  };
}

export function normalizeSelfVerseCandidate(row = {}, recipeInstance = null, metrics = {}) {
  const verseId = positiveInt(row.verse_id);
  const candidateId = selfVerseCandidateId(verseId);
  const manifest = manifestOf(row);
  if (!candidateId || !manifest) return null;
  const builder = row.builder_config && typeof row.builder_config === "object" ? row.builder_config : {};
  const recipe = manifest.recipe || {};
  const recipeKey = key(recipeInstance?.recipe_key || recipe.key);
  const archetype = key(recipeInstance?.archetype_key || recipe.archetype || manifest.runtime?.archetype);
  const variantKey = key(recipeInstance?.variant_key || recipe.variant?.key);
  const modeKey = key(recipeInstance?.mode_key || recipe.mode?.key);
  const starterKey = key(recipeInstance?.starter_key || recipe.starter);
  const slug = clean(row.slug);
  const visuals = visualsOf(row);
  const title = clean(row.compiled_payload?.name || builder.name || slug) || "Verse";
  // MAIN-B5 C5-3.01: the card's words come from the Verse's authoritative
  // surface (a canonical Verse's later edits only reach compiled_payload).
  const surface = effectiveBuilderSurface(row);
  return {
    candidateId,
    identityVersion: 2,
    verseId,
    verseKey: key(row.template_key),
    // Compatibility field: self Verse routes have historically used the slug.
    verseType: key(slug),
    slug,
    isPredefined: false,
    templateKey: key(row.template_key),
    recipeKey,
    archetype,
    archetypeKey: archetype,
    variantKey: variantKey || null,
    modeKey: modeKey || null,
    starterKey: starterKey || null,
    ownerUserId: positiveInt(row.owner_user_id),
    // Track A / A2c — display only; carries no recommendation weight.
    foundingAt: foundingAtFor(row),
    visibility: key(row.visibility),
    status: key(row.status),
    title,
    description: clean(verseOwnDescription(surface)),
    tagline: clean(surface.tagline),
    tags: Array.isArray(builder.tags) ? builder.tags : [],
    createdAt: row.created_at || null,
    previewPath: slug ? `/main/${encodeURIComponent(slug)}/preview` : null,
    quickSwitchPath: manifest.runtime?.defaultSurface
      ? `/verse/${encodeURIComponent(slug)}/${encodeURIComponent(String(manifest.runtime.defaultSurface))}`
      : `/verse/${encodeURIComponent(slug)}`,
    defaultSurface: clean(manifest.runtime?.defaultSurface) || null,
    memberCount: Number(metrics.memberCount || 0),
    contentCount: Number(metrics.contentCount || 0),
    viewCount: Number(metrics.viewCount || 0),
    likeCount: Number(metrics.likeCount || 0),
    recommendationWeight: 1,
    ...visuals,
    visuals: {
      heroUrl: visuals.heroImageUrl || visuals.heroValue || null,
      backgroundUrl: visuals.heroBackgroundUrl || null,
      searchGifUrl: null,
      carouselUrls: [],
    },
    builderConfig: builder,
    manifest,
  };
}

export function normalizeTasteSeedCandidate(row = {}, recipeInstance = null) {
  if (row.is_predefined === true) {
    const verseKey = key(row.template_key || row.slug);
    if (!verseKey) return null;
    const manifest = manifestOf(row);
    return {
      candidateId: predefinedCandidateId(verseKey),
      verseId: positiveInt(row.verse_id),
      verseKey,
      verseType: verseKey,
      slug: clean(row.slug || verseKey),
      isPredefined: true,
      templateKey: verseKey,
      recipeKey: null,
      archetype: null,
      title: clean(row.compiled_payload?.name || row.slug || verseKey),
      description: clean(row.builder_config?.description),
      tags: [],
      createdAt: row.created_at || null,
      builderConfig: row.builder_config || {},
      manifest,
    };
  }
  return normalizeSelfVerseCandidate(row, recipeInstance, {});
}
