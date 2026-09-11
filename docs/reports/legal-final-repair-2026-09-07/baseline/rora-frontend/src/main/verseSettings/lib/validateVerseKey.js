const VERSE_KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

export function isValidVerseKey(value) {
  const key = normalizeVerseKey(value);
  return VERSE_KEY_RE.test(key);
}

export default function validateVerseKey(value) {
  const key = normalizeVerseKey(value);
  if (!key) return { valid: false, key, message: "Verse key is required." };
  if (!VERSE_KEY_RE.test(key)) {
    return {
      valid: false,
      key,
      message: "Verse keys use lowercase letters, numbers, and hyphens.",
    };
  }
  return { valid: true, key, message: "" };
}
