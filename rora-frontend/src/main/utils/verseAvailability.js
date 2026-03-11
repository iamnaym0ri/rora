const COMING_SOON_VERSE_KEYS = new Set(["anime", "car", "tech"]);

export function normalizeVerseAvailabilityKey(value) {
  return String(value || "").trim().toLowerCase();
}

export function isComingSoonVerse(value) {
  return COMING_SOON_VERSE_KEYS.has(normalizeVerseAvailabilityKey(value));
}

export function isVerseRouteAuthorized(value) {
  return !isComingSoonVerse(value);
}
