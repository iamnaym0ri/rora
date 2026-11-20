// Release 2.2.19k (owner, 19 Nov: P1–P4; contract S2): pin up to three Verse posts to the top of a profile's Verse
// post list.
//
// Not the desktop/iPad "pinned Verses" (MainShell's quick-access workbench, togglePinnedVerse): that one keeps a
// person's own shortcuts. These pins order one profile's Verse posts for everyone who may see them.
//
// The server's contract (S2):
//   Read   every library item (content.items, profile_verse_library_v1) carries `pinned` (boolean) and `pinnedAt`
//          (ISO or null); `content.pinLimit` is 3. On the first page the pinned items the viewer may see come first,
//          newest Verse first, and they never appear again on later pages. The client keeps its own pinned-first order
//          only as a fallback (a pin changed here, or an older API), and it agrees with the server's.
//   Pin    PUT    /rora/main/profile/verses/:verseId/pin   200 { ok, pinned: true, pins: ["<verseId>", …] }
//          409 PIN_LIMIT_REACHED (userMessage "You can pin up to 3 Verse posts. Unpin one first.")
//          404 NOT_PUBLISHED · 403 NOT_OWNER
//   Unpin  DELETE /rora/main/profile/verses/:verseId/pin   200 { ok, pinned: false, pins: […] } (idempotent)

export const PROFILE_PIN_LIMIT = 3;
export const PROFILE_PIN_TOAST_ID = "profile-verse-pin";

/** The server's own words for a fourth pin, used before asking it too. */
export function pinLimitMessage(limit = PROFILE_PIN_LIMIT) {
  return `You can pin up to ${limit} Verse posts. Unpin one first.`;
}
export const PROFILE_PIN_LIMIT_MESSAGE = pinLimitMessage(PROFILE_PIN_LIMIT);

/** The profile's pin limit (`content.pinLimit`), else 3. */
export function profilePinLimit(value) {
  const limit = Number(value);
  return Number.isInteger(limit) && limit > 0 ? limit : PROFILE_PIN_LIMIT;
}

/** Whether a library item is pinned: its `pinned` flag (`pinnedAt` alone counts for a payload without the flag). */
export function itemPinned(verse) {
  if (typeof verse?.pinned === "boolean") return verse.pinned;
  const stamp = new Date(verse?.pinnedAt ?? "").getTime();
  return verse?.pinnedAt != null && Number.isFinite(stamp);
}

/** The pin state this screen shows: a change made here (overrides: verse id → boolean) wins over the payload. */
export function effectivePinned(verse, overrides = null) {
  const key = String(verse?.verseId ?? "");
  if (overrides?.has?.(key)) return overrides.get(key) === true;
  return itemPinned(verse);
}

export function countPinned(verses = [], overrides = null) {
  return verses.reduce((count, verse) => count + (effectivePinned(verse, overrides) ? 1 : 0), 0);
}

/** True when pinning one more would pass the limit (unpinning never does). */
export function pinLimitReached(verses = [], overrides = null, limit = PROFILE_PIN_LIMIT) {
  return countPinned(verses, overrides) >= profilePinLimit(limit);
}

export function profilePinPath(verseId) {
  return `/rora/main/profile/verses/${encodeURIComponent(String(verseId ?? ""))}/pin`;
}

/**
 * Pins or unpins one Verse post. `request` is the app's axios instance. Resolves `{ pinned, pins }`, where `pins` is
 * the server's full list of pinned verse ids (strings), or null when it sent none; a refusal throws the request's error.
 */
export async function setVersePostPinned(request, verseId, pinned) {
  const path = profilePinPath(verseId);
  const response = pinned ? await request.put(path) : await request.delete(path);
  const data = response?.data || {};
  return {
    pinned: typeof data.pinned === "boolean" ? data.pinned : Boolean(pinned),
    pins: Array.isArray(data.pins) ? data.pins.map((id) => String(id)) : null,
  };
}

/**
 * The pin overrides after the server answered: with its `pins` list, every listed post's state follows it (a pin the
 * server dropped on its own shows as dropped too); without one, only the post that changed.
 */
export function overridesAfterPin(current, verses, verseId, answer) {
  const next = new Map(current || []);
  if (Array.isArray(answer?.pins)) {
    const pinnedIds = new Set(answer.pins);
    for (const verse of verses) next.set(String(verse.verseId), pinnedIds.has(String(verse.verseId)));
  }
  next.set(String(verseId), answer?.pinned === true);
  return next;
}

/** What a refused pin says (a 5-second error toast): the server's `userMessage` first. */
export function profilePinErrorMessage(error, pinning = true, limit = PROFILE_PIN_LIMIT) {
  const status = Number(error?.response?.status);
  const data = error?.response?.data || {};
  const code = String(data.code || "");
  const said = String(data.userMessage || "").trim();
  if (said) return said;
  if (code === "PIN_LIMIT_REACHED" || status === 409) return pinLimitMessage(profilePinLimit(limit));
  if (code === "NOT_PUBLISHED") return "This Verse isn't published on your profile anymore.";
  if (code === "NOT_OWNER" || status === 403) return "Only the profile's owner can pin its Verse posts.";
  // An API without the route answers a bare 404 (no code).
  if ((status === 404 && !code) || status === 405 || status === 501) return "Pinning isn't available yet.";
  return pinning ? "Couldn't pin this post. Try again." : "Couldn't unpin this post. Try again.";
}
