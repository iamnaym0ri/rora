export function normalizeVersePriorityKey(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeFavouriteOrderIdentity(value) {
  const raw = normalizeVersePriorityKey(value);
  const verseId = raw.match(/^(?:verse|self):(\d+)$/)?.[1];
  if (verseId) return `verse:${Number(verseId)}`;
  return raw.replace(/^predefined:/, "");
}

function toVerseKeySet(values = []) {
  return new Set(
    (Array.isArray(values) ? values : [])
      .map((value) => normalizeVersePriorityKey(value))
      .filter(Boolean)
  );
}

function toPositiveIdSet(values = []) {
  return new Set(
    (Array.isArray(values) ? values : [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
  );
}

function positiveVerseId(row = {}) {
  const value = Number(row?.verseId ?? row?.verse_id);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function getFlag(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] === true) return true;
  }
  return false;
}

export function getMainPriorityRank(state = {}, hasDefault = false) {
  if (hasDefault) {
    if (state.isDefault) return 0;
    if (state.isFavourite) return 1;
    if (state.isPinned) return 2;
    return 3;
  }
  if (state.isFavourite) return 0;
  if (state.isPinned) return 1;
  return 2;
}

export function buildMainPriorityComparator(options = {}) {
  const defaultVerse = normalizeVersePriorityKey(options.defaultVerse);
  const defaultVerseId = Number(options.defaultVerseId);
  const hasDefaultVerseId = Number.isFinite(defaultVerseId) && defaultVerseId > 0;
  const hasDefault = !!defaultVerse || hasDefaultVerseId;
  const favouriteSet = toVerseKeySet(options.favouriteVerses);
  const favouriteIdSet = toPositiveIdSet(options.favouriteVerseIds);
  const favouriteOrderMap = new Map(
    (Array.isArray(options.favouriteOrder) ? options.favouriteOrder : [])
      .map(normalizeFavouriteOrderIdentity)
      .filter(Boolean)
      .map((identity, index) => [identity, index])
  );
  const pinnedVerses = (Array.isArray(options.pinnedVerses) ? options.pinnedVerses : [])
    .map((value) => normalizeVersePriorityKey(value))
    .filter(Boolean);
  const pinnedSet = new Set(pinnedVerses);
  const pinOrderMap = new Map(pinnedVerses.map((verseKey, index) => [verseKey, index]));
  const keyOf = typeof options.keyOf === "function"
    ? options.keyOf
    : (row) => row?.verseType || row?.verseKey || row?.versetype || row?.verse_key;
  const fallback = typeof options.fallback === "function" ? options.fallback : () => 0;

  return (left, right) => {
    const leftKey = normalizeVersePriorityKey(keyOf(left));
    const rightKey = normalizeVersePriorityKey(keyOf(right));
    const leftVerseId = positiveVerseId(left);
    const rightVerseId = positiveVerseId(right);
    const leftIsInstance = leftVerseId != null && left?.isPredefined !== true && left?.is_predefined !== true;
    const rightIsInstance = rightVerseId != null && right?.isPredefined !== true && right?.is_predefined !== true;
    const leftIdentity = leftIsInstance ? `verse:${leftVerseId}` : normalizeFavouriteOrderIdentity(leftKey);
    const rightIdentity = rightIsInstance ? `verse:${rightVerseId}` : normalizeFavouriteOrderIdentity(rightKey);
    const leftState = {
      isDefault: getFlag(left, "isDefault", "is_default")
        || (leftIsInstance ? hasDefaultVerseId && leftVerseId === defaultVerseId : !!defaultVerse && leftKey === defaultVerse),
      isFavourite: getFlag(left, "isFavourite", "isFavorite", "is_favourite", "is_favorite")
        || (leftIsInstance ? favouriteIdSet.has(leftVerseId) : favouriteSet.has(leftKey)),
      isPinned: getFlag(left, "isPinned", "is_pinned") || pinnedSet.has(leftKey),
    };
    const rightState = {
      isDefault: getFlag(right, "isDefault", "is_default")
        || (rightIsInstance ? hasDefaultVerseId && rightVerseId === defaultVerseId : !!defaultVerse && rightKey === defaultVerse),
      isFavourite: getFlag(right, "isFavourite", "isFavorite", "is_favourite", "is_favorite")
        || (rightIsInstance ? favouriteIdSet.has(rightVerseId) : favouriteSet.has(rightKey)),
      isPinned: getFlag(right, "isPinned", "is_pinned") || pinnedSet.has(rightKey),
    };

    const rankDelta = getMainPriorityRank(leftState, hasDefault) - getMainPriorityRank(rightState, hasDefault);
    if (rankDelta !== 0) return rankDelta;

    if (leftState.isFavourite && rightState.isFavourite) {
      const leftOrder = favouriteOrderMap.get(leftIdentity) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = favouriteOrderMap.get(rightIdentity) ?? Number.MAX_SAFE_INTEGER;
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    }

    if (leftState.isPinned && rightState.isPinned) {
      const leftPinOrder = Number.isFinite(Number(pinOrderMap.get(leftKey)))
        ? Number(pinOrderMap.get(leftKey))
        : Number.MAX_SAFE_INTEGER;
      const rightPinOrder = Number.isFinite(Number(pinOrderMap.get(rightKey)))
        ? Number(pinOrderMap.get(rightKey))
        : Number.MAX_SAFE_INTEGER;
      if (leftPinOrder !== rightPinOrder) return leftPinOrder - rightPinOrder;
    }

    return fallback(left, right);
  };
}

export function sortRowsByMainPriority(rows = [], options = {}) {
  return [...(Array.isArray(rows) ? rows : [])].sort(buildMainPriorityComparator(options));
}

export function sortVerseKeysByMainPriority(keys = [], options = {}) {
  const mapped = (Array.isArray(keys) ? keys : []).map((value) => ({ verseKey: normalizeVersePriorityKey(value) }));
  return sortRowsByMainPriority(mapped, {
    ...options,
    keyOf: (row) => row.verseKey,
    fallback: (left, right) => String(left?.verseKey || "").localeCompare(String(right?.verseKey || "")),
  })
    .map((row) => row.verseKey)
    .filter(Boolean);
}
