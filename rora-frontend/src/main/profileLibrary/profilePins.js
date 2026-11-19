// Release 2.2.19k (owner, 19 Nov: P1–P4): pin up to three Verse posts to the top of a profile's Verse post list.
//
// Not the desktop/iPad "pinned Verses" (MainShell's quick-access workbench, togglePinnedVerse): that one keeps a
// person's own shortcuts. These pins order one profile's Verse posts for everyone who opens it.
//
// ASSUMED SERVER CONTRACT (P1 is the server's; the coordinator wires the final shape here, and only here):
//   Read   each Verse post in the profile payload (content.items, profile_verse_library_v1) carries
//          `publication.pinnedAt`: ISO 8601, or null when it is not pinned. Pinned posts come in the first page,
//          whatever their age. A payload without the field has no pins, and the list keeps its order.
//   Pin    PUT    /rora/main/profile/verses/:verseId/pin   200 { publication: { …, pinnedAt } }
//          409 { code: "profile_pin_limit", limit: 3 }       three are already pinned
//   Unpin  DELETE /rora/main/profile/verses/:verseId/pin   200 { publication: { …, pinnedAt: null } }
//   Owner only (the profile's own account), like PATCH …/publication.
//   An API without the routes answers 404/405: the change is refused with a plain message and nothing moves.

export const PROFILE_PIN_LIMIT = 3;
export const PROFILE_PIN_LIMIT_MESSAGE = "You can pin up to 3 posts.";
export const PROFILE_PIN_TOAST_ID = "profile-verse-pin";

function stampOf(value) {
  if (value == null || value === "" || value === false) return null;
  const stamp = new Date(value).getTime();
  return Number.isFinite(stamp) ? stamp : null;
}

/** When a Verse post was pinned (ms), or null. Reads `publication.pinnedAt` (also `pinnedAt` on the post itself). */
export function pinnedAtOf(verse) {
  return stampOf(verse?.publication?.pinnedAt ?? verse?.publication?.pinned_at ?? verse?.pinnedAt ?? verse?.pinned_at);
}

/** The pin state this screen shows: a change made here (overrides, by verse id) wins over the loaded payload. */
export function effectivePinnedAt(verse, overrides = null) {
  const key = String(verse?.verseId ?? "");
  if (overrides?.has?.(key)) return stampOf(overrides.get(key));
  return pinnedAtOf(verse);
}

export function countPinned(verses = [], overrides = null) {
  return verses.reduce((count, verse) => count + (effectivePinnedAt(verse, overrides) ? 1 : 0), 0);
}

/** True when pinning one more would pass the limit (unpinning never does). */
export function pinLimitReached(verses = [], overrides = null) {
  return countPinned(verses, overrides) >= PROFILE_PIN_LIMIT;
}

export function profilePinPath(verseId) {
  return `/rora/main/profile/verses/${encodeURIComponent(String(verseId ?? ""))}/pin`;
}

/**
 * Pins or unpins one Verse post. `request` is the app's axios instance. Resolves `{ pinnedAt }` (an ISO string, or
 * null once unpinned); a refusal throws the request's error.
 */
export async function setVersePostPinned(request, verseId, pinned) {
  const path = profilePinPath(verseId);
  const response = pinned ? await request.put(path) : await request.delete(path);
  const answered = response?.data?.publication?.pinnedAt ?? response?.data?.pinnedAt;
  const pinnedAt = pinned ? (stampOf(answered) ? answered : new Date().toISOString()) : null;
  return { pinnedAt };
}

/** What a refused pin says, in plain words (shown as a 5-second error toast). */
export function profilePinErrorMessage(error, pinning = true) {
  const status = Number(error?.response?.status);
  const code = String(error?.response?.data?.code || "");
  if (status === 409 || code === "profile_pin_limit") return PROFILE_PIN_LIMIT_MESSAGE;
  // An API without the route answers a bare 404 (no code); a 404 with a code is about the post itself.
  if ((status === 404 && !code) || status === 405 || status === 501) return "Pinning isn't available yet.";
  return pinning ? "Couldn't pin this post. Try again." : "Couldn't unpin this post. Try again.";
}
