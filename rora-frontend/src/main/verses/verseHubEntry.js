import { normalizeVerseKey } from "../utils/verseVisuals.js";
import { recommendationCandidateId } from "../utils/verseRecommendation.js";

// The Verse hub's entries in the account's resource cache (refinement list 02
// A7, platform/resourceCache.js), shared by the hub (VersesSection) and the
// shell (MainShell), so one read serves both: the same keys, and the hub entry
// built the same way from `GET /rora/main/verses/hub` wherever it was read.
export const HUB_KEY = "verses.hub";
export const META_KEY = "verses.metadata";
export const LIKES_KEY = "verses.likes";
export const OWNED_KEY = "verses.owned";
export const OUTREACH_KEY = "verses.outreachCapability";
// The shell's Verse settings context: `GET /rora/main/verses/joined-list`, and
// its older fallback `GET /rora/main/verses/joined`.
export const JOINED_LIST_KEY = "verses.joinedList";
export const JOINED_KEY = "verses.joined";

export function dedupeByVerse(rows = []) {
  const map = new Map();
  for (const row of rows || []) {
    const key = recommendationCandidateId(row)
      || normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
    if (!key || map.has(key)) continue;
    map.set(key, { ...row });
  }
  return [...map.values()];
}

export function positiveVerseId(row = {}) {
  const value = Number(row?.verseId ?? row?.verse_id);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function versePriorityState(row = {}, options = {}) {
  const key = normalizeVerseKey(options.keyOf?.(row));
  const verseId = positiveVerseId(row);
  const explicitlyPredefined = row?.isPredefined === true || row?.is_predefined === true;
  const instanceScoped = verseId != null;
  const defaultVerseId = Number(options.defaultVerseId);
  const favouriteVerseIds = new Set(
    (Array.isArray(options.favouriteVerseIds) ? options.favouriteVerseIds : [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
  );
  const favouriteVerses = new Set(
    (Array.isArray(options.favouriteVerses) ? options.favouriteVerses : [])
      .map(normalizeVerseKey)
      .filter(Boolean)
  );
  const explicitDefault = row?.isDefault === true || row?.is_default === true;
  const explicitFavourite = row?.isFavourite === true
    || row?.isFavorite === true
    || row?.is_favourite === true
    || row?.is_favorite === true;

  return {
    verseId,
    preferenceKey: instanceScoped ? `verse:${verseId}` : key,
    isDefault: typeof row.isDefault === 'boolean' ? row.isDefault : explicitDefault || (Number.isFinite(defaultVerseId) && defaultVerseId > 0
      ? verseId === defaultVerseId
      : explicitlyPredefined && !!key && key === normalizeVerseKey(options.defaultVerse)),
    favourited: typeof row.isFavourite === 'boolean' ? row.isFavourite : explicitFavourite || (instanceScoped
      ? favouriteVerseIds.has(verseId)
      : favouriteVerses.has(key)),
  };
}

function normalizeFavouriteOrderKey(value) {
  const raw = String(value || "").trim().toLowerCase();
  const verseId = raw.match(/^(?:verse|self):(\d+)$/)?.[1];
  if (verseId) return `verse:${Number(verseId)}`;
  return normalizeVerseKey(raw.replace(/^predefined:/, ""));
}

export function mergeFavouriteOrder(...groups) {
  const seen = new Set();
  const order = [];
  for (const group of groups) {
    for (const value of Array.isArray(group) ? group : []) {
      const key = normalizeFavouriteOrderKey(value);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      order.push(key);
    }
  }
  return order;
}

export function legacyFavouriteOrder(favouriteVerses = [], favouriteVerseIds = []) {
  return [
    ...(Array.isArray(favouriteVerses) ? favouriteVerses : []).map(normalizeVerseKey).filter(Boolean),
    ...(Array.isArray(favouriteVerseIds) ? favouriteVerseIds : [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
      .map((value) => `verse:${value}`),
  ].reverse();
}

/**
 * The hub cache entry from a `GET /rora/main/verses/hub` answer:
 * `{ hub, favourites, favouriteOrder }` (the hub's rows deduplicated, the
 * favourites from the settings context and the rows, and their order).
 */
export function hubEntryFromResponse(data = {}) {
  const hub = {
    joined: dedupeByVerse(data?.joined || []),
    recommended: dedupeByVerse(data?.recommended || []),
    directory: dedupeByVerse(data?.directory || []),
    buckets: {
      likelyNext: dedupeByVerse(data?.buckets?.likelyNext || []),
      friendRelevant: dedupeByVerse(data?.buckets?.friendRelevant || []),
      trending: dedupeByVerse(data?.buckets?.trending || []),
    },
    hiddenRecommendations: dedupeByVerse(data?.hiddenRecommendations || []),
    settingsContext: data?.settingsContext || {},
  };
  const context = data?.settingsContext || {};
  const settingsFavs = [
    ...(Array.isArray(context.favouriteVerses) ? context.favouriteVerses : []),
    ...(Array.isArray(context.favoriteVerses) ? context.favoriteVerses : []),
  ];
  const settingsFavIds = [
    ...(Array.isArray(context.favouriteVerseIds) ? context.favouriteVerseIds : []),
    ...(Array.isArray(context.favoriteVerseIds) ? context.favoriteVerseIds : []),
  ]
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => `verse:${value}`);
  const rowFavs = [...hub.joined, ...hub.directory]
    .filter((row) => row?.isFavourite === true || row?.isFavorite === true)
    .map((row) => {
      const key = normalizeVerseKey(row?.verseType || row?.verseKey);
      return versePriorityState(row, { keyOf: () => key }).preferenceKey;
    });
  const favourites = [...new Set(
    [...settingsFavs.map((value) => normalizeVerseKey(value)), ...settingsFavIds, ...rowFavs].filter(Boolean)
  )];
  const favouriteOrder = mergeFavouriteOrder(
    context.favouriteVerseOrder,
    legacyFavouriteOrder(settingsFavs, settingsFavIds.map((value) => Number(String(value).slice(6)))),
    rowFavs,
  );
  return { hub, favourites, favouriteOrder };
}
