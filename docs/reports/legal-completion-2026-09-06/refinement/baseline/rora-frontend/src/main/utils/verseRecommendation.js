import { buildVersePreviewPath } from "./versePreviewRoute.js";

function normalizeKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

function positiveId(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function firstText(...values) {
  for (const value of values) {
    const cleaned = text(value);
    if (cleaned) return cleaned;
  }
  return "";
}

export const MAX_VERSE_RECOMMENDATIONS = 5;

export function recommendationIsPredefined(verse = {}) {
  const explicit = verse?.isPredefined ?? verse?.is_predefined;
  if (explicit === true || explicit === "true") return true;
  if (explicit === false || explicit === "false") return false;

  const candidateId = text(verse?.candidateId ?? verse?.candidate_id).toLowerCase();
  if (candidateId.startsWith("predefined:")) return true;
  if (candidateId.startsWith("verse:")) return false;

  // Legacy recommendation rows did not carry an instance id or classification;
  // those rows came exclusively from the predefined metadata registry.
  return positiveId(verse?.verseId ?? verse?.verse_id) == null;
}

export function recommendationVerseId(verse = {}) {
  return positiveId(verse?.verseId ?? verse?.verse_id);
}

export function recommendationSlug(verse = {}) {
  return firstText(verse?.slug, verse?.verseSlug, verse?.verse_slug);
}

export function recommendationTemplateKey(verse = {}) {
  return normalizeKey(firstText(verse?.templateKey, verse?.template_key));
}

export function recommendationRecipeKey(verse = {}) {
  return normalizeKey(firstText(verse?.recipeKey, verse?.recipe_key));
}

export function recommendationVerseKey(verse = {}) {
  const isPredefined = recommendationIsPredefined(verse);
  const key = firstText(
    verse?.verseType,
    verse?.verseKey,
    verse?.verse_key,
    isPredefined ? recommendationTemplateKey(verse) : recommendationSlug(verse),
    recommendationTemplateKey(verse),
    recommendationSlug(verse),
  );
  return normalizeKey(key);
}

export function recommendationCandidateId(verse = {}) {
  const explicit = text(verse?.candidateId ?? verse?.candidate_id).toLowerCase();
  if (explicit) return explicit;

  const verseId = recommendationVerseId(verse);
  const isPredefined = recommendationIsPredefined(verse);
  const verseKey = recommendationVerseKey(verse);
  if (!isPredefined && verseId != null) return `verse:${verseId}`;
  if (isPredefined && verseKey) return `predefined:${verseKey}`;
  if (verseId != null) return `verse:${verseId}`;

  const slug = normalizeKey(recommendationSlug(verse));
  if (slug) return `slug:${slug}`;
  return verseKey ? `predefined:${verseKey}` : "";
}

export function buildRecommendationEntries({
  likelyNext = [],
  friendRelevant = [],
  trending = [],
  recommended = [],
} = {}, limit = MAX_VERSE_RECOMMENDATIONS) {
  const sources = [
    { bucket: "likelyNext", rows: likelyNext },
    { bucket: "friendRelevant", rows: friendRelevant },
    { bucket: "trending", rows: trending },
    { bucket: "explore", rows: recommended },
  ];
  const seen = new Set();
  const entries = [];
  const max = Number.isFinite(Number(limit)) && Number(limit) >= 0
    ? Math.floor(Number(limit))
    : MAX_VERSE_RECOMMENDATIONS;
  if (max === 0) return [];

  for (const source of sources) {
    const rows = Array.isArray(source.rows) ? source.rows : [];
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const verseKey = recommendationVerseKey(row);
      const identityKey = recommendationCandidateId(row);
      if (!verseKey || !identityKey || seen.has(identityKey)) continue;
      seen.add(identityKey);
      entries.push({
        verse: { ...row, verseType: verseKey },
        verseKey,
        identityKey,
        bucket: source.bucket,
        rank: index + 1,
      });
      if (entries.length >= max) return entries;
    }
  }
  return entries;
}

export function shouldActivateRecommendationPointer(event = {}) {
  const currentTarget = event?.currentTarget || null;
  const nestedControl = event?.target?.closest?.(
    "button, a, input, textarea, select, label, [role='button']",
  );
  return !nestedControl || nestedControl === currentTarget;
}

export function shouldActivateRecommendationKey(event = {}) {
  if (!event?.currentTarget || event.currentTarget !== event.target) return false;
  return event.key === "Enter" || event.key === " ";
}

function isCanonicalPreviewPath(value) {
  return /^\/main\/[^/?#]+\/preview(?:[?#].*)?$/i.test(value);
}

export function recommendationPreviewPath(verse = {}) {
  const supplied = firstText(verse?.previewPath, verse?.preview_path);
  if (supplied && isCanonicalPreviewPath(supplied)) return supplied;

  const slug = recommendationSlug(verse);
  if (slug) return buildVersePreviewPath(slug);

  // Compatibility for predefined recommendation rows created before slug was
  // added to the DTO. Their canonical Verse key is also their preview lookup.
  if (recommendationIsPredefined(verse)) {
    const verseKey = recommendationVerseKey(verse);
    if (verseKey) return buildVersePreviewPath(verseKey);
  }
  return "";
}

export function recommendationEventContext(verse = {}, extras = {}) {
  const candidateId = recommendationCandidateId(verse);
  const verseId = recommendationVerseId(verse);
  const slug = recommendationSlug(verse);
  const templateKey = recommendationTemplateKey(verse);
  const recipeKey = recommendationRecipeKey(verse);

  return {
    ...(extras || {}),
    ...(candidateId ? { candidateId } : {}),
    ...(verseId != null ? { verseId } : {}),
    ...(slug ? { slug } : {}),
    ...(templateKey ? { templateKey } : {}),
    ...(recipeKey ? { recipeKey } : {}),
    isPredefined: recommendationIsPredefined(verse),
  };
}

export function recommendationJoinPayload(verse = {}) {
  const key = recommendationVerseKey(verse);
  const templateKey = recommendationTemplateKey(verse);
  const verseType = recommendationIsPredefined(verse) ? key : (templateKey || key);
  const verseId = recommendationVerseId(verse);
  return {
    verseType,
    ...(verseId != null ? { verseId } : {}),
  };
}

export function recommendationLikeStateKey(verse = {}) {
  if (!recommendationIsPredefined(verse) && recommendationVerseId(verse) != null) {
    return recommendationCandidateId(verse);
  }
  return recommendationVerseKey(verse);
}

export function recommendationLikeRequest(verse = {}) {
  const verseId = recommendationVerseId(verse);
  if (!recommendationIsPredefined(verse) && verseId != null) {
    return {
      url: `/rora/main/profile/verses/${encodeURIComponent(verseId)}/like`,
      payload: null,
    };
  }

  const verseKey = recommendationVerseKey(verse);
  return {
    url: "/rora/main/verses/like",
    payload: { verseKey },
  };
}

export function updateRecommendationLikeSet(current, verse, liked) {
  const next = new Set(current || []);
  const stateKey = recommendationLikeStateKey(verse);
  if (!stateKey) return next;
  if (liked === true) next.add(stateKey);
  else next.delete(stateKey);
  return next;
}

export function recommendationFeedbackPayload(verse = {}, action = "") {
  const identity = recommendationEventContext(verse);
  const joinIdentity = recommendationJoinPayload(verse);
  return {
    ...identity,
    ...joinIdentity,
    action: text(action).toLowerCase(),
  };
}
