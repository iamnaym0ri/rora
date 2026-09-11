// Channel Hub member profile — bounded content normalization.
//
// PURE. Shared by the projection (so stored-but-oversized historical values are
// never forwarded) and by the patch (so a save is either fully valid or fully
// rejected). Strict validation, not silent repair: an over-cap note or entry is
// REJECTED with a field error, never truncated behind the member's back.

import { PROFILE_BOUNDS } from "./profileContract.js";

const URL_PATTERN = /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|io|co|dev|app|gg|tv|fm|me)\b)/i;
const MARKUP_PATTERN = /[<>]/;

function collapse(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

/** Strip markup and store as plain text. Never rendered as HTML. */
export function toPlainText(value) {
  if (typeof value !== "string") return "";
  // Control characters and angle brackets cannot survive into the document.
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "");
}

export function normalizeDisplayName(input) {
  if (typeof input !== "string") return { ok: false, reason: "invalid_type", field: "identity.displayName" };
  const value = collapse(toPlainText(input));
  if (value.length < PROFILE_BOUNDS.displayName.min) {
    return { ok: false, reason: "required", field: "identity.displayName" };
  }
  if (value.length > PROFILE_BOUNDS.displayName.max) {
    return { ok: false, reason: "too_long", field: "identity.displayName", over: value.length - PROFILE_BOUNDS.displayName.max };
  }
  return { ok: true, value };
}

export function normalizeBio(input) {
  if (input === null) return { ok: true, value: "" };
  if (typeof input !== "string") return { ok: false, reason: "invalid_type", field: "content.bio" };
  // Line breaks survive (the existing validator already stores them); markup
  // does not. Trailing whitespace on each line is normalized away.
  const value = toPlainText(input)
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
  if (value.length > PROFILE_BOUNDS.bio.max) {
    return { ok: false, reason: "too_long", field: "content.bio", over: value.length - PROFILE_BOUNDS.bio.max };
  }
  return { ok: true, value };
}

function normalizeMusicList(input, field, { count, each }) {
  if (!Array.isArray(input)) return { ok: false, reason: "invalid_type", field };
  const seen = new Set();
  const out = [];
  for (const raw of input) {
    if (typeof raw !== "string") return { ok: false, reason: "invalid_type", field };
    const value = collapse(toPlainText(raw));
    if (!value) continue; // blanks are dropped, not an error
    if (value.length > each) {
      return { ok: false, reason: "entry_too_long", field, entry: value.slice(0, each), limit: each };
    }
    if (URL_PATTERN.test(value)) return { ok: false, reason: "url_not_allowed", field };
    const key = value.toLowerCase();
    if (seen.has(key)) continue; // case-insensitive dedupe, first position wins
    seen.add(key);
    out.push(value);
  }
  // Caps enforced AFTER trimming/dedupe/blank-drop, and over-cap is rejected
  // rather than sliced.
  if (out.length > count) return { ok: false, reason: "too_many", field, limit: count };
  return { ok: true, value: out };
}

/**
 * Normalize the whole optional music object. `null` (or `{}`) is the ONE
 * documented removal representation and resolves to `null`.
 *
 * Order is meaningful and preserved exactly as given.
 */
export function normalizeMusic(input) {
  if (input === null || input === undefined) return { ok: true, value: null };
  if (typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "invalid_type", field: "content.music" };
  }

  const known = new Set(["note", "favoriteArtists", "favoriteGenres"]);
  for (const key of Object.keys(input)) {
    if (!known.has(key)) return { ok: false, reason: "unknown_field", field: `content.music.${key}` };
  }

  let note = null;
  if (input.note !== undefined && input.note !== null) {
    if (typeof input.note !== "string") {
      return { ok: false, reason: "invalid_type", field: "content.music.note" };
    }
    const value = collapse(toPlainText(input.note));
    if (value) {
      if (value.length > PROFILE_BOUNDS.musicNote.max) {
        return {
          ok: false,
          reason: "too_long",
          field: "content.music.note",
          over: value.length - PROFILE_BOUNDS.musicNote.max,
        };
      }
      if (URL_PATTERN.test(value)) return { ok: false, reason: "url_not_allowed", field: "content.music.note" };
      note = value;
    }
  }

  const artists = input.favoriteArtists === undefined || input.favoriteArtists === null
    ? { ok: true, value: [] }
    : normalizeMusicList(input.favoriteArtists, "content.music.favoriteArtists", PROFILE_BOUNDS.musicArtists);
  if (!artists.ok) return artists;

  const genres = input.favoriteGenres === undefined || input.favoriteGenres === null
    ? { ok: true, value: [] }
    : normalizeMusicList(input.favoriteGenres, "content.music.favoriteGenres", PROFILE_BOUNDS.musicGenres);
  if (!genres.ok) return genres;

  // A music object with nothing in it is absence, not an empty container.
  if (!note && artists.value.length === 0 && genres.value.length === 0) {
    return { ok: true, value: null };
  }

  return {
    ok: true,
    value: {
      ...(note ? { note } : {}),
      ...(artists.value.length ? { favoriteArtists: artists.value } : {}),
      ...(genres.value.length ? { favoriteGenres: genres.value } : {}),
    },
  };
}

/**
 * Project a stored music value for reading. Historical or hand-edited documents
 * are re-bounded here so an oversized stored value can never be forwarded to a
 * viewer; anything that fails outright projects as absent rather than partial.
 */
export function projectStoredMusic(stored) {
  const normalized = normalizeMusic(stored ?? null);
  return normalized.ok ? normalized.value : null;
}

export const __testables = { collapse, URL_PATTERN, MARKUP_PATTERN };
